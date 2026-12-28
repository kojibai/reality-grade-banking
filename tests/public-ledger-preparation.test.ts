import {gzipSync,gunzipSync} from 'node:zlib';
import {expect,it,vi} from 'vitest';
import {preparePublicLedgerDisplay,type PublicLedgerHeads} from '../server/public-ledger-preparation';
import {parsePublicNetworkCache} from '../src/receiz/public-network-cache';
const record=(source:string,id:string)=>({id:source+':'+id,sourceId:id,source,kind:'recorded',title:id,detail:'Existing public evidence',time:null,actor:null,pulse:'100',kaiUpulse:null,amountUsdCents:null,sourceUrl:null,evidence:{},authority:'public-source-projection'});
const retained={schema:'receiz.bank.public-ledger-cache.v1',authority:'public-source-projection',records:[record('actions','action-old'),record('wallet','wallet-old'),record('graph','graph-old'),record('proofs','proof-old')],capturedAt:'2026-11-03T12:00:00Z',inspectionVersion:4,coverage:['actions','wallet','graph','proofs'].map(source=>({source,complete:true}))};
const encoded=()=>gzipSync(JSON.stringify(retained)).toString('base64url');
const heads:PublicLedgerHeads={actions:{count:'2',lastSeq:'2'},wallet:{count:'2',lastKaiUpulse:'200000000'},graph:{count:'1',revision:'graph-current'}};
function reader(){return vi.fn(async(source:string,cursor?:string)=>{
 if(source==='actions')return cursor?{ok:true,source,actions:[{id:'action-old',kind:'recorded',summary:'action-old',pulse:'100'}],nextCursor:'unneeded-older',rollup:{count:2,lastSeq:2}}:{ok:true,source,actions:[{id:'action-new',kind:'recorded',summary:'action-new',pulse:'200'}],nextCursor:'next-actions',rollup:{count:2,lastSeq:2}};
 if(source==='wallet')return {ok:true,source,events:[{id:'wallet-new',kind:'recorded',summary:'wallet-new',pulse:'200'},{id:'wallet-old',kind:'recorded',summary:'wallet-old',pulse:'100'}],nextCursor:'unneeded-wallet-history',rollup:{totalLedgerEntries:'2',lastEntryKaiUpulse:'200000000'}};
 return {ok:true,source,ledgerRows:[{id:'graph-old',kind:'recorded',summary:'graph-old',pulse:'100'}],nextCursor:null};
 });}
