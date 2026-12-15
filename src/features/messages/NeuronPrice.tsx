import {NeuronTimeline} from "./NeuronTimeline";
import { NeuronPlot } from "./NeuronPlot";
import { NeuronHistory } from "./NeuronHistory";
import {useEffect,useMemo,useState} from "react";
import {useDisplayedPulses,useNeuronMarket,forecastMicros,dollars,type NeuronPool} from "./neuron-pulse";
export type {NeuronPool} from "./neuron-pulse";
export function NeuronPrice({active,onPool,onRate}:{active:boolean;onPool?:(pool:NeuronPool|undefined)=>void;onRate?:(rate:number|undefined)=>void}){
 const {visible,pulse,offline,series:live,unavailable:failed}=useNeuronMarket(active);
 const [selection,select]=useState<number>();
 const points=useDisplayedPulses(live);
 const saved=!live.length;
 const last=points.at(-1);
 useEffect(()=>{if(!saved&&!failed&&last)onPool?.(last.pool);},[last,saved,failed,onPool]);
 useEffect(()=>{onRate?.(saved||failed?undefined:last?.price);},[saved,failed,last?.price,onRate]);
  const samples=useMemo(()=>points.map(p=>({
    index:points.length===1?1:p.pulse-points[0].pulse,
    value:forecastMicros(p),
  })),[points]);
  const prices=useMemo(()=>samples.map(p=>p.value),[samples]);
  const history=<NeuronHistory key="history" price={last?.price} active={active&&!offline} today={new Date().toISOString().slice(0,10)}/>;
  if(!last)return <section className="bank-neuron-graph" aria-label="Twin Neuron price"><p>{offline?'Reconnect for a live price.':failed?'Live price unavailable. Check your funding quote below.':'Reading the latest pulse…'}</p>
    <NeuronTimeline recent={points} reset={()=>select(undefined)}>{null}</NeuronTimeline>
    {history}</section>;
  const index=selection===undefined?-1:points.findIndex(p=>p.pulse===selection);
  const point=points[index]??last;
  const cost=Number(point.cost),units=Number(point.units);
  const first=points[0];
  const change=(prices[prices.length-1]/prices[0]-1)*100;
  const projected=point.savingsMicrosMs!==undefined&&point.messages>0;
  const formatPlot=(value:number)=>"$"+(value/1e6).toFixed(last.savingsMicrosMs!==undefined?9:6);
  const measured=points.length>1&&last.messages>0&&first.messages>0;
  const delta=measured?(change>0?"+":"")+change.toFixed(change!==0&&Math.abs(change)<0.01?4:2)+"%":"";
  const label=saved?"Last":failed?"Paused":index>=0?"Pulse":last.pulse!==pulse?"Last":last.messages?"Live":"Estimate";
  return <section className="bank-neuron-graph" aria-label="Twin Neuron price">
    <div><strong>{dollars(point.price)} {last.pool?"usage rate":"per Neuron"}</strong><small>{label} · {point.pulse.toLocaleString()}</small></div>
    <p>{offline||saved?"Last recorded price":failed?"Price unavailable · retrying next pulse":index>=0?
      point.messages.toLocaleString()+" replies · "+point.attempts.toLocaleString()+" inferences":
      "$10 prepays "+Math.floor(1e7/last.price).toLocaleString()+" Neurons for usage"}</p>
    <div title="Total measured inference cost divided by completed Twin replies in the preceding 24 hours">
      <span>Cost per reply · 24h avg</span>
      <b>{point.messages?dollars(cost/point.messages):"No measured replies"}</b>
    </div>
    {projected&&<div><span>Forecast before rounding</span>
      <b>{formatPlot(prices[index>=0?index:prices.length-1])}</b></div>}
    <NeuronTimeline recent={points} pulse={saved||failed||last.pulse!==pulse||!active||!visible?undefined:last.pulse} reset={()=>select(undefined)}>
    <NeuronPlot samples={samples} slots={Math.max(2,last.pulse-first.pulse+1)} selected={index} pulse={saved||failed||last.pulse!==pulse||!active||!visible?undefined:last.pulse}
      name="Inspect Neuron price" inspect={i=>select(i===undefined?undefined:points[i]?.pulse)}
      describe={i=>"Pulse "+points[i].pulse.toLocaleString()+" · "+dollars(points[i].price)+
        (points[i].savingsMicrosMs!==undefined&&points[i].messages?" · "+formatPlot(prices[i])+" forecast before rounding":"")+
        (points[i].messages?" · "+dollars(Number(points[i].cost)/points[i].messages)+" average inference cost per reply":" · No measured replies")}/>
    <div><small>{last.pulse-first.pulse+1} {last.pulse===first.pulse?"pulse":"pulses"} {delta}</small>
      <small>{formatPlot(Math.min(...prices))} – {formatPlot(Math.max(...prices))}</small></div>
    </NeuronTimeline>

   {!saved&&!failed&&last.pool&&index<0&&<div>
     <strong>{last.pool.paused?'Buys paused':dollars(Math.max(last.price,Number(last.pool.poolCents)*10000/Math.max(1,Number(last.pool.units))))+' base per NEU'}</strong>
     <small>{Number(last.pool.units).toLocaleString()} issued · 0.5% to pool</small>
   </div>}
   <details><summary>How the price works</summary>
    {last.pool&&<p>The higher of the usage rate and pool backing per NEU sets the base buy price. Each buy adds 0.5% to the pool, rounded to cents. Sellers receive their share of the backing. A small sale may need more units to reach wallet precision.</p>}
    <p>{dollars(point.price)} per Neuron · {point.messages.toLocaleString()} replies · {point.attempts.toLocaleString()} inferences · {units.toLocaleString()} Neurons</p>
    {!!units&&<p>{dollars(cost)} direct cost · {dollars(cost/point.messages)} per reply · {dollars(cost/point.attempts)} per inference · {dollars(cost/units)} per Neuron · {((1-cost/units/point.price)*100).toFixed(2)}% implied gross margin</p>}
    {point.savingsMicrosMs!==undefined&&!!units&&<p>Each Neuron covers $0.002 of inference. Savings on completed replies lower the forecast. Each saving fades evenly over 24 hours. The rate is five times forecast cost, rounded up to a millionth of a dollar with a $0.002 minimum.</p>}
    <small>The measured average uses 24 hours of completed replies. Cost per reply uses completed replies, which can take multiple calls. Target gross margin on inference is 80%. Opening estimate $0.01 until measured. All time connects the first recorded quote and sampled closing prices. Live shows the most recent pulses.</small>
   </details>
    {history}
  </section>;
}
