import {readProviderMode,type ProviderMode} from '../merchant-checkout';
import {readFixedSale,type FixedSale} from '../fixed-checkout';
import {COUNTER_PRODUCT_PATH,counterProductId,counterStoreUsername} from './product-links';
import {calculateCart,emptyCart,key,productImageSource,text,uint,type CounterModifierGroup} from './domain';
import {parseStorefrontSettings,type StorefrontSettings} from './storefront-settings';

export interface CounterPublicImage{source:string;alt:string}
export interface CounterProductInformation{
 brand:string;ingredients:string;allergens:string;prepMinutes:string;durationMinutes:string;shippingRequired:boolean;
}
interface CounterStoreOffer{
 linkId:string;itemId:string;name:string;category:string;variantName:string;amountUsdCents:string;available:boolean;image:CounterPublicImage|null;
}
export interface CounterStorePage{
 username:string;seller:string;bio:string;avatarUrl:string|null;bannerUrl:string|null;offers:CounterStoreOffer[];nextCursor:string|null;
 ownerUid?:string;
 storefront?:StorefrontSettings;
 profile?:{userId:string;createdAt:string|null;creationKaiMicroPulse:string|null;creationKaiSource:string|null;location:string|null;websiteUrl:string|null;bookingEnabled?:boolean};
}

export interface CounterProductTerms{
 name:string;variantName:string;seller:string;username:string;description:string;amountUsdCents:string;
}
export interface CounterProductPreview extends CounterProductTerms{
 kind:'product';linkId:string;basis:string;available:boolean;unitPriceUsdCents:string;
 taxable:boolean;taxRateBps:string;taxIncluded:boolean;modifiers:CounterModifierGroup[];
 images:CounterPublicImage[];information:CounterProductInformation;
}
export interface CounterProductOrder{
 kind:'order';linkId:string;attemptId:string;request:FixedSale;providerMode?:ProviderMode;
 terms:CounterProductTerms&{options:string[]};status:'open'|'paid'|'cancelled';
}
type Selection={linkId:string;attemptId?:string;signal?:AbortSignal};

const object=(value:unknown):Record<string,unknown>=>
 value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const invalid=():never=>{throw Error('This buy link could not be verified.');};
function publicImage(value:unknown):CounterPublicImage|null{
 const {source,alt}=object(value);
 return productImageSource(source)&&text(alt,160)?{source,alt}:null;
}
export function counterProductImageUrl(linkId:string,{source}:CounterPublicImage){
 if(!source.startsWith('sha256:'))return source;
 const location=new URL(COUNTER_PRODUCT_PATH,'https://receiz.com');
 location.search=new URLSearchParams({link:linkId,image:source.slice(7)}).toString();
 return location.href;
}
function productInformation(input:unknown):CounterProductInformation{
 const value=object(input);
 const field=(key:string,max:number)=>text(value[key],max)?value[key] as string:'';
 return {brand:field('brand',160),ingredients:field('ingredients',8000),allergens:field('allergens',2000),
  prepMinutes:field('prepMinutes',10),durationMinutes:field('durationMinutes',10),shippingRequired:value.shippingRequired===true};
}
function terms(value:Record<string,unknown>):CounterProductTerms{
 const {name,variantName,seller,username,description,amountUsdCents}=value;
 if(!text(name)||!name.trim()||!text(variantName,80)||!text(seller)||!seller.trim()||
  typeof username!=='string'||!/^[a-z0-9_]{3,24}$/.test(username)||!text(description,8000)||
  !uint(amountUsdCents)||amountUsdCents==='0')return invalid();
 return {name,variantName,seller,username,description,amountUsdCents};
}
function modifiers(value:unknown):CounterModifierGroup[]{
 if(!Array.isArray(value)||value.length>20)return invalid();
 return value.map(raw=>{
  const {id,name,required,max,options}=object(raw);
  if(!key(id)||!text(name,80)||typeof required!=='boolean'||typeof max!=='number'||!Number.isInteger(max)||
    max<1||max>50||!Array.isArray(options)||!options.length||options.length>50)return invalid();
  return {id,name,required,max,options:options.map(rawOption=>{
   const {id,name,priceUsdCents}=object(rawOption);
   if(!key(id)||!text(name,80)||!uint(priceUsdCents))return invalid();
   return {id,name,priceUsdCents};
  })};
 });
}

