// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
let usePublicMarket:typeof import('../src/receiz/usePublicMarket')['usePublicMarket'];
import { parsePublicMarket } from '../src/receiz/public-market';
import {publicSigilQuoteAtPulse} from '../src/receiz/market-projection/project';
import {publicSportsValueRow} from '../src/receiz/market-projection/source';
import {fetchPublicSports} from '../src/receiz/public-sports';
import {publicAssetManifest} from '../src/receiz/public-asset-manifest';
const clock=vi.hoisted(()=>({pulse:14710100,prepare:vi.fn(async()=>{})}));
vi.mock('../node_modules/@receiz/sdk/dist/v124Kai.js',async original=>({...await original<typeof import('../node_modules/@receiz/sdk/dist/v124Kai.js')>(),prepareReceizKai:clock.prepare,readKaiExecutionBound:()=>BigInt(clock.pulse)*1_000_000n,receizKaiNow:()=>({pulse:clock.pulse})}));
const network = vi.hoisted(() => ({ membership: vi.fn(), quotes: vi.fn() }));
vi.mock('../src/receiz/public-market', async original => ({ ...await original<typeof import('../src/receiz/public-market')>(), fetchPublicMarket: network.membership, fetchPublicQuotes: network.quotes }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
beforeEach(async () => { vi.resetModules();network.membership.mockReset(); network.quotes.mockReset();({usePublicMarket}=await import('../src/receiz/usePublicMarket')); });
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear();vi.useRealTimers();clock.pulse=14710100; });
const sourceInput = (items = ['a', 'b'], complete = true) => ({ ok: true, transport: { publicMembership: { version: 1, scope: 'whole-market-visible-showcase', source: complete ? 'canonical-complete' : 'partial', isComplete: complete, itemCount: items.length, revision: 'r1' }, publicOriginals: items.map(id => ({ id, receizId: id, title: id, valueUsd: 10 })) } });
const quoteInput = (priceUsd = 10) => ({ ok: true, data: { schema: 'receiz.market.public-snapshot.v1', generatedAt: '2026-10-13T12:00:00Z', liveMarkets: [{ itemId: 'a', visibility: 'public', priceUsd, quoteUsdPerPhi: 1, chart: [{ value: 9 }, { value: priceUsd }] }] } });
it('reuses the shipped collection across warm surface reopen without downloading it again',async()=>{
 network.membership.mockResolvedValue(parsePublicMarket(sourceInput()));network.quotes.mockResolvedValue(quoteInput());
 const decoded=vi.fn(),fetch=vi.fn(async(input:RequestInfo|URL)=>{if(input!=='/receiz-public-market.json')return new Response('',{status:404});const response=Response.json(sourceInput()),json=response.json.bind(response);vi.spyOn(response,'json').mockImplementation(async()=>{decoded();return json();});return response;});vi.stubGlobal('fetch',fetch);
 let state!:ReturnType<typeof usePublicMarket>;function Probe(){state=usePublicMarket();return null;}
 const first=createRoot(document.createElement('div')),second=createRoot(document.createElement('div'));
 await act(async()=>first.render(<Probe/>));expect(state.catalog?.items).toHaveLength(2);act(()=>first.unmount());
 try{await act(async()=>second.render(<Probe/>));expect(state.catalog?.items).toHaveLength(2);expect(fetch.mock.calls.filter(([url])=>url==='/receiz-public-market.json')).toHaveLength(1);expect(decoded).toHaveBeenCalledOnce();}
 finally{act(()=>second.unmount());}
});
it('shares a pending shipped collection across consumers and preserves it after one closes',async()=>{
 network.membership.mockRejectedValue(Error('unavailable'));network.quotes.mockRejectedValue(Error('unavailable'));
 let finish!:(response:Response)=>void;
 const fetch=vi.fn((input:RequestInfo|URL)=>input==='/receiz-public-market.json'?new Promise<Response>(resolve=>{finish=resolve;}):Promise.resolve(new Response('',{status:404})));vi.stubGlobal('fetch',fetch);
 const first=createRoot(document.createElement('div')),second=createRoot(document.createElement('div'));
 let state!:ReturnType<typeof usePublicMarket>;function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>{first.render(<Probe/>);second.render(<Probe/>);});act(()=>first.unmount());await act(async()=>finish(Response.json(sourceInput())));
  expect(fetch.mock.calls.filter(([url])=>url==='/receiz-public-market.json')).toHaveLength(1);expect(state.catalog?.items).toHaveLength(2);
 }finally{act(()=>second.unmount());}
});
it('can retry an unavailable shipped collection on reopen instead of retaining its failure',async()=>{
 network.membership.mockRejectedValue(Error('unavailable'));network.quotes.mockRejectedValue(Error('unavailable'));let available=false;
 const fetch=vi.fn(async(input:RequestInfo|URL)=>input==='/receiz-public-market.json'&&available?Response.json(sourceInput()):new Response('',{status:503}));vi.stubGlobal('fetch',fetch);
 let state!:ReturnType<typeof usePublicMarket>;function Probe(){state=usePublicMarket();return null;}
 const first=createRoot(document.createElement('div')),second=createRoot(document.createElement('div'));
 await act(async()=>first.render(<Probe/>));act(()=>first.unmount());available=true;
 try{await act(async()=>second.render(<Probe/>));expect(state.catalog?.items).toHaveLength(2);expect(fetch.mock.calls.filter(([url])=>url==='/receiz-public-market.json')).toHaveLength(2);}
 finally{act(()=>second.unmount());}
});
it('retains carried album artwork across a thinner refresh of the exact same public artifact',async()=>{
 const row={id:'a',receizId:'a',title:'Album',pulse:'123',profileOriginal:{mediaKind:'audio',artworkUrl:'https://receiz.com/artwork/album.jpg',media:{originalDownloadSha256Hex:'a'.repeat(64)}}};
 const source={...sourceInput(['a']),transport:{...sourceInput(['a']).transport,publicOriginals:[row]}},thin={...source,transport:{...source.transport,publicOriginals:[{...row,profileOriginal:{...row.profileOriginal,artworkUrl:null}}]}};
 network.membership.mockResolvedValueOnce(parsePublicMarket(source)).mockResolvedValueOnce(parsePublicMarket(thin)).mockResolvedValueOnce(parsePublicMarket({...thin,transport:{...thin.transport,publicOriginals:[{...row,profileOriginal:{mediaKind:'audio',media:{originalDownloadSha256Hex:'b'.repeat(64)}}}]}}));network.quotes.mockResolvedValue(quoteInput());
 await observe(async read=>{expect(read().catalog?.items[0].artworkUrl).toBe('https://receiz.com/artwork/album.jpg');await act(async()=>read().refresh());expect(read().catalog?.items[0].artworkUrl).toBe('https://receiz.com/artwork/album.jpg');await act(async()=>read().refresh());expect(read().catalog?.items[0].artworkUrl).toBeNull();});
});
it('retains a carried Moment-card SHA through a thinner live refresh and refuses a different PBI append',async()=>{
 const verifyPath='/v/20261020_1200/ABCD1234/12345678?a=12345678&ms=1791828092396',proof={circuit:'Groth16',groth16Id:'original-proof',poseidon:'123456789'},profile={code:'ABCD1234',pulse:'12345678',verifyPath,claimHashHex:'a'.repeat(64),pbiReceiptHash:'b'.repeat(64),proof,media:null};
 const row={id:'profile:artist:moment',receizId:'moment',ownerUsername:'artist',title:'Moment',pulse:'12345678',verifyHref:verifyPath,profileOriginal:profile};
 const catalog=(profileOriginal:typeof profile&{recordCardMediaSha256Hex?:string})=>parsePublicMarket({...sourceInput(['moment']),transport:{...sourceInput(['moment']).transport,publicOriginals:[{...row,profileOriginal}]}});
 network.membership.mockResolvedValueOnce(catalog({...profile,recordCardMediaSha256Hex:'c'.repeat(64)})).mockResolvedValueOnce(catalog(profile)).mockResolvedValueOnce(catalog({...profile,pbiReceiptHash:'d'.repeat(64)}));network.quotes.mockResolvedValue(quoteInput());
 await observe(async read=>{await act(async()=>read().refresh());expect(publicAssetManifest(read().catalog?.items[0].proofManifestSource).find(row=>row.label==='Media SHA-256')?.value).toBe('C'.repeat(64));await act(async()=>read().refresh());expect(publicAssetManifest(read().catalog?.items[0].proofManifestSource).find(row=>row.label==='Media SHA-256')?.value).toBe('Unavailable');});
});
async function observe(run: (read: () => ReturnType<typeof usePublicMarket>) => Promise<void>) {
  let state!: ReturnType<typeof usePublicMarket>; const root = createRoot(document.createElement('div'));
  function Probe() { state = usePublicMarket(); return null; }
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
  try { await act(async () => { root.render(<Probe />); }); await run(() => state); } finally { act(() => root.unmount()); }
}
it('retains the complete public collection after an incomplete refresh', async () => {
  network.membership.mockResolvedValueOnce(parsePublicMarket(sourceInput())).mockResolvedValueOnce(parsePublicMarket(sourceInput(['a'], false)));
  network.quotes.mockResolvedValue(quoteInput());
  await observe(async read => { expect(read().catalog?.items).toHaveLength(2); await act(async () => { await read().refresh(); }); expect(read().catalog?.items).toHaveLength(2); expect(read().status).toBe('stale'); });
});
it('marks retained quotes stale when their read fails or returns an invalid shape', async () => {
  network.membership.mockResolvedValue(parsePublicMarket(sourceInput()));
  network.quotes.mockResolvedValueOnce(quoteInput()).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce({ ok: true, data: {} });
  await observe(async read => { await act(async () => { await read().refresh(); }); expect(read().quoteStatus).toBe('stale'); await act(async () => { await read().refresh(); }); expect(read().quoteStatus).toBe('stale'); });
});
it('updates known public quotes even when membership is temporarily unavailable', async () => {
  network.membership.mockResolvedValueOnce(parsePublicMarket(sourceInput())).mockRejectedValueOnce(new Error('Unavailable'));
  network.quotes.mockResolvedValueOnce(quoteInput()).mockResolvedValueOnce(quoteInput(28));
  await observe(async read => { await act(async () => { await read().refresh(); }); expect(read().catalog?.items[0].priceUsd).toBe(28); expect(read().status).toBe('stale'); });
});

