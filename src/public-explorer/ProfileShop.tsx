import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ShoppingBag} from 'lucide-react';
import {Sheet} from '../components/Sheet';
import {parseProductCheckoutEntry} from '../receiz/checkout-request';
import {counterProductPath,counterStorePath,counterStoreUrl,counterStoreUsername} from '../receiz/counter/product-links';
import type {CounterStorePage} from '../receiz/counter/product-checkout';
import type {PublicProfile} from '../receiz/public-profile';

const Store=lazy(async()=>{
 const [store]=await Promise.all([import('../checkout/CounterStorefront'),import('../checkout/product-checkout.css')]);
 return {default:store.CounterStorefront};
});

function hasPublishedShop(profile:PublicProfile){
 if(!counterStoreUsername(profile.username))return false;
 // The published Kojib offer is an existing public entry associated with this
 // exact owner. The live merchant listing still supplies products and terms.
 if(profile.username==='bjklock'&&profile.userId==='eecb99a0-9c6a-4e89-813b-f76331ea9c41')return true;
 const shop=counterStoreUrl(profile.username);
 return profile.websiteUrl===shop||profile.links.some(link=>link.url===shop);
}

export function ProfileShop({profile,active}:{profile:PublicProfile;active:boolean}){
 const catalog=useRef<HTMLDivElement>(null),scroll=useRef(0),focused=useRef<HTMLElement|null>(null);
 const checkout=useRef<HTMLIFrameElement>(null),attempts=useRef(new Map<string,string>());
 const [store,setStore]=useState<CounterStorePage|null>(null);
 const [error,setError]=useState(false);
 const linkedShop=hasPublishedShop(profile);
 const [open,setOpen]=useState(false),[product,setProduct]=useState<string|null>(null);
 useEffect(()=>{
  if(!linkedShop||!open||!active||store)return;
  const controller=new AbortController();
  setError(false);
  void import('../receiz/counter/product-checkout')
   .then(module=>module.readCounterStore(profile.username,undefined,controller.signal))
   .then(value=>{
    if(controller.signal.aborted)return;
    if(value.ownerUid!==profile.userId){setError(true);return;}
    setStore(value);
   }).catch(()=>{if(!controller.signal.aborted)setError(true);});
  return()=>controller.abort();
 },[linkedShop,open,active,profile.username,profile.userId,store]);

 useLayoutEffect(()=>{
  const body=catalog.current?.parentElement;
  if(!open||!body||!active)return;
  body.scrollTop=product?0:scroll.current;
  if(!product&&focused.current?.isConnected)focused.current.focus({preventScroll:true});
 },[product,open,active]);

 useEffect(()=>{
  if(!product)return;
  function receive(event:MessageEvent){
   if(event.origin!==location.origin||event.source!==checkout.current?.contentWindow)return;
   if(event.data?.type==='bankeiz:profile-shop-return'&&event.data.path===counterStorePath(profile.username)){
    setProduct(null);
   }else if(event.data?.type==='bankeiz:profile-shop-attempt'&&typeof event.data.path==='string'&&event.data.path.length<200){
    try{
     const entry=parseProductCheckoutEntry(event.data.path,location.origin);
     if(entry?.linkId===product&&entry.attemptId)attempts.current.set(product,entry.attemptId);
    }catch{/* The only accepted continuation is a canonical native order URL. */}
   }
  }
  addEventListener('message',receive);
  return()=>removeEventListener('message',receive);
 },[product,profile.username]);

 function selectProduct(linkId:string,event:React.MouseEvent<HTMLAnchorElement>){
  scroll.current=catalog.current?.parentElement?.scrollTop??0;
  focused.current=event.currentTarget;
  setProduct(linkId);
 }

 if(!linkedShop||!open&&store&&(!store.offers.length||store.storefront?.products===false))return null;
 const storePath=counterStorePath(profile.username);

 return <>
  <button type="button" className="profile-shop-icon" aria-label={`Shop ${profile.displayName}’s products`} aria-haspopup="dialog" title="Shop" onClick={event=>{event.currentTarget.focus({preventScroll:true});scroll.current=0;focused.current=null;setOpen(true);}}>
   <ShoppingBag size={20} strokeWidth={1.5}/>
  </button>
  {open&&<Sheet className="profile-shop-sheet" active={active} title={product?'Product':`${profile.displayName}’s shop`}
   navigation={product?'back':'close'} onClose={()=>product?setProduct(null):setOpen(false)}>
   <div ref={catalog} hidden={Boolean(product)} className="profile-shop-catalog">
    {store?.offers.length&&store.storefront?.products!==false?
     <Suspense fallback={<p role="status">Opening shop…</p>}><Store username={store.username} initial={store} profile onProduct={selectProduct}/></Suspense>:
     <div className="profile-shop-status">
      <p role="status">{error?'This shop could not be opened.':store?'No products are available.':'Opening shop…'}</p>
      {error&&<a href={storePath}>Visit store</a>}
     </div>}
   </div>
   {product&&<iframe ref={checkout} title="Bankeiz product and checkout" src={counterProductPath(product)+(attempts.current.has(product)?'?order='+attempts.current.get(product):'')} allow="payment" className="profile-shop-product"/>}
  </Sheet>}
 </>;
}
