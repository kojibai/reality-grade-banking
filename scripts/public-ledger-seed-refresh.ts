import {retainLedgerCurrencyActivity} from '../src/receiz/currency-ledger-view';
import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {ledgerAssetTrade} from '../src/receiz/ledger-asset-trade';
import {mergePublicRecords,recordedCoordinate,parsePublicNetworkPage} from '../src/receiz/public-network';
import {parsePublicNetworkCache} from '../src/receiz/public-network-cache';
import {publicNetworkCacheWire} from '../src/receiz/public-network-cache-wire';

const financial=['actions','wallet','graph'] as const;
const documentLimit=32*1024*1024, rawLimit=64*1024*1024, seedLimit=8*1024*1024;
const digest=/^[a-f0-9]{64}$/;

// Packaging only. The graph can already be ahead of the selected catalog.
// Compare the actual claim coordinates, not snapshot ages or row counts.
export function coversSelectedOriginals(bytes:Uint8Array,originals:readonly {id:string;livePulseSeed?:{claimPulse?:number}}[]){
 const held=parsePublicNetworkCache(JSON.parse(gunzipSync(bytes,{maxOutputLength:rawLimit}).toString('utf8')));
 const claims=new Map<string,string|null>();
 for(const row of held.records)if(row.source==='graph'&&row.kind==='market-asset')claims.set(row.sourceId,row.pulse);
 return originals.every(item=>Number.isSafeInteger(item.livePulseSeed?.claimPulse)&&
   claims.get('market-asset-'+item.id)===String(item.livePulseSeed?.claimPulse));
}

async function readDocument(response:Response) {
  const headers=response.headers;
  const revision=headers.get('x-receiz-public-material-revision');
  const state=headers.get('x-receiz-public-html-state'),coordinate=headers.get('x-receiz-public-state-coordinate');
  const pending=headers.get('x-receiz-public-pending-state-coordinate');
  const accepted=state==='current'&&pending===null||state==='retained'&&digest.test(pending??'')&&pending!==coordinate;
  if(!response.ok||!accepted||!/^text\/html(?:;|$)/i.test(headers.get('content-type')??'')
    ||!['x-receiz-public-material-revision','x-receiz-public-render-build','x-receiz-public-state-coordinate','x-receiz-public-html-sha256']
      .every(name=>digest.test(headers.get(name)??''))
    ||!response.body
    ||Number(headers.get('content-length'))>documentLimit) {
    await response.body?.cancel().catch(()=>{});
    throw Error('PUBLIC_LEDGER_SEED_DOCUMENT_UNAVAILABLE');
  }
  const reader=response.body.getReader(),hash=createHash('sha256'),decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0, html='';
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>documentLimit)throw Error('PUBLIC_LEDGER_SEED_CAPACITY');
      hash.update(value);
      html+=decoder.decode(value,{stream:true});
    }
    html+=decoder.decode();
  }finally{
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
  if(hash.digest('hex')!==headers.get('x-receiz-public-html-sha256'))throw Error('PUBLIC_LEDGER_SEED_DOCUMENT_INVALID');
  const markers=html.matchAll(/<script id="public-ledger-document-seed" type="application\/json">([^<]+)<\/script>/g);
  const [selected,extra]=markers;
  if(!selected||extra)throw Error('PUBLIC_LEDGER_SEED_DOCUMENT_INVALID');
  const seed=JSON.parse(selected[1]),packet=seed.snapshotGzip?.[0];
  if(seed.schema!=='bank.public-ledger.document.v1'||seed.path!=='observatory'||seed.generation!==revision
    ||seed.snapshotGzip?.length!==2||!packet||!Number.isSafeInteger(packet.bytes)||packet.bytes<1||packet.bytes>rawLimit
    ||typeof packet.gzipB64u!=='string'||packet.gzipB64u.length>Math.ceil(12*1024*1024*4/3)) {
    throw Error('PUBLIC_LEDGER_SEED_DOCUMENT_INVALID');
  }
  const bytes=Buffer.from(packet.gzipB64u,'base64url');
  if(bytes.toString('base64url')!==packet.gzipB64u)throw Error('PUBLIC_LEDGER_SEED_DOCUMENT_INVALID');
  const raw=gunzipSync(bytes,{maxOutputLength:rawLimit});
  if(raw.length!==packet.bytes)throw Error('PUBLIC_LEDGER_SEED_DOCUMENT_INVALID');
  return parsePublicNetworkCache(JSON.parse(raw.toString('utf8')));
}

