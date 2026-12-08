// Warm only the selected public footer destination. The existing retained
// navigator continues to own selection, exact page styles and browser history.
export function init(router, install, decode) {
  const packetUrl = document.documentElement.dataset.footerNavigation;
  if (!/^\/learn\/footer-navigation-[a-f0-9]{16}\/$/.test(packetUrl??'')) return;
  const preparing = new Map();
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
  let selection = 0;
  const key = path => path.replace(/^\/|\/$/g,'').replaceAll('/','~')||'bank';
  const prepare = (path,priority='auto') => {
    if(hasPage(path))return Promise.resolve(router);
    const file=key(path);
    if(!/^[a-z0-9~-]+$/.test(file))return Promise.resolve();
    if(!preparing.has(file)){
      const request=fetch(packetUrl+file+'.json',{priority}).then(response=>{
        if(!response.ok)throw Error('Public footer destination is unavailable');
        return response.text();
      }).then(text=>{
        const opened=decode(text);
        if(router)accept(opened.navigation);
        else start(opened);
        return router;
      }).catch(()=>{}).finally(()=>preparing.delete(file));
      preparing.set(file,request);
    }
    return preparing.get(file);
  };

  const footerLink = event => {
    const link=event.target.closest?.('.site-footer a[href]');
    if(!link||link.download||link.target&&link.target!=='_self')return;
    const url=new URL(link.href,location.href);
    if(url.origin===location.origin&&!url.search&&url.pathname!==location.pathname&&!independent.has(url.pathname))return url;
  };
  // Start with the links approaching the viewport. Keep the queue bounded even
  // when the user scrolls quickly through the expanded footer.
  if(window.IntersectionObserver&&!navigator.connection?.saveData){
    const nearby=new Map();
    let warming=0;
    function warmNext(){
      for(const [link,path] of nearby){
        if(warming>=2)return;
        nearby.delete(link);
        if(!link.isConnected||hasPage(path)||preparing.has(key(path)))continue;
        observer.unobserve(link);
        warming++;
        void prepare(path,'low').finally(()=>{warming--;warmNext();});
      }
    }
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(entry.isIntersecting){
          const url=footerLink({target:entry.target});
          if(url)nearby.set(entry.target,url.pathname);
        }else nearby.delete(entry.target);
      }
      warmNext();
    },{rootMargin:'550px 0px'});
    function observeFooter(){
      observer.disconnect();
      nearby.clear();
      for(const link of document.querySelectorAll('.site-footer a[href]')){
        const url=footerLink({target:link});
        if(url&&!hasPage(url.pathname))observer.observe(link);
      }
    }
    observeFooter();
    addEventListener('receiz-learn:page',observeFooter);
  }

  function prepareFromIntent(event){const url=footerLink(event);if(url)void prepare(url.pathname);}
  document.addEventListener('pointerover',prepareFromIntent,{passive:true});
  document.addEventListener('focusin',prepareFromIntent);
  document.addEventListener('touchstart',prepareFromIntent,{passive:true});
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const url=footerLink(event);
    if(!url||hasPage(url.pathname))return;
    event.preventDefault();
    const selected=++selection,from=location.href;
    void prepare(url.pathname).then(active=>{
      if(selected!==selection||location.href!==from)return;
      if(active&&hasPage(url.pathname))active.navigate(url.pathname+url.hash);
      else location.assign(url.href);
    });
  },{capture:true});
}
