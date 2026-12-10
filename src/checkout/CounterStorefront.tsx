import {useEffect,useId,useRef,useState,type CSSProperties,type MouseEvent} from 'react';
import {flushSync} from 'react-dom';
import {ArrowRight,ArrowUpRight,CalendarDays,Check,ChevronDown,MapPin,Search,Share2,ShoppingBag,X} from 'lucide-react';
import {CopyFeedbackIcon,useCopyFeedback} from '../components/CopyFeedback';
import {formatMoney} from '../core/money';
import {CounterProductError,counterProductImageUrl,readCounterStore,type CounterStorePage} from '../receiz/counter/product-checkout';
import {counterProductPath,counterStoreUrl} from '../receiz/counter/product-links';
import {bankBookingLink} from '../receiz/booking-link';
import {profilePagePath} from '../receiz/public-profile';
import {defaultStorefrontSettings} from '../receiz/counter/storefront-settings';
import {ShopHeader} from './ShopHeader';
import {ShopFooter} from './ShopFooter';
import {keepLoadedShopImage,refreshHeldShopFrame} from './shop-first-frame';
import {StorefrontTwin} from './StorefrontTwin';

function prefetchProfile(href:string){
 if(document.querySelector('link[data-shop-profile-prefetch]'))return;
 const hint=document.createElement('link');
 hint.rel='prefetch';
 hint.href=href;
 hint.dataset.shopProfilePrefetch='';
 document.head.append(hint);
}

const catalogTitles={retail:'Products',appointments:'Products',food:'Menu',digital:'Digital products'};

