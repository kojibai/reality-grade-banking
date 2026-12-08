// Warm nearby footer destinations. The existing router opens held pages,
// and a cold link keeps its immediate native browser action.
export function init(router, install, decode) {
  const packetUrl = document.documentElement.dataset.footerNavigation;
  if (!/^\/learn\/footer-navigation-[a-f0-9]{16}\/$/.test(packetUrl??'')) return;
  const preparing = new Map();
  let observer;
  let leaving = false;
  const visibleLearn = () => !leaving&&!document.hidden&&document.body.dataset.bankSurface==='learn';
  const independent = new Set(['/docs/','/learn/resources/','/legal/']);
  const hasPage = path => {
    const page=router?.pages[router.pathname(path)];
    return path==='/'?Boolean(router?.bankAvailable()):Boolean(page&&(page.content||router.runtimeRoots.has(page.runtime)));
  };
  function accept(held){
    for(const [path,page] of Object.entries(held.pages)){
      if(!router.pages[path]||!router.pages[path].content&&!router.runtimeRoots.has(page.runtime))router.pages[path]=page;
    }
    Object.assign(router.aliases,held.aliases);
    if(held.bank&&!router.bank.entry)Object.assign(router.bank,held.bank);
  }
  function start(opened){
    const root=document.getElementById('public-learn-root');
    if(!root)return;
    const current=new URL(document.querySelector('link[rel="canonical"]')?.href??location.href).pathname;
    const canonical=current.endsWith('/')?current:current+'/';
    opened.navigation.pages[canonical]??={head:document.head.innerHTML,content:root.innerHTML};
    const marker=document.createElement('script');
    marker.id='receiz-navigation';
    marker.type='application/json';
    document.body.append(marker);
    router=install(marker,opened);
  }
  const key = path => path.replace(/^\/|\/$/g,'').replaceAll('/','~')||'bank';
  function prepare(path, priority='auto'){
    if(!visibleLearn()||hasPage(path)||preparing.size>=(priority==='low'?1:2))return;
    const file=key(path);
    if(!/^[a-z0-9~-]+$/.test(file)||preparing.has(file))return;
    const controller=new AbortController();
    const {signal}=controller;
    preparing.set(file,controller);
    void fetch(packetUrl+file+'.json',{priority,signal,cache:'force-cache'}).then(response=>{
      if(!response.ok)throw Error('Public footer destination is unavailable');
      return response.text();
    }).then(text=>{
      if(signal.aborted||!visibleLearn())return;
      const opened=decode(text);
      if(router)accept(opened.navigation);
      else start(opened);
    }).catch(()=>{}).finally(()=>{if(preparing.get(file)===controller)preparing.delete(file);});
  }

  function destination(link){
    if(!link||link.download||link.target&&link.target!=='_self')return;
    const url=new URL(link.href,location.href);
    if(url.origin===location.origin&&!url.search&&url.pathname!==location.pathname&&!independent.has(url.pathname))return url;
  }
  const footerLink = event => event.target.closest?.('.site-footer a[href]');
  function observeFooter(){
    observer?.disconnect();
    if(!observer||!visibleLearn())return;
    for(const link of document.querySelectorAll('.site-footer a[href]')){
      const url=destination(link);
      if(url&&!hasPage(url.pathname))observer.observe(link);
    }
  }
  if(window.IntersectionObserver&&!navigator.connection?.saveData){
    // One nearby link may prepare in the background. Keep a slot for explicit
    // intent, and never start another download just because one finished.
    observer=new IntersectionObserver(entries=>{
      const distance=entry=>Math.abs(entry.boundingClientRect.top+entry.boundingClientRect.height/2-innerHeight/2);
      for(const entry of entries.filter(item=>item.isIntersecting).sort((a,b)=>distance(a)-distance(b))){
        if(!visibleLearn()||preparing.size>=1)break;
        const url=destination(entry.target);
        if(!url||hasPage(url.pathname))continue;
        observer.unobserve(entry.target);
        prepare(url.pathname,'low');
      }
    },{rootMargin:'220px 0px'});
    observeFooter();
    addEventListener('receiz-learn:page',observeFooter);
  }

  function cancelPreparation(){
    leaving=true;
    observer?.disconnect();
    for(const controller of preparing.values())controller.abort();
    preparing.clear();
  }
  addEventListener('pagehide',cancelPreparation);
  addEventListener('pageshow',event=>{if(event.persisted){leaving=false;observeFooter();}});
  document.addEventListener('click',event=>{
    // Cancellation only. Always leave an unprepared link's default action intact.
    if(!visibleLearn()||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=footerLink(event);
    if(!link||link.download||link.target&&link.target!=='_self')return;
    const url=destination(link);
    if(!url||!hasPage(url.pathname))cancelPreparation();
  },{capture:true,passive:true});
  function prepareFromIntent(event){
    if(event.pointerType==='touch')return;
    const url=destination(footerLink(event));
    if(url)prepare(url.pathname);
  }
  document.addEventListener('pointerover',prepareFromIntent,{passive:true});
  document.addEventListener('focusin',prepareFromIntent);
}
