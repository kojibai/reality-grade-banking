import type {PublicRecord} from './public-network';

export const publicCurrencyActionKinds = ['asset.issue-currency','asset.buy-currency','asset.sell-currency','asset.send-ownership','asset.manage-currency','asset.govern-currency','asset.quote-currency','asset.reserve-service-placement','asset.cancel-service-placement','asset.expire-service-placement','asset.start-service-placement','asset.complete-service-placement','asset.issue-currency-note','asset.redeem-currency-note'] as const;

export type PublicCurrencyActivity = Readonly<{ assetId:string; symbol:string; neuronEvent?:'buy'|'sell'|'plan'|'usage'|'pool'; priceUsdCentsPerUnit:string; pulsesPerUnit?:string; quantityMicro?:string; tradeUsdCents?:string }>;
const object = (value:unknown):value is Record<string,unknown> => !!value&&typeof value==='object'&&!Array.isArray(value);
const exact = (value:Record<string,unknown>,keys:readonly string[]) => keys.length===Object.keys(value).length&&keys.every(key=>Object.hasOwn(value,key));
const hex = (value:unknown):value is string => typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const uint = (value:unknown):value is string => typeof value==='string'&&/^(0|[1-9][0-9]{0,39})$/.test(value);

export function readPublicCurrencyActivity(value:unknown):PublicCurrencyActivity|null {
 if(!object(value)||!exact(value,['assetId','symbol','priceUsdCentsPerUnit',...(Object.hasOwn(value,'neuronEvent')?['neuronEvent']:[]),...(Object.hasOwn(value,'pulsesPerUnit')?['pulsesPerUnit']:[]),...(Object.hasOwn(value,'quantityMicro')?['quantityMicro']:[]),...(Object.hasOwn(value,'tradeUsdCents')?['tradeUsdCents']:[])])||!hex(value.assetId)
  ||typeof value.symbol!=='string'||! /^[A-Z][A-Z0-9]{1,7}$/u.test(value.symbol)
  ||!uint(value.priceUsdCentsPerUnit)||value.priceUsdCentsPerUnit==='0'
  ||Object.hasOwn(value,'pulsesPerUnit')&&(!uint(value.pulsesPerUnit)||value.pulsesPerUnit==='0'||value.pulsesPerUnit.length>19)
  ||Object.hasOwn(value,'quantityMicro')&&(!uint(value.quantityMicro)||value.quantityMicro==='0')
  ||Object.hasOwn(value,'tradeUsdCents')&&!uint(value.tradeUsdCents))return null;
 const event=value.neuronEvent;
 if(Object.hasOwn(value,'neuronEvent')&&(value.symbol!=='NEU'||
    event!=='buy'&&event!=='sell'&&event!=='plan'&&event!=='usage'&&event!=='pool'||
    (event==='buy'||event==='sell')!==(value.tradeUsdCents!==undefined)||
    event!=='pool'&&(!uint(value.quantityMicro)||BigInt(value.quantityMicro)%1000000n!==0n)))return null;
 return Object.freeze({assetId:value.assetId,symbol:value.symbol,...(event==='buy'||event==='sell'||event==='usage'||event==='plan'||event==='pool'?{neuronEvent:event}:{}),priceUsdCentsPerUnit:value.priceUsdCentsPerUnit,...(typeof value.pulsesPerUnit==='string'?{pulsesPerUnit:value.pulsesPerUnit}:{}),...(typeof value.quantityMicro==='string'?{quantityMicro:value.quantityMicro}:{}),...(typeof value.tradeUsdCents==='string'?{tradeUsdCents:value.tradeUsdCents}:{})});
}

/** Preserve the recorded currency fields when the public feed returns a thin
 * projection of the exact same action. A currency quote cannot fill history. */
export function retainLedgerCurrencyActivity(known:PublicRecord|undefined,incoming:PublicRecord):PublicRecord {
 if(!known||known.source!=='actions'||incoming.source!==known.source||incoming.authority!=='public-source-projection'
  ||known.authority!==incoming.authority||incoming.sourceId!==known.sourceId||incoming.kind!==known.kind
  ||!known.details?.currency||incoming.details?.currency!==undefined)return incoming;
 const entryHash=known.evidence.entryHash;
 if(!hex(entryHash)||incoming.evidence.entryHash!==entryHash)return incoming;
 const conflicts=(before:string|null|undefined,after:string|null|undefined)=>before!=null&&after!=null&&before!==after;
 if(conflicts(known.kaiUpulse,incoming.kaiUpulse)||conflicts(known.pulse,incoming.pulse)
  ||conflicts(known.amountUsdCents,incoming.amountUsdCents)||conflicts(known.evidence.prevHash,incoming.evidence.prevHash))return incoming;
 const currency=readPublicCurrencyActivity(known.details.currency);
 return currency?{...incoming,details:{...incoming.details,currency}}:incoming;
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