export function CounterStorefront({username,initial,embedded=false,profile=false,onProduct,activeView=true}:{
 username:string;initial?:CounterStorePage;embedded?:boolean;profile?:boolean;
 onProduct?:(offer:CounterStorePage['offers'][number],event:MouseEvent<HTMLAnchorElement>)=>void;activeView?:boolean;
}){
 const id=useId();
 const [search,setSearch]=useState(''),[searchOpen,setSearchOpen]=useState(false);
 const [category,setCategory]=useState(''),[browseCategories,setBrowseCategories]=useState(false);
 const searchButton=useRef<HTMLButtonElement>(null),searchField=useRef<HTMLInputElement>(null),categoryMenu=useRef<HTMLDetailsElement>(null);
 const [store,setStore]=useState<CounterStorePage|null>(initial??null);
 const [error,setError]=useState(false),[retry,setRetry]=useState(0),[more,setMore]=useState(false);
 const [unavailable,setUnavailable]=useState(false),[shareError,setShareError]=useState(false);
 const active=useRef<AbortController|null>(null),paging=useRef(false);
 const publicUrl=counterStoreUrl(username),copied=useCopyFeedback(publicUrl);
 const query=search.trim().toLowerCase();
 const categories=[...new Set(store?.offers.map(offer=>offer.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const matching=store?.offers.filter(offer=>
  (!category||offer.category===category)&&(!query||[offer.name,offer.category,offer.variantName].join(' ').toLowerCase().includes(query))
 )??[];
 const searchingMore=Boolean(query||category||browseCategories);

 useEffect(()=>{
  const controller=new AbortController();
  active.current=controller;
  setError(false);
  const refresh=!!initial&&retry===0;
  if(profile&&initial)return()=>controller.abort();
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
 },[username,retry,initial,profile]);

 useEffect(()=>{if(activeView&&!profile&&store)document.title=`${store.seller} · Bankeiz Store`;},[activeView,profile,store?.seller]);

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

 useEffect(()=>{
  if(activeView&&searchingMore&&store?.nextCursor&&!more&&!error)void loadMore();
 },[activeView,searchingMore,store?.nextCursor,more,error]);

 useEffect(()=>{
  function leaveMenu(event:PointerEvent){
   const menu=categoryMenu.current;
   if(menu?.open&&event.target instanceof Node&&!menu.contains(event.target))menu.open=false;
  }
  document.addEventListener('pointerdown',leaveMenu);
  return()=>document.removeEventListener('pointerdown',leaveMenu);
 },[]);

 function openSearch(){
  flushSync(()=>setSearchOpen(true));
  searchField.current?.focus({preventScroll:true});
 }

 function closeSearch(){
  setSearch('');
  setSearchOpen(false);
  searchButton.current?.focus({preventScroll:true});
 }

 function selectCategory(value:string){
  setCategory(value);
  const menu=categoryMenu.current;
  if(menu){menu.open=false;menu.querySelector('summary')?.focus({preventScroll:true});}
 }

 async function share(){
  setShareError(false);
  try{
   if(navigator.share)await navigator.share({title:store?.seller,url:publicUrl});
   else await copy();
  }catch(cause){if(!(cause instanceof Error&&cause.name==='AbortError'))setShareError(true);}
 }

 async function copy(){
  setShareError(false);
  try{await navigator.clipboard.writeText(publicUrl);copied.confirm();}
  catch{setShareError(true);}
 }

 const settings=store?.storefront??defaultStorefrontSettings;
 const accent=settings.accent?{'--store-accent':settings.accent} as CSSProperties:undefined;
 const bookingHref=settings.bookings&&store?.profile?.bookingEnabled?bankBookingLink(username):null;
 return <div className="shop-shell" data-layout={settings.layout} style={accent}>
  {!profile&&<ShopHeader/>}
  {!store?<main className="shop-empty" aria-busy={!error&&!unavailable}>
   <h1>{unavailable?'This store is unavailable.':error?'This store could not be opened.':'Opening store…'}</h1>
   {error&&<button type="button" className="secondary-button" onClick={()=>setRetry(value=>value+1)}>Try again</button>}
  </main>:<main>
   {!profile&&<header className={'shop-store-heading'+(store.bannerUrl?' has-banner':'')}>
    {store.bannerUrl&&<img className="shop-store-banner" src={store.bannerUrl} alt="" fetchPriority="high" referrerPolicy="no-referrer" ref={keepLoadedShopImage} onLoad={event=>keepLoadedShopImage(event.currentTarget)}/>}
    <div className="shop-merchant">
     {store.avatarUrl&&<img className="shop-merchant-photo" src={store.avatarUrl} alt="" fetchPriority={store.bannerUrl?'auto':'high'} referrerPolicy="no-referrer" ref={keepLoadedShopImage} onLoad={event=>keepLoadedShopImage(event.currentTarget)}/>}
     <div className="shop-icon-group">
      <button className="shop-icon" type="button" aria-label="Share store" title="Share store" onClick={()=>void share()}><Share2 size={16}/></button>
      <button className="shop-icon" type="button" aria-label={copied.copied?'Store link copied':'Copy store link'} title="Copy store link" onClick={()=>void copy()}><CopyFeedbackIcon copied={copied.copied} size={16}/></button>
     </div>
    </div>
    <div className="shop-merchant-details">
     <h1>{store.seller}</h1>
     {settings.headline&&<p className="shop-headline">{settings.headline}</p>}
     {store.profile&&<a className="shop-profile-link" href={profilePagePath(store.username)} onPointerEnter={event=>{if(!embedded)prefetchProfile(event.currentTarget.href);}} onFocus={event=>{if(!embedded)prefetchProfile(event.currentTarget.href);}} target={embedded?'_blank':undefined} rel={embedded?'noopener':undefined}>@{store.username}</a>}
     {store.bio&&<p>{store.bio}</p>}
     {store.profile?.location&&<div className="shop-merchant-meta">
      <span><MapPin size={15} aria-hidden="true"/>{store.profile.location}</span>
     </div>}
    </div>
    {bookingHref&&<a className="shop-booking" href={bookingHref} target={embedded?'_blank':undefined} rel={embedded?'noopener':undefined}>
     <CalendarDays size={19} aria-hidden="true"/>Book a time<ArrowUpRight size={16} aria-hidden="true"/>
    </a>}
    {shareError&&<input className="shop-copy-url" aria-label="Store link" value={publicUrl} readOnly onFocus={event=>event.currentTarget.select()}/>}
   </header>}
   {(profile||settings.products)&&<section className="shop-catalog" aria-label={catalogTitles[settings.layout]}>{!profile&&<h2>{catalogTitles[settings.layout]}</h2>}
    {!!store.offers.length&&<div className="shop-filters">
     {(categories.length>0||store.nextCursor)&&<details ref={categoryMenu} className="shop-category"
      onToggle={event=>{if(event.currentTarget.open)setBrowseCategories(true);}}
      onKeyDown={event=>{if(event.key==='Escape'&&event.currentTarget.open){event.preventDefault();event.stopPropagation();event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}}}>
      <summary aria-label={`Product category, ${category||'all categories'}`}><span>{category||'All categories'}</span><ChevronDown size={15} aria-hidden="true"/></summary>
      <div className="shop-category-options">
       {['',...categories].map(value=><button type="button" key={value} aria-pressed={category===value} onClick={()=>selectCategory(value)}>
        <span>{value||'All categories'}</span>{category===value&&<Check size={16} aria-hidden="true"/>}
       </button>)}
      </div>
     </details>}
     <div className="shop-search" data-expanded={searchOpen}>
      <button ref={searchButton} className="shop-icon" type="button" aria-label={searchOpen?'Close search':'Search products'} aria-expanded={searchOpen} aria-controls={id+'-search'} onClick={()=>searchOpen?closeSearch():openSearch()}>
       {searchOpen?<X size={17} aria-hidden="true"/>:<Search size={18} aria-hidden="true"/>}
      </button>
      <input ref={searchField} id={id+'-search'} type="search" aria-label="Search products" placeholder="Search products" hidden={!searchOpen} value={search} onChange={event=>setSearch(event.target.value)}
       onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeSearch();}}}/>
     </div>
    </div>}
    {matching.length?<ul className="shop-grid">{matching.map((offer,index)=>
     <li key={offer.itemId}>
      <a className="shop-offer" href={counterProductPath(offer.linkId)} data-shop-route onClick={event=>{
       if(onProduct&&!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onProduct(offer,event);}
      }} target={embedded?'_blank':undefined} rel="noopener">
       <div className="shop-offer-picture">{offer.image?<img src={counterProductImageUrl(offer.linkId,offer.image)}
        alt={offer.image.alt} loading={index<2?'eager':'lazy'} referrerPolicy="no-referrer" ref={keepLoadedShopImage} onLoad={event=>keepLoadedShopImage(event.currentTarget)}/>:<ShoppingBag size={27} aria-hidden="true"/>}</div>
       <h3>{offer.name}</h3>
       <div className="shop-offer-price"><span>{formatMoney(offer.amountUsdCents)}</span>
        <span>{!offer.available&&<small>Out of stock</small>}<ArrowRight size={19}/></span>
       </div>
      </a>
     </li>)}</ul>:<p className="shop-catalog-empty" role="status">{more?'Searching more products…':store.offers.length?'No products match these filters.':'No products are available yet.'}</p>}
    {more&&matching.length>0&&searchingMore&&<p className="shop-catalog-status" role="status">Searching more products…</p>}
    {error&&<p className="checkout-error" role="alert">More products could not be loaded.</p>}
    {store.nextCursor&&(!searchingMore||error)&&<button className="secondary-button shop-more" type="button" disabled={more} onClick={()=>void loadMore()}>{more?'Loading…':'More products'}</button>}
   </section>}
   {!profile&&settings.details&&<section className="shop-customer-info" aria-labelledby="shop-details">
    <h2 id="shop-details">{settings.layout==='appointments'?'Before you book':settings.layout==='food'?'Pickup and delivery':'Store information'}</h2>
    <p>{settings.details}</p>
   </section>}
   {!profile&&!embedded&&settings.twin&&store.profile&&<StorefrontTwin key={store.ownerUid} username={store.username} seller={store.seller}/>}
  </main>}
  {!profile&&!embedded&&store&&<ShopFooter/>}
 </div>;
}
