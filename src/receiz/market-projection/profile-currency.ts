import {heldCurrencyPriceHistory} from '../currency-ledger-view';
import {shareCapitalizationUsdCents} from '../market-share-inventory';
import type {PublicNativeAssetBinding} from '../native-asset-public-binding';

/** The existing native binding supplies quantity, independently of a
 * collectible's sigil valuation. Transfer only held prices to the worker. */
export function profileCurrency(asset:PublicNativeAssetBinding){
 const {symbol,supplyMicro,priceUsdCentsPerUnit,adaptiveSupply}=asset.currency!;
 return {id:asset.id,issuance:asset.issuanceSourceSha256,head:asset.headSourceSha256,
  symbol,supplyMicro,priceUsdCentsPerUnit,adaptiveSupply:adaptiveSupply??asset.currency?.issueOnPurchase,prices:heldCurrencyPriceHistory(asset.id,symbol)};
}
export type ProfileCurrency=ReturnType<typeof profileCurrency>;

export function currencyContribution(currency:ProfileCurrency,at?:number){
 const {prices,supplyMicro,symbol}=currency;
 let end=prices.length;
 if(at!==undefined){
  // The current adaptive quantity cannot supply an earlier quantity.
  if(currency.adaptiveSupply)return null;
  const tick=BigInt(at)*1000000n;
  let start=0;
  while(start<end){
   const mid=(start+end)>>>1;
   if(BigInt(prices[mid].kaiUPulse)<=tick)start=mid+1;
   else end=mid;
  }
  if(!end&&currency.head!==currency.issuance)return null;
 }
 const price=prices[end-1],unitPriceUsdCents=price?.usdCents??currency.priceUsdCentsPerUnit;
 return {symbol,quantityMicro:supplyMicro,unitPriceUsdCents,sourceKaiUPulse:price?.kaiUPulse,
  usdCents:shareCapitalizationUsdCents(unitPriceUsdCents,supplyMicro)};
}
