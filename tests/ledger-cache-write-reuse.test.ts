import {afterEach,expect,it,vi}from 'vitest';
const work=vi.hoisted(()=>({details:vi.fn()}));
vi.mock('../src/receiz/ledger-inspection',async original=>{const actual=await original<typeof import('../src/receiz/ledger-inspection')>();return {...actual,readLedgerDetails:vi.fn((v:unknown)=>{work.details();return actual.readLedgerDetails(v);})};});
import {savePublicNetworkCache,loadPublicNetworkCache,type PublicNetworkCache}from '../src/receiz/public-network-cache';
import {parsePublicNetworkPage}from '../src/receiz/public-network';
afterEach(()=>{vi.unstubAllGlobals();work.details.mockClear();});
function storage(){
 let value:unknown,fail=false;
 const db={open(){const request:Record<string,any>={};queueMicrotask(()=>{request.result={close(){},transaction(){let aborted=false;const tx:Record<string,any>={abort(){aborted=true;queueMicrotask(()=>tx.onabort?.());},objectStore(){return {get(){const read:Record<string,any>={};queueMicrotask(()=>{read.result=structuredClone(value);read.onsuccess?.();queueMicrotask(()=>{if(!aborted)fail?tx.onerror?.():tx.oncomplete?.();});});return read;},put(next:unknown){if(!fail)value=structuredClone(next);}};}};return tx;}};request.onsuccess?.();});return request;}};
 vi.stubGlobal('indexedDB',db);return {read:()=>structuredClone(value),foreign:(next:unknown)=>{value=structuredClone(next);},fail:(next:boolean)=>{fail=next;}};
}
const cache=(id:string):PublicNetworkCache=>({records:parsePublicNetworkPage('actions',{ok:true,actions:[{id,actionKind:'record'}]}).records,capturedAt:null,coverage:[]});
it('reuses this tab\'s successfully committed cache without sanitizing every retained row again',async()=>{
 storage();const first=cache('first'),next=cache('next');await savePublicNetworkCache(first);work.details.mockClear();
 expect(await savePublicNetworkCache(next)).toBe(true);expect(work.details).not.toHaveBeenCalled();
 expect((await loadPublicNetworkCache())?.records.map(r=>r.sourceId).sort()).toEqual(['first','next']);
});
it('reopens and merges another writer\'s changed cache instead of overwriting its additions',async()=>{
 const db=storage();await savePublicNetworkCache(cache('local'));
 const raw=db.read()as Record<string,unknown>,foreign=cache('foreign');db.foreign({...raw,...foreign,writeGeneration:'foreign-writer',schema:'receiz.bank.public-ledger-cache.v1',authority:'public-source-projection'});work.details.mockClear();
 expect(await savePublicNetworkCache(cache('next'))).toBe(true);expect(work.details).toHaveBeenCalled();
 expect((await loadPublicNetworkCache())?.records.map(r=>r.sourceId).sort()).toEqual(['foreign','next']);
});
it('recognizes legacy writers without a generation and still preserves their records',async()=>{
 const db=storage();await savePublicNetworkCache(cache('local'));
 db.foreign({...cache('legacy'),schema:'receiz.bank.public-ledger-cache.v1',authority:'public-source-projection'});work.details.mockClear();
 await savePublicNetworkCache(cache('next'));expect(work.details).toHaveBeenCalled();
 expect((await loadPublicNetworkCache())?.records.map(r=>r.sourceId).sort()).toEqual(['legacy','next']);
});
it('does not reuse an unsuccessful write as a durable predecessor',async()=>{
 const db=storage();await savePublicNetworkCache(cache('retained'));db.fail(true);
 expect(await savePublicNetworkCache(cache('failed'))).toBe(false);db.fail(false);await savePublicNetworkCache(cache('next'));
 expect((await loadPublicNetworkCache())?.records.map(r=>r.sourceId).sort()).toEqual(['next','retained']);
});
it('shares immutable recorded rows instead of cloning or allowing history to change in place',async()=>{
 storage();const first=cache('retained');await savePublicNetworkCache(first);
 expect(Object.isFrozen(first.records[0])).toBe(true);
 expect(()=>{first.records[0].title='Changed after durable retention';}).toThrow(TypeError);
 expect(()=>{first.records[0].details={privateKey:'not-carried'};}).toThrow(TypeError);
 await savePublicNetworkCache(cache('next'));
 const record=(await loadPublicNetworkCache())?.records.find(r=>r.sourceId==='retained');
 expect(record?.title).not.toBe('Changed after durable retention');expect(record?.details).not.toHaveProperty('privateKey');
});

