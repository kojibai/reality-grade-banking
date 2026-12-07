import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Share2,ShoppingBag} from 'lucide-react';
import {CopyFeedbackIcon,useCopyFeedback} from '../components/CopyFeedback';
import {formatMoney} from '../core/money';
import {counterProductImageUrl,readCounterStore,type CounterStorePage} from '../receiz/counter/product-checkout';
import {counterProductPath,counterStoreUrl} from '../receiz/counter/product-links';
import {ShopHeader} from './ShopHeader';

export function CounterStorefront({username,initial,embedded=false}:{username:string;initial?:CounterStorePage;embedded?:boolean}){
 const [store,setStore]=useState<CounterStorePage|null>(initial??null);
 const [error,setError]=useState(false),[retry,setRetry]=useState(0),[more,setMore]=useState(false);
 const [shareError,setShareError]=useState(false);
 const active=useRef<AbortController|null>(null),paging=useRef(false);
 const publicUrl=counterStoreUrl(username),copied=useCopyFeedback(publicUrl);

 useEffect(()=>{
  const controller=new AbortController();
  active.current=controller;
  setError(false);
  if(initial&&retry===0)return()=>controller.abort();
  void readCounterStore(username,undefined,controller.signal).then(value=>{
   if(!controller.signal.aborted)setStore(value);
  },()=>{if(!controller.signal.aborted)setError(true);});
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
    if(!previous||previous.nextCursor!==cursor)return previous;
    const known=new Set(previous.offers.map(offer=>offer.itemId));
    return {...next,offers:[...previous.offers,...next.offers.filter(offer=>!known.has(offer.itemId))]};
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

 return <div className="shop-shell">
  <ShopHeader/>
  {!store?<main className="shop-empty" aria-busy={!error}>
   <h1>{error?'This store could not be opened.':'Opening store…'}</h1>
   {error&&<button type="button" className="secondary-button" onClick={()=>setRetry(value=>value+1)}>Try again</button>}
  </main>:<main>
   <header className="shop-store-heading">
    {store.bannerUrl&&<img className="shop-store-banner" src={store.bannerUrl} alt="" fetchPriority="high" referrerPolicy="no-referrer"/>}
    <div className="shop-merchant">
     {store.avatarUrl&&<img className="shop-merchant-photo" src={store.avatarUrl} alt="" referrerPolicy="no-referrer"/>}
     <div><h1>{store.seller}</h1>{store.bio&&<p>{store.bio}</p>}</div>
     <button className="shop-icon" type="button" aria-label={copied.copied?'Store link copied':'Share store'} onClick={()=>void share()}>
      {copied.copied?<CopyFeedbackIcon copied size={19}/>:<Share2 size={20}/>}
     </button>
    </div>
    {shareError&&<input className="shop-copy-url" aria-label="Store link" value={publicUrl} readOnly onFocus={event=>event.currentTarget.select()}/>}
   </header>
   {store.offers.length?<ul className="shop-grid" aria-label="Products">{store.offers.map((offer,index)=>
    <li key={offer.itemId}>
     <a className="shop-offer" href={counterProductPath(offer.linkId)} target={embedded?'_blank':undefined} rel="noopener">
      <div className="shop-offer-picture">{offer.image?<img src={counterProductImageUrl(offer.linkId,offer.image)}
       alt={offer.image.alt} loading={index<2?'eager':'lazy'} referrerPolicy="no-referrer"/>:<ShoppingBag size={27} aria-hidden="true"/>}</div>
      <h2>{offer.name}</h2>
      <div className="shop-offer-price"><span>{formatMoney(offer.amountUsdCents)}</span>
       <span>{!offer.available&&<small>Out of stock</small>}<ArrowRight size={19}/></span>
      </div>
     </a>
    </li>)}</ul>:<div className="shop-empty"><h2>No products are available yet.</h2></div>}
   {error&&<p className="checkout-error" role="alert">More products could not be loaded.</p>}
   {store.nextCursor&&<button className="secondary-button shop-more" type="button" disabled={more} onClick={()=>void loadMore()}>{more?'Loading…':'More products'}</button>}
  </main>}
 </div>;
}
