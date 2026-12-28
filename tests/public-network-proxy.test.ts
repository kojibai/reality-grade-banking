import { expect, it, vi } from 'vitest';
import { readSharedPublicSource, parsePublicNetworkRequest } from '../server/public-network';
import {parsePublicNetworkPage} from '../src/receiz/public-network';
import {groupLedgerPaymentRecords} from '../src/receiz/ledger-payment-records';
import {createHash} from 'node:crypto';
const selectedRevision='a'.repeat(64);
const membership=(itemCount:number)=>({version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount,revision:selectedRevision});
const selectedHeaders={'x-receiz-public-material-revision':selectedRevision,etag:'"'+selectedRevision+'"'};

it('permits only the shared public source families and bounded cursors', () => {
  expect(parsePublicNetworkRequest('/api/bank/public-network?source=actions&cursor=42')).toEqual({ source: 'actions', cursor: '42' });
  expect(parsePublicNetworkRequest('/api/bank/public-network?source=wallet&url=https://evil.test')).toBeNull();
  expect(parsePublicNetworkRequest('/api/bank/public-network?source=private')).toBeNull();
  expect(parsePublicNetworkRequest('/api/bank/public-network?source=graph&cursor=42')).toBeNull();
  expect(parsePublicNetworkRequest('/api/bank/public-network?source=wallet&cursor=' + 'a'.repeat(2049))).toBeNull();
});
it('permits a bounded publication freshness hint only for the public proof collection',()=>{
 const digest='a'.repeat(64),path='/api/bank/public-network?source=proofs&afterPublication='+digest;
 expect(parsePublicNetworkRequest(path)).toEqual({source:'proofs',afterPublication:digest});
 for(const bad of [path+'&afterPublication='+digest,path.replace(digest,'invalid'),path.replace('source=proofs','source=wallet'),path+'&cursor=next'])expect(parsePublicNetworkRequest(bad)).toBeNull();
});
it('refreshes Ledger proofs past cached pre-publication membership through the existing native collection without private authority',async()=>{
 vi.resetModules();const {readSharedPublicSource:read}=await import('../server/public-network');
 const request=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ok:true,transport:{publicMembership:membership(0),publicOriginals:[]}},{headers:selectedHeaders})).mockResolvedValueOnce(Response.json({ok:true,transport:{publicMembership:membership(1),publicOriginals:[{id:'published-original',receizId:'published-original',title:'Published Original'}]}},{headers:selectedHeaders}));vi.stubGlobal('fetch',request);
 try{
  await read('proofs');
  const fresh=await read('proofs',undefined,'b'.repeat(64)) as {transport:{publicOriginals:{id:string}[]}};
  expect(fresh.transport.publicOriginals[0].id).toBe('published-original');
  expect(request).toHaveBeenCalledTimes(2);expect(String(request.mock.calls[1][0])).toBe('https://receiz.com/api/market/public-membership');expect(request.mock.calls[1][1]).toMatchObject({credentials:'omit',redirect:'error',cache:'no-store'});
  request.mockResolvedValueOnce(new Response(null,{status:304}));
  expect((await read('proofs'))).toEqual(fresh);expect(request).toHaveBeenCalledTimes(3);
 }finally{vi.unstubAllGlobals();}
});
it('joins each new public transfer to its exact execution using the existing single source response',async()=>{
 const transferId='7493d3ac-882e-4bc7-92e4-73d914580a30',alias='tx:'+createHash('sha256').update('wallet_public_ledger:transfer:'+transferId).digest('hex').slice(0,24);
 const action={id:'action',actionKind:'wallet.transfer.connect',transferId,amountUsdCents:'2700'};
 const request=vi.fn<typeof fetch>(async()=>Response.json({ok:true,actions:[action],nextCursor:null}));vi.stubGlobal('fetch',request);
 try{
  const raw=await readSharedPublicSource('actions');
  const movements=parsePublicNetworkPage('wallet',{ok:true,events:[{id:'movement',kind:'chat_transfer',transferId:alias,amountUsdCents:'2700'}]}).records;
  const actions=parsePublicNetworkPage('actions',raw).records;
  expect(groupLedgerPaymentRecords([...actions,...movements])).toEqual([{record:movements[0],executionRecords:actions}]);
  expect(actions[0].evidence.transferId).toBe(transferId);expect(request).toHaveBeenCalledOnce();
  expect(action).not.toHaveProperty('publicTransferId');
 }finally{vi.unstubAllGlobals();}
});
it('keeps background fresh SDK reads separate from pending ordinary readers without changing their transport',async()=>{
 vi.resetModules();const {readSharedPublicSource:read}=await import('../server/public-network');
 const waiting:Array<()=>void>=[],request=vi.fn<typeof fetch>((_url,_init)=>new Promise<Response>(resolve=>waiting.push(()=>resolve(Response.json({ok:true,events:[],nextCursor:null})))));vi.stubGlobal('fetch',request);
 try{
  const ordinary=read('wallet'),fresh=read('wallet',undefined,undefined,{fresh:true});
  await vi.waitFor(()=>expect(request).toHaveBeenCalledTimes(2));
  const normal=request.mock.calls.find(([,init])=>init?.cache!=='no-store')!,background=request.mock.calls.find(([,init])=>init?.cache==='no-store')!;
  expect(String(normal[0])).toBe(String(background[0]));expect(normal[1]).not.toHaveProperty('cache');expect(new Headers(normal[1]?.headers).get('cache-control')).toBeNull();
  expect(background[1]).toMatchObject({cache:'no-store',credentials:'omit',redirect:'error'});expect(new Headers(background[1]?.headers).get('cache-control')).toBe('no-cache');
  for(const [,init] of request.mock.calls){const headers=new Headers(init?.headers);expect(headers.has('authorization')).toBe(false);expect(headers.has('cookie')).toBe(false);}
  waiting.forEach(resolve=>resolve());await Promise.all([ordinary,fresh]);
 }finally{waiting.forEach(resolve=>resolve());vi.unstubAllGlobals();}
});

