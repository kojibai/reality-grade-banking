import { NeuronPlot } from "./NeuronPlot";
import { NeuronHistory } from "./NeuronHistory";
import {useEffect,useMemo,useRef,useState} from 'react';
import {useKaiKlok} from '../../components/useKaiKlok';

type Point={pulse:number;price:number;cost:string;units:string;messages:number;attempts:number};
const dollars=(micros:number)=>'$'+(micros/1e6).toFixed(6);
function series(value:unknown):Point[]{
 if(!Array.isArray(value)||!value.length||value.length>60)throw Error('PRICE_UNAVAILABLE');
 let previous=0;
 for(const p of value){
  if(![p?.pulse,p?.price,p?.messages,p?.attempts].every(Number.isSafeInteger)||p.pulse<=previous||
    p.messages<0||p.attempts<p.messages||!/^\d{1,19}$/.test(p.cost)||!/^\d{1,19}$/.test(p.units))throw Error('PRICE_INVALID');
  const units=BigInt(p.units),cost=BigInt(p.cost);
  if((units===0n)!==(p.messages===0)||(!units&&cost)||p.price!==(units?Math.max(2000,Number((5n*cost+units-1n)/units)):10000))throw Error('PRICE_INVALID');
  previous=p.pulse;
 }
 return value;
}

export function NeuronPrice({active}:{active:boolean}){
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
          (observed===previous.observed && pulse>previous.local+1))){
        fail(true);
        return;
      }
      if(previous?.observed!==observed)accepted.current={local:pulse,observed};
      show(data);fail(false);})
   .catch(()=>{if(!controller.signal.aborted)fail(true);});
  return ()=>controller.abort();
 },[pulse,active,visible]);
 const last=points.at(-1);
  const samples=useMemo(()=>last?points.map(p=>({index:59+p.pulse-last.pulse,value:p.price})):[],[points,last]);
 if(!last)return <p>{failed?'Live price unavailable. Check your funding quote below.':'Reading the latest pulse…'}</p>;
  const index=points.findIndex(p=>p.pulse===selection);
  const point=points[index]??last;
  const cost=Number(point.cost),units=Number(point.units);
  const first=points[0], change=(last.price/first.price-1)*100;
  const prices=points.map(p=>p.price);
  const measured=points.length>1&&last.messages>0&&first.messages>0;
  const delta=measured?(change>0?"+":"")+change.toFixed(2)+"%":"";
  const label=failed?"Paused":index>=0?"Pulse":last.messages?"Live":"Estimate";
  return <section className="bank-neuron-graph" aria-label="Twin Neuron price">
    <div><strong>{dollars(point.price)} per Neuron</strong><small>{label} · {point.pulse.toLocaleString()}</small></div>
    <p>{failed?"Price unavailable · retrying next pulse":index>=0?
      point.messages.toLocaleString()+" replies · "+point.attempts.toLocaleString()+" inferences":
      "$10 buys "+Math.floor(1e7/last.price).toLocaleString()+" Neurons"}</p>
    <NeuronPlot samples={samples} slots={60} selected={index} pulse={failed||!active||!visible?undefined:last.pulse}
      name="Inspect Neuron price" inspect={i=>select(i===undefined?undefined:points[i]?.pulse)}
      describe={i=>"Pulse "+points[i].pulse.toLocaleString()+" · "+dollars(points[i].price)}/>
    <div><small>{last.pulse-first.pulse+1} {last.pulse===first.pulse?"pulse":"pulses"} {delta}</small>
      <small>{dollars(Math.min(...prices))} – {dollars(Math.max(...prices))}</small></div>

   <details><summary>How the price works</summary>
    <p>{dollars(point.price)} per Neuron · {point.messages.toLocaleString()} replies · {point.attempts.toLocaleString()} inferences · {units.toLocaleString()} Neurons</p>
    {!!units&&<p>{dollars(cost)} direct cost · {dollars(cost/point.messages)} per reply · {dollars(cost/point.attempts)} per inference · {dollars(cost/units)} per Neuron · {((1-cost/units/point.price)*100).toFixed(2)}% implied gross margin</p>}
    <small>Last 24 hours of measured replies. Target gross margin 80% on inference. Minimum $0.002. Opening estimate $0.01 until measured. Gaps show unobserved pulses.</small>
   </details>
 <NeuronHistory price={last.price} active={active} today={new Date().toISOString().slice(0,10)}/>
  </section>;
}
