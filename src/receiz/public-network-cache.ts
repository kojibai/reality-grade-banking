import {appendReceizCompositeMerkleLeaf,createEmptyReceizCompositeMerkleState} from '../../node_modules/@receiz/sdk/dist/compositeProofKernel.js';
import {needsCurrencyUnits,retainLedgerCurrencyActivity,type LedgerCurrencySource} from './currency-ledger-view';
import {batchSize} from './public-network-transfer';
import {ledgerPacketRows,publicNetworkCacheWire} from './public-network-cache-wire';
import {sha256} from '../../native/npm/noble--hashes@2.3.0/sha2.js';
import {bytesToHex} from '../../native/npm/noble--hashes@2.3.0/utils.js';
import { PUBLIC_SOURCES, PUBLIC_NETWORK_INSPECTION_VERSION, mergePublicRecords, type PublicRecord, type PublicSource } from './public-network';
import {safeLedgerSourceUrl} from './ledger-receipts';
import {readLedgerDetails} from './ledger-inspection';
import {readLedgerValueOperands} from './ledger-value';
import type {PublicLedgerFileReview} from './public-ledger-proof';

export interface PublicNetworkCache { appliedSeed?:string; records: PublicRecord[]; capturedAt: string | null;inspectionVersion?:number;coverage: { source: PublicSource; complete: boolean; anchorIds?: string[]; observedAt?: number }[]; }
declare const __BANK_LEGACY_TRANSFER_TERMS__:Readonly<Record<string,LedgerCurrencySource>>;
export function parsePublicNetworkCache(input: unknown,restoreDevice=false): PublicNetworkCache {
  const grouped=input as {recordPages?:unknown;records?:unknown;recordCount?:number};
  if(grouped?.recordPages!==undefined){
    const pages=grouped.recordPages,total=grouped.recordCount;
    if(!Array.isArray(pages)||grouped.records!==undefined||!Number.isSafeInteger(total)||!total||total<=ledgerPacketRows||
      pages.length!==Math.ceil(total/ledgerPacketRows)||pages.some((page,i)=>!Array.isArray(page)||page.length!==Math.min(ledgerPacketRows,total-i*ledgerPacketRows)))throw Error('PUBLIC_LEDGER_PACKET_INVALID');
    input={...grouped,records:pages.flat()};
  }
  const value = input as { schema?: string; authority?: string; inspectionVersion?:unknown;records?: (PublicRecord&{detailsRef?:unknown;action?:unknown})[]; actionContexts?:unknown[]; detailContexts?:unknown[];fundingNodes?:unknown[];capturedAt?: string; coverage?: PublicNetworkCache['coverage'] };
  if (!value || value.schema !== 'receiz.bank.public-ledger-cache.v1' || value.authority !== 'public-source-projection' || !Array.isArray(value.records) || (grouped.recordPages===undefined&&value.records.length>ledgerPacketRows) || !Array.isArray(value.coverage)) throw new Error('A public-only discovery cache is required.');
  if(value.detailContexts!==undefined&&(!Array.isArray(value.detailContexts)||value.detailContexts.length>Math.max(ledgerPacketRows,value.records.length)))throw Error('Public cache contains unsupported context.');
  const contexts=value.detailContexts?.map(readLedgerDetails);
  const pool=value.fundingNodes;
  if(pool!==undefined&&(!Array.isArray(pool)||pool.length>Math.max(ledgerPacketRows,value.records.length)))throw Error('Invalid funding node table.');
  // Charge the expanded entries against the original decoded budget, even
  // when a malformed archive repeats a large node across many small rows.
  let remaining=64*1024*1024;
  const sizes=new Map<number,number>();
  // Expand each compact display entry directly into the ordinary reader.
  // Disallow mixed forms, invalid references and unbounded shared strings.
  const labels=value.actionContexts;
  if(labels!==undefined&&(!Array.isArray(labels)||labels.length>value.records.length))throw Error('Invalid action context table.');
  const records = value.records.map(row => {
    if(row?.action!==undefined){
      const fields=row.action;
      if(row.source!=='actions'||row.authority!=='public-source-projection'||typeof row.id!=='string'||!row.id.startsWith('actions:')||
         Object.keys(row).length!==4||!Array.isArray(fields)||fields.length!==8)throw Error('Invalid compact action.');
      const [index,detailsRef,time,kaiUpulse,pulse,seq,entryHash,prevHash]=fields;
      const label=Number.isSafeInteger(index)?labels?.[index]:undefined;
      if(!Array.isArray(label)||label.length!==3||typeof label[0]!=='string'||label[0].length>128||
         typeof label[1]!=='string'||label[1].length>256||!(label[2]===null||typeof label[2]==='string'&&label[2].length<=36)||
         !Number.isSafeInteger(detailsRef)||!Number.isSafeInteger(seq)||typeof entryHash!=='string'||entryHash.length>512||
         typeof prevHash!=='string'||prevHash.length>512||time!==null&&typeof time!=='string')throw Error('Invalid action context.');
      row={id:row.id,sourceId:row.id.slice('actions:'.length),source:row.source,authority:row.authority,
        kind:label[0],title:label[1],actor:label[2],detail:'',time,kaiUpulse,pulse,amountUsdCents:null,sourceUrl:null,
        detailsRef,details:{seq},evidence:{entryHash,prevHash}};
    }
    if (!row || row.authority !== 'public-source-projection' || !PUBLIC_SOURCES.includes(row.source) || typeof row.sourceId !== 'string' || row.sourceId.length > 512 || row.id !== `${row.source}:${row.sourceId}` || typeof row.title !== 'string' || row.title.length > 4096 || typeof row.kind !== 'string' || row.kind.length > 128 || typeof row.detail !== 'string' || row.detail.length > 8192) throw new Error('Public cache contains unsupported records.');
    for (const [coordinate, max] of [[row.kaiUpulse??null, 30], [row.pulse??null, 24], [row.amountUsdCents??null, 25]] as const) if (coordinate !== null && (typeof coordinate !== 'string' || !/^(0|[1-9]\d*)$/.test(coordinate) || coordinate.length > max)) throw new Error('Public cache contains invalid display coordinates.');
    const actor = typeof row.actor === 'string' && /^[1-9A-HJ-NP-Za-km-z]{26,36}$/.test(row.actor) ? row.actor : null;
    const evidence: Record<string, string> = {};
    for (const key of ['entryHash', 'prevHash', 'transferId', 'objectId', 'proofHead', 'bundleHash', 'capsuleHash', 'claimHash', 'artifactDigest']) { const item = row.evidence?.[key]; if (typeof item === 'string' && item.length <= 512) evidence[key] = item; }
    // Keep the already supplied cross-feed reference on reopen. Dropping it
    // splits one payment into two display rows until the next live read.
    const publicTransferId=row.evidence?.publicTransferId;
    if(row.source==='actions'&&row.kind==='wallet.transfer.connect'&&typeof publicTransferId==='string'&&/^tx:[a-f0-9]{24}$/.test(publicTransferId))evidence.publicTransferId=publicTransferId;
    const {detailsRef,...record}=row;
    if(detailsRef!==undefined&&(!Number.isInteger(detailsRef)||Number(detailsRef)<0||!contexts?.[Number(detailsRef)]))throw Error('Public cache contains an invalid context reference.');
    const details={...contexts?.[Number(detailsRef)],...row.details};
    const funding=details.fundingContext as {nodeRefs?:unknown;nodes?:unknown}|undefined;
    if(funding?.nodeRefs!==undefined){
      const refs=funding.nodeRefs;
      if(row.source!=='wallet'||!pool||funding.nodes!==undefined||!Array.isArray(refs)||refs.length>10001)throw Error('Invalid funding context.');
      const nodes:Record<string,unknown>=Object.create(null);
      for(const index of refs){
        const entry=Number.isSafeInteger(index)?pool[index]:undefined;
        if(!Array.isArray(entry)||entry.length!==2||typeof entry[0]!=='string'||entry[0] in nodes)throw Error('Invalid funding node reference.');
        let size=sizes.get(index);
        if(size===undefined){size=new TextEncoder().encode(JSON.stringify(entry)).length;sizes.set(index,size);}
        if((remaining-=size)<0)throw Error('Public cache exceeds capacity.');
        nodes[entry[0]]=entry[1];
      }
      Object.assign(details,{fundingContext:{...funding,nodes}});
    }
    const selected={ ...record, actor, time: row.time && Number.isFinite(Date.parse(row.time)) ? row.time : null,kaiUpulse:row.kaiUpulse??null,pulse:row.pulse??null,amountUsdCents:row.amountUsdCents??null,evidence, sourceUrl: safeLedgerSourceUrl(row.sourceUrl),details:readLedgerDetails(details),valueOperands:readLedgerValueOperands(row.valueOperands) };
    // Only upgrade old device display rows, never saved archives or proof
    // bytes. The normal writer will persist the change with its next update.
    if(restoreDevice&&selected.kind==='asset.send-ownership'&&needsCurrencyUnits(selected)&&typeof __BANK_LEGACY_TRANSFER_TERMS__!=='undefined')
      return retainLedgerCurrencyActivity(__BANK_LEGACY_TRANSFER_TERMS__[selected.id],selected);
    return selected;
  });
  return { records: mergePublicRecords([], records),inspectionVersion:Number.isInteger(value.inspectionVersion)&&Number(value.inspectionVersion)>=0&&Number(value.inspectionVersion)<=PUBLIC_NETWORK_INSPECTION_VERSION?Number(value.inspectionVersion):0,capturedAt: typeof value.capturedAt === 'string' && Number.isFinite(Date.parse(value.capturedAt)) ? value.capturedAt : null,
    coverage: value.coverage.filter(item => PUBLIC_SOURCES.includes(item.source)).map(item => ({ source: item.source, complete: item.complete === true, observedAt: Number.isSafeInteger(item.observedAt) && item.observedAt! >= 0 ? item.observedAt : undefined, anchorIds: Array.isArray(item.anchorIds) ? item.anchorIds.filter(id => typeof id === 'string' && id.startsWith(`${item.source}:`) && id.length <= 520) : undefined })) };
}
async function database(): Promise<IDBDatabase> { return new Promise((resolve, reject) => {
  const request = indexedDB.open('receiz-bank-public-projections', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('public'); request.onerror = () => reject(request.error); request.onsuccess = () => resolve(request.result);
}); }
// The existing public store owns both the root and its immutable display
// pages. Only the enclosing verified Original can admit financial history.
const pageKey=(hash:string)=>'network:'+hash;
const pageDigest=(text:string)=>bytesToHex(sha256(new TextEncoder().encode(text)));
const pageRoot=(hashes:string[])=>hashes.reduce(appendReceizCompositeMerkleLeaf,createEmptyReceizCompositeMerkleState()).root;
type Paged={schema:'bank.public-ledger.display-pages.v1';authority:'public-source-projection';pages:string[];root:string;count:number;writeGeneration:string};
function isPaged(value:unknown):value is Paged{return (value as Paged)?.schema==='bank.public-ledger.display-pages.v1';}
function restorePages(store:IDBObjectStore,header:Paged,done:(cache:PublicNetworkCache)=>void,fail:()=>void,restoreDevice=false){
 const {pages,count}=header;
 if(!Array.isArray(pages)||!Number.isSafeInteger(count)||count<=batchSize||Math.ceil(count/batchSize)!==pages.length||
    new Set(pages).size!==pages.length||pages.some(hash=>typeof hash!=='string'||!/^[0-9a-f]{64}$/.test(hash))||pageRoot(pages)!==header.root)return fail();
 const cache=parsePublicNetworkCache({...header,schema:'receiz.bank.public-ledger-cache.v1',records:[]});
 // Read newest first, in a single IDB snapshot. Pending requests are
 // bounded, and no partial result can acquire the header's coverage.
 let ordinal=pages.length;
 function read(){
  if(!ordinal){
   cache.records=mergePublicRecords([],cache.records);
   if(cache.records.length!==count)return fail();
   done(cache);return;
  }
  const index=--ordinal,hash=pages[index],request=store.get(pageKey(hash));
  request.onerror=fail;
  request.onsuccess=()=>{try{
   const text=request.result;
   if(typeof text!=='string'||pageDigest(text)!==hash)return fail();
   const rows=parsePublicNetworkCache(JSON.parse(text),restoreDevice).records;
   if(rows.length!==Math.min(batchSize,count-index*batchSize))return fail();
   cache.records.push(...rows);read();
  }catch{fail();}};
 }
 read();
}
function retainPages(store:IDBObjectStore,next:PublicNetworkCache,previous:PublicNetworkCache|null,old:Paged|undefined,generation:string){
 const {records,...metadata}=next,prior=previous?.records,pages:string[]=[];
 // Stable oldest-end boundaries keep new head entries from shifting every
 // existing page. Reuse only the same immutable rows in the same order.
 for(let end=records.length;records.length>batchSize&&end>0;end-=batchSize){
  const start=Math.max(0,end-batchSize),index=pages.length,known=old?.pages[index];
  if(known&&prior){
   const priorEnd=prior.length-index*batchSize;
   let same=Math.min(priorEnd,batchSize)===end-start;
   for(let offset=1;same&&offset<=end-start;offset++)same=records[end-offset]===prior[priorEnd-offset];
   if(same){pages.push(known);continue;}
  }
  const packet=publicNetworkCacheWire({records:records.slice(start,end),coverage:[],capturedAt:null},true);
  const text=JSON.stringify(packet),hash=pageDigest(text);
  pages.push(hash);if(hash!==known)store.put(text,pageKey(hash));
 }
 if(old){
  const retained=new Set(pages);
  for(const hash of old.pages)if(!retained.has(hash))store.delete(pageKey(hash));
 }
 if(!pages.length){
  store.put({...next,schema:'receiz.bank.public-ledger-cache.v1',authority:'public-source-projection',writeGeneration:generation},'network');
  return;
 }
 const root=pageRoot(pages);
 store.put({...metadata,schema:'bank.public-ledger.display-pages.v1',authority:'public-source-projection',pages,root,count:records.length,writeGeneration:generation},'network');
}
export function loadPublicNetworkCache(review:PublicLedgerFileReview):Promise<PublicNetworkCache|null|'unchanged'>;
export function loadPublicNetworkCache():Promise<PublicNetworkCache|null>;
export async function loadPublicNetworkCache(review?:PublicLedgerFileReview):Promise<PublicNetworkCache|null|'unchanged'> {
  try{const db=await database();try{return await new Promise<PublicNetworkCache|null|'unchanged'>((resolve,reject)=>{
   const tx=db.transaction('public'),store=tx.objectStore('public'),request=store.get('network');
   tx.onabort=request.onerror=()=>reject(Error('PUBLIC_LEDGER_CACHE_READ'));
   request.onsuccess=()=>{try{
    const input=request.result;
    if(!input)return resolve(null);
    if(review&&committedWrite?.review?.deref()===review&&input.writeGeneration===committedWrite.generation)return resolve('unchanged');
    function finish(cache:PublicNetworkCache){
     if(typeof input.appliedSeed==='string'&&/^[0-9a-f]{64}$/.test(input.appliedSeed))cache.appliedSeed=input.appliedSeed;
     cache.coverage=cache.coverage.map(item=>({...item,complete:item.complete&&Array.isArray(item.anchorIds)}));
     resolve(cache);
    }
    if(isPaged(input))restorePages(store,input,finish,()=>resolve(null),true);
    else finish(parsePublicNetworkCache(input,true));
   }catch(error){reject(error);}};
  });}finally{db.close();}}catch{return null;}
}
export async function loadPublicNetworkSeed(signal?: AbortSignal, trackDelivery=false): Promise<PublicNetworkCache | null> {
  try {
    const response = await fetch('/receiz-public-ledger.json.gz.bin', { signal, credentials: 'omit' });
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > 8 * 1024 * 1024) return null;
    const decodedByTransport = response.headers.get('content-encoding')?.includes('gzip');
    if (!decodedByTransport && typeof DecompressionStream === 'undefined') return null;
    // Keep a delivery hint for the exact compressed bytes actually received.
    // Never trust a field in the downloaded document or infer from a date.
    const digest=trackDelivery&&!decodedByTransport&&typeof TransformStream!=='undefined'?sha256.create():null;
    const stream = digest ? response.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>,Uint8Array<ArrayBuffer>>({
      transform(bytes,controller){digest.update(bytes);controller.enqueue(bytes);}
    })).pipeThrough(new DecompressionStream('gzip')) : decodedByTransport?response.body:response.body.pipeThrough(new DecompressionStream('gzip'));
    const reader = stream.getReader(); const chunks: Uint8Array[] = []; let size = 0;
    // The seed uses the same compact public wire and decoded bound as its
    // prepared document and Saved Ledger carrier. The transport stays bounded.
    try { for (;;) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > 64 * 1024 * 1024) throw new Error('Public cache exceeds capacity.'); chunks.push(chunk.value); } }
    catch (cause) { await reader.cancel().catch(() => {}); throw cause; }
    const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const parsed=parsePublicNetworkCache(JSON.parse(new TextDecoder().decode(bytes)));
    if(digest)parsed.appliedSeed=bytesToHex(digest.digest());
    return parsed;
  } catch { return null; }
}
function mergeCaches(previous:PublicNetworkCache|null,cache:PublicNetworkCache):PublicNetworkCache{
  const coverage = PUBLIC_SOURCES.map(source => {
    const incoming = cache.coverage.find(item => item.source === source), prior = previous?.coverage.find(item => item.source === source);
    return prior && (prior.observedAt ?? 0) > (incoming?.observedAt ?? 0) ? prior : incoming ?? prior ?? { source, complete: false };
  });
  // On cold entry there is no prior cohort to reconcile by source. Apply
  // the ordinary canonical merge once, including cross-source certificates.
  if(!previous)return {...cache,coverage,records:mergePublicRecords([],cache.records)};
  const records = previous.records===cache.records?cache.records:PUBLIC_SOURCES.flatMap(source => {
    const incoming = cache.coverage.find(item => item.source === source), prior = previous?.coverage.find(item => item.source === source);
    const oldRows = previous?.records.filter(row => row.source === source) ?? [], newRows = cache.records.filter(row => row.source === source);
    if (['graph', 'proofs'].includes(source)) {
      if ((prior?.observedAt ?? 0) > (incoming?.observedAt ?? 0)) return oldRows;
      if (incoming?.complete) return newRows;
    }
    return mergePublicRecords(oldRows, newRows);
  });
  const capturedAt=previous?.capturedAt&&(!cache.capturedAt||Date.parse(previous.capturedAt)>Date.parse(cache.capturedAt))?previous.capturedAt:cache.capturedAt;
  return {...cache,capturedAt,inspectionVersion:Math.max(previous?.inspectionVersion??0,cache.inspectionVersion??0),coverage,records:previous?.records===cache.records?records:mergePublicRecords([],records)};
}
// Reuse only this module's completed write, beneath the same durable generation.
// Disk readers still validate every restored cache; foreign/legacy writers force
// the existing validation/merge path. This marker admits no proof or funds.
let committedWrite:{generation:string;cache:PublicNetworkCache;review?:WeakRef<PublicLedgerFileReview>}|null=null;
const immutableSnapshots=new WeakSet<object>();
/** Ledger projections append by replacement. Protect those already-held rows
 * once, then share them with the saved snapshot instead of cloning the history. */
