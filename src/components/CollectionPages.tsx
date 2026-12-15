import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {pageObserver} from './pageObserver';

type Item={id:string};
type Props<T extends Item>={items:readonly T[];render:(item:T,index:number)=>ReactNode;selected?:string;grid?:boolean};
const size=20; // Whole rows in both the two- and four-column Discover grids.

// Keep the first frame intact. Only retire later pages that were measured
// offscreen. All filtering, identity lookup and opening still use held items.
export function CollectionPages<T extends Item>({active,count,...props}:Props<T>&{active:boolean;count:number}){
 const [observer]=useState(pageObserver);
 const end=Math.min(count,props.items.length);
 const paging=end>size;
 useLayoutEffect(()=>{if(active&&paging)return observer.start();},[active,paging,observer]);
 const content:ReactNode[]=props.items.slice(0,Math.min(end,size)).map(props.render);
 for(let start=size;start<end;start+=size){
  const stop=Math.min(end,start+size);
  content.push(<CollectionPage key={start+':'+props.items[start].id+':'+props.items[stop-1].id}
   {...props} start={start} end={stop} watch={observer.watch}/>);
 }
 return content;
}

function CollectionPage<T extends Item>({items,render,selected,grid,start,end,watch}:Props<T>&{
 start:number;end:number;watch:ReturnType<typeof pageObserver>['watch'];
}){
 const ref=useRef<HTMLDivElement>(null);
 const restore=useRef<'first'|'last'|null>(null);
 const [height,setHeight]=useState(0);
 const [focused,setFocused]=useState(false);
 let pinned=focused;
 if(selected)for(let i=start;!pinned&&i<end;i++)pinned=items[i].id===selected;
 const parked=!pinned&&height>0;
 useLayoutEffect(()=>{
  const node=ref.current!;
  if(restore.current){
   const controls=node.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]');
   const target=controls[restore.current==='last'?controls.length-1:0];
   restore.current=null;
   target?.focus();
  }
  if(pinned){setHeight(0);return;}
  return watch(node,entry=>{
   if(entry.isIntersecting)setHeight(0);
   else if(entry.boundingClientRect.height>0)setHeight(entry.boundingClientRect.height);
  });
 },[watch,pinned]);
 return <div ref={ref} className={grid?'discover-page-group':'market-page-group'}
   style={parked?{height}:undefined} tabIndex={parked?0:undefined}
   onFocus={event=>{
    if(parked)restore.current=event.relatedTarget instanceof Node&&
      event.currentTarget.compareDocumentPosition(event.relatedTarget)&Node.DOCUMENT_POSITION_FOLLOWING?'last':'first';
    setFocused(true);
   }}
   onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false);}}>
   {!parked&&items.slice(start,end).map((item,i)=>render(item,start+i))}
 </div>;
}
