import {lazy,Suspense} from 'react';
import {createRoot,hydrateRoot} from 'react-dom/client';
import {readShopFirstFrame} from './shop-first-frame';
import type {CounterProductPreview} from '../receiz/counter/product-checkout';
import {HostedCheckout} from './HostedCheckout';
import {createCheckoutIdentitySession} from './checkout-identity';
import {checkoutEntry} from './entry';
import '../styles/tokens.css';
import './checkout.css';
import './product-checkout.css';
const ProductCheckout=lazy(()=>import('./ProductCheckout').then(module=>({default:module.ProductCheckout})));
const host=document.querySelector<HTMLElement>('[data-checkout-root]')!;
try{
 const entry=checkoutEntry(location.href,location.origin,window.parent!==window);
 const frame=readShopFirstFrame<CounterProductPreview>();
 const initial=(entry.kind==='product'||entry.kind==='product-embed')&&frame?.linkId===entry.linkId?frame:undefined;
 const mount=(content:React.ReactNode)=>initial?hydrateRoot(host,content):createRoot(host).render(content);
 if(entry.kind==='frame-return'){
  host.textContent='Returning to your payment…';
  window.parent.postMessage({source:'receiz-bank-card-return',type:'checkout-returned',sessionId:entry.returned.sessionId},location.origin);
 }else if(entry.kind==='product-embed'){
  mount(<Suspense fallback={<main className="checkout-opening"><h1>Opening the offering…</h1></main>}>
   <ProductCheckout linkId={entry.linkId} initial={initial} embedded/>
  </Suspense>);
 }else{
  const session=createCheckoutIdentitySession({restore:async()=> (await import('../receiz/native-identity')).restoreNativeIdentity(),create:async consent=>(await import('../receiz/native-identity')).createNativeIdentity(consent),importIdentity:async(file,phrase,consent)=>(await import('../receiz/native-identity')).importNativeIdentity(file,phrase,consent)});
  mount(entry.kind==='product'?
   <Suspense fallback={<main className="checkout-opening"><h1>Opening the offering…</h1></main>}>
    <ProductCheckout linkId={entry.linkId} attemptId={entry.attemptId} initial={initial} identitySession={session}/>
   </Suspense>:<HostedCheckout request={entry.request} returnContext={entry.returned} identitySession={session}/>);
 }
}catch{
 host.innerHTML='<main class="checkout-opening"><p>Bankeiz · Secure payment</p><h1>This payment link could not be opened.</h1><p>Ask the recipient for their Bankeiz payment link. No payment was submitted.</p><a href="/">Open Bankeiz</a></main>';
}