function retainImmutableSnapshot<T extends object>(value:T):T{
  const pending:object[]=[value];
  while(pending.length){
    const next=pending.pop()!;if(immutableSnapshots.has(next))continue;
    immutableSnapshots.add(next);
    for(const child of Object.values(next))if(child&&typeof child==='object')pending.push(child);
    Object.freeze(next);
  }
  return value;
}
async function writePublicNetworkCache(cache: PublicNetworkCache, canonicalActionIds?:ReadonlySet<string>,review?:PublicLedgerFileReview): Promise<boolean> {
  try { const db = await database(); try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('public', 'readwrite'), store = tx.objectStore('public'), read = store.get('network');
    let accepted:typeof committedWrite=null;
    read.onsuccess=()=>{try{
      const input=read.result,old=isPaged(input)?input:undefined;
      function write(previous:PublicNetworkCache|null){
       const original=previous;
       if(previous&&canonicalActionIds?.size)previous={...previous,records:previous.records.filter(record=>!canonicalActionIds.has(record.id))};
       const next=mergeCaches(previous,cache);
       const unchanged=original&&committedWrite?.cache===original&&original.records.length===next.records.length&&
        original.records.every((item,i)=>item===next.records[i])&&next.appliedSeed===original.appliedSeed&&(next.inspectionVersion??0)===(original.inspectionVersion??0)&&
        next.capturedAt===original.capturedAt&&JSON.stringify(next.coverage)===JSON.stringify(original.coverage);
       const generation=unchanged?committedWrite!.generation:crypto.randomUUID();
       accepted={generation,cache:retainImmutableSnapshot(next),review:review&&typeof WeakRef!=='undefined'?new WeakRef(review):undefined};
       if(!unchanged)retainPages(store,next,original,old,generation);
      }
      if(committedWrite&&input?.writeGeneration===committedWrite.generation)return write(committedWrite.cache);
      if(old)return restorePages(store,old,write,()=>tx.abort());
      let previous:PublicNetworkCache|null=null;
      if(input)try{previous=parsePublicNetworkCache(input);}catch{/* Ignore invalid legacy display only. */}
      write(previous);
    }catch(error){try{tx.abort();}catch{/* transaction already closed */}reject(error);}};
    tx.oncomplete = () => {if(accepted)committedWrite=accepted;resolve();}; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });return true; } finally { db.close(); } } catch { return false; /* Cache is discovery convenience, never financial authority. */ }
}
/** The existing held original, rather than a transported display flag, permits
 * correcting weaker cached duplicates. Peer writes keep their conflict guard. */
