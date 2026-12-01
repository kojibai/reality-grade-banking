// @vitest-environment happy-dom
import {act,useLayoutEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import sourceFile from '../public/receiz-public-capitalization.json';
import marketFile from '../public/receiz-public-market.json';
import {parsePublicMarket} from '../src/receiz/public-market';
import {parseMarketCapSource} from '../src/receiz/market-projection/source';
const source=parseMarketCapSource(sourceFile);
const item=parsePublicMarket(marketFile,marketFile.snapshot).items.find(item=>source.valueRows.some(row=>row.marketItem?.id===item.id&&row.seed===item.assetId&&row.marketItem.livePulseSeed?.claimPulse===Number(item.pulse)))!;
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
beforeEach(()=>{vi.resetModules();localStorage.clear();});
afterEach(()=>{vi.unstubAllGlobals();});
it('opens a newly published object’s six periods in its first frame without capitalization or quotes',async()=>{
 const row=source.valueRows.find(row=>row.marketItem?.id===item.id)!,seed={...row.marketItem!.livePulseSeed!,claimPulse:14708297};
 const object=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'profile:bjklock:d1d5a3f4-5db9-444e-88f5-95443fb70598',receizId:'d1d5a3f4-5db9-444e-88f5-95443fb70598',title:'At 4, Dad taught me money.',pulse:String(seed.claimPulse),valueUsd:2469.03,livePulseSeed:seed}]}}).items[0];
 const fetch=vi.fn().mockRejectedValue(Error('unrelated sources unavailable'));vi.stubGlobal('fetch',fetch);
 const {PublicAssetDetail}=await import('../src/features/market/PublicAssetDetail');const host=document.createElement('div'),root=createRoot(host),frames:number[]=[];
 function Probe(){useLayoutEffect(()=>{frames.push(host.querySelectorAll('.periods button').length);},[]);return <PublicAssetDetail item={object}/>;}
 try{await act(async()=>root.render(<Probe/>));expect(frames[0]).toBe(6);for(const button of host.querySelectorAll<HTMLButtonElement>('.periods button')){act(()=>button.click());expect(host.querySelector('.asset-chart svg[data-range-start]')).not.toBeNull();}expect(fetch).not.toHaveBeenCalled();}finally{act(()=>root.unmount());}
});
it('opens period history directly from a showcase object before visiting Market or Ledger',async()=>{
 const fetch=vi.fn(async(path:unknown)=>path==='/receiz-public-capitalization.json'?Response.json(sourceFile):new Response('',{status:503}));vi.stubGlobal('fetch',fetch);
 const {PublicAssetDetail}=await import('../src/features/market/PublicAssetDetail');const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<PublicAssetDetail item={item}/>));
  const buttons=[...host.querySelectorAll<HTMLButtonElement>('.periods button')];expect(buttons).toHaveLength(6);
  const chart=()=>host.querySelector<SVGElement>('.asset-chart svg')!,start=()=>Number(chart().getAttribute('data-range-start'));
  const all=start(),requests=fetch.mock.calls.length;act(()=>buttons[1].click());expect(start()).toBeGreaterThan(all);const day=start();act(()=>buttons[2].click());expect(start()).toBeLessThan(day);expect(fetch.mock.calls.length).toBe(requests);
 }finally{act(()=>root.unmount());}
});
it('restores object periods in the first cold frame with the source unavailable',async()=>{
 const {publishMarketDisplaySource}=await import('../src/receiz/market-projection/display-source');publishMarketDisplaySource(source);
 vi.resetModules();const fetch=vi.fn().mockRejectedValue(Error('offline'));vi.stubGlobal('fetch',fetch);
 const {PublicAssetDetail}=await import('../src/features/market/PublicAssetDetail');const host=document.createElement('div'),root=createRoot(host),frames:number[]=[];
 function Probe(){useLayoutEffect(()=>{frames.push(host.querySelectorAll('.periods button').length);},[]);return <PublicAssetDetail item={item}/>;}
 try{await act(async()=>root.render(<Probe/>));expect(frames[0]).toBe(6);const buttons=host.querySelectorAll<HTMLButtonElement>('.periods button');for(const button of buttons)act(()=>button.click());expect(fetch).not.toHaveBeenCalled();}finally{act(()=>root.unmount());}
});
it('does not give period returns to an object without matching pricing operands',async()=>{
 const fetch=vi.fn(async(path:unknown)=>path==='/receiz-public-capitalization.json'?Response.json(sourceFile):new Response('',{status:503}));vi.stubGlobal('fetch',fetch);
 const {PublicAssetDetail}=await import('../src/features/market/PublicAssetDetail');const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<PublicAssetDetail item={{...item,pulse:String(Number(item.pulse)+1)}}/>));expect(host.querySelector('.periods')).toBeNull();expect(host.querySelector('.asset-chart')).toBeNull();}finally{act(()=>root.unmount());}
});
it('refreshes a retained pricing source when a newly discovered object is absent from that cache',async()=>{
 const old={...source,valueRows:source.valueRows.filter(row=>row.marketItem?.id!==item.id),marketAssetsPriced:source.marketAssetsPriced-1};
 const {publishMarketDisplaySource}=await import('../src/receiz/market-projection/display-source');publishMarketDisplaySource(old);
 const fetch=vi.fn(async(path:unknown)=>path==='/api/bank/public-market/capitalization'?Response.json(sourceFile):new Response('',{status:503}));vi.stubGlobal('fetch',fetch);
 const {PublicAssetDetail}=await import('../src/features/market/PublicAssetDetail');const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<PublicAssetDetail item={item}/>));expect(host.querySelectorAll('.periods button')).toHaveLength(6);const count=fetch.mock.calls.length;act(()=>host.querySelectorAll<HTMLButtonElement>('.periods button')[1].click());expect(fetch.mock.calls.length).toBe(count);}finally{act(()=>root.unmount());}
});
it('keeps a live same-pulse object model when an older shipped response arrives afterwards',async()=>{
 const old={...sourceFile,marketCapProjection:{...source,valueRows:source.valueRows.filter(row=>row.marketItem?.id!==item.id),marketAssetsPriced:source.marketAssetsPriced-1}};
 let finish!:(response:Response)=>void;
 vi.stubGlobal('fetch',vi.fn(async(path:unknown)=>path==='/receiz-public-capitalization.json'?new Promise<Response>(resolve=>{finish=resolve;}):Response.json(sourceFile)));
 const {PublicAssetDetail}=await import('../src/features/market/PublicAssetDetail');const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<PublicAssetDetail item={{...item,livePulseSeed:undefined}}/>));expect(host.querySelectorAll('.periods button')).toHaveLength(6);await act(async()=>finish(Response.json(old)));expect(host.querySelectorAll('.periods button')).toHaveLength(6);}finally{act(()=>root.unmount());}
});
it('coalesces discovery, object and overview reads of the same public endpoint',async()=>{
 let finish!:(response:Response)=>void;const fetch=vi.fn(()=>new Promise<Response>(resolve=>{finish=resolve;}));vi.stubGlobal('fetch',fetch);
 const {readMarketDisplaySource,retainedMarketDisplaySource}=await import('../src/receiz/market-projection/display-source');
 const first=readMarketDisplaySource('/api/bank/public-market/capitalization'),second=readMarketDisplaySource('/api/bank/public-market/capitalization');
 expect(first).toBe(second);finish(Response.json(sourceFile));await Promise.all([first,second]);expect(fetch).toHaveBeenCalledTimes(1);expect(retainedMarketDisplaySource()?.valueRows.some(row=>row.marketItem?.id===item.id)).toBe(true);
});

