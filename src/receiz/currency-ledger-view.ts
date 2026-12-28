import {readPublicCurrencyActivity,type PublicCurrencyActivity} from '../../node_modules/@receiz/sdk/dist/publicLedgerStatement.js';
export {readPublicCurrencyActivity,type PublicCurrencyActivity};
import type {PublicRecord} from './public-network';

export const publicCurrencyActionKinds = ['asset.issue-currency','asset.buy-currency','asset.sell-currency','asset.send-ownership','asset.manage-currency','asset.govern-currency','asset.quote-currency','asset.reserve-service-placement','asset.cancel-service-placement','asset.expire-service-placement','asset.start-service-placement','asset.complete-service-placement','asset.issue-currency-note','asset.redeem-currency-note'] as const;

const hex = (value:unknown):value is string => typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

export function needsCurrencyUnits(row:PublicRecord){
 if(row.source!=='actions'||(row.kind!=='asset.send-ownership'&&row.kind!=='asset.buy-currency'&&row.kind!=='asset.sell-currency'))return false;
 const activity=row.details?.currency;
 return !activity||typeof activity!=='object'||!('quantityMicro' in activity);
}

export type LedgerCurrencySource=Pick<PublicRecord,'source'|'authority'|'accountFlowConflict'|'sourceId'|'kind'|'evidence'|'kaiUpulse'|'pulse'|'amountUsdCents'|'details'|'valueOperands'>;

/** Preserve the recorded currency fields when the public feed returns a thin
 * projection of the exact same action. A currency quote cannot fill history. */
export function retainLedgerCurrencyActivity(known:LedgerCurrencySource|undefined,incoming:PublicRecord):PublicRecord {
 if(!known||known.source!=='actions'||incoming.source!==known.source||(incoming.authority!=='public-source-projection'&&
   (incoming.authority!=='account-source-projection'||incoming.accountFlowConflict||known.accountFlowConflict||
    known.evidence.nativeAssetSourceSha256&&incoming.evidence.nativeAssetSourceSha256&&
    known.evidence.nativeAssetSourceSha256!==incoming.evidence.nativeAssetSourceSha256))
  ||known.authority!==incoming.authority||incoming.sourceId!==known.sourceId||incoming.kind!==known.kind
  ||!known.details?.currency||incoming.details?.currency===known.details.currency)return incoming;
 const entryHash=known.evidence.entryHash;
 if(!hex(entryHash)||incoming.evidence.entryHash!==entryHash)return incoming;
 const conflicts=(before:string|null|undefined,after:string|null|undefined)=>before!=null&&after!=null&&before!==after;
 if(conflicts(known.kaiUpulse,incoming.kaiUpulse)||conflicts(known.pulse,incoming.pulse)
  ||conflicts(known.amountUsdCents,incoming.amountUsdCents)||conflicts(known.evidence.prevHash,incoming.evidence.prevHash))return incoming;
 const currency=readPublicCurrencyActivity(known.details.currency);
 if(!currency||[known.valueOperands?.assetId,known.details?.assetId,incoming.valueOperands?.assetId,incoming.details?.assetId].some(id=>id!=null&&id!==currency.assetId))return incoming;
 if(incoming.details?.currency!==undefined){
  const next=readPublicCurrencyActivity(incoming.details.currency);
  // Only a strict subset of this same accepted event may inherit its
  // richer activity. Never combine conflicting or complementary fragments.
  if(!next||next.assetId!==currency.assetId||next.symbol!==currency.symbol||
    next.priceUsdCentsPerUnit!==currency.priceUsdCentsPerUnit)return incoming;
  let richer=false;
  for(const field of ['quantityMicro','tradeUsdCents','neuronEvent','pulsesPerUnit'] as const){
   if(next[field]===currency[field])continue;
   if(next[field]!==undefined)return incoming;
   richer=true;
  }
  if(!richer)return incoming;
 }
 return {...incoming,details:{...incoming.details,currency}};
}

