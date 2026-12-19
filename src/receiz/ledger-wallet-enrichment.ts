import {applyLedgerFundingContext,readLedgerFundingContext,retainLedgerFundingAncestors,type LedgerFundingContext} from './ledger-funding-context';
import {sameRecordedValue,type PublicRecord} from './public-network';
import {readWalletFundingAttribution,walletAttributionFitsRecord,walletFundingTimeKey,type WalletFundingAttribution} from './ledger-wallet-fifo';
import {linkWalletFundingHistory,readWalletFundingHistory,type WalletFundingHistory} from './ledger-funding-history';
import {readWalletProofCohorts,walletProofCohortForSource,type WalletProofCohort} from './ledger-wallet-cohorts';
type Context={attribution:WalletFundingAttribution;history?:WalletFundingHistory;cohorts?:WalletProofCohort[]};
type NoteGraph={graph:LedgerFundingContext;operationId?:string;fundedAtKai?:string;coordinates:{pulse:string|null;kaiUpulse:string|null}[]};
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const noteId=(record:PublicRecord)=>record.evidence.noteId??(typeof record.details?.noteId==='string'?record.details.noteId:undefined);
function atNotePulse(expected:string,pulse:unknown,kaiUpulse:unknown){
 const fits=(value:unknown,scale:bigint)=>value===null||value===undefined||typeof value==='string'&&/^\d{1,39}$/.test(value)&&BigInt(value)/scale===BigInt(expected);
 return fits(pulse,1n)&&fits(kaiUpulse,1000000n);
}
function noteFundingAgrees(parent:NoteGraph,record:PublicRecord,receipt:Record<string,unknown>){
 const root=parent.graph.nodes[parent.graph.root.kind+':'+parent.graph.root.id],funded=receipt.fundedAtKai;
 return !!root&&typeof funded==='string'&&/^\d{1,39}$/.test(funded)&&root.amountUsdCents===record.amountUsdCents&&(!record.valueOperands?.amountPhiMicro||root.amountPhiMicro===record.valueOperands.amountPhiMicro)&&(!parent.operationId||parent.operationId===receipt.operationId)&&(!parent.fundedAtKai||parent.fundedAtKai===funded)&&parent.coordinates.every(value=>atNotePulse(funded,value.pulse,value.kaiUpulse))&&atNotePulse(funded,undefined,root.kaiUpulse);
}
// Scoped to the mounted Ledger. Keep only the current public funding rows,
// never another history or any account rows.
export type PublicFundingView={current?:{inputs:PublicRecord[];outputs:PublicRecord[]}};
/** Reuse exact funding sources already held by this view. Public views never
 * inherit private context, and incomplete feeds never become FIFO inputs. */
