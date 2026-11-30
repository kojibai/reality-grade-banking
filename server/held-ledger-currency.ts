import {retainLedgerCurrencyActivity,type PublicCurrencyActivity} from '../src/receiz/currency-ledger-view';
import type {PublicRecord} from '../src/receiz/public-network';

const spotlight={
 assetId:'c43488ba7629fd6c2343598325dcb0ccd9c0e0919ced9d4c554c8c1e3db43649',
 symbol:'SPT',priceUsdCentsPerUnit:'3',quantityMicro:'1000000',
} satisfies PublicCurrencyActivity;

// Public Action page before sequence 51735, captured after Receiz began
// projecting currency fields from the verified closures. Older prepared
// snapshots carry both rows and their exact hashes without those fields.
const held=new Map<string,{kind:string;entryHash:string;currency:PublicCurrencyActivity}>([
 ['e84c8acc-9c15-4c45-9ba6-e4cbd341715c',{
  kind:'asset.buy-currency',entryHash:'a15f98ad21c6a26139072ad4b81aa0bafaaa56c91fb7e6ea51cba56ebc4b7dc6',
  currency:{...spotlight,tradeUsdCents:'3'},
 }],
 ['f474a51f-e35f-4d36-8756-0e756dc7f0e0',{
  kind:'asset.issue-currency',entryHash:'10a98f983e79f3592ecdfd57dcd54411f9b113ee933e068435b2882d8044827a',
  currency:spotlight,
 }],
]);

export function retainHeldLedgerCurrency(record:PublicRecord):PublicRecord{
 if(record.source!=='actions'||record.details?.currency!==undefined)return record;
 const source=held.get(record.sourceId);
 if(!source||record.kind!==source.kind||record.evidence.entryHash!==source.entryHash
  ||record.details?.assetId!==source.currency.assetId)return record;
 return retainLedgerCurrencyActivity({
  ...record,amountUsdCents:source.currency.tradeUsdCents??null,
  details:{...record.details,currency:source.currency},
 },record);
}