export type CurrencyPricePoint = Readonly<{unitMicros?:string;at:string;usdCents:string;kaiUPulse:string;pulsesPerUnit?:string}>;
export type CurrencyTrade = Readonly<{unitMicros?:string;
  id:string; side:'buy'|'sell'; at:string; kaiUPulse:string; quantityMicro:string; priceUsdCentsPerUnit:string; tradeUsdCents?:string;
}>;
type PriceHistory = readonly CurrencyPricePoint[];
const emptyTrades: readonly CurrencyTrade[] = Object.freeze([]);
const empty:PriceHistory = Object.freeze([]);
let activeLedger:{id:string;length:number;head:string;artifact:string}|undefined;
let prices = new Map<string,PriceHistory>();
const trades = new Map<string,readonly CurrencyTrade[]>();
const listeners = new Set<()=>void>();
let quoteRevision=0;
export const currencyQuoteRevision=()=>quoteRevision;

export function subscribeCurrencyPriceHistory(listener:()=>void) {
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
export const heldCurrencyPriceHistory = (assetId:string,symbol:string)=>prices.get(assetId+':'+symbol) ?? empty;
export const emptyCurrencyPriceHistory = ()=>empty;
export function heldCurrencyQuote(assetId:string,symbol:string,carriedCents:string,carriedAt?:string|null):string{
 const latest=heldCurrencyPriceHistory(assetId,symbol).at(-1);
 return latest&&(!carriedAt||Date.parse(latest.at)>=Date.parse(carriedAt))?latest.usdCents:carriedCents;
}
export const heldCurrencyTrades = (assetId:string,symbol:string)=>trades.get(assetId+':'+symbol) ?? emptyTrades;
export const emptyCurrencyTrades = ()=>emptyTrades;

export function currencyPricesAlreadySelected(artifact:string) {
  return activeLedger?.artifact===artifact;
}

/** Publish only the display projection of the shared Ledger's admitted read. */
export function retainCurrencyPriceHistory(
  source:Readonly<{id:string;history:readonly string[];artifact:string}>, next:Map<string,PriceHistory>,
  nextTrades?:Map<string,readonly CurrencyTrade[]>,
) {
  if (!source.history?.length) return;
  if (activeLedger && (source.id!==activeLedger.id || source.history[activeLedger.length-1]!==activeLedger.head)) return;
  activeLedger={id:source.id,length:source.history.length,head:source.history.at(-1)!,artifact:source.artifact};
  let changed = false;
  for(const [key,points] of next) {
    const previous=prices.get(key);
    if(previous?.length===points.length&&previous.every((point,index)=>
      point.kaiUPulse===points[index].kaiUPulse&&point.at===points[index].at&&point.usdCents===points[index].usdCents&&point.unitMicros===points[index].unitMicros&&point.pulsesPerUnit===points[index].pulsesPerUnit))continue;
    prices.set(key,points);
    changed = true;
  }
  if(changed)quoteRevision++;
  for (const [key, activity] of nextTrades ?? []) {
    const previous = trades.get(key);
    if (previous?.length === activity.length && previous.every((trade,index) => {
      const next=activity[index];
      return trade.id===next.id&&trade.side===next.side&&trade.at===next.at&&trade.kaiUPulse===next.kaiUPulse&&
       trade.quantityMicro===next.quantityMicro&&trade.priceUsdCentsPerUnit===next.priceUsdCentsPerUnit&&
       trade.tradeUsdCents===next.tradeUsdCents&&trade.unitMicros===next.unitMicros;
    })) continue;
    trades.set(key, activity);
    changed = true;
  }
  if(changed)for(const listener of listeners)listener();
}


export function executedUnitMicros(currency:PublicCurrencyActivity){
  if((currency.neuronEvent!=='buy'&&currency.neuronEvent!=='sell')||currency.tradeUsdCents===undefined||!currency.quantityMicro)return;
  const quantity=BigInt(currency.quantityMicro);
  return String((BigInt(currency.tradeUsdCents)*10000000000n+quantity/2n)/quantity);
}
export function unitDollars(micros:string){
  const amount=BigInt(micros);
  return '$'+String(amount/1000000n)+'.'+String(amount%1000000n).padStart(6,'0');
}