export async function readCounterProductOrder(value:unknown,selection:Selection):Promise<CounterProductOrder>{
 const {kind,linkId,attemptId,request,terms:rawTerms,status}=object(value);
 if(kind!=='order'||!counterProductId(linkId)||linkId!==selection.linkId||!counterProductId(attemptId)||
  attemptId!==selection.attemptId||status!=='open'&&status!=='paid'&&status!=='cancelled')return invalid();
 const locked=object(rawTerms),display=terms(locked),options=locked.options;
 if(!Array.isArray(options)||options.length>100||options.some(option=>!text(option,80)))return invalid();
 const sale=await readFixedSale(request);
 if(sale.username!==display.username||sale.amountUsdCents!==display.amountUsdCents)return invalid();
 const mode=readProviderMode(object(value).providerMode);
 return {kind,linkId,attemptId,...(mode!=='bank'?{providerMode:mode}:{}),request:sale,terms:{...display,options},status};
}

function readPreview(value:Record<string,unknown>,expectedLink:string):CounterProductPreview{
 const {kind,linkId,basis,available,unitPriceUsdCents,taxable,taxRateBps,taxIncluded}=value;
 if(kind!=='product'||linkId!==expectedLink||typeof basis!=='string'||!/^[a-f0-9]{64}$/.test(basis)||
  typeof available!=='boolean'||!uint(unitPriceUsdCents)||typeof taxable!=='boolean'||
  !uint(taxRateBps)||BigInt(taxRateBps)>10000n||typeof taxIncluded!=='boolean')return invalid();
 const images=Array.isArray(value.images)?value.images.slice(0,12).map(publicImage).filter((image):image is CounterPublicImage=>image!==null):[];
 const preview={kind,linkId,...terms(value),basis,available,unitPriceUsdCents,taxable,taxRateBps,taxIncluded,
  modifiers:modifiers(value.modifiers),images,information:productInformation(value.information)} as const;
 if(counterProductTotal(preview,[])!==preview.amountUsdCents)return invalid();
 return preview;
}

export function counterProductTotal(product:CounterProductPreview,selected:string[]){
 const {name,variantName,taxable,taxRateBps,taxIncluded}=product;
 const options=product.modifiers.flatMap(group=>group.options.filter(option=>selected.includes(option.id)));
 const unitPriceUsdCents=(BigInt(product.unitPriceUsdCents)+options.reduce((sum,option)=>sum+BigInt(option.priceUsdCents),0n)).toString();
 return calculateCart({...emptyCart(),lines:[{
  id:'product',itemId:null,variantId:null,name,variantName,unit:'each',unitPriceUsdCents,
  quantityMicros:'1000000',modifiers:options,taxable,taxRateBps,taxIncluded,
 }]}).totalUsdCents;
}

export class CounterProductError extends Error{
 constructor(readonly code:string){
  super(code==='merchant_counter_product_changed'?'The offering changed. Review the current terms before continuing.':
   code==='merchant_counter_stock_unavailable'?'This variant is out of stock.':
   code==='merchant_counter_product_unavailable'?'This offering is no longer available.':
   'Checkout is temporarily unavailable. Try again to reopen your order.');
 }
}

async function productRequest(path:string,input:RequestInit,signal?:AbortSignal,upstream?:URL){
 const timeout=AbortSignal.timeout(10000);
 const response=await fetch((upstream?new URL(COUNTER_PRODUCT_PATH,upstream).href:'/api/bank/native'+COUNTER_PRODUCT_PATH)+path,{
  ...input,credentials:'omit',redirect:'error',cache:'no-store',signal:signal?AbortSignal.any([timeout,signal]):timeout,
 });
 const payload=object(await response.json().catch(()=>null));
 if(!response.ok||payload.ok!==true)throw new CounterProductError(typeof payload.error==='string'?payload.error:'unavailable');
 return payload;
}

