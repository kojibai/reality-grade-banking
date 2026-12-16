import './neurons.css';
import {formatMoney} from '../../core/money';
import {NeuronTimeline} from "./NeuronTimeline";
import { NeuronPlot } from "./NeuronPlot";
import { NeuronHistory } from "./NeuronHistory";
import {memo,useEffect,useMemo,useState,useSyncExternalStore} from "react";
import {knownDays,subscribeDays} from "./neuron-days";
import {useDisplayedPulses,useNeuronMarket,forecastMicros,baseMicros,dollars,type NeuronPool} from "./neuron-pulse";
export type {NeuronPool} from "./neuron-pulse";
type PriceProps={active:boolean;order?:boolean;assetId?:string;onPool?:(pool:NeuronPool|undefined)=>void;onRate?:(rate:number|undefined)=>void};
export function NeuronPrice(props:PriceProps){
 const market=useNeuronMarket(props.active);
 return <NeuronGraph {...props} {...market}/>;
}

const noDay=()=>undefined;
function lastMeasuredDay(){
  const rows=knownDays()?.rows;
  if(rows)for(let i=rows.length-1;i>=0;i--)if(rows[i].messages>0)return rows[i];
}
// Reuse completed days from the history chart. This is a display statistic
// only and must never be treated as the current 24-hour pricing sample.
function LastReplyCost(){
  const day=useSyncExternalStore(subscribeDays,lastMeasuredDay,noDay);
  if(!day)return null;
  const date=new Date(day.day).toLocaleDateString(undefined,{timeZone:"UTC",month:"short",day:"numeric"});
  return <div title="Average for the latest completed UTC day with measured replies">
    <span>Cost per reply · {date} UTC</span>
    <b>{dollars(Number(day.cost)/day.messages)}</b>
    <small className="neuron-sample">{day.messages.toLocaleString()} {day.messages===1?"reply":"replies"} · Last measured day</small>
  </div>;
}