it('reads only new public pages through a held anchor, retains history, and excludes proof membership from the financial cache',async()=>{
 const read=reader(),result=await preparePublicLedgerDisplay({retainedGzipB64u:encoded(),currentHeads:heads,read,now:()=> '2026-11-04T12:00:00Z'}),cache=parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(result.ledgerCacheGzipB64u,'base64url')).toString()));
 expect(read.mock.calls).toEqual(expect.arrayContaining([['actions',undefined],['actions','next-actions'],['wallet',undefined],['graph']]));expect(read).toHaveBeenCalledTimes(4);expect(cache.records.map(row=>row.id).sort()).toEqual(['actions:action-new','actions:action-old','graph:graph-old','wallet:wallet-new','wallet:wallet-old']);expect(result.diagnostics.historicalRowsRemoved).toBe(0);expect(result.diagnostics.added).toEqual({actions:1,wallet:1,graph:0});expect(cache.inspectionVersion).toBe(4);
 const noRead=vi.fn(async()=>{throw Error('ALREADY_HELD');});expect(await preparePublicLedgerDisplay({previous:result,currentHeads:result.heads,read:noRead})).toBe(result);expect(noRead).not.toHaveBeenCalled();
});
it('refuses an incomplete, repeated or cached older public head instead of declaring saved HTML current',async()=>{
 const read=reader();await expect(preparePublicLedgerDisplay({retainedGzipB64u:encoded(),currentHeads:{...heads,actions:{count:'3',lastSeq:'3'}},read})).rejects.toThrow('PUBLIC_LEDGER_HEAD_PENDING');
 await expect(preparePublicLedgerDisplay({retainedGzipB64u:encoded(),read:async source=>source==='graph'?{ok:true,source,ledgerRows:[],nextCursor:null}:({ok:true,source,...source==='actions'?{actions:[]}:{events:[]},nextCursor:'repeated',rollup:{count:2,lastSeq:2,totalLedgerEntries:'2'}})})).rejects.toThrow('PUBLIC_LEDGER_PREPARATION_CURSOR');
});
it('honors a complete current graph withdrawal without changing immutable action/wallet history',async()=>{
 const normal=reader(),result=await preparePublicLedgerDisplay({retainedGzipB64u:encoded(),read:(source,cursor)=>source==='graph'?Promise.resolve({ok:true,source,ledgerRows:[],nextCursor:null}):normal(source,cursor)}),cache=parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(result.ledgerCacheGzipB64u,'base64url')).toString()));expect(cache.records.some(row=>row.source==='graph')).toBe(false);expect(cache.records.some(row=>row.id==='wallet:wallet-old')).toBe(true);expect(result.diagnostics.withdrawnGraphRows).toBe(1);
});
it('does not let a legacy complete flag hide missing public rows behind a held wallet anchor',async()=>{
 const normal=reader(),read=vi.fn(async(source:'actions'|'wallet'|'graph'|'proofs',cursor?:string)=>source==='wallet'?(cursor?{ok:true,source,events:[{id:'backfilled',kind:'recorded',summary:'backfilled',pulse:'50'}],nextCursor:null,rollup:{totalLedgerEntries:'3',lastEntryKaiUpulse:'200000000'}}:{ok:true,source,events:[{id:'wallet-new',kind:'recorded',summary:'wallet-new',pulse:'200'},{id:'wallet-old',kind:'recorded',summary:'wallet-old',pulse:'100'}],nextCursor:'wallet-older-family',rollup:{totalLedgerEntries:'3',lastEntryKaiUpulse:'200000000'}}):normal(source,cursor));
 const result=await preparePublicLedgerDisplay({retainedGzipB64u:encoded(),read});expect(result.diagnostics.counts.wallet).toBe(3);expect(result.diagnostics.pages.wallet).toBe(2);expect(read.mock.calls).toContainEqual(['wallet','wallet-older-family']);
});
it('uses fresh fixed public SDK transports for background preparation and keeps the captured-head lower bound',async()=>{
 const normal=reader(),request=vi.fn<typeof fetch>(async input=>{
  const url=new URL(String(input)),source=url.pathname==='/api/wallet/ledger/public'?'wallet':url.pathname==='/api/ledger/actions/public'?'actions':'graph';
  return Response.json(await normal(source,url.searchParams.get('cursor')??undefined));
 });vi.stubGlobal('fetch',request);
 try{
  const result=await preparePublicLedgerDisplay({retainedGzipB64u:encoded(),currentHeads:heads});expect(result.diagnostics.counts.wallet).toBe(2);expect(request).toHaveBeenCalledTimes(4);
  for(const [,init] of request.mock.calls){expect(init).toMatchObject({cache:'no-store',credentials:'omit',redirect:'error'});expect(new Headers(init?.headers).get('cache-control')).toBe('no-cache');}
  await expect(preparePublicLedgerDisplay({retainedGzipB64u:encoded(),currentHeads:{...heads,wallet:{count:'3',lastKaiUpulse:'300000000'}}})).rejects.toThrow('PUBLIC_LEDGER_HEAD_PENDING');
 }finally{vi.unstubAllGlobals();}
});

it('anchors later Wallet appends against a complete public prefix even when the global rollup counts other entries',async()=>{
 const normal=reader(),first=await preparePublicLedgerDisplay({retainedGzipB64u:encoded(),read:async(source,cursor)=>{
  if(source!=='wallet')return normal(source,cursor);
  return {ok:true,events:cursor?[{id:'historic',summary:'Exact historical payment',amountUsdCents:'995'}]:[{id:'wallet-old'}],nextCursor:cursor?null:'older',rollup:{totalLedgerEntries:'90',lastEntryKaiUpulse:'900'}};
 }});
 const nextHeads={actions:first.heads.actions,wallet:{count:'92',lastKaiUpulse:'999'}};
 const incremental=vi.fn(async(source:string,cursor?:string)=>{
  if(source==='graph')return normal(source);
  if(source!=='wallet'||cursor)throw Error('Unexpected source read');
  return {ok:true,events:[{id:'latest'},{id:'historic'}],nextCursor:'older',rollup:{totalLedgerEntries:'92',lastEntryKaiUpulse:'999'}};
 });
 const result=await preparePublicLedgerDisplay({previous:first,currentHeads:nextHeads,read:incremental});
 expect(incremental.mock.calls).toEqual([['wallet',undefined],['graph']]);
 const cache=parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(result.ledgerCacheGzipB64u,'base64url')).toString()));
 expect(cache.records.find(row=>row.id==='wallet:historic')).toMatchObject({title:'Exact historical payment',amountUsdCents:'995'});
 expect(result.diagnostics.pages).toEqual({actions:0,wallet:1,graph:1});
 const unavailable=vi.fn(async()=>{throw Error('Offline');});
 expect(await preparePublicLedgerDisplay({previous:result,currentHeads:{wallet:nextHeads.wallet,actions:nextHeads.actions},read:unavailable})).toBe(result);
 expect(unavailable).not.toHaveBeenCalled();
});

