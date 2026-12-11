// Warm nearby footer destinations. The existing router opens held pages,
// and the same retained router accepts the exact destination on first intent.
export function init(router, install, decode) {
  const packetUrl = document.documentElement.dataset.footerNavigation;
  if (!/^\/learn\/footer-navigation-[a-f0-9]{16}\/$/.test(packetUrl??'')) return;
  const preparing = new Map();
  const routes = new Set((document.documentElement.dataset.learnNavigation??'').split(' ').filter(Boolean));
  let navigationAttempt = 0;
  let observer;
  let leaving = false;
  const visibleLearn = () => !leaving&&!document.hidden&&document.body.dataset.bankSurface==='learn';
  const independent = new Set(['/docs/','/learn/resources/','/legal/']);
  // Keep cold guide entries on their own document. Warmed packets can be
  // retained without mounting the shared router before navigation intent.
  let index = router ? null : document.getElementById('bank-public-route-index');
  let staged;
  const directWorkExample = !router && document.querySelector('[data-client-work-root]');
  function heldNavigation(){
    return router??(staged??={pages:index?JSON.parse(index.textContent):{},aliases:{},bank:{styles:[]}});
  }
  const hasPage = path => {
    const held=router??staged;
    const key=path.endsWith('/')?path:path+'/';
    const page=held?.pages[router?.pathname(path)??held.aliases[key]??key];
    return key==='/'?Boolean(router?router.bankAvailable():held?.bank.entry):Boolean(page&&(page.content||router?.runtimeRoots.has(page.runtime)));
  };
  function accept(incoming){
    const held=heldNavigation();
    for(const [path,page] of Object.entries(incoming.pages)){
      if(!held.pages[path]||!held.pages[path].content&&!router?.runtimeRoots.has(page.runtime))held.pages[path]=page;
    }
    Object.assign(held.aliases,incoming.aliases);
    if(incoming.bank&&!held.bank.entry)Object.assign(held.bank,incoming.bank);
  }
  function start(){
    if(router)return;
    const root=document.getElementById('public-learn-root');
    if(!root)return;
    const current=new URL(document.querySelector('link[rel="canonical"]')?.href??location.href).pathname;
    const canonical=current.endsWith('/')?current:current+'/';
    const navigation=heldNavigation();
    navigation.pages[canonical]??={head:document.head.innerHTML,content:root.innerHTML};
    const marker=document.createElement('script');
    marker.id='receiz-navigation';
    marker.type='application/json';
    document.body.append(marker);
    router=install(marker,{navigation,shared:''});
    index?.remove();
    index=null;
    staged=undefined;
  }
  const key = path => path.replace(/^\/|\/$/g,'').replaceAll('/','~')||'bank';
  function prepare(path, priority='auto'){
    if(hasPage(path))return Promise.resolve(true);
    const file=key(path);
    const prior=preparing.get(file);
    if(prior)return prior.result;
    if(!visibleLearn()||!(/^[a-z0-9~-]+$/.test(file))||priority==='low'&&preparing.size||priority==='auto'&&preparing.size>=2)return Promise.resolve(false);
    const controller=new AbortController();
    const {signal}=controller;
    const result=fetch(packetUrl+file+'.json',{priority,signal,cache:'force-cache'}).then(response=>{
      if(!response.ok)throw Error('Public destination is unavailable');
      return response.text();
    }).then(text=>{
      if(signal.aborted||!visibleLearn())return false;
      accept(decode(text).navigation);
      return hasPage(path);
    }).catch(()=>false).finally(()=>{if(preparing.get(file)?.controller===controller)preparing.delete(file);});
    preparing.set(file,{controller,result});
    return result;
  }

  function destination(link){
    if(!link||link.download||link.target&&link.target!=='_self')return;
    const url=new URL(link.href,location.href);
    if(url.origin!==location.origin||url.search||url.pathname===location.pathname||independent.has(url.pathname))return;
    // Direct Work examples keep their related documents and checkout native.
    // A previously retained Learn session already owns its router.
    if(!router&&(link.hasAttribute('data-business-checkout')||
      directWorkExample&&!link.closest('.site-footer')&&routes.has(url.pathname.replace(/\/?$/,'/'))))return;
    return url;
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
    for(const {controller} of preparing.values())controller.abort();
    preparing.clear();
  }
  addEventListener('pagehide',cancelPreparation);
  addEventListener('pageshow',event=>{if(event.persisted){leaving=false;observeFooter();}});
  function open(url,from,attempt){
    const path=url.pathname.replace(/\/?$/,'/');
    return prepare(path,'high').then(ready=>{
      if(attempt!==navigationAttempt||location.href!==from)return;
      document.getElementById('public-navigation-status')?.remove();
      if(ready){document.getElementById('receiz-navigation')?.navigate(path+url.hash);return;}
      const status=document.createElement('p'),retry=document.createElement('button');
      status.id='public-navigation-status';status.setAttribute('role','status');status.textContent='This page could not open. ';
      retry.textContent='Try again';retry.onclick=()=>{status.remove();void open(url,from,++navigationAttempt);};
      status.append(retry);(document.querySelector('main')??document.body).append(status);
    });
  }
  document.addEventListener('click',event=>{
    if(!visibleLearn()||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const url=destination(event.target.closest?.('a[href]'));
    if(!url)return;
    const path=url.pathname.replace(/\/?$/,'/');
    const opensPacket=path==='/'||routes.has(path);
    if(opensPacket&&footerLink(event)&&!hasPage(path)){
      // A cold footer tap keeps its native action while preparation is pending.
      cancelPreparation();
      return;
    }
    if(!router){
      const runtimePath=path==='/explorer/'?'/explore/':path==='/observatory/'?'/analytics/':path;
      if(!opensPacket&&!heldNavigation().pages[runtimePath])return;
      start();
    }
    if(!opensPacket||hasPage(path))return;
    event.preventDefault();
    void open(url,location.href,++navigationAttempt);
  },{capture:true});
  function prepareFromIntent(event){
    if(event.pointerType==='touch')return;
    const link=event.target.closest?.('a[href]');
    const url=destination(link);
    if(!url)return;
    const path=url.pathname.replace(/\/?$/,'/');
    const opensPacket=path==='/'||routes.has(path);
    const footer=footerLink(event);
    if(event.type==='focusin'&&footer&&opensPacket)start();
    if(opensPacket||footer)void prepare(path);
  }
  document.addEventListener('pointerover',prepareFromIntent,{passive:true});
  document.addEventListener('focusin',prepareFromIntent);
}
