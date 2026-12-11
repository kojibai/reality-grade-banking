import {useState,type CSSProperties,type PointerEvent,type ReactNode} from 'react';

const stamp=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC'});

export function chartScrub<T extends Element>(pick:(fraction:number)=>void){
 const select=(event:PointerEvent<T>)=>{
  const {left,width}=event.currentTarget.getBoundingClientRect();
  if(width>0)pick(Math.max(0,Math.min(1,(event.clientX-left)/width)));
 };
 return {
  onPointerDown(event:PointerEvent<T>){
   if(!event.isPrimary||event.button!==0)return;
   event.currentTarget.setPointerCapture(event.pointerId);
   select(event);
  },
  onPointerMove(event:PointerEvent<T>){
   if(event.pointerType==='mouse'||event.currentTarget.hasPointerCapture(event.pointerId))select(event);
  },
 };
}

export function chartPointIndex(points:readonly {at:number}[],at:number,nearest=false){
 let lo=0,hi=points.length-1;
 while(lo<hi){const mid=Math.floor((lo+hi)/2);if(points[mid].at<at)lo=mid+1;else hi=mid;}
 return lo>0&&at<points[lo].at&&(!nearest||at-points[lo-1].at<points[lo].at-at)?lo-1:lo;
}

export function ChartTooltip({x,value,at,dayOnly=false,label}:{x:number;value:string;at:number;dayOnly?:boolean;label?:string}){
 return <span className="obs-chart-tooltip" style={{'--obs-chart-x':x+'%'} as CSSProperties} aria-hidden="true"><b>{value}</b><time dateTime={new Date(at).toISOString()}>{label??(dayOnly?new Date(at).toISOString().slice(0,10):stamp.format(at)+' UTC')}</time></span>;
}

/** Only the reading moves during scrubbing. The parent's plotted path stays settled. */
export function ChartInspector({points,children,nearest=false,dayOnly=false,start=points[0]?.at,end=points.at(-1)?.at,label}:{
 points:readonly {at:number;value:string}[];children:ReactNode;nearest?:boolean;dayOnly?:boolean;start?:number;end?:number;label:string;
}){
 const [picked,setPicked]=useState<number|null>(null);
 if(!points.length)return <>{children}</>;
 const selected=points[picked??points.length-1]??points.at(-1)!;
 const span=Math.max(1,(end??selected.at)-start),x=100*(selected.at-start)/span;
 return <div className="obs-scrub-frame" role="slider" tabIndex={0} aria-label={'Inspect '+label.toLowerCase()} aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={(picked??points.length-1)+1}
   aria-valuetext={selected.value+' · '+stamp.format(selected.at)+' UTC'}
   {...chartScrub(fraction=>setPicked(chartPointIndex(points,start+span*fraction,nearest)))}
   onKeyDown={event=>{const index=picked??points.length-1;
    const next={Home:0,End:points.length-1,ArrowLeft:Math.max(0,index-1),ArrowRight:Math.min(points.length-1,index+1)}[event.key];
    if(next!==undefined){event.preventDefault();setPicked(next);}
    else if(event.key==='Escape')setPicked(null);
   }}>
  {children}
  {picked!==null&&<><i className="obs-chart-guide" style={{left:x+'%'}}/><ChartTooltip x={x} value={selected.value} at={selected.at} dayOnly={dayOnly}/></>}
 </div>;
}
