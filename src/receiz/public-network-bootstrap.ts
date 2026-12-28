import {retainLedgerCurrencyActivity} from './currency-ledger-view';
import {ledgerAssetTradeSide} from './ledger-asset-trade';
import {mergePublicRecords,retainGraphDate,type PublicRecord} from './public-network';
import type {PublicNetworkCache} from './public-network-cache';
import {readLedgerDetails} from './ledger-inspection';
import {readLedgerValueOperands} from './ledger-value';

/** Upgrade retained display context without reviving withdrawn public objects. */
export function restorePublicNetworkRows(cache:PublicNetworkCache|null,seed:PublicNetworkCache|null,documentRows?:readonly PublicRecord[]){
 // Both operands have already crossed the cache reader. A single operand
 // carries its canonical rows directly, including certificate references.
 if(!seed){
   if(!documentRows||!cache)return cache?.records??[];
   // Newer cached membership wins, including withdrawals. A thin row
   // still inherits its matching document proof's display date.
   const dated=new Map<string,PublicRecord>();
   for(const row of documentRows)if(row.source==='graph'&&(row.kind==='sports-event'||row.kind==='card-pack'))dated.set(row.id,row);
   let result:PublicRecord[]|undefined;
   for(let i=0;i<cache.records.length;i++){
     const row=cache.records[i];if(row.source!=='graph')continue;
     const retained=retainGraphDate(dated.get(row.id),row);
     if(retained!==row)(result??=cache.records.slice())[i]=retained;
   }
   return result??cache.records;
 }
 if(!cache)return seed.records;
 // Empty observations can still carry authoritative membership removals.
 if(!cache.records.length)return seed.records.filter(row=>!['graph','proofs'].includes(row.source)||!cache.coverage.some(item=>item.source===row.source&&item.complete));
 const held=new Map(cache?.records.map(row=>[row.id,row])??[]),seedRows=seed?.records??[],seedById=new Map(seedRows.map(row=>[row.id,row]));
 const allowedSeed=seedRows.filter(row=>!held.has(row.id)&&(!['graph','proofs'].includes(row.source)||!cache?.coverage.some(source=>source.source===row.source&&source.complete)));
 const enriched=(cache?.records??[]).map(row=>{
  const prior=seedById.get(row.id);if(!prior)return row;
  if(['entryHash','artifactDigest','proofHead'].some(key=>row.evidence[key]&&prior.evidence[key]&&row.evidence[key]!==prior.evidence[key]))return row;
  if(row.source==='graph'&&(row.kind==='sports-event'||row.kind==='card-pack'))return retainGraphDate(prior,row);
  if(ledgerAssetTradeSide(row)||/transfer|send|payment_sent|payment_received/i.test(row.kind))return mergePublicRecords([prior],[row])[0];
  const enriched=retainLedgerCurrencyActivity(prior,row);
  const details={...prior.details,...enriched.details};
  if(!enriched.details?.currency)delete details.currency;
  return {...row,details:readLedgerDetails(details),valueOperands:readLedgerValueOperands({...prior.valueOperands,...row.valueOperands})};
 });
 return mergePublicRecords(allowedSeed,enriched);
}