/** Advance the bundled public display from already prepared financial history.
 * Loading a page and building from the held archive have no freshness dependency. */
export async function refreshPublicLedgerSeed(response:Response,previousBytes:Uint8Array,prepareFinancial?:()=>Promise<Uint8Array>) {
  // Only an unavailable derivative can use the existing independent public
  // producer. Never substitute for a withdrawal, damaged body or conflict.
  const missing=response.status===503&&!response.headers.has('x-receiz-public-html-withdrawn');
  if(missing&&prepareFinancial)await response.body?.cancel().catch(()=>{});
  const incoming=missing&&prepareFinancial
    ?parsePublicNetworkCache(JSON.parse(gunzipSync(await prepareFinancial(),{maxOutputLength:rawLimit}).toString('utf8')))
    :await readDocument(response);
  const held=parsePublicNetworkCache(JSON.parse(gunzipSync(previousBytes,{maxOutputLength:rawLimit}).toString('utf8')));
  if(!incoming.capturedAt||incoming.records.some(row=>row.source==='proofs'||row.origin!==undefined)
    ||!financial.every(source=>incoming.coverage.some(row=>row.source===source&&row.complete&&row.observedAt!==undefined))) {
    throw Error('PUBLIC_LEDGER_SEED_INCOMPLETE');
  }
  if(held.capturedAt&&Date.parse(incoming.capturedAt)<Date.parse(held.capturedAt))return null;
  for(const source of financial){
    const next=incoming.coverage.find(row=>row.source===source)!;
    const before=held.coverage.find(row=>row.source===source);
    if((next.observedAt??0)<(before?.observedAt??0))throw Error('PUBLIC_LEDGER_SEED_HISTORY_CONFLICT');
  }
  const incomingById=new Map(incoming.records.map(row=>[row.id,row]));
  const heldIds=new Set(held.records.map(row=>row.id));
  const sameCutoff=held.capturedAt&&Date.parse(incoming.capturedAt)===Date.parse(held.capturedAt);
  const added=incoming.records.filter(row=>!heldIds.has(row.id)).length;
  let withdrawnGraphRows=0;
  let upgraded:typeof held.records|undefined;
  const retain=held.records.filter((row,index)=>{
    if(row.source==='proofs')return true;
    const next=incomingById.get(row.id);
    if(!next){
      if(row.source!=='graph')throw Error('PUBLIC_LEDGER_SEED_HISTORY_CONFLICT');
      withdrawnGraphRows++;
      return false;
    }
    if(next.kind!==row.kind||['entryHash','prevHash','artifactDigest','proofHead'].some(key=>
      row.evidence[key]&&next.evidence[key]&&row.evidence[key]!==next.evidence[key])) {
      throw Error('PUBLIC_LEDGER_SEED_HISTORY_CONFLICT');
    }
    // The same action can gain currency facts at the same observation
    // boundary. Keep the selected record and all other fields intact.
    if(!added&&next.details?.currency&&row.source==='actions'){
      const richer=retainLedgerCurrencyActivity(next,row);
      if(richer!==row)(upgraded??=held.records.slice())[index]=richer;
    }
    return true;
  });
  if(!added&&!withdrawnGraphRows){
    if(!upgraded)return null;
    return {bytes:packLedger({...held,records:upgraded}),capturedAt:held.capturedAt,added,withdrawnGraphRows};
  }
  if(sameCutoff)return null;
  const records=mergePublicRecords(retain,incoming.records);
  for(const row of records){
    if(row.source!=='actions'||!['market.share.buy','market.share.sell'].includes(row.kind))continue;
    const trade=ledgerAssetTrade(row);
    if(!trade?.tradeId||trade.priceUsdCents===undefined||trade.shareQuantityMicro===undefined||trade.notionalUsdCents===undefined) {
      throw Error('PUBLIC_LEDGER_SEED_TRADE_DETAIL_REQUIRED');
    }
  }
  const coverage=[...incoming.coverage,...held.coverage.filter(row=>row.source==='proofs')];
  const inspectionVersion=Math.max(held.inspectionVersion??0,incoming.inspectionVersion??0);
  const bytes=packLedger({...incoming,records,coverage,inspectionVersion});
  return {bytes,capturedAt:incoming.capturedAt,added,withdrawnGraphRows};
}

