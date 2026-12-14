import {inspectNativeCurrencySalesWindow,type NativeCurrencyPreset,type NativeCurrencySalesWindow} from '../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency.js';
import {currencyPresets} from './currency-presets.js';
/** Public routing facts only. Existing native execution reopens the accepted
 * asset head and funded offers before authorizing any transition. */
export type PublicCurrencyTerms=Readonly<{symbol:string;supplyMicro:string;priceUsdCentsPerUnit:string;preset?:NativeCurrencyPreset;poolPricing?:true;issuerControls?:true;adaptiveSupply?:true;issueOnPurchase?:true;quantityIncrementMicro?:'1000';salesWindow?:NativeCurrencySalesWindow}>;
export type PublicNativeAssetBinding=Readonly<{id:string;issuanceSourceSha256:string;headSourceSha256:string;publicCertificateSha256:string;currency?:PublicCurrencyTerms}>;
export function publicNativeAssetBinding(value:unknown):PublicNativeAssetBinding|undefined{
 if(!value||typeof value!=='object'||Array.isArray(value))return;const v=value as Record<string,unknown>,fields=['id','issuanceSourceSha256','headSourceSha256','publicCertificateSha256'];if(Object.keys(v).length!==(Object.hasOwn(v,'currency')?5:4)||!fields.every(key=>typeof v[key]==='string'&&/^[a-f0-9]{64}$/.test(v[key] as string)))return;
 if(!Object.hasOwn(v,'currency'))return Object.freeze({...v}) as PublicNativeAssetBinding;
 const currency=v.currency as Record<string,unknown>|null;
 if(!currency||typeof currency!=='object'||Array.isArray(currency)||Object.keys(currency).some(key=>!['symbol','supplyMicro','priceUsdCentsPerUnit','issuerControls','preset','poolPricing','salesWindow','adaptiveSupply','issueOnPurchase','quantityIncrementMicro'].includes(key))
  ||Object.hasOwn(currency,'issuerControls')&&currency.issuerControls!==true
  ||Object.hasOwn(currency,'adaptiveSupply')&&(currency.adaptiveSupply!==true||currency.issuerControls!==true||currency.poolPricing===true)
  ||Object.hasOwn(currency,'quantityIncrementMicro')&&currency.quantityIncrementMicro!=='1000'
  ||Object.hasOwn(currency,'poolPricing')&&currency.poolPricing!==true
  ||Object.hasOwn(currency,'preset')&&(typeof currency.preset!=='string'||!Object.hasOwn(currencyPresets,currency.preset))
  ||typeof currency.symbol!=='string'||! /^[A-Z][A-Z0-9]{1,7}$/.test(currency.symbol)
  ||typeof currency.supplyMicro!=='string'||! /^(0|[1-9][0-9]{0,18})$/.test(currency.supplyMicro)
  ||Object.hasOwn(currency,'issueOnPurchase')&&(currency.issueOnPurchase!==true||currency.issuerControls!==true
    ||currency.preset!=='currency'||currency.poolPricing||currency.adaptiveSupply||currency.quantityIncrementMicro)
  ||currency.supplyMicro==='0'&&currency.adaptiveSupply!==true&&currency.issueOnPurchase!==true
  ||BigInt(currency.supplyMicro)%BigInt(currency.quantityIncrementMicro==='1000'?'1000':'1000000')!==0n
  ||typeof currency.priceUsdCentsPerUnit!=='string'||! /^[1-9][0-9]{0,18}$/.test(currency.priceUsdCentsPerUnit)
  ||BigInt(currency.supplyMicro)>9223372036854775807n||BigInt(currency.priceUsdCentsPerUnit)>9223372036854775807n
  ||currency.poolPricing!==true&&BigInt(currency.supplyMicro)*BigInt(currency.priceUsdCentsPerUnit)/1000000n>9223372036854775807n)return;
 let salesWindow: NativeCurrencySalesWindow | undefined;
 if(Object.hasOwn(currency,'salesWindow')){
  try{salesWindow=Object.freeze(inspectNativeCurrencySalesWindow(currency.salesWindow));}catch{return;}
 }
 return Object.freeze({...v,currency:Object.freeze({...currency,...(salesWindow?{salesWindow}:{})})}) as PublicNativeAssetBinding;
}
