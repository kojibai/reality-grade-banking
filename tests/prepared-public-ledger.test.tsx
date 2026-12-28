// @vitest-environment happy-dom
import {captureJson,captureText,ledgerTarget} from './helpers/public-captures';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import {renderToString} from 'react-dom/server';
import {act,createElement} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest';
import {preparePublicLedgerDocumentState,renderPreparedDependentDocument} from '../server/prepared-dependent-documents';
import {readPublicLedgerDocumentSeed} from '../src/receiz/public-ledger-document-seed';
import {PublicLedgerApp} from '../src/public-ledger/PublicLedgerApp';
import {parsePublicNetworkCache} from '../src/receiz/public-network-cache';
import {publicNetworkCacheWire} from '../src/receiz/public-network-cache-wire';
import {parsePublicNetworkPage} from '../src/receiz/public-network';
import {ledgerRecordedTime} from '../src/receiz/ledger-inspection';
import {projectDatedAssetInventory} from '../src/observatory/circulation-history';
import {documentCatalog} from '../src/observatory/catalog';
import {shippedObservatoryDirectory} from '../src/observatory/directory';
import {retainPublicProfileHeaders} from '../src/receiz/public-market';
import {shippedMarketHistory} from '../src/receiz/market-projection/useMarketCapitalization';
const target='imported-'+('c'.repeat(64)),title='New accepted public Original';
const member=(id:string,label:string)=>({id:'profile:artist:'+id,receizId:id,title:label,visibility:'public',ownerUsername:'artist',createdAt:'2026-11-02T13:42:03.000Z',pulse:'14955302',profileOriginal:{hasPbiSignature:true,pbiReceiptHash:'e'.repeat(64),media:{kind:'image',originalDownloadSha256Hex:'a'.repeat(64)},verifyPath:'/v/20261102_0942/21188918/14955302?c=rpb2.carried'}});
const transaction={id:'wallet:existing',sourceId:'existing',source:'wallet',kind:'transfer',title:'Existing transfer',detail:'A recorded movement',time:'2026-11-03T00:01:00.000Z',actor:null,sender:'Public sender',recipient:'Public recipient',amountUsdCents:'1200',kaiUpulse:'14960000000000',pulse:'14960000',sourceUrl:null,evidence:{entryHash:'b'.repeat(64)},authority:'public-source-projection',privateKey:'MUST_NOT_CARRY'};
const cache={schema:'receiz.bank.public-ledger-cache.v1',authority:'public-source-projection',records:[transaction],capturedAt:'2026-11-03T00:01:00.000Z',inspectionVersion:5,coverage:[{source:'wallet',complete:true,anchorIds:['wallet:existing'],observedAt:1}]};
const template='<!doctype html><html><head></head><body><div id="public-ledger-root"><p>Old first paint</p></div><script id="receiz-navigation" type="application/json">'+JSON.stringify({pages:{'/explore/':{content:'explore'},'/ledger/':{content:'old ledger'}},bank:{content:'bank'},styles:[]})+'</script></body></html>';
function input(gzip=false){const rows=[member('old','Existing proof'),member(target,title)],membership={ok:true,transport:{generatedAt:'2026-11-04T20:19:15.000Z',publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:2},publicOriginals:rows}},material=JSON.stringify({membership,...(gzip?{ledgerCacheGzipB64u:gzipSync(JSON.stringify(cache)).toString('base64url')}:{ledgerCache:cache})});return{material,generation:createHash('sha256').update(material).digest('hex'),path:'ledger/proofs',template};}
beforeEach(()=>{vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);});
afterEach(()=>{document.body.innerHTML='';vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('prepared public Ledger',()=>{
 it('recovers the existing Spotlight actions on a renderer renewal with no new action or source read',async()=>{
  const fetch=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('NO_NETWORK'));
  const base=input(),value=JSON.parse(base.material);
  const assetId='c43488ba7629fd6c2343598325dcb0ccd9c0e0919ced9d4c554c8c1e3db43649';
  const [bought,issued,unrelated]=parsePublicNetworkPage('actions',{ok:true,actions:[
   {id:'e84c8acc-9c15-4c45-9ba6-e4cbd341715c',seq:51734,actionKind:'asset.buy-currency',kaiUpulse:'15388868412376',
    entryHash:'a15f98ad21c6a26139072ad4b81aa0bafaaa56c91fb7e6ea51cba56ebc4b7dc6',assetId},
   {id:'f474a51f-e35f-4d36-8756-0e756dc7f0e0',seq:51569,actionKind:'asset.issue-currency',kaiUpulse:'15385290111429',
    entryHash:'10a98f983e79f3592ecdfd57dcd54411f9b113ee933e068435b2882d8044827a',assetId},
   {id:'unrelated',seq:51568,actionKind:'asset.issue-currency',kaiUpulse:'15385290111428',
    entryHash:'a'.repeat(64),assetId},
  ]}).records;
  value.ledgerCache.records.push(bought,issued,unrelated);
  const material=JSON.stringify(value);
  document.body.innerHTML=await renderPreparedDependentDocument({...base,path:'ledger',material,generation:createHash('sha256').update(material).digest('hex')});
  const seed=(await readPublicLedgerDocumentSeed())!;
  const rows=seed.snapshot.records.filter(row=>row.source==='actions');
  expect(rows.map(row=>row.id)).toEqual([bought.id,issued.id,unrelated.id]);
  const currency={assetId,symbol:'SPT',quantityMicro:'1000000',priceUsdCentsPerUnit:'3'};
  expect(rows[0].details?.currency).toEqual({...currency,tradeUsdCents:'3'});
  expect(rows[1].details?.currency).toEqual(currency);
  expect(rows[2].details?.currency).toBeUndefined();
  expect(rows.map(row=>row.evidence)).toEqual([bought.evidence,issued.evidence,unrelated.evidence]);
  const packet=JSON.parse(document.getElementById('public-ledger-document-seed')!.textContent!).snapshotGzip[0];
  const financial=JSON.parse(gunzipSync(Buffer.from(packet.gzipB64u,'base64url')).toString('utf8'));
  expect(financial.capturedAt).toBe(value.ledgerCache.capturedAt);
  expect(fetch).not.toHaveBeenCalled();
 });
 it('carries the selected Market history into Analytics first paint and reuses it on hydration',async()=>{
  history.replaceState({},'', '/analytics/');
  const fetch=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('NO_NETWORK'));
  const base=input(),shipped=shippedMarketHistory(),marketHistory={...shipped,summary:{...shipped.summary,marketAssetsPriced:1,cardsInCirculation:9999}};
  const material=JSON.stringify({...JSON.parse(base.material),history:marketHistory,marketPrepared:{schema:'bank.public-market.prepared.v1',asOfPulse:marketHistory.summary.serverPulse}});
  document.body.innerHTML=await renderPreparedDependentDocument({...base,path:'observatory',material,generation:createHash('sha256').update(material).digest('hex')});
  const seed=(await readPublicLedgerDocumentSeed())!,container=document.querySelector('#public-ledger-root')!;
  const headline=[...container.querySelectorAll('.obs-reading')][1];
  const inventory=projectDatedAssetInventory(retainPublicProfileHeaders(documentCatalog(seed.snapshot,seed.directory)!,shippedObservatoryDirectory()));
  expect(headline.querySelector('strong')?.textContent).toBe((inventory.originals.length+inventory.collectibles.length+inventory.profiles.length).toLocaleString('en-US'));
  expect(headline.textContent).not.toContain('10,000');
  expect(seed.marketHistory?.summary).toEqual(marketHistory.summary);
  const errors:unknown[]=[];let root!:ReturnType<typeof hydrateRoot>;
  await act(async()=>{root=hydrateRoot(container,createElement('div',{},createElement(PublicLedgerApp,{active:false,initialSnapshot:seed.snapshot,initialDirectory:seed.directory,initialMarketHistory:seed.marketHistory,initialHref:'https://bankeiz.com/analytics/',initialFormat:seed})),{identifierPrefix:'public-ledger-',onRecoverableError:error=>errors.push(error)});});
  try{
    expect(errors).toEqual([]);
    expect([...container.querySelectorAll('.obs-reading')][1]).toBe(headline);
    await act(async()=>{history.pushState({},'', '/ledger/');window.dispatchEvent(new Event('receiz-bank:surface'));});
    expect(container.querySelector('.public-ledger-page:not([hidden]) .public-ledger-records')?.textContent).toContain('Money Transfer');
    expect(container.querySelector('.public-ledger-header a[href="/ledger/"]')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  }
  finally{await act(async()=>root.unmount());history.replaceState({},'', '/');}
 });
 it.each([false,true])('carries the new proof before JavaScript, keeps existing financial history and requires no reads (%s)',async gzip=>{
  const fetch=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('NO_NETWORK'));const html=await renderPreparedDependentDocument(input(gzip));document.body.innerHTML=html;
  expect(document.querySelector('#public-ledger-root')?.textContent).toContain(title);expect(document.querySelector('#public-ledger-root')?.textContent).toContain('Existing proof');
  const seed=await readPublicLedgerDocumentSeed();expect(seed?.snapshot.records.map(row=>row.id)).toContain('wallet:existing');expect(seed?.snapshot.records.filter(row=>row.sourceId==='profile:artist:'+target)).toHaveLength(1);expect(html).not.toContain('MUST_NOT_CARRY');expect(fetch).not.toHaveBeenCalled();expect(await readPublicLedgerDocumentSeed()).toBe(seed);
  expect(seed?.snapshot.records.find(row=>row.id==='wallet:existing')?.evidence.entryHash).toBe('b'.repeat(64));
  const first=renderToString(createElement(PublicLedgerApp,{active:false,initialSnapshot:seed!.snapshot,initialHref:'https://bankeiz.com/ledger/proofs/',initialFilter:'proofs',initialFormat:seed!}));expect(first).toContain(title);expect(fetch).not.toHaveBeenCalled();
 });
 it('renders one dated Ledger row for the same Original carried by the graph and the public catalog',async()=>{
  const fetch=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('NO_NETWORK'));
  const request=input(),value=JSON.parse(request.material),id='market-asset-profile:artist:'+target;
  const [graph]=parsePublicNetworkPage('graph',{ok:true,ledgerRows:[{
   id,ledgerKind:'market-asset',label:'Market Asset · '+title,eventKaiPulse:14955302,sortKaiPulse:14999999,
  }]}).records;
  expect(ledgerRecordedTime(graph)).toBe(new Date(1715323541888+Math.round(14955302*5236.06797749979)).toISOString());
  value.ledgerCache.records.push(graph);
  const material=JSON.stringify(value);
  document.body.innerHTML=await renderPreparedDependentDocument({...request,material,generation:createHash('sha256').update(material).digest('hex')});
  const seed=(await readPublicLedgerDocumentSeed())!,container=document.querySelector('#public-ledger-root')!;
  expect(seed.snapshot.records.map(row=>row.id)).toContain(graph.id);
  const matching=()=>[...container.querySelectorAll('.public-ledger-row')].filter(row=>row.textContent?.includes(title));
  expect(matching()).toHaveLength(1);
  expect(matching()[0].textContent).toContain('Nov 2, 2026');
  expect(matching()[0].textContent).not.toContain('Time not supplied');
  expect(fetch).not.toHaveBeenCalled();
 });
 it('refuses changed material, incomplete membership and missing retained history without fabricating it',async()=>{
  const good=input();await expect(renderPreparedDependentDocument({...good,generation:'0'.repeat(64)})).rejects.toThrow(/INPUT_INVALID/);
  for(const change of ['incomplete','no-history']){const value=JSON.parse(good.material);if(change==='incomplete')value.membership.transport.publicMembership.isComplete=false;else delete value.ledgerCache;const material=JSON.stringify(value);await expect(renderPreparedDependentDocument({...good,material,generation:createHash('sha256').update(material).digest('hex')})).rejects.toThrow(/COMPLETE_MEMBERSHIP_REQUIRED|PREPARED_HISTORY_REQUIRED/);}
 });
 it('hydrates the held rows in place without reconstructing history or losing the selected proof',async()=>{
  const fetch=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('NO_NETWORK'));
  document.body.innerHTML=await renderPreparedDependentDocument(input());const seed=(await readPublicLedgerDocumentSeed())!,container=document.querySelector('#public-ledger-root')!,before=[...container.querySelectorAll('.public-ledger-row')];expect(before.length).toBe(2);
  const errors:unknown[]=[];let root!:ReturnType<typeof hydrateRoot>;
  // Flush the actual hydration/effects; a fixed sleep can inspect untouched SSR.
  await act(async()=>{root=hydrateRoot(container,createElement('div',{},createElement(PublicLedgerApp,{active:false,initialSnapshot:seed.snapshot,initialHref:'https://bankeiz.com/ledger/proofs/',initialFilter:'proofs',initialFormat:seed})),{identifierPrefix:'public-ledger-',onRecoverableError:error=>errors.push(error)});});
  try{expect(errors).toEqual([]);expect([...container.querySelectorAll('.public-ledger-row')]).toEqual(before);expect(container.textContent).toContain(title);expect(fetch).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
 });
 it('keeps prepared rows in place when the browser uses the WebKit date-time connector',async()=>{
  const fetch=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('NO_NETWORK'));
  document.body.innerHTML=await renderPreparedDependentDocument(input());const seed=(await readPublicLedgerDocumentSeed())!,container=document.querySelector('#public-ledger-root')!,before=[...container.querySelectorAll('.public-ledger-row')];
  const native=Date.prototype.toLocaleString;vi.spyOn(Date.prototype,'toLocaleString').mockImplementation(function(this:Date,...args){return native.apply(this,args).replace(/, (?=\d{1,2}:\d{2})/,' at ');});
  const errors:unknown[]=[];let root!:ReturnType<typeof hydrateRoot>;
  await act(async()=>{root=hydrateRoot(container,createElement('div',{},createElement(PublicLedgerApp,{active:false,initialSnapshot:seed.snapshot,initialHref:'https://bankeiz.com/ledger/proofs/',initialFilter:'proofs',initialFormat:seed})),{identifierPrefix:'public-ledger-',onRecoverableError:error=>errors.push(error)});});
  try{expect(errors).toEqual([]);expect([...container.querySelectorAll('.public-ledger-row')]).toEqual(before);expect(container.querySelector('.public-ledger-event small')?.textContent).toContain(' at ');expect(fetch).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
 });
 it('does not mark retained legacy transactions as having completed a newer inspection',async()=>{
  const value=JSON.parse(input().material);value.ledgerCache.inspectionVersion=3;const material=JSON.stringify(value);document.body.innerHTML=await renderPreparedDependentDocument({...input(),material,generation:createHash('sha256').update(material).digest('hex')});expect((await readPublicLedgerDocumentSeed())?.snapshot.inspectionVersion).toBe(3);
 });
 it('retains every public field and explicit coverage anchor through the existing compact Ledger format',()=>{
  const normalized=parsePublicNetworkCache({...cache,records:Array.from({length:4},(_,index)=>({...Object.fromEntries(Object.entries(transaction).filter(([key])=>key!=='privateKey')),id:'wallet:existing-'+index,sourceId:'existing-'+index,details:{chakraDay:'Monday',actionScope:'public',sender:{username:'artist'},fundingCohorts:[]}})),coverage:[{source:'wallet',complete:true,anchorIds:['wallet:existing-0']}]}),packed=publicNetworkCacheWire(normalized);
  expect(parsePublicNetworkCache(packed)).toEqual(normalized);expect(packed.detailContexts.length).toBe(1);
 });
 it('shares identical action labels only for lossless rows, with strict references and unchanged currency evidence',()=>{
  const rows=Array.from({length:4},(_,i)=>({
   id:'actions:'+i,source:'actions',sourceId:String(i),kind:'event',title:'Event',detail:'',time:null,
   evidence:{entryHash:String(i+1).repeat(64),prevHash:String(i).repeat(64)},authority:'public-source-projection',
   details:{seq:i+1,actionScope:'public'},...(i===2?{amountUsdCents:'500'}:{}),...(i===3?{detail:'Additional evidence'}:{}),
  }));
  const snapshot=parsePublicNetworkCache({...cache,records:rows,coverage:[]});
  const packed=publicNetworkCacheWire(snapshot,true);
  expect(packed.actionContexts).toHaveLength(1);
  expect(packed.records.filter(row=>row.action)).toHaveLength(2);
  expect(parsePublicNetworkCache(JSON.parse(JSON.stringify(packed)))).toEqual(snapshot);
  expect(()=>parsePublicNetworkCache({...packed,actionContexts:[]})).toThrow('Invalid action context');
  const mixed=structuredClone(packed);
  mixed.records.find(row=>row.action)!.origin='private-account';
  expect(()=>parsePublicNetworkCache(mixed)).toThrow('Invalid compact action');
 });
 it('keeps shared funding branches compact through renewal, projection and offline reopen',async()=>{
  const fetch=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('NO_NETWORK'));
  const wallet=(id:string,credit:string)=>{
   const root={kind:'credit',id:credit.repeat(64)};
   return {...transaction,id:'wallet:'+id,sourceId:id,details:{fundingContext:{
    schema:'receiz.wallet.funding-context.v1',root,nodes:{['credit:'+root.id]:{ref:root,parents:[],amountUsdCents:'40'}},
    coverage:{status:'complete',missing:[],continuations:[]},
   }}};
  };
  const prepare=(records:ReturnType<typeof wallet>[])=>{
   const raw={...cache,records};
   const material=JSON.stringify({membership:JSON.parse(input().material).membership,ledgerCacheGzipB64u:gzipSync(JSON.stringify(raw)).toString('base64url')});
   return {material,generation:createHash('sha256').update(material).digest('hex')};
  };
  const rows=[wallet('existing','a'),wallet('second','a')];
  const first=prepare(rows),next=prepare([...rows,wallet('third','b')]);
  const run=(value:typeof first)=>preparePublicLedgerDocumentState(value.material,value.generation);
  const pending=run(first);
  expect(run(first)).toBe(pending);
  const held=await pending;
  const financial=(state:typeof held)=>JSON.parse(gunzipSync(Buffer.from(state.packets[0].gzipB64u,'base64url')).toString());
  expect(financial(held).fundingNodes).toHaveLength(1);
  expect((await run(first)).packets).toBe(held.packets);
  const changed=await run(next);
  expect(financial(changed).fundingNodes).toHaveLength(2);
  for(const [value,state] of [[first,held],[next,changed]] as const){
   document.body.innerHTML=await renderPreparedDependentDocument({...input(),...value});
   const reopened=await readPublicLedgerDocumentSeed();
   const wallets=(rows:typeof state.snapshot.records)=>rows.filter(row=>row.source==='wallet');
   expect(wallets(reopened!.snapshot.records)).toEqual(wallets(state.snapshot.records));
   expect(wallets(reopened!.snapshot.records)).toHaveLength(value===first?2:3);
  }
  expect(fetch).not.toHaveBeenCalled();
 });
 it('reuses exact historical bytes when a later accepted generation adds only a new Original',async()=>{
  const first=input(true),htmlA=await renderPreparedDependentDocument(first),packet=(html:string)=>JSON.parse(html.match(/<script id="public-ledger-document-seed" type="application\/json">([\s\S]*?)<\/script>/)![1]);
  const a=packet(htmlA),value=JSON.parse(first.material);value.membership.transport.publicMembership.itemCount++;value.membership.transport.publicOriginals.unshift(member('later','Later accepted Original'));const material=JSON.stringify(value),htmlB=await renderPreparedDependentDocument({...first,material,generation:createHash('sha256').update(material).digest('hex')});
  const b=packet(htmlB);expect(b.snapshotGzip[0]).toEqual(a.snapshotGzip[0]);expect(b.snapshotGzip[1]).not.toEqual(a.snapshotGzip[1]);document.body.innerHTML=htmlB;const seed=(await readPublicLedgerDocumentSeed())!;expect(seed.snapshot.records.filter(row=>row.source!=='proofs').map(row=>({evidence:row.evidence,sender:row.sender,recipient:row.recipient}))).toEqual([{evidence:{entryHash:'b'.repeat(64)},sender:'Public sender',recipient:'Public recipient'}]);expect(seed.snapshot.records.filter(row=>row.source==='proofs')).toHaveLength(3);
 });
 it.each(['ledger','ledger/proofs'])('replaces a seeded cold %s document with the complete accepted cohort without another read',async path=>{
  const fetch=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('NO_NETWORK')),first={...input(true),path},previous=await renderPreparedDependentDocument(first),value=JSON.parse(first.material);
  value.membership.transport.publicOriginals=[member(target,title),member('later','Later accepted Original')];
  const material=JSON.stringify(value),next=await renderPreparedDependentDocument({...first,material,generation:createHash('sha256').update(material).digest('hex'),template:previous});
  document.body.innerHTML=next;const seed=(await readPublicLedgerDocumentSeed())!;
  expect(document.querySelectorAll('#public-ledger-document-seed')).toHaveLength(1);expect(seed.path).toBe(path);
  expect(seed.snapshot.records.filter(row=>row.source==='proofs').map(row=>row.sourceId).sort()).toEqual(['profile:artist:'+target,'profile:artist:later'].sort());
  expect(document.querySelector('#public-ledger-root')?.textContent).toContain(title);expect(document.querySelector('#public-ledger-root')?.textContent).toContain('Later accepted Original');expect(next).not.toContain('Existing proof');
  expect(seed.snapshot.inspectionVersion).toBe(cache.inspectionVersion);expect(seed.snapshot.records.find(row=>row.id==='wallet:existing')?.evidence).toEqual(transaction.evidence);
  const packet=(html:string)=>JSON.parse(html.match(/<script id="public-ledger-document-seed" type="application\/json">([\s\S]*?)<\/script>/)![1]).snapshotGzip[0];expect(packet(next)).toEqual(packet(previous));
  expect(next).not.toContain('MUST_NOT_CARRY');expect(fetch).not.toHaveBeenCalled();
 });
 it('uses the existing bounded gzip fallback and refuses understated or corrupt packets without replacing HTML',async()=>{
  document.body.innerHTML=await renderPreparedDependentDocument(input(true));vi.stubGlobal('DecompressionStream',undefined);expect((await readPublicLedgerDocumentSeed())?.snapshot.records.filter(row=>row.source==='proofs')).toHaveLength(2);
  const element=document.getElementById('public-ledger-document-seed')!,value=JSON.parse(element.textContent!);value.snapshotGzip[0].bytes=1;element.textContent=JSON.stringify(value);expect(await readPublicLedgerDocumentSeed()).toBe(null);expect(document.querySelector('#public-ledger-root')?.textContent).toContain(title);
 });
 it('carries the complete selected public Ledger within the existing document capacity',async()=>{
  const preparedLedger=process.env.BANK_LEDGER_MEMBERSHIP_FIXTURE&&!process.env.BANK_LEDGER_PREPARED_FIXTURE?null:captureJson('BANK_LEDGER_PREPARED_FIXTURE');
  const material=JSON.stringify({membership:captureJson('BANK_LEDGER_MEMBERSHIP_FIXTURE'),...(preparedLedger?{preparedLedger}:{ledgerCacheGzipB64u:readFileSync('public/receiz-public-ledger.json.gz.bin').toString('base64url')})});
  const html=await renderPreparedDependentDocument({material,generation:createHash('sha256').update(material).digest('hex'),path:'ledger/proofs',template:captureText('BANK_LEDGER_TEMPLATE')});
  document.body.innerHTML=html.replace(/<script\b[^>]*\bsrc=[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link\b[^>]*>/g,'');const actualSeed=(await readPublicLedgerDocumentSeed())!;const script=html.match(/<script id="public-ledger-document-seed" type="application\/json">([\s\S]*?)<\/script>/)![1],wires=JSON.parse(script).snapshotGzip.map((packet:{gzipB64u:string})=>JSON.parse(gunzipSync(Buffer.from(packet.gzipB64u,'base64url')).toString())),decoded=actualSeed.snapshot,evidence={ledgerHtmlBytes:Buffer.byteLength(html),seedBytes:Buffer.byteLength(script),contexts:wires.reduce((total:number,wire:{detailContexts:unknown[]})=>total+wire.detailContexts.length,0),records:decoded.records.length,proofs:decoded.records.filter(row=>row.source==='proofs').length,target:decoded.records.filter(row=>row.sourceId.includes(ledgerTarget)).map(row=>({id:row.id,title:row.title,sourceUrl:row.sourceUrl})),inspectionVersion:decoded.inspectionVersion};
  const retained=parsePublicNetworkCache(JSON.parse(gunzipSync(preparedLedger?Buffer.from(preparedLedger.ledgerCacheGzipB64u,'base64url'):readFileSync('public/receiz-public-ledger.json.gz.bin')).toString())),fields=(row:typeof decoded.records[number])=>({id:row.id,kind:row.kind,title:row.title,detail:row.detail,time:row.time,actor:row.actor,amountUsdCents:row.amountUsdCents,kaiUpulse:row.kaiUpulse,pulse:row.pulse,sourceUrl:row.sourceUrl,evidence:row.evidence,valueOperands:row.valueOperands,details:row.details});
  const canonical=(value:unknown)=>JSON.stringify(value,(_key,part)=>part&&typeof part==='object'&&!Array.isArray(part)?Object.fromEntries(Object.entries(part).sort(([a],[b])=>a.localeCompare(b))):part);
  // Avoid sorting, encoding and immediately reparsing both sides of every
  // identical entry. Keep the canonical comparison for reordered objects.
  const expected=new Map(retained.records.filter(row=>row.source!=='proofs').map(row=>[row.id,row]));
  const differences=decoded.records.filter(row=>row.source!=='proofs').flatMap(row=>{
   const prior=expected.get(row.id);
   if(!prior)return [{idSha256:createHash('sha256').update(row.id).digest('hex'),keys:['id']}];
   const wanted=fields(prior),actual=fields(row),before=actual.valueOperands;
   if(before&&'proofValuation'in before&&!('proofValuation'in(wanted.valueOperands??{}))){
    const additions=Object.keys(before).filter(key=>!(key in(wanted.valueOperands??{})));
    if(additions.every(key=>key==='proofValuation'))actual.valueOperands=Object.fromEntries(Object.entries(before).filter(([key])=>key in(wanted.valueOperands??{})));
   }
   if(JSON.stringify(actual)===JSON.stringify(wanted)||canonical(actual)===canonical(wanted))return [];
   return [{idSha256:createHash('sha256').update(row.id).digest('hex'),keys:Object.entries(actual).filter(([key,value])=>canonical(value)!==canonical(wanted[key as keyof typeof wanted])).map(([key])=>key)}];
  });
  expect(decoded.records.filter(row=>row.source!=='proofs')).toHaveLength(expected.size);
  if(differences.length&&process.env.BANK_LEDGER_CAPACITY_REPORT)writeFileSync(process.env.BANK_LEDGER_CAPACITY_REPORT+'.differences.json',JSON.stringify(differences.slice(0,10)));expect(differences.length).toBe(0);
  expect(evidence.proofs).toBe(JSON.parse(material).membership.transport.publicOriginals.length);expect(evidence.target).toHaveLength(1);if(process.env.BANK_LEDGER_CAPACITY_REPORT)writeFileSync(process.env.BANK_LEDGER_CAPACITY_REPORT,JSON.stringify(evidence,null,2));
  if(preparedLedger)expect(evidence.records).toBe(preparedLedger.diagnostics.recordCount+evidence.proofs);
  expect(Buffer.byteLength(html)).toBeLessThan(32*1024*1024);expect(html.includes(evidence.target[0].title)).toBe(true);
 },20000);
});