// On an order screen the estimate and plot share the same subscription.
// Editing units leaves the plot and its selected pulse untouched.
export const NeuronGraph=memo(function NeuronGraph({active,order,onPool,onRate,assetId,visible,pulse,offline,series:live,unavailable:failed}:PriceProps&ReturnType<typeof useNeuronMarket>){
 const [selection,select]=useState<number>();
 const [expanded,expand]=useState(false);
 const points=useDisplayedPulses(live,true,active&&visible?pulse:null);
 const saved=!live.length;
 const last=points.at(-1);
 const forecast=!!last?.samplePulse&&last!==live.at(-1)&&last.pulse===pulse;
 const observed=live.at(-1);
 const pool=observed?.pool&&(!assetId||assetId===observed.pool.assetId)?observed.pool:undefined;
 useEffect(()=>{if(!failed&&observed)onPool?.(pool);},[pool,observed,failed,onPool]);
 useEffect(()=>{onRate?.(failed?undefined:observed?.price);},[failed,observed?.price,onRate]);
  const samples=useMemo(()=>points.map(p=>({
    index:points.length===1?1:p.pulse-points[0].pulse,
    value:forecastMicros(p),
  })),[points]);
  const prices=useMemo(()=>samples.map(p=>p.value),[samples]);
  const history=<NeuronHistory key="history" price={last?.price} active={active&&!offline} today={new Date().toISOString().slice(0,10)}/>;
  if(!last)return <section className="bank-neuron-graph" aria-label="Neuron price"><p>{offline?'Reconnect for a live price.':failed?'Live price unavailable. Check your funding quote below.':'Reading the latest pulse…'}</p>
    <NeuronTimeline recent={points} reset={()=>select(undefined)}>{null}</NeuronTimeline>
    {!order&&history}</section>;
  const index=selection===undefined?-1:points.findIndex(p=>p.pulse===selection);
  const point=points[index]??last;
  const cost=Number(point.cost),units=Number(point.units);
  const first=points[0];
  const change=(prices[prices.length-1]/prices[0]-1)*100;
  const projected=point.savingsMicrosMs!==undefined&&point.messages>0;
  const formatPlot=(value:number)=>"$"+(value/1e6).toFixed(last.savingsMicrosMs!==undefined?9:6);
  const measured=points.length>1&&last.messages>0&&first.messages>0;
  const delta=measured?(change>0?"+":"")+change.toFixed(change!==0&&Math.abs(change)<0.01?4:2)+"%":"";
  const label=forecast&&index<0?"Estimate":saved?"Last":failed?"Last":index>=0?"Pulse":last.pulse!==pulse?"Last":last.messages?"Live":"Estimate";
  return <section className="bank-neuron-graph" aria-label="Neuron price">
    <div><strong>{dollars(point.price)} {order?'rate':pool||assetId?'usage rate':'per Neuron'}</strong><small>{label} · {point.pulse.toLocaleString()}</small></div>
    {(!order||saved||failed||index>=0)&&<p>{forecast&&index<0?"Kai forecast · Last measured replies":offline||saved?"Last recorded price":failed?"Price unavailable · retrying next pulse":index>=0?
      point.messages.toLocaleString()+" replies · "+point.attempts.toLocaleString()+" inferences":
      point.samplePulse?"Usage rate · Kai forecast":!point.messages?"Opening rate · No new measurements in 24h":pool||assetId?"Usage rate · 24h forecast":"$10 prepays "+Math.floor(1e7/last.price).toLocaleString()+" Neurons for usage"}</p>}
    {!point.messages?(index<0?<LastReplyCost/>:null):<div title={point.samplePulse?"Average direct cost in the measured sample":"Total measured inference cost divided by completed Twin replies in the preceding 24 hours"}>
      <span>Cost per reply · {point.samplePulse?point.messages.toLocaleString()+(point.messages===1?" reply":" replies"):"24h avg"}</span>
      <b>{dollars(cost/point.messages)}</b>
    </div>}
    {projected&&(!order||index>=0)&&<div><span>Forecast before rounding</span>
      <b>{formatPlot(prices[index>=0?index:prices.length-1])}</b></div>}
    <NeuronTimeline recent={points} pulse={saved||failed||last.pulse!==pulse||!active||!visible?undefined:last.pulse} reset={()=>select(undefined)}>
    <NeuronPlot samples={samples} slots={Math.max(2,last.pulse-first.pulse+1)} selected={index} pulse={saved||failed||last.pulse!==pulse||!active||!visible?undefined:last.pulse}
      name="Inspect Neuron price" inspect={i=>select(i===undefined?undefined:points[i]?.pulse)}
      describe={i=>"Pulse "+points[i].pulse.toLocaleString()+" · "+dollars(points[i].price)+
        (points[i].savingsMicrosMs!==undefined&&points[i].messages?" · "+formatPlot(prices[i])+" forecast before rounding":"")+
        (points[i].messages?" · "+dollars(Number(points[i].cost)/points[i].messages)+" average inference cost per reply":"")}/>
    <div><small>{last.pulse-first.pulse+1} {last.pulse===first.pulse?"pulse":"pulses"} {delta}</small>
      <small>{formatPlot(Math.min(...prices))} – {formatPlot(Math.max(...prices))}</small></div>
    </NeuronTimeline>

   {order&&<button type="button" className="back-link" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
     {expanded?'Hide market details':'Price history and pool details'}
   </button>}
   {(!order||expanded)&&<>
   {pool&&index<0&&<>
     <dl className="neuron-facts">
       <div><dt>Purchase rate</dt><dd>{pool.paused?'Buys paused':dollars(baseMicros(observed!))+' base per NEU'}</dd></div>
       <div><dt>{failed||observed?.pulse!==pulse?'Last reported supply':'Current supply'}</dt>
         <dd>{(BigInt(pool.units)+BigInt(pool.allocated??0)).toLocaleString()} Neurons</dd></div>
       {pool.planUnits!==undefined&&<div><dt>Subscription allocations</dt><dd>{BigInt(pool.planUnits).toLocaleString()} NEU</dd></div>}
       {pool.topUpCents!==undefined&&<div><dt>Verified backing</dt>
         <dd>{formatMoney(String(BigInt(pool.poolCents)+BigInt(pool.topUpCents)))}</dd></div>}
       <div><dt>In the trading pool</dt><dd>{formatMoney(pool.poolCents)}</dd></div>
       {pool.topUpCents!==undefined&&<div><dt>Unused Wallet top-ups</dt><dd>{formatMoney(pool.topUpCents)}</dd></div>}
     </dl>
     <details><summary>Supply and backing</summary>
       <p>{BigInt(pool.units).toLocaleString()} NEU in Wallets with pooled backing. {BigInt(pool.allocated??0).toLocaleString()} allocated to Twins.</p>
       {pool.topUpCents!==undefined&&<p>{BigInt(pool.topUpUnits!).toLocaleString()} NEU from unused Wallet top-ups are included once. Verified backing includes {formatMoney(pool.settlementCents!)} in Settlement and {formatMoney(String(BigInt(pool.poolCents)+BigInt(pool.topUpCents)-BigInt(pool.settlementCents!)))} in Reserve.</p>}
       <p>Top-ups keep their original backing until you send or sell. Your subscription payment backs plan Neurons. We verify settled plan and card payments at approval before adding their backing to the pool. Visitor allocations stay reserved until reassigned.</p>
     </details>
   </>}
   <details><summary>How the price works</summary>
    {pool&&<p>The higher of the usage rate and pool backing per NEU sets the base buy price. Each buy adds 0.5% to the pool, rounded to cents. Sellers receive their share of the backing. Any higher value at the quoted pulse is paid as Settlement. A small sale may need more units to reach wallet precision.</p>}
    <p>{dollars(point.price)} per Neuron · {point.messages.toLocaleString()} replies · {point.attempts.toLocaleString()} inferences · {units.toLocaleString()} Neurons</p>
    {!!units&&<p>{dollars(cost)} direct cost · {dollars(cost/point.messages)} per reply · {dollars(cost/point.attempts)} per inference · {dollars(cost/units)} per Neuron · {((1-cost/units/point.price)*100).toFixed(2)}% implied gross margin</p>}
    {point.savingsMicrosMs!==undefined&&!!units&&(point.samplePulse?<p>Sample pulse {point.samplePulse.toLocaleString()} · {point.messages.toLocaleString()} measured {point.messages===1?"reply":"replies"}. The rate starts at five times the measured cost per Neuron, with a $0.002 minimum. The discount from $0.01 halves after one Kai day without a change in the sample and decreases more slowly after that.</p>:<p>Each Neuron covers $0.002 of inference. Savings on completed replies lower the forecast. Each saving fades evenly over 24 hours. The rate is five times forecast cost, rounded up to a millionth of a dollar with a $0.002 minimum.</p>)}
    <small>{point.samplePulse?"The sample uses completed measurements from recent settlements.":"When the 24-hour window is empty, the opening rate applies and the cost shown is from the latest measured UTC day."} Cost per reply uses completed replies, which can take multiple calls. Target gross margin on inference is 80%. Opening estimate $0.01 until measured. History connects recorded prices across quiet periods. Live shows the most recent pulses.</small>
   </details>
    {history}
   </>}
  </section>;
});