it('accepts the SDK empty Action sequence only with zero rows, count and a completed cursor',async()=>{
 const other=reader();
 const prepare=(actions:unknown[],count:number,nextCursor:string|null)=>preparePublicLedgerDisplay({retainedGzipB64u:encoded(),read:async(source,cursor)=>source==='actions'?{ok:true,actions,nextCursor,rollup:{count,lastSeq:null}}:other(source,cursor)});
 expect((await prepare([],0,null)).heads.actions).toEqual({count:'0',lastSeq:'0'});
 for(const args of [[[],1,null],[[{id:'nonempty'}],0,null],[[],0,'more']] as const)await expect(prepare([...args[0]],args[1],args[2])).rejects.toThrow('PUBLIC_LEDGER_HEAD_REQUIRED');
});

const hash=(n:number)=>n.toString(16).padStart(64,'0');
const action=(seq:number)=>({id:'act-'+seq,seq,kind:'recorded',pulse:String(seq),entryHash:hash(seq),prevHash:hash(seq-1)});
const preparedAction=(n:number)=>({...record('actions','act-'+n),pulse:String(n),details:{seq:n},evidence:{entryHash:hash(n),prevHash:hash(n-1)}});
it('uses only the shipped Action segment linking a fresh SDK page to the selected prefix; competing branches use the cursor',async()=>{
 const selected={...retained,records:[preparedAction(1),record('wallet','wallet-old')]};
 const archive={...retained,records:[preparedAction(1),preparedAction(2),preparedAction(90),record('wallet','foreign'),record('graph','foreign')]};
 const normal=reader(),captured={actions:{count:'3',lastSeq:'3',entryHash:hash(3)},wallet:heads.wallet};
 for(const available of [true,false]){
  const readActionArchive=vi.fn(async()=>gzipSync(JSON.stringify(available?archive:{...archive,records:[preparedAction(55)]})).toString('base64url'));
  const read=vi.fn(async(source:string,cursor?:string)=>source==='actions'?{ok:true,actions:cursor?[action(2),action(1)]:[action(3)],nextCursor:cursor?null:'earlier',rollup:{count:3,lastSeq:cursor?2:3}}:normal(source,cursor));
  const result=await preparePublicLedgerDisplay({retainedGzipB64u:gzipSync(JSON.stringify(selected)).toString('base64url'),currentHeads:captured,readActionArchive,read});
  expect(readActionArchive).toHaveBeenCalledOnce();expect(result.diagnostics.pages.actions).toBe(available?1:2);
  const cache=parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(result.ledgerCacheGzipB64u,'base64url')).toString()));
  expect(cache.records.filter(row=>row.source==='actions').map(row=>row.id).sort()).toEqual(['actions:act-1','actions:act-2','actions:act-3']);
  expect(cache.records.some(row=>row.sourceId==='foreign')).toBe(false);
 }
});

it('qualifies captured and previous hashed Actions through a concurrent append and rejects a fork',async()=>{
 const normal=reader(),selected={...retained,records:[preparedAction(1),record('wallet','wallet-old')]};
 const retainedGzipB64u=gzipSync(JSON.stringify(selected)).toString('base64url');
 const feed=(hashAtTwo:string)=>async(source:string,cursor?:string)=>source==='actions'
  ?{ok:true,actions:cursor?[{...action(2),entryHash:hashAtTwo},action(1)]:[action(3)],nextCursor:cursor?null:'anchor',rollup:{count:3,lastSeq:cursor?2:3}}
  :normal(source,cursor);
 const currentHeads={actions:{count:'2',lastSeq:'2',entryHash:hash(2)},wallet:heads.wallet};
 const correct=await preparePublicLedgerDisplay({retainedGzipB64u,currentHeads,read:feed(hash(2))});
 expect(correct.heads.actions).toEqual({count:'3',lastSeq:'3',entryHash:hash(3)});
 await expect(preparePublicLedgerDisplay({retainedGzipB64u,currentHeads,read:feed(hash(9))})).rejects.toThrow('PUBLIC_LEDGER_HEAD_PENDING');
 await expect(preparePublicLedgerDisplay({previous:correct,currentHeads:{...correct.heads,actions:{...correct.heads.actions,entryHash:hash(8)}},read:normal})).rejects.toThrow('PUBLIC_LEDGER_HEAD_PENDING');
});

