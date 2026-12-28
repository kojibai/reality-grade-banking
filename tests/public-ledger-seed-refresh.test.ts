import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {describe,expect,it,vi} from 'vitest';
import * as refresh from '../scripts/public-ledger-seed-refresh';
import {parsePublicNetworkCache} from '../src/receiz/public-network-cache';
import type {PublicRecord,PublicSource} from '../src/receiz/public-network';

const generation='a'.repeat(64);
const oldCapture='2026-11-18T12:00:00.000Z',nextCapture='2026-11-20T12:00:00.000Z';
const row=(source:PublicSource,id:string,extra:Partial<PublicRecord>={}):PublicRecord=>({
 id:source+':'+id,sourceId:id,source,kind:'example',title:'Example',detail:'',
 time:oldCapture,actor:null,amountUsdCents:null,kaiUpulse:null,pulse:null,sourceUrl:null,
 authority:'public-source-projection',evidence:{entryHash:(id==='first'?'1':'2').repeat(64)},...extra,
});
const financial=['actions','wallet','graph'] as const;
const proof=row('proofs','original');
const originalTrade=row('actions','first',{kind:'market.share.buy',details:{assetTrade:{
 side:'buy',tradeId:'11111111-1111-4111-8111-111111111111',priceUsdCents:'20',shareQuantityMicro:'1000000',notionalUsdCents:'20',
}}});
const second=row('actions','second');
const archive=(capturedAt:string,records:readonly PublicRecord[],sources:readonly PublicSource[]=financial)=>JSON.stringify({
 schema:'receiz.bank.public-ledger-cache.v1',authority:'public-source-projection',capturedAt,inspectionVersion:5,records,
 coverage:sources.map(source=>({source,complete:true,observedAt:Date.parse(capturedAt)})),
});
const held=gzipSync(archive(oldCapture,[originalTrade,proof],[...financial,'proofs']));
it('requires the exact selected Original claims, even when the graph has more rows',()=>{
 const claim=row('graph','market-asset-film',{kind:'market-asset',pulse:'123'});
 const packed=gzipSync(archive(nextCapture,[claim,row('graph','extra')]));
 const selected=[{id:'film',livePulseSeed:{claimPulse:123}}];
 expect(refresh.coversSelectedOriginals(packed,selected)).toBe(true);
 expect(refresh.coversSelectedOriginals(held,selected)).toBe(false);
 expect(refresh.coversSelectedOriginals(packed,[{id:'film',livePulseSeed:{claimPulse:124}}])).toBe(false);
 expect(refresh.coversSelectedOriginals(packed,[{id:'film'}])).toBe(false);
});
const readiness=(body:string,coordinate=generation,exact=true)=>{
 const document='<script id="public-ledger-document-seed" type="application/json">'+JSON.stringify({
  schema:'bank.public-ledger.document.v1',path:'observatory',generation:coordinate,snapshotGzip:[
   {bytes:Buffer.byteLength(body),gzipB64u:gzipSync(body).toString('base64url')},
   {bytes:0,gzipB64u:''},
  ],
 })+'</script>';
 return new Response(document,{headers:{'content-type':'text/html','x-receiz-public-html-state':'current',
  'x-receiz-public-material-revision':generation,'x-receiz-public-render-build':'b'.repeat(64),
  'x-receiz-public-state-coordinate':generation,'x-receiz-public-html-sha256':createHash('sha256').update(exact?document:'different').digest('hex')}});
};

