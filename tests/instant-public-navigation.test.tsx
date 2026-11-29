import{createHash}from'node:crypto';
// @vitest-environment happy-dom
import{readFileSync}from'node:fs';
import{act}from'react';
import{createRoot}from'react-dom/client';
import{expect,it,vi}from'vitest';
import{profileNavigationHtml}from'../server/profile-navigation';
import{alignPreparedPublicNavigation}from'../server/prepared-public-navigation';
import{PublicExplorer}from'../src/public-explorer/PublicExplorer';
import type{PublicMarketCatalog,PublicMarketItem}from'../src/receiz/public-market';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const head=(name:string,path:string)=>`<title>${name}</title><link rel="canonical" href="https://bankeiz.com${path}">`;
const page=(runtime:string|undefined,name:string,path:string)=>({...(runtime?{runtime,entry:`/assets/${runtime}-held.js`}:{}),head:head(name,path),content:`Old ${name} body`});
const nav={styles:[],reserved:['auth'],bank:{entry:'/unused.js',head:head('Bank','/'),styles:[]},pages:{'/explore/':page('explore','Explore','/explore/'),'/explore/music/':page('explore','Music','/explore/music/'),'/ledger/':page('ledger','Ledger','/ledger/'),'/learn/':page(undefined,'Learn','/learn/'),'/learn/guide/':page(undefined,'Guide','/learn/guide/')}};
const template=`<html><body><script id="receiz-navigation" type="application/json">${JSON.stringify(nav)}</script></body></html>`;
const data=()=>JSON.parse(/<script id="receiz-navigation" type="application\/json">([\s\S]*?)<\/script>/.exec(alignPreparedPublicNavigation(template,'explore','Current same-cohort body','b'.repeat(64),'c'.repeat(64)))![1]);
it('keeps lightweight known destination metadata without carrying stale or duplicate stateful bodies',()=>{
 const value=data();expect(value.pages['/explore/music/']).toMatchObject({runtime:'explore',content:'',head:head('Music','/explore/music/')});expect(value.pages['/ledger/']).toMatchObject({runtime:'ledger',content:'',head:head('Ledger','/ledger/')});expect(value.pages['/learn/guide/']).toMatchObject({content:'',head:'',headLength:head('Guide','/learn/guide/').length,headSha256:createHash('sha256').update(head('Guide','/learn/guide/')).digest('hex')});expect(JSON.stringify(value)).not.toContain('Old Ledger body');expect(value.pages['/explore/'].content).toBe('Current same-cohort body');expect(value.bank).toEqual(nav.bank);
});
it('keeps current and carried heads full, and preserves omitted static head coordinates on repeated compaction',()=>{
 const read=(html:string)=>JSON.parse(/<script id="receiz-navigation" type="application\/json">([\s\S]*?)<\/script>/.exec(html)![1]),carried=read(profileNavigationHtml(template,['/learn/guide/']));expect(carried.pages['/learn/guide/']).toMatchObject({head:head('Guide','/learn/guide/'),content:'Old Guide body'});expect(carried.pages['/explore/'].head).toBe(head('Explore','/explore/'));expect(carried.bank).toEqual(nav.bank);
 const first=alignPreparedPublicNavigation(template,'explore','Current same-cohort body','b'.repeat(64),'c'.repeat(64)),once=read(first),twice=read(profileNavigationHtml(first));expect(twice.pages['/learn/guide/']).toEqual(once.pages['/learn/guide/']);expect(twice.bank).toEqual(nav.bank);
});
it('pins first missing public destinations from a saved Bank entry without copying or changing the native Bank launch',()=>{
 const value=JSON.parse(/<script id="receiz-navigation" type="application\/json">([\s\S]*?)<\/script>/.exec(alignPreparedPublicNavigation(template,'bank-entry',undefined,'b'.repeat(64),'c'.repeat(64)))![1]);
 expect(value.pages['/ledger/']).toMatchObject({content:'',preparedBuild:'c'.repeat(64)});expect(value.pages['/explore/']).toMatchObject({content:'',preparedBuild:'c'.repeat(64)});expect(value.pages['/']).toBeUndefined();expect(value.pages['/bank-entry/']).toBeUndefined();expect(value.bank).toEqual(nav.bank);
});
it('filters the held Explore catalog and switches already-mounted public workspaces through the existing controller with no requests',async()=>{
 history.replaceState({},'','/explore/');localStorage.clear();const fetcher=vi.fn(()=>{throw Error('UNEXPECTED_NAVIGATION_READ');});vi.stubGlobal('fetch',fetcher);vi.stubGlobal('Worker',undefined);
 document.body.innerHTML='<div id="root" hidden><input value="Retained work"></div><div id="public-explore-root" data-public-runtime="explore"></div><div id="public-ledger-root" data-public-runtime="ledger" hidden><main><h1>Ledger</h1><input value="Retained Ledger filter"><a href="/explore/">Explore</a></main></div>';
 const host=document.getElementById('public-explore-root')!,root=createRoot(host),items=['audio','image','video','epub','pdf'].map((kind,index)=>({id:`held-${kind}`,assetId:`held-${kind}`,title:`Held ${kind}`,summary:'Same accepted display cohort',category:'proof',mediaKind:kind,artworkUrl:`https://receiz.com/artwork/${kind}.png`,sourceUrl:null,verifyUrl:null,originalUrl:null,originalDigest:'a'.repeat(64),pulse:'14700000',sealedAt:null,ownerUsername:null,ownerDisplayName:null,ownerProfileUrl:null,priceUsd:index+1,changePct:null,chart:[],authority:'projection-only',canTrade:false})as PublicMarketItem),catalog:PublicMarketCatalog={items,complete:true,revision:'held-B',observedAt:'2026-11-05T10:00:00Z',sourceCount:items.length},source={catalog,historyCatalog:catalog,pulse:14700000,status:'stale' as const,quoteStatus:'stale' as const,sportsStatus:'missing' as const,error:null,refresh:async()=>{}};
 const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{}),scrollInto=vi.spyOn(Element.prototype,'scrollIntoView').mockImplementation(()=>{});
 try{await act(async()=>root.render(<PublicExplorer active={false} initialSource={source}/>));const search=host.querySelector('input'),audioImage=host.querySelector('img[src="https://receiz.com/artwork/audio.png"]'),ledger=document.getElementById('public-ledger-root'),ledgerInput=ledger!.querySelector('input'),bankInput=document.querySelector('#root input');
  const marker=document.createElement('script');marker.id='receiz-navigation';marker.type='application/json';const routed=data();routed.pages['/verify/']={runtime:'verify',entry:'/unused-verifier.js',head:'<title>Verify</title>',content:'<main><h1>Held public verifier</h1><a href="/explore/">Explore</a></main>'};marker.textContent=JSON.stringify(routed);document.body.append(marker);
  const router='// All public guides'+readFileSync('public/learn/learn.js','utf8').split('// All public guides')[1];new Function('window','document','location','history','scrollTo','Event','URL',router)(window,document,location,history,scroll,Event,URL);
  const music=host.querySelector<HTMLAnchorElement>('a[href="/explore/music/"]')!,event=new MouseEvent('click',{bubbles:true,cancelable:true});await act(async()=>music.dispatchEvent(event));expect(event.defaultPrevented).toBe(true);expect(location.pathname).toBe('/explore/music/');expect(host.querySelector('.result-count')?.textContent).toBe('1 assets');expect(host.querySelector('input')).toBe(search);expect(host.querySelector('img[src="https://receiz.com/artwork/audio.png"]')).toBe(audioImage);expect(source.catalog).toBe(catalog);expect(fetcher).not.toHaveBeenCalled();
  await act(async()=>host.querySelector<HTMLAnchorElement>('a[href="/ledger/"]')!.click());expect(location.pathname).toBe('/ledger/');expect(ledger!.hidden).toBe(false);expect(ledger!.querySelector('input')).toBe(ledgerInput);
  await act(async()=>ledger!.querySelector<HTMLAnchorElement>('a[href="/explore/"]')!.click());expect(location.pathname).toBe('/explore/');expect(document.getElementById('public-explore-root')).toBe(host);expect(host.querySelector('input')).toBe(search);expect(document.querySelector('#root input')).toBe(bankInput);expect(fetcher).not.toHaveBeenCalled();
  history.replaceState({},'','/explore/music/');await act(async()=>dispatchEvent(new PopStateEvent('popstate')));expect(host.querySelector('.result-count')?.textContent).toBe('1 assets');expect(host.querySelector('input')).toBe(search);
  await act(async()=>{const link=document.createElement('a');link.href='/verify/';host.append(link);link.click();link.remove();});expect(location.pathname).toBe('/verify/');expect(document.querySelector('#public-verify-root h1')?.textContent).toBe('Held public verifier');expect(fetcher).not.toHaveBeenCalled();await act(async()=>document.querySelector<HTMLAnchorElement>('#public-verify-root a[href="/explore/"]')!.click());expect(location.pathname).toBe('/explore/');
  for(const [href,options,attribute] of [['/explore/',{ctrlKey:true},null],['/explore/?q=keep',{},null],['https://receiz.com/verify',{},null],['/api/bank/value/',{},null],['/explore/',{},'download'],['/explore/',{},'target']] as const){const link=document.createElement('a');link.href=href;if(attribute==='download')link.download='copy';if(attribute==='target')link.target='_blank';document.body.append(link);let intercepted=true;const stop=(click:MouseEvent)=>{intercepted=click.defaultPrevented;click.preventDefault();};window.addEventListener('click',stop);link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,...options}));window.removeEventListener('click',stop);expect(intercepted).toBe(false);link.remove();}expect(fetcher).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());scroll.mockRestore();scrollInto.mockRestore();vi.unstubAllGlobals();}
});