it.each(['late failure','late success','earlier failure'])('keeps a newer complete discovery and its status through an %s from another membership attempt',async outcome=>{
 let finish!:(value:ReturnType<typeof parsePublicMarket>)=>void,fail!:(cause:Error)=>void;
 network.membership.mockReturnValue(new Promise((resolve,reject)=>{finish=resolve;fail=reject;}));network.quotes.mockResolvedValue(quoteInput());
 const {publishDiscoveredPublicCatalog}=await import('../src/receiz/asset-publication-adoption');
 await observe(async read=>{
  if(outcome==='earlier failure'){await act(async()=>fail(Error('OLD_MEMBERSHIP_503')));expect(read().error).toContain('OLD_MEMBERSHIP_503');}
  await act(async()=>publishDiscoveredPublicCatalog(parsePublicMarket(sourceInput(['a','b','new-original']))));
  if(outcome==='late failure')await act(async()=>fail(Error('OLD_MEMBERSHIP_503')));
  else if(outcome==='late success')await act(async()=>finish(parsePublicMarket(sourceInput(['a','b']))));
  expect(read().catalog?.items.map(item=>item.id)).toEqual(['a','b','new-original']);expect(read().error).toBeNull();expect(read().status).toBe('live');expect(network.membership).toHaveBeenCalledOnce();
 });
});
it('applies available object quotes without waiting for an unrelated card inventory response',async()=>{
 network.membership.mockResolvedValue(parsePublicMarket(sourceInput()));network.quotes.mockResolvedValue(quoteInput(28));
 vi.stubGlobal('fetch',vi.fn(async input=>input==='/api/bank/public-market/sports'?new Promise<Response>(()=>{}):new Response('',{status:404})));
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>root.render(<Probe/>));expect(state.catalog?.items[0].chart).toEqual([9,28]);expect(state.quoteStatus).toBe('fresh');expect(state.sportsStatus).toBe('loading');}finally{act(()=>root.unmount());}
});
it('continues refreshing membership and quotes while an earlier card request is still pending',async()=>{
 network.membership.mockResolvedValue(parsePublicMarket(sourceInput()));network.quotes.mockResolvedValueOnce(quoteInput(28)).mockResolvedValue(quoteInput(42));
 vi.stubGlobal('fetch',vi.fn(async input=>input==='/api/bank/public-market/sports'?new Promise<Response>(()=>{}):new Response('',{status:404})));
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>root.render(<Probe/>));await act(async()=>state.refresh());expect(state.catalog?.items[0].priceUsd).toBe(42);expect(state.catalog?.items[0].chart).toEqual([9,42]);}finally{act(()=>root.unmount());}
});
it('retains previously obtained public charts until refreshed quotes arrive', async () => {
  const input = { ok: true, transport: { publicMembership: { version: 1, scope: 'whole-market-visible-showcase', source: 'canonical-complete', isComplete: true, itemCount: 1, revision: 'r1' }, publicOriginals: [{ id: 'a', receizId: 'a', title: 'A', valueUsd: 10 }] } };
  const seed = { ...input, snapshot: { ok: true, data: { schema: 'receiz.market.public-snapshot.v1', liveMarkets: [{ itemId: 'a', visibility: 'public', priceUsd: 10, quoteUsdPerPhi: 1, chart: [{ value: 9 }, { value: 10 }] }] } } };
  let resolveMembership!: (value: ReturnType<typeof parsePublicMarket>) => void;
  let resolveQuotes!: (value: unknown) => void;
  network.membership.mockImplementation(() => new Promise(resolve => { resolveMembership = resolve; }));
  network.quotes.mockImplementation(() => new Promise(resolve => { resolveQuotes = resolve; }));
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(seed))));
  let observed: ReturnType<typeof usePublicMarket> | undefined;
  const host = document.createElement('div'), root = createRoot(host);
  function Probe() { observed = usePublicMarket(); return null; }
  try {
    await act(async () => { root.render(<Probe />); });
    expect(observed?.catalog?.items[0].chart).toEqual([9, 10]);
    await act(async () => { resolveMembership(parsePublicMarket(input)); });
    expect(observed?.catalog?.items[0].chart).toEqual([9, 10]);
    await act(async () => { resolveQuotes(seed.snapshot); });
    expect(observed?.status).toBe('live');
  } finally { act(() => root.unmount()); }
});
it('adds source-bound reading and media categories to an older retained catalog without replacing its quote',async()=>{
 const row={id:'a',receizId:'a',title:'A',valueUsd:10,verifyHref:'/v/20261012_1401/0C19C291/14611069?a=cd412215&ms=1791828092396',profileOriginal:{media:{originalDownloadSha256Hex:'a'.repeat(64)}}};
 const old={ok:true,transport:{publicOriginals:[row]}},seed={ok:true,transport:{publicOriginals:[{...row,valueUsd:999,profileOriginal:{...row.profileOriginal,hasLongForm:true,mediaKind:'audio',artworkUrl:'https://receiz.com/artwork/album.jpg'}}]}};
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(old));network.membership.mockImplementation(()=>new Promise(()=>{}));network.quotes.mockImplementation(()=>new Promise(()=>{}));
 vi.stubGlobal('fetch',vi.fn(async input=>input==='/receiz-public-market.json'?Response.json(seed):new Response('',{status:404})));
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>root.render(<Probe/>));expect(state.catalog?.items[0].hasLongForm).toBe(true);expect(state.catalog?.items[0].mediaKind).toBe('audio');expect(state.catalog?.items[0].artworkUrl).toBe('https://receiz.com/artwork/album.jpg');expect(state.catalog?.items[0].priceUsd).toBe(10);}finally{act(()=>root.unmount());}
});
it('upgrades retained objects with source-bound pricing operands from the new offline collection',async()=>{
 const row={id:'a',receizId:'a',title:'A',valueUsd:10,pulse:'14700000',profileOriginal:{hasLongForm:true}};
 const seed={kind:'sigil',claimPulse:14700000,beat:2,stepIndex:3,creatorVerified:true};
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify({ok:true,transport:{publicOriginals:[row]}}));
 network.membership.mockImplementation(()=>new Promise(()=>{}));network.quotes.mockImplementation(()=>new Promise(()=>{}));
 vi.stubGlobal('fetch',vi.fn(async input=>input==='/receiz-public-market.json'?Response.json({ok:true,transport:{publicOriginals:[{...row,valueUsd:999,livePulseSeed:seed}]}}):new Response('',{status:503})));
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>root.render(<Probe/>));expect(state.catalog?.items[0].livePulseSeed).toEqual(seed);expect(state.catalog?.items[0].priceUsd).toBe(publicSigilQuoteAtPulse(seed,clock.pulse).priceUsd);}finally{act(()=>root.unmount());}
});
it('advances retained object prices locally while every refresh fails',async()=>{
 vi.useFakeTimers();const seed={kind:'sigil',claimPulse:1000000,beat:12,stepIndex:3,creatorVerified:true},input=sourceInput(['a']);
 Object.assign(input.transport.publicOriginals[0],{pulse:'1000000',livePulseSeed:seed});
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(input));network.membership.mockRejectedValue(Error('offline'));network.quotes.mockRejectedValue(Error('offline'));
 await observe(async read=>{
  const first=read().catalog!.items[0];expect(first.localValuationPulse).toBe(clock.pulse);expect(first.priceUsd).toBe(publicSigilQuoteAtPulse(seed,clock.pulse).priceUsd);expect(read().status).toBe('stale');
  const reads=network.membership.mock.calls.length,basis=read().historyCatalog;
  const quotes=network.quotes.mock.calls.length,requests=vi.mocked(fetch).mock.calls.length;
  const writes=vi.spyOn(Storage.prototype,'setItem');
  const online=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
  try{
   for(let tick=0;tick<30;tick++){
    clock.pulse++;await act(async()=>vi.advanceTimersByTimeAsync(1000));
    expect(read().catalog!.items[0].priceUsd).toBe(publicSigilQuoteAtPulse(seed,clock.pulse).priceUsd);
   }
   expect(network.quotes).toHaveBeenCalledTimes(quotes);
   expect(vi.mocked(fetch).mock.calls.slice(requests).map(([url])=>String(url))).toEqual([]);
   expect(writes).not.toHaveBeenCalled();
   online.mockReturnValue(true);
   await act(async()=>{window.dispatchEvent(new Event('online'));});
   const connections=()=>vi.mocked(fetch).mock.calls.slice(requests).filter(([url])=>String(url)==='/api/bank/public-profile-directory/stream');
   expect(connections()).toHaveLength(1);
  }finally{online.mockRestore();writes.mockRestore();}
  expect(read().catalog!.items[0].localValuationPulse).toBe(clock.pulse);expect(read().catalog!.items[0].priceUsd).toBe(publicSigilQuoteAtPulse(seed,clock.pulse).priceUsd);expect(read().catalog!.items[0].priceUsd).not.toBe(first.priceUsd);expect(network.membership).toHaveBeenCalledTimes(reads);expect(read().historyCatalog).toBe(basis);
 });
});
it('keeps standalone pricing current and restores every collection price on return without another read',async()=>{
 const projection=vi.spyOn(await import('../src/receiz/market-projection/catalog-prices'),'publicCatalogAtPulse');
 const fullRuns=()=>projection.mock.calls.filter(call=>call[3]==null).length;
 vi.useFakeTimers();
 const input=sourceInput(['a','b']),seed={kind:'sigil',claimPulse:14000000,beat:0,stepIndex:0,creatorVerified:true};
 for(const item of input.transport.publicOriginals)Object.assign(item,{pulse:'14000000',livePulseSeed:seed});
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(input));network.membership.mockRejectedValue(Error('offline'));network.quotes.mockRejectedValue(Error('offline'));
 const fetch=vi.fn(async(input:RequestInfo|URL)=>String(input).endsWith('/public-profile-directory/stream')?new Response(new ReadableStream(),{headers:{'content-type':'text/event-stream'}}):new Response('',{status:404}));vi.stubGlobal('fetch',fetch);
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));
 function Probe({selection}:{selection:string|null|ReadonlySet<string>}){state=usePublicMarket(true,true,selection);return null;}
 try{
  await act(async()=>root.render(<Probe selection="a"/>));
  const basis=state.historyCatalog!,requests=fetch.mock.calls.length,membershipReads=network.membership.mock.calls.length;
  expect(state.catalog!.items[0].localValuationPulse).toBe(clock.pulse);
  expect(state.catalog!.items[1]).toBe(basis.items[1]);
  const first=state.catalog!.items[0].priceUsd;clock.pulse++;
  await act(async()=>vi.advanceTimersByTimeAsync(1000));
  expect(state.catalog!.items[0].priceUsd).not.toBe(first);expect(state.catalog!.items[1]).toBe(basis.items[1]);
  await act(async()=>root.render(<Probe selection="b"/>));
  expect(state.catalog!.items[0]).toBe(basis.items[0]);expect(state.catalog!.items[1].localValuationPulse).toBe(clock.pulse);
  await act(async()=>root.render(<Probe selection={null}/>));
  expect(state.catalog!.items.map(item=>item.localValuationPulse)).toEqual([clock.pulse,clock.pulse]);
  const full=state.catalog;expect(fullRuns()).toBe(1);
  const calculated=projection.mock.calls.length;
  const account=new Set(['a']);
  for(let i=0;i<32;i++){
   await act(async()=>root.render(<Probe selection={account}/>));
   expect(state.catalog).toBe(full);
   await act(async()=>root.render(<Probe selection={null}/>));
  }
  expect(projection).toHaveBeenCalledTimes(calculated);
  for(let i=0;i<4;i++){
   await act(async()=>root.render(<Probe selection="a"/>));
   expect(state.catalog!.items[1]).toBe(basis.items[1]);
   await act(async()=>root.render(<Probe selection={null}/>));
   expect(state.catalog).toBe(full);expect(fullRuns()).toBe(1);
  }
  clock.pulse++;
  await act(async()=>vi.advanceTimersByTimeAsync(1000));
  expect(state.catalog).not.toBe(full);expect(fullRuns()).toBe(2);
  expect(state.catalog!.items.map(item=>item.localValuationPulse)).toEqual([clock.pulse,clock.pulse]);
  expect(state.historyCatalog).toBe(basis);expect(fetch).toHaveBeenCalledTimes(requests);expect(network.membership).toHaveBeenCalledTimes(membershipReads);
  network.membership.mockResolvedValue(parsePublicMarket({...input,transport:{...input.transport,publicOriginals:input.transport.publicOriginals.map(item=>({...item,title:'Updated '+item.id}))}}));network.quotes.mockResolvedValue(quoteInput());
  await act(async()=>state.refresh());
  expect(state.catalog!.items.map(item=>item.title)).toEqual(['Updated a','Updated b']);
  expect(state.catalog!.items.map(item=>item.localValuationPulse)).toEqual([clock.pulse,clock.pulse]);
 }finally{projection.mockRestore();act(()=>root.unmount());}
});
const sealedCard=()=>{
 const collectibleId='rsc_0123456789abcdef',claimHash='a'.repeat(64),sealedAt='2026-10-01T12:00:00Z';
 const raw={collectibleId,claimHash,cardId:'public-card',athlete:'Athlete',sport:'baseball',issuedCount:1,vaultCount:1,pricedCount:1,liveValueUsd:25,totalValueUsd:25,proofValueUsd:20,proofTotalValueUsd:20,route:`/game/sports/card/${collectibleId}?claimHash=${claimHash}`,sealedCopies:[{collectibleId,claimHash,sealedAt,birthUsdValue:10,proofValueUsd:20,currentValueUsd:25,ownerUsername:'holder',ownerDisplayName:'Holder'}]};
 return {...raw,valuationRow:publicSportsValueRow(raw)};
};
it('does not overwrite retained exact sports metadata with a fallback or matching metadata-poor response',async()=>{
 const card=sealedCard(),exact={ok:true,schema:'receiz.sports_economy.live_inventory.v1',cards:[card]},weak={...exact,cards:[{...card,sealedCopies:undefined,valuationRow:{...card.valuationRow,sealedCopies:undefined}}]};
 for(const fallback of [true,false]){
  localStorage.setItem('receiz-bank-public-sports-v1',JSON.stringify(exact));vi.stubGlobal('fetch',vi.fn(async()=>Response.json({...weak,fallback})));
  await fetchPublicSports();const held=JSON.parse(localStorage.getItem('receiz-bank-public-sports-v1')!);expect(held.cards[0].valuationRow.sealedCopies[0].sealedAt).toBe(card.sealedCopies[0].sealedAt);
 }
});
it('upgrades an old weak sports cache with matching shipped exact copy metadata during cold hydration',async()=>{
 const card=sealedCard(),exact={ok:true,schema:'receiz.sports_economy.live_inventory.v1',cards:[card]},weak={...exact,cards:[{...card,sealedCopies:undefined,valuationRow:{...card.valuationRow,sealedCopies:undefined}}]};
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(sourceInput(['a'])));localStorage.setItem('receiz-bank-public-sports-v1',JSON.stringify(weak));
 network.membership.mockImplementation(()=>new Promise(()=>{}));network.quotes.mockImplementation(()=>new Promise(()=>{}));
 vi.stubGlobal('fetch',vi.fn(async input=>input==='/receiz-public-sports.json'?Response.json(exact):new Response('',{status:503})));
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>root.render(<Probe/>));const item=state.catalog?.items.find(item=>item.category==='sports');expect(item?.sealedAt).toBe(card.sealedCopies[0].sealedAt);expect(item?.ownerUsername).toBe('holder');}finally{act(()=>root.unmount());}
});
it('keeps exact sports data through a membership refresh after a fallback response',async()=>{
 const card=sealedCard(),exact={ok:true,schema:'receiz.sports_economy.live_inventory.v1',cards:[card]},fallback={...exact,fallback:true,cards:[{...card,sealedCopies:undefined,valuationRow:{...card.valuationRow,sealedCopies:undefined}}]};
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(sourceInput(['a'])));localStorage.setItem('receiz-bank-public-sports-v1',JSON.stringify(exact));
 network.membership.mockResolvedValue(parsePublicMarket(sourceInput(['a'])));network.quotes.mockResolvedValue(quoteInput());
 vi.stubGlobal('fetch',vi.fn(async input=>input==='/api/bank/public-market/sports'?Response.json(fallback):new Response('',{status:503})));
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>root.render(<Probe/>));await act(async()=>state.refresh());const item=state.catalog?.items.find(item=>item.category==='sports');expect(item?.sealedAt).toBe(card.sealedCopies[0].sealedAt);expect(item?.ownerUsername).toBe('holder');expect(state.sportsStatus).toBe('retained');}finally{act(()=>root.unmount());}
});
it('keeps newer exact sports capture in cache and reports an older response as retained',async()=>{
 const card=sealedCard(),freshCard={...card,liveValueUsd:200,totalValueUsd:200,sealedCopies:card.sealedCopies.map(copy=>({...copy,ownerUsername:'new_owner',currentValueUsd:200}))},oldCard={...card,liveValueUsd:100,totalValueUsd:100,sealedCopies:card.sealedCopies.map(copy=>({...copy,ownerUsername:'old_owner',currentValueUsd:100}))};
 const fresh={ok:true,schema:'receiz.sports_economy.live_inventory.v1',generatedAt:'2026-10-19T12:00:00Z',cards:[{...freshCard,valuationRow:publicSportsValueRow(freshCard)}]},old={ok:true,schema:'receiz.sports_economy.live_inventory.v1',generatedAt:'2026-10-18T12:00:00Z',cards:[{...oldCard,valuationRow:publicSportsValueRow(oldCard)}]};
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(sourceInput(['a'])));localStorage.setItem('receiz-bank-public-sports-v1',JSON.stringify(fresh));
 network.membership.mockResolvedValue(parsePublicMarket(sourceInput(['a'])));network.quotes.mockResolvedValue(quoteInput());
 vi.stubGlobal('fetch',vi.fn(async input=>input==='/api/bank/public-market/sports'?Response.json(old):new Response('',{status:503})));
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>root.render(<Probe/>));expect(state.catalog?.items.find(item=>item.category==='sports')?.ownerUsername).toBe('new_owner');expect(state.sportsStatus).toBe('retained');const cached=JSON.parse(localStorage.getItem('receiz-bank-public-sports-v1')!);expect(cached.generatedAt).toBe(fresh.generatedAt);expect(cached.cards[0].liveValueUsd).toBe(200);}finally{act(()=>root.unmount());}
});
it('can advance a profile display clock without starting global Market discovery or polling',async()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket(false,true);return null;}try{await act(async()=>root.render(<Probe/>));expect(Number.isSafeInteger(state.pulse)).toBe(true);expect(fetcher).not.toHaveBeenCalled();}finally{act(()=>root.unmount());}
});
it('adopts a newly admitted asset immediately and keeps it through a stale refresh without another startup call',async()=>{
 const adoption=await import('../src/receiz/asset-publication-adoption');network.membership.mockResolvedValue(parsePublicMarket(sourceInput(['a'])));network.quotes.mockResolvedValue(quoteInput());
 const ref={schema:'receiz.imported-proof-source.v1',artifactSha256:'a'.repeat(64),byteLength:2,filename:'asset.receizbundle',mimeType:'application/vnd.receiz.bundle+json',bytes:{kind:'bytes',sha256:'b'.repeat(64),byteLength:2,contentByteLength:2,height:0}},path='/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(ref)});
 try{await observe(async read=>{const calls=network.membership.mock.calls.length;await act(()=>adoption.retainAssetPublicationAdmission({username:'artist',sourceReference:ref,firstPaint:{artifactDigest:'c'.repeat(64)},original:{id:'new-work',assetTitle:'A new work',showOnProfile:true,importedSource:{reference:ref},media:{kind:'image',src:path+'&payload=1',originalDownloadSrc:path,originalDownloadSha256Hex:ref.artifactSha256}}},{identityDigest:'d'.repeat(64),accountUid:'owner'}));expect(read().catalog?.items[0].id).toBe('profile:artist:new-work');expect(network.membership).toHaveBeenCalledTimes(calls);await act(async()=>read().refresh());expect(read().catalog?.items.filter(item=>item.id==='profile:artist:new-work')).toHaveLength(1);});}finally{adoption.forgetAssetPublicationAdmissions();}
});
it('refreshes only share quotes immediately after a recorded trade, without rediscovering known membership',async()=>{
 network.membership.mockResolvedValue(parsePublicMarket(sourceInput()));network.quotes.mockResolvedValue(quoteInput());
 await observe(async read=>{const before=network.membership.mock.calls.length,quotes=network.quotes.mock.calls.length,nonce='10000000-0000-4000-8000-000000000001';
  await act(async()=>{dispatchEvent(new CustomEvent('bankeiz:market-shares-changed',{detail:{clientNonce:nonce}}));});
  expect(network.quotes.mock.calls.length).toBe(quotes+1);expect(network.quotes.mock.calls.at(-1)?.[1]).toBe(nonce);expect(network.membership.mock.calls).toHaveLength(before);expect(read().quoteStatus).toBe('fresh');
 });
});
it('enriches retained assets from shipped share observations while every live source is unavailable',async()=>{
 const row={id:'a',receizId:'a',title:'A',valueUsd:10,pulse:'14700000'};
 const old={...sourceInput(['a']),transport:{...sourceInput(['a']).transport,generatedAt:'2026-10-20T12:00:00Z',publicOriginals:[row]}};
 const shipped={...old,transport:{...old.transport,generatedAt:'2026-10-19T12:00:00Z'},snapshot:{ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[{itemId:'a',visibility:'public',priceUsd:10,quoteUsdPerPhi:1,shareInventory:{schema:'receiz.market.share-inventory.v1',marketItemId:'a',assetId:'a',family:'generic',quantityScope:'canonical-asset',observedAtKaiUPulse:'14710000000000',outstandingShareQuantityMicro:'1000000',availableShareQuantityMicro:'2000000',positionsMicro:'1000000',certificatesMicro:'0',reservedBuyMicro:'0',availability:'quote-capacity'}}]}}};
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(old));network.membership.mockRejectedValue(Error('unavailable'));network.quotes.mockRejectedValue(Error('unavailable'));
 const fetch=vi.fn(async input=>input==='/receiz-public-market.json'?Response.json(shipped):new Response('',{status:503}));vi.stubGlobal('fetch',fetch);
 let state!:ReturnType<typeof usePublicMarket>;const root=createRoot(document.createElement('div'));function Probe(){state=usePublicMarket();return null;}
 try{await act(async()=>root.render(<Probe/>));expect(state.catalog?.items[0].shareInventory?.outstandingShareQuantityMicro).toBe('1000000');expect(state.catalog?.items[0].shareInventory?.availableShareQuantityMicro).toBe('2000000');expect(fetch.mock.calls.filter(([path])=>path==='/receiz-public-market.json')).toHaveLength(1);}finally{act(()=>root.unmount());}
});

