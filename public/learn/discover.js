// Read the existing saved public document on navigation intent. Reuse the
// mounted router and public roots; this never reconstructs financial history.
const guideIndex=/* guideIndex */null;
const MAX=32*1024*1024,HEX=/^[a-f0-9]{64}$/,prepared=new Set(['explore','ledger','feed']);
// Restore the original static Discover intent without changing the other
// destinations that now share this module.
async function loadDiscovery(){
 const response=await fetch('/discover/navigation.json',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok||Number(response.headers.get('content-length'))>600000)throw Error('DISCOVERY_DOCUMENT_UNAVAILABLE');
 const text=await response.text();if(text.length>600000)throw Error('DISCOVERY_DOCUMENT_TOO_LARGE');const page=JSON.parse(text);
 if(page?.runtime!=='discover'||typeof page.title!=='string'||typeof page.head!=='string'||typeof page.content!=='string'||!/^\/(?:assets\/discover-[\w-]+\.js|src\/public-discover\/main\.tsx)$/.test(page.entry)||!page.content.includes('public-discovery-seed'))throw Error('DISCOVERY_DOCUMENT_INVALID');
 return page;
}
const fields=['x-receiz-public-material-revision','x-receiz-public-render-build','x-receiz-public-html-sha256'];
function coordinate(response,build){
 const values=fields.map(key=>response.headers.get(key)),state=response.headers.get('x-receiz-public-html-state'),at=response.headers.get('x-receiz-public-state-coordinate'),pending=response.headers.get('x-receiz-public-pending-state-coordinate');
 if(!response.ok||![...values,at].every(value=>HEX.test(value??''))||build&&values[1]!==build||state!=='current'&&state!=='retained'||state==='current'&&pending!==null||state==='retained'&&(!HEX.test(pending??'')||pending===at))throw Error('DISCOVERY_DOCUMENT_UNAVAILABLE');return values;
}
function aborted(promise,signal){signal.throwIfAborted();return new Promise((resolve,reject)=>{const stop=()=>reject(signal.reason);signal.addEventListener('abort',stop,{once:true});promise.then(value=>{signal.removeEventListener('abort',stop);resolve(value);},error=>{signal.removeEventListener('abort',stop);reject(error);});});}
const sha=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(n=>n.toString(16).padStart(2,'0')).join('');
async function load(path,previous,build){
 const bankIdentity=document.getElementById('receiz-navigation')?.publicMarketIdentity?.()??null;
 const runtime=previous?.runtime??path.slice(1,-1),qualified=prepared.has(runtime),signal=AbortSignal.timeout(15000),request={credentials:'omit',redirect:'error',cache:'no-store',signal,headers:{accept:'text/html'}};
 // CDN delivery carries the HTML. The native reader supplies its selected coordinates and byte digest.
 // Resolve only known, unmounted static guides. A previous deployment's
 // document hashes describe its own HTML, never the current build's packet.
 const guide=previous&&!previous.runtime&&!qualified;
 const digest=guide&&guideIndex?.digests[path];
 const packet=digest?guideIndex.base+digest:guide&&previous.guidePacket;
 if(packet){
  if(!/^\/learn\/footer-navigation-[a-f0-9]{16}\/[a-f0-9]{64}$/.test(packet)||!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\/$/.test(path))throw Error('DISCOVERY_DOCUMENT_INVALID');
  request.headers.accept='application/json';
  request.cache='force-cache';
 }
 const source=packet?packet.slice(0,-64)+path.slice(1,-1).replaceAll('/','~')+'.json':qualified&&(build||path!=='/analytics/')?'/api/explore?path='+encodeURIComponent(path==='/analytics/'?'observatory':path.slice(1,-1)):path;
 if(previous?.preparedRevision&&previous.content){
  const response=await aborted(fetch(source,{...request,method:'HEAD'}),signal),values=coordinate(response,build);void response.body?.cancel().catch(()=>{});
  if(values[0]===previous.preparedRevision&&values[1]===previous.preparedBuild&&(!previous.preparedHtmlSha256||values[2]===previous.preparedHtmlSha256)){const state=response.headers.get('x-receiz-public-html-state');return previous.preparedState===state&&previous.preparedBankIdentity===bankIdentity?previous:{...previous,preparedState:state,preparedBankIdentity:bankIdentity};}
 }
 const response=await aborted(fetch(source,request),signal),values=qualified&&(source!==path||fields.some(key=>response.headers.has(key)))?coordinate(response,build):null;
 if(!response.ok||!(packet?/^application\/json(?:;|$)/i:/^text\/html(?:;|$)/i).test(response.headers.get('content-type')??'')||Number(response.headers.get('content-length'))>MAX)throw Error('DISCOVERY_DOCUMENT_UNAVAILABLE');
 const reader=response.body?.getReader();if(!reader)throw Error('DISCOVERY_DOCUMENT_UNAVAILABLE');const decoder=new TextDecoder('utf-8',{fatal:true});let text='',size=0;
 const cancel=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener('abort',cancel,{once:true});
 try{for(;;){signal.throwIfAborted();const next=await aborted(reader.read(),signal);signal.throwIfAborted();if(next.done)break;size+=next.value.length;if(size>MAX)throw Error('DISCOVERY_DOCUMENT_TOO_LARGE');text+=decoder.decode(next.value,{stream:true});}text+=decoder.decode();}finally{signal.removeEventListener('abort',cancel);void reader.cancel().catch(()=>{});reader.releaseLock();}
 // Authenticate the entire build packet, including its local example views,
 // before decoding. Only the requested static page can enter the held router.
 if(packet){
  if(await sha(text)!==packet.slice(-64))throw Error('DISCOVERY_DOCUMENT_INVALID');
  const page=globalThis.__bankNavigationEnvelope.decodeNavigationEnvelope(text).navigation.pages[path];
  if(!page?.content||page.runtime||!page.head||!digest&&await sha(page.head)!==previous.headSha256)throw Error('DISCOVERY_DOCUMENT_INVALID');
  return page;
 }
 if(values&&await sha(text)!==values[2])throw Error('DISCOVERY_DOCUMENT_INVALID');
 const doc=new DOMParser().parseFromString(text,'text/html'),root=previous?.runtime||qualified?doc.querySelector(`[data-public-runtime="${runtime}"]`):doc.getElementById('public-learn-root');
 if(!root||!doc.title||doc.title.length>500)throw Error('DISCOVERY_DOCUMENT_INVALID');
 let shared='',head=previous?.head;
 if(!previous?.runtime&&!qualified){
  const start=text.indexOf('<div id="public-learn-root">'),end=text.indexOf('<script id="receiz-navigation"'),close=text.lastIndexOf('</div>',end);
  if(!HEX.test(previous?.contentSha256??'')||start<0||end<0||close<start||await sha(text.slice(start+28,close))!==previous.contentSha256)throw Error('DISCOVERY_DOCUMENT_INVALID');
  if(previous.headSha256){
   // The static entry installs the shared appearance after its theme-color.
   // The retained router already owns that appearance outside the guide head.
   const raw=text.match(/<head>([\s\S]*?)<\/head>/)?.[1]?.replace(
    /(<meta name="theme-color"[^>]*>)<style id="bankeiz-appearance">[\s\S]*?<\/style><script>[\s\S]*?<\/script>/,'$1');
   if(!HEX.test(previous.headSha256)||!Number.isSafeInteger(previous.headLength)||previous.headLength<1||previous.headLength>MAX||!raw||raw.length<previous.headLength)throw Error('DISCOVERY_DOCUMENT_INVALID');
   head=raw.slice(0,previous.headLength);
   if(await sha(head)!==previous.headSha256)throw Error('DISCOVERY_DOCUMENT_INVALID');
  }
  if(previous.sharedExampleSha256){
   // The current guide may already carry the exact example table. A
   // different release must still pass the destination's own digest.
   const held=document.querySelector('template[data-shared-example-views]')?.outerHTML.replace('<template data-shared-example-views="">','<template data-shared-example-views>');
   if(held&&await sha(held)===previous.sharedExampleSha256)shared=held;
   else{
    shared=globalThis.__bankNavigationEnvelope?.decodeNavigationEnvelope(doc.getElementById('receiz-navigation')?.textContent??'{}').shared||(text.match(/<template data-shared-example-views>[^<]*<\/template>/)?.[0]??'');
    if(await sha(shared)!==previous.sharedExampleSha256)throw Error('DISCOVERY_DOCUMENT_INVALID');
   }
  }
 }

 if(values||path==='/analytics/'){
  const seed=doc.getElementById(runtime==='ledger'?'public-ledger-document-seed':'public-market-seed');let value;try{value=JSON.parse(seed?.textContent??'null');}catch{}
  if(!value||value.schema!==(runtime==='ledger'?'bank.public-ledger.document.v1':'bank.public-market.document.v1')||value.generation!==(values?.[0]??previous?.analyticsSeed?.generation)||value.path!==(path==='/analytics/'?'observatory':path.slice(1,-1)))throw Error('DISCOVERY_DOCUMENT_INVALID');
  if(!root.contains(seed))root.append(seed);
  if(runtime==='ledger'){
   const frame=doc.getElementById('ledger-explore-frame');
   if(frame?.content&&HEX.test(frame.dataset.generation??''))root.append(frame);
  }
 }
 const entry=previous?.runtime||qualified?[...doc.head.querySelectorAll('script[type="module"][src]')].map(node=>node.getAttribute('src')).find(value=>previous?.entry?value===previous.entry:new RegExp(`^/(?:assets/${runtime}-[\\w-]+\\.js|src/public-${runtime}/main\\.tsx)$`).test(value??'')):undefined;
 if((previous?.runtime||qualified)&&!entry)throw Error('DISCOVERY_DOCUMENT_INVALID');
 return {...(previous?.runtime||qualified?{runtime,entry}:{}),title:doc.title,head:previous?.runtime||qualified?doc.head.innerHTML.replace(/<script\b[^>]*type="module"[^>]*>[\s\S]*?<\/script>/gi,''):head,content:root.innerHTML+shared,...(values?{preparedRevision:values[0],preparedBuild:values[1],preparedHtmlSha256:values[2],preparedState:response.headers.get('x-receiz-public-html-state'),preparedBankIdentity:bankIdentity}:{}),preparedRoot:root};
}
let opener=null;
export function init(pages=document.getElementById('receiz-navigation')?.pages,navigate=document.getElementById('receiz-navigation')?.navigate){
 if(opener)return opener;if(!pages||typeof navigate!=='function')return null;
 const pending=new Map();let attempt=0;
 const heldPublicFamily=()=>{
  const marker=document.getElementById('receiz-navigation'),bank=marker?.publicMarketDocument?.(),discovery=marker?.publicDiscoveryDocument?.();
  const usable=value=>HEX.test(value?.generation??'')&&value.catalog?.complete===true&&Array.isArray(value.catalog.items);
  return usable(bank)?bank:usable(discovery)?discovery:null;
 };
 const reusable=(page,held)=>['feed','explore','ledger'].includes(page?.runtime)&&page.head&&page.entry&&held&&(page.runtime!=='explore'||held.capitalization&&held.history&&held.format);
 const reuse=(path,page,build)=>{
  const marker=document.getElementById('receiz-navigation');
  if(path==='/analytics/'||typeof marker?.ensurePublicRuntime!=='function'||!reusable(page,heldPublicFamily()))return null;
  return import(page.entry).then(module=>{
   const held=heldPublicFamily();if(!reusable(page,held))return load(path,page,build);
   if(typeof module.mountHeldPublicDocument!=='function')throw Error('DISCOVERY_RUNTIME_UNAVAILABLE');
   module.mountHeldPublicDocument(marker.ensurePublicRuntime(pages['/'+page.runtime+'/']??page),held,path);return page;
  });
 };
 const descriptor=path=>/^\/verify\/[a-f0-9]{64}\/$/.test(path)?'/verify/':path;
 const known=path=>Object.hasOwn(pages,descriptor(path))||path==='/feed/'||path==='/discover/';
 const needs=path=>{const page=pages[descriptor(path)];return known(path)&&!(page?.heldFrame||page?.content||page?.runtime&&document.querySelector(`[data-public-runtime="${page.runtime}"]`));};
 const destination=event=>{
  const link=event.target.closest?.('a[href]');if(!link||link.download||link.target&&link.target!=='_self')return;
  const url=new URL(link.href,location.href);return url.origin===location.origin&&!url.search&&known(url.pathname.replace(/\/?$/,'/'))?url:null;
 };
 const prepare=(url,path=url?.pathname)=>{
  path=path?.replace(/\/?$/,'/');if(!known(path))return Promise.resolve();
  if(path==='/discover/'){
   const from=location.href,selected=url?++attempt:attempt,page=pages[path];
   if(page?.content){if(url)navigate('/discover/'+url.hash);return Promise.resolve(page);}
   let ready=pending.get(path);if(!ready){ready=loadDiscovery().then(page=>pages[path]=page).finally(()=>pending.delete(path));pending.set(path,ready);}
   return ready.then(()=>{if(url&&selected===attempt&&location.href===from)navigate('/discover/'+url.hash);}).catch(()=>{if(url&&selected===attempt&&location.href===from)location.assign(url.href);});
  }
  const target=path;path=descriptor(path);
  const from=location.href,selected=url?++attempt:attempt,build=pages[path]?.preparedBuild??Object.values(pages).find(page=>page.preparedBuild)?.preparedBuild;
  let ready=pending.get(path);if(!ready){ready=(reuse(path,pages[path],build)??load(path,pages[path],build)).then(page=>pages[path]=page).finally(()=>pending.delete(path));pending.set(path,ready);}
  return ready.then(page=>{if(url&&selected===attempt&&location.href===from){document.getElementById('public-navigation-status')?.remove();if(page.preparedRoot){const frame=page.preparedRoot.querySelector('template#ledger-explore-frame');if(frame&&pages['/explore/'])pages['/explore/'].heldFrame=frame;dispatchEvent(new CustomEvent('bankeiz:prepared-discovery',{detail:{root:page.preparedRoot,path:page.runtime}}));delete page.preparedRoot;}navigate(target+url.hash);}}).catch(()=>{if(url&&selected===attempt&&location.href===from){
   document.getElementById('public-navigation-status')?.remove();const status=document.createElement('p'),retry=document.createElement('button');status.id='public-navigation-status';status.setAttribute('role','status');status.textContent='This page could not open. ';retry.textContent='Try again';retry.onclick=()=>{status.remove();void prepare(url);};status.append(retry);(document.querySelector('main:not([hidden])')??document.body).append(status);
  }});
 };
 opener=url=>prepare(url);const element=document.getElementById('receiz-navigation');if(element)element.openPreparedDiscovery=opener;
 document.addEventListener('click',event=>{if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;const url=destination(event);if(url&&needs(url.pathname.replace(/\/?$/,'/'))){event.preventDefault();void prepare(url);}});
 const warm=event=>{const url=destination(event);if(!url)return;const path=url.pathname.replace(/\/?$/,'/');if(path==='/analytics/')return;if(path==='/discover/'){if(needs(path))void prepare(undefined,path);return;}if(!reusable(pages[descriptor(path)],heldPublicFamily())&&needs(path))void prepare(undefined,url.pathname);};
 document.addEventListener('pointerover',warm,{passive:true});document.addEventListener('focusin',warm);return opener;
}
