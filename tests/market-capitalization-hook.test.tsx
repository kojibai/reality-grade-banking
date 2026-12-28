// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { CHART_PERIODS, type ChartPeriod } from '../src/core/chart-history';
import { useMarketCapitalization } from '../src/receiz/market-projection/useMarketCapitalization';
import sourceFile from'../public/receiz-public-capitalization.json';
import historyFile from'../public/receiz-public-share-chart-history.json';
import{parseMarketHistory}from'../src/receiz/market-projection/history';
const shippedHistory=parseMarketHistory(historyFile);
import{parsePublicMarket}from'../src/receiz/public-market';
import{pickPublicMarketPricingCatalog}from'../src/receiz/market-projection/pricing-inputs';
import{parseMarketCapSource}from'../src/receiz/market-projection/source';
import{adoptMarketDisplaySource,publishMarketDisplaySource,retainedMarketDisplaySource}from'../src/receiz/market-projection/display-source';
import{buildMarketHistory}from'../src/receiz/market-projection/build-history';
const clock=vi.hoisted(()=>({pulse:14720000}));vi.mock('../node_modules/@receiz/sdk/dist/v124Kai.js',async original=>({...await original<typeof import('../node_modules/@receiz/sdk/dist/v124Kai.js')>(),readKaiExecutionBound:()=>BigInt(clock.pulse)*1_000_000n,receizKaiNow:()=>({pulse:clock.pulse})}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear();vi.useRealTimers(); });
it('opens held calculation details without refetching or requesting another valuation and reuses them on reopen',async()=>{
 const workers:any[]=[],fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 class WorkerStub{onmessage:((event:any)=>void)|null=null;messages:any[]=[];constructor(){workers.push(this);}postMessage(value:any){this.messages.push(value);}terminate(){}}
 vi.stubGlobal('Worker',WorkerStub);let state!:ReturnType<typeof useMarketCapitalization>;const root=createRoot(document.createElement('div'));
 function Probe(){state=useMarketCapitalization('ALL',true,null,false);return null;}
 try{
  await act(async()=>root.render(<Probe/>));const worker=workers[0],summary=state.source!;
  act(()=>state.inspectCalculation(true));expect(worker.messages.at(-1)).toEqual({marketInspect:true,readCalculation:true});
  const calculation={basisSha256:shippedHistory.basisSha256,pulse:summary.serverPulse,sourceHash:summary.proofObjectHash,generatedAt:summary.generatedAt,...summary.shareCapitalization!,assets:[]};
  act(()=>state.inspectCalculation(false));
  act(()=>worker.onmessage({data:{inspectionOnly:true,marketCalculation:calculation}}));expect(state.calculation).toBeNull();
  act(()=>state.inspectCalculation(true));expect(state.calculation).toBe(calculation);expect(worker.messages.at(-1)).toEqual({marketInspect:true,readCalculation:false});
  act(()=>worker.onmessage({data:{inspectionOnly:true,marketCalculation:{...calculation,pulse:calculation.pulse-1}}}));expect(state.calculation).toBe(calculation);
  expect(worker.messages.every((message:any)=>message.marketInspect!==undefined||message.cancel)).toBe(true);expect(fetcher).not.toHaveBeenCalled();
  const id=[...worker.messages].reverse().find((value:any)=>typeof value.id==='number').id,nextHistory={...shippedHistory,basisSha256:'d'.repeat(64),summary:{...shippedHistory.summary,shareCapitalization:{...shippedHistory.summary.shareCapitalization!,listed:summary.shareCapitalization!.listed+1,complete:false}}},nextCalculation={...calculation,basisSha256:nextHistory.basisSha256,listed:nextHistory.summary.shareCapitalization.listed,complete:false};
  act(()=>worker.onmessage({data:{id,history:nextHistory,marketCalculation:nextCalculation}}));expect(state.calculation).toBe(nextCalculation);
  act(()=>worker.onmessage({data:{inspectionOnly:true,marketCalculation:calculation}}));expect(state.calculation).toBe(nextCalculation);
 }finally{act(()=>root.unmount());}
});
it('discards the former signed-only chart even when its retained endpoint is current',async()=>{
 const old={...historyFile,historyPolicy:'pbi-signed-share-capitalization-and-release-v1',summary:{...historyFile.summary,proofObjectHash:'c'.repeat(64)}};
 localStorage.setItem('receiz-bank-pbi-market-share-graph-history-v1',JSON.stringify(old));
 let state!:ReturnType<typeof useMarketCapitalization>;const root=createRoot(document.createElement('div'));
 function Probe(){state=useMarketCapitalization('ALL',false);return null;}
 try{await act(async()=>root.render(<Probe/>));expect(state.source!.proofObjectHash).toBe(historyFile.summary.proofObjectHash);}finally{act(()=>root.unmount());}
});
it('feeds live membership to the chart worker and publishes all periods and their amount together',async()=>{
 // This tests worker publication and membership handoff. The complete shipped
 // inventory is checked separately; one real source row keeps this integration
 // independent of inventory growth and cryptographic runner contention.
 const original=parseMarketCapSource(sourceFile),row=original.valueRows[0];
 const input={ok:true,marketCapProjection:{...original,valueRows:[row],marketAssetsPriced:row.source==='market-desk-live-asset'?1:0,sportsCardsPriced:row.source==='sports-economy-card'?1:0,cardsInCirculation:Math.max(1,row.sealedCopies?.length??0),unpricedSealedBirths:undefined,sportsHistorySnapshot:undefined,sportsHistoryEvaluationPulse:undefined,sourceEvaluation:undefined}};
 vi.useFakeTimers();clock.pulse=14720000;vi.stubGlobal('fetch',vi.fn(async()=>Response.json(input)));
 const messages:any[]=[];let worker!:WorkerStub;
 class WorkerStub{onmessage:((event:any)=>void)|null=null;constructor(){worker=this;}postMessage(message:any){messages.push(message);}terminate(){}}
 vi.stubGlobal('Worker',WorkerStub);
 const seed={kind:'sigil',claimPulse:14700000,beat:2,stepIndex:3,creatorVerified:true};
 const catalog=parsePublicMarket({ok:true,transport:{generatedAt:'2026-10-18T22:00:00Z',publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:1,revision:'new'},publicOriginals:[{id:'new',receizId:'new',title:'New object',profileOriginal:{hasPbiSignature:true},pulse:'14700000',livePulseSeed:seed}]}});
 catalog.items[0].shareInventory={schema:'receiz.market.share-inventory.v1',marketItemId:catalog.items[0].id,assetId:catalog.items[0].assetId,family:'generic',quantityScope:'canonical-asset',observedAtKaiUPulse:'14700000000000',outstandingShareQuantityMicro:'1000000',positionsMicro:'1000000',certificatesMicro:'0',reservedBuyMicro:'0',availableShareQuantityMicro:'0',availability:'quote-capacity',releaseCapitalization:{kaiUPulse:'14700000000000',unitPriceUsdCents:'100',outstandingShareQuantityMicro:'0',availableShareQuantityMicro:'1000000',modelVersion:'market-share-quote-v1'}};
 let state!:ReturnType<typeof useMarketCapitalization>,renders=0;const root=createRoot(document.createElement('div'));
 function Probe({period='ALL'}:{period?:ChartPeriod}){renders++;state=useMarketCapitalization(period,true,catalog);return null;}
 try{await act(async()=>root.render(<Probe/>));const request=[...messages].reverse().find(message=>message.source);expect(request.catalog).not.toBe(catalog);expect(request.catalog).toStrictEqual(pickPublicMarketPricingCatalog(catalog));expect(request.pulse).toBe(clock.pulse);
  const old=state.source!;expect(state.points.at(-1)?.usdCents).toBe(String(Math.round(old.currentUsd*100)));
  const sent=messages.length;clock.pulse++;await act(async()=>vi.advanceTimersByTimeAsync(1000));expect(messages).toHaveLength(sent);
  const history=(await buildMarketHistory(parseMarketCapSource(input),null,undefined,undefined,{catalog,pulse:request.pulse,capitalization:true}))!;
  act(()=>worker.onmessage!({data:{id:request.id,history}}));expect(state.source!.marketAssetsPriced).toBe(1);expect(state.source!.serverPulse).toBe(request.pulse);expect(state.points.at(-1)?.usdCents).toBe(String(Math.round(state.source!.currentUsd*100)));
  // The acknowledged worker already owns these exact inputs and complete
  // history. A new pulse must not clone that payload onto the UI thread again.
  expect(messages.at(-1)).toEqual({id:expect.any(Number),marketTick:true,pulse:clock.pulse});
  const latest=messages.at(-1),advanced=(await buildMarketHistory(parseMarketCapSource(input),history,undefined,undefined,{catalog,pulse:clock.pulse,capitalization:true}))!;act(()=>worker.onmessage!({data:{id:latest.id,history:advanced}}));
  const count=messages.length;await act(async()=>root.render(<Probe period="1D"/>));expect(messages).toHaveLength(count);expect(state.points.length).toBeGreaterThanOrEqual(64);expect(state.points.length).toBeLessThanOrEqual(96+(history.eventPulses?.length??0));
  const beforePulse=renders;clock.pulse++;await act(async()=>vi.advanceTimersByTimeAsync(1000));expect(messages.at(-1).pulse).toBe(clock.pulse);expect(renders-beforePulse).toBe(1);
 }finally{act(()=>root.unmount());}
});
it('replaces worker inputs when collection membership changes instead of treating the new collection as a pulse tick',async()=>{
 vi.useFakeTimers();clock.pulse=14720000;vi.stubGlobal('fetch',vi.fn(async()=>Response.json(sourceFile)));
 let worker!:WorkerStub;const messages:any[]=[];
 class WorkerStub{onmessage:((event:any)=>void)|null=null;constructor(){worker=this;}postMessage(message:any){messages.push(message);}terminate(){}}
 vi.stubGlobal('Worker',WorkerStub);
 const first=parsePublicMarket({ok:true,transport:{generatedAt:'2026-10-18T22:00:00Z',publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:0,revision:'empty'},publicOriginals:[]}});
 const next={...first,revision:'replacement'};
 const root=createRoot(document.createElement('div'));function Probe({catalog}:{catalog:typeof first}){useMarketCapitalization('ALL',true,catalog);return null;}
 try{
  await act(async()=>root.render(<Probe catalog={first}/>));let acknowledged=0;while(messages.length>acknowledged){const original=messages.at(-1);acknowledged=messages.length;act(()=>worker.onmessage!({data:{id:original.id,retained:true}}));}
  clock.pulse++;await act(async()=>vi.advanceTimersByTimeAsync(1000));expect(messages.at(-1)).toEqual({id:expect.any(Number),marketTick:true,pulse:clock.pulse});
  const tick=messages.at(-1);await act(async()=>root.render(<Probe catalog={next}/>));expect(messages.at(-1)).toBe(tick);
  act(()=>worker.onmessage!({data:{id:tick.id,retained:true}}));const replacement=messages.at(-1);expect(replacement.catalog).not.toBe(next);expect(replacement.catalog).toStrictEqual(pickPublicMarketPricingCatalog(next));expect(replacement.source.marketCapProjection).toBeDefined();expect(replacement.history).toBeDefined();
  act(()=>worker.onmessage!({data:{id:replacement.id,error:'Projected market history is unavailable.'}}));clock.pulse++;await act(async()=>vi.advanceTimersByTimeAsync(1000));expect(messages.at(-1).source).toBeDefined();
 }finally{act(()=>root.unmount());}
});
it('switches every range and restores the market instantly without a worker or a network result', async () => {
  publishMarketDisplaySource(parseMarketCapSource(sourceFile));
  vi.stubGlobal('Worker', undefined); const fetch = vi.fn().mockRejectedValue(new Error('offline')); vi.stubGlobal('fetch', fetch);
  let state!: ReturnType<typeof useMarketCapitalization>; const root = createRoot(document.createElement('div'));
  function Probe({ period, active }: { period: ChartPeriod; active: boolean }) { state = useMarketCapitalization(period, active); return null; }
  try {
    await act(async () => root.render(<Probe period="ALL" active={false} />));
    const initial = state.points; expect(initial.length).toBeGreaterThanOrEqual(64);expect(initial.length).toBeLessThanOrEqual(96+(shippedHistory.eventPulses?.length??0)); expect(fetch).not.toHaveBeenCalled();
    for (const period of CHART_PERIODS) { await act(async () => root.render(<Probe period={period} active />)); expect(state.points.length).toBeGreaterThanOrEqual(64);expect(state.points.length).toBeLessThanOrEqual(96+(shippedHistory.eventPulses?.length??0)); }
    await act(async () => root.render(<Probe period="ALL" active={false} />));
    await act(async () => root.render(<Probe period="ALL" active />));
    expect(state.points).toBe(initial); expect(state.status).toBe('cached');expect(fetch).not.toHaveBeenCalled();
  } finally { act(() => root.unmount()); }
});
it('restarts a suspended PWA worker and samples the canonical pulse immediately on foreground',async()=>{
 vi.useFakeTimers();clock.pulse=14720000;vi.stubGlobal('fetch',vi.fn(async()=>Response.json(sourceFile)));
 const workers:WorkerStub[]=[];
 class WorkerStub{onmessage:((event:any)=>void)|null=null;messages:any[]=[];terminate=vi.fn();constructor(){workers.push(this);}postMessage(value:any){this.messages.push(value);}}
 vi.stubGlobal('Worker',WorkerStub);
 let state!:ReturnType<typeof useMarketCapitalization>;const root=createRoot(document.createElement('div'));
 function Probe(){state=useMarketCapitalization('ALL',true);return null;}
 try{
  await act(async()=>root.render(<Probe/>));const completed=state.source,first=workers[0];expect(first.messages.some(message=>message.source)).toBe(true);
  // The background process disappears before its in-flight valuation replies.
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});act(()=>document.dispatchEvent(new Event('visibilitychange')));
  clock.pulse+=100;
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});act(()=>document.dispatchEvent(new Event('visibilitychange')));
  expect(workers.length).toBeGreaterThan(1);expect(first.terminate).toHaveBeenCalled();
  expect(workers.at(-1)!.messages.find(message=>message.source)?.pulse).toBe(clock.pulse);expect(state.source).toBe(completed);
  const resumed=workers.at(-1)!;act(()=>window.dispatchEvent(new Event('pageshow')));act(()=>window.dispatchEvent(new Event('focus')));
  expect(workers).toHaveLength(2);expect(resumed.terminate).not.toHaveBeenCalled();
  const finish=()=>{const message=resumed.messages.at(-1)!;act(()=>resumed.onmessage!({data:{id:message.id,history:shippedHistory}}));};
  finish();if(state.historyUpdating)finish();expect(state.historyUpdating).toBe(false);
  clock.pulse+=20;await act(()=>vi.advanceTimersByTimeAsync(1000));expect(resumed.messages.at(-1)).toMatchObject({marketTick:true,pulse:clock.pulse});
  expect(resumed.messages.filter(message=>message.source)).toHaveLength(1);finish();expect(state.historyUpdating).toBe(false);
 }finally{act(()=>root.unmount());Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});}
});
it.each(['onerror','onmessageerror'] as const)('recovers a visible failed worker on the next Kai pulse after %s',async(kind)=>{
 vi.useFakeTimers();clock.pulse=shippedHistory.summary.serverPulse+1;
 const original=parseMarketCapSource(sourceFile),row=original.valueRows.find(row=>row.marketItem?.livePulseSeed)!,tiny={...original,generatedAt:'2026-10-19T05:00:00Z',serverPulse:clock.pulse-1,valueRows:[row],marketAssetsPriced:1,sportsCardsPriced:0,cardsInCirculation:0,unpricedSealedBirths:undefined,sportsHistorySnapshot:undefined,sportsHistoryEvaluationPulse:undefined,sourceEvaluation:undefined};
 const catalog=parsePublicMarket({ok:true,transport:{generatedAt:tiny.generatedAt,publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:1,revision:'recovery'},publicOriginals:[{id:row.marketItem!.id,receizId:row.seed,title:'Retained asset',profileOriginal:{hasPbiSignature:true},pulse:String(row.marketItem!.livePulseSeed!.claimPulse),livePulseSeed:row.marketItem!.livePulseSeed}]}});
 const item=catalog.items[0],at=String(BigInt(item.pulse!)*1000000n);item.shareInventory={schema:'receiz.market.share-inventory.v1',marketItemId:item.id,assetId:item.assetId,family:'generic',quantityScope:'canonical-asset',observedAtKaiUPulse:at,outstandingShareQuantityMicro:'1000000',positionsMicro:'1000000',certificatesMicro:'0',reservedBuyMicro:'0',availableShareQuantityMicro:'0',availability:'quote-capacity',releaseCapitalization:{kaiUPulse:at,unitPriceUsdCents:'100',outstandingShareQuantityMicro:'0',availableShareQuantityMicro:'1000000',modelVersion:'market-share-quote-v1'}};
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({ok:true,marketCapProjection:tiny})));
 // Earlier cases retain the full display source; this recovery fixture owns one real row.
 adoptMarketDisplaySource(tiny);
 const workers:WorkerStub[]=[];
 class WorkerStub{onmessage:((event:any)=>void)|null=null;onerror:((event:any)=>void)|null=null;onmessageerror:((event:any)=>void)|null=null;messages:any[]=[];terminate(){}constructor(){workers.push(this);}postMessage(value:any){this.messages.push(value);}}
 vi.stubGlobal('Worker',WorkerStub);
 let state!:ReturnType<typeof useMarketCapitalization>;const root=createRoot(document.createElement('div'));
 function Probe(){state=useMarketCapitalization('ALL',true,catalog);return null;}
 try{
  await act(async()=>root.render(<Probe/>));const retained=state.source;act(()=>workers[0][kind]!({}));expect(workers).toHaveLength(1);expect(state.source).toBe(retained);
  clock.pulse++;await act(async()=>vi.advanceTimersByTimeAsync(1000));expect(workers).toHaveLength(2);
  const next=workers.at(-1)!,request=next.messages.find(message=>message.source);expect(request.source.marketCapProjection).toBe(tiny);expect(request.pulse).toBe(clock.pulse);
  const history=(await buildMarketHistory(request.source.marketCapProjection,null,undefined,undefined,{catalog,pulse:clock.pulse,capitalization:true}))!;
  act(()=>next.onmessage!({data:{id:request.id,history}}));expect(state.source!.serverPulse).toBe(clock.pulse);expect(state.points.at(-1)?.usdCents).toBe(String(Math.round(state.source!.currentUsd*100)));
 }finally{act(()=>root.unmount());}
});
it('keeps the existing capitalization reader through a hidden asset page while pausing chart work',async()=>{
 vi.useFakeTimers();publishMarketDisplaySource(parseMarketCapSource(sourceFile));vi.stubGlobal('Worker',undefined);const fetch=vi.fn(async()=>Response.json(sourceFile));vi.stubGlobal('fetch',fetch);
 const root=createRoot(document.createElement('div'));function Probe({active}:{active:boolean}){useMarketCapitalization('ALL',active,null,true);return null;}
 try{await act(async()=>root.render(<Probe active/>));const count=fetch.mock.calls.length;expect(count).toBe(0);await act(async()=>root.render(<Probe active={false}/>));await act(async()=>root.render(<Probe active/>));expect(fetch).toHaveBeenCalledTimes(count);await act(async()=>vi.advanceTimersByTimeAsync(59999));expect(fetch).not.toHaveBeenCalled();await act(async()=>vi.advanceTimersByTimeAsync(1));expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/bank/public-market/capitalization',expect.objectContaining({credentials:'omit'}));}finally{act(()=>root.unmount());}
});

it('uses a source published while inactive as the first worker input on activation without fetching it again',async()=>{
 vi.useFakeTimers();const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);const messages:any[]=[];
 class WorkerStub{onmessage:((event:any)=>void)|null=null;postMessage(value:any){messages.push(value);}terminate(){}}
 vi.stubGlobal('Worker',WorkerStub);const root=createRoot(document.createElement('div'));
 function Probe({active}:{active:boolean}){useMarketCapitalization('ALL',active,null,active);return null;}
 try{await act(async()=>root.render(<Probe active={false}/>));const prior=retainedMarketDisplaySource(),next={...parseMarketCapSource(sourceFile),serverPulse:Math.max(prior?.serverPulse??0,sourceFile.marketCapProjection.serverPulse)+1};publishMarketDisplaySource(next);const held=retainedMarketDisplaySource();expect(held).not.toBe(prior);
  await act(async()=>root.render(<Probe active/>));expect(messages.find(message=>message.source)?.source.marketCapProjection).toBe(held);expect(fetcher).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});

it('paints the share-inclusive total and all six matching intervals before discovery, network or worker execution',()=>{
 vi.stubGlobal('Worker',undefined);const fetch=vi.fn().mockRejectedValue(Error('offline'));vi.stubGlobal('fetch',fetch);
 const host=document.createElement('div'),root=createRoot(host);let state!:ReturnType<typeof useMarketCapitalization>;
 function Probe({period}:{period:ChartPeriod}){state=useMarketCapitalization(period,false);return null;}
 try{
  for(const period of CHART_PERIODS){act(()=>root.render(<Probe period={period}/>));const cap=state.source!.shareCapitalization;expect(cap?.covered).toBeGreaterThan(0);expect(state.points.at(-1)?.usdCents).toBe(cap?.usdCents);expect(state.points.length).toBeGreaterThan(2);}
  expect(fetch).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});


it('pauses the held Market worker between bottom-bar visits without cloning its catalog and history again',async()=>{
 vi.useFakeTimers();clock.pulse=14720000;publishMarketDisplaySource(parseMarketCapSource(sourceFile));const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 const catalog=parsePublicMarket({ok:true,transport:{publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:0,revision:'held-return'},publicOriginals:[]}}),workers:WorkerStub[]=[];
 class WorkerStub{onmessage:((event:any)=>void)|null=null;messages:any[]=[];terminate=vi.fn();constructor(){workers.push(this);}postMessage(message:any){this.messages.push(message);}}
 vi.stubGlobal('Worker',WorkerStub);const root=createRoot(document.createElement('div'));let state!:ReturnType<typeof useMarketCapitalization>;
 function Probe({active}:{active:boolean}){state=useMarketCapitalization('ALL',active,catalog,false);return null;}
 try{
  await act(()=>root.render(<Probe active={false}/>));expect(workers).toHaveLength(0);
  await act(()=>root.render(<Probe active/>));expect(workers).toHaveLength(1);const worker=workers[0],points=state.points;
  const first=worker.messages.find(message=>message.source);expect(first.catalog).not.toBe(catalog);expect(first.catalog).toStrictEqual(pickPublicMarketPricingCatalog(catalog));act(()=>worker.onmessage!({data:{id:first.id,retained:true}}));
  await act(()=>root.render(<Probe active={false}/>));const at=worker.messages.length;act(()=>window.dispatchEvent(new Event('focus')));expect(worker.terminate).not.toHaveBeenCalled();expect(worker.messages).toHaveLength(at);
  clock.pulse++;await act(()=>root.render(<Probe active/>));expect(workers).toHaveLength(1);expect(worker.messages.filter(message=>message.source)).toHaveLength(1);expect(worker.messages.at(-1)).toMatchObject({marketTick:true});expect(worker.messages.at(-1).pulse).toBeGreaterThanOrEqual(clock.pulse);expect(state.points).toBe(points);expect(fetcher).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());expect(workers[0].terminate).toHaveBeenCalledOnce();}
});
it('does not reopen a cached collectible subtotal over the shipped Original coverage',async()=>{
 const summary=historyFile.summary;
 const cached={...historyFile,summary:{...summary,shareCapitalization:{...summary.shareCapitalization,listed:summary.marketAssetsPriced+summary.sportsCardsPriced,covered:summary.sportsCardsPriced,outstandingShareQuantityMicro:'0',complete:false}}};
 expect(parseMarketHistory(cached).summary.shareCapitalization!.covered).toBe(summary.sportsCardsPriced);
 localStorage.setItem('receiz-bank-pbi-market-share-graph-history-v1',JSON.stringify(cached));
 const root=createRoot(document.createElement('div')),fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 let state!:ReturnType<typeof useMarketCapitalization>;
 function Probe(){state=useMarketCapitalization('ALL',false);return null;}
 try{
  await act(async()=>root.render(<Probe/>));
  expect(state.source!.shareCapitalization).toEqual(summary.shareCapitalization);
  expect(fetcher).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
