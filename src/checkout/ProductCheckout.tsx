import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {priceText} from '../receiz/counter/domain';
import {
 CounterProductError,readCounterProduct,retainCounterProductOrder,
 retainedCounterProductOrder,startCounterProductOrder,type CounterProductOrder,type CounterProductPreview,
} from '../receiz/counter/product-checkout';
import type {CheckoutIdentitySession} from './checkout-identity';
import {ProductLanding,type StoreProductListing} from './ProductLanding';
import {refreshHeldShopFrame} from './shop-first-frame';

const HostedCheckout=lazy(()=>import('./HostedCheckout').then(module=>({default:module.HostedCheckout})));

type ProductCheckoutProps={linkId:string;initial?:CounterProductPreview}&({embedded:true;identitySession?:never;attemptId?:never;profileFrame?:never;listing?:never;onAttempt?:never}|
 {embedded?:false;identitySession:CheckoutIdentitySession;attemptId?:string;profileFrame?:boolean;listing?:StoreProductListing;onAttempt?:(attemptId:string)=>void});
export function ProductCheckout({linkId,attemptId,identitySession,embedded=false,initial,profileFrame=false,listing,onAttempt}:ProductCheckoutProps){
 const attempt=useRef(attemptId),starting=useRef(false);
 const [product,setProduct]=useState<CounterProductPreview|null>(initial??null);
 const [order,setOrder]=useState<{value:CounterProductOrder;held:boolean}|null>(null);
 const [selected,setSelected]=useState<string[]>([]);
 const [error,setError]=useState(''),[unavailable,setUnavailable]=useState(false);
 const [working,setWorking]=useState(false),[retry,setRetry]=useState(0);

 function requireListingOwner(value:CounterProductPreview|CounterProductOrder){
  if(listing&&(value.kind==='order'?value.request.recipientUserId!==listing.ownerUid:value.username!==listing.username)){
   throw new CounterProductError('merchant_counter_product_unavailable');
  }
 }

 function accept(value:CounterProductOrder){
  requireListingOwner(value);
  retainCounterProductOrder(value);
  setOrder({value,held:false});
 }
 function showError(error:unknown){
  const missing=error instanceof CounterProductError&&error.code==='merchant_counter_product_unavailable';
  setUnavailable(missing);
  setError(error instanceof CounterProductError?error.message:'Checkout is temporarily unavailable. Please try again.');
 }

 useEffect(()=>{
  const abort=new AbortController(),selection={linkId,attemptId:attempt.current,signal:abort.signal};
  if(initial&&retry===0){
   void refreshHeldShopFrame<CounterProductPreview>('product:'+linkId,abort.signal).then(value=>{
    if(abort.signal.aborted||attempt.current||value?.kind!=='product'||value.linkId!==linkId)return;
    if(value.basis!==initial.basis)setSelected([]);
    setProduct(value);
   },cause=>{
    if(!abort.signal.aborted&&!attempt.current&&cause instanceof CounterProductError)showError(cause);
   });
   return ()=>abort.abort();
  }
  void (async()=>{
   const held=await retainedCounterProductOrder(selection);
   if(abort.signal.aborted)return;
   if(held){requireListingOwner(held);setOrder({value:held,held:true});return;}
   const value=await readCounterProduct(selection);
   if(abort.signal.aborted)return;
   if(value.kind==='order')accept(value);
   else{requireListingOwner(value);setProduct(value);}
  })().catch(cause=>{if(!abort.signal.aborted)showError(cause);});
  return ()=>abort.abort();
 },[linkId,retry,initial]);

 const title=order?.value.terms.name??product?.name;
 useEffect(()=>{if(title&&!listing)document.title=`${title} · Bankeiz`;},[title,listing]);

 async function start(){
  if(embedded||!product||starting.current)return;
  starting.current=true;setWorking(true);setError('');
  try{
   if(!attempt.current){
    const id=crypto.randomUUID();
    if(onAttempt)onAttempt(id);
    else{
     const url=new URL(location.href);
     url.searchParams.set('order',id);
     history.replaceState(history.state,'',url);
     if(profileFrame)parent.postMessage({type:'bankeiz:profile-shop-attempt',path:url.pathname+url.search},location.origin);
    }
    attempt.current=id;
   }
   const selection={linkId,attemptId:attempt.current};
   try{
    accept(await startCounterProductOrder(selection,product.basis,selected));
   }catch(cause){
    if(cause instanceof CounterProductError&&['merchant_counter_product_changed','merchant_counter_stock_unavailable'].includes(cause.code)){
     const latest=await readCounterProduct(selection);
     if(latest.kind==='order'){accept(latest);return;}
     requireListingOwner(latest);
     if(latest.basis!==product.basis)setSelected([]);
     setProduct(latest);
    }
    throw cause;
   }
  }catch(cause){showError(cause);}
  finally{starting.current=false;setWorking(false);}
 }

 if(order&&identitySession){
  const {request,terms,status}=order.value;
  const {digest:_,...fixedSale}=request;
  return <Suspense fallback={<main className="checkout-opening"><h1>Opening checkout…</h1></main>}>
   <HostedCheckout identitySession={identitySession}
    request={{username:fixedSale.username,amount:priceText(fixedSale.amountUsdCents),fixedSale,counter:true}}
    product={terms} providerMode={order.value.providerMode} initialCounterStatus={order.held?undefined:status}/>
  </Suspense>;
 }
 return <ProductLanding linkId={linkId} product={product} listing={listing} embedded={embedded} selected={selected}
  working={working} error={error} unavailable={unavailable} changeSelection={setSelected}
  onStart={()=>void start()} onRetry={()=>{setError('');setRetry(value=>value+1);}}/>;
}
