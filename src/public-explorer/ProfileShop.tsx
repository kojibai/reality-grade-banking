import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ShoppingBag} from 'lucide-react';
import {Sheet} from '../components/Sheet';
import {counterStorePath,counterStoreUrl,counterStoreUsername} from '../receiz/counter/product-links';
import type {CounterStorePage} from '../receiz/counter/product-checkout';
import type {PublicProfile} from '../receiz/public-profile';

const Shop=lazy(async()=>{
 const [journey]=await Promise.all([import('../checkout/ShopJourney'),import('../checkout/product-checkout.css')]);
 return {default:journey.ProfileShopJourney};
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
 const content=useRef<HTMLDivElement>(null),scroll=useRef(0),focused=useRef<HTMLElement|null>(null);
 const attempts=useRef(new Map<string,string>());
 const [store,setStore]=useState<CounterStorePage|null>(null);
 const [error,setError]=useState(false);
 const linkedShop=hasPublishedShop(profile);
 const [open,setOpen]=useState(false),[product,setProduct]=useState<CounterStorePage['offers'][number]|null>(null);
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
  const body=content.current?.parentElement;
  if(!open||!body||!active)return;
  body.scrollTop=product?0:scroll.current;
  const target=product?body.querySelector<HTMLElement>('.profile-shop-product h1'):focused.current;
  if(target?.isConnected){
   if(product)target.tabIndex=-1;
   target.focus({preventScroll:true});
  }
 },[product,open,active]);

 function selectProduct(offer:CounterStorePage['offers'][number],event:React.MouseEvent<HTMLAnchorElement>){
  scroll.current=content.current?.parentElement?.scrollTop??0;
  focused.current=event.currentTarget;
  setProduct(offer);
 }

 if(!linkedShop||!open&&store&&(!store.offers.length||store.storefront?.products===false))return null;
 const storePath=counterStorePath(profile.username);

 return <>
  <button type="button" className="profile-shop-icon" aria-label={`Shop ${profile.displayName}’s products`} aria-haspopup="dialog" title="Shop" onClick={event=>{event.currentTarget.focus({preventScroll:true});scroll.current=0;focused.current=null;setOpen(true);}}>
   <ShoppingBag size={20} strokeWidth={1.5}/>
  </button>
  {open&&<Sheet className="profile-shop-sheet" active={active} title={product?'Product':`${profile.displayName}’s shop`}
   navigation={product?'back':'close'} onClose={()=>product?setProduct(null):setOpen(false)}>
   <div ref={content}>
    {store?.offers.length&&store.storefront?.products!==false?
     <Suspense fallback={<p role="status" className="profile-shop-status">Opening shop…</p>}>
      <Shop store={store} listing={product?{offer:product,seller:store.seller,username:store.username,ownerUid:profile.userId}:undefined}
       attemptId={product?attempts.current.get(product.linkId):undefined}
       onProduct={selectProduct} onAttempt={attemptId=>{if(product)attempts.current.set(product.linkId,attemptId);}}
       onReturn={()=>setProduct(null)}/>
     </Suspense>:
     <div className="profile-shop-status">
      <p role="status">{error?'This shop could not be opened.':store?'No products are available.':'Opening shop…'}</p>
      {error&&<a href={storePath}>Visit store</a>}
     </div>}
   </div>
  </Sheet>}
 </>;
}
