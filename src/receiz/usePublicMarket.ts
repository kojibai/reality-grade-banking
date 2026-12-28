import {subscribePublicProfileDirectory} from './public-profile-directory';
import {untilAborted,preparedBankCatalogEnabled,preparedBankCatalogState,subscribePreparedBankCatalog,prepareCarriedBankCatalog,adoptPublicDocumentCatalog,type PublicDocumentHandoff,type PreparedBankCatalog} from './prepared-bank-catalog';
import {readPublicMarketDocumentSeed,type PublicMarketDocumentSeed} from './public-market-document-seed';
import {compatibleShareInventory,mergeShareInventory} from './market-share-inventory';
import {retainPublicMomentManifest} from './public-asset-manifest';
import { useCallback, useEffect, useMemo, useRef, useState,useSyncExternalStore,type SetStateAction } from 'react';
import {liveDisplaySource,marketDisplayPulse} from './market-projection/market-display-pulse';
import {restoreDisplayKai} from './display-kai';
import {prepareReceizKai} from '../../node_modules/@receiz/sdk/dist/v124Kai.js';
import { fetchPublicSports, mergePublicSports,retainPublicSportsInput,readStoredPublicSportsInput,restorePublicSportsInput,retainSelectedPublicSportsInput } from './public-sports';
import { fetchPublicMarket,observePublicMarketMembership, refusesPublicMarketSelection, rememberPublicMarketResponse, retainPublicMarket, retainPublicProfileHeaders, reusePublicMarketResponse, fetchPublicQuotes, readRetainedPublicQuotes, mergePublicQuotes, parsePublicMarket, rememberPublicOriginalLocators, retainPublicArtwork, validatePublicQuotes, type PublicMarketCatalog } from './public-market';
import {prepareMarketDisplaySource,useMarketDisplaySource,adoptMarketDisplaySource} from './market-projection/display-source';
import {publicCatalogAtPulse} from './market-projection/catalog-prices';
import {currencyQuoteRevision,subscribeCurrencyPriceHistory} from './currency-ledger-view';

