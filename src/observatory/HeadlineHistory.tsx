import {chartPointIndex,chartScrub,ChartTooltip} from './ChartScrub';
import {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowUpRight, X} from 'lucide-react';
import {sampleChartIndices} from '../core/chart-history';
import {visibleHistory, type HistoryPoint} from './circulation-history';
import {periodBounds, periods, type Period} from './activity';

export const headlineNames = {
  cap: 'Global market cap',
  assets: 'Assets in circulation',
  hours: 'Witnessed hours',
  ledger: 'Public ledger records',
} as const;
const destinations = {
  cap: {label:'Open Global Market Cap', href:'/market-cap/'},
  assets: {label:'Explore assets', href:'/explore/'},
  hours: {label:'Open Audience', href:'#obs-audience'},
  ledger: {label:'Open Public Ledger', href:'/ledger/'},
} as const;
export type Headline = keyof typeof headlineNames;
export type {HistoryPoint} from './circulation-history';

const dates = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
const times = new Intl.DateTimeFormat('en-GB', {hour:'2-digit', minute:'2-digit', timeZone:'UTC'});
const exactTime = new Intl.DateTimeFormat('en-GB', {hour:'2-digit', minute:'2-digit', second:'2-digit', fractionalSecondDigits:3,timeZone:'UTC'});
const units = new Intl.NumberFormat('en-US', {maximumFractionDigits:1});
const dollars = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
const notes: Record<Headline,string> = {
  cap: 'Public share capitalization at each recorded valuation.',
  assets: 'Includes profile Originals, published Originals, and collectibles from their carried issuance dates.',
  hours: 'Combined viewing and streaming hours reported by public profiles.',
  ledger: 'Cumulative public records. Pack history uses the recorded pack time or card issuance. Score summaries use the observation time.',
};

export function HeadlineHistory({metric, detail, points, onClose}: {
  metric: Headline; detail?:string; points: readonly HistoryPoint[]; onClose: ()=>void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [period,setPeriod] = useState<Period>('All');
  const [picked,setPicked] = useState<number|null>(null);
  useEffect(()=>{if (dialog.current && !dialog.current.open) dialog.current.showModal();},[]);
  const end=points.at(-1)?.at??0;
  const first=points[0]?.at??end;
  const start=Math.max(first,periodBounds(first,period,end).start);
  const rows = useMemo(()=>visibleHistory(points,start,end),[points,start,end]);
  const plot = useMemo(()=>{
    if (!rows.length) return null;
    const values=rows.map(p=>p.value);
    let low=values[0], high=low;
    for(const value of values){low=Math.min(low,value); high=Math.max(high,value);}
    const x=(at:number)=>end===start?100:100*(at-start)/(end-start);
    const y=(v:number)=>high===low?50:92-84*(v-low)/(high-low);
    const step=metric!=='cap';
    const indices=metric==='assets'||metric==='hours'?rows.keys():sampleChartIndices(values,240,rows.map(p=>p.at));
    const parts:string[]=[];
    for(const i of indices){
      const px=x(rows[i].at).toFixed(3), py=y(values[i]).toFixed(3);
      parts.push(i===0?'M'+px+','+py:step?'H'+px+'V'+py:'L'+px+','+py);
    }
    const path=rows.length===1?'M0,'+y(values[0])+' H100':parts.join(' ');
    return {path,area:path+' V100 H0 Z',x,y,low,high};
  },[rows,start,end,metric]);
  const i=picked===null?rows.length-1:Math.min(picked,rows.length-1);
  const point=rows[i];
  const observedAt=point?.observedAt??point?.at;
  const format=(value:number)=>metric==='cap'?dollars.format(value):units.format(value)+(metric==='hours'?' h':'');
  const label=(at:number)=>(end-start<86400000?times:dates).format(at);
  const readingTime=metric==='assets'?exactTime:times;
  return <dialog className="obs-headline-dialog" aria-labelledby="obs-headline-title" ref={dialog} onClose={onClose}
    onClick={event=>{if(event.target===dialog.current){const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.current?.close();}}}>
    <div className="obs-headline-heading"><h2 id="obs-headline-title">{headlineNames[metric]}</h2>
      <button type="button" aria-label="Close chart" autoFocus onClick={()=>dialog.current?.close()}><X size={19} aria-hidden="true"/></button></div>
    {point&&plot&&observedAt!==undefined?<><output className="obs-headline-reading"><strong>{format(point.value)}</strong>{metric==='assets'&&<small>By exact issuance coordinate</small>}<time dateTime={new Date(observedAt).toISOString()}>{point.observedAt!==undefined?'Last recorded ':''}{dates.format(observedAt)} · {readingTime.format(observedAt)} UTC</time></output>
      <div className="obs-headline-ranges" role="group" aria-label="History range">{periods.map(p=><button key={p} type="button" aria-pressed={period===p} onClick={()=>{setPeriod(p);setPicked(null);}}>{p==='All'?'All time':p}</button>)}</div>
      <div className="obs-headline-scale"><span>Low {format(plot.low)}</span><span>High {format(plot.high)}</span></div>
      <div className="obs-headline-field obs-scrub-field" {...chartScrub(fraction=>setPicked(chartPointIndex(rows,start+(end-start)*fraction,metric==='cap')))}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={headlineNames[metric]+' history, '+dates.format(start)+' to '+dates.format(end)}>
          {[8,50,92].map(y=><line key={y} x1="0" x2="100" y1={y} y2={y}/>)}
          {plot.path&&<><path className="obs-headline-area" d={plot.area}/><path className="obs-headline-line" d={plot.path}/></>}
        </svg>
        {picked!==null&&<ChartTooltip x={plot.x(point.at)} value={format(point.value)} at={observedAt}
          label={dates.format(observedAt)+' · '+readingTime.format(observedAt)+' UTC'}/>}
        <i className="obs-headline-cursor" style={{left:plot.x(point.at)+'%'}}/><i className="obs-headline-dot" style={{left:plot.x(point.at)+'%',top:plot.y(point.value)+'%'}}/>
      </div>
      <div className="obs-headline-dates"><time>{label(start)}</time><time>{label(end)}</time></div>
      <input type="range" aria-label="Inspect historical reading" aria-valuetext={format(point.value)+', recorded '+dates.format(observedAt)+' '+readingTime.format(observedAt)+' UTC'} min={0} max={Math.max(0,rows.length-1)} disabled={rows.length<2} value={Math.max(0,i)} onChange={e=>setPicked(Number(e.target.value))}/>
      {notes[metric]&&<p>{notes[metric]}</p>}</>:<p>No dated readings are available yet.</p>}
    {detail&&<p className="obs-reading-detail">{detail}</p>}
    <footer className="obs-headline-footer"><a href={destinations[metric].href} onClick={()=>dialog.current?.close()}>
      {destinations[metric].label}<ArrowUpRight size={16} aria-hidden="true"/>
    </a></footer>
  </dialog>;
}
