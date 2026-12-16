import {preparedPublicCatalogCache,PREPARED_BANK_CATALOG_PATH,type PreparedBankCache} from './prepared-bank-cache';
import {preparePublicMarketSeedText,publicMarketDocumentHistory,type PublicMarketDocumentSeed} from './public-market-document-seed';
import {parseMarketCapSource,type MarketCapSource} from './market-projection/source';
import {SHARE_MARKET_HISTORY_POLICY,type MarketHistorySnapshot} from './market-projection/history';

export {PREPARED_BANK_CATALOG_PATH} from './prepared-bank-cache';
import {parsePublicMarket,refusesPublicMarketSelection,rememberPublicMarketResponse,prepareHeldPublicMarketResponse,retainPublicProfileHeaders,type PublicMarketCatalog} from './public-market';
import {curatePublicProfileHead,curatePublicProfileHeadRefusal,publicProfileHeaderDisplayBasis} from './public-profile-header';
import {publicProfileDirectoryBindings} from './public-profile-directory-contract';
import {retainedDiscoveredPublicCatalog,publishDiscoveredPublicCatalog} from './asset-publication-adoption';
import {restorePublicProfileDirectoryHeaders} from './public-profile-directory-retention';
const MAX=32*1024*1024,HEX=/^[a-f0-9]{64}$/;
export type PreparedBankReceipt={generation:string;build:string;bodySha256:string;state:'current'|'retained';coordinate:string;pendingCoordinate?:string};
export type PreparedBankCatalog={seed:PublicMarketDocumentSeed;capitalization:MarketCapSource;history:MarketHistorySnapshot;receipt:PreparedBankReceipt;fromCache?:true};
export type PreparedBankIdentity={generation:string;build:string;bodySha256:string};
export type CarriedBankCatalog={seed:PublicMarketDocumentSeed;capitalization:MarketCapSource;history:MarketHistorySnapshot;identity?:PreparedBankIdentity;receivedAt:number;fromCache?:true};
export type PublicDocumentHandoff={state:'current'|'retained';identity:unknown};
export type PublicDocumentAdoption={initialDocument?:boolean};
export type CarriedBankCatalogInput={seedText:string;hint:unknown};
export type PreparedBankCatalogState={phase:'idle'|'pending'|'carried'|'ready'|'fallback';value:PreparedBankCatalog|null;error:string|null;carried?:CarriedBankCatalog;bootstrapping?:true;bareCatalog?:PublicMarketCatalog};
type Fetcher=(path:string,init:RequestInit)=>Promise<Response>;
function receipt(response:Response):PreparedBankReceipt{
 const generation=response.headers.get('x-receiz-public-material-revision')??'',build=response.headers.get('x-receiz-public-render-build')??'',bodySha256=response.headers.get('x-receiz-public-html-sha256')??'',state=response.headers.get('x-receiz-public-html-state'),coordinate=response.headers.get('x-receiz-public-state-coordinate')??'',pending=response.headers.get('x-receiz-public-pending-state-coordinate');
 if(!response.ok||![generation,build,bodySha256,coordinate].every(value=>HEX.test(value))||state!=='current'&&state!=='retained'||state==='retained'&&(!pending||!HEX.test(pending)||pending===coordinate)||state==='current'&&pending!==null){void response.body?.cancel().catch(()=>{});throw Error('PREPARED_PUBLIC_CATALOG_UNAVAILABLE');}
 return{generation,build,bodySha256,state,coordinate,...(pending?{pendingCoordinate:pending}:{})};
}
// This channel carries inert v1 data. A newly qualified renderer can confirm
// the exact same bytes; its new receipt still replaces the previous receipt.
const sameBody=(a:PreparedBankReceipt,b:PreparedBankReceipt)=>a.generation===b.generation&&a.bodySha256===b.bodySha256;
const sameReceipt=(a:PreparedBankReceipt,b:PreparedBankReceipt)=>sameBody(a,b)&&a.build===b.build&&a.state===b.state&&a.coordinate===b.coordinate&&a.pendingCoordinate===b.pendingCoordinate;
/** Freeze each parsed public generation once. A matching HEAD can then safely
 * reuse these exact objects without parsing, hashing or walking them again. */
