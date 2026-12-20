import {createFixedSale,type FixedSaleFields} from './fixed-checkout';
import {COUNTER_PRODUCT_PATH} from './counter/product-links';

export type ProviderMode='bank'|'both'|'provider';
export function readProviderMode(value:unknown):ProviderMode{
 if(value===undefined||value==='bank')return 'bank';
 if(value==='both'||value==='provider')return value;
 throw Error('Checkout settings are unavailable.');
}
export async function chooseMerchantRail(sale:FixedSaleFields,rail:'stripe'|'bank'){
 const {digest}=await createFixedSale(sale);
 const r=await fetch('/api/bank/native'+COUNTER_PRODUCT_PATH,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({action:'merchant-checkout',digest,rail}),signal:AbortSignal.timeout(20000)});
 const result=await r.json();
 if(!r.ok||result.ok!==true||result.rail!==rail)throw Error('Check this order before paying. The payment method could not be confirmed.');
 if(rail==='bank')return null;
 if(result.closed===true)return 'closed';
 const url=new URL(result.url);
 if(url.origin!=='https://checkout.stripe.com'||url.username||url.password)throw Error('Checkout address unavailable.');
 return url.href;
}
