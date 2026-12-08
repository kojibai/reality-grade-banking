import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {ArrowRight,ArrowUpRight,CalendarDays,MapPin,Share2,ShoppingBag} from 'lucide-react';
import {CopyFeedbackIcon,useCopyFeedback} from '../components/CopyFeedback';
import {formatMoney} from '../core/money';
import {routeHash} from '../core/routes';
import {CounterProductError,counterProductImageUrl,readCounterStore,type CounterStorePage} from '../receiz/counter/product-checkout';
import {counterProductPath,counterStoreUrl} from '../receiz/counter/product-links';
import {bankBookingLink} from '../receiz/booking-link';
import {defaultStorefrontSettings} from '../receiz/counter/storefront-settings';
import {ShopHeader} from './ShopHeader';
import {keepLoadedShopImage,refreshHeldShopFrame} from './shop-first-frame';
import {StorefrontTwin} from './StorefrontTwin';

const catalogTitles={retail:'Products',appointments:'Products',food:'Menu',digital:'Digital products'};

export function CounterStorefront({username,initial,embedded=false}:{username:string;initial?:CounterStorePage;embedded?:boolean}){
 const [store,setStore]=useState<CounterStorePage|null>(initial??null);
 const [error,setError]=useState(false),[retry,setRetry]=useState(0),[more,setMore]=useState(false);
 const [unavailable,setUnavailable]=useState(false),[shareError,setShareError]=useState(false);
 const active=useRef<AbortController|null>(null),paging=useRef(false);
 const publicUrl=counterStoreUrl(username),copied=useCopyFeedback(publicUrl);

 useEffect(()=>{
  const controller=new AbortController();
  active.current=controller;
  setError(false);
  const refresh=!!initial&&retry===0;
  const open=refresh?refreshHeldShopFrame<CounterStorePage>('store:'+username,controller.signal):readCounterStore(username,undefined,controller.signal);
  void open.then(value=>{
   if(controller.signal.aborted||value?.username!==username)return;
   // A slow refresh cannot erase a loaded page when its exact prefix is unchanged.
   setStore(previous=>previous&&initial&&previous.offers.length>initial.offers.length&&previous.ownerUid===value.ownerUid&&
    value.nextCursor===initial.nextCursor&&JSON.stringify(value.offers)===JSON.stringify(initial.offers)
    ?{...value,offers:previous.offers,nextCursor:previous.nextCursor}:value);
  },cause=>{
   if(controller.signal.aborted)return;
   const refused=cause instanceof CounterProductError&&['merchant_counter_store_unavailable','merchant_counter_product_unavailable'].includes(cause.code);
   if(refused){setStore(null);setUnavailable(true);}
   else if(!refresh)setError(true);
  });
  return()=>controller.abort();
 },[username,retry,initial]);

 useEffect(()=>{if(store)document.title=`${store.seller} · Bankeiz Store`;},[store?.seller]);

 async function loadMore(){
  const signal=active.current?.signal,cursor=store?.nextCursor;
  if(!cursor||!signal||paging.current)return;
  paging.current=true;setMore(true);setError(false);
  try{
   const next=await readCounterStore(username,cursor,signal);
   if(!signal.aborted)setStore(previous=>{
    if(!previous||previous.nextCursor!==cursor||previous.ownerUid!==next.ownerUid)return previous;
    const known=new Set(previous.offers.map(offer=>offer.itemId));
    return {...previous,nextCursor:next.nextCursor,offers:[...previous.offers,...next.offers.filter(offer=>!known.has(offer.itemId))]};
   });
  }catch{if(!signal.aborted)setError(true);}
  finally{paging.current=false;if(!signal.aborted)setMore(false);}
 }

 async function share(){
  setShareError(false);
  try{
   if(navigator.share)await navigator.share({title:store?.seller,url:publicUrl});
   else{await navigator.clipboard.writeText(publicUrl);copied.confirm();}
  }catch(cause){if(!(cause instanceof Error&&cause.name==='AbortError'))setShareError(true);}
 }

 const settings=store?.storefront??defaultStorefrontSettings;
 const accent=settings.accent?{'--store-accent':settings.accent} as CSSProperties:undefined;
 const bookingHref=settings.bookings&&store?.profile?.bookingEnabled?bankBookingLink(username):null;
 return <div className="shop-shell" data-layout={settings.layout} style={accent}>
  <ShopHeader/>
  {!store?<main className="shop-empty" aria-busy={!error&&!unavailable}>
   <h1>{unavailable?'This store is unavailable.':error?'This store could not be opened.':'Opening store…'}</h1>
   {error&&<button type="button" className="secondary-button" onClick={()=>setRetry(value=>value+1)}>Try again</button>}
  </main>:<main>
   <header className={'shop-store-heading'+(store.bannerUrl?' has-banner':'')}>
    {store.bannerUrl&&<img className="shop-store-banner" src={store.bannerUrl} alt="" fetchPriority="high" referrerPolicy="no-referrer" ref={keepLoadedShopImage} onLoad={event=>keepLoadedShopImage(event.currentTarget)}/>}
    <div className="shop-merchant">
     {store.avatarUrl&&<img className="shop-merchant-photo" src={store.avatarUrl} alt="" fetchPriority={store.bannerUrl?'auto':'high'} referrerPolicy="no-referrer" ref={keepLoadedShopImage} onLoad={event=>keepLoadedShopImage(event.currentTarget)}/>}
     <button className="shop-icon" type="button" aria-label={copied.copied?'Store link copied':'Share store'} onClick={()=>void share()}>
      {copied.copied?<CopyFeedbackIcon copied size={19}/>:<Share2 size={20}/>}
     </button>
    </div>
    <div className="shop-merchant-details">
     <h1>{store.seller}</h1>
     {settings.headline&&<p className="shop-headline">{settings.headline}</p>}
     {store.profile&&<a className="shop-profile-link" href={`/u/${store.username}/`} target={embedded?'_blank':undefined} rel={embedded?'noopener':undefined}>@{store.username}</a>}
     {store.bio&&<p>{store.bio}</p>}
     {(store.profile?.location||store.profile?.websiteUrl)&&<div className="shop-merchant-meta">
      {store.profile.location&&<span><MapPin size={15} aria-hidden="true"/>{store.profile.location}</span>}
      {store.profile.websiteUrl&&<a href={store.profile.websiteUrl} rel="noopener noreferrer" target="_blank">Website<ArrowUpRight size={15} aria-hidden="true"/></a>}
     </div>}
    </div>
    {bookingHref&&<a className="shop-booking" href={bookingHref} target={embedded?'_blank':undefined} rel={embedded?'noopener':undefined}>
     <CalendarDays size={19} aria-hidden="true"/>Book a time<ArrowUpRight size={16} aria-hidden="true"/>
    </a>}
    {shareError&&<input className="shop-copy-url" aria-label="Store link" value={publicUrl} readOnly onFocus={event=>event.currentTarget.select()}/>}
   </header>
   {settings.products&&<section className="shop-catalog" aria-labelledby="shop-products"><h2 id="shop-products">{catalogTitles[settings.layout]}</h2>
    {store.offers.length?<ul className="shop-grid">{store.offers.map((offer,index)=>
     <li key={offer.itemId}>
      <a className="shop-offer" href={counterProductPath(offer.linkId)} target={embedded?'_blank':undefined} rel="noopener">
       <div className="shop-offer-picture">{offer.image?<img src={counterProductImageUrl(offer.linkId,offer.image)}
        alt={offer.image.alt} loading={index<2?'eager':'lazy'} referrerPolicy="no-referrer" ref={keepLoadedShopImage} onLoad={event=>keepLoadedShopImage(event.currentTarget)}/>:<ShoppingBag size={27} aria-hidden="true"/>}</div>
       <h3>{offer.name}</h3>
       <div className="shop-offer-price"><span>{formatMoney(offer.amountUsdCents)}</span>
        <span>{!offer.available&&<small>Out of stock</small>}<ArrowRight size={19}/></span>
       </div>
      </a>
     </li>)}</ul>:<p className="shop-catalog-empty">No products are available yet.</p>}
    {error&&<p className="checkout-error" role="alert">More products could not be loaded.</p>}
    {store.nextCursor&&<button className="secondary-button shop-more" type="button" disabled={more} onClick={()=>void loadMore()}>{more?'Loading…':'More products'}</button>}
   </section>}
   {settings.details&&<section className="shop-customer-info" aria-labelledby="shop-details">
    <h2 id="shop-details">{settings.layout==='appointments'?'Before you book':settings.layout==='food'?'Pickup and delivery':'Store information'}</h2>
    <p>{settings.details}</p>
   </section>}
   {!embedded&&store.ownerUid&&<footer className="shop-seller-entry">
    <a href={`/${routeHash('account',{kind:'store',ownerUid:store.ownerUid})}`}>Manage this store <ArrowUpRight size={15} aria-hidden="true"/></a>
   </footer>}
   {!embedded&&settings.twin&&store.profile&&<StorefrontTwin key={store.ownerUid} username={store.username} seller={store.seller}/>}
  </main>}
 </div>;
}
