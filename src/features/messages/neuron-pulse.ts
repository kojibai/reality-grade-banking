import {useEffect,useRef,useState} from 'react';
import {useKaiKlok} from '../../components/useKaiKlok';

export type NeuronPool={assetId:string;units:string;poolCents:string;paused:boolean};
type Point={savingsMicrosMs?:string;pool?:NeuronPool;pulse:number;price:number;cost:string;units:string;messages:number;attempts:number};
export const dollars=(micros:number)=>'$'+(micros/1e6).toFixed(6);
function series(value:unknown):Point[]{
 if(!Array.isArray(value)||!value.length||value.length>60)throw Error('PRICE_UNAVAILABLE');
 let previous=0;
 for(const p of value){
  if(![p?.pulse,p?.price,p?.messages,p?.attempts].every(Number.isSafeInteger)||p.pulse<=previous||
    p.messages<0||p.attempts<p.messages||!/^\d{1,19}$/.test(p.cost)||!/^\d{1,19}$/.test(p.units))throw Error('PRICE_INVALID');
  const units=BigInt(p.units),cost=BigInt(p.cost);
  let price=units?Math.max(2000,Number((5n*cost+units-1n)/units)):10000;
  if(p.savingsMicrosMs!==undefined){
    if(typeof p.savingsMicrosMs!=='string'||!/^(0|[1-9]\d{0,37})$/.test(p.savingsMicrosMs))throw Error('PRICE_INVALID');
    const savings=BigInt(p.savingsMicrosMs);
    if(savings>(2000n*units-cost)*86400000n)throw Error('PRICE_INVALID');
    if(units)price=Math.max(price,10000-Number(5n*savings/(86400000n*units)));
  }
  if((units===0n)!==(p.messages===0)||(!units&&cost)||p.price!==price)throw Error('PRICE_INVALID');
  if(p.pool!==undefined&&(!p.pool||!/^[a-f0-9]{64}$/.test(p.pool.assetId)||typeof p.pool.paused!=='boolean'||
    ![p.pool.units,p.pool.poolCents].every(x=>typeof x==='string'&&/^(0|[1-9]\d{0,18})$/.test(x))))throw Error('PRICE_INVALID');
  previous=p.pulse;
 }
 return value;
}

// Plot the forecast to nanodollars. Wallet and checkout always use the
// verified whole-microdollar price. Legacy observations keep their actual price.
export function forecastMicros(p:Point):number {
  if(p.savingsMicrosMs===undefined||!p.messages)return p.price;
  const discount=5000n*BigInt(p.savingsMicrosMs)/(86400000n*BigInt(p.units));
  return Math.max(2000000,10000000-Number(discount))/1000;
}


let retained:Point[]=[];
let request:{pulse:number;data:Promise<Point[]>}|undefined;
function read(pulse:number){
  if(request?.pulse===pulse)return request.data;
  const data=fetch('https://receiz.com/api/usage/neurons',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4500)})
    .then(async response=>{
      if(!response.ok)throw Error('PRICE_UNAVAILABLE');
      const points=series(await response.json());
      if((retained.at(-1)?.pulse??0)>points.at(-1)!.pulse)throw Error('PRICE_STALE');
      retained=points;
      return points;
    });
  request={pulse,data};
  return data;
}

export function useNeuronMarket(active:boolean){
 const {visible,pulse}=useKaiKlok(active);
 const accepted=useRef<{local:number;observed:number}|null>(null);
 const [points,show]=useState(()=>retained);
 const [failed,fail]=useState(false);
 useEffect(()=>{
   if(!active||!visible)return;
   let current=true;
   void read(pulse).then(data=>{
     if(!current)return;
     const previous=accepted.current,observed=data.at(-1)!.pulse;
     if(previous&&(observed<previous.observed||
       (observed===previous.observed&&pulse>previous.local&&observed!==pulse))){
       fail(true);
       return;
     }
     if(previous?.observed!==observed)accepted.current={local:pulse,observed};
     show(data);
     fail(false);
   }).catch(()=>{if(current)fail(true);});
   return ()=>{current=false;};
 },[pulse,active,visible]);
 return {series:points,pulse,visible,unavailable:failed};
}
