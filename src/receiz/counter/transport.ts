import {COUNTER_PRODUCT_PATH,counterProductId} from './product-links';
import {readCounterRequestIndex} from './requests';
import {readFixedSale} from '../fixed-checkout';
import {validateCart,calculateCart} from './domain';
import {validateCatalog,uint} from './domain';
import type {CounterCatalogDelta,CounterCatalogTransport,CounterRequestResult} from './controller';
import type {FixedSale} from '../fixed-checkout';
import {readStorefrontSettingsState,type StorefrontSettings} from './storefront-settings';
import {parseCounterFulfillment,type FulfillmentUpdate} from './fulfillment';
export const COUNTER_PATH='/api/connect/merchant-counter';
export type CounterRequest=(path:string,input:{method:'GET'|'POST';body?:unknown})=>Promise<unknown>;
const object=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
async function response(value:unknown,ownerUid:string):Promise<CounterCatalogDelta>{const r=object(value);if(r.ok!==true||r.schema!=='receiz.merchant-counter.v1'||r.ownerUid!==ownerUid||!Number.isSafeInteger(r.revision)||Number(r.revision)<0||!Array.isArray(r.items)||!r.reserved||typeof r.reserved!=='object'||Array.isArray(r.reserved)||Object.values(r.reserved).some(v=>!uint(v)))throw Error('Your Counter source is unavailable. Your saved items and carts are kept.');validateCatalog(r.items);return{revision:r.revision as number,items:r.items,reserved:r.reserved as Record<string,string>,...(r.requests===undefined?{}:{requests:await readCounterRequestIndex(r.requests,ownerUid)})};}
export function createCounterCatalogTransport(request:CounterRequest,ownerUid:string):CounterCatalogTransport{
 const requestFn=request;
 const ownerStorefront=(value:unknown)=>{
  const result=object(value);
  if(result.ok!==true||result.schema!=='receiz.merchant-counter.v1'||result.ownerUid!==ownerUid)throw Error('Store settings belong to a different account.');
  return readStorefrontSettingsState(result.revision,result.settings);
 };
 const ownerFulfillment=(value:unknown,saleDigest:string)=>{
  const result=object(value);
  if(result.ok!==true||result.schema!=='receiz.merchant-counter.v1'||result.ownerUid!==ownerUid||result.saleDigest!==saleDigest)throw Error('Fulfillment belongs to another order.');
  return parseCounterFulfillment(result.fulfillment);
 };
 const command=async(body:Record<string,unknown>)=>{let value:unknown;try{value=await request(COUNTER_PATH,{method:'POST',body});}catch(cause){const error=cause as {payload?:{error?:string}};if(error.payload?.error==='merchant_counter_conflict')throw Error('Your stock changed in another Counter. Update the catalog before resuming this checkout.');if(error.payload?.error==='merchant_counter_stock_unavailable')throw Error('There is not enough stock for this checkout. Cancel the saved checkout to change its items.');throw cause;}return{value:object(value),delta:await response(value,ownerUid)};};
 const status=(r:{value:Record<string,unknown>;delta:CounterCatalogDelta}):CounterRequestResult=>{if(!['open','paid','cancelled'].includes(String(r.value.status)))throw Error('Checkout outcome is unavailable.');return{...r.delta,status:r.value.status as CounterRequestResult['status']};};
 const readImage=async(value:unknown)=>{const r=object(value),im=object(r.image);if(r.ok!==true||r.schema!=='receiz.merchant-counter.v1'||r.ownerUid!==ownerUid||typeof im.source!=='string'||!/^sha256:[a-f0-9]{64}$/.test(im.source)||im.mediaType!=='image/webp'||typeof im.dataBase64!=='string'||im.dataBase64.length>750000)throw Error('Your product image is unavailable.');const bytes=Uint8Array.from(atob(im.dataBase64),c=>c.charCodeAt(0)),digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))].map(v=>v.toString(16).padStart(2,'0')).join('');if(im.source!==`sha256:${digest}`)throw Error('Product image fingerprint does not match.');return{source:im.source,bytes};};
 return{
 async readFulfillment(saleDigest:string){return ownerFulfillment(await request(COUNTER_PATH+'?fulfillment='+encodeURIComponent(saleDigest),{method:'GET'}),saleDigest);},
 async saveFulfillment(saleDigest:string,expectedRevision:number,update:FulfillmentUpdate){
  try{return ownerFulfillment(await request(COUNTER_PATH,{method:'POST',body:{action:'fulfillment',saleDigest,expectedRevision,...update}}),saleDigest);}
  catch(cause){
   if((cause as {payload?:{error?:string}})?.payload?.error==='merchant_counter_fulfillment_conflict')throw Error('This order changed elsewhere. Reopen it to review the latest fulfillment status.');
   throw cause;
  }
 },
 async readStorefront(){return ownerStorefront(await request(COUNTER_PATH+'?storefront=1',{method:'GET'}));},
 async saveStorefront(settings:StorefrontSettings,expectedRevision:number){
  try{return ownerStorefront(await request(COUNTER_PATH,{method:'POST',body:{action:'storefront',settings,expectedRevision}}));}
  catch(cause){
   if((cause as {payload?:{error?:string}})?.payload?.error==='merchant_counter_storefront_conflict')throw Error('Store settings changed elsewhere. Reopen the Storefront tab to review them.');
   throw cause;
  }
 },
 async read(afterRevision,recoverRequests=true){return response(await request(COUNTER_PATH+(afterRevision===undefined?'':`?${recoverRequests?'resume':'after'}=${afterRevision}`),{method:'GET'}),ownerUid);},async save(input){return(await command({action:'save',...input})).delta;},async open(input){return status(await command({action:'open',...input}));},async cancel(sale,afterRevision){return status(await command({action:'cancel',request:sale,...(afterRevision===undefined?{}:{afterRevision})}));},async detail(request){const value=object(await requestFn(`${COUNTER_PATH}?request=${request.digest}`,{method:'GET'}));if(value.ok!==true||value.schema!=='receiz.merchant-counter.v1'||value.ownerUid!==ownerUid||typeof value.found!=='boolean')throw Error('Saved checkout is unavailable.');if(!value.found||value.cart===null)return null;const source=await readFixedSale(value.request);if(source.digest!==request.digest||source.recipientUserId!==ownerUid||!['open','paid','cancelled'].includes(String(value.status))||!Number.isFinite(Date.parse(String(value.createdAt))))throw Error('Saved checkout does not match.');const cart=validateCart(value.cart as never),amounts=calculateCart(cart);if(amounts.totalUsdCents!==request.amountUsdCents)throw Error('Saved checkout total does not match.');return{request:source,cart,amounts,createdAt:String(value.createdAt),status:value.status as 'open'|'paid'|'cancelled'};},async publishProduct(itemId,variantId){
  const value=object(await request(COUNTER_PRODUCT_PATH,{method:'POST',body:{action:'publish',itemId,variantId}}));
  if(value.ok!==true||!counterProductId(value.linkId))throw Error('This buy link could not be published.');
  return value.linkId;
 },async uploadImage(file){if(file.size>10*1024*1024)throw Error('Choose an image smaller than 10 MB.');const bytes=new Uint8Array(await file.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));return readImage(await request(COUNTER_PATH,{method:'POST',body:{action:'image',mime:file.type,dataBase64:btoa(raw)}}));},async image(source){const digest=source.replace(/^sha256:/,'');if(!/^[a-f0-9]{64}$/.test(digest))throw Error('Invalid image source.');return(await readImage(await request(`${COUNTER_PATH}?image=${digest}`,{method:'GET'}))).bytes;}};
}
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