it('routes an unvisited digest verifier through the existing loader before changing the selected surface',async()=>{
 history.replaceState({},'','/explore/');document.head.innerHTML='<title>Held Explore</title><meta name="viewport" content="width=device-width">';document.body.innerHTML='<div id="root" hidden><input value="Retained Bank work"></div><div data-public-runtime="explore"><main><a id="digest-link" href="/verify/'+('e'.repeat(64))+'/#inspect">Verify</a></main></div>';
 const marker=document.createElement('script');marker.id='receiz-navigation';marker.type='application/json';const routed=data();routed.pages['/verify/']={runtime:'verify',entry:'/unused-verifier.js',head:'',content:''};marker.textContent=JSON.stringify(routed);const open=vi.fn(async(_url:URL)=>{}),load=vi.fn(async(_entry:string)=>({init:()=>open}));document.body.append(marker);
 const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{}),router='// All public guides'+readFileSync('public/learn/learn.js','utf8').split('// All public guides')[1],bankInput=document.querySelector('#root input'),clicks:EventListenerOrEventListenerObject[]=[],add=document.addEventListener.bind(document);
 const registration=vi.spyOn(document,'addEventListener').mockImplementation((type,listener,options)=>{if(type==='click')clicks.push(listener);else add(type,listener,options);});
 try{new Function('window','document','location','history','scrollTo','Event','URL','navigationImport',router.replace(/\bimport\(/g,'navigationImport('))(window,document,location,history,scroll,Event,URL,load);registration.mockRestore();const event=new MouseEvent('click',{bubbles:true,cancelable:true});Object.defineProperty(event,'target',{value:document.getElementById('digest-link')});for(const listener of clicks)if(typeof listener==='function')listener.call(document,event);else listener.handleEvent(event);
  await Promise.resolve();await Promise.resolve();expect(load).toHaveBeenCalledExactlyOnceWith('/learn/discover.js');expect(event.defaultPrevented).toBe(true);expect(open).toHaveBeenCalledOnce();expect(open.mock.calls[0][0].pathname).toBe('/verify/'+('e'.repeat(64))+'/');expect(open.mock.calls[0][0].hash).toBe('#inspect');expect(location.pathname).toBe('/explore/');expect(document.title).toBe('Held Explore');expect(document.querySelector('#root input')).toBe(bankInput);expect(document.getElementById('public-verify-root')).toBeNull();}
 finally{registration.mockRestore();scroll.mockRestore();document.body.replaceChildren();}
});

