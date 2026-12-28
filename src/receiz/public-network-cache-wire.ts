import type {PublicNetworkCache} from './public-network-cache';

/** The existing public Ledger seed format carries repeated public identity
 * context once. Packing changes only display delivery, never its records. */
const contextKeys=new Set(['sourceObservedAt','chakraDay','actionScope','actorUserId','subjectUserId','actorKaiSignature','subjectKaiSignature','actorCreatedAt','subjectCreatedAt','actorPulse','subjectPulse','actorChakraDay','subjectChakraDay','actor','subject','sender','recipient','owner','creator','fromActor','toActor','previousOwner','newOwner','fundingCohorts']);
function fieldsFor(row:PublicNetworkCache['records'][number]){const details=row.details??{};for(const key of ['fundingCohorts','causalLineage'])if(details[key]&&JSON.stringify(details[key]).length>1024)return {[key]:details[key]};return Object.fromEntries(Object.entries(details).filter(([key])=>contextKeys.has(key)));}
export function publicNetworkCacheWire(cache:PublicNetworkCache,compactActions=false){
 // Keep each row's selected context so the second pass never walks and
 // serializes the same fields again.
 const contexts=new Map<string,{fields:Record<string,unknown>;count:number;index:number}>();
 const references=cache.records.map(row=>{
  if(row.authority!=='public-source-projection'||row.origin!==undefined)throw Error('PUBLIC_LEDGER_CACHE_PRIVATE_SOURCE');
  const fields=fieldsFor(row),key=JSON.stringify(fields),prior=contexts.get(key);
  if(prior){prior.count++;return prior;}
  const context={fields,count:1,index:-1};
  contexts.set(key,context);
  return context;
 });
 const detailContexts:Record<string,unknown>[]=[];
 for(const context of contexts.values())if(context.count>1&&Object.keys(context.fields).length){
  context.index=detailContexts.length;
  detailContexts.push(context.fields);
 }
 // Only plain sequence entries can share this shape. Transfers, prices,
 // funding, additional evidence and all rich rows keep their literal fields.
 const actionContexts:[string,string,string|null][]=[];
 const actionIndexes=new Map<string,number>();
 const records=cache.records.map((row,i):Record<string,unknown>=>{
  const context=references[i];
  if(compactActions&&row.source==='actions'&&row.id==='actions:'+row.sourceId&&row.detail===''&&
     row.amountUsdCents===null&&row.sender==null&&row.recipient==null&&row.sourceUrl===null&&
     !Object.keys(row.valueOperands??{}).length&&row.title.length<=256&&
     Object.keys(row.evidence).length===2&&typeof row.evidence.entryHash==='string'&&typeof row.evidence.prevHash==='string'&&
     context.index>=0&&typeof row.details?.seq==='number'&&Number.isSafeInteger(row.details.seq)&&
     Object.keys(row.details).every(key=>key==='seq'||Object.hasOwn(context.fields,key))){
   const label:[string,string,string|null]=[row.kind,row.title,row.actor];
   const key=JSON.stringify(label);
   let index=actionIndexes.get(key);
   if(index===undefined){index=actionContexts.length;actionIndexes.set(key,index);actionContexts.push(label);}
   return {id:row.id,source:row.source,authority:row.authority,action:[
    index,context.index,row.time,row.kaiUpulse,row.pulse,row.details.seq,row.evidence.entryHash,row.evidence.prevHash,
   ]};
  }
  const selected={id:row.id,sourceId:row.sourceId,source:row.source,kind:row.kind,title:row.title,detail:row.detail,time:row.time,actor:row.actor,amountUsdCents:row.amountUsdCents,kaiUpulse:row.kaiUpulse,pulse:row.pulse,sourceUrl:row.sourceUrl,sender:row.sender,recipient:row.recipient,evidence:row.evidence,valueOperands:row.valueOperands,details:row.details,authority:row.authority};
  const packed=context.index<0?selected:{...selected,details:Object.fromEntries(Object.entries(row.details??{}).filter(([key])=>!Object.hasOwn(context.fields,key))),detailsRef:context.index};
  return Object.fromEntries(Object.entries(packed).filter(([key,value])=>value!==null&&!(key==='valueOperands'&&Object.keys(value??{}).length===0)));
 });
 // Use the seed reader's existing node table for every public delivery.
 // A key alone cannot identify a node. Preserve each distinct body, each
 // root's traversal order and coverage without mutating the held records.
 const fundingNodes:unknown[]=[],indices=new Map<string,number>();
 for(const row of records){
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
 return {schema:'receiz.bank.public-ledger-cache.v1',authority:'public-source-projection',inspectionVersion:cache.inspectionVersion,capturedAt:cache.capturedAt,records,detailContexts,coverage:cache.coverage,...(fundingNodes.length?{fundingNodes}:{}),...(actionContexts.length?{actionContexts}:{})};
}


// Keep the established v1 packet for small deliveries. For larger display
// sets, split only its row array. All parts reuse the same context tables,
// funding nodes and inspection version. An old reader must refuse the whole
// packet instead of accepting an incomplete list with complete coverage.
export const ledgerPacketRows=100_000;
export function pageLedgerRows<T extends {records:unknown[]}>(wire:T){
 if(wire.records.length<=ledgerPacketRows)return wire;
 const {records,...header}=wire,recordPages:unknown[][]=[];
 for(let start=0;start<records.length;start+=ledgerPacketRows)recordPages.push(records.slice(start,start+ledgerPacketRows));
 return {...header,recordPages,recordCount:records.length};
}