it('repairs known currency entries behind the normal action head using one exact action page',async()=>{
 const assetId=hash(200),unit={assetId,symbol:'CRED',priceUsdCentsPerUnit:'3',quantityMicro:'1000000'};
 const issue={...preparedAction(1),kind:'asset.issue-currency',details:{seq:1,assetId}};
 const buy={...preparedAction(2),kind:'asset.buy-currency',details:{seq:2,assetId}};
 const selected={...retained,records:[issue,buy,preparedAction(3),record('wallet','wallet-old')]};
 const normal=reader();
 const offline=vi.fn(async(source:string,cursor?:string)=>{
  if(source!=='actions')return normal(source,cursor);
  if(cursor)throw Error('Historical action page unavailable');
  return {ok:true,actions:[action(4),action(3)],nextCursor:'earlier',rollup:{count:4,lastSeq:4}};
 });
 const read=vi.fn(async(source:string,cursor?:string)=>{
  if(source!=='actions'||!cursor)return offline(source,cursor);
  expect(cursor).toBe('3');
  return {ok:true,actions:[
   {...action(2),kind:buy.kind,assetId,currency:{...unit,tradeUsdCents:'3'}},
   {...action(1),kind:issue.kind,assetId,currency:unit},
  ],nextCursor:null};
 });
 const retainedGzipB64u=gzipSync(JSON.stringify(selected)).toString('base64url');
 const prepare=(feed:typeof read)=>preparePublicLedgerDisplay({retainedGzipB64u,read:feed});
 const open=(result:Awaited<ReturnType<typeof prepare>>)=>parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(result.ledgerCacheGzipB64u,'base64url')).toString())).records;
 const result=await prepare(read),records=open(result);
 expect(read.mock.calls.filter(([source])=>source==='actions')).toEqual([['actions',undefined],['actions','3']]);
 expect(records.filter(row=>row.source==='actions')).toHaveLength(4);
 expect(records.find(row=>row.id===issue.id)?.details?.currency).toEqual(unit);
 expect(records.find(row=>row.id===buy.id)?.details?.currency).toEqual({...unit,tradeUsdCents:'3'});
 expect(result.diagnostics.historicalRowsRemoved).toBe(0);
 const unavailable=await prepare(offline);
 expect(open(unavailable).some(row=>row.id==='actions:act-4')).toBe(true);
 expect(open(unavailable).find(row=>row.id===buy.id)?.details?.currency).toBeUndefined();
});

it('repairs a legacy score once from the same local proof without importing withdrawn graph rows or polling unchanged heads',async()=>{
 const score={...record('graph','sports-score-1'),kind:'sports-event',pulse:null,details:{fundingOrigin:{source:'/game/sports/economy · c00d99c55456'}}};
 const packet=(rows:unknown[])=>gzipSync(JSON.stringify({...retained,records:[...retained.records.slice(0,2),...rows]})).toString('base64url');
 const previous={schema:'bank.public-ledger.preparation.v1' as const,financialOnly:true as const,ledgerCacheGzipB64u:packet([score]),heads,
   diagnostics:{recordCount:3,counts:{},pages:{},added:{},withdrawnGraphRows:0,historicalRowsRemoved:0 as const,capturedAt:retained.capturedAt}};
 const at=Date.parse('2026-06-23T20:01:03.454Z');
 const readActionArchive=vi.fn(async()=>packet([{...score,details:{...score.details,scoreObservedAt:at}},record('graph','withdrawn')]));
 const read=vi.fn(async()=>{throw Error('no network')});
 const result=await preparePublicLedgerDisplay({previous,currentHeads:{...heads,graph:undefined},readActionArchive,read});
 expect(result.diagnostics.capturedAt).toBe(retained.capturedAt);
 expect(result.heads).toEqual(heads);
 const snapshot=parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(result.ledgerCacheGzipB64u,'base64url')).toString()));
 const graph=snapshot.records.filter(row=>row.source==='graph');
 expect(graph).toHaveLength(1);
 expect(graph[0]).toMatchObject({sourceId:score.sourceId,details:{scoreObservedAt:at},time:null,pulse:null,kaiUpulse:null});
 expect(await preparePublicLedgerDisplay({previous:result,currentHeads:heads,readActionArchive,read})).toBe(result);
 expect(readActionArchive).toHaveBeenCalledOnce();
 expect(read).not.toHaveBeenCalled();
});

