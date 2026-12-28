// Verification memo mechanics only. The mocked canonical reader cannot qualify
// these synthetic bytes as a real public Ledger source.
import {afterEach,expect,it,vi} from 'vitest';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
const f=vi.hoisted(()=>({inspect:vi.fn(),held:vi.fn()}));
vi.mock('../src/receiz/public-ledger-proof',()=>({inspectPublicLedgerFile:f.inspect,heldPublicLedgerFile:f.held}));
import {readRetainedPublicLedger,retainPublicLedgerReview} from '../src/receiz/public-ledger-retention';
afterEach(()=>vi.unstubAllGlobals());
it('singleflights exact retained bytes while verification is pending and never reuses a changed original',async()=>{
 let held={bytes:new Uint8Array([4,5,6]),filename:'retained.receiz'};
 vi.stubGlobal('indexedDB',{open:()=>{
  const request:Record<string,unknown>={};queueMicrotask(()=>{request.result={close(){},transaction:()=>({objectStore:()=>({get:()=>{
   const read:Record<string,unknown>={};queueMicrotask(()=>{read.result=structuredClone(held);(read.onsuccess as ()=>void)?.();});return read;
  }})})};(request.onsuccess as ()=>void)?.();});return request;
 }});
 let finish!:(value:object)=>void;f.inspect.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const first=readRetainedPublicLedger(),second=readRetainedPublicLedger();await vi.waitFor(()=>expect(f.inspect).toHaveBeenCalledOnce());
 const review={kind:'ledger'};finish(review);expect(await first).toBe(review);expect(await second).toBe(review);
 expect(await readRetainedPublicLedger()).toBe(review);expect(f.inspect).toHaveBeenCalledOnce();
 held={...held,bytes:new Uint8Array([4,5,7])};f.inspect.mockRejectedValueOnce(Error('INVALID_ORIGINAL'));
 await expect(readRetainedPublicLedger()).rejects.toThrow('INVALID_ORIGINAL');
 f.inspect.mockResolvedValueOnce(review);expect(await readRetainedPublicLedger()).toBe(review);expect(f.inspect).toHaveBeenCalledTimes(3);
});

it('writes one Original per extension and cold opens its bound reference without external reads',async()=>{
 vi.stubGlobal('indexedDB',new IDBFactory());
 const fetch=vi.fn(()=>{throw Error('offline');});vi.stubGlobal('fetch',fetch);
 const put=vi.spyOn(IDBObjectStore.prototype,'put');
 const ledgerId='b'.repeat(64),key='ledger:'+ledgerId;
 const review=(length:number)=>({snapshot:{ledgerId,sourceHistory:['a','b'].slice(0,length),records:[],kaiUpulse:String(length)}} as unknown as Parameters<typeof retainPublicLedgerReview>[0]);
 const first=review(1),next=review(2);
 const bytes=(version:number)=>({bytes:new Uint8Array([8,version]),filename:'original.receiz'});
 f.held.mockImplementation(value=>bytes(value===first?1:2));
 try{
  await retainPublicLedgerReview(first);
  expect(put.mock.calls).toEqual([[bytes(1),key],[key,'latest']]);
  expect(await retainPublicLedgerReview(first)).toBe(first);
  expect(put).toHaveBeenCalledTimes(2);
  await retainPublicLedgerReview(next);
  expect(put.mock.calls.slice(2)).toEqual([[bytes(2),key],[key,'latest']]);
  expect(await retainPublicLedgerReview(first)).toBe(next);
  expect(put).toHaveBeenCalledTimes(4);
  vi.resetModules();f.inspect.mockClear().mockResolvedValueOnce(next);
  const cold=await import('../src/receiz/public-ledger-retention');
  expect(await cold.readRetainedPublicLedger()).toBe(next);
  expect(await cold.readRetainedPublicLedger()).toBe(next);
  expect(f.inspect).toHaveBeenCalledTimes(1);expect(f.inspect.mock.calls[0][0].bytes).toEqual(bytes(2).bytes);
  expect(fetch).not.toHaveBeenCalled();
  vi.resetModules();f.inspect.mockResolvedValueOnce({snapshot:{ledgerId:'a'.repeat(64)}});
  await expect((await import('../src/receiz/public-ledger-retention')).readRetainedPublicLedger()).rejects.toThrow('IDENTITY_MISMATCH');
 }finally{put.mockRestore();}
});
