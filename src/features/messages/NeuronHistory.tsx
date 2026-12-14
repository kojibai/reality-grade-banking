import { useEffect, useState } from "react";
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
export function NeuronHistory({price,active=true}:{price:number;active?:boolean}){
  const [days,setDays]=useState(30);
  const [metric,select]=useState<typeof metrics[number]>("Reply");
  const [data,set]=useState<History>();
  const [failed,fail]=useState(false);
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
        if(!controller.signal.aborted){set(h);fail(false);}
      }).catch(()=>{if(!controller.signal.aborted)fail(true);});
    return ()=>controller.abort();
  },[generation,active]);
  if(!data)return failed?<button type="button" onClick={()=>retry(n=>n+1)}>Retry cost history</button>:null;
  const from=Date.parse(data.day)-days*dayMs;
  const rows=data.rows.filter(d=>Date.parse(d.day)>=from&&d.day<data.day);
  const total=summarize(rows);
  const fmt=(value:number)=>metric==="Margin"?value.toFixed(2)+"%":usd(value);
  const measure=(r:ReturnType<typeof summarize>)=>metric==="Margin"?100*(1-r.cost/(r.units*price)):
    r.cost/(metric==="Reply"?r.messages:r.attempts);
  const samples=rows.filter(r=>r.messages>0&&Number(r.units)>0).map(row=>({
    index:(Date.parse(row.day)-from)/dayMs,value:measure(summarize([row])),count:row.messages
  }));
  const max=Math.max(...samples.map(r=>r.value)),min=Math.min(...samples.map(r=>r.value));
  const volume=Math.max(...samples.map(r=>r.count));
  const x=(index:number)=>6+index*298/(days-1);
  const y=(value:number)=>max===min?31:55-49*(value-min)/(max-min);
  const csv=["day_utc,cost_usd_micros,neurons,replies,calls,incomplete",...rows.map(r=>[r.day,r.cost,r.units,r.messages,r.attempts,r.incomplete].join(","))].join("\n");
  return <section className={styles.history}>
    <header><strong>{metric==="Margin"?"Margin at current price":metric==="Call"?"Cost per inference":"Cost per reply"}</strong>
      {[7,30,90].map(n=><button key={n} type="button" aria-pressed={days===n} onClick={()=>setDays(n)}>{n}D</button>)}
    </header>
    {samples.length?<><div><b>{fmt(measure(total))}</b><small>{days}D avg · {total.messages.toLocaleString()} replies</small></div>
      <svg viewBox="0 0 310 96" role="img" aria-label={fmt(min)+" to "+fmt(max)+", gaps indicate no measured replies"}>
        <path d="M5 6H305 M5 55H305" stroke="currentColor" strokeDasharray="2 4" opacity=".22"/>
        <path d={samples.map((r,i)=>(i&&r.index===samples[i-1].index+1?"L":"M")+x(r.index)+" "+y(r.value)).join(" ")}
          fill="none" stroke="currentColor" strokeWidth="2"/>
        {samples.map(r=><g key={r.index}><circle cx={x(r.index)} cy={y(r.value)} r="1.6" fill="currentColor"/>
          <rect fill="currentColor" opacity=".25" x={x(r.index)-90/days} width={180/days} y={93-r.count/volume*29} height={r.count/volume*29}/></g>)}
      </svg>
      <div><small>{date(iso(from))}</small><small>Bars · replies</small><small>{date(iso(Date.parse(data.day)-dayMs))}</small></div>
      <nav>{metrics.map(key=><button type="button" key={key} aria-pressed={key===metric} onClick={()=>select(key)}>{key}</button>)}</nav>
    </>:<p>No completed days with measured replies yet.</p>}
    <p>{total.incomplete.toLocaleString()} incomplete requests excluded.</p>
    <details><summary>See the math &amp; export</summary>
      <p>{usd(total.cost)} across {total.attempts.toLocaleString()} calls and {total.units.toLocaleString()} Neurons. Each average divides total cost by the matching count. Margin uses the current price across all measured usage.</p>
      <a download={"twin-neurons-"+days+"d.csv"} href={"data:text/csv;charset=utf-8,"+encodeURIComponent(csv)}>Export daily data · UTC</a>
    </details>
  </section>;
}
