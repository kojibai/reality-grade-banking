import {memo,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import type {LedgerPaymentGroup} from '../../receiz/ledger-payment-records';

// Measure the actual layout (including wrapping, currency details and artwork).
// Only the controls leave the DOM. Search, exports and relations use the full
// held collection in Ledger, never the set of pages in the viewport.
const pageSize=20;
function pageObserver(){
 const targets=new Map<Element,(entry:IntersectionObserverEntry)=>void>();
 let observer:IntersectionObserver|undefined;
 return {
  watch(node:Element,read:(entry:IntersectionObserverEntry)=>void){
   targets.set(node,read);
   observer?.observe(node);
   return ()=>{targets.delete(node);observer?.unobserve(node);};
  },
  start(){
   if(typeof IntersectionObserver==='undefined')return;
   const margins={rootMargin:'1200px 0px',scrollMargin:'900px 0px'};
   const current=new IntersectionObserver(entries=>{
    if(observer===current)for(const entry of entries)targets.get(entry.target)?.(entry);
   },margins);
   observer=current;
   targets.forEach((_,node)=>current.observe(node));
   return ()=>{observer=undefined;current.disconnect();};
  }
 };
}

type Props={
 groups:readonly LedgerPaymentGroup[];
 expanded:string|null;
 renderRow:(group:LedgerPaymentGroup)=>ReactNode;
};
const Page=memo(function Page({groups,start,end,expanded,renderRow,watch,windowed}:Props&{
 start:number;end:number;windowed:boolean;watch:ReturnType<typeof pageObserver>['watch'];
}){
 const element=useRef<HTMLDivElement>(null);
 const [height,setHeight]=useState(0);
 const [focused,setFocused]=useState(false);
 const restore=useRef<'first'|'last'|null>(null);
 const pinned=focused||!!expanded&&groups.slice(start,end).some(group=>group.record.id===expanded);
 const parked=windowed&&height>0&&!pinned;
 useLayoutEffect(()=>{
  const node=element.current!;
  if(restore.current){
   const controls=node.querySelectorAll<HTMLElement>('button:enabled,a[href]');
   const target=restore.current==='last'?controls[controls.length-1]:controls[0];
   restore.current=null;
   target?.focus();
  }
  if(!windowed||pinned){setHeight(0);return;}
  return watch(node,entry=>{
   if(entry.isIntersecting)setHeight(0);
   else if(entry.boundingClientRect.height>0)setHeight(entry.boundingClientRect.height);
  });
 },[watch,pinned,windowed]);
 return <div ref={element} data-ledger-page={start} style={{borderTop:start?'1px solid var(--line)':undefined,height:parked?height:undefined}}
   tabIndex={parked?0:undefined}
   onFocus={event=>{
    if(parked)restore.current=event.relatedTarget instanceof Node&&
      event.currentTarget.compareDocumentPosition(event.relatedTarget)&Node.DOCUMENT_POSITION_FOLLOWING?'last':'first';
    setFocused(true);
   }}
   onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false);}}>
   {!parked&&groups.slice(start,end).map(renderRow)}
 </div>;
});

export function LedgerPages({active,groups,shown,expanded,renderRow}:Props&{active:boolean;shown:number}){
 const [pages]=useState(pageObserver);
 const count=Math.min(shown,groups.length);
 const windowed=count>50;
 useLayoutEffect(()=>{if(active&&windowed)return pages.start();},[active,pages,windowed]);
 const rows=[];
 for(let start=0;start<count;start+=pageSize){
  rows.push(<Page key={start} windowed={windowed} start={start} end={Math.min(start+pageSize,count)} groups={groups}
    expanded={expanded} renderRow={renderRow} watch={pages.watch}/>);
 }
 return rows;
}
