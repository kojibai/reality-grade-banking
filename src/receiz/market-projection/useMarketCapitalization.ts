import {preparedBankCatalogEnabled,preparedBankCatalogState,subscribePreparedBankCatalog} from '../prepared-bank-catalog';
import { useCallback,useEffect,useLayoutEffect,useSyncExternalStore, useRef, useState } from 'react';
import {prepareReceizKai} from '../../../node_modules/@receiz/sdk/dist/v124Kai.js';
import {liveDisplaySource,marketDisplayPulse} from './market-display-pulse';
import {readPublicMarketDocumentSeed,publicMarketDocumentHistory} from '../public-market-document-seed';
import type { ChartPeriod } from '../../core/chart-history';
import type{PublicMarketCatalog}from'../public-market';
import{pickPublicMarketPricingCatalog,type PublicMarketPricingCatalog}from'./pricing-inputs';
import {packMarketHistory} from './history-wire';
import seedHistory from '../../../public/receiz-public-share-chart-history.json';
import { type MarketCapSource } from './source';
import { losesOriginalCoverage, parseMarketHistory,SHARE_MARKET_HISTORY_POLICY, type MarketHistorySnapshot } from './history';
import {adoptMarketDisplaySource,readMarketDisplaySource,retainedMarketDisplaySource} from './display-source';
import {marketCalculationMatches,type GlobalMarketCalculation} from './calculation';
export type { CapitalizationPoint } from './history';
const KEY = 'receiz-bank-pbi-market-share-graph-history-v1';
let shipped:MarketHistorySnapshot|undefined;
export const shippedMarketHistory=()=>shipped??=parseMarketHistory(seedHistory);
function restore(): MarketHistorySnapshot {
  const prepared=readPublicMarketDocumentSeed(),carried=prepared&&publicMarketDocumentHistory(prepared);
  if(carried?.historyPolicy===SHARE_MARKET_HISTORY_POLICY)return carried;
  const fallback=shippedMarketHistory();
  try { const cached = parseMarketHistory(JSON.parse(localStorage.getItem(KEY) ?? 'null')); if (cached.historyPolicy===SHARE_MARKET_HISTORY_POLICY&&cached.summary.serverPulse >= fallback.summary.serverPulse&&!losesOriginalCoverage(fallback.summary,cached.summary)) return cached; } catch { /* Only bounded public display data is retained. */ }
  return fallback;
}
type WorkerInput={source:{ok:true;marketCapProjection:MarketCapSource};history:MarketHistorySnapshot;catalog:PublicMarketPricingCatalog|null;pulse:number};
export function useMarketCapitalization(period: ChartPeriod, active: boolean,catalog:PublicMarketCatalog|null=null,sourceActive=active,initialHistory?:MarketHistorySnapshot,directoryPulse?:number,marketPulse?:number) {
  const preparedState=useSyncExternalStore(subscribePreparedBankCatalog,preparedBankCatalogState,preparedBankCatalogState),candidate=preparedState.value??preparedState.carried,cachedConflict=!!candidate?.fromCache&&!!catalog?.complete&&candidate.seed.catalog!==catalog,bank=!cachedConflict&&preparedBankCatalogEnabled()&&(sourceActive||preparedState.phase!=='idle'),packet=bank?preparedState.value:null,carried=bank?preparedState.carried:null,display=packet??carried,family=display??(sourceActive&&!cachedConflict?candidate:null),awaitingPrepared=bank&&preparedState.phase!=='fallback'&&!display;
  const preparedHistory=initialHistory??display?.history??(()=>{const seed=readPublicMarketDocumentSeed(),carried=seed&&publicMarketDocumentHistory(seed);return carried?.historyPolicy===SHARE_MARKET_HISTORY_POLICY?carried:undefined;})();
  const [history,setHistory]=useState<MarketHistorySnapshot|null>(()=>preparedHistory??restore()),[fallbackSource,setFullSource]=useState<MarketCapSource|null>(retainedMarketDisplaySource),[sample,setPulse]=useState(()=>marketDisplayPulse()),[status,setStatus]=useState<'cached'|'live'|'unavailable'>('cached');
  // Analytics uses this existing tick for both its directory and the chart.
  // Bind a newer accepted Market reading immediately, then measure only
  // the elapsed session from that reading while the SDK is unavailable.
  const directory=directoryPulse!==undefined;
  const [readDirectory]=useState(()=>directory?liveDisplaySource():null);
  // Market already samples its display source for rows and balances. Use that
  // exact tick for the chart without a second timer or another SDK restore.
  const shared=marketPulse!==undefined;
  const pulse=marketPulse??Math.max(sample,directoryPulse??0);
  useLayoutEffect(()=>{
    if(active&&readDirectory&&directoryPulse!==undefined){
      const next=Number(readDirectory(directoryPulse)/1_000_000n);
      setPulse(previous=>Math.max(previous,next));
    }
  },[active,readDirectory,directoryPulse]);
  const pendingPrepared=awaitingPrepared&&(!history||!catalog);
  // Pending preparation cannot erase a valid historical chart or pricing source.
  // A selected complete family still replaces every display operand together.
  const appliedPrepared=useRef(display?.seed??null),newPrepared=!!family&&appliedPrepared.current!==family.seed,visibleHistory=newPrepared?family!.history:history,fullSource=display?.capitalization??(newPrepared?family!.capitalization:retainedMarketDisplaySource()??fallbackSource);
  const heldHistory=useRef(visibleHistory),worker=useRef<Worker|null>(null),request=useRef(0),acceptedSource=useRef<MarketCapSource|null>(null),busy=useRef(false),queued=useRef<WorkerInput|null>(null),latestInput=useRef<WorkerInput|null>(null),restartWorker=useRef<(()=>void)|null>(null);
  const visible=useRef(active);visible.current=active;
  const workerInputs=useRef<{source:MarketCapSource;catalog:PublicMarketPricingCatalog|null}|null>(null);
  const pricingInput=useRef<{catalog:PublicMarketPricingCatalog;value:PublicMarketPricingCatalog}|null>(null);
  const [calculation,setCalculation]=useState<GlobalMarketCalculation|null>(null),heldCalculation=useRef<GlobalMarketCalculation|null>(null),inspecting=useRef(false);
  heldHistory.current=visibleHistory;
  const acceptCalculation=useCallback((value:GlobalMarketCalculation|null|undefined)=>{if(!heldHistory.current||!marketCalculationMatches(value,heldHistory.current.summary,heldHistory.current.basisSha256))return;heldCalculation.current=value!;if(inspecting.current)setCalculation(value!);},[]);
  const inspectCalculation=useCallback((open:boolean)=>{if(inspecting.current===open)return;inspecting.current=open;const held=heldCalculation.current,matching=!!heldHistory.current&&marketCalculationMatches(held,heldHistory.current.summary,heldHistory.current.basisSha256);if(open&&matching)setCalculation(held);worker.current?.postMessage({marketInspect:open,...(open?{readCalculation:!matching}:{})});},[]);
  const dispatch=useCallback(()=>{
    if(busy.current||!worker.current||!queued.current||!heldHistory.current)return;
    const input=queued.current;queued.current=null;busy.current=true;
    const source=input.source.marketCapProjection,held=workerInputs.current,id=++request.current;
    // Structured cloning the whole retained collection blocks the UI thread.
    // This worker already owns its inputs and its last complete history.
    if(held?.source===source&&held.catalog===input.catalog)worker.current.postMessage({id,marketTick:true,pulse:input.pulse});
    else{
      // Prepare transport only at dispatch; hidden views and same-input pulses
      // reuse known operands without walking or cloning the Source catalog.
      if(input.catalog&&pricingInput.current?.catalog!==input.catalog)pricingInput.current={catalog:input.catalog,value:pickPublicMarketPricingCatalog(input.catalog)};
      const catalog=input.catalog?pricingInput.current!.value:null;
      worker.current.postMessage({...input,catalog,history:heldHistory.current,id,shareCapitalization:true});workerInputs.current={source,catalog:input.catalog};
    }
  },[]);
  useLayoutEffect(()=>{
    if(family&&appliedPrepared.current!==family.seed){
      adoptMarketDisplaySource(family.capitalization);
      appliedPrepared.current=family.seed;heldHistory.current=family.history;acceptedSource.current=family.capitalization;
      ++request.current;busy.current=false;queued.current=null;workerInputs.current=null;worker.current?.postMessage({id:request.current,cancel:true});
      heldCalculation.current=null;setCalculation(null);setHistory(family.history);setStatus(preparedState.phase==='ready'&&packet?.receipt.state==='current'?'live':'cached');
    }else if(!pendingPrepared&&!display&&!history){const restored=preparedHistory??restore();heldHistory.current=restored;setHistory(restored);}
  },[family?.seed,pendingPrepared,history,preparedHistory]);
  useEffect(()=>{
    if(!active||shared)return;
    let disposed=false;
    const update=()=>{
      if(disposed||document.visibilityState!=='visible')return;
      if(!readDirectory){setPulse(marketDisplayPulse);return;}
      const next=Number(readDirectory()/1_000_000n);
      setPulse(previous=>Math.max(previous,next));
    };
    // SDK preparation reopens the local observation and refreshes an
    // unmeasured interval. Keep the held quote visible throughout.
    if(readDirectory)void prepareReceizKai().then(update,()=>{});
    else update();
    const interval=setInterval(update,1000);document.addEventListener('visibilitychange',update);window.addEventListener('focus',update);window.addEventListener('pageshow',update);
    return()=>{disposed=true;clearInterval(interval);document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update);window.removeEventListener('pageshow',update);};
  },[active,readDirectory,shared]);
  useEffect(() => {
    if (!sourceActive) return;
    if(family||preparedState.bootstrapping)return;
    const controller = new AbortController(); let pending = false;
    const read = async (path: string, live: boolean) => {
      if (live && (pending||navigator.onLine===false)) return; if (live) pending = true;
      try {
        const value = await readMarketDisplaySource(path); if (controller.signal.aborted) return;
        // Local valuation can be ahead of a remote capture's evaluation pulse.
        // Compare inventory captures to one another, never to the local clock.
        if (value.serverPulse < (acceptedSource.current?.serverPulse??0) || !live && acceptedSource.current) return;
        acceptedSource.current = value; setFullSource(value);
        if (live) setStatus('live');
      } catch { if (live && !controller.signal.aborted) setStatus('unavailable'); }
      finally { if (live) pending = false; }
    };
    if(!retainedMarketDisplaySource()){void read('/receiz-public-capitalization.json', false);void read('/api/bank/public-market/capitalization', true);}
    const refresh=()=>{if(document.visibilityState==='visible')void read('/api/bank/public-market/capitalization',true);};
    const interval=setInterval(refresh,60000);
    window.addEventListener('online',refresh);
    return () => { controller.abort(); clearInterval(interval); window.removeEventListener('online',refresh); };
  }, [sourceActive,bank,!!family,preparedState.phase,preparedState.bootstrapping]);
  useEffect(() => {
    // A hidden retained panel pauses updates, not its already-owned inputs.
    // Reopening must not clone the whole catalog/history onto the UI thread.
    if (typeof Worker === 'undefined') return;
    const start=()=>{
    if(!visible.current)return;
    worker.current?.terminate();worker.current=null;workerInputs.current=null;busy.current=false;++request.current;
    let instance: Worker; try { instance = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); } catch { return; } worker.current = instance;
    instance.onmessage = event => {
      if(worker.current!==instance)return;
      if(event.data.inspectionOnly){acceptCalculation(event.data.marketCalculation);return;}
      if(event.data.id!==request.current)return;busy.current=false;
      if(event.data.error)workerInputs.current=null;
      if(event.data.history)try{
        const next=parseMarketHistory(event.data.history);
        if(next.historyPolicy!==SHARE_MARKET_HISTORY_POLICY)throw Error('Share capitalization publication required.');
        // Amount, inventory and every interval are one completed publication.
        heldHistory.current=next;setHistory(next);acceptCalculation(event.data.marketCalculation);
        try{localStorage.setItem(KEY,JSON.stringify(packMarketHistory(next)));}catch{/* Optional public retention. */}
      }catch{workerInputs.current=null;/* Resend the last admitted history after a rejected publication. */}
      if(queued.current)dispatch();
    };
    instance.onerror=instance.onmessageerror=()=>{if(worker.current!==instance)return;instance.terminate();worker.current=null;workerInputs.current=null;busy.current=false;};
    if(inspecting.current)instance.postMessage({marketInspect:true,readCalculation:false});
    if(latestInput.current){queued.current={...latestInput.current,pulse:marketDisplayPulse(latestInput.current.pulse)};dispatch();}
    };
    let hidden=document.visibilityState!=='visible';
    // Installed PWAs may resume without a reply from their suspended worker.
    // Consume each real suspension once; an ordinary focus cannot abandon work.
    const resume=()=>{if(!visible.current||document.visibilityState!=='visible')return;if(hidden||!worker.current){hidden=false;start();}};
    const suspend=()=>{hidden=true;};
    const visibility=()=>{if(document.visibilityState!=='visible')suspend();else resume();};
    restartWorker.current=resume;start();
    document.addEventListener('visibilitychange',visibility);window.addEventListener('pageshow',resume);window.addEventListener('focus',resume);window.addEventListener('pagehide',suspend);
    return () => { restartWorker.current=null;worker.current?.terminate(); worker.current = null;workerInputs.current=null;busy.current=false;queued.current=null;++request.current;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pageshow',resume);window.removeEventListener('focus',resume);window.removeEventListener('pagehide',suspend); };
  }, [dispatch,acceptCalculation]);
  useEffect(() => {
    if (!fullSource || !active || !heldHistory.current) {latestInput.current=null;queued.current=null;busy.current=false;worker.current?.postMessage({id:++request.current,cancel:true});return;}
    // Finish the current complete publication, then process the latest request.
    // A pulse tick cannot starve a larger new-inventory rebuild by cancelling it.
    latestInput.current={source:{ok:true,marketCapProjection:fullSource},history:heldHistory.current,catalog,pulse:Math.max(pulse,fullSource.serverPulse,display?heldHistory.current.summary.serverPulse:0)};queued.current=latestInput.current;
    // Retry only when a new pulse or source input arrives, never in an error loop.
    restartWorker.current?.();dispatch();
  }, [fullSource, active,catalog,pulse,dispatch,display?.seed]);
  // Period selection is always a synchronous lookup, with no network or job.
  return { pulse, source:visibleHistory?.summary??null, points: visibleHistory?.series[period]??[], allTimePoints:visibleHistory?.series.ALL??[], pendingPrepared, status:packet?(preparedState.phase==='ready'&&packet.receipt.state==='current'?'live' as const:'cached' as const):status,calculation:visibleHistory&&marketCalculationMatches(calculation,visibleHistory.summary,visibleHistory.basisSha256)?calculation:null,inspectCalculation,get historyUpdating(){return busy.current;} };
}