it('upgrades a held slot date to the same pack’s recorded time once without manufacturing a Kai coordinate',async()=>{
 const at=Date.parse('2026-06-20T20:01:03.454Z');
 const collectibleId='rsc_'+'a'.repeat(16),claimHash='b'.repeat(64);
 const pack={...record('graph','sports-card-pack-'+collectibleId+'-'+claimHash+':'+'c'.repeat(24)),kind:'card-pack',pulse:null,valueOperands:{collectibleId,claimHash}};
 const packet=(details:Record<string,number>)=>gzipSync(JSON.stringify({...retained,records:[...retained.records.slice(0,2),{...pack,details}]})).toString('base64url');
 const previous={schema:'bank.public-ledger.preparation.v1' as const,financialOnly:true as const,ledgerCacheGzipB64u:packet({cardIssuedAt:at+7}),heads,
   diagnostics:{graphDisplayDates:true as const,recordCount:3,counts:{},pages:{},added:{},withdrawnGraphRows:0,historicalRowsRemoved:0 as const,capturedAt:retained.capturedAt}};
 const readActionArchive=vi.fn(async()=>packet({packRecordedAt:at}));
 const read=vi.fn(async()=>{throw Error('no network')});
 const result=await preparePublicLedgerDisplay({previous,currentHeads:heads,readActionArchive,read});
 const snapshot=parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(result.ledgerCacheGzipB64u,'base64url')).toString()));
 const row=snapshot.records.find(r=>r.id===pack.id);
 expect(row).toMatchObject({details:{packRecordedAt:at},time:null,pulse:null,kaiUpulse:null});
 expect(row?.details?.cardIssuedAt).toBeUndefined();
 expect(await preparePublicLedgerDisplay({previous:result,currentHeads:heads,readActionArchive,read})).toBe(result);
 expect(readActionArchive).toHaveBeenCalledOnce();
 expect(read).not.toHaveBeenCalled();
});

it('restores an exact historical transfer once from the shipped archive with unchanged heads and no calls',async()=>{
 const assetId=hash(302),currency={assetId,symbol:'FIELD',priceUsdCentsPerUnit:'25',quantityMicro:'2000000'};
 const send={...preparedAction(1),kind:'asset.send-ownership',details:{seq:1,assetId}};
 const packet=(rows:unknown[])=>gzipSync(JSON.stringify({...retained,records:rows})).toString('base64url');
 const previous={schema:'bank.public-ledger.preparation.v1' as const,financialOnly:true as const,heads,
  ledgerCacheGzipB64u:packet([send]),diagnostics:{graphDisplayDates:2 as const,recordCount:1,counts:{},pages:{},added:{},
   withdrawnGraphRows:0,historicalRowsRemoved:0 as const,capturedAt:retained.capturedAt}};
 const read=vi.fn(async()=>{throw Error('offline')});
 const readActionArchive=vi.fn(async()=>packet([{...send,details:{...send.details,currency}},preparedAction(2)]));
 const result=await preparePublicLedgerDisplay({previous,currentHeads:heads,readActionArchive,read});
 const decode=(input:typeof result)=>parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(input.ledgerCacheGzipB64u,'base64url')).toString()));
 expect(decode(result).records).toMatchObject([{id:send.id,details:{currency},evidence:send.evidence}]);
 expect(decode(result).capturedAt).toBe(retained.capturedAt);
 expect(await preparePublicLedgerDisplay({previous:result,currentHeads:heads,readActionArchive,read})).toBe(result);
 expect(readActionArchive).toHaveBeenCalledOnce();
 expect(read).not.toHaveBeenCalled();
 expect(await preparePublicLedgerDisplay({previous,currentHeads:heads,readActionArchive:async()=>{throw Error('offline')},read})).toBe(previous);
 const mismatch=await preparePublicLedgerDisplay({previous,currentHeads:heads,readActionArchive:async()=>packet([
   {...send,details:{...send.details,currency},evidence:{entryHash:hash(999)}}]),read});
 expect(decode(mismatch).records[0].details?.currency).toBeUndefined();
});