const shareQuoteInput=(held='1000000',at='14710100000000')=>{const value=quoteInput();Object.assign(value.data.liveMarkets[0],{shareInventory:{schema:'receiz.market.share-inventory.v1',marketItemId:'a',assetId:'a',family:'generic',quantityScope:'canonical-asset',observedAtKaiUPulse:at,outstandingShareQuantityMicro:held,availableShareQuantityMicro:'9000000',positionsMicro:held,certificatesMicro:'0',reservedBuyMicro:'0',availability:'quote-capacity'}});return value;};

it('uses the inventory carried by a new Original while the independent quote reader is unavailable',async()=>{
 const existing=sourceInput(['held']),successor=sourceInput(['held','a']);
 network.membership.mockResolvedValueOnce(parsePublicMarket(existing)).mockResolvedValueOnce(parsePublicMarket(successor,shareQuoteInput()));
 network.quotes.mockRejectedValue(Error('QUOTE_READ_UNAVAILABLE'));
 await observe(async read=>{
  expect(read().historyCatalog?.items.map(item=>item.id)).toEqual(['held']);
  await act(async()=>read().refresh());
  expect(read().historyCatalog?.items.find(item=>item.id==='a')?.shareInventory).toMatchObject({outstandingShareQuantityMicro:'1000000'});
  expect(read().quoteStatus).toBe('stale');
 });
});
function deferredQuote<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return{promise,resolve};}
it('does not queue a post-trade share update behind a stalled collection or older quote',async()=>{
 const membership=deferredQuote<ReturnType<typeof parsePublicMarket>>(),oldQuote=deferredQuote<unknown>(),fresh=deferredQuote<unknown>();
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(sourceInput()));network.membership.mockReturnValue(membership.promise);network.quotes.mockReturnValueOnce(oldQuote.promise).mockReturnValueOnce(fresh.promise);
 await observe(async read=>{
  await act(()=>{void read().refresh();});
  const nonce='10000000-0000-4000-8000-000000000021';
  await act(async()=>{dispatchEvent(new CustomEvent('bankeiz:market-shares-changed',{detail:{clientNonce:nonce}}));});
  expect(network.quotes).toHaveBeenCalledTimes(2);expect(network.quotes.mock.calls[1][1]).toBe(nonce);expect(network.membership).toHaveBeenCalledTimes(1);
  await act(async()=>fresh.resolve(shareQuoteInput('2000000','14710101000000')));
  expect(read().catalog?.items[0].shareInventory?.outstandingShareQuantityMicro).toBe('2000000');expect(read().quoteStatus).toBe('fresh');
  await act(async()=>oldQuote.resolve(shareQuoteInput('1000000')));expect(read().catalog?.items[0].shareInventory?.outstandingShareQuantityMicro).toBe('2000000');expect(read().quoteStatus).toBe('fresh');
  await act(async()=>membership.resolve(parsePublicMarket(sourceInput(['a','b','c']))));expect(read().catalog?.items).toHaveLength(3);expect(read().catalog?.items[0].shareInventory?.outstandingShareQuantityMicro).toBe('2000000');expect(network.quotes).toHaveBeenCalledTimes(2);
 });
});
it('coalesces the same post-trade nonce while its fresh share observation is pending',async()=>{
 const fresh=deferredQuote<unknown>();network.membership.mockResolvedValue(parsePublicMarket(sourceInput()));network.quotes.mockResolvedValueOnce(shareQuoteInput()).mockReturnValueOnce(fresh.promise);
 await observe(async read=>{
  const nonce='10000000-0000-4000-8000-000000000022';
  await act(async()=>{dispatchEvent(new CustomEvent('bankeiz:market-shares-changed',{detail:{clientNonce:nonce}}));dispatchEvent(new CustomEvent('bankeiz:market-shares-changed',{detail:{clientNonce:nonce}}));});
  expect(network.quotes).toHaveBeenCalledTimes(2);
  await act(async()=>fresh.resolve(shareQuoteInput('3000000','14710102000000')));expect(read().catalog?.items[0].shareInventory?.outstandingShareQuantityMicro).toBe('3000000');expect(network.membership).toHaveBeenCalledTimes(1);
 });
});
it('ignores superseded trade replies and aborts the fresh read when the surface closes',async()=>{
 const first=deferredQuote<unknown>(),second=deferredQuote<unknown>();network.membership.mockResolvedValue(parsePublicMarket(sourceInput()));network.quotes.mockResolvedValueOnce(shareQuoteInput()).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
 let currentSignal:AbortSignal|undefined;
 await observe(async read=>{
  await act(async()=>dispatchEvent(new CustomEvent('bankeiz:market-shares-changed',{detail:{clientNonce:'10000000-0000-4000-8000-000000000023'}})));
  const firstSignal=network.quotes.mock.calls.at(-1)?.[0] as AbortSignal;
  await act(async()=>dispatchEvent(new CustomEvent('bankeiz:market-shares-changed',{detail:{clientNonce:'10000000-0000-4000-8000-000000000024'}})));
  currentSignal=network.quotes.mock.calls.at(-1)?.[0] as AbortSignal;expect(firstSignal.aborted).toBe(true);
  await act(async()=>first.resolve(shareQuoteInput('4000000','14710104000000')));expect(read().catalog?.items[0].shareInventory?.outstandingShareQuantityMicro).toBe('1000000');expect(read().quoteStatus).toBe('loading');
 });
 expect(currentSignal?.aborted).toBe(true);await act(async()=>second.resolve(shareQuoteInput('5000000','14710105000000')));
});
it('selects the accepted Showcase successor without letting a display timestamp veto its new Originals',async()=>{
 const initial=sourceInput(['old']),next=sourceInput(['old','new']);Object.assign(initial.transport,{generatedAt:'2026-11-15T12:00:00Z'});Object.assign(next.transport,{generatedAt:'2026-01-01T00:00:00Z'});next.transport.publicMembership.revision='r2';
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(initial));network.membership.mockImplementation(()=>new Promise(()=>{}));network.quotes.mockImplementation(()=>new Promise(()=>{}));vi.stubGlobal('fetch',vi.fn(async()=>new Response(null,{status:503})));
 let state!:ReturnType<typeof usePublicMarket>;function Probe(){state=usePublicMarket(false,true);return null;}const root=createRoot(document.createElement('div'));
 try{await act(async()=>root.render(<Probe/>));const {publishDiscoveredPublicCatalog}=await import('../src/receiz/asset-publication-adoption');await act(async()=>publishDiscoveredPublicCatalog(parsePublicMarket(next)));expect(state.historyCatalog?.items.map(item=>item.id)).toEqual(['old','new']);}finally{act(()=>root.unmount());}
});

