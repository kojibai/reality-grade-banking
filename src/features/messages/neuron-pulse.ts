import {useDeviceOffline} from '../../core/useDeviceOffline';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {useKaiKlok} from '../../components/useKaiKlok';

export type NeuronPool={assetId:string;units:string;poolCents:string;paused:boolean;allocated?:string;planUnits?:string;topUpCents?:string;topUpUnits?:string;settlementCents?:string};
export type Point={savingsMicrosMs?:string;pool?:NeuronPool;pulse:number;price:number;cost:string;units:string;messages:number;attempts:number};
export function baseMicros(point:Point){
 const pool=point.pool;
 return pool&&pool.units!=='0'?Math.max(point.price,Number(pool.poolCents)*10000/Number(pool.units)):point.price;
}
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
    (p.pool.allocated!==undefined && (typeof p.pool.allocated!=='string'||!/^(0|[1-9]\d{0,18})$/.test(p.pool.allocated)))||
    ![p.pool.units,p.pool.poolCents].every(x=>typeof x==='string'&&/^(0|[1-9]\d{0,18})$/.test(x))||
    (p.pool.topUpCents!==undefined&&(![p.pool.topUpCents,p.pool.topUpUnits,p.pool.settlementCents,p.pool.planUnits].every(x=>typeof x==='string'&&/^(0|[1-9]\d{0,18})$/.test(x))||
      BigInt(p.pool.topUpUnits!)+BigInt(p.pool.planUnits!)>BigInt(p.pool.allocated??'0')||
      BigInt(p.pool.settlementCents!)>BigInt(p.pool.topUpCents)+BigInt(p.pool.poolCents)))))throw Error('PRICE_INVALID');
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
export const knownNeuronPoint=()=>retained.at(-1);
// This last plot is display-only. Never restore pool membership or checkout terms.
const plotKey="receiz.neurons.plot.v1";
const empty:Point[]=[];
const serverPlot=()=>empty;
const idle=()=>()=>{};
let restored:Point[]|undefined;
function savedPlot(){
  if(retained.length)return retained;
  if(restored)return restored;
  try{
    const raw=localStorage.getItem(plotKey);
    if(raw&&raw.length<=24576){
      const points=series(JSON.parse(raw));
      if(points.every(p=>!p.pool))return restored=points;
    }
  }catch{/* Live readings still work without storage. */}
  return restored=empty;
}
export function useDisplayedPulses(live:Point[],active=true){
  const previous=useSyncExternalStore(idle,!active||live.length?serverPlot:savedPlot,serverPlot);
  return live.length?live:previous;
}
let savedPulse=0;
function savePlot(){
  const pulse=retained.at(-1)?.pulse;
  if(!pulse||savedPulse===pulse)return;
  savedPulse=pulse;
  try{localStorage.setItem(plotKey,JSON.stringify(retained,["pulse","cost","units","messages","attempts","price","savingsMicrosMs"]));}
  catch{/* Optional public display retention. */}
}
function retainPlot(points:Point[]){
  const first=!retained.length;
  retained=points;
  restored=empty;
  if(first&&typeof document!=="undefined"){
    savePlot();
    document.addEventListener("visibilitychange",()=>{if(document.hidden)savePlot();});
  }
}

let request:{pulse:number;data:Promise<Point[]>}|undefined;
function read(pulse:number){
  if(request?.pulse===pulse)return request.data;
  const data=fetch('https://receiz.com/api/usage/neurons',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4500)})
    .then(async response=>{
      if(!response.ok)throw Error('PRICE_UNAVAILABLE');
      const points=series(await response.json());
      if((retained.at(-1)?.pulse??0)>points.at(-1)!.pulse)throw Error('PRICE_STALE');
      // The pulse advances even when market terms are identical. Keep the
      // existing pool reference so the purchase form doesn't rerender for it.
      const old=retained.at(-1)?.pool,last=points.at(-1)!,next=last.pool;
      if(old&&next&&old.assetId===next.assetId&&old.units===next.units&&
        old.planUnits===next.planUnits&&old.topUpCents===next.topUpCents&&old.topUpUnits===next.topUpUnits&&old.settlementCents===next.settlementCents&&
        old.allocated===next.allocated&&old.poolCents===next.poolCents&&old.paused===next.paused)last.pool=old;
      retainPlot(points);
      return points;
    });
  request={pulse,data};
  return data;
}

export function useNeuronMarket(active:boolean){
 const offline=useDeviceOffline(active);
 const {visible,pulse,readPulseMotion}=useKaiKlok(active&&!offline);
 const accepted=useRef<{local:number;observed:number}|null>(null);
 const [points,show]=useState(()=>retained);
 const [failed,fail]=useState(false);
 useEffect(()=>{
   if(!active||!visible||offline)return;
   // On resume the last painted pulse can trail the clock by many ticks.
   // Its new sample is already queued. Never displace the live shared read.
   if(pulse!==readPulseMotion().pulse)return;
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
 },[pulse,active,visible,offline,readPulseMotion]);
 return {series:points,pulse,visible,offline,unavailable:failed||offline};
}
