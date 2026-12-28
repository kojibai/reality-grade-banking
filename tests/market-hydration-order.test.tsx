// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import sourceFile from '../public/receiz-public-capitalization.json';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
beforeEach(()=>vi.resetModules()); // Each scenario represents a separate document/store lifetime.
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.clear(); });
const response = (pulse: number, add = 0) => ({ ok: true, json: async () => ({ ...sourceFile, marketCapProjection: { ...sourceFile.marketCapProjection, serverPulse: pulse, currentUsd: sourceFile.marketCapProjection.currentUsd + add } }) });
it('keeps the completed headline and chart together while retaining a newer source for its worker', async () => {
  const {useMarketCapitalization}=await import('../src/receiz/market-projection/useMarketCapitalization'),{retainedMarketDisplaySource}=await import('../src/receiz/market-projection/display-source');
  vi.useFakeTimers(); const pulse = sourceFile.marketCapProjection.serverPulse;
  const fetch = vi.fn().mockResolvedValueOnce(response(pulse)).mockResolvedValueOnce(response(pulse + 20)).mockResolvedValueOnce(response(pulse + 10)); vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('Worker', class { onmessage: unknown; postMessage() {} terminate() {} });
  let state!: ReturnType<typeof useMarketCapitalization>; const root = createRoot(document.createElement('div'));
  function Probe() { state = useMarketCapitalization('ALL', true); return null; }
  try {
    await act(async () => root.render(<Probe />)); const completed=state.source!;expect(state.points.at(-1)?.usdCents).toBe(String(Math.round(completed.currentUsd*100)));
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    expect(state.source).toBe(completed); expect(state.historyUpdating).toBe(true);expect(retainedMarketDisplaySource()?.serverPulse).toBe(pulse+20);
  } finally { act(() => root.unmount()); }
});
it('keeps a same-pulse revised public source visibly retained until its complete curve arrives', async () => {
  const {useMarketCapitalization}=await import('../src/receiz/market-projection/useMarketCapitalization');
  const pulse = sourceFile.marketCapProjection.serverPulse;
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(response(pulse)).mockResolvedValueOnce(response(pulse, 100)));
  vi.stubGlobal('Worker', class { onmessage: unknown; postMessage() {} terminate() {} });
  let state!: ReturnType<typeof useMarketCapitalization>; const root = createRoot(document.createElement('div'));
  function Probe() { state = useMarketCapitalization('ALL', true); return null; }
  try { await act(async () => root.render(<Probe />)); expect(state.historyUpdating).toBe(true);expect(state.points.at(-1)?.usdCents).toBe(String(Math.round(state.source!.currentUsd*100))); }
  finally { act(() => root.unmount()); }
});
it('prices Analytics from the held Market pulse, advancing once per displayed pulse with external reads unavailable',async()=>{
  const prepare=vi.fn().mockRejectedValue(Error('offline'));
  vi.doMock('../node_modules/@receiz/sdk/dist/v124Kai.js',async importOriginal=>({
    ...await importOriginal<typeof import('../node_modules/@receiz/sdk/dist/v124Kai.js')>(),prepareReceizKai:prepare,
  }));
  const {useMarketCapitalization,shippedMarketHistory}=await import('../src/receiz/market-projection/useMarketCapitalization');
  const {publishMarketDisplaySource}=await import('../src/receiz/market-projection/display-source');
  const {parseMarketCapSource}=await import('../src/receiz/market-projection/source');
  const kai=await import('../src/receiz/display-kai');
  const head=shippedMarketHistory().summary.serverPulse+70000;
  let elapsed=0,observed:bigint|undefined;
  vi.useFakeTimers();
  vi.spyOn(performance,'now').mockImplementation(()=>elapsed);
  vi.spyOn(kai,'observedKaiMicro').mockImplementation(()=>observed);
  publishMarketDisplaySource({...parseMarketCapSource(sourceFile),serverPulse:head});
  const fetch=vi.fn().mockRejectedValue(Error('offline'));vi.stubGlobal('fetch',fetch);
  vi.stubGlobal('Worker',undefined);
  const root=createRoot(document.createElement('div')),seen:number[]=[];
  function Probe({floor,active}:{floor:number;active:boolean}){
    const {pulse}=useMarketCapitalization('ALL',active,null,active,undefined,floor);
    if(seen.at(-1)!==pulse)seen.push(pulse);
    return null;
  }
  const render=(floor:number,active=true)=>act(async()=>root.render(<Probe floor={floor} active={active}/>));
  const tick=(ms:number)=>act(async()=>{elapsed+=ms;await vi.advanceTimersByTimeAsync(ms);});
  try{
    await render(head);await render(head);await tick(1000);
    expect(seen).toEqual([head]);
    await tick(5000);expect(seen).toEqual([head,head+1]);
    await render(head+5);expect(seen.at(-1)).toBe(head+5);
    observed=BigInt(head+20)*1_000_000n;
    await tick(1000);expect(seen.at(-1)).toBe(head+20);
    await render(head);await tick(1000);
    expect(seen).toEqual([head,head+1,head+5,head+20]);
    expect(prepare).toHaveBeenCalledOnce();expect(fetch).not.toHaveBeenCalled();
    await render(head,false);await tick(10000);
    expect(seen.at(-1)).toBe(head+20);
  }finally{act(()=>root.unmount());vi.restoreAllMocks();vi.doUnmock('../node_modules/@receiz/sdk/dist/v124Kai.js');}
});

it('advances a held Market captured ahead of a stationary observation, then follows a newer Kai reading without a reload',async()=>{
  vi.useFakeTimers();
  let elapsed=0;
  vi.spyOn(performance,'now').mockImplementation(()=>elapsed);
  const kai=await import('../src/receiz/display-kai');
  const {parseMarketCapSource}=await import('../src/receiz/market-projection/source');
  const {publishMarketDisplaySource}=await import('../src/receiz/market-projection/display-source');
  const {usePublicMarket}=await import('../src/receiz/usePublicMarket');
  const source=parseMarketCapSource(sourceFile),head=source.serverPulse+70000;
  let observed=BigInt(head-100)*1_000_000n;
  vi.spyOn(kai,'observedKaiMicro').mockImplementation(()=>observed);
  publishMarketDisplaySource({...source,serverPulse:head});
  const fetch=vi.fn().mockRejectedValue(Error('offline'));vi.stubGlobal('fetch',fetch);
  const root=createRoot(document.createElement('div'));
  let pulse=0;
  function Probe(){pulse=usePublicMarket(true,true).pulse;return null;}
  try{
    await act(async()=>root.render(<Probe/>));
    expect(pulse).toBe(head);
    const reads=fetch.mock.calls.length;
    await act(async()=>{elapsed=6000;await vi.advanceTimersByTimeAsync(6000);});
    expect(pulse).toBe(head+1);
    observed=BigInt(head+25)*1_000_000n;
    await act(async()=>window.dispatchEvent(new Event('pageshow')));
    expect(pulse).toBe(head+25);
    expect(fetch.mock.calls.length).toBe(reads);
  }finally{act(()=>root.unmount());vi.restoreAllMocks();}
});
