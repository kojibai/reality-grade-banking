import { NeuronPlot } from "./NeuronPlot";
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import styles from "./NeuronHistory.module.css";

import {dayMs,iso,knownDays,readDays,subscribeDays,type Day} from "./neuron-days";
const serverDays=()=>undefined;
const metrics=["Reply","Call","Margin"] as const;
const usd=(n:number)=>"$"+(n/1e6).toFixed(6);
const date=(day:string)=>new Date(day).toLocaleDateString(undefined,{month:"short",day:"numeric",timeZone:"UTC"});
function summarize(rows:Day[]){
  let cost=0,messages=0,units=0,attempts=0,incomplete=0;
  for(const d of rows){
    cost+=Number(d.cost); units+=Number(d.units); messages+=d.messages; attempts+=d.attempts; incomplete+=d.incomplete;
  }
  return {cost,messages,units,attempts,incomplete};
}
export const NeuronHistory=memo(function NeuronHistory({price,active=true,today}:{price?:number;active?:boolean;today:string}){
  const [selection,inspect]=useState<number>();
  const [days,setDays]=useState(30);
  const [metric,select]=useState<typeof metrics[number]>("Reply");
  const data=useSyncExternalStore(subscribeDays,knownDays,serverDays);
  const [failed,fail]=useState(false);
  const [exportOpen,showExport]=useState(false);
  const [generation,retry]=useState(0);
  const attempted=useRef(0);
  useEffect(()=>{
    if(!active)return;
    let watching=true;
    const automatic=attempted.current===generation;
    attempted.current=generation;
    void readDays(today,true,automatic).then(()=>{if(watching)fail(false);},()=>{if(watching)fail(true);});
    return ()=>{watching=false;};
  },[generation,active,today]);
  const marginPrice=metric==="Margin"?price:undefined;
  const series=useMemo(()=>{
    if(!data)return null;
    const from=Date.parse(data.day)-days*dayMs;
    const rows=data.rows.filter(d=>Date.parse(d.day)>=from&&d.day<data.day);
    const total=summarize(rows);
    const fmt=(value:number)=>metric==="Margin"?value.toFixed(2)+"%":usd(value);
    const measure=(r:ReturnType<typeof summarize>)=>marginPrice!==undefined?100*(1-r.cost/(r.units*marginPrice)):
      r.cost/(metric==="Reply"?r.messages:r.attempts);
    const samples=rows.filter(r=>r.messages>0&&Number(r.units)>0).map(row=>({
      index:(Date.parse(row.day)-from)/dayMs,value:measure(summarize([row])),count:row.messages,day:row.day
    }));
    return {from,rows,total,fmt,measure,samples};
  },[data,days,metric,marginPrice]);
  if(!series||!data)return failed?<button type="button" onClick={()=>retry(n=>n+1)}>Retry cost history</button>:null;
  const {from,rows,total,fmt,measure,samples}=series;
  const current=selection===undefined?undefined:samples[selection];
  const description=(i:number)=>date(samples[i].day)+" · "+fmt(samples[i].value)+" · "+samples[i].count.toLocaleString()+" replies";
  const csv=exportOpen?["day_utc,cost_usd_micros,neurons,replies,calls,incomplete",...rows.map(r=>[r.day,r.cost,r.units,r.messages,r.attempts,r.incomplete].join(","))].join("\n"):"";
  return <section className={styles.history}>
    <header><strong>{metric==="Margin"?"Margin at shown price":metric==="Call"?"Cost per inference":"Cost per reply"}</strong>
      {[7,30,90].map(n=><button key={n} type="button" aria-pressed={days===n} onClick={()=>{inspect(undefined);setDays(n);}}>{n}D</button>)}
    </header>
    {samples.length?<><div><b>{fmt(current?.value??measure(total))}</b>
      <small>{current?date(current.day):days+"D avg"} · {(current?.count??total.messages).toLocaleString()} replies</small></div>
      <NeuronPlot samples={samples} slots={days} selected={selection??-1} inspect={inspect}
        name={"Inspect daily "+metric.toLowerCase()+" history"} describe={description}/>
      <div><small>{date(iso(from))}</small><small>Bars · replies</small><small>{date(iso(Date.parse(data.day)-dayMs))}</small></div>
      <nav>{metrics.map(key=><button type="button" key={key} disabled={key==="Margin"&&price===undefined} aria-pressed={key===metric} onClick={()=>{inspect(undefined);select(key);}}>{key}</button>)}</nav>
    </>:<p>No completed days with measured replies yet.</p>}
    <p>Completed days · UTC{data.day!==today&&" · Through "+date(iso(Date.parse(data.day)-dayMs))}{total.incomplete>0?" · "+total.incomplete.toLocaleString()+" incomplete requests excluded":""}</p>
    {failed&&data.day!==today&&<button type="button" onClick={()=>retry(n=>n+1)}>Refresh cost history</button>}
    <details onToggle={e=>showExport(e.currentTarget.open)}><summary>See the math &amp; export</summary>
      <p>{usd(total.cost)} across {total.attempts.toLocaleString()} calls and {total.units.toLocaleString()} Neurons. Each average divides total cost by the matching count. Margin uses the displayed price across all measured usage.</p>
      <a download={"twin-neurons-"+days+"d.csv"} href={"data:text/csv;charset=utf-8,"+encodeURIComponent(csv)}>Export daily data · UTC</a>
    </details>
  </section>;
});
