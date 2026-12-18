import {useEffect,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent,type ReactNode} from 'react';

// WebKit can join the same UTC date and time with “at” where the static
// renderer uses a comma. Keep the initial chart text identical on both.
const day=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
function stamp(at:number){
 const date=new Date(at),hour=date.getUTCHours();
 return day.format(date)+', '+(hour%12||12)+':'+String(date.getUTCMinutes()).padStart(2,'0')+(hour<12?' AM UTC':' PM UTC');
}

// The selected reading also drives history and trade filters. Dismiss only
// the floating label, keeping those selections and the mounted plot intact.
export function useChartTooltips(active:boolean){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const surface=root.current;
  if(!active||!surface)return;
  let chart:Element|null=null;
  let listeners:AbortController|undefined;
  const dismiss=()=>{
   chart?.removeAttribute('data-inspecting');
   chart=null;
   listeners?.abort();
   listeners=undefined;
  };
  const outside=(event:Event)=>{
   if(event.target instanceof Node&&!chart?.contains(event.target))dismiss();
  };
  const inspect=(event:PointerEvent|KeyboardEvent)=>{
   const field=event.target instanceof Element?event.target.closest('.obs-scrub-frame,.obs-scrub-field'):null;
   if(!field||field===chart)return;
   if(event instanceof KeyboardEvent){
    if(!['Home','End','ArrowLeft','ArrowRight','Enter',' '].includes(event.key))return;
   }else if(!event.isPrimary||(event.type==='pointermove'?event.pointerType!=='mouse':event.button!==0))return;
   dismiss();
   chart=field;
   field.setAttribute('data-inspecting','');
   listeners=new AbortController();
   const options={capture:true,passive:true,signal:listeners.signal};
   document.addEventListener('pointerdown',outside,options);
   document.addEventListener('click',outside,options);
   document.addEventListener('focusin',outside,options);
   document.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss();},options);
   document.addEventListener('scroll',dismiss,options);
   // Element blur precedes focusin on a tap. Only leaving the window dismisses here.
   window.addEventListener('blur',dismiss,{signal:listeners.signal});
   field.addEventListener('pointercancel',dismiss,options);
   field.addEventListener('pointerleave',e=>{
    // A touch ends with pointerleave even on a stationary tap.
    if((e as PointerEvent).pointerType==='mouse')dismiss();
   },{signal:listeners.signal});
  };
  const controller=new AbortController();
  const options={capture:true,passive:true,signal:controller.signal};
  surface.addEventListener('pointerdown',inspect,options);
  surface.addEventListener('pointermove',inspect,options);
  surface.addEventListener('keydown',inspect,options);
  return ()=>{dismiss();controller.abort();};
 },[active]);
 return root;
}

export function chartScrub<T extends Element>(pick:(fraction:number)=>void){
 const select=(event:ReactPointerEvent<T>)=>{
  const {left,width}=event.currentTarget.getBoundingClientRect();
  if(width>0)pick(Math.max(0,Math.min(1,(event.clientX-left)/width)));
 };
 return {
  onPointerDown(event:ReactPointerEvent<T>){
   if(!event.isPrimary||event.button!==0)return;
   event.currentTarget.setPointerCapture(event.pointerId);
   select(event);
  },
  onPointerMove(event:ReactPointerEvent<T>){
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
 return <span className="obs-chart-tooltip" style={{'--obs-chart-x':x+'%'} as CSSProperties} aria-hidden="true"><b>{value}</b><time dateTime={new Date(at).toISOString()}>{label??(dayOnly?new Date(at).toISOString().slice(0,10):stamp(at))}</time></span>;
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
   aria-valuetext={selected.value+' · '+stamp(selected.at)}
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
