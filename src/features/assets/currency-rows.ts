import type {CurrencySendSource} from './CurrencySend';
import {nativeCurrencyPrice} from '../../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import {heldCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import type {PartialPurchase} from '../../receiz/currency-display';
import type {CurrencyObservation} from '../../receiz/currency-observations';
import type {HeldDeposit} from '../../receiz/deposit-source';
import type {NativeAssetReceipt} from '../../receiz/native-asset-protocol';
import type {PublicMarketItem} from '../../receiz/public-market';
import {issuedCurrencyListings,receiptCurrencyLabel} from './useHeldCurrencyReceipts';

type Balance = {quantity: string; kai: string; price: string; lastConfirmed?: boolean};
export type CurrencyRow = {
  id: string;
  title: string;
  symbol: string;
  balance?: Balance;
  holding?: HeldDeposit;
  historySource?: HeldDeposit;
  receipt?: NativeAssetReceipt;
  listing?: PublicMarketItem;
  displayBasis?:string|null;
  partial?:PartialPurchase;
  history?:readonly CurrencyObservation[];
  issued: boolean;
};

export function currencyPrice(row:Pick<CurrencyRow,'id'|'symbol'|'balance'|'listing'>,quotes=heldCurrencyPriceHistory(row.id,row.symbol)){
  const {balance}=row;
  const latest=quotes.at(-1);
  return latest&&(!balance||BigInt(latest.kaiUPulse)>BigInt(balance.kai))
    ?latest.usdCents:balance?.price??row.listing?.nativeAsset?.currency?.priceUsdCentsPerUnit;
}

// Only compare distinct observations. A lone quote gives a current
// valuation, never a fabricated zero return.
export function openingPrice(row:CurrencyRow,receipt?:CurrencyObservation,quotes=heldCurrencyPriceHistory(row.id,row.symbol)){
  const first=quotes[0],last=quotes.at(-1),balance=row.balance;
  if(!balance)return;
  if(receipt?.unitCents&&BigInt(receipt.kai)<BigInt(balance.kai)&&
    (!first||BigInt(receipt.kai)<=BigInt(first.kaiUPulse)))return receipt.unitCents;
  if(!first||!last)return;
  if(BigInt(first.kaiUPulse)<BigInt(balance.kai))return first.usdCents;
  if(BigInt(last.kaiUPulse)>BigInt(balance.kai))return balance.price;
}

export function currencyRows(accountUid:string|null,marketItems:readonly PublicMarketItem[],showcase:readonly PublicMarketItem[],
  sources:readonly HeldDeposit[],receipts:readonly NativeAssetReceipt[]){
    const listings = new Map<string,PublicMarketItem>();
    const rows = new Map<string,CurrencyRow>();
    const addListing = (item: PublicMarketItem) => {
      const asset = item.nativeAsset;
      if (asset?.currency && !listings.has(asset.id)) listings.set(asset.id,item);
    };
    marketItems.forEach(addListing);
    showcase.forEach(addListing);
    for (const [id,item] of issuedCurrencyListings(accountUid,marketItems,showcase)) {
      rows.set(id,{id,title:item.title,symbol:item.nativeAsset!.currency!.symbol,listing:item,issued:true});
    }
    for (const source of sources) {
      const asset = source.nativeAsset;
      if (source.kind !== 'proof' || !asset?.currency) continue;
      const listing = listings.get(asset.assetId);
      rows.set(asset.assetId,{id:asset.assetId, title:source.title, symbol:asset.symbol,
        issued:rows.get(asset.assetId)?.issued ?? false, holding:source,
        listing:listing?.nativeAsset?.currency?.symbol === asset.symbol ? listing : undefined,
        balance:{quantity:asset.quantityMicro, kai:asset.sourceKaiUPulse, price:nativeCurrencyPrice(asset.currency)}});
    }
    for (const receipt of receipts) {
      const asset = receipt.assetAfter;
      if (!asset.currency) continue;
      const listing = listings.get(asset.id);
      const previous = rows.get(asset.id);
      if (previous?.balance && BigInt(previous.balance.kai) >= BigInt(receipt.kaiUPulse)) continue;
      const request = receipt.review.request;
      const definition = request.kind === 'issue-currency' ? request.definition : undefined;
      const label=receiptCurrencyLabel(receipt);
      const symbol = listing?.nativeAsset?.currency?.symbol ?? previous?.symbol ?? label.symbol;
      if (!symbol || (!previous?.issued && !definition && (asset.status !== 'active' || asset.ownerQuantityMicro === '0'))) {
        rows.delete(asset.id);
        continue;
      }
      rows.set(asset.id,{id:asset.id, title:listing?.title ?? previous?.title ?? label.name, symbol, listing,
        historySource:previous?.holding??previous?.historySource,
        issued:previous?.issued === true || !!definition, receipt,
        balance:{quantity:asset.ownerQuantityMicro, kai:receipt.kaiUPulse, price:nativeCurrencyPrice(asset.currency), lastConfirmed:true}});
    }
    for (const [id,row] of rows) {
      if (!row.issued && row.holding?.nativeAsset?.custody === 'connected-wallet'
        && (row.balance?.quantity === '0' || row.holding.nativeAsset.status !== 'active')) rows.delete(id);
    }
    return rows;
}

export function currencyActions(selected?:CurrencyRow){
  const selectedHolding = selected?.holding;
  const selectedReceipt = selected?.receipt;
  const sendable: CurrencySendSource | null = selected && selectedReceipt?.assetAfter.status === 'active'
    && selectedReceipt.assetAfter.ownerQuantityMicro !== '0'
    ? {receipt:selectedReceipt,title:selected.title,symbol:selected.symbol}
    : !selectedReceipt && selectedHolding?.executionDigest && selectedHolding.nativeAsset?.currency
    && selectedHolding.nativeAsset.status === 'active' && selectedHolding.nativeAsset.quantityMicro !== '0'
    ? {...selectedHolding, executionDigest:selectedHolding.executionDigest, nativeAsset:selectedHolding.nativeAsset} : null;
  const position=selectedReceipt?.assetAfter??selectedHolding?.nativeAsset;
  const tradeTerms=selected&&position?.currency&&position.status==='active'?{
    symbol:selected.symbol,supplyMicro:position.supplyMicro,priceUsdCentsPerUnit:nativeCurrencyPrice(position.currency),
    ...(position.currency.policy.kind==='constant-product-pool'?{poolPricing:true as const}:{}),
    ...(position.currency.policy.quantityIncrementMicro==='1000'?{quantityIncrementMicro:'1000' as const}:{}),
  }:undefined;
  return {sendable,tradeTerms};
}