describe('background public Ledger seed refresh',()=>{
 it('appends the ready financial history while keeping exact held trade facts and the existing proof packet',async()=>{
  const result=await refresh.refreshPublicLedgerSeed(readiness(archive(nextCapture,[{...originalTrade,details:{}},second])),held);
  expect(result?.capturedAt).toBe(nextCapture);
  const rows=JSON.parse(gunzipSync(result!.bytes).toString()).records;
  expect(rows.map((item:PublicRecord)=>item.id).sort()).toEqual([originalTrade.id,second.id,proof.id].sort());
  expect(rows.find((item:PublicRecord)=>item.id===originalTrade.id).details.assetTrade).toEqual(originalTrade.details?.assetTrade);
 });
 it('packs by source without changing display order, mixed precision ties, undated rows or evidence',async()=>{
  const rows=[
   row('actions','head',{pulse:'5'}),row('wallet','lead',{pulse:'4'}),
   row('graph','first-tie',{pulse:'3'}),row('actions','second-tie',{kaiUpulse:'3000000'}),
   row('actions','earlier',{pulse:'2'}),row('wallet','undated'),row('graph','also-undated'),
  ];
  const next=archive(nextCapture,rows);
  const result=await refresh.refreshPublicLedgerSeed(readiness(next),gzipSync(archive(oldCapture,[])));
  const wire=JSON.parse(gunzipSync(result!.bytes).toString());
  expect(wire.records.map((r:PublicRecord)=>r.id)).not.toEqual(rows.map(r=>r.id));
  expect(parsePublicNetworkCache(wire)).toEqual(parsePublicNetworkCache(JSON.parse(next)));
  expect(await refresh.refreshPublicLedgerSeed(readiness(next),result!.bytes)).toBeNull();
 });
 it('can advance from an accepted retained snapshot while a newer public document is being prepared',async()=>{
  const response=readiness(archive(nextCapture,[originalTrade,second]));
  response.headers.set('x-receiz-public-html-state','retained');
  response.headers.set('x-receiz-public-pending-state-coordinate','c'.repeat(64));
  await expect(refresh.refreshPublicLedgerSeed(response,held)).resolves.toMatchObject({capturedAt:nextCapture,added:1});
 });
 it('keeps the seed unchanged when the selected financial history does not advance',async()=>{
  await expect(refresh.refreshPublicLedgerSeed(readiness(archive(nextCapture,[originalTrade])),held)).resolves.toBeNull();
  await expect(refresh.refreshPublicLedgerSeed(readiness(archive(oldCapture,[originalTrade])),held)).resolves.toBeNull();
 });
 it('refuses changed provenance, a missing retained action, incomplete source coverage and altered content',async()=>{
  await expect(refresh.refreshPublicLedgerSeed(readiness(archive(nextCapture,[second])),held)).rejects.toThrow('PUBLIC_LEDGER_SEED_HISTORY_CONFLICT');
  const altered={...originalTrade,evidence:{entryHash:'3'.repeat(64)}};
  await expect(refresh.refreshPublicLedgerSeed(readiness(archive(nextCapture,[altered,second])),held)).rejects.toThrow('PUBLIC_LEDGER_SEED_HISTORY_CONFLICT');
  await expect(refresh.refreshPublicLedgerSeed(readiness(archive(nextCapture,[originalTrade,second],['actions','wallet'])),held)).rejects.toThrow('PUBLIC_LEDGER_SEED_INCOMPLETE');
  await expect(refresh.refreshPublicLedgerSeed(readiness(archive(nextCapture,[originalTrade,second]),generation,false),held)).rejects.toThrow('PUBLIC_LEDGER_SEED_DOCUMENT_INVALID');
 });
});

it('aligns only selected missing claims once without refreshing or replacing held financial history',async()=>{
 const selected=[{id:'film',livePulseSeed:{claimPulse:123}}];
 let calls=0;
 const read=async()=>{calls++;return {ok:true,ledgerRows:['film','extra'].map(id=>({id:'market-asset-'+id,ledgerKind:'market-asset',eventKaiPulse:123}))};};
 const next=await refresh.alignOriginalClaims(held,selected,read);
 expect(next?.added).toBe(1);
 const unpack=(bytes:Uint8Array)=>parsePublicNetworkCache(JSON.parse(gunzipSync(bytes).toString()));
 const prior=unpack(held),after=unpack(next!.bytes);
 expect(after.records.filter(r=>r.source!=='graph')).toEqual(prior.records);
 expect(after.capturedAt).toBe(prior.capturedAt);
 expect(after.coverage).toEqual(prior.coverage);
 expect(await refresh.alignOriginalClaims(next!.bytes,selected,read)).toBeNull();
 await expect(refresh.alignOriginalClaims(next!.bytes,[{id:'film',livePulseSeed:{claimPulse:124}}],read)).rejects.toThrow('CONFLICT');
 expect(calls).toBe(1);
 await expect(refresh.alignOriginalClaims(held,selected,async()=>({ok:true,ledgerRows:[]}))).rejects.toThrow('PENDING');
});