export function enrichWalletFundingContext(records:readonly PublicRecord[],sources:readonly PublicRecord[],view?:PublicFundingView):PublicRecord[]{
 // An empty personal history has no rows to enrich. In particular, do not
 // traverse the entire public Ledger when opening a new account's history.
 if(!records.length){if(view)view.current=undefined;return [];}
 // Only wallet credits can acquire a graph without carried funding fields.
 // For a shared public history, keep the other rows out of the ancestor,
 // cohort and attribution passes. Never narrow a personal or mixed join.
 if(records===sources){
  const candidates:PublicRecord[]=[],positions:number[]=[];
  for(let i=0;i<records.length;i++){
   const record=records[i];
   if(record.authority!=='public-source-projection'){if(view)view.current=undefined;return joinFunding(records,sources);}
   const details=record.details;
   if(record.source==='wallet'||details?.fundingContext||details?.fundingCohorts||details?.fundingAttribution){
    candidates.push(record);positions.push(i);
   }
  }
  const held=view?.current;
  // A new action may shift every position without changing a single
  // funding operand. Any replacement, removal or reorder forces the join.
  const same=held&&held.inputs.length===candidates.length&&candidates.every((row,i)=>row===held.inputs[i]);
  const enriched=same?held.outputs:candidates.length?joinFunding(candidates,candidates):[];
  if(view&&!same)view.current={inputs:candidates,outputs:enriched};
  if(candidates.length===records.length)return enriched;
  const result=records.slice();
  for(let i=0;i<positions.length;i++)result[positions[i]]=enriched[i];
  return result;
 }
 if(view)view.current=undefined;
 return joinFunding(records,sources);
}
function joinFunding(records:readonly PublicRecord[],sources:readonly PublicRecord[]):PublicRecord[]{
 records=retainLedgerFundingAncestors(records,sources);
 const publicOnly=records.every(record=>record.authority==='public-source-projection');
 const byTransfer=new Map<string,Context|null>(),byNote=new Map<string,Context|null>(),byDebit=new Map<string,Context|null>(),own=new Map<PublicRecord,Context>();
 const noteGraphs=new Map<string,NoteGraph|null>();
 const sourceCohorts=new Map<string,WalletProofCohort|null>();
 const add=(map:Map<string,Context|null>,key:string|undefined,context:Context)=>{
  if(!key)return;const held=map.get(key);if(held===null)return;
  if(held&&held.attribution!==context.attribution&&JSON.stringify(held.attribution)!==JSON.stringify(context.attribution)){map.set(key,null);return;}
  map.set(key,held?{...context,history:context.history??held.history,cohorts:context.cohorts??held.cohorts}:context);
 };
 // Preserve source order and identity without concatenating two full histories.
 const distinct=new Set<PublicRecord>();
 for(const rows of [sources,records])for(const record of rows){
  if(publicOnly&&record.authority!=='public-source-projection')continue;
  if(record.details?.fundingContext||record.details?.fundingCohorts||record.details?.fundingAttribution)distinct.add(record);
 }
 for(const record of distinct){
  const note=noteId(record),receipt=object(record.details?.noteReceipt),debit=record.sourceId.replace(/^wallet_ledger:/,'');
  const graph=note&&record.source==='wallet'?readLedgerFundingContext(record.details?.fundingContext):undefined;
  if(note&&graph&&record.source==='wallet'&&['note_mint','offline_cash_allocate'].includes(String(record.details?.ledgerEntryKind??record.kind))&&(!receipt.debitLedgerId||receipt.debitLedgerId===debit)){
   const key=note+':'+debit,value:NoteGraph={graph,coordinates:[{pulse:record.pulse,kaiUpulse:record.kaiUpulse}],...(typeof receipt.operationId==='string'?{operationId:receipt.operationId}:{}),...(typeof receipt.fundedAtKai==='string'?{fundedAtKai:receipt.fundedAtKai}:{})},before=noteGraphs.get(key);
   const conflict=before&&(before.graph!==graph&&JSON.stringify(before.graph)!==JSON.stringify(graph)||before.operationId&&value.operationId&&before.operationId!==value.operationId||before.fundedAtKai&&value.fundedAtKai&&before.fundedAtKai!==value.fundedAtKai);
   noteGraphs.set(key,before===null||conflict?null:before?{...value,operationId:value.operationId??before.operationId,fundedAtKai:value.fundedAtKai??before.fundedAtKai,coordinates:[...before.coordinates,...value.coordinates]}:value);
  }
  // A newly attributed debit can spend the same recorded credit as an older
  // payment. Bind its retained public proof cohort by that exact credit ID and
  // native units below; the earlier payment is not a new funding authority.
  const cohorts=readWalletProofCohorts(record.details?.fundingCohorts);
  for(const cohort of cohorts??[]){
   const before=sourceCohorts.get(cohort.creditSourceId);
   if(before===null||before===cohort)continue;
   sourceCohorts.set(cohort.creditSourceId,before&&!sameRecordedValue(before,cohort)?null:before??cohort);
  }
  const attribution=readWalletFundingAttribution(record.details?.fundingAttribution);
  if(!attribution||!walletAttributionFitsRecord(attribution,record,record.details?.fundingTransferId===record.evidence.transferId))continue;
  const history=readWalletFundingHistory(record.details?.fundingHistory,attribution),context={attribution,history,cohorts};
  own.set(record,context);add(byTransfer,attribution.transferId,context);add(byNote,attribution.noteId,context);add(byDebit,attribution.walletDebitId,context);
  for(const entry of history??[]){const parent={attribution:entry.parent,cohorts};add(byTransfer,entry.parent.transferId,parent);add(byNote,entry.parent.noteId,parent);}
 }
 const transfers=new Map([...byTransfer].flatMap(([key,value])=>value?[[key,value.attribution] as const]:[]));
 const notes=new Map([...byNote].flatMap(([key,value])=>value?[[key,value.attribution] as const]:[]));
 return records.map(record=>{
  if(record.authority==='public-source-projection'&&!record.details?.fundingContext&&!own.has(record))return record;
  const carried=own.get(record),matching=carried?.attribution.transferId?byTransfer.get(carried.attribution.transferId):record.authority==='account-source-projection'?(record.evidence.transferId?byTransfer.get(record.evidence.transferId):byDebit.get(record.sourceId.replace(/^wallet_ledger:/,''))):undefined;
  const context=carried&&matching&&(carried.attribution===matching.attribution||JSON.stringify(carried.attribution)===JSON.stringify(matching.attribution))?{...carried,history:carried.history??matching.history,cohorts:carried.cohorts??matching.cohorts}:carried??matching;
  const note=noteId(record),receipt=object(record.details?.noteReceipt),credit=record.sourceId.replace(/^wallet_ledger:/,'');
  let graph=readLedgerFundingContext(record.details?.fundingContext,record.evidence.transferId??credit)??(note?readLedgerFundingContext(record.details?.fundingContext,note):undefined);
  if(!graph&&record.authority==='account-source-projection'&&note&&receipt.noteId===note&&receipt.debitLedgerId===credit&&!receipt.creditLedgerId){
   const parent=noteGraphs.get(note+':'+credit);
   if(parent&&noteFundingAgrees(parent,record,receipt)&&atNotePulse(receipt.fundedAtKai as string,record.pulse,record.kaiUpulse)){
    record=applyLedgerFundingContext(record,parent.graph);graph=readLedgerFundingContext(record.details?.fundingContext);
   }
  }
  if(!graph&&record.authority==='account-source-projection'&&note&&receipt.noteId===note&&receipt.creditLedgerId===credit&&typeof receipt.debitLedgerId==='string'&&typeof receipt.operationId==='string'&&/^[a-f0-9]{64}$/.test(receipt.operationId)&&typeof receipt.fundedAtKai==='string'&&/^\d+$/.test(receipt.fundedAtKai)&&typeof receipt.acceptedAtKai==='string'&&/^\d+$/.test(receipt.acceptedAtKai)&&BigInt(receipt.fundedAtKai)<=BigInt(receipt.acceptedAtKai)){
   const parent=noteGraphs.get(note+':'+receipt.debitLedgerId),root={kind:'credit' as const,id:credit};
   if(parent&&noteFundingAgrees(parent,record,receipt)&&atNotePulse(receipt.acceptedAtKai,record.pulse,record.kaiUpulse)){
    record=applyLedgerFundingContext(record,{...parent.graph,root,nodes:{...parent.graph.nodes,['credit:'+credit]:{ref:root,parents:[parent.graph.root],amountUsdCents:record.amountUsdCents,amountPhiMicro:record.valueOperands?.amountPhiMicro,kaiUpulse:record.kaiUpulse??String(BigInt(receipt.acceptedAtKai)*1000000n),...(record.time?{occurredAt:record.time}:{}),source:'note_claim'}}});
    graph=readLedgerFundingContext(record.details?.fundingContext,credit);
   }
  }
  if(graph){
   // Without a cohort there is no marker to fill. Preserve the exact row
   // unless it carries stale cohort details that still have to be stripped.
   if(!sourceCohorts.size&&!Object.hasOwn(record.details??{},'fundingCohorts'))return record;
   const seen=new Set<string>(),pending=[graph.root],cohorts:WalletProofCohort[]=[];
   let resolved:LedgerFundingContext['nodes']|undefined;
   while(pending.length){const ref=pending.pop()!,key=ref.kind+':'+ref.id;if(seen.has(key))continue;seen.add(key);const node=graph.nodes[key];if(!node)continue;pending.push(...node.parents);
    const cohort=sourceCohorts.get(ref.id);
    if(ref.kind==='credit'&&node.source==='profile_rollup_seed'&&cohort&&node.amountPhiMicro===cohort.amountPhiMicro&&node.occurredAt&&walletFundingTimeKey(cohort.computedAt)!<=walletFundingTimeKey(node.occurredAt)!&&cohort.members.every(member=>!member.pulse||node.kaiUpulse&&BigInt(member.pulse)<=BigInt(node.kaiUpulse)/1000000n)){
     cohorts.push(cohort);
     // The old source rule's complete membership is already carried by this
     // exact credit and native amount. Fill only its empty legacy marker;
     // this remains reconstructed display membership, never proof admission.
     const marker=node.parents.find(parent=>parent.kind==='proof-basis'&&parent.id==='original-credit:'+node.ref.id);
     if(marker&&!(resolved??graph.nodes)['proof-basis:'+marker.id]){resolved??={...graph.nodes};resolved['proof-basis:'+marker.id]={ref:marker,parents:[],objectIds:cohort.members.map(member=>member.objectId)};}
    }
   }
   if(resolved)record=applyLedgerFundingContext(record,{...graph,nodes:resolved},graph);
   if(!cohorts.length&&!Object.hasOwn(record.details??{},'fundingCohorts'))return record;
   const details={...record.details};if(cohorts.length)details.fundingCohorts=cohorts as unknown as NonNullable<PublicRecord['details']>[];else delete details.fundingCohorts;
   return {...record,details};
  }
  if(!context||!walletAttributionFitsRecord(context.attribution,record,record.details?.fundingTransferId===record.evidence.transferId||record.authority==='account-source-projection'&&context.attribution.transferId===record.evidence.transferId))return record;
  const held=carried?.attribution??readWalletFundingAttribution(record.details?.fundingAttribution);if(held&&held.walletDebitId!==context.attribution.walletDebitId)return record;
  const linked=linkWalletFundingHistory(context.attribution,transfers,notes),history=linked&&linked.length>=(context.history?.length??0)?linked:context.history;
  const cohorts=new Map<string,WalletProofCohort|null>();
  const addCohorts=(values:WalletProofCohort[]|undefined)=>{for(const value of values??[]){const before=cohorts.get(value.creditSourceId);if(before===null||before===value)continue;cohorts.set(value.creditSourceId,before&&!sameRecordedValue(before,value)?null:before??value);}};
  addCohorts(context.cohorts);
  for(const entry of history??[]){const parent=entry.parent;addCohorts(parent.transferId?byTransfer.get(parent.transferId)?.cohorts:parent.noteId?byNote.get(parent.noteId)?.cohorts:undefined);}
  const fundingSources=[context.attribution,...(history??[]).map(entry=>entry.parent)].flatMap(value=>value.parts.flatMap(part=>part.sources));
  for(const source of fundingSources){const known=sourceCohorts.get(source.sourceId);if(known)addCohorts([known]);}
  const selected=[...cohorts.values()].filter((value):value is WalletProofCohort=>!!value);
  const boundCohorts=selected.filter(cohort=>sourceCohorts.get(cohort.creditSourceId)!==null&&fundingSources.some(source=>walletProofCohortForSource([cohort],source)));
  const details:NonNullable<PublicRecord['details']>={...record.details,fundingAttribution:context.attribution as unknown as NonNullable<PublicRecord['details']>,...(record.evidence.transferId?{fundingTransferId:record.evidence.transferId}:{}),...(history?{fundingHistory:history as unknown as NonNullable<PublicRecord['details']>[]} : {})};
  if(boundCohorts.length)details.fundingCohorts=boundCohorts as unknown as NonNullable<PublicRecord['details']>[];
  else delete details.fundingCohorts;
  return {...record,details};
 });
}
