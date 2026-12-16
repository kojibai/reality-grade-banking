import {useMemo, useState, useSyncExternalStore, type ReactNode} from "react";
import {epochMsFromPulse} from "../../../native/receiz/app/utils/kai_pulse";
import {CHART_PERIODS,chartPeriodBounds,chartDateLabel,type ChartPeriod} from "../../core/chart-history";
import {knownDays, priceTimeline, subscribeDays} from "./neuron-days";
import {NeuronPlot} from "./NeuronPlot";
import styles from "./NeuronHistory.module.css";

const server=()=>undefined;
type Reading={pulse:number;price:number};
const date=(pulse:number)=>new Date(Number(epochMsFromPulse(pulse)));
const usd=(price:number)=>"$"+(price/1e6).toFixed(6);

// A display-only join. Historical quotes have no pool, inference data or
// funding authority. The live panel continues to own the executable rate.
export function usePriceTimeline(recent:readonly Reading[]){
  const prices=useSyncExternalStore(subscribeDays,knownDays,server)?.prices;
  return useMemo(()=>priceTimeline(prices,recent),[prices,recent]);
}

export function neuronWindow(all:readonly [number,number][],range:ChartPeriod){
    // Use the same elapsed windows as the account chart. Only convert
    // endpoints and the binary search path, not every archived pulse.
    const at=(i:number)=>({at:date(all[i][0]).toISOString()});
    const bounds=chartPeriodBounds([at(0),at(all.length-1)],range);
    let lo=0,hi=all.length-1;
    if(bounds&&range!=='ALL')while(lo<hi){
      const mid=(lo+hi)>>1;
      if(date(all[mid][0]).getTime()<bounds.start)lo=mid+1;else hi=mid;
    }
    return {lo,bounds};
}

export function NeuronTimeline({recent,pulse,children,reset}:{
  recent:readonly Reading[];pulse?:number;children:ReactNode;reset:()=>void;
}){
  const timeline=usePriceTimeline(recent);
  const [range,choose]=useState<ChartPeriod|'Live'>('ALL');
  const [selection,inspect]=useState<number>();
  const {points,samples,bounds}=useMemo(()=>{
    const all=timeline.length?timeline:recent.map(p=>[p.pulse,p.price] as [number,number]);
    if(!all.length||range==='Live')return {points:[],samples:[],bounds:undefined};
    const {lo,bounds}=neuronWindow(all,range);
    const points=lo?all.slice(lo):all;
    const samples=points.map(([p,value])=>({index:points.length===1?1:p-points[0][0],value}));
    return {points,samples,bounds};
  },[timeline,recent,range]);
  if(!timeline.length&&!recent.length)return children;
  const [start,opening]=points[0]??[0,1], [end]=points[points.length-1]??[0];
  const index=selection===undefined?-1:points.findIndex(([p])=>p===selection);
  const [at,price]=points[index]??points[points.length-1]??[0,0];
  const change=100*(price/opening-1);
  const describe=(i:number)=>date(points[i][0]).toLocaleString()+" · "+usd(points[i][1])+" · Pulse "+points[i][0].toLocaleString();
  const label=(p:number)=>chartDateLabel(date(p).getTime(),range==='Live'?'1D':range,bounds);
  return <>
    <section className={styles.history} aria-label="Neuron price history">
      <header className={styles.title}><strong>Price history</strong>
        <button type="button" aria-pressed={range==='Live'} disabled={!recent.length}
          onClick={()=>{inspect(undefined);reset();choose('Live');}}>Live</button>
      </header>
      <nav className={styles.ranges} aria-label="Price chart period">
        {CHART_PERIODS.map(period=><button key={period} type="button" aria-pressed={range===period}
          aria-label={period==='ALL'?'All time':period} onClick={()=>{reset();inspect(undefined);choose(period);}}>{period==='ALL'?'ALL':period}</button>)}
      </nav>
      {range!=='Live'&&points.length>0&&<>
        <div><span>{index>=0?usd(price):range==='ALL'&&timeline.length?"Since opening":range==='ALL'?"Available history":range+" change"}</span>
          <span>{points.length<2?'One observation':(change>0?"+":"")+change.toFixed(Math.abs(change)<0.01&&change!==0?4:2)+"%"}</span></div>
        <NeuronPlot samples={samples} slots={Math.max(2,end-start+1)} selected={index} pulse={end===pulse?pulse:undefined}
          name="Inspect Neuron price history" describe={describe}
          inspect={i=>inspect(i===undefined?undefined:points[i]?.[0])}/>
        <div>{index>=0?<small>{date(at).toLocaleString()} · Pulse {at.toLocaleString()}</small>:<>
          <small>{label(start)} · {usd(opening)}</small>
          {points.length>1&&<small>{end===pulse?"Now":label(end)}</small>}
        </>}</div>
      </>}
    </section>
    {range==='Live'&&children}
  </>;
}