it('keeps the repriced collection intact when unchanged membership arrives after quotes',async()=>{
 let finish!:(value:null)=>void;
 network.membership.mockResolvedValueOnce(parsePublicMarket(sourceInput())).mockImplementationOnce(()=>new Promise<null>(resolve=>{finish=resolve;}));
 network.quotes.mockResolvedValueOnce(quoteInput(10)).mockResolvedValueOnce(quoteInput(30));
 await observe(async read=>{
  let pending!:Promise<void>;
  await act(async()=>{pending=read().refresh();});
  const priced=read().historyCatalog;
  expect(priced?.items[0].priceUsd).toBe(30);
  await act(async()=>{finish(null);await pending;});
  expect(read().historyCatalog).toBe(priced);
  expect(read().status).toBe('live');
 });
});

it('keeps the first quote during SDK recovery and reprices without waiting for membership or another tick',async()=>{
 vi.useFakeTimers();
 const seed={kind:'sigil',claimPulse:1000000,beat:12,stepIndex:3,creatorVerified:true},input=sourceInput(['a']);
 Object.assign(input.transport.publicOriginals[0],{pulse:'1000000',livePulseSeed:seed});
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(input));
 network.membership.mockImplementation(()=>new Promise(()=>{}));network.quotes.mockImplementation(()=>new Promise(()=>{}));
 let resume!:()=>void;
 const ready=new Promise<void>(resolve=>{resume=resolve;});
 clock.prepare.mockClear().mockImplementationOnce(()=>ready);
 await observe(async read=>{
  const basis=read().historyCatalog,count=network.membership.mock.calls.length;
  expect(read().catalog!.items[0].localValuationPulse).toBe(clock.pulse);
  expect(clock.prepare).toHaveBeenCalledOnce();
  clock.pulse+=130600;
  await act(async()=>resume());
  expect(read().catalog!.items[0].priceUsd).toBe(publicSigilQuoteAtPulse(seed,clock.pulse).priceUsd);
  expect(read().historyCatalog).toBe(basis);
  expect(network.membership).toHaveBeenCalledTimes(count);
  expect(clock.prepare).toHaveBeenCalledOnce();
 });
});