export async function readCounterProduct(selection:Selection,upstream?:URL){
 const params=new URLSearchParams({link:selection.linkId});
 if(selection.attemptId)params.set('order',selection.attemptId);
 const value=await productRequest(`?${params}`,{},selection.signal,upstream);
 return value.kind==='order'?readCounterProductOrder(value,selection):readPreview(value,selection.linkId);
}

export async function readCounterStore(username:string,after?:string,signal?:AbortSignal,upstream?:URL):Promise<CounterStorePage>{
 if(!counterStoreUsername(username)||after!==undefined&&!key(after))return invalid();
 const params=new URLSearchParams({store:username});
 if(after)params.set('after',after);
 const value=await productRequest(`?${params}`,{},signal,upstream);
 const {seller,bio,avatarUrl,bannerUrl,offers:rows,nextCursor,ownerUid}=value;
 if(value.kind!=='store'||value.username!==username||!text(seller)||!seller.trim()||!text(bio,280)||
  !Array.isArray(rows)||rows.length>24||nextCursor!==null&&(!key(nextCursor)||nextCursor===after))return invalid();
 const items=new Set<string>();
 const offers=rows.map(raw=>{
  const {linkId,itemId,name,category,variantName,amountUsdCents,available,image}=object(raw);
  if(!counterProductId(linkId)||!key(itemId)||items.has(itemId)||!text(name)||!name.trim()||!text(category,80)||!text(variantName,80)||
   !uint(amountUsdCents)||amountUsdCents==='0'||typeof available!=='boolean')return invalid();
  items.add(itemId);
  return {linkId,itemId,name,category,variantName,amountUsdCents,available,image:publicImage(image)};
 });
 if(nextCursor!==null&&nextCursor!==offers.at(-1)?.itemId)return invalid();
 const artwork=(value:unknown)=>productImageSource(value)&&!value.startsWith('sha256:')?value:null;
 if(ownerUid!==undefined&&(typeof ownerUid!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ownerUid)))return invalid();
 const {createdAt,creationKaiMicroPulse,creationKaiSource,location,websiteUrl,bookingEnabled}=object(value.profile);
 const profile=typeof ownerUid==='string'&&value.publicProfile===true?{userId:ownerUid,
  createdAt:text(createdAt,64)?createdAt:null,creationKaiMicroPulse:text(creationKaiMicroPulse,32)?creationKaiMicroPulse:null,
  creationKaiSource:text(creationKaiSource,64)?creationKaiSource:null,location:text(location,100)?location:null,websiteUrl:artwork(websiteUrl),
  bookingEnabled:bookingEnabled===true,
 }:undefined;
 const storefront=profile&&value.storefront!=null?parseStorefrontSettings(value.storefront):undefined;
 return {username,seller,bio,avatarUrl:artwork(avatarUrl),bannerUrl:artwork(bannerUrl),offers,nextCursor,
  ...(ownerUid?{ownerUid}:{}),...(profile?{profile}:{}),...(storefront?{storefront}:{})};
}

export async function startCounterProductOrder(selection:Selection,basis:string,options:string[]){
 const value=await productRequest('',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'start',linkId:selection.linkId,attemptId:selection.attemptId,basis,options}),
 },selection.signal);
 return readCounterProductOrder(value,selection);
}

const storageKey=(link:string,attempt:string)=>`bank.counter-product:${link}:${attempt}`;

// A delivery cache for the frozen public terms and existing checkout reference.
// Payment and its receipt are restored only through the buyer's checkout custody.
export async function retainedCounterProductOrder(selection:Selection){
 if(!selection.attemptId)return null;
 try{
  const raw=localStorage.getItem(storageKey(selection.linkId,selection.attemptId));
  return raw?await readCounterProductOrder(JSON.parse(raw),selection):null;
 }catch{return null;}
}

export function retainCounterProductOrder(order:CounterProductOrder){
 try{localStorage.setItem(storageKey(order.linkId,order.attemptId),JSON.stringify(order));}
 catch{/* The URL still identifies the same saved request on the next online visit. */}
}
