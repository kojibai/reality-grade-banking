import { NeuronPlot } from "./NeuronPlot";
import { memo, useEffect, useMemo, useState } from "react";
import styles from "./NeuronHistory.module.css";

type Day={day:string;cost:string;units:string;messages:number;attempts:number;incomplete:number};
type History={day:string;rows:Day[]};
const dayMs=86400000;
const iso=(time:number)=>new Date(time).toISOString().slice(0,10);
const metrics=["Reply","Call","Margin"] as const;
const usd=(n:number)=>"$"+(n/1e6).toFixed(6);
const date=(day:string)=>new Date(day).toLocaleDateString(undefined,{month:"short",day:"numeric",timeZone:"UTC"});
function readDay(row:Day){
  return /^\d{4}-\d{2}-\d{2}$/.test(row.day)&&Number.isFinite(Date.parse(row.day))&&
    /^\d{1,19}$/.test(row.cost)&&/^\d{1,19}$/.test(row.units)&&
    [row.messages,row.attempts,row.incomplete].every(n=>Number.isSafeInteger(n)&&n>=0)&&row.attempts>=row.messages;
}
function summarize(rows:Day[]){
  let cost=0,messages=0,units=0,attempts=0,incomplete=0;
  for(const d of rows){
    cost+=Number(d.cost); units+=Number(d.units); messages+=d.messages; attempts+=d.attempts; incomplete+=d.incomplete;
  }
  return {cost,messages,units,attempts,incomplete};
}
export const NeuronHistory=memo(function NeuronHistory({price,active=true,today}:{price:number;active?:boolean;today:string}){
  const [selection,inspect]=useState<number>();
  const [days,setDays]=useState(30);
  const [metric,select]=useState<typeof metrics[number]>("Reply");
  const [data,set]=useState<History>();
  const [failed,fail]=useState(false);
  const [exportOpen,showExport]=useState(false);
  const [generation,retry]=useState(0);
  useEffect(()=>{
    if(!active)return;
    const controller=new AbortController();
    void fetch("https://receiz.com/api/usage/neurons/history",{credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal,redirect:"error"})
      .then(async response=>{
        if(!response.ok) throw Error();
        const h:History=await response.json();
        if(!Number.isFinite(Date.parse(h.day))||!Array.isArray(h.rows)||h.rows.length>90||
            !h.rows.every(readDay)||new Set(h.rows.map(d=>d.day)).size!==h.rows.length)throw Error();
        h.rows.sort((a,b)=>a.day.localeCompare(b.day));
        if(!controller.signal.aborted){set(h);fail(false);}
      }).catch(()=>{if(!controller.signal.aborted)fail(true);});
    return ()=>controller.abort();
  },[generation,active,today]);
  const series=useMemo(()=>{
    if(!data)return null;
    const from=Date.parse(data.day)-days*dayMs;
    const rows=data.rows.filter(d=>Date.parse(d.day)>=from&&d.day<data.day);
    const total=summarize(rows);
    const fmt=(value:number)=>metric==="Margin"?value.toFixed(2)+"%":usd(value);
    const measure=(r:ReturnType<typeof summarize>)=>metric==="Margin"?100*(1-r.cost/(r.units*price)):
      r.cost/(metric==="Reply"?r.messages:r.attempts);
    const samples=rows.filter(r=>r.messages>0&&Number(r.units)>0).map(row=>({
      index:(Date.parse(row.day)-from)/dayMs,value:measure(summarize([row])),count:row.messages,day:row.day
    }));
    return {from,rows,total,fmt,measure,samples};
  },[data,days,metric,price]);
  if(!series||!data)return failed?<button type="button" onClick={()=>retry(n=>n+1)}>Retry cost history</button>:null;
  const {from,rows,total,fmt,measure,samples}=series;
  const current=selection===undefined?undefined:samples[selection];
  const description=(i:number)=>date(samples[i].day)+" · "+fmt(samples[i].value)+" · "+samples[i].count.toLocaleString()+" replies";
  const csv=exportOpen?["day_utc,cost_usd_micros,neurons,replies,calls,incomplete",...rows.map(r=>[r.day,r.cost,r.units,r.messages,r.attempts,r.incomplete].join(","))].join("\n"):"";
  return <section className={styles.history}>
    <header><strong>{metric==="Margin"?"Margin at current price":metric==="Call"?"Cost per inference":"Cost per reply"}</strong>
      {[7,30,90].map(n=><button key={n} type="button" aria-pressed={days===n} onClick={()=>{inspect(undefined);setDays(n);}}>{n}D</button>)}
    </header>
    {samples.length?<><div><b>{fmt(current?.value??measure(total))}</b>
      <small>{current?date(current.day):days+"D avg"} · {(current?.count??total.messages).toLocaleString()} replies</small></div>
      <NeuronPlot samples={samples} slots={days} selected={selection??-1} inspect={inspect}
        name={"Inspect daily "+metric.toLowerCase()+" history"} describe={description}/>
      <div><small>{date(iso(from))}</small><small>Bars · replies</small><small>{date(iso(Date.parse(data.day)-dayMs))}</small></div>
      <nav>{metrics.map(key=><button type="button" key={key} aria-pressed={key===metric} onClick={()=>{inspect(undefined);select(key);}}>{key}</button>)}</nav>
    </>:<p>No completed days with measured replies yet.</p>}
    <p>Completed days · UTC{total.incomplete>0?" · "+total.incomplete.toLocaleString()+" incomplete requests excluded":""}</p>
    <details onToggle={e=>showExport(e.currentTarget.open)}><summary>See the math &amp; export</summary>
      <p>{usd(total.cost)} across {total.attempts.toLocaleString()} calls and {total.units.toLocaleString()} Neurons. Each average divides total cost by the matching count. Margin uses the current price across all measured usage.</p>
      <a download={"twin-neurons-"+days+"d.csv"} href={"data:text/csv;charset=utf-8,"+encodeURIComponent(csv)}>Export daily data · UTC</a>
    </details>
  </section>;
});