export async function savePublicLedgerDisplayCache(review:PublicLedgerFileReview,cache:PublicNetworkCache):Promise<boolean>{
 const {heldPublicLedgerFile}=await import('./public-ledger-proof');heldPublicLedgerFile(review);
 if(!review.snapshot)throw Error('PUBLIC_LEDGER_SOURCE_REQUIRED');
 const signed=new Map(review.snapshot.records.map(record=>[record.id,record])),canonicalActionIds=new Set<string>();
 for(const record of cache.records){
  if(record.source!=='actions')continue;const source=signed.get(record.sourceId);if(!source)continue;
  if(record.id!==`actions:${source.id}`||record.kind!==source.kind||record.amountUsdCents!==source.amountUsdCents||record.kaiUpulse!==source.kaiUpulse||record.pulse!==(BigInt(source.kaiUpulse)/1_000_000n).toString()||record.evidence.entryHash!==source.entryHash||record.evidence.prevHash!==source.previousHash)throw Error('PUBLIC_LEDGER_DISPLAY_SOURCE_MISMATCH');
  canonicalActionIds.add(record.id);
 }
 return writePublicNetworkCache(cache,canonicalActionIds,review);
}
let queued:PublicNetworkCache|null=null,writing:Promise<boolean>|null=null;
/** Coalesce the same task's updates immediately, then retain only the newest
 * pending snapshot during a write. No component cleanup cancels this queue. */
export function savePublicNetworkCache(cache:PublicNetworkCache,persist?:(value:PublicNetworkCache,local:()=>Promise<boolean>)=>Promise<boolean>):Promise<boolean>{
  try { queued=queued?mergeCaches(queued,cache):cache; } catch { return Promise.resolve(false); }
  if(!writing)writing=Promise.resolve().then(async()=>{
    let saved=true;
    try{
      while(queued){
        const next=queued;
        queued=null;
        const local=()=>writePublicNetworkCache(next);
        saved=await (persist?persist(next,local):local())&&saved;
      }
      return saved;
    }finally{writing=null;}
  });
  return writing;
}