// Align only missing graph claims. No action/wallet refresh, coverage
// advancement or row replacement is implied by these public additions.
export async function alignOriginalClaims(previous:Uint8Array,originals:readonly {id:string;livePulseSeed?:{claimPulse?:number}}[],readGraph:()=>Promise<unknown>){
  const held=parsePublicNetworkCache(JSON.parse(gunzipSync(previous,{maxOutputLength:rawLimit}).toString('utf8')));
  const known=new Map(held.records.filter(row=>row.source==='graph').map(row=>[row.sourceId,row]));
  const missing=new Map<string,string>();
  for(const item of originals){
    const id='market-asset-'+item.id,row=known.get(id),claim=item.livePulseSeed?.claimPulse;
    if(!Number.isSafeInteger(claim)||row&&(row.kind!=='market-asset'||row.pulse!==String(claim)))throw Error('PUBLIC_LEDGER_SELECTED_ORIGINALS_CONFLICT');
    if(!row)missing.set(id,String(claim));
  }
  if(!missing.size)return null;
  const graph=parsePublicNetworkPage('graph',await readGraph());
  const additions=graph.records.filter(row=>row.kind==='market-asset'&&missing.has(row.sourceId)&&missing.get(row.sourceId)===row.pulse);
  if(!graph.complete||additions.length!==missing.size)throw Error('PUBLIC_LEDGER_SELECTED_ORIGINALS_PENDING');
  const bytes=packLedger({...held,records:mergePublicRecords(held.records,additions)});
  return {bytes,added:additions.length};
}

function packLedger(input:ReturnType<typeof parsePublicNetworkCache>){
  const {records}=input;
  const wire=publicNetworkCacheWire(input);
  // Keep similar rows within gzip's window. The reader already restores
  // canonical order. Keep each coordinate together, including null and
  // cross-source ties, so its stable sort preserves the exact held order.
  const groups=new Map<string,typeof wire.records>();
  let last:bigint|null|undefined,group:typeof wire.records|undefined;
  for(let i=0;i<records.length;i++){
    const row=records[i],at=recordedCoordinate(row);
    if(!group||last!==at){
      group=groups.get(row.source);
      if(!group){group=[];groups.set(row.source,group);}
      last=at;
    }
    group.push(wire.records[i]);
  }
  let offset=0;
  for(const rows of groups.values())for(const row of rows)wire.records[offset++]=row;
  // Scope sharing to the local build seed. Every root, node key, order,
  // coverage and distinct version survives. Public proof bytes never change.
  const fundingNodes:unknown[]=[],indices=new Map<string,number>();
  for(const row of wire.records){
    if(row.source!=='wallet'||!row.details||typeof row.details!=='object'||!('fundingContext' in row.details))continue;
    const context=row.details.fundingContext as {nodes?:Record<string,unknown>}|undefined;
    if(!context?.nodes)continue;
    const nodeRefs=Object.entries(context.nodes).map(entry=>{
      const key=JSON.stringify(entry);
      let index=indices.get(key);
      if(index===undefined){index=fundingNodes.length;indices.set(key,index);fundingNodes.push(entry);}
      return index;
    });
    Object.assign(row,{details:{...row.details,fundingContext:{...context,nodes:undefined,nodeRefs}}});
  }
  const raw=JSON.stringify(fundingNodes.length?{...wire,fundingNodes}:wire);
  if(Buffer.byteLength(raw)>rawLimit)throw Error('PUBLIC_LEDGER_SEED_CAPACITY');
  const bytes=gzipSync(raw,{level:9});
  if(bytes.length>seedLimit)throw Error('PUBLIC_LEDGER_SEED_CAPACITY');
  return bytes;
}
