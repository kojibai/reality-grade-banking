import { useId, useMemo } from "react";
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
  const values=samples.map(row=>row.value);
  const min=Math.min(...values),max=Math.max(...values);
  const volume=Math.max(1,...samples.map(row=>row.count??0));
  // Keep missing days and pulses empty, including in the area fill.
  const dots=samples.map(({index,value,count})=>({
    index,x:x(index,slots),y:max===min?38:68-60*(value-min)/(max-min),bar:29*(count??0)/volume,
  }));
  const segments:string[]=[];
  const fills:string[]=[];
  let start=0;
  for(let i=0;i<dots.length;i++){
    if(dots[i+1]?.index===dots[i].index+1)continue;
    const path="M"+dots.slice(start,i+1).map(p=>p.x+" "+p.y).join("L");
    segments.push(path);
    fills.push(path+"V77H"+dots[start].x+"Z");
    start=i+1;
  }
  return {dots,line:segments.join(""),area:fills.join("")};
}

export function NeuronPlot({samples,slots,name,describe,selected,inspect,pulse}:Props) {
  const gradient=useId();
  const {dots,line,area}=useMemo(()=>geometry(samples,slots),[samples,slots]);
  const last=dots.length-1;
  const inspecting=selected>=0&&selected<=last;
  const current=inspecting?selected:last;
  const dot=dots[current];
  const bars=samples[0]?.count!==undefined;
  const height=bars?112:78;
  const follow=()=>inspect(undefined);
  function move(event:React.PointerEvent<SVGSVGElement>){
    if(!event.isPrimary)return;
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
    <path d={area} fill={"url(#"+gradient+")"}/>
    <path d={line} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" fill="none"/>
    {dots.map((p,i)=>bars?
      <rect key={p.index} fill="currentColor" opacity={inspecting&&i===current?".85":".24"}
        x={p.x-90/slots} width={180/slots} y={109-p.bar} height={p.bar}/>:
      !i||p.index!==dots[i-1].index+1?<circle key={p.index} cx={p.x} cy={p.y} r="2" fill="currentColor"/>:null)}
    {inspecting&&<path d={"M"+dot.x+" 1V"+height+"M7 "+dot.y+"H307"} fill="none" stroke="currentColor" opacity=".57" strokeDasharray="3 3"/>}
    {(inspecting||pulse!==undefined)&&<g transform={"translate("+dot.x+" "+dot.y+")"}>
      {!inspecting&&<circle key={pulse} className={styles.pulse} r="3.5" stroke="currentColor" fill="none" opacity="0"/>}
      <circle r="6" fill="currentColor" opacity=".18"/>
      <circle r="3.6" fill="currentColor"/>
    </g>}
  </svg>;
}
