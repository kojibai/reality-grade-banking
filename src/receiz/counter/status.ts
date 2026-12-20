import type {FixedSale} from '../fixed-checkout';

export const COUNTER_PATH='/api/connect/merchant-counter';
export type CounterRequest=(path:string,input:{method:'GET'|'POST';body?:unknown})=>Promise<unknown>;
const object=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};

/** Only status is public. Catalog, cart and customer details never travel here. */
export async function counterRequestStatus(request:CounterRequest,sale:Pick<FixedSale,'digest'|'recipientUserId'|'amountUsdCents'>):Promise<'open'|'paid'|'cancelled'|'legacy'>{
 const value=object(await request(`${COUNTER_PATH}?saleDigest=${sale.digest}`,{method:'GET'}));if(value.ok!==true||value.schema!=='receiz.merchant-counter.v1')throw Error('Checkout status is temporarily unavailable.');if(value.found===false)return'legacy';if(value.found!==true||value.saleDigest!==sale.digest||value.recipientUserId!==sale.recipientUserId||value.amountUsdCents!==sale.amountUsdCents||!['open','paid','cancelled'].includes(String(value.status)))throw Error('Checkout reference does not match.');return value.status as'open'|'paid'|'cancelled';
}

export async function publicCounterRequestStatus(sale:Pick<FixedSale,'digest'|'recipientUserId'|'amountUsdCents'>,observe?:(mode:unknown)=>void,signal?:AbortSignal){
 let mode:unknown;
 const status=await counterRequestStatus(async(path,init)=>{const response=await fetch('/api/bank/native'+path,{method:init.method,credentials:'omit',cache:'no-store',signal:signal??AbortSignal.timeout(10000)});if(response.status===404)return{ok:true,schema:'receiz.merchant-counter.v1',found:false};if(!response.ok)throw Error('Checkout status is temporarily unavailable.');const body=await response.json();mode=body?.providerMode;return body;},sale);
 if(status!=='legacy')observe?.(mode);
 return status;
}