import {acceptDiscoveredPublicAssets,assetPublicationFreshnessHint,mergeAdmittedPublicAssets,subscribeAssetPublicationAdmissions,retainedDiscoveredPublicCatalog,publishDiscoveredPublicCatalog} from './asset-publication-adoption';
function adoptCatalog(catalog:PublicMarketCatalog|null){const next=mergeAdmittedPublicAssets(catalog??{items:[],complete:false,revision:'local-admission',observedAt:null,sourceCount:0});return catalog||next.items.length?next:null;}
export const PUBLIC_MARKET_CACHE_KEY = 'receiz-bank-public-discovery-v2';
// Public workspaces share the settled source already in this document. Optional
// browser storage can be too small for the complete collection and card input.
let restoredDiskCatalog:PublicMarketCatalog|null=null;
let retainedCatalog:PublicMarketCatalog|null=null,retainedSports:unknown=null,restored=false,preparedDocument=false,lastRefreshAt=0,lastRefreshFailed=false;
// Complete discovery can also arrive through the existing publication path.
// Its selection supersedes older membership attempts, including their errors.
let membershipRevision=0;
const refreshInterval=60_000;
const catalogListeners=new Set<()=>void>();
const subscribeCatalog=(listener:()=>void)=>{catalogListeners.add(listener);const unsubscribe=subscribePreparedBankCatalog(listener);return()=>{catalogListeners.delete(listener);unsubscribe();};};
const inactiveCatalog=()=>()=>{};
function restorePublicCatalog(): PublicMarketCatalog | null {
  const carried=readPublicMarketDocumentSeed();if(carried){preparedDocument=true;if(!lastRefreshAt)lastRefreshAt=Date.now();rememberPublicOriginalLocators(carried.catalog);return carried.catalog;}
  retainedSports=readStoredPublicSportsInput();
  try { const saved = localStorage.getItem(PUBLIC_MARKET_CACHE_KEY); const input = saved ? JSON.parse(saved) : null; const catalog = input ? parsePublicMarket(input, input.snapshot) : null; if (!catalog) return null; rememberPublicMarketResponse(catalog,input);rememberPublicOriginalLocators(catalog); const disk=mergePublicSports(catalog,retainedSports);reusePublicMarketResponse(catalog,disk);restoredDiskCatalog=disk;if(catalog.complete&&!lastRefreshAt&&typeof location!=='undefined'&&location.pathname==='/')lastRefreshAt=Date.now();return disk; } catch { return null; }
}
// Only this exact disk-restored display may yield to the complete carried
// family. A subsequent RAM publication has a different reference.
function restoreAdoptedCatalog(){const cached=restorePublicCatalog(),catalog=adoptCatalog(cached);if(cached&&catalog)reusePublicMarketResponse(cached,catalog);if(cached&&cached===restoredDiskCatalog)restoredDiskCatalog=catalog;return catalog;}
let adoptedPrepared:PreparedBankCatalog['seed']|null=null,adoptedCarried:PreparedBankCatalog['seed']|null=null,adoptedBare:PublicMarketCatalog|null=null;
function readPublicCatalog(){
 const prepared=preparedBankCatalogState();
 // A complete publication may have settled in Feed before this owner loaded.
 // Its RAM selection precedes historical disk/carried display, never a newly
 // qualified Bank packet or an already selected RAM successor.
 if(!retainedCatalog&&!restored&&!prepared.value){const accepted=retainedDiscoveredPublicCatalog();if(accepted){restored=true;retainedCatalog=adoptCatalog(accepted);if(retainedCatalog)reusePublicMarketResponse(accepted,retainedCatalog);if(!lastRefreshAt)lastRefreshAt=Date.now();}}
 if((!prepared.value&&!prepared.carried||(prepared.value??prepared.carried)?.fromCache)&&!retainedCatalog&&!restored){restored=true;retainedCatalog=restoreAdoptedCatalog();}
 if(prepared.bareCatalog!==adoptedBare&&prepared.bareCatalog&&!retainedCatalog?.complete&&!retainedDiscoveredPublicCatalog()){adoptedBare=prepared.bareCatalog;restored=true;retainedCatalog=adoptCatalog(mergePublicSports(prepared.bareCatalog,retainedSports));restoredDiskCatalog=retainedCatalog;if(retainedCatalog)reusePublicMarketResponse(prepared.bareCatalog,retainedCatalog);rememberPublicOriginalLocators(retainedCatalog!);if(!lastRefreshAt)lastRefreshAt=Date.now();}
  if(prepared.value){const value=prepared.value;if(refusesPublicMarketSelection(value.seed.catalog,retainedCatalog)||value.fromCache&&retainedCatalog?.complete&&retainedCatalog!==value.seed.catalog){adoptedPrepared=value.seed;adoptedCarried=value.seed;return retainedCatalog;}if(adoptedPrepared!==value.seed){adoptedPrepared=value.seed;if(!lastRefreshAt)lastRefreshAt=Date.now();if(value.seed!==adoptedCarried){restored=true;retainedCatalog=adoptCatalog(value.seed.catalog);rememberPublicOriginalLocators(retainedCatalog!);}}return retainedCatalog;}
 if(preparedBankCatalogEnabled()){
  if(prepared.carried){const value=prepared.carried;if(adoptedCarried!==value.seed){
   // A boot display cannot roll back a newer public discovery that completed
   // while this document's compressed seed was being decoded.
   if(refusesPublicMarketSelection(value.seed.catalog,retainedCatalog)||value.fromCache&&retainedCatalog?.complete){adoptedCarried=value.seed;}
   else if(!retainedCatalog||retainedCatalog===restoredDiskCatalog||retainedCatalog.revision==='local-admission'){adoptedCarried=value.seed;restored=true;retainedCatalog=adoptCatalog(value.seed.catalog);rememberPublicOriginalLocators(retainedCatalog!);}
   if(!lastRefreshAt)lastRefreshAt=value.receivedAt;
  }return retainedCatalog;}
  if(prepared.phase!=='fallback'){
   if(!retainedCatalog&&!restored){restored=true;retainedCatalog=restoreAdoptedCatalog();}
   return retainedCatalog;
  }
 }
 if(!restored){restored=true;retainedCatalog=restoreAdoptedCatalog();}return retainedCatalog;}
/** The existing public entry has already qualified its saved document. Adopt
 * its parsed family once; no new Bank receipt or caller funding is inferred. */