it('rejoins pricing when a hidden Market becomes visible and stops on unmount',async()=>{
 vi.useFakeTimers();
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(sourceInput(['a'])));
 network.membership.mockImplementation(()=>new Promise(()=>{}));network.quotes.mockImplementation(()=>new Promise(()=>{}));
 const visibility=vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');
 clock.prepare.mockClear();
 try{
  await observe(async read=>{
   expect(clock.prepare).not.toHaveBeenCalled();
   visibility.mockReturnValue('visible');
   await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('online'));});
   expect(clock.prepare).toHaveBeenCalledOnce();
   expect(read().pulse).toBe(clock.pulse);
  });
  await act(async()=>{window.dispatchEvent(new Event('online'));});
  expect(clock.prepare).toHaveBeenCalledOnce();
 }finally{visibility.mockRestore();}
});

it('opens fixed-price assets and revisits Explore without preparing Kai until a visible price depends on it',async()=>{
 vi.useFakeTimers();
 const input=sourceInput(['fixed','timed']);
 Object.assign(input.transport.publicOriginals[1],{pulse:'1000000',livePulseSeed:{kind:'sigil',claimPulse:1000000,beat:12,stepIndex:3,creatorVerified:true}});
 localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(input));
 network.membership.mockImplementation(()=>new Promise(()=>{}));network.quotes.mockImplementation(()=>new Promise(()=>{}));
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('',{status:503})));
 const root=createRoot(document.createElement('div'));
 let state!:ReturnType<typeof usePublicMarket>;
 function Probe({active,id}:{active:boolean;id:string|null}){state=usePublicMarket(active,active,id);return null;}
 const view=(active:boolean,id:string|null)=>act(async()=>root.render(<Probe active={active} id={id}/>));
 clock.prepare.mockClear();
 try{
  await view(true,'fixed');
  expect(state.catalog!.items[0].priceUsd).toBe(10);
  await view(false,'fixed');await view(true,'fixed');
  await act(async()=>vi.advanceTimersByTimeAsync(3000));
  expect(clock.prepare).not.toHaveBeenCalled();
  await view(true,null);
  expect(state.catalog!.items[1].localValuationPulse).toBe(clock.pulse);
  expect(clock.prepare).toHaveBeenCalledOnce();
  await view(true,'timed');await view(false,'timed');await view(true,null);
  await act(async()=>vi.advanceTimersByTimeAsync(3000));
  expect(clock.prepare).toHaveBeenCalledOnce();
 }finally{act(()=>root.unmount());}
});
