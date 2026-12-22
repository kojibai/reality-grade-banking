import { useId, useMemo, useState, type PointerEvent } from 'react';
import { CHART_PERIODS, sampleChartIndices, type ChartPeriod, type ChartTimeRange } from '../core/chart-history';
export type { ChartPeriod } from '../core/chart-history';
// Format SVG coordinates only. Inspection retains full precision and every step.
const plot = (value:number) => Math.round(value * 1000) / 1000;
// Step charts expose every source position. Smooth charts expose the sampled
// vertices only. Look up the nearest one without retaining a point per step.
function nearestPosition(count:number,target:number,coordinate:(i:number)=>number){
  if(target>=coordinate(count-1))return count-1;
  let lo=0,hi=count-1;
  while(lo<hi){const mid=(lo+hi)>>>1;if(coordinate(mid)<target)lo=mid+1;else hi=mid;}
  return lo>0&&target-coordinate(lo-1)<=coordinate(lo)-target?lo-1:lo;
}
export function ValueChart({ values, times, timeRange, minimumSpan = 1, compact = false, color = 'blue', interpolation = 'smooth',label = 'Account balance', description, onInspect, tooltip }: { values: number[]; times?: number[]; timeRange?: ChartTimeRange; minimumSpan?: number; compact?: boolean; color?: 'blue' | 'green' | 'red' | 'navy'; interpolation?:'smooth'|'step';label?: string; description?: string; onInspect?: (value: number) => void; tooltip?: (index: number) => { value: string; label: string } }) {
  const gradient = useId().replace(/:/g, ''), [active, setActive] = useState<number | null>(null);
  const width = 320, height = compact ? 66 : 124, pad = compact ? 6 : 12;
  const geometry = useMemo(() => {
    if (!values.length || values.some(value => !Number.isFinite(value))) return null;
    let min = values[0], max = values[0]; for (const value of values) { min = Math.min(min, value); max = Math.max(max, value); }
    const span = Math.max(max - min, minimumSpan);
    const validTimes=times?.length===values.length&&times.every((time,index)=>Number.isFinite(time)&&(!index||time>=times[index-1]));
    const domain=timeRange&&Number.isFinite(timeRange.start)&&Number.isFinite(timeRange.end)&&timeRange.end>timeRange.start?timeRange:undefined;
    const start=domain?.start??times?.[0],end=domain?.end??times?.at(-1);
    const timed=Boolean(validTimes&&start!==undefined&&end!==undefined&&end>start);
    const x = (index: number) => !timed&&values.length===1 ? width/2 : pad+(timed?Math.max(0,Math.min(1,(times![index]-start!)/(end!-start!))):index/(values.length-1))*(width-pad*2);
    const y = (index: number) => max === min ? height / 2 : height - pad - (values[index] - min) / span * (height - pad * 2);
    const indices=interpolation==='step'?undefined:sampleChartIndices(values, compact ? 96 : 320,validTimes?times:undefined);
    const count=indices?.length??values.length;
    const indexAt=(i:number)=>indices?indices[i]:i;
    const xAt=(i:number)=>x(indexAt(i));
    const pointAt=(i:number)=>{const index=indexAt(i);return {index,x:x(index),y:y(index)};};
    const first=pointAt(0),last=pointAt(count-1);
    // Retain exact inspection values. Round only the serialized SVG coordinates.
    let path=count===1?`M${pad},${first.y} L${width-pad},${first.y}`:`M${first.x},${first.y}`;
    if(!indices){
      const segments=new Array<string>(count);
      segments[0]=path;
      for(let i=1;i<count;i++)segments[i]=`H${plot(x(i))} V${plot(y(i))}`;
      path=segments.join(' ');
    }else{
      let prev=first;
      for(let i=1;i<count;i++){
        const point=pointAt(i),mid=(prev.x+point.x)/2;
        path+=` C${mid},${prev.y} ${mid},${point.y} ${point.x},${point.y}`;
        prev=point;
      }
    }
    return {count,indexAt,xAt,pointAt,first,last,path,timed,start,end};
  }, [values, times, timeRange, minimumSpan, compact, height, pad,interpolation]);
  if (!geometry) return <div className="chart-empty">Value history will appear here.</div>;
  const {count,indexAt,xAt,pointAt,first,last,path}=geometry;
  const selectedPosition=active===null?null:nearestPosition(count,Math.min(active,values.length-1),indexAt);
  const selected=selectedPosition===null?null:pointAt(selectedPosition),index=selected?.index??null;
  const detail = index === null ? null : tooltip?.(index) ?? { value: new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(values[index]), label };
  const inspect = (event: PointerEvent<SVGSVGElement>) => {
    if (compact) return; const bounds = event.currentTarget.getBoundingClientRect(); if (!bounds.width) return;
    const proportion = Math.max(0, Math.min(1, ((event.clientX - bounds.left) / bounds.width * width - pad) / (width - pad * 2)));
    // Inspect the actual displayed vertices, using their exact carried values.
    // An omitted source point is not necessarily on the smoothed display line.
    const next=indexAt(nearestPosition(count,pad+proportion*(width-pad*2),xAt));
    setActive(next); onInspect?.(values[next]);
  };
  return <div className={`value-chart ${compact ? 'compact' : ''} ${color}`}>
    {selected && detail && <div className="chart-tooltip" role="status" style={{ left: `${Math.max(23, Math.min(77, selected.x / width * 100))}%` }}><strong>{detail.value}</strong><span>{detail.label}</span></div>}
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" tabIndex={compact ? undefined : 0} data-range-start={geometry.timed?geometry.start:undefined} data-range-end={geometry.timed?geometry.end:undefined} aria-description={description} aria-label={`${label}, from ${values[0]} to ${values.at(-1)}`} onPointerMove={inspect} onPointerDown={inspect} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)} onKeyDown={event => { if (compact || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const at=selectedPosition??count-1,position=event.key==='Home'?0:event.key==='End'?count-1:Math.max(0,Math.min(count-1,at+(event.key==='ArrowLeft'?-1:1))),next=indexAt(position); setActive(next); onInspect?.(values[next]); }}>
      <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".19" /><stop offset="100%" stopColor="currentColor" stopOpacity=".015" /></linearGradient></defs>
      {count > 1 && <path d={`${path} L${last.x},${height} L${first.x},${height} Z`} fill={`url(#${gradient})`} />}
      <path d={path} fill="none" stroke="currentColor" strokeWidth={compact ? 2.7 : 2.2} strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r={compact ? 0 : 3.3} fill="currentColor" />
      {selected && <g><line x1={selected.x} y1="0" x2={selected.x} y2={height} stroke="currentColor" strokeDasharray="3 3" opacity=".3" /><circle cx={selected.x} cy={selected.y} r="4" fill="currentColor" /></g>}
    </svg>
  </div>;
}
export function Periods({ value, onChange }: { value: ChartPeriod; onChange: (period: ChartPeriod) => void }) { return <div className="periods" aria-label="Chart period">{CHART_PERIODS.map(period => <button key={period} aria-pressed={value === period} className={value === period ? 'active' : ''} onClick={() => onChange(period)}>{period === 'ALL' ? 'All' : period}</button>)}</div>; }
