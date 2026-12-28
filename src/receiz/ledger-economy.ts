import {currencyLedgerKey,ledgerCurrencyListing,type CurrencyRelations} from './ledger-currency';
import {readPublicCurrencyActivity} from './currency-ledger-view';
import {chartChange} from '../core/chart-history';
import {ledgerShareCertificate,isCertificateMovement,certificateShareValue} from './ledger-share-certificate';
import {ledgerPaymentReference} from './ledger-payment-records';
import {RECEIZ_VERSION} from './client';
import type {PublicRecord} from './public-network';
import {ledgerUsdCents,ledgerValueForRecord,ledgerValueRow,ledgerProofValueSeed,ledgerCardHistory,ledgerCardCopyValuation,type LedgerValueIndex,type LedgerValueDisplay} from './ledger-value';
import {ledgerCardCopyUsdAtPulse} from './ledger-card-copy';
import {DEFAULT_ISSUANCE_POLICY} from './canonical-market-issuance';
import type {LedgerFields} from './ledger-inspection';
import {publicSportsQuoteAtPulse} from './market-projection/project';
import {readWalletFundingAttribution,readWalletFundingLinks} from './ledger-wallet-fifo';

// Most chain references are unique. Store row positions, not a prefixed
// string and a one-element array for both hashes of every action. Buckets
// only narrow the search. Full equality still decides each relationship.
type ChainField='entryHash'|'prevHash';
class ChainLinks {
 private readonly heads:Uint32Array;
 private readonly next:Uint32Array;
 constructor(private readonly rows:readonly PublicRecord[],private readonly field:ChainField){
  this.heads=new Uint32Array(Math.min(65536,rows.length));
  this.next=new Uint32Array(rows.length);
 }
 private bucket(hash:string){
  // Avoid allocating a substring for each position. The complete hash is
  // compared in find(), including on older non-hex references.
  let bucket=0;
  for(let i=0;i<4;i++)bucket=(bucket*31+hash.charCodeAt(i))|0;
  return (bucket>>>0)%this.heads.length;
 }
 add(i:number,hash:string){
  const bucket=this.bucket(hash);
  this.next[i]=this.heads[bucket];
  this.heads[bucket]=i+1;
 }
 find(hash:string){
  const matches:PublicRecord[]=[];
  for(let pos=this.heads[this.bucket(hash)];pos;pos=this.next[pos-1]){
   const row=this.rows[pos-1];
   if(row.evidence[this.field]===hash)matches.push(row);
  }
  return matches;
 }
}
type RelationIndex=Pick<CurrencyRelations,'currencies'> & Map<string,PublicRecord[]> & {entriesByHash?:ChainLinks;followingByHash?:ChainLinks};
const noReferences:readonly string[]=[];
function references(record:PublicRecord){
 const v=record.valueOperands;
 if(!v?.assetId&&!v?.marketItemId&&!v?.objectId&&!v?.collectibleId&&!record.evidence.objectId&&!record.details?.fundingLinks&&!record.details?.fundingAttribution)return noReferences;
 const funding=[...(readWalletFundingLinks(record.details?.fundingLinks)??[]),...(readWalletFundingAttribution(record.details?.fundingAttribution)?.parts.flatMap(part=>part.sources)??[])];
 return [...new Set([v?.assetId,v?.marketItemId,v?.objectId,v?.collectibleId,record.evidence.objectId,...funding.flatMap(source=>[source.assetId,source.marketItemId])].filter((key):key is string=>!!key))];
}
export function indexLedgerRelations(records:readonly PublicRecord[],publicCurrencies?:CurrencyRelations['currencies']):RelationIndex {
 const index:RelationIndex=new Map();
 const put=(key:string,record:PublicRecord)=>{const rows=index.get(key);if(rows)rows.push(record);else index.set(key,[record]);};
 for(const record of records){
  for(const key of references(record))put(`object:${key}`,record);
  const listing=ledgerCurrencyListing(record),currency=readPublicCurrencyActivity(record.details?.currency);
  if(listing||currency){
   const assetId=listing?.asset.id??currency!.assetId,symbol=listing?.currency.symbol??currency!.symbol;
   const identities=index.currencies??=new Map(),known=identities.get(assetId);
   if(known&&known.symbol!==symbol)identities.set(assetId,null);
   else if(known===undefined||known&&listing&&!known.item?.artworkUrl)
    identities.set(assetId,{assetId,symbol,item:listing?.item??(publicCurrencies?.get(assetId)?.symbol===symbol?publicCurrencies.get(assetId)?.item:undefined)});
  }
  if(listing)put(currencyLedgerKey(listing.asset.id,listing.currency.symbol),record);
  else if(currency)put(currencyLedgerKey(currency.assetId,currency.symbol),record);
  if(record.evidence.transferId)put(`transfer:${record.evidence.transferId}`,record);
  const payment=ledgerPaymentReference(record);if(payment&&payment!==record.evidence.transferId)put(`transfer:${payment}`,record);
 }
 // Insert backwards to preserve display order even for forks.
 for(let i=records.length-1;i>=0;i--){
  const {entryHash,prevHash}=records[i].evidence;
  if(entryHash)(index.entriesByHash??=new ChainLinks(records,'entryHash')).add(i,entryHash);
  if(prevHash)(index.followingByHash??=new ChainLinks(records,'prevHash')).add(i,prevHash);
 }
 return index;
}
export function ledgerRelatedRecords(record:PublicRecord,index:RelationIndex){
 const related=new Map<string,{record:PublicRecord;relation:string}>();
 const include=(candidate:PublicRecord,relation:string)=>{
  if(candidate.id!==record.id&&!related.has(candidate.id))related.set(candidate.id,{record:candidate,relation});
 };
 const add=(key:string,relation:string)=>{for(const candidate of index.get(key)??[])include(candidate,relation);};
 const {prevHash,entryHash}=record.evidence;
 if(prevHash)for(const row of index.entriesByHash?.find(prevHash)??[])include(row,'Previous entry');
 if(entryHash)for(const row of index.followingByHash?.find(entryHash)??[])include(row,'Following entry');
 if(record.evidence.transferId)add(`transfer:${record.evidence.transferId}`,'Same transfer reference');
 const payment=ledgerPaymentReference(record);if(payment&&payment!==record.evidence.transferId)add(`transfer:${payment}`,'Same transfer reference');
 for(const key of references(record))add(`object:${key}`,'Same object reference');
 const listing=ledgerCurrencyListing(record),currency=readPublicCurrencyActivity(record.details?.currency);
 if(listing)add(currencyLedgerKey(listing.asset.id,listing.currency.symbol),'Same currency');
 else if(currency)add(currencyLedgerKey(currency.assetId,currency.symbol),'Same currency');
 return [...related.values()];
}
const valueRow=ledgerValueRow;
export function ledgerCurrentAssetValue(record:PublicRecord,index:LedgerValueIndex|null,evaluationPulse?:number):LedgerValueDisplay|null {
 if(readPublicCurrencyActivity(record.details?.currency)||ledgerCurrencyListing(record))return null;
 if(isCertificateMovement(record.kind)){
  const facts=ledgerShareCertificate(record);if(!facts)return null;
  const unit=ledgerCurrentAssetValue({...record,kind:'market-asset',source:'proofs',sourceId:record.valueOperands?.proofValuation?.marketItemId??facts.marketItemId??record.sourceId},index,evaluationPulse);
  if(!unit||unit.amountUsdCents===null)return null;
  const {comparison,...base}=unit,amountUsdCents=certificateShareValue(unit.amountUsdCents,facts.shareQuantityMicro),previous=comparison?certificateShareValue(comparison.amountUsdCents,facts.shareQuantityMicro):null,change=previous===null?null:chartChange(previous,amountUsdCents);
  return{...base,amountUsdCents,...(comparison&&previous!==null&&change?.percent!==null&&change?.percent!==undefined?{comparison:{pulse:comparison.pulse,amountUsdCents:previous,percent:change.percent}}:{})};
 }
 const copy=ledgerCardCopyValuation(record,index,true),pulse=Math.max(evaluationPulse??index?.evaluationPulse??index?.source.serverPulse??0,copy?.copy.valuationPulse??0);
 if(!Number.isSafeInteger(pulse)||pulse<0||pulse>1e10)return null;
 if(copy){const usd=ledgerCardCopyUsdAtPulse(copy,pulse),amount=usd===undefined?undefined:ledgerUsdCents(usd);return amount===undefined?null:{basis:'live-model',amountUsdCents:amount,pulse:String(pulse),considerationUsdCents:null};}
 if(!index)return null;
 const row=valueRow(record,index);
 if(ledgerProofValueSeed(record,index,row)?.kind==='sigil'){
  const value=ledgerValueForRecord({...record,source:'proofs',sourceId:record.valueOperands?.proofValuation?.marketItemId??record.sourceId,kind:'market-asset'},evaluationPulse===undefined?index:{...index,evaluationPulse:pulse});
  return value.basis==='intrinsic-model'?{...value,basis:'live-model'}:null;
 }
 if(!row)return null;
 if(row.source==='sports-economy-card'){
  const history=ledgerCardHistory(record,index,row);
  // Only the priced representative's seed supports this individual quote.
  // Another copy in the same group must not inherit its current price.
  if(!history||history.copy.claimHash!==row.seed)return null;
  const amount=ledgerUsdCents(publicSportsQuoteAtPulse(row,pulse));
  return amount!==undefined?{basis:'live-model',amountUsdCents:amount,pulse:String(pulse),considerationUsdCents:null}:null;
 }
 return null;
}
function calculateLedgerValuationContext(record:PublicRecord,index:LedgerValueIndex|null,value:LedgerValueDisplay):LedgerFields|null {
 if(value.basis==='card-snapshot')return {sdk:RECEIZ_VERSION,calculationKind:'carried-card-snapshot',evaluationPulse:value.pulse!,cardValueUsdCents:value.amountUsdCents!,source:'Selected event value inputs',rounding:'Exact carried cents; no current-price substitution'};
 const row=valueRow(record,index),copy=ledgerCardCopyValuation(record,index);
 const common:LedgerFields=index&&row?{sdk:RECEIZ_VERSION,projectionDigest:index.source.proofObjectHash,projectionObservedAt:index.source.generatedAt,projectionPulse:index.source.serverPulse,valuationRow:row.id,source:row.source}:{sdk:RECEIZ_VERSION,projectionPulse:copy?.copy.valuationPulse??index?.evaluationPulse??index?.source.serverPulse??0,source:record.valueOperands?.proofValuation?'Carried proof-object valuation inputs':'Carried native individual-copy display model'};
 if(value.basis==='card-model'){
  const history=ledgerCardHistory(record,index,row),pulse=Number(value.pulse),usesHistory=history&&pulse>=history.issue&&pulse<=history.until;
  if(copy&&!usesHistory){const context:LedgerFields=record.valueOperands?.cardValuation?{sdk:RECEIZ_VERSION,projectionPulse:copy.copy.valuationPulse,source:'Carried native individual-copy display model'}:common;return {...context,calculationKind:'native-copy-valuation-projection',evaluationPulse:value.pulse!,sealedCopy:JSON.parse(JSON.stringify(copy.copy)) as LedgerFields,issuePulse:copy.issue,observationPulse:copy.copy.valuationPulse,valuationFunction:'SportsCardPremiumValueChart.sportsCardHistoricalLivePulseChartPoint → sportsArenaLiveValueMotionAtPulse',rounding:'Math.round(native copy USD × 100)',meaning:'Deterministic individual-copy model evaluated at the event pulse'};}
  if(!history)return null;
  return {...common,calculationKind:'native-card-history-projection',evaluationPulse:value.pulse!,collectibleId:history.copy.collectibleId,claimHash:history.copy.claimHash,sealedAt:history.copy.sealedAt,birthUsdValue:history.birth,issuePulse:history.issue,observationPulse:history.until,observation:JSON.parse(JSON.stringify(history.observation)) as LedgerFields,valuationFunction:'SportsCardPremiumValueChart.sportsCardHistoricalLivePulseChartPoint → sportsArenaLiveValueMotionAtPulse',rounding:'Math.round(native historical USD × 100)',meaning:'Deterministic source-model projection at the event pulse; not a recorded transaction quote or sale price'};
 }
 if(!index)return null;
 const seed=ledgerProofValueSeed(record,index,row);
 if(value.basis!=='intrinsic-model'||seed?.kind!=='sigil')return row?{...common,calculationKind:'source-context',sourceValueUsd:row.marketUsdValue}:null;
 return {...common,...(ledgerShareCertificate(record)?{shareQuantityMicro:ledgerShareCertificate(record)!.shareQuantityMicro,shareValueFormula:'floor(unit USD cents × moved shares in micro-units / 1,000,000)'}:{}),evaluationPulse:value.basis==='intrinsic-model'&&value.pulse?value.pulse:String(index.evaluationPulse??index.source.serverPulse),seed:Object.fromEntries(Object.entries(seed).filter(([,v])=>v!==null&&v!==undefined)) as LedgerFields,intrinsicFunction:'@receiz/sdk/valuation.computeIntrinsicUnsigned',quoteFunction:'canonical-market-issuance.quotePhiForUsd',quote:{referenceUsd:100,currentStreakDays:0,lifetimeUsdSoFar:0,plannedHoldBeats:0},policy:JSON.parse(JSON.stringify(DEFAULT_ISSUANCE_POLICY)) as LedgerFields,rounding:'Math.round(valuePhi × usdPerPhi × 100)'};
}
export function ledgerValuationContext(record:PublicRecord,index:LedgerValueIndex|null,value?:LedgerValueDisplay):LedgerFields|null{
 if(readPublicCurrencyActivity(record.details?.currency)||ledgerCurrencyListing(record))return null;
 const transfer=/transfer|send|payment_sent|payment_received/i.test(record.kind);
 if(transfer&&index?.valuationTraces.has(record))return index.valuationTraces.get(record)??null;
 const resolved=value??ledgerValueForRecord(record,index),recorded=transfer||(record.source!=='proofs'&&record.kind!=='market-asset');
 const held=recorded?index?.recordedValuationTraces.get(record):undefined;
 if(held&&held.source===index?.source&&held.value===resolved)return held.context;
 const context=calculateLedgerValuationContext(record,index,resolved);
 if(transfer)index?.valuationTraces.set(record,context);
 if(recorded&&index)index.recordedValuationTraces.set(record,{source:index.source,value:resolved,context});
 return context;
}
