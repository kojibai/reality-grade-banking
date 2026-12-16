import { memo, useId, useMemo } from "react";
import styles from "./NeuronPlot.module.css";

type Sample = { index:number; value:number; count?:number };
type Props = {
  samples:Sample[];
  slots:number;
  name:string;
  describe:(n:number)=>string;
  selected:number;
  inspect:(n:number | undefined)=>void;
  pulse?:number;
};

const x = (slot:number, slots:number) => 7 + 300 * slot / (slots - 1);

function geometry(samples:Sample[], slots:number) {
  let min=Infinity,max=-Infinity,volume=1;
  for(const row of samples){
    min=Math.min(min,row.value);
    max=Math.max(max,row.value);
    volume=Math.max(volume,row.count??0);
  }
  // Connect observations at their real positions. Only measured samples
  // supply volume, pointer targets and accessible values.
  const dots=samples.map(({index,value,count})=>({
    index,x:x(index,slots),y:max===min?38:68-60*(value-min)/(max-min),bar:29*(count??0)/volume,
  }));
  const line="M"+dots.map(p=>p.x+" "+p.y).join("L");
  const area=dots.length>1?line+"V77H"+dots[0].x+"Z":"";
  return {dots,line,area};
}

export function NeuronPlot({samples,slots,name,describe,selected,inspect,pulse}:Props) {
  const gradient=useId();
  const {dots,line,area}=useMemo(()=>geometry(samples,slots),[samples,slots]);
  const last=dots.length-1;
  if(last<0)return null;
  const inspecting=selected>=0&&selected<=last;
  const current=inspecting?selected:last;
  const dot=dots[current],head=dots[last];
  const bars=samples[0]?.count!==undefined;
  const height=bars?112:78;
  const follow=()=>inspect(undefined);
  function move(event:React.PointerEvent<SVGSVGElement>){
    if(!event.isPrimary)return;
    // WebKit can send a stationary mouse move when the chart opens under a tap.
    if(event.type==="pointermove"&&event.pointerType==="mouse"&&!event.buttons&&
       event.movementX===0&&event.movementY===0)return;
    const rect=event.currentTarget.getBoundingClientRect();
    if(!rect.width)return;
    const at=314*(event.clientX-rect.left)/rect.width;
    // Binary search the observed points, never interpolate a missing quote.
    let a=0,b=last;
    while(a<b){
      const mid=(a+b)>>1;
      if(at>(dots[mid].x+dots[mid+1].x)/2)a=mid+1;
      else b=mid;
    }
    if(a!==selected)inspect(a);
  }
  return <svg className={styles.plot} viewBox={"0 0 314 "+height} width="100%"
    role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={last}
    aria-valuenow={current} aria-valuetext={describe(current)}
    onKeyDown={event=>{
      const next:Record<string,number>={ArrowRight:current+1,ArrowUp:current+1,ArrowLeft:current-1,
        ArrowDown:current-1,Home:0,End:last,PageUp:current+10,PageDown:current-10};
      if(event.key==="Escape"&&inspecting){
        event.preventDefault();
        event.stopPropagation();
        follow();
        return;
      }
      if(!Object.hasOwn(next,event.key))return;
      event.preventDefault();
      inspect(Math.max(0,Math.min(last,next[event.key])));
    }}
    onPointerDown={event=>{
      if(event.isPrimary&&event.button===0){ event.currentTarget.setPointerCapture(event.pointerId); move(event); }
    }}
    onPointerMove={move} onPointerUp={follow} onPointerCancel={follow} onPointerLeave={follow} onBlur={follow}>
    <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".18"/>
      <stop offset="1" stopColor="currentColor" stopOpacity=".01"/>
    </linearGradient></defs>
    <path d="M7 8H307M7 38H307M7 68H307" stroke="currentColor" strokeDasharray="2 4" opacity=".2"/>
    {area&&<path d={area} fill={"url(#"+gradient+")"}/>}
    {last===0&&<path d={"M7 "+dot.y+"H307"} stroke="currentColor" strokeDasharray="4 3" opacity=".48"/>}
    <path d={line} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" fill="none"/>
    {dots.map((p,i)=>bars?
      <rect key={p.index} fill="currentColor" opacity={inspecting&&i===current?".85":".24"}
        x={p.x-90/slots} width={180/slots} y={109-p.bar} height={p.bar}/>:
      !i?<circle key={p.index} cx={p.x} cy={p.y} r="2" fill="currentColor"/>:null)}
    {inspecting&&<path d={"M"+dot.x+" 1V"+height+"M7 "+dot.y+"H307"} fill="none" stroke="currentColor" opacity=".57" strokeDasharray="3 3"/>}
    {inspecting&&(bars||current!==last)&&<circle cx={dot.x} cy={dot.y} r="3.6" fill="currentColor"/>}
    {!bars&&<g transform={"translate("+head.x+" "+head.y+")"}>
      {pulse!==undefined&&<circle className={styles.pulse} r="3.5" stroke="currentColor" fill="none" opacity="0"/>}
      <circle r="6" fill="currentColor" opacity=".18"/>
      <circle r="3.6" fill="currentColor"/>
    </g>}
  </svg>;
}

// At 84px wide keep the actual highs and lows in time order, plus
// both endpoints. The full interactive chart retains every observation.
function sparkSamples(samples:Sample[],slots:number){
  if(samples.length<=86)return samples;
  const points=[samples[0]];
  let start=1;
  while(start<samples.length-1){
    const bucket=Math.floor(42*samples[start].index/(slots-1));
    let low=start,high=start,i=start+1;
    while(i<samples.length-1&&Math.floor(42*samples[i].index/(slots-1))===bucket){
      if(samples[i].value<samples[low].value)low=i;
      if(samples[i].value>samples[high].value)high=i;
      i++;
    }
    points.push(samples[Math.min(low,high)]);
    if(high!==low)points.push(samples[Math.max(low,high)]);
    start=i;
  }
  points.push(samples[samples.length-1]);
  return points;
}

// Non-interactive preview. The containing Wallet link owns the gesture.
export const NeuronSpark=memo(function NeuronSpark({samples,slots}:{samples:Sample[];slots:number}){
  const {dots,line}=useMemo(()=>geometry(sparkSamples(samples,slots),slots),[samples,slots]);
  const end=dots.at(-1);
  return <svg width="84" height="28" viewBox="0 0 314 78" aria-hidden="true" fill="none" style={{flexShrink:1,minWidth:40,overflow:"visible"}}>
    {end&&<>
      {dots.length>1?<path d={line} stroke="currentColor" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round"/>:
        <path d="M7 38H307" stroke="currentColor" strokeWidth="3" opacity=".4" strokeDasharray="9 8"/>}
      <circle cx={end.x} cy={end.y} r="17" fill="currentColor" opacity=".16"/>
      <circle cx={end.x} cy={end.y} r="9" fill="currentColor"/>
    </>}
  </svg>;
});
