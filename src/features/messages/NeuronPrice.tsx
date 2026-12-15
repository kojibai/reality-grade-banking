import { NeuronPlot } from "./NeuronPlot";
import { NeuronHistory } from "./NeuronHistory";
import {useEffect,useMemo,useRef,useState} from 'react';
import {useKaiKlok} from '../../components/useKaiKlok';

export type NeuronPool={assetId:string;units:string;poolCents:string;paused:boolean};
type Point={savingsMicrosMs?:string;pool?:NeuronPool;pulse:number;price:number;cost:string;units:string;messages:number;attempts:number};
const dollars=(micros:number)=>'$'+(micros/1e6).toFixed(6);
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

export function NeuronPrice({active,onPool}:{active:boolean;onPool?:(pool:NeuronPool|undefined)=>void}){
 const {visible,pulse}=useKaiKlok(active);
 const accepted=useRef<{local:number;observed:number} | null>(null);
 const [points,show]=useState<Point[]>([]);
 const [failed,fail]=useState(false);
 const [selection,select]=useState<number>();
 useEffect(()=>{
  if(!active||!visible)return;
  const controller=new AbortController();
  void fetch('https://receiz.com/api/usage/neurons',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(4500)])})
   .then(async response=>{if(!response.ok)throw Error('PRICE_UNAVAILABLE');return series(await response.json());})
   .then(data=>{if(controller.signal.aborted)return;
      const previous=accepted.current, observed=data.at(-1)!.pulse;
      if(previous && (observed<previous.observed ||
          (observed===previous.observed && pulse>previous.local && observed!==pulse))){
        fail(true);
        return;
      }
      if(previous?.observed!==observed)accepted.current={local:pulse,observed};
      show(data);onPool?.(data.at(-1)?.pool);fail(false);})
   .catch(()=>{if(!controller.signal.aborted)fail(true);});
  return ()=>controller.abort();
 },[pulse,active,visible,onPool]);
 const last=points.at(-1);
  const samples=useMemo(()=>points.map(p=>({
    index:points.length===1?1:p.pulse-points[0].pulse,
    value:p.price,
  })),[points]);
 if(!last)return <p>{failed?'Live price unavailable. Check your funding quote below.':'Reading the latest pulse…'}</p>;
  const index=points.findIndex(p=>p.pulse===selection);
  const point=points[index]??last;
  const cost=Number(point.cost),units=Number(point.units);
  const first=points[0], change=(last.price/first.price-1)*100;
  const prices=points.map(p=>p.price);
  const measured=points.length>1&&last.messages>0&&first.messages>0;
  const delta=measured?(change>0?"+":"")+change.toFixed(2)+"%":"";
  const label=failed?"Paused":index>=0?"Pulse":last.pulse!==pulse?"Last":last.messages?"Live":"Estimate";
  return <section className="bank-neuron-graph" aria-label="Twin Neuron price">
    <div><strong>{dollars(point.price)} {last.pool?"usage rate":"per Neuron"}</strong><small>{label} · {point.pulse.toLocaleString()}</small></div>
    <p>{failed?"Price unavailable · retrying next pulse":index>=0?
      point.messages.toLocaleString()+" replies · "+point.attempts.toLocaleString()+" inferences":
      "$10 prepays "+Math.floor(1e7/last.price).toLocaleString()+" Neurons for usage"}</p>
    <div title="Total measured inference cost divided by completed Twin replies in the preceding 24 hours">
      <span>Cost per reply · 24h avg</span>
      <b>{point.messages?dollars(cost/point.messages):"No measured replies"}</b>
    </div>
    <NeuronPlot samples={samples} slots={Math.max(2,last.pulse-first.pulse+1)} selected={index} pulse={failed||last.pulse!==pulse||!active||!visible?undefined:last.pulse}
      name="Inspect Neuron price" inspect={i=>select(i===undefined?undefined:points[i]?.pulse)}
      describe={i=>"Pulse "+points[i].pulse.toLocaleString()+" · "+dollars(points[i].price)+
        (points[i].messages?" · "+dollars(Number(points[i].cost)/points[i].messages)+" average inference cost per reply":" · No measured replies")}/>
    <div><small>{last.pulse-first.pulse+1} {last.pulse===first.pulse?"pulse":"pulses"} {delta}</small>
      <small>{dollars(Math.min(...prices))} – {dollars(Math.max(...prices))}</small></div>

   {!failed&&last.pool&&index<0&&<div>
     <strong>{last.pool.paused?'Buys paused':dollars(Math.max(last.price,Number(last.pool.poolCents)*10000/Math.max(1,Number(last.pool.units))))+' base per NEU'}</strong>
     <small>{Number(last.pool.units).toLocaleString()} issued · 0.5% to pool</small>
   </div>}
   <details><summary>How the price works</summary>
    {last.pool&&<p>The higher of the usage rate and pool backing per NEU sets the base buy price. Each buy adds 0.5% to the pool, rounded to cents. Sellers receive their share of the backing. A small sale may need more units to reach wallet precision.</p>}
    <p>{dollars(point.price)} per Neuron · {point.messages.toLocaleString()} replies · {point.attempts.toLocaleString()} inferences · {units.toLocaleString()} Neurons</p>
    {!!units&&<p>{dollars(cost)} direct cost · {dollars(cost/point.messages)} per reply · {dollars(cost/point.attempts)} per inference · {dollars(cost/units)} per Neuron · {((1-cost/units/point.price)*100).toFixed(2)}% implied gross margin</p>}
    {point.savingsMicrosMs!==undefined&&!!units&&<p>Each Neuron covers $0.002 of inference. Savings on completed replies lower the forecast. Each saving fades evenly over 24 hours. The rate is five times forecast cost, rounded up to a millionth of a dollar with a $0.002 minimum.</p>}
    <small>The measured average uses 24 hours of completed replies. Cost per reply uses completed replies, which can take multiple calls. Target gross margin on inference is 80%. Opening estimate $0.01 until measured. The line connects recorded pulses.</small>
   </details>
 <NeuronHistory price={last.price} active={active} today={new Date().toISOString().slice(0,10)}/>
  </section>;
}
