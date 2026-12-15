export function pageObserver(){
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