export function adoptPublicMarketDocument(seed:PublicMarketDocumentSeed,qualification?:PublicDocumentHandoff,options?:{initialDocument?:boolean}){
 const previous=readPublicCatalog();
 if(refusesPublicMarketSelection(seed.catalog,previous))return null;
 const adopted=adoptPublicDocumentCatalog(seed,display=>{retainedCatalog=adoptCatalog(display.seed.catalog);restored=true;preparedDocument=true;adoptedCarried=display.seed;lastRefreshAt=display.receivedAt;adoptMarketDisplaySource(display.capitalization);},qualification,options);
 const held=preparedBankCatalogState();if(adopted||(held.value??held.carried)?.seed.generation===seed.generation)preparedDocument=true;
 if(adopted){
  rememberPublicOriginalLocators(retainedCatalog!);
  // The accepted Market document can already carry this Original's exact
  // listing. Release its local wait using the same membership acceptance as
  // a live response, without treating an individual asset frame as a listing.
  if(seed.catalog.complete&&publishDiscoveredPublicCatalog(seed.catalog,undefined,previous)&&adopted.seed===seed)acceptDiscoveredPublicAssets(seed.catalog);
  for(const listener of catalogListeners)listener();
 }
 return adopted;
}
function publishPublicCatalog(next:SetStateAction<PublicMarketCatalog|null>,selectedSuccessor=false){
  const current=readPublicCatalog(),candidate=typeof next==='function'?next(current):next;
  // An already selected shared successor cannot be vetoed by a display
  // clock. Unselected legacy reads retain their late-response rollback guard.
  const currentAt=Date.parse(current?.observedAt??''),candidateAt=Date.parse(candidate?.observedAt??'');
  if(candidate&&(refusesPublicMarketSelection(candidate,current)||!candidate.selection&&!selectedSuccessor&&candidate.complete&&Number.isFinite(currentAt)&&Number.isFinite(candidateAt)&&candidateAt<currentAt))return current;
  const updated=adoptCatalog(candidate?retainPublicProfileHeaders(candidate,current):candidate);
  if(updated===current)return current;retainedCatalog=updated;for(const listener of catalogListeners)listener();return updated;
}
// The accepted public projection belongs to the document, even when its last
// Market consumer is hidden or unmounted. The prepared receipt stays separate.
subscribeAssetPublicationAdmissions((accepted,snapshot)=>{const before=readPublicCatalog(),selected=publishPublicCatalog(current=>{
 if(!accepted)return snapshot&&current?mergePublicQuotes(current,snapshot):current;
 if(!accepted.complete&&current)return current;if(accepted===retainedDiscoveredPublicCatalog())return accepted;const previous=new Map(current?.items.map(item=>[item.id,item]));
 const updated=mergePublicSports({...accepted,items:accepted.items.map(item=>{const prior=previous.get(item.id),sameSource=prior?.assetId===item.assetId&&prior.originalDigest===item.originalDigest,next={...retainPublicMomentManifest(retainPublicArtwork(item,prior),prior),shareInventory:mergeShareInventory(sameSource?compatibleShareInventory(item,prior?.shareInventory):undefined,compatibleShareInventory(item,item.shareInventory)??null)};return sameSource&&!item.chart.length&&prior?.chart.length?{...next,priceUsd:prior.priceUsd,changePct:prior.changePct,chart:prior.chart}:next;})},retainedSports,current);
 return snapshot?mergePublicQuotes(updated,snapshot):updated;
},accepted?.complete===true&&accepted===retainedDiscoveredPublicCatalog());if(before&&selected&&!accepted){if(snapshot)retainPublicMarket(before,snapshot,selected);else reusePublicMarketResponse(before,selected);}if(accepted?.complete&&selected&&selected!==before){retainPublicMarket(accepted,snapshot,selected,before);membershipRevision++;lastRefreshAt=Date.now();lastRefreshFailed=false;}},readPublicCatalog);
function exposePublicCatalog(){const marker=document.getElementById('receiz-navigation');if(marker)Object.assign(marker,{publicMarketCatalog:readPublicCatalog,subscribePublicMarketCatalog:subscribeCatalog});}
if(typeof document!=='undefined'){void prepareCarriedBankCatalog().then(()=>{const prepared=preparedBankCatalogState();if(!prepared.bareCatalog&&!prepared.value&&!prepared.carried)return;const before=retainedCatalog;readPublicCatalog();if(before!==retainedCatalog)for(const listener of catalogListeners)listener();});exposePublicCatalog();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',exposePublicCatalog,{once:true});}
let shippedCatalog:Promise<PublicMarketCatalog>|undefined,shippedSports:Promise<void>|undefined;
let shippedSportsSnapshot:Promise<unknown>|undefined;

/** Share the published collectible input between prepared Analytics and the live Market reader. */
export function readShippedSportsSnapshot():Promise<unknown>{
  if(shippedSportsSnapshot)return shippedSportsSnapshot;
  const attempt=fetch('/receiz-public-sports.json',{credentials:'omit'}).then(response=>{
    if(!response.ok)throw Error('Public collectible snapshot unavailable.');
    return response.json();
  });
  shippedSportsSnapshot=attempt;
  void attempt.catch(()=>{if(shippedSportsSnapshot===attempt)shippedSportsSnapshot=undefined;});
  return attempt;
}
/** Shipped inputs belong to this document, not to a mounted surface. Parse and
 * adopt each once; closing one consumer cannot cancel another's preparation. */
export function prepareShippedCatalog():Promise<PublicMarketCatalog>{
  if(shippedCatalog)return shippedCatalog;
  const attempt=(async()=>{
    const signal=AbortSignal.timeout(15000),response=await untilAborted(fetch('/receiz-public-market.json',{credentials:'omit',signal}),signal);
    if(!response.ok)throw Error('Public collection snapshot unavailable.');
    const input=await untilAborted(response.json(),signal),cached=parsePublicMarket(input,input.snapshot);rememberPublicOriginalLocators(cached);
    publishPublicCatalog(current=>{
      // A shipped copy seeds missing membership. It can only enrich the
      // already selected family, including one carrying local Source additions.
      if(!current||current.revision==='local-admission')return mergePublicSports(cached,retainedSports,current);
      const hints=new Map(cached.items.map(item=>[item.id,item]));
      const updated={...current,items:current.items.map(item=>{
        const hint=hints.get(item.id);
        if(!hint||hint.assetId!==item.assetId||hint.pulse!==item.pulse||hint.originalDigest!==item.originalDigest||hint.verifyUrl!==item.verifyUrl)return item;
        const presented=item.mediaKind===undefined&&hint.mediaKind!==undefined?{...item,mediaKind:hint.mediaKind}:item;
        return {...retainPublicMomentManifest(retainPublicArtwork(presented,hint),hint),shareInventory:mergeShareInventory(compatibleShareInventory(item,item.shareInventory),compatibleShareInventory(item,hint.shareInventory)??null),...(item.hasLongForm===undefined?{hasLongForm:hint.hasLongForm,readingUrl:hint.readingUrl}:{}),...(!item.livePulseSeed&&hint.livePulseSeed?{livePulseSeed:hint.livePulseSeed,valuationBinding:hint.valuationBinding}:{})};
      })};reusePublicMarketResponse(current,updated);return updated;
    });
    return cached;
  })();
  shippedCatalog=attempt;void attempt.catch(()=>{if(shippedCatalog===attempt)shippedCatalog=undefined;});return attempt;
}
function prepareShippedSports():Promise<void>{
  if(shippedSports)return shippedSports;
  const attempt=(async()=>{
    const restored=retainedSports?null:await restorePublicSportsInput();
    if(restored){retainedSports=restored;const before=readPublicCatalog(),selected=publishPublicCatalog(current=>current?mergePublicSports(current,restored):current);if(before&&selected)reusePublicMarketResponse(before,selected);return;}
    const data=await readShippedSportsSnapshot(),next=retainedSports?retainPublicSportsInput(data,retainedSports):data;
    if(next===retainedSports)return;retainedSports=next;const before=readPublicCatalog(),selected=publishPublicCatalog(current=>current?mergePublicSports(current,next):current);if(before&&selected)reusePublicMarketResponse(before,selected);retainSelectedPublicSportsInput(next);
  })();
  shippedSports=attempt;void attempt.catch(()=>{if(shippedSports===attempt)shippedSports=undefined;});return attempt;
}
/** Use the directory's existing conditional request for a held family.
 * Newly published local Sources still use their exact delivery hint. */
function selectedMembershipObservation(catalog:PublicMarketCatalog|null,signal:AbortSignal):Promise<PublicMarketCatalog|null>{
 const afterPublication=assetPublicationFreshnessHint();
 if(!afterPublication&&catalog?.complete&&/^(?:[a-f0-9]{64}|\d+:[a-f0-9]{16})$/.test(catalog.revision)){
  return observePublicMarketMembership(catalog.revision,catalog.publicProfileHeadsRevision);
 }
 return fetchPublicMarket(signal,afterPublication);
}
export function usePublicMarket(active = true, displayActive = active, selectedItemId?:string|null|ReadonlySet<string>, prepareProfileDisplay=false, hasCarriedProfileFrame=false, standaloneProof=false) {
  const preparedSnapshot=useSyncExternalStore(active||displayActive?subscribePreparedBankCatalog:inactiveCatalog,preparedBankCatalogState,preparedBankCatalogState);
  const pricingSource=useMarketDisplaySource(),[observedPulse,setPulse]=useState(()=>marketDisplayPulse(0));
  const carriedPulse=Math.max(pricingSource?.serverPulse??0,(preparedSnapshot.value??preparedSnapshot.carried)?.seed.asOfPulse??0);
  const pulse=Math.max(observedPulse,carriedPulse);
  // Advance from the newest held display coordinate even if the recovered
  // reading is older. This never issues a pulse or changes execution authority.
  const [readDisplay]=useState(()=>liveDisplaySource());
  const displayFloor=useRef(carriedPulse);
  useEffect(()=>{
    displayFloor.current=Math.max(displayFloor.current,carriedPulse);
    if(displayActive)readDisplay(displayFloor.current);
  },[carriedPulse,displayActive,readDisplay]);
  // Profile display subscribes to existing public state without activating
  // Market polling. A genuinely missing local collection uses its shipped
  // reader once; available RAM/cache state never waits for this restoration.
  const catalog=useSyncExternalStore(active||displayActive?subscribeCatalog:inactiveCatalog,readPublicCatalog,()=>null),setCatalog=publishPublicCatalog;
  // All public Market/profile consumers share Receiz's existing directory
  // delivery. A held header paints immediately; edits arrive independently.
  useEffect(()=>{if(!displayActive||!catalog?.complete)return;return subscribePublicProfileDirectory(readPublicCatalog);},[displayActive,!!catalog?.complete]);
  const [displayLocalSettled,setDisplayLocalSettled]=useState(false);
  const displayLocalPending=prepareProfileDisplay&&!hasCarriedProfileFrame&&!active&&displayActive&&(!catalog||catalog.revision==='local-admission')&&!displayLocalSettled;
  useEffect(()=>{if(!displayLocalPending)return;let alive=true;void prepareCarriedBankCatalog().then(async()=>{const current=readPublicCatalog();if(alive&&(!current||current.revision==='local-admission'))await prepareShippedCatalog();}).catch(()=>{}).finally(()=>{if(alive)setDisplayLocalSettled(true);});return()=>{alive=false;};},[displayLocalPending]);
  const [status, setStatus] = useState<'loading' | 'live' | 'stale' | 'error'>(catalog ? 'stale' : 'loading');
  const [quoteStatus, setQuoteStatus] = useState<'loading' | 'fresh' | 'stale'>(()=>preparedBankCatalogEnabled()&&preparedBankCatalogState().value?.receipt.state==='current'?'fresh':'stale');
  const [sportsStatus, setSportsStatus] = useState<'loading' | 'fresh' | 'retained' | 'missing'>(catalog?.items.some(item => item.category === 'sports') ? 'retained' : 'loading');
  const [error, setError] = useState<string | null>(null);
  // These operands settle independently; a success clears only its own failure.
  const refreshErrors=useRef<{membership:string|null;quotes:string|null}>({membership:null,quotes:null});
  const updateRefreshError=useCallback((next:Partial<typeof refreshErrors.current>)=>{
    Object.assign(refreshErrors.current,next);
    setError([refreshErrors.current.membership,refreshErrors.current.quotes].filter(Boolean).join(' ')||null);
  },[]);
  const observedMembershipRevision=useRef(membershipRevision);
  useEffect(()=>{
    if(observedMembershipRevision.current===membershipRevision)return;
    observedMembershipRevision.current=membershipRevision;setStatus('live');updateRefreshError({membership:null});
  },[catalog,updateRefreshError]);
  const running = useRef<AbortController | null>(null);
  const sportsRunning=useRef<AbortController|null>(null),sportsFailed=useRef(false);
  const pendingMarketChange=useRef<string|undefined>(undefined);
  const quoteRead=useRef<{controller:AbortController;nonce:string|undefined;pending:Promise<void>}|null>(null);
  const quoteGeneration=useRef(0),latestQuotes=useRef<unknown>(null),quoteFailed=useRef(false);
  const generation = useRef(0);
  // Share observations have their own read lifetime. A recorded trade never
  // waits for unrelated membership/sports discovery to finish first.
  const refreshQuotes=useCallback((afterTrade?:string):Promise<void>=>{
    const previous=quoteRead.current;
    if(previous&&(!afterTrade||previous.nonce===afterTrade))return previous.pending;
    previous?.controller.abort();
    const controller=new AbortController(),attempt=++quoteGeneration.current;
    const current=()=>!controller.signal.aborted&&attempt===quoteGeneration.current;
    setQuoteStatus('loading');
    const pending=fetchPublicQuotes(controller.signal,afterTrade).then(validatePublicQuotes).then(value=>{
      if(!current())return;latestQuotes.current=readRetainedPublicQuotes()?null:value;quoteFailed.current=false;
      if(pendingMarketChange.current===afterTrade)pendingMarketChange.current=undefined;
      const before=readPublicCatalog(),selected=setCatalog(catalog=>catalog?mergePublicQuotes(catalog,value):catalog);if(before&&selected&&selected!==before)retainPublicMarket(before,value,selected);setQuoteStatus('fresh');updateRefreshError({quotes:null});
    },()=>{if(current()){quoteFailed.current=true;setQuoteStatus('stale');updateRefreshError({quotes:'New share and market observations are unavailable. Showing the last recorded inputs.'});}}).finally(()=>{
      if(quoteRead.current?.controller===controller)quoteRead.current=null;
    });
    quoteRead.current={controller,nonce:afterTrade,pending};return pending;
  },[setCatalog,updateRefreshError]);
  // Sports has its own missing/failure lifetime, just like share quotes. A
  // wake can retry that distinct operand without rediscovering membership.
  const refreshSports=useCallback(()=>{
    if(sportsRunning.current)return;
    const cards=new AbortController();sportsRunning.current=cards;
    void fetchPublicSports(cards.signal).catch(()=>null).then(value=>{
      if(cards.signal.aborted)return;
      sportsFailed.current=!value;
      if(value){const retained=retainPublicSportsInput(retainedSports,value);retainedSports=retained;const before=readPublicCatalog(),selected=setCatalog(current=>current?mergePublicSports(current,retained):current);if(before&&selected)reusePublicMarketResponse(before,selected);retainSelectedPublicSportsInput(retained);setSportsStatus((value as {fallback?:boolean}).fallback===true||retained!==value?'retained':'fresh');}
      else setSportsStatus(retainedSports?'retained':'missing');
    }).finally(()=>{if(sportsRunning.current===cards)sportsRunning.current=null;});
  },[setCatalog]);
  // A direct Original already carries its exact display. Keep membership,
  // quotes and owner updates live. Start collection-only reads on handoff
  // without cancelling in-flight observations of the same public family.
  const proofOnly=useRef(standaloneProof);
  const prepareMissingHints=useCallback(()=>{
    const held=readPublicCatalog(),family=preparedBankCatalogState().value??preparedBankCatalogState().carried;
    if(!proofOnly.current&&held&&!preparedDocument&&(!family||family.seed.catalog!==held)){
      if(held.items.some(item=>item.category==='proof'&&(!item.nativeAsset?.currency&&!item.shareInventory||item.mediaKind===undefined)))void prepareShippedCatalog().catch(()=>{});
      if(held.sportsCoverage!=='complete'||held.items.some(item=>item.category==='sports'&&!item.sealedAt))void prepareShippedSports().then(()=>{if(retainedSports)setSportsStatus(current=>current==='fresh'?current:'retained');}).catch(()=>{});
    }
  },[]);
  useEffect(()=>{
    if(!active)return;
    const expanding=proofOnly.current&&!standaloneProof;
    proofOnly.current=standaloneProof;
    if(!expanding||preparedBankCatalogState().bootstrapping)return;
    const held=readPublicCatalog();
    if(held?.complete)prepareMissingHints();
    else{void prepareShippedCatalog().catch(()=>{});void prepareShippedSports().catch(()=>{});}
    if(held?.sportsCoverage!=='complete')refreshSports();
  },[active,standaloneProof,refreshSports,prepareMissingHints]);
  const refresh = useCallback(async (quotesOnly=false) => {
    if(quotesOnly){await refreshQuotes(pendingMarketChange.current);return;}
    if (running.current) return;
    lastRefreshAt=Date.now();lastRefreshFailed=false;
    if(!proofOnly.current&&!readPublicCatalog()?.complete){void prepareShippedSports().catch(()=>{});void prepareShippedCatalog().catch(()=>{});}
    // Prepare pricing operands beside discovery, before an object is opened.
    // The overview and direct-object paths share this same read and cache.
    void prepareMarketDisplaySource();
    const controller = new AbortController(); running.current = controller; const attempt = ++generation.current;
    const admittedRevision=membershipRevision;
    const currentAttempt=()=>!controller.signal.aborted&&attempt===generation.current&&admittedRevision===membershipRevision;
    latestQuotes.current=null;
    const quotesAttempt=refreshQuotes(pendingMarketChange.current);
    const previousMembership=readPublicCatalog();
    // The selected generation and the native fallback both share the directory's conditional read.
    const membershipRead=selectedMembershipObservation(previousMembership,controller.signal).then(next=>next??previousMembership);
    const membershipAttempt = membershipRead.then(value=>({value,error:null}),cause=>({value:null,error:cause instanceof Error?cause.message:'The public Market could not be refreshed.'})).then(membership=>{
      if(!currentAttempt())return;const next=membership.value,quotes=readRetainedPublicQuotes()?.snapshot??latestQuotes.current;if(!next?.complete)lastRefreshFailed=true;
      const before=readPublicCatalog();
      // A conditional miss can arrive after quotes already replaced the
      // catalog. The earlier membership adds nothing to that complete view.
      if(next?.complete&&(next===before||next===previousMembership&&before?.complete)){setStatus('live');updateRefreshError({membership:null});return;}
      const selected=setCatalog(current=>{
        if(!next||!next.complete&&current)return current;
        const previous=new Map(current?.items.map(item=>[item.id,item]));
        let updated=mergePublicSports({...next,items:next.items.map(item=>{
          const quoted=previous.get(item.id);
          const matches=quoted?.assetId===item.assetId&&quoted.originalDigest===item.originalDigest&&quoted.ownerIdentity?.userId===item.ownerIdentity?.userId&&quoted.ownerUsername===item.ownerUsername;
          const inventory=mergeShareInventory(matches?compatibleShareInventory(item,quoted.shareInventory):undefined,compatibleShareInventory(item,item.shareInventory)??null);
          const presented={...retainPublicMomentManifest(retainPublicArtwork(item,quoted),quoted),shareInventory:inventory};
          return matches&&quoted.chart.length?{...presented,priceUsd:quoted.priceUsd,changePct:quoted.changePct,chart:quoted.chart}:presented;
        })},retainedSports,current);
        if(quotes)updated=mergePublicQuotes(updated,quotes);
        return updated;
      });
      if(next?.complete&&selected&&selected!==before)retainPublicMarket(next,quotes,selected,before);
      setStatus(next?.complete?'live':'stale');
      updateRefreshError({membership:next?.complete?null:membership.error??'The public collection is incomplete. Keeping the last complete collection.'});
    });
    if(!proofOnly.current)refreshSports();
    await Promise.allSettled([membershipAttempt,quotesAttempt]);
    if (running.current === controller) running.current = null;
  }, [refreshQuotes,refreshSports,updateRefreshError]);
  useEffect(()=>{
    if(active||!displayActive||!prepareProfileDisplay)return;
    if(!lastRefreshAt)lastRefreshAt=Date.now();
    let controller:AbortController|null=null;
    // Opening a held profile never rediscovers its collection. Subsequent
    // public additions use the same discovery deadline as the other views.
    const append=()=>{
      if(document.visibilityState!=='visible'||controller||Date.now()-lastRefreshAt<refreshInterval)return;
      controller=new AbortController();const request=controller,family=adoptedCarried;
      lastRefreshAt=Date.now();
      const previous=readPublicCatalog();
      void selectedMembershipObservation(previous,request.signal).then(catalog=>{
        if(catalog&&!request.signal.aborted&&family===adoptedCarried)publishDiscoveredPublicCatalog(catalog);
      }).catch(()=>{}).finally(()=>{if(controller===request)controller=null;});
    };
    const timer=setInterval(append,refreshInterval);
    window.addEventListener('online',append);document.addEventListener('visibilitychange',append);
    return()=>{clearInterval(timer);window.removeEventListener('online',append);document.removeEventListener('visibilitychange',append);controller?.abort();};
  },[active,displayActive,prepareProfileDisplay]);
  useEffect(()=>{if(!active)return;const changed=(event:Event)=>{const nonce=(event as CustomEvent<{clientNonce?:unknown}>).detail?.clientNonce;if(typeof nonce!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(nonce))return;pendingMarketChange.current=nonce;void refresh(true);};addEventListener('bankeiz:market-shares-changed',changed);return()=>removeEventListener('bankeiz:market-shares-changed',changed);},[active,refresh]);
  useEffect(() => {
    if (!active) return;
    let alive=true;
    const prepared=preparedBankCatalogState();
    const age=Date.now()-lastRefreshAt,heldFamily=(!!prepared.value||!!prepared.carried||readPublicCatalog()?.complete===true)&&lastRefreshAt>0;
    if(!prepared.bootstrapping)prepareMissingHints();
    if(prepared.bootstrapping){
      // Available held state renders immediately; local restore only
      // coordinates missing-input side effects.
      void prepareCarriedBankCatalog().then(value=>{if(!alive)return;prepareMissingHints();if(value||readPublicCatalog()?.complete&&lastRefreshAt>0&&Date.now()-lastRefreshAt<refreshInterval){readPublicCatalog();setStatus('stale');}else void refresh();});
    }else if(heldFamily){
      if(age<0||age>=refreshInterval)void refresh();
    }else{
      // refresh() seeds absent inputs itself. A complete family with no
      // observation clock only needs the missing hints prepared above.
      void refresh();
    }
    let timer:ReturnType<typeof setTimeout>;
    const poll=()=>{const age=Date.now()-lastRefreshAt;if(lastRefreshAt>0&&age>=0&&age<refreshInterval){timer=setTimeout(poll,refreshInterval-age);return;}if(document.visibilityState==='visible'&&!preparedBankCatalogState().bootstrapping)void refresh();timer=setTimeout(poll,refreshInterval);};
    const elapsed=Date.now()-lastRefreshAt;timer=setTimeout(poll,lastRefreshAt>0&&elapsed>=0&&elapsed<refreshInterval?refreshInterval-elapsed:refreshInterval);
    const wake = () => {
      if(document.visibilityState!=='visible')return;
      if(pendingMarketChange.current||quoteFailed.current&&!lastRefreshFailed){void refresh(true);return;}
      if(preparedBankCatalogState().bootstrapping)return;
      if(!proofOnly.current&&(sportsFailed.current||readPublicCatalog()?.sportsCoverage==='missing'))refreshSports();
      const age=Date.now()-lastRefreshAt,prepared=preparedBankCatalogState();
      if(lastRefreshAt>0&&age>=0&&age<refreshInterval&&!lastRefreshFailed&&prepared.phase!=='fallback'&&readPublicCatalog()?.complete)return;
      void refresh();
    };
    document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake);
    return () => { alive=false;clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); running.current?.abort(); running.current = null;quoteRead.current?.controller.abort();quoteRead.current=null;sportsRunning.current?.abort();sportsRunning.current=null; };
  }, [active, refresh,refreshSports,prepareMissingHints]);
  // The dock changes which prices we show, not the operands. Keep only this
  // pulse's full projection, and never build it for an account-only read.
  const pricing=active&&displayActive&&pulse>0;
  const quotes=useSyncExternalStore(pricing?subscribeCurrencyPriceHistory:inactiveCatalog,currencyQuoteRevision,currencyQuoteRevision);
  const project=useMemo(()=>{
    let full:{value:PublicMarketCatalog;timed:boolean}|undefined;
    return (selection:typeof selectedItemId)=>{
      if(!pricing||!catalog)return {value:catalog,timed:false};
      // Bank account pricing is a subset of this same pulse's full dock
      // projection. Returning from Market can reuse it until an operand
      // changes. Standalone asset selections still isolate all other rows.
      if(full&&(selection==null||selection instanceof Set))return full;
      let timed=false;
      const value=publicCatalogAtPulse(catalog,pricingSource,pulse,selection,undefined,undefined,()=>{timed=true;});
      const result={value,timed};
      if(selection==null)full=result;
      return result;
    };
  },[catalog,pricingSource,pulse,pricing,quotes]);
  const {value:pricedCatalog,timed}=useMemo(()=>project(selectedItemId),[project,selectedItemId]);
  const followPulse=displayActive&&(active||prepareProfileDisplay);
  const pricingStarted=useRef(false);
  const marketActive=active&&!!catalog?.complete;
  const livePrice=timed&&marketActive;
  useEffect(()=>{
    if(!followPulse)return;
    let alive=true;
    const update=()=>{
      if(!alive||document.visibilityState!=='visible')return;
      const next=Number(readDisplay(displayFloor.current)/1_000_000n);
      setPulse(previous=>Math.max(previous,next));
    };
    update();
    // A directory subscription alone needs only local display time. Recover
    // once for a selected pulse price and rejoin the active Market on a
    // network reconnect. The SDK owns the signed observation and its flight.
    let preparing=false;
    const recover=()=>{
      if(!alive||preparing||document.visibilityState!=='visible'||navigator.onLine===false)return;
      preparing=true;
      if(livePrice)pricingStarted.current=true;
      void prepareReceizKai().then(update,()=>{}).finally(()=>{preparing=false;});
    };
    if(livePrice&&!pricingStarted.current&&navigator.onLine!==false&&document.visibilityState==='visible')recover();
    else void restoreDisplayKai().then(update,()=>{});
    const wake=()=>{update();if(livePrice)recover();};
    if(marketActive)window.addEventListener('online',recover);
    const timer=setInterval(update,1000);
    document.addEventListener('visibilitychange',wake);
    window.addEventListener('pageshow',update);
    window.addEventListener('focus',update);
    return()=>{
      alive=false;clearInterval(timer);
      window.removeEventListener('online',recover);
      document.removeEventListener('visibilitychange',wake);
      window.removeEventListener('pageshow',update);
      window.removeEventListener('focus',update);
    };
  },[followPulse,readDisplay,marketActive,livePrice]);

  const prepared=preparedBankCatalogEnabled()||preparedSnapshot.value||preparedSnapshot.carried?preparedSnapshot:null,family=prepared?.value??prepared?.carried;
 // A separate membership successor does not inherit this packet's currentness.
 const selectedFamily=!!family&&catalog===family.seed.catalog,accepted=prepared?.phase==='ready'&&selectedFamily?prepared.value:null;
 const historical=!!prepared&&(!!family&&!selectedFamily||prepared.phase!=='ready'&&!!(family||prepared.phase!=='fallback'&&catalog));
 const visibleSportsStatus=(sportsStatus==='loading'||sportsStatus==='missing')&&(catalog?.sportsCoverage==='complete'||catalog?.items.some(item=>item.category==='sports'))?'retained' as const:sportsStatus;
  return { catalog:pricedCatalog, historyCatalog:catalog, ...(pricingSource?{pricingSource}:{}), pulse, quoteStatus:historical?'stale' as const:quoteStatus, sportsStatus:historical&&visibleSportsStatus==='fresh'?'retained' as const:visibleSportsStatus, status:historical?'stale' as const:accepted?(accepted.receipt.state==='current'?'live' as const:'stale' as const): !catalog && status === 'stale' ? 'error' as const : status, error, ...(displayLocalPending?{displayLocalPending:true as const}:{}), refresh };
}
