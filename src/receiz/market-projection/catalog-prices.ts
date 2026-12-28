import {heldCurrencyQuote} from '../currency-ledger-view';
import type {PublicMarketPricingCatalog} from './pricing-inputs';
import type {MarketCapSource} from './source';
import {publicAssetPulseSeed} from './asset';
import {publicSigilQuoteAtPulse,publicSportsQuoteAtPulse,publicSportsCapitalizationUsdAtPulse,marketQuoteMovementAtPulse} from './project';
import type {MarketUnitCalculation,MarketQuoteMovementCalculation} from './calculation';
/** Revalue retained public operands locally. A failed collection read cannot
 * freeze supported object prices, and an unsupported object gains no model. */
export function publicCatalogAtPulse<T extends PublicMarketPricingCatalog|null>(catalog:T,source:MarketCapSource|null,pulse:number,selectedItemId?:string|null|ReadonlySet<string>,explain?:(id:string,value:MarketUnitCalculation)=>void,explainMovement?:(value:MarketQuoteMovementCalculation)=>void,onPulsePrice?:()=>void):T{
 if(!catalog||!Number.isSafeInteger(pulse)||pulse<0)return catalog;
 if(selectedItemId!=null&&typeof selectedItemId!=='string'&&!selectedItemId.size)return catalog;
 let quoteMove:number|undefined;
 return {...catalog,items:catalog.items.map(item=>{
  if(selectedItemId!=null&&(typeof selectedItemId==='string'
    ?item.id!==selectedItemId
    :!selectedItemId.has(item.id)&&!selectedItemId.has(item.assetId)))return item;
  const asset=item.nativeAsset,currency=asset?.currency;
  if(currency){
   const priceUsd=Number(heldCurrencyQuote(asset.id,currency.symbol,currency.priceUsdCentsPerUnit))/100;
   return priceUsd===item.priceUsd&&item.changePct===null?item:{...item,priceUsd,changePct:null};
  }
  try{
   const priced=(priceUsd:number)=>{
    // Let the caller observe the first actual projection without rescanning
    // the catalog or requesting an explanation for every row.
    if(onPulsePrice){onPulsePrice();onPulsePrice=undefined;}
    return {...item,priceUsd,changePct:item.priceUsd!==null&&item.priceUsd>0?Number(((priceUsd/item.priceUsd-1)*100).toFixed(2)):null,localValuationPulse:pulse};
   };
   const seed=publicAssetPulseSeed(item,source);
   if(seed&&pulse>=seed.claimPulse)return priced(publicSigilQuoteAtPulse(seed,pulse,explain?value=>explain(item.id,value):undefined).priceUsd);
   if(item.category==='sports'&&item.sportsValuation){quoteMove??=marketQuoteMovementAtPulse(pulse,explainMovement);const updated=priced(Math.round(publicSportsQuoteAtPulse(item.sportsValuation,pulse,quoteMove)*100)/100),cap=Math.round(publicSportsCapitalizationUsdAtPulse(item.sportsValuation,pulse,quoteMove,explain?value=>explain(item.id,value):undefined)*100);return Number.isSafeInteger(cap)&&cap>=0?{...updated,capitalizationUsdCents:String(cap)}:updated;}
  }catch{/* Keep the observed price when this source lacks supported operands. */}
  return item;
 })} as T;
}