it('skips only the same verified projection after its own durable write and detects replacement or loss',async()=>{
 const db=storage();
 const custody=vi.spyOn(await import('../src/receiz/public-ledger-proof'),'heldPublicLedgerFile')
  .mockReturnValue({bytes:new Uint8Array(),filename:'fixture',mimeType:'application/json'});
 try{
  const {savePublicLedgerDisplayCache}=await import('../src/receiz/public-network-cache');
  const review={snapshot:{records:[]}} as unknown as import('../src/receiz/public-ledger-proof').PublicLedgerFileReview;
  const empty={records:[],capturedAt:null,coverage:[]};
  db.fail(true);
  expect(await savePublicLedgerDisplayCache(review,empty)).toBe(false);
  expect(await loadPublicNetworkCache(review)).toBeNull();
  db.fail(false);
  expect(await savePublicLedgerDisplayCache(review,empty)).toBe(true);
  expect(await loadPublicNetworkCache(review)).toBe('unchanged');
  const normalized=await loadPublicNetworkCache();
  expect(normalized?.records).toEqual([]);
  expect(normalized?.coverage.length).toBeGreaterThan(0);
  expect(await loadPublicNetworkCache({...review})).toEqual(normalized);
  db.foreign({...db.read() as object,writeGeneration:'peer'});
  expect(await loadPublicNetworkCache(review)).toEqual(normalized);
  db.foreign(undefined);
  expect(await loadPublicNetworkCache(review)).toBeNull();
 }finally{custody.mockRestore();}
});

it('commits only changed display pages, reopens offline and refuses a corrupt continuation',async()=>{
 const {IDBFactory,IDBObjectStore}=await import('fake-indexeddb');
 vi.stubGlobal('indexedDB',new IDBFactory());
 const fetch=vi.fn(()=>{throw Error('offline');});vi.stubGlobal('fetch',fetch);
 const put=vi.spyOn(IDBObjectStore.prototype,'put'),get=vi.spyOn(IDBObjectStore.prototype,'get');
 const rows=(n:number,first=1)=>parsePublicNetworkPage('actions',{ok:true,actions:Array.from({length:n},(_,i)=>({id:String(first+i),seq:first+i,pulse:String(first+i),actionKind:'record'}))}).records;
 try{
  const first={records:rows(1024),capturedAt:null,coverage:[]};
  expect(await savePublicNetworkCache(first)).toBe(true);
  expect(put).toHaveBeenCalledTimes(3);
  const prior=put.mock.calls[2][0];
  expect(prior.pages).toHaveLength(2);
  put.mockClear();get.mockClear();
  expect(await savePublicNetworkCache(first)).toBe(true);
  expect(put).not.toHaveBeenCalled();expect(get.mock.calls).toEqual([['network']]);
  get.mockClear();
  expect(await savePublicNetworkCache({...first,records:rows(1,1025)})).toBe(true);
  expect(get.mock.calls).toEqual([['network']]);expect(put).toHaveBeenCalledTimes(2);
  const next=put.mock.calls[1][0];
  expect(next.pages.slice(0,2)).toEqual(prior.pages);expect(next.root).not.toBe(prior.root);
  expect(JSON.parse(put.mock.calls[0][0]).records).toHaveLength(1);
  vi.resetModules();
  const cold=await import('../src/receiz/public-network-cache');
  const opened=await cold.loadPublicNetworkCache();
  expect(opened?.records.map(row=>row.sourceId)).toEqual(rows(1025).map(row=>row.sourceId));
  expect(fetch).not.toHaveBeenCalled();
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const request=indexedDB.open('receiz-bank-public-projections');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  const tx=db.transaction('public','readwrite');tx.objectStore('public').put('changed','network:'+next.pages[0]);
  await new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();
  expect(await cold.loadPublicNetworkCache()).toBeNull();
  expect(await cold.savePublicNetworkCache({...first,records:rows(1,1026)})).toBe(false);
 }finally{put.mockRestore();get.mockRestore();}
});