it('uses the existing financial producer once on missing HTML, never on withdrawal or malformed data',async()=>{
 const prepare=vi.fn(async()=>gzipSync(archive(nextCapture,[originalTrade,second])));
 const missing=()=>new Response(null,{status:503});
 const result=await refresh.refreshPublicLedgerSeed(missing(),held,prepare);
 expect(prepare).toHaveBeenCalledTimes(1);
 expect(result?.added).toBe(1);
 expect(parsePublicNetworkCache(JSON.parse(gunzipSync(result!.bytes).toString())).records.map(row=>row.id).sort()).toEqual([originalTrade.id,second.id,proof.id].sort());
 expect(await refresh.refreshPublicLedgerSeed(readiness(archive(nextCapture,[originalTrade,second])),result!.bytes,prepare)).toBeNull();
 await expect(refresh.refreshPublicLedgerSeed(new Response(null,{status:503,headers:{'x-receiz-public-html-withdrawn':'1'}}),held,prepare)).rejects.toThrow();
 await expect(refresh.refreshPublicLedgerSeed(new Response('bad'),held,prepare)).rejects.toThrow();
 expect(prepare).toHaveBeenCalledTimes(1);
 await expect(refresh.refreshPublicLedgerSeed(missing(),held,async()=>gzipSync(archive(nextCapture,[second])))).rejects.toThrow('HISTORY_CONFLICT');
});

it('stores identical funding nodes once, reopens every branch and rejects broken references',async()=>{
 const root={kind:'credit',id:'a'.repeat(64)};
 const wallet=(id:string,amountUsdCents:string)=>row('wallet',id,{details:{fundingContext:{
  schema:'receiz.wallet.funding-context.v1',root,nodes:{['credit:'+root.id]:{ref:root,parents:[],amountUsdCents}},
  coverage:{status:'complete',missing:[],continuations:[]},
 }}});
 const before=archive(nextCapture,[originalTrade,wallet('a','40'),wallet('b','40'),wallet('c','41')]);
 const result=await refresh.refreshPublicLedgerSeed(readiness(before),held);
 const wire=JSON.parse(gunzipSync(result!.bytes).toString());
 expect(wire.fundingNodes).toHaveLength(2);
 const wallets=(bytes:unknown)=>parsePublicNetworkCache(bytes).records.filter(row=>row.source==='wallet');
 expect(wallets(wire)).toEqual(wallets(JSON.parse(before)));
 wire.fundingNodes.pop();
 expect(()=>wallets(wire)).toThrow('Invalid funding node reference');
});

it('accepts a fuller same-hash currency transfer without requiring new membership or changing the cutoff',async()=>{
 const assetId='f'.repeat(64),currency={assetId,symbol:'TEST',priceUsdCentsPerUnit:'12',quantityMicro:'1250000'};
 const thin=row('actions','first',{kind:'asset.send-ownership',details:{assetId,seq:45}});
 const full={...thin,details:{assetId,seq:45,currency}};
 const source=gzipSync(archive(oldCapture,[thin,proof],[...financial,'proofs']));
 const response=()=>readiness(archive(nextCapture,[full]));
 const same=await refresh.refreshPublicLedgerSeed(readiness(archive(oldCapture,[full])),source);
 expect(same).toMatchObject({added:0,capturedAt:oldCapture});
 const result=await refresh.refreshPublicLedgerSeed(response(),source);
 expect(result).toMatchObject({added:0,withdrawnGraphRows:0,capturedAt:oldCapture});
 const reopened=parsePublicNetworkCache(JSON.parse(gunzipSync(result!.bytes).toString()));
 expect(reopened.records.find(r=>r.id===thin.id)?.details?.currency).toEqual(currency);
 expect(reopened.records).toHaveLength(2);
 expect(await refresh.refreshPublicLedgerSeed(response(),result!.bytes)).toBeNull();
 expect(await refresh.refreshPublicLedgerSeed(readiness(archive(nextCapture,[thin])),result!.bytes)).toBeNull();
});