it('reopens more than 100,000 combined display rows while retaining the per-packet and byte guards',async()=>{
 const packet=(source:string,count:number)=>{
  const records=Array.from({length:count},(_,i)=>({id:source+':'+i,sourceId:String(i),source,kind:'recorded',title:'Held',detail:'',authority:'public-source-projection'}));
  const raw=Buffer.from(JSON.stringify({schema:'receiz.bank.public-ledger-cache.v1',authority:'public-source-projection',records,coverage:[{source,complete:true}]}));
  return {bytes:raw.length,gzipB64u:gzipSync(raw).toString('base64url')};
 };
 const element=document.createElement('script');element.id='public-ledger-document-seed';
 const seed={schema:'bank.public-ledger.document.v1',path:'ledger',generation:'e'.repeat(64),locale:'en',timeZone:'UTC',snapshotGzip:[packet('actions',75000),packet('proofs',25001)]};
 element.textContent=JSON.stringify(seed);
 const doc=document.implementation.createHTMLDocument();doc.body.appendChild(element);
 const held=await readPublicLedgerDocumentSeed(doc);
 expect(held?.snapshot.records.length).toBe(100001);
 expect(await readPublicLedgerDocumentSeed(doc)).toBe(held);
 seed.snapshotGzip[1].bytes=64*1024*1024;
 element.textContent=JSON.stringify(seed);
 expect(await readPublicLedgerDocumentSeed(doc)).toBeNull();
},30000);