it('opens the asset with a carried purchase action in the first frame and keeps full media behind checkout',async()=>{
 const originalId='imported-'+'e'.repeat(64);
 const transport={ok:true,transport:{publicOriginals:[{id:'profile:artist:'+originalId,receizId:originalId,title:'Paid Original',canonicalHref:'https://receiz.com/artist/verified/'+originalId,profileOriginal:{originalOffer:{amountCents:450,locked:true},mediaKind:'image',media:{originalDownloadSrc:'https://receiz.com/api/profile/originals/download?receizId='+originalId+'&kind=original',originalDownloadSha256Hex:'b'.repeat(64)}}}]}};
 const selected=structuredClone(parsePublicMarket(transport).items[0]!);
 const fetch=vi.fn().mockRejectedValue(Error('offline'));vi.stubGlobal('fetch',fetch);
 const {PublicAssetDetail}=await import('../src/features/market/PublicAssetDetail'),host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<PublicAssetDetail item={selected} standalone readOnly/>));
  expect(host.querySelector('button.asset-original-checkout')?.getAttribute('aria-haspopup')).toBe('dialog');
  expect(host.querySelector('a.asset-original-checkout')).toBeNull();
  expect(host.querySelector('.asset-original-checkout')?.textContent).toContain('Unlock Original');
  expect(host.querySelector('.asset-original-checkout')?.textContent).toContain('$4.50');
  expect(host.querySelector('.proof-media')).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  await act(async()=>root.render(<PublicAssetDetail item={{...selected,originalOffer:{...selected.originalOffer!,locked:false}}} readOnly/>));
  expect(host.querySelector('.asset-original-checkout')?.textContent).toContain('Purchase Original');
  expect(host.querySelector('.proof-media')).not.toBeNull();
 }finally{act(()=>root.unmount());}
});
