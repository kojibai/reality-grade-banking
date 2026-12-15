import {useMemo, useState, useSyncExternalStore, type ReactNode} from "react";
import {epochMsFromPulse} from "../../../native/receiz/app/utils/kai_pulse";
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

export function NeuronTimeline({recent,pulse,children,reset}:{
  recent:readonly Reading[];pulse?:number;children:ReactNode;reset:()=>void;
}){
  const points=usePriceTimeline(recent);
  const [all,showAll]=useState(true);
  const [selection,inspect]=useState<number>();
  const samples=useMemo(()=>points.map(([p,value])=>({index:p-points[0][0],value})),[points]);
  if(points.length<2)return children;
  const [start,opening]=points[0], [end]=points[points.length-1];
  const index=selection===undefined?-1:points.findIndex(([p])=>p===selection);
  const [at,price]=points[index]??points[points.length-1];
  const change=100*(price/opening-1);
  const describe=(i:number)=>date(points[i][0]).toLocaleString()+" · "+usd(points[i][1])+" · Pulse "+points[i][0].toLocaleString();
  return <>
    <section className={styles.history} aria-label="Neuron price history">
      <header><strong>Price history</strong>
        <button type="button" aria-pressed={all} onClick={()=>{reset();showAll(true);}}>All time</button>
        <button type="button" aria-pressed={!all} onClick={()=>{inspect(undefined);showAll(false);}}>Live</button>
      </header>
      {all&&<>
        <div><span>{index>=0?usd(price):"Since opening"}</span><span>{change>0?"+":""}{change.toFixed(2)}%</span></div>
        <NeuronPlot samples={samples} slots={end-start+1} selected={index} pulse={end===pulse?pulse:undefined}
          name="Inspect Neuron price history" describe={describe}
          inspect={i=>inspect(i===undefined?undefined:points[i]?.[0])}/>
        <div>{index>=0?<small>{date(at).toLocaleString()} · Pulse {at.toLocaleString()}</small>:<>
          <small>{date(start).toLocaleDateString()} · {usd(opening)}</small>
          <small>{end===pulse?"Now":date(end).toLocaleDateString()}</small>
        </>}</div>
      </>}
    </section>
    {!all&&children}
  </>;
}
