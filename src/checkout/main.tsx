import {createRoot,hydrateRoot} from 'react-dom/client';
import {readShopFirstFrame} from './shop-first-frame';
import {counterStoreRoute} from '../receiz/counter/product-links';
import type {CounterProductPreview} from '../receiz/counter/product-checkout';
import {HostedCheckout} from './HostedCheckout';
import {createProductIdentitySession} from './checkout-identity';
import {ShopJourney} from './ShopJourney';
import {checkoutEntry} from './entry';
import '../styles/tokens.css';
import './checkout.css';
import './product-checkout.css';
import {ProductCheckout} from './ProductCheckout';
const host=document.querySelector<HTMLElement>('[data-checkout-root]')!;
try{
 const framed=window.parent!==window;
 let sameOriginFrame=false;
 try{sameOriginFrame=framed&&window.parent.location.origin===location.origin&&window.frameElement?.classList.contains('profile-shop-product')===true;}catch{/* The public embed has its own entry. */}
 const entry=checkoutEntry(location.href,location.origin,framed,sameOriginFrame);
 if(sameOriginFrame&&entry.kind==='product'){
  host.addEventListener('click',event=>{
   const anchor=(event.target as Element|null)?.closest?.<HTMLAnchorElement>('a[data-shop-route]');
   if(!anchor||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||anchor.target)return;
   const url=new URL(anchor.href);
   if(url.origin!==location.origin||!counterStoreRoute(url.pathname))return;
   event.preventDefault();
   parent.postMessage({type:'bankeiz:profile-shop-return',path:url.pathname},location.origin);
  });
 }
 const frame=readShopFirstFrame<CounterProductPreview>();
 const initial=(entry.kind==='product'||entry.kind==='product-embed')&&frame?.linkId===entry.linkId?frame:undefined;
 const mount=(content:React.ReactNode)=>initial?hydrateRoot(host,content):createRoot(host).render(content);
 if(entry.kind==='frame-return'){
  host.textContent='Returning to your payment…';
  window.parent.postMessage({source:'receiz-bank-card-return',type:'checkout-returned',sessionId:entry.returned.sessionId},location.origin);
 }else if(entry.kind==='product-embed'){
  mount(<ProductCheckout linkId={entry.linkId} initial={initial} embedded/>);
 }else if(entry.kind==='product'){
  mount(<ShopJourney initialRoute={entry} firstProduct={initial} profileFrame={sameOriginFrame}/>);
 }else{
  const session=createProductIdentitySession();
  mount(<HostedCheckout request={entry.request} returnContext={entry.returned} identitySession={session}/>);
 }
}catch{
 host.innerHTML='<main class="checkout-opening"><p>Bankeiz · Secure payment</p><h1>This payment link could not be opened.</h1><p>Ask the recipient for their Bankeiz payment link. No payment was submitted.</p><a href="/">Open Bankeiz</a></main>';
}
