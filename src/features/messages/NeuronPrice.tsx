import { NeuronHistory } from "./NeuronHistory";
import {useEffect,useState} from 'react';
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
 const [points,show]=useState<Point[]>([]);
 const [failed,fail]=useState(false);
 const [selection,select]=useState<number>();
 useEffect(()=>{
  if(!active||!visible)return;
  const controller=new AbortController();
  void fetch('https://receiz.com/api/usage/neurons',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error('PRICE_UNAVAILABLE');return series(await response.json());})
   .then(data=>{if(!controller.signal.aborted){show(data);fail(false);}})
   .catch(()=>{if(!controller.signal.aborted)fail(true);});
  return ()=>controller.abort();
 },[pulse,active,visible]);
 const last=points.at(-1);
 if(!last||failed)return <p>{failed?'Live price unavailable. Check your funding quote below.':'Reading the latest pulse…'}</p>;
 const point=points.find(p=>p.pulse===selection)??last;
 const prices=points.map(p=>p.price),high=Math.max(...prices),low=Math.min(...prices);
 const x=(p:Point)=>304-(last.pulse-p.pulse)*5,y=(p:Point)=>high===low?36:64-56*(p.price-low)/(high-low);
 const path=points.map((p,i)=>(i&&points[i-1].pulse+1===p.pulse?'L':'M')+x(p)+' '+y(p)).join(' ');
 const cost=Number(point.cost),units=Number(point.units);
 return <section className="bank-neuron-graph">
   <div><strong>{dollars(last.price)} per Neuron</strong><span>{last.messages?'Live':'Estimate'} · {last.pulse.toLocaleString()}</span></div>
   <p>$10 buys {Math.floor(1e7/last.price).toLocaleString()} Neurons</p>
   <svg viewBox="0 0 314 72" width="100%" role="img" aria-label={'Observed prices from '+dollars(low)+' to '+dollars(high)}>
    <path d="M5 8H309 M5 36H309 M5 64H309" stroke="currentColor" opacity=".13"/>
    <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
    {points.map((p,i)=>!i||points[i-1].pulse+1!==p.pulse?<circle key={p.pulse} cx={x(p)} cy={y(p)} r="2" fill="currentColor"/>:null)}
    <circle cx={x(point)} cy={y(point)} r="4" fill="currentColor"/>
   </svg>
   <div><span>Last 60 pulses</span><span>{dollars(low)} – {dollars(high)}</span></div>
   <details><summary>How the price works</summary>
    {points.length>1&&<input type="range" aria-label="Inspect price" value={points.indexOf(point)} min={0} max={points.length-1} onChange={e=>select(points[Number(e.target.value)].pulse)}/>}
    <p>{dollars(point.price)} per Neuron · {point.messages.toLocaleString()} replies · {point.attempts.toLocaleString()} inferences · {units.toLocaleString()} Neurons</p>
    {!!units&&<p>{dollars(cost)} direct cost · {dollars(cost/point.messages)} per reply · {dollars(cost/point.attempts)} per inference · {dollars(cost/units)} per Neuron · {((1-cost/units/point.price)*100).toFixed(2)}% implied gross margin</p>}
    <small>Last 24 hours of measured replies. Target gross margin 80% on inference. Minimum $0.002. Opening estimate $0.01 until measured. Gaps show unobserved pulses.</small>
   </details>
 <NeuronHistory price={last.price} active={active}/>
  </section>;
}