it('projects Ledger proofs from native complete membership without waiting for an older prepared collection',async()=>{
 vi.resetModules();const {readSharedPublicSource:read}=await import('../server/public-network');
 const raw={ok:true,transport:{publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:2,revision:'1693:21b129a474850ca4'},publicOriginals:[{id:'held',receizId:'held',title:'Held'},{id:'accepted-new',receizId:'accepted-new',title:'Accepted new Original'}]}};
 const fetcher=vi.fn<typeof fetch>(async input=>new URL(String(input)).searchParams.has('representation')?Response.json({ok:true,transport:{publicMembership:membership(0),publicOriginals:[]}},{headers:selectedHeaders}):Response.json(raw));vi.stubGlobal('fetch',fetcher);
 try{const result=await read('proofs');expect(parsePublicNetworkPage('proofs',result).records.map(row=>row.sourceId)).toEqual(['held','accepted-new']);expect(fetcher).toHaveBeenCalledOnce();expect(String(fetcher.mock.calls[0][0])).toBe('https://receiz.com/api/market/public-membership');}finally{vi.unstubAllGlobals();}
});

it('passes a bounded action sequence to the SDK without mixing callers or other sources',async()=>{
 const path='/api/bank/public-network?source=actions&afterSeq=52';
 expect(parsePublicNetworkRequest(path)).toEqual({source:'actions',afterSeq:'52'});
 for(const invalid of [path+'&afterSeq=53',path+'x',path+'000000000000000',path.replace('actions','wallet')])expect(parsePublicNetworkRequest(invalid)).toBeNull();
 const request=vi.fn<typeof fetch>(async()=>Response.json({ok:true,actions:[],nextCursor:null}));
 vi.stubGlobal('fetch',request);
 try{
  await Promise.all(['52','53','52'].map(afterSeq=>readSharedPublicSource('actions',undefined,undefined,{fresh:true,afterSeq})));
  expect(request.mock.calls.every(([url])=>new URL(String(url)).searchParams.get('rollup')==='0')).toBe(true);
  expect(request.mock.calls.map(([url])=>new URL(String(url)).searchParams.get('afterSeq')).sort()).toEqual(['52','53']);
 }finally{vi.unstubAllGlobals();}
});
