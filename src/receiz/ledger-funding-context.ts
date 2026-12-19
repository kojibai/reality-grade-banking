import type {PublicRecord} from './public-network';
import type {LedgerFields} from './ledger-inspection';
import type {LedgerFundingTrace,LedgerCausalStep} from './ledger-funding-trace';
import {readWalletFundingAttribution,type WalletFundingAttribution} from './ledger-wallet-fifo';
export type FundingRef={kind:'credit'|'debit'|'transfer'|'note'|'proof-basis'|'source-context';id:string};
export type FundingNode={ref:FundingRef;parents:FundingRef[];amountUsdCents?:string;amountPhiMicro?:string;kaiUpulse?:string;occurredAt?:string;source?:string;role?:string;objectIds?:string[];originalDigest?:string;attribution?:WalletFundingAttribution;proofBasis?:LedgerFields;parentRoles?:Record<string,string>};
export type LedgerFundingContext={schema:'receiz.wallet.funding-context.v1';root:FundingRef;nodes:Record<string,FundingNode>;coverage:{status:'complete'|'incomplete';missing:FundingRef[];continuations:FundingRef[]}};
const object=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const uint=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9]\d{0,38})$/.test(v);
const key=(r:FundingRef)=>r.kind+':'+r.id;
function ref(raw:unknown):FundingRef|undefined{const v=object(raw);if(['credit','debit','transfer','note','proof-basis','source-context'].includes(String(v.kind))&&typeof v.id==='string'&&v.id.length>0&&v.id.length<=512&&/^[a-zA-Z0-9_.:-]+$/.test(v.id))return{kind:v.kind as FundingRef['kind'],id:v.id};}
const objectId=(v:unknown):v is string=>typeof v==='string'&&(/^(profile:[a-zA-Z0-9_.-]+:)?[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$/.test(v)||/^[a-fA-F0-9]{64}$/.test(v));
const sources=new Set(['stripe_checkout_wallet_deposit','stripe_checkout_connect_payment','stripe_checkout_profile_original_download','wallet_deposit','stripe_origin','profile_rollup_seed','chat_transfer','note_claim','note_mint','market_buy','market_sell','asset_backing','asset_backing_redemption','market_trade','delegated_wallet_transfer','sigil_upload_claim','bank_connected_note_allocate','bank_connected_note_redeem','bank_connected_note_cancel']);
const reserveSources=new Set(['stripe_checkout_wallet_deposit','stripe_checkout_connect_payment','stripe_checkout_profile_original_download','wallet_deposit','stripe_origin']);
type Page={nodes:Record<string,FundingNode>;roots:Map<string,FundingRef>;coverage:Record<string,unknown>};
const pages=new WeakMap<object,Page>();
const closures=new WeakMap<object,Map<string,LedgerFundingContext>>();
function page(raw:unknown,heldPage?:Page):Page|undefined{
 const v=object(raw);if(v.schema!=='receiz.wallet.funding-context.v1')return;const held=pages.get(v);if(held)return held;
 if(Object.keys(object(v.nodes)).length>10001)return;
 const nodes:Record<string,FundingNode>=Object.create(null);
 for(const [id,rawNode]of Object.entries(object(v.nodes))){
  // A display marker can extend an already-read graph. Only reuse the
  // identical normalized node at this key. Parse all new or replaced input.
  if(rawNode&&heldPage?.nodes[id]===rawNode){nodes[id]=heldPage.nodes[id];continue;}
  const n=object(rawNode),own=ref(n.ref);if(!own||key(own)!==id||!Array.isArray(n.parents)||n.parents.length>10001)return;
  const parents=n.parents.map(ref);if(parents.some(v=>!v))return;
  const node:FundingNode={ref:own,parents:parents as FundingRef[]};
  for(const field of ['amountUsdCents','amountPhiMicro','kaiUpulse']as const)if(uint(n[field]))node[field]=n[field];
  if(typeof n.occurredAt==='string'&&n.occurredAt.length<65&&Number.isFinite(Date.parse(n.occurredAt)))node.occurredAt=n.occurredAt;
  if(typeof n.source==='string'&&sources.has(n.source))node.source=n.source;
  if(['source-frontier','native-proof-basis','recorded-source-basis','calculated-attribution','recorded-funding'].includes(String(n.role)))node.role=String(n.role);
  if(Array.isArray(n.objectIds)&&n.objectIds.every(objectId))node.objectIds=[...new Set(n.objectIds)] as string[];
  if(typeof n.originalDigest==='string'&&/^[a-f0-9]{64}$/.test(n.originalDigest))node.originalDigest=n.originalDigest;
  const basis=object(n.proofBasis);if(uint(basis.computedKaiPulse)&&typeof basis.projectedAt==='string'&&Number.isFinite(Date.parse(basis.projectedAt))&&typeof basis.membershipDigest==='string'&&/^[a-f0-9]{64}$/.test(basis.membershipDigest)&&typeof basis.projectorDigest==='string'&&/^[a-f0-9]{64}$/.test(basis.projectorDigest)){
   node.proofBasis={computedKaiPulse:basis.computedKaiPulse,projectedAt:basis.projectedAt,membershipDigest:basis.membershipDigest,projectorDigest:basis.projectorDigest};
   if(Array.isArray(basis.unresolvedContributions)&&basis.unresolvedContributions.length)node.proofBasis.unresolvedContributions=['lawful-action'];
  }
  const attribution=readWalletFundingAttribution(n.attribution);if(attribution)node.attribution=attribution;
  const relations:Record<string,string>={};for(const p of node.parents){const value=object(n.parentRoles)[key(p)];if(['source-context','funding-source','proof-membership'].includes(String(value)))relations[key(p)]=String(value);}if(Object.keys(relations).length)node.parentRoles=relations;
  nodes[id]=node;
 }
 const roots=new Map<string,FundingRef>();for(const r of Object.values(object(v.roots))){const value=ref(r);if(value)roots.set(key(value),value);}const single=ref(v.root);if(single)roots.set(key(single),single);
 const result={nodes,roots,coverage:object(v.coverage)};pages.set(v,result);return result;
}
/** Reads the existing SDK disclosure once. It grants no proof admission or
 * spending authority and never performs IO. Exact roots control every join. */
export function readLedgerFundingContext(raw:unknown,eventId?:string):LedgerFundingContext|undefined{
 const parsed=page(raw);if(!parsed)return;
 const root=eventId?parsed.roots.get(eventId)??parsed.roots.get('transfer:'+eventId)??parsed.roots.get('debit:'+eventId)??parsed.roots.get('credit:'+eventId)??parsed.roots.get('note:'+eventId):parsed.roots.size===1?[...parsed.roots.values()][0]:undefined;if(!root)return;
 const held=closures.get(raw as object)?.get(key(root));if(held)return held;
 const missing=new Map<string,FundingRef>(),continuations=new Map<string,FundingRef>(),active=new Set<string>(),done=new Set<string>();
 // Reuse the actual reference on entry and its computed key on exit.
 const stack:(FundingRef|string)[]=[root];
 while(stack.length){
  const current=stack.pop()!;
  if(typeof current==='string'){active.delete(current);done.add(current);continue;}
  const id=key(current);
  if(active.has(id)){missing.set(id,current);continue;}if(done.has(id))continue;
  const node=parsed.nodes[id];if(!node){missing.set(id,current);continue;}
  if(node.proofBasis?.unresolvedContributions)missing.set('unresolved:'+id,{kind:'proof-basis',id:'unresolved:'+id});
  if(!node.parents.length&&!node.objectIds?.length&&!node.originalDigest&&!node.proofBasis&&!reserveSources.has(node.source??''))missing.set(id,current);
  active.add(id);stack.push(id);for(const parent of node.parents)stack.push(parent);
 }
 const carried=object(parsed.coverage[key(root)]??parsed.coverage);for(const value of Array.isArray(carried.continuations)?carried.continuations:[]){const r=ref(value);if(r&&!parsed.nodes[key(r)]){continuations.set(key(r),r);missing.delete(key(r));}}
 const nodes:Record<string,FundingNode>=Object.create(null);for(const id of done)nodes[id]=parsed.nodes[id];
 const result:LedgerFundingContext={schema:'receiz.wallet.funding-context.v1',root,nodes,coverage:{status:missing.size||continuations.size?'incomplete':'complete',missing:[...missing.values()],continuations:[...continuations.values()]}};
 const retained=closures.get(raw as object)??new Map<string,LedgerFundingContext>();retained.set(key(root),result);closures.set(raw as object,retained);
 pages.set(result,{nodes,roots:new Map([[key(root),root]]),coverage:result.coverage});closures.set(result,new Map([[key(root),result]]));
 return result;
}
const walletEntryId=(record:PublicRecord)=>record.sourceId.replace(/^wallet_ledger:/,'');
function creditReference(record:PublicRecord){
 if(record.source==='wallet'&&record.amountUsdCents!==null&&record.kind!=='debit'&&record.accountFlow!=='out'&&object(record.details?.fundingOrigin).direction!=='debit')return 'credit:'+walletEntryId(record);
}
function fundingContextForRecord(record:PublicRecord,raw:unknown){
 const credit=creditReference(record),note=record.evidence.noteId??record.details?.noteId;
 return readLedgerFundingContext(raw,record.evidence.transferId??walletEntryId(record))
  ??(credit?readLedgerFundingContext(raw,credit):undefined)
  ??(typeof note==='string'?readLedgerFundingContext(raw,note):undefined);
}
function matchingFundingRoot(record:PublicRecord,context:LedgerFundingContext){
 const root=context.nodes[key(context.root)];
 if(!root||root.amountUsdCents!==record.amountUsdCents||record.valueOperands?.amountPhiMicro&&root.amountPhiMicro!==record.valueOperands.amountPhiMicro)return;
 if(context.root.kind==='credit'){
  if(key(context.root)!==creditReference(record))return;
  if(root.kaiUpulse&&record.kaiUpulse&&root.kaiUpulse!==record.kaiUpulse)return;
  if(root.kaiUpulse&&record.pulse&&String(BigInt(root.kaiUpulse)/1_000_000n)!==record.pulse)return;
  if(root.occurredAt&&record.time&&Date.parse(root.occurredAt)!==Date.parse(record.time))return;
 }
 return root;
}
export function applyLedgerFundingContext(record:PublicRecord,raw:unknown,base?:LedgerFundingContext):PublicRecord{
 if(base&&!page(raw,pages.get(base)))return record;
 const context=fundingContextForRecord(record,raw);if(!context)return record;
 const root=matchingFundingRoot(record,context);if(!root)return record;
 const attribution=root.attribution;
 return{...record,details:{...record.details,fundingContext:context as unknown as LedgerFields,...(attribution?{fundingAttribution:attribution as unknown as LedgerFields,...(record.evidence.transferId?{fundingTransferId:record.evidence.transferId}:{})}:{})}};
}
/** The graph describes recorded source basis and exact parent references.
 * Ancestor payment amounts are full originals, never this payment's slice. */
export function ledgerFundingContextTrace(record:PublicRecord):LedgerFundingTrace|undefined{
 const context=fundingContextForRecord(record,record.details?.fundingContext);
 if(!context||!matchingFundingRoot(record,context))return;
 const order:FundingNode[]=[],seen=new Set<string>(),stack:{ref:FundingRef;exit:boolean}[]=[{ref:context.root,exit:false}];
 while(stack.length){const item=stack.pop()!,id=key(item.ref);if(item.exit){const node=context.nodes[id];if(node)order.push(node);continue;}if(seen.has(id))continue;seen.add(id);const node=context.nodes[id];if(!node)continue;stack.push({ref:item.ref,exit:true});for(const parent of node.parents)stack.push({ref:parent,exit:false});}
 const steps:LedgerCausalStep[]=[],origins:LedgerCausalStep[]=[];
 const representedDebits=new Set(order.filter(n=>n.ref.kind==='transfer').flatMap(n=>n.parents.map(key)));
 for(const node of order){
  for(const id of node.objectIds??[]){const step:LedgerCausalStep={id:key(node.ref)+':'+id,kind:'post_work_proof',label:'Source proof object',detail:'Original proof referenced by the recorded funding basis.',sourceId:id,...(/^[a-f0-9]{64}$/.test(id)?{contentHash:id}:{})};steps.push(step);origins.push(step);}
  if(node.ref.kind==='proof-basis'&&node.originalDigest){
   const step:LedgerCausalStep={id:key(node.ref),kind:'funding_original',label:'Funding original',detail:'Original proof preserved by the carried funding history.',sourceId:node.ref.id,sourceHash:node.originalDigest,...(node.amountUsdCents?{amountUsdCents:node.amountUsdCents}:{}),...(node.amountPhiMicro?{amountPhiMicro:node.amountPhiMicro}:{}),...(node.occurredAt?{occurredAt:node.occurredAt}:{}),...(node.kaiUpulse?{kaiUpulse:node.kaiUpulse,kaiPulse:String(BigInt(node.kaiUpulse)/1000000n)}:{})};
   steps.push(step);if(!node.parents.length)origins.push(step);
  }
  if(node.ref.kind==='source-context'||node.ref.kind==='proof-basis')continue;
  if(node.ref.kind==='debit'&&node.parents.length&&representedDebits.has(key(node.ref)))continue;
  const selected=key(node.ref)===key(context.root),payment=node.ref.kind==='transfer'||node.ref.kind==='note';
  const credit=node.ref.kind==='credit';
  const step:LedgerCausalStep={id:key(node.ref),kind:credit?(node.source==='profile_rollup_seed'?'glyph_economy_value':'wallet_credit'):selected?'wallet_debit':'transfer',label:selected?(credit?'This funding credit':'This transaction'):payment?'Parent payment':reserveSources.has(node.source??'')?'Funding deposit':'Incoming funding credit',detail:selected?(credit?'Recorded credit with its original funding references.':'Recorded payment with its original source references.'):payment?'Full amount of the original parent payment; separate from this transaction’s funding slice.':'Recorded source event preserved through the onward payment.',sourceId:node.ref.id,...(node.originalDigest?{sourceHash:node.originalDigest}:{}),...(node.amountUsdCents?{amountUsdCents:node.amountUsdCents}:{}),...(node.amountPhiMicro?{amountPhiMicro:node.amountPhiMicro}:{}),...(node.occurredAt?{occurredAt:node.occurredAt}:{}),...(node.kaiUpulse?{kaiUpulse:node.kaiUpulse,kaiPulse:String(BigInt(node.kaiUpulse)/1000000n)}:{})};steps.push(step);if(node.ref.kind==='credit'&&(reserveSources.has(node.source??'')||node.source==='profile_rollup_seed')||!selected&&node.originalDigest&&!node.parents.length)origins.push(step);
 }
 const components:LedgerFundingTrace['components']=[];for(const [field,rail]of [['settledUsdCents','reserve'],['phiUsdCents','settlement']]as const){const amount=record.valueOperands?.[field];if(amount&&BigInt(amount)>0n)components.push({rail,amountUsdCents:amount});}
 return{basis:'recorded-funding-context',boundary:context.coverage.status==='complete'?'source-origins':'origins-not-carried',valueOrigins:[],sources:origins,steps,components,context};
}

function fundingConflict():never{throw Error('Public funding evidence conflicts with its retained original.');}
/** These are read-only source projections. Missing fields may be disclosed
 * later; already recorded amounts, offsets, identities and digests cannot change. */
function mergeFundingEvidence(before:unknown,after:unknown):unknown{
 if(before===undefined)return after;if(after===undefined)return before;
 if(before===after)return before;
 if(Array.isArray(before)||Array.isArray(after)){
  if(!Array.isArray(before)||!Array.isArray(after)||before.length!==after.length)return fundingConflict();
  let merged:unknown[]|undefined;
  for(let i=0;i<before.length;i++){
   const next=mergeFundingEvidence(before[i],after[i]);
   if(next!==before[i]){merged??=before.slice();merged[i]=next;}
  }
  return merged??before;
 }
 if(before!==null&&after!==null&&typeof before==='object'&&typeof after==='object'){
  // Absent fields retain their exact previous values. Compare every
  // disclosed field, allocating only along paths with new information.
  const a=before as Record<string,unknown>,b=after as Record<string,unknown>;
  let out:Record<string,unknown>|undefined;
  for(const field of Object.keys(b)){
   const next=mergeFundingEvidence(a[field],b[field]);
   if(next!==a[field]||!Object.hasOwn(a,field)){out??={...a};out[field]=next;}
  }
  return out??before;
 }
 return fundingConflict();
}
/** The old connected-Note projection used this exact unresolved credit marker.
 * Replace only that empty marker with its now-disclosed Note original. */
function resolvedNoteParent(before:FundingNode,after:FundingNode,nodes:Record<string,FundingNode>):boolean{
 if(before.ref.kind!=='credit'||before.parents.length!==1||after.parents.length!==1||after.parents[0].kind!=='note'||!after.originalDigest)return false;
 // Older deployed readers omit these newly introduced source labels. The
 // exact recorded-credit role, Note edge and original digest are still carried.
 if(after.source===undefined?after.role!=='recorded-funding':!['bank_connected_note_redeem','bank_connected_note_cancel'].includes(after.source))return false;
 const parent=before.parents[0];if(parent.kind!=='proof-basis'||parent.id!=='original-credit:'+before.ref.id)return false;
 const marker=nodes[key(parent)];return !marker||!marker.parents.length&&Object.keys(marker).every(field=>field==='ref'||field==='parents');
}
function mergeFundingNode(before:FundingNode,after:FundingNode,knownNodes:Record<string,FundingNode>,nextNodes:Record<string,FundingNode>):FundingNode{
 if(before===after)return before;
 const {parents:a,...oldFields}=before,{parents:b,...newFields}=after;
 const fields=mergeFundingEvidence(oldFields,newFields) as Omit<FundingNode,'parents'>;
 if(a.length===b.length&&a.every((ref,i)=>ref.kind===b[i].kind&&ref.id===b[i].id)){
  return fields===oldFields?before:{...fields,parents:a};
 }
 const aKeys=new Set(a.map(key)),bKeys=new Set(b.map(key));let parents:FundingRef[];
 if(a.every(r=>bKeys.has(key(r))))parents=b;
 else if(b.every(r=>aKeys.has(key(r))))parents=a;
 else if(resolvedNoteParent(before,after,knownNodes)&&resolvedNoteParent(before,after,nextNodes))parents=b;
 else if(resolvedNoteParent(after,before,knownNodes)&&resolvedNoteParent(after,before,nextNodes))parents=a;
 else return fundingConflict();
 return {...fields,parents};
}
export function retainLedgerFundingContext(before:PublicRecord|undefined,after:PublicRecord):PublicRecord{
 if(!before||before.authority!==after.authority||before.source!==after.source||before.sourceId!==after.sourceId||before.kind!==after.kind||before.amountUsdCents!==after.amountUsdCents||before.time!==after.time||before.kaiUpulse!==after.kaiUpulse)return after;
 const known=readLedgerFundingContext(before.details?.fundingContext);if(!known)return after;
 const next=readLedgerFundingContext(after.details?.fundingContext);if(!next)return applyLedgerFundingContext(after,known);
 if(key(known.root)!==key(next.root))return after;
 const nodes={...known.nodes};for(const [id,node]of Object.entries(next.nodes))nodes[id]=nodes[id]?mergeFundingNode(nodes[id],node,known.nodes,next.nodes):node;
 return applyLedgerFundingContext(after,{...next,nodes});
}
/** Reuse ancestors delivered with other records in this same held view. Exact
 * parent references select the closure; neither page order nor a shared amount
 * creates a relationship. Anonymous rows can never inherit account-only data. */
export function retainLedgerFundingAncestors(records:readonly PublicRecord[],sources:readonly PublicRecord[]):PublicRecord[]{
 const contexts=new Map<PublicRecord,LedgerFundingContext>();
 // Keep first-seen order without allocating an array and a Set over the
 // entire public history for a small personal selection.
 for(const rows of records===sources?[records]:[records,sources])for(const record of rows){
  if(!record.details?.fundingContext||contexts.has(record))continue;
  const context=readLedgerFundingContext(record.details?.fundingContext);
  if(context)contexts.set(record,context);
 }
 if(!contexts.size)return records.slice();
 const families=new Map<PublicRecord['authority'],object>();
 function family(authority:PublicRecord['authority']){
  const held=families.get(authority);if(held)return held;
  const nodes:Record<string,FundingNode>=Object.create(null),roots=new Map<string,FundingRef>(),coverage:Record<string,unknown>=Object.create(null),seen=new Set<LedgerFundingContext>();
  for(const [record,context]of contexts){
   if(record.authority!==authority||seen.has(context))continue;
   seen.add(context);roots.set(key(context.root),context.root);coverage[key(context.root)]=context.coverage;
   for(const [id,node]of Object.entries(context.nodes)){
    nodes[id]=nodes[id]?mergeFundingNode(nodes[id],node,nodes,context.nodes):node;
    if(node.ref.kind==='credit')roots.set(id,node.ref);
   }
  }
  const raw={schema:'receiz.wallet.funding-context.v1'};pages.set(raw,{nodes,roots,coverage});families.set(authority,raw);return raw;
 }
 return records.map(record=>{
  const context=contexts.get(record);if(context?.coverage.status==='complete')return record;
  const root=context?key(context.root):creditReference(record);
  if(!root)return record;
  const next=readLedgerFundingContext(family(record.authority),root);
  if(!next)return record;
  // A missing parent may now be held, but the selected root must still agree
  // with the receipt's own amount and exact native units.
  return applyLedgerFundingContext(record,next);
 });
}
export function compactLedgerFundingContext(context:LedgerFundingContext,maxBytes=8000):LedgerFundingContext{
 const nodes:Record<string,FundingNode>={},queue=[context.root],seen=new Set<string>();let bytes=500;
 for(let i=0;i<queue.length;i++){const id=key(queue[i]);if(seen.has(id))continue;seen.add(id);const node=context.nodes[id];if(!node)continue;const size=new TextEncoder().encode(JSON.stringify({[id]:node})).length;if(bytes+size>maxBytes)continue;nodes[id]=node;bytes+=size;queue.push(...node.parents);}
 const compact=readLedgerFundingContext({...context,nodes})!;
 return{...compact,coverage:{...compact.coverage,continuations:compact.coverage.missing.filter(r=>!!context.nodes[key(r)]),missing:compact.coverage.missing.filter(r=>!context.nodes[key(r)])}};
}