function immutable<T>(value:T):T{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const child of Object.values(value))immutable(child);Object.freeze(value);}return value;
}
export function untilAborted<T>(operation:Promise<T>,signal:AbortSignal):Promise<T>{
 signal.throwIfAborted();return new Promise<T>((resolve,reject)=>{
  const abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});
  operation.then(value=>{signal.removeEventListener('abort',abort);resolve(value);},error=>{signal.removeEventListener('abort',abort);reject(error);});
 });
}
async function body(response:Response,signal:AbortSignal){
 if(!/^text\/html(?:;|$)/i.test(response.headers.get('content-type')??'')||Number(response.headers.get('content-length'))>MAX||!response.body)throw Error('PREPARED_PUBLIC_CATALOG_INVALID');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 const cancel=()=>{void reader.cancel(signal.reason).catch(()=>{});};signal.addEventListener('abort',cancel,{once:true});
 try{for(;;){signal.throwIfAborted();const next=await untilAborted(reader.read(),signal);signal.throwIfAborted();if(next.done)break;size+=next.value.length;if(size>MAX)throw Error('PREPARED_PUBLIC_CATALOG_CAPACITY');chunks.push(next.value);}}finally{signal.removeEventListener('abort',cancel);void reader.cancel().catch(()=>{});reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 // Drop transport chunks before hashing. The same bounded bytes supply both
 // the digest and the strict decode, without an overlapping HTML string.
 chunks.length=0;
 const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');return{sha256,bytes};
}
/** Parse one exact complete public data response through the existing guards.
 * A disk restore uses its receipt as an identity hint, never as currentness. */
async function openedResponse(response:Response,signal:AbortSignal){
 const accepted=receipt(response),document=await body(response,signal);
 if(document.sha256!==accepted.bodySha256)throw Error('PREPARED_PUBLIC_CATALOG_DIGEST_MISMATCH');
 const scripts=[...new TextDecoder('utf-8',{fatal:true}).decode(document.bytes).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].filter(match=>/(?:^|\s)id\s*=\s*(?:"public-market-seed"|'public-market-seed')(?=\s|$)/i.test(match[1])&&/(?:^|\s)type\s*=\s*(?:"application\/json"|'application\/json')(?=\s|$)/i.test(match[1]));
 if(scripts.length!==1)throw Error('PREPARED_PUBLIC_CATALOG_INVALID');
 const seed=await preparePublicMarketSeedText(scripts[0][2]);
 if(!seed||seed.path!=='bank'||seed.generation!==accepted.generation||!seed.capitalization)throw Error('PREPARED_PUBLIC_CATALOG_INVALID');
 const history=publicMarketDocumentHistory(seed),capitalization=parseMarketCapSource({ok:true,marketCapProjection:seed.capitalization});
 if(!history||history.historyPolicy!==SHARE_MARKET_HISTORY_POLICY||seed.asOfPulse<history.summary.serverPulse)throw Error('PREPARED_PUBLIC_CATALOG_INVALID');
 return{seed,history,capitalization,receipt:accepted,bytes:document.bytes};
}
function retainedResponse(value:Awaited<ReturnType<typeof openedResponse>>){
 const r=value.receipt;
 return new Response(value.bytes,{headers:{'content-type':'text/html; charset=utf-8','content-length':String(value.bytes.byteLength),'x-receiz-public-material-revision':r.generation,'x-receiz-public-render-build':r.build,'x-receiz-public-html-sha256':r.bodySha256,'x-receiz-public-html-state':r.state,'x-receiz-public-state-coordinate':r.coordinate,...(r.pendingCoordinate?{'x-receiz-public-pending-state-coordinate':r.pendingCoordinate}:{})}});
}
/** One public display generation, never a financial Source. Read-only API
 * bytes are decoded in the background; account entry never awaits this work. */
export function createPreparedBankCatalogReader(fetcher:Fetcher=(path,init)=>fetch(path,init),input?:CarriedBankCatalogInput,storage?:PreparedBankCache){
 let state:PreparedBankCatalogState=immutable({phase:'idle',value:null,error:null}),held:PreparedBankCatalog|null=null,flight:Promise<PreparedBankCatalog|null>|undefined,controller:AbortController|undefined,epoch=0;
 let initialDocumentSeed:PublicMarketDocumentSeed|null=null;
 const selectedCatalog=()=>{const marker=typeof document==='undefined'?null:document.getElementById('receiz-navigation') as (HTMLElement&{publicMarketCatalog?:()=>PublicMarketCatalog|null})|null;return retainedDiscoveredPublicCatalog()??marker?.publicMarketCatalog?.()??null;};
 const initialSelection=(catalog:PublicMarketCatalog|null)=>!!initialDocumentSeed&&!!catalog&&catalog.revision===initialDocumentSeed.catalog.revision;
 const listeners=new Set<()=>void>();let bareCatalog:PublicMarketCatalog|null=null,carried:CarriedBankCatalog|null=null,bootstrapping=!!input||!!storage,carriedBodyVerified=false,displayRevision=0,acceptedIdentity:PublicMarketDocumentSeed|null=null,acceptedAt=0;const observedDocuments=new Set<string>(),appliedFamilies=new WeakSet<PublicMarketDocumentSeed>();
 const publish=(next:PreparedBankCatalogState,beforeNotify?:()=>void)=>{const value={...next,...(bareCatalog?{bareCatalog}:{}),...(carried?{carried}:{}),...(bootstrapping?{bootstrapping:true as const}:{})};if(value.phase===state.phase&&value.value===state.value&&value.error===state.error&&state.carried===value.carried&&state.bareCatalog===value.bareCatalog&&state.bootstrapping===value.bootstrapping)return;state=immutable(value);beforeNotify?.();for(const listener of listeners)listener();};
 // Capture all caller-owned input before asynchronous decode. This identity is
 // a cache hint only; only a later actual HEAD can supply a receipt/verdict.
 const seedText=input?.seedText,hint=input?.hint as Partial<PreparedBankIdentity>|undefined,identity=hint?{generation:hint.generation,build:hint.build,bodySha256:hint.bodySha256}:null;
 let scheduledCacheIdentity:string|null=null;
 const retain=(value:Awaited<ReturnType<typeof openedResponse>>)=>{
  if(!storage)return;const key=value.receipt.generation+':'+value.receipt.bodySha256;if(scheduledCacheIdentity===key)return;scheduledCacheIdentity=key;
  let previous:string|null|undefined;try{previous=localStorage.getItem('receiz-bank-public-discovery-v2');}catch{/* Optional display copy. */}
  const failed=()=>{if(scheduledCacheIdentity===key)scheduledCacheIdentity=null;};
  try{void storage.write(retainedResponse(value),()=>{if(previous!==undefined)try{if(localStorage.getItem('receiz-bank-public-discovery-v2')===previous)localStorage.removeItem('receiz-bank-public-discovery-v2');}catch{/* A newer or unavailable copy stays untouched. */}}).catch(failed);}catch{failed();}
 };
 if(bootstrapping)publish({phase:'pending',value:null,error:null});
 const bootRevision=displayRevision;
 let bootstrap:Promise<CarriedBankCatalog|null>|undefined=input||storage?(async()=>{let cached:Response|null=null;try{
  if(!input){
   // One local-read budget covers cache lookup and body decoding together.
   const signal=AbortSignal.timeout(15000);
   cached=await untilAborted(storage!.read(),signal);if(displayRevision!==bootRevision)return carried;
   if(!cached){bootstrapping=false;publish({phase:flight?'pending':'idle',value:held,error:null});return null;}
   const marker=typeof document==='undefined'?null:document.getElementById('receiz-navigation') as (HTMLElement&{publicMarketCatalog?:()=>PublicMarketCatalog|null})|null;
   // Neither historical response form can replace the complete selected view.
   const selected=selectedCatalog(),directory=cached.headers.get('x-bankeiz-profile-directory');
   if(initialDocumentSeed&&!/^application\/json(?:;|$)/i.test(cached.headers.get('content-type')??'')){
    // Only the retained selected membership response can supersede first HTML.
    // An older prepared HTML copy does not become a newly accepted document.
    void cached.body?.cancel().catch(()=>{});bootstrapping=false;publish({phase:flight?'pending':'carried',value:held,error:null});return carried;
   }
   if(selected?.complete&&!initialSelection(selected)){
    // The same cache read can hold unseen profile headers when localStorage
    // was full. Recover those operands in the background, never its older
    // membership/history or a prepared-document receipt.
    if(cached.ok&&directory&&HEX.test(directory)&&/^application\/json(?:;|$)/i.test(cached.headers.get('content-type')??'')&&Number(cached.headers.get('content-length'))<=MAX){
     const input=await untilAborted(cached.json(),signal),latest=retainedDiscoveredPublicCatalog()??marker?.publicMarketCatalog?.();
     if(displayRevision===bootRevision&&latest===selected){const next=restorePublicProfileDirectoryHeaders(input,directory,selected);if(next!==selected){prepareHeldPublicMarketResponse(next);bareCatalog=immutable(next);publishDiscoveredPublicCatalog(next,undefined,selected);}}
    }else void cached.body?.cancel().catch(()=>{});
    bootstrapping=false;publish({phase:flight?'pending':'idle',value:held,error:null});return null;
   }
   if(/^application\/json(?:;|$)/i.test(cached.headers.get('content-type')??'')){
    if(!cached.ok||Number(cached.headers.get('content-length'))>MAX)throw Error('PREPARED_PUBLIC_CATALOG_INVALID');
    const input=await untilAborted(cached.json(),signal);if(displayRevision!==bootRevision)return carried;
    const latest=selectedCatalog();
    if(latest?.complete&&!initialSelection(latest)){bootstrapping=false;publish({phase:flight?'pending':'idle',value:held,error:null});return null;}
    let catalog=parsePublicMarket(input,input?.snapshot);if(!catalog.complete)throw Error('PREPARED_PUBLIC_CATALOG_INCOMPLETE');
    const initial=initialDocumentSeed as PublicMarketDocumentSeed|null;
    if(latest&&initial&&initialSelection(latest)){
     // Only the shipped fallback's membership yields. Keep owner-bound edits
     // and privacy refusals already accepted while its local cache opened.
     const heads=(value:PublicMarketCatalog)=>[...(value.publicProfileHeads??[]),...(value.publicProfileHeadRefusals??[])],basis=(head:unknown)=>publicProfileHeaderDisplayBasis(head)??JSON.stringify(head);
     const expected=new Map(heads(initial.catalog).map(head=>[String(head.profile.userId),basis(head)])),bound=publicProfileDirectoryBindings(catalog);
     const changed=heads(latest).filter(head=>basis(head)!==expected.get(String(head.profile.userId))&&bound({userId:head.profile.userId,username:head.profile.username}));
     if(changed.length)catalog=retainPublicProfileHeaders({...catalog,publicProfileHeads:changed.flatMap(value=>{const head=curatePublicProfileHead(value);return head?[head]:[];}),publicProfileHeadRefusals:changed.flatMap(value=>{const head=curatePublicProfileHeadRefusal(value);return head?[head]:[];})},catalog);
    }
    rememberPublicMarketResponse(catalog,input);bareCatalog=immutable(catalog);bootstrapping=false;publishDiscoveredPublicCatalog(bareCatalog,undefined,latest);publish({phase:flight?'pending':'idle',value:held,error:null});return null;
   }
   const value=await untilAborted(openedResponse(cached,signal),signal);if(displayRevision!==bootRevision)return carried;
   const length=cached.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)!==value.bytes.byteLength))throw Error('PREPARED_PUBLIC_CATALOG_SIZE_MISMATCH');
   const r=value.receipt;carried=immutable({seed:value.seed,capitalization:value.capitalization,history:value.history,identity:{generation:r.generation,build:r.build,bodySha256:r.bodySha256},receivedAt:Date.now(),fromCache:true});
   carriedBodyVerified=true;scheduledCacheIdentity=r.generation+':'+r.bodySha256;observedDocuments.add(r.generation);bootstrapping=false;publish({phase:flight?'pending':'carried',value:held,error:null});return carried;
  }
  if(typeof seedText!=='string'||!identity||![identity.generation,identity.build,identity.bodySha256].every(value=>typeof value==='string'&&HEX.test(value)))throw Error('PREPARED_PUBLIC_CARRIED_INVALID');
  const seed=await preparePublicMarketSeedText(seedText);if(displayRevision!==bootRevision)return carried;
  if(!seed||seed.path!=='bank'||seed.generation!==identity.generation||!seed.capitalization)throw Error('PREPARED_PUBLIC_CARRIED_INVALID');
  const history=publicMarketDocumentHistory(seed),capitalization=parseMarketCapSource({ok:true,marketCapProjection:seed.capitalization});
  if(!history||history.historyPolicy!==SHARE_MARKET_HISTORY_POLICY||seed.asOfPulse<history.summary.serverPulse)throw Error('PREPARED_PUBLIC_CARRIED_INVALID');
  observedDocuments.add(seed.generation);carried=immutable({seed,capitalization,history,identity:identity as PreparedBankIdentity,receivedAt:Date.now()});bootstrapping=false;publish({phase:flight?'pending':'carried',value:held,error:null});return carried;
 }catch{if(displayRevision!==bootRevision)return carried;if(cached)void Promise.resolve().then(()=>storage!.discard(cached!)).catch(()=>{});bootstrapping=false;publish({phase:input?'fallback':flight?'pending':'idle',value:held,error:input?'Carried public collection unavailable.':null});return null;}})():Promise.resolve(null);
 // Share the restore while it is pending. A settled promise would otherwise
 // keep the entire first catalog alive after its replacement.
 const releaseBootstrap=()=>{bootstrap=undefined;};
 void bootstrap.then(releaseBootstrap,releaseBootstrap);
 const selectedDisplay=():CarriedBankCatalog|null=>held
  ? {seed:held.seed,capitalization:held.capitalization,history:held.history,receivedAt:acceptedAt,...(held.fromCache?{fromCache:true as const}:{})}
  : carried;
 function read(options:{restart?:boolean}={}):Promise<PreparedBankCatalog|null>{
  if(flight&&!options.restart)return flight;
  controller?.abort();const selected=new AbortController(),ticket=++epoch;controller=selected;
  const signal=AbortSignal.any([selected.signal,AbortSignal.timeout(15000)]),selectedRead=()=>ticket===epoch&&!selected.signal.aborted,current=()=>{if(!selectedRead())return false;signal.throwIfAborted();return true;};
  if(!held)publish({phase:'pending',value:null,error:null});
  const request=(method:'GET'|'HEAD')=>untilAborted(fetcher(PREPARED_BANK_CATALOG_PATH,{method,credentials:'omit',redirect:'error',cache:'no-store',signal,headers:{accept:'text/html'}}).then(response=>{if(signal.aborted){void response.body?.cancel().catch(()=>{});signal.throwIfAborted();}return response;}),signal);
  const job=(async()=>{try{
   if(bootstrapping)await bootstrap;if(!current())return null;
   let head:PreparedBankReceipt|undefined;
   if(held||carried?.identity){const response=await request('HEAD');head=receipt(response);void response.body?.cancel().catch(()=>{});if(!current())return null;
    if(held&&sameBody(head,held.receipt)){held=sameReceipt(head,held.receipt)?held:immutable({...held,receipt:head});acceptedIdentity=held.seed;acceptedAt=Date.now();publish({phase:'ready',value:held,error:null});return held;}
    if(!held&&carried?.identity&&head.generation===carried.identity.generation&&(head.build===carried.identity.build||carriedBodyVerified)&&head.bodySha256===carried.identity.bodySha256){held=immutable({seed:carried.seed,capitalization:carried.capitalization,history:carried.history,receipt:head,...(carried.fromCache?{fromCache:true as const}:{})});carried=null;acceptedIdentity=held.seed;acceptedAt=Date.now();publish({phase:'ready',value:held,error:null});return held;}
    publish({phase:'pending',value:held,error:null});
   }
   const response=await request('GET');
   // HEAD is an invalidation hint. GET qualifies its own exact complete bytes.
   const value=await openedResponse(response,signal);if(!current())return null;
   if(refusesPublicMarketSelection(value.seed.catalog,selectedCatalog())){publish({phase:held?'ready':carried?'carried':'idle',value:held,error:null});return held;}
   held=immutable({seed:value.seed,capitalization:value.capitalization,history:value.history,receipt:value.receipt});bareCatalog=null;carried=null;initialDocumentSeed=null;carriedBodyVerified=false;acceptedIdentity=held.seed;acceptedAt=Date.now();retain(value);publish({phase:'ready',value:held,error:null});return held;
  }catch{if(selectedRead())publish({phase:'fallback',value:held,error:'Prepared public collection unavailable.'});return null;}
  })();flight=job;void job.finally(()=>{if(flight===job){flight=undefined;controller=undefined;}}).catch(()=>{});return job;
 }
 function adoptDocument(seed:PublicMarketDocumentSeed,accept:(display:CarriedBankCatalog)=>void,qualification?:PublicDocumentHandoff,options:PublicDocumentAdoption={}){
  const selected=selectedCatalog();
  // First HTML is a ready fallback, not a new input that can revoke a durable
  // reader selection which finished restoring before this module mounted.
  if(options.initialDocument&&(bareCatalog?.complete||selected?.complete&&selected!==seed.catalog&&selected.items!==seed.catalog.items&&!initialSelection(selected))){observedDocuments.add(seed.generation);return null;}
  const current=held??carried;
  const keep=()=>{if(!current||appliedFamilies.has(current.seed))return null;appliedFamilies.add(current.seed);const display=selectedDisplay()!;accept(display);return display;};
  // A real current Bank packet keeps its exact parsed identity. A retained or
  // late public response cannot replace a stronger family observed meanwhile.
  if(current?.seed.generation===seed.generation)return keep();
  if(current&&current.seed!==initialDocumentSeed&&(qualification?.state!=='current'||qualification.identity!==acceptedIdentity))return keep();
  if(observedDocuments.has(seed.generation))return null;
  const history=publicMarketDocumentHistory(seed);if(!seed.catalog.complete||!seed.capitalization||!history||history.historyPolicy!==SHARE_MARKET_HISTORY_POLICY||seed.asOfPulse<history.summary.serverPulse)return null;
  const capitalization=parseMarketCapSource({ok:true,marketCapProjection:seed.capitalization}),display=immutable({seed,history,capitalization,receivedAt:Date.now()});
  if(options.initialDocument&&!current&&!bareCatalog&&displayRevision===bootRevision){
   initialDocumentSeed=seed;observedDocuments.add(seed.generation);appliedFamilies.add(seed);carried=display;acceptedIdentity=seed;acceptedAt=display.receivedAt;
   // Keep the bounded local restore alive beside the immediate first frame.
   publish({phase:'carried',value:null,error:null},()=>accept(display));return display;
  }
  initialDocumentSeed=null;
  // No Bank data-body hint or Source currentness verdict is manufactured.
  if(identity?.generation&&HEX.test(identity.generation))observedDocuments.add(identity.generation);if(held)observedDocuments.add(held.seed.generation);if(carried)observedDocuments.add(carried.seed.generation);observedDocuments.add(seed.generation);appliedFamilies.add(seed);++displayRevision;++epoch;controller?.abort();controller=undefined;flight=undefined;held=null;bareCatalog=null;carried=display;carriedBodyVerified=false;bootstrapping=false;acceptedIdentity=seed;acceptedAt=display.receivedAt;
  publish({phase:'carried',value:null,error:null},()=>accept(display));return display;
 }
 return{getSnapshot:()=>state,subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},read,bootstrap:()=>bootstrap??Promise.resolve(selectedDisplay()),adoptDocument,identity:()=>acceptedIdentity};
}
function carriedDocumentInput():CarriedBankCatalogInput|undefined{
 if(typeof document==='undefined'||typeof location==='undefined'||location.pathname!=='/')return;
 const seed=document.getElementById('bank-public-market-seed'),hint=document.getElementById('bank-public-market-hint'),seedText=seed?.textContent,text=hint?.textContent;
 seed?.remove();hint?.remove();
 if(!seedText||!text||text.length>1024)return;try{return{seedText,hint:JSON.parse(text)};}catch{return;}
}
const reader=createPreparedBankCatalogReader(undefined,carriedDocumentInput(),preparedPublicCatalogCache);
export const prepareCarriedBankCatalog=reader.bootstrap;
export const adoptPublicDocumentCatalog=reader.adoptDocument;
export const publicMarketIdentity=reader.identity;
function exposeIdentity(){const marker=document.getElementById('receiz-navigation');if(marker)Object.assign(marker,{publicMarketIdentity,publicMarketDocument:()=>{const state=reader.getSnapshot();return(state.value??state.carried)?.seed??null;},subscribePublicMarketDocument:reader.subscribe});}
if(typeof document!=='undefined'){exposeIdentity();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',exposeIdentity,{once:true});}
export const readPreparedBankCatalog=reader.read;
export const preparedBankCatalogState=reader.getSnapshot;
export const subscribePreparedBankCatalog=reader.subscribe;
export function preparedBankCatalogEnabled(){if(typeof document==='undefined'||typeof location==='undefined'||location.pathname!=='/')return false;const state=reader.getSnapshot();return !!(state.value??state.carried);}