it.each(['/ledger/','/ledger/proofs/'])('keeps receipt styles carried by %s through opening and history navigation', entry=>{
 const ledgerHead='<style data-public-page-style="ledger">.transaction-receipt{border-radius:22px}</style>';
 const receiptHead=head('Receipt','/receipt/')+'<style data-public-page-style="receipt">.transaction-receipt{border-radius:22px}</style>';
 const source={...nav,pages:{...nav.pages,'/ledger/':{...nav.pages['/ledger/'],head:head('Ledger','/ledger/')+ledgerHead},'/receipt/':{...page('receipt','Receipt','/receipt/'),head:receiptHead}}};
 const html='<script id="receiz-navigation" type="application/json">'+JSON.stringify(source)+'</script>';
 const prepared=alignPreparedPublicNavigation(html,entry,'Held Ledger');
 history.replaceState({},'',entry);
 document.head.innerHTML=head('Ledger',entry)+ledgerHead;
 document.body.innerHTML='<div data-public-runtime="ledger">Held Ledger</div><div data-public-runtime="receipt" hidden><article class="transaction-receipt">Held receipt</article></div>'+prepared;
 document.body.dataset.bankSurface='ledger';
 const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const load=vi.fn(async()=>({}));
 const handlers=new Map<string,EventListenerOrEventListenerObject>(),add=window.addEventListener.bind(window);
 const registration=vi.spyOn(window,'addEventListener').mockImplementation((type,listener,options)=>{
  if(type==='bankeiz:receipt'||type==='popstate')handlers.set(type,listener);else add(type,listener,options);
 });
 const emit=(event:Event)=>{
  const listener=handlers.get(event.type)!;
  if(typeof listener==='function')listener.call(window,event);else listener.handleEvent(event);
 };
 const handler='// All public guides'+readFileSync('public/learn/learn.js','utf8').split('// All public guides')[1];
 try{
  const marker=document.getElementById('receiz-navigation')!;
  expect(JSON.parse(marker.textContent!).pages['/receipt/'].head).toBe('');
  new Function('window','document','location','history','scrollTo','Event','URL','navigationImport',handler.replace(/\bimport\(/g,'navigationImport('))(window,document,location,history,scroll,Event,URL,load);
  registration.mockRestore();
  const stylesheet=document.querySelector('style[data-public-page-style]');
  history.pushState({bankReceipt:true},'','/receipt/#record');
  emit(new Event('bankeiz:receipt'));
  expect(document.querySelector('style[data-public-page-style]')).toBe(stylesheet);
  expect(document.querySelector('[data-public-runtime="receipt"][hidden]')).toBeNull();
  for(const [path,state] of [[entry,{}],['/receipt/#record',{bankReceipt:true}]] as const){
   history.replaceState(state,'',path);
   emit(new PopStateEvent('popstate'));
   expect(document.querySelector('style[data-public-page-style]')).toBe(stylesheet);
   expect(document.body.dataset.bankSurface).toBe(path===entry?'ledger':'receipt');
  }
  expect(load).not.toHaveBeenCalled();
 }finally{registration.mockRestore();scroll.mockRestore();document.head.replaceChildren();document.body.replaceChildren();}
});