it('keeps new transfer terms through a later partial page and offline reopen with no secondary requests',async()=>{
 const assetId=hash(304),terms={assetId,symbol:'JET',priceUsdCentsPerUnit:'5'};
 const currency={...terms,quantityMicro:'3750000'};
 const send={...action(2),kind:'asset.send-ownership',assetId,currency};
 const normal=reader();
 const read=vi.fn(async(source:string,cursor?:string)=>source==='actions'
  ?{ok:true,actions:[send,action(1)],nextCursor:null,rollup:{count:2,lastSeq:2}}:normal(source,cursor));
 const retainedGzipB64u=gzipSync(JSON.stringify({...retained,records:[preparedAction(1),record('wallet','wallet-old')]})).toString('base64url');
 const first=await preparePublicLedgerDisplay({retainedGzipB64u,currentHeads:heads,read});
 expect(first.diagnostics.pages.actions).toBe(1);
 const refresh=vi.fn(async()=>({ok:true,actions:[action(3),{...send,currency:terms}],nextCursor:null,rollup:{count:3,lastSeq:3}}));
 const next=await preparePublicLedgerDisplay({previous:first,currentHeads:{...heads,actions:{count:'3',lastSeq:'3',entryHash:hash(3)}},read:refresh});
 expect(refresh.mock.calls).toEqual([['actions',undefined]]);
 const offline=vi.fn(async()=>{throw Error('offline')});
 const restored=await preparePublicLedgerDisplay({previous:next,currentHeads:next.heads,read:offline,readActionArchive:offline});
 expect(offline).not.toHaveBeenCalled();
 for(const packet of [first,restored]){
  const cache=parsePublicNetworkCache(JSON.parse(gunzipSync(Buffer.from(packet.ledgerCacheGzipB64u,'base64url')).toString()));
  expect(cache.records.filter(row=>row.sourceId===send.id)).toMatchObject([{details:{currency}}]);
 }
});

it('requests only the selected action window and its exact anchor across a billion-scale sequence boundary',async()=>{
 const start=1_000_000_000;
 const normal=reader();
 const prior=await preparePublicLedgerDisplay({retainedGzipB64u:gzipSync(JSON.stringify({...retained,records:[preparedAction(start),record('wallet','wallet-old')]})).toString('base64url'),
  currentHeads:{...heads,actions:{count:'1',lastSeq:String(start),entryHash:hash(start)}},
  read:async(source,cursor)=>source==='actions'?{ok:true,actions:[action(start)],nextCursor:null,rollup:{count:1,lastSeq:start}}:normal(source,cursor)});
 const currentHeads={...prior.heads,actions:{count:'3',lastSeq:String(start+2),entryHash:hash(start+2)}};
 const request=vi.fn<typeof fetch>(async()=>Response.json({ok:true,actions:[action(start+2),action(start+1),action(start)],nextCursor:null,rollup:null}));
 vi.stubGlobal('fetch',request);
 try{
  const next=await preparePublicLedgerDisplay({previous:prior,currentHeads});
  expect(next.diagnostics.added.actions).toBe(2);
  expect(await preparePublicLedgerDisplay({previous:next,currentHeads})).toBe(next);
  expect(request).toHaveBeenCalledTimes(1);
  const url=new URL(String(request.mock.calls[0][0]));
  expect(url.pathname).toBe('/api/ledger/actions/public');
  expect(Object.fromEntries(url.searchParams)).toMatchObject({afterSeq:String(start-1),cursor:String(start+3),rollup:'0'});
  const gap=start+9;
  request.mockResolvedValueOnce(Response.json({ok:true,actions:[{...action(gap),prevHash:hash(start+1)}],nextCursor:String(gap)}));
  request.mockResolvedValueOnce(Response.json({ok:true,actions:[action(start+1),action(start)],nextCursor:null}));
  const linked=await preparePublicLedgerDisplay({previous:prior,currentHeads:{...currentHeads,actions:{count:'3',lastSeq:String(gap),entryHash:hash(gap)}}});
  expect(linked.diagnostics.pages.actions).toBe(2);
  expect(request).toHaveBeenCalledTimes(3);
  for(const actions of [[action(start+2),{...action(start+1),entryHash:hash(13)},action(start)],[action(start+2),action(start)],[{...action(start+2),entryHash:hash(4)},action(start+1),action(start)],[action(start+2),action(start+1),{...action(start),entryHash:hash(9)}]]){
   request.mockResolvedValueOnce(Response.json({ok:true,actions,nextCursor:null,rollup:null}));
   await expect(preparePublicLedgerDisplay({previous:prior,currentHeads})).rejects.toThrow('PUBLIC_LEDGER_HEAD_PENDING');
  }
 }finally{vi.unstubAllGlobals();}
});
