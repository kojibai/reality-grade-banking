import {useEffect,useLayoutEffect,useRef,useState,type MouseEvent} from 'react';
import {parseProductCheckoutEntry} from '../receiz/checkout-request';
import {readCounterProduct,readCounterStore,type CounterProductPreview,type CounterStorePage} from '../receiz/counter/product-checkout';
import {counterStorePath,counterStoreRoute} from '../receiz/counter/product-links';
import {CounterStorefront} from './CounterStorefront';
import {createProductIdentitySession} from './checkout-identity';
import {ProductCheckout} from './ProductCheckout';
import type {StoreProductListing} from './ProductLanding';

type ShopRoute={kind:'store';username:string}|NonNullable<ReturnType<typeof parseProductCheckoutEntry>>;

function routeAt(href:string):ShopRoute|null{
 const url=new URL(href,location.origin);
 if(url.origin!==location.origin||url.hash)return null;
 const username=!url.search&&counterStoreRoute(url.pathname);
 if(username)return {kind:'store',username};
 try{return parseProductCheckoutEntry(url.href,location.origin);}catch{return null;}
}

function markPosition(){
 history.replaceState({...history.state,shopScroll:window.scrollY},'');
}

export function ShopJourney({initialRoute,firstStore,firstProduct,profileFrame=false}:{initialRoute:ShopRoute;firstStore?:CounterStorePage;firstProduct?:CounterProductPreview;profileFrame?:boolean}){
 const [route,setRoute]=useState(initialRoute);
 const [storeName,setStoreName]=useState(initialRoute.kind==='store'?initialRoute.username:null);
 const [products]=useState(()=>new Map(firstProduct?[[firstProduct.linkId,firstProduct]]:[]));
 const [stores]=useState(()=>new Map(firstStore?[[firstStore.username,firstStore]]:[]));
 const preparingStore=useRef<string|null>(null);
 const preparing=useRef<{linkId:string;controller:AbortController}|null>(null);
 const viewport=useRef<HTMLDivElement>(null),restore=useRef<{top:number;focus?:HTMLElement|null}|null>(null);
 const opener=useRef<HTMLElement|null>(null);

 function reveal(next:ShopRoute,top:number){
  if(next.kind==='store')setStoreName(next.username);
  restore.current={top,focus:next.kind==='store'?opener.current:null};
  setRoute(next);
 }

 useEffect(()=>{
  const previous=history.scrollRestoration;
  history.scrollRestoration='manual';
  function onPop(){
   const next=routeAt(location.href);
   if(next)reveal(next,Number(history.state?.shopScroll)||0);
  }
  addEventListener('popstate',onPop);
  return()=>{history.scrollRestoration=previous;removeEventListener('popstate',onPop);preparing.current?.controller.abort();};
 },[]);

 useLayoutEffect(()=>{
  const position=restore.current;
  if(!position)return;
  restore.current=null;
  if(position.focus?.isConnected)position.focus.focus({preventScroll:true});
  else{
   const main=viewport.current?.querySelector<HTMLElement>('[data-shop-view]:not([hidden]) main');
   if(main){main.tabIndex=-1;main.focus({preventScroll:true});}
  }
  window.scrollTo({top:position.top,behavior:'instant'});
 },[route]);

 function warm(target:EventTarget|null){
  const href=(target as Element|null)?.closest?.<HTMLAnchorElement>('a[data-shop-route]')?.href;
  const next=href&&routeAt(href);
  if(!next)return;
  if(next.kind==='store'){
   const name=next.username;
   if(name!==storeName&&!stores.has(name)&&preparingStore.current!==name){
    preparingStore.current=name;
    void readCounterStore(name).then(value=>stores.set(name,value)).catch(()=>{}).finally(()=>{
     if(preparingStore.current===name)preparingStore.current=null;
    });
   }
   return;
  }
  if(next.attemptId||products.has(next.linkId)||preparing.current?.linkId===next.linkId)return;
  preparing.current?.controller.abort();
  const controller=new AbortController();
  preparing.current={linkId:next.linkId,controller};
  void readCounterProduct({linkId:next.linkId,signal:controller.signal}).then(value=>{
   if(value.kind==='product'&&!controller.signal.aborted){
    products.set(value.linkId,value);
    if(products.size>8)products.delete(products.keys().next().value!);
   }
  }).catch(()=>{}).finally(()=>{if(preparing.current?.controller===controller)preparing.current=null;});
 }

 function navigate(event:MouseEvent<HTMLDivElement>){
  if(profileFrame)return;
  const anchor=(event.target as Element).closest<HTMLAnchorElement>('a[data-shop-route]');
  if(!anchor||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||anchor.target&&anchor.target!=='_self')return;
  const next=routeAt(anchor.href);
  if(!next)return;
  event.preventDefault();
  if(next.kind==='store'&&history.state?.shopReturn===next.username){history.back();return;}
  if(next.kind==='product'&&route.kind==='store')opener.current=anchor;
  markPosition();
  history.pushState({shopScroll:0,...(next.kind==='product'&&route.kind==='store'?{shopReturn:route.username}:{})},'',anchor.href);
  reveal(next,0);
 }

 const store=storeName&&<CounterStorefront key={storeName} username={storeName} initial={stores.get(storeName)} activeView={route.kind==='store'}/>;
 return <div ref={viewport} onClick={navigate} onPointerOver={event=>warm(event.target)} onFocus={event=>warm(event.target)}>
  {store&&<div data-shop-view="" hidden={route.kind!=='store'}>{store}</div>}
  {route.kind==='product'&&<div data-shop-view="">
   <ProductJourney key={route.linkId+':'+(route.attemptId??'')} route={route} initial={route.attemptId?undefined:products.get(route.linkId)} profileFrame={profileFrame}/>
  </div>}
 </div>;
}

export function ProfileShopJourney({store,listing,attemptId,onProduct,onAttempt,onReturn}:{
 store:CounterStorePage;listing?:StoreProductListing;attemptId?:string;
 onProduct:(offer:CounterStorePage['offers'][number],event:MouseEvent<HTMLAnchorElement>)=>void;
 onAttempt:(attemptId:string)=>void;onReturn:()=>void;
}){
 function returnToStore(event:MouseEvent<HTMLDivElement>){
  const anchor=(event.target as Element).closest<HTMLAnchorElement>('a[data-shop-route]');
  if(!anchor||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||anchor.target)return;
  if(anchor.origin!==location.origin||anchor.pathname!==counterStorePath(store.username)||anchor.search||anchor.hash)return;
  event.preventDefault();
  onReturn();
 }

 return <>
  <div className="profile-shop-catalog" hidden={!!listing}>
   <CounterStorefront username={store.username} initial={store} activeView={!listing} profile onProduct={onProduct}/>
  </div>
  {listing&&<div className="profile-shop-product" onClick={returnToStore}>
   <ProductJourney key={listing.offer.linkId} route={{kind:'product',linkId:listing.offer.linkId,attemptId}}
    listing={listing} onAttempt={onAttempt}/>
  </div>}
 </>;
}

function ProductJourney({route,initial,profileFrame=false,listing,onAttempt}:{
 route:Extract<ShopRoute,{kind:'product'}>;initial?:CounterProductPreview;profileFrame?:boolean;
 listing?:StoreProductListing;onAttempt?:(attemptId:string)=>void;
}){
 const [session]=useState(createProductIdentitySession);
 useEffect(()=>()=>session.close(),[session]);
 return <ProductCheckout linkId={route.linkId} attemptId={route.attemptId} initial={initial} identitySession={session}
  profileFrame={profileFrame} listing={listing} onAttempt={onAttempt}/>;
}
