import {useSyncExternalStore} from 'react';
import {formatMoney} from '../../core/money';
import {heldCurrencyPriceHistory,unitDollars,heldCurrencyQuote,subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import type {PublicCurrencyTerms} from '../../receiz/native-asset-public-binding';

export type CurrencyMarket = {assetId:string;currency:PublicCurrencyTerms;sealedAt:string|null};

export function useCurrencyQuote({assetId,currency,sealedAt}:CurrencyMarket){
  return useSyncExternalStore(subscribeCurrencyPriceHistory,
    ()=>heldCurrencyQuote(assetId,currency.symbol,currency.priceUsdCentsPerUnit,sealedAt),
    ()=>currency.priceUsdCentsPerUnit);
}

export function CurrencyMarketPrice({className,...market}:CurrencyMarket&{className?:string}){
  const quote=useCurrencyQuote(market);
  const micros=useSyncExternalStore(subscribeCurrencyPriceHistory,
    ()=>heldCurrencyPriceHistory(market.assetId,market.currency.symbol).at(-1)?.unitMicros,()=>undefined);
  if(micros)return <strong className={className} title="Last settled trade">{unitDollars(micros)}</strong>;
  if(market.currency.issueOnPurchase&&market.currency.symbol==='NEU')return <strong className={className}>Live quote</strong>;
  return <strong className={className} title={`Market price per ${market.currency.symbol}`}>{formatMoney(quote)}</strong>;
}
