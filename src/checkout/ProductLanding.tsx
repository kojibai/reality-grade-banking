import {ArrowRight,ChevronRight} from 'lucide-react';
import {formatMoney} from '../core/money';
import {profileUsernameLabel} from '../receiz/account-name';
import {counterProductTotal,type CounterProductPreview,type CounterStorePage} from '../receiz/counter/product-checkout';
import {counterProductPath,counterStorePath} from '../receiz/counter/product-links';
import {ProductDescription} from './ProductDescription';
import {ProductGallery} from './ProductGallery';
import {ShopHeader} from './ShopHeader';
import {ShopFooter} from './ShopFooter';

export type StoreProductListing={
 offer:CounterStorePage['offers'][number];seller:string;username:string;ownerUid:string;
};

export function ProductLanding({linkId,product,listing,embedded=false,selected=[],working=false,error='',unavailable=false,changeSelection,onStart,onRetry}:{
 linkId:string;product:CounterProductPreview|null;listing?:StoreProductListing;embedded?:boolean;selected?:string[];
 working?:boolean;error?:string;unavailable?:boolean;
 changeSelection?:(select:(previous:string[])=>string[])=>void;onStart?:()=>void;onRetry?:()=>void;
}){
 let total:string|null=null;
 if(product){
  try{total=counterProductTotal(product,selected);}
  catch{/* Leave checkout unavailable when these options exceed the supported total. */}
 }
 const choicesReady=product?.modifiers.every(group=>!group.required||group.options.some(option=>selected.includes(option.id)));
 const details=product?.information;
 const specifications=details?[
  ['Brand',details.brand],['Ingredients / materials',details.ingredients],['Allergens / care',details.allergens],
  ['Preparation',details.prepMinutes&&`${details.prepMinutes} min`],
  ['Service duration',details.durationMinutes&&`${details.durationMinutes} min`],
  ['Delivery',details.shippingRequired?'Shipping available':''],
 ].filter(([,value])=>value):[];
 const name=product?.name??(!unavailable?listing?.offer.name:undefined);
 const username=product?.username??listing?.username;
 const seller=product?.seller??listing?.seller;
 const image=listing?.offer.image;
 const images=product?.images??(image?[image]:[]);
 const ProductView=listing?'section':'main';
 return <div className="shop-shell">
  {!listing&&<ShopHeader storeHref={!embedded&&product?counterStorePath(product.username):undefined}/>}
  <ProductView className={`shop-product-layout${images.length?' has-gallery':''}`} aria-busy={working||!!listing&&!product&&!error}>
   {name&&<ProductGallery key={linkId} linkId={linkId} name={name} images={images}/>}
   <div className="shop-buy-panel">
   {name&&username?<header className="checkout-recipient">
    <h1>{name}</h1>
    <p>Sold by <a className="shop-seller" data-shop-route href={counterStorePath(username)} target={embedded?'_blank':undefined} rel={embedded?'noopener':undefined}>{seller||profileUsernameLabel(username)}</a></p>
   </header>:<header className="checkout-recipient"><h1>{unavailable?'This offering is unavailable.':error?'Checkout could not open.':'Opening the offering…'}</h1></header>}
   {listing&&!product&&!unavailable&&<>
    <div className="shop-price-row">{listing.offer.variantName&&<span>{listing.offer.variantName}</span>}<strong className="checkout-review-amount">{formatMoney(listing.offer.amountUsdCents)}</strong></div>
    {!error&&<button type="button" className="primary-button" disabled>{listing.offer.available?'Loading product details…':'Out of stock'}</button>}
   </>}
   {product&&!unavailable&&<>
    {!embedded&&product.modifiers.map(group=><fieldset key={group.id} className="checkout-product-options" disabled={working||!product.available}>
     <legend>{group.name}{group.required?' (required)':''}</legend>
     {group.options.map(option=>{
      const checked=selected.includes(option.id);
      const atLimit=group.max>1&&group.options.filter(entry=>selected.includes(entry.id)).length>=group.max;
      return <label key={option.id}>
       <input type="checkbox" checked={checked} disabled={!checked&&atLimit}
        onChange={event=>{
         const on=event.target.checked,groupIds=new Set(group.options.map(entry=>entry.id));
         changeSelection?.(previous=>on?[...previous.filter(id=>group.max!==1||!groupIds.has(id)),option.id]:previous.filter(id=>id!==option.id));
        }}/>
       <span>{option.name}</span><span>{option.priceUsdCents!=='0'?`+${formatMoney(option.priceUsdCents)}`:'Included'}</span>
      </label>;
     })}
    </fieldset>)}
    <div className="shop-price-row">{product.variantName&&<span>{product.variantName}</span>}{total!==null?<strong className="checkout-review-amount">{formatMoney(total)}</strong>:<p className="checkout-error" role="status">Choose a different combination of options.</p>}</div>
    {embedded?<a className="primary-button shop-checkout-link" target="_blank" rel="noopener noreferrer" href={counterProductPath(linkId)}>View and buy<ArrowRight size={16}/></a>:
    <button className="primary-button" disabled={!product.available||!choicesReady||working||total===null} onClick={onStart}>
     {working?'Starting checkout…':product.available?'Start checkout':'Out of stock'}<ArrowRight size={16}/>
    </button>}
    {product.description&&<ProductDescription value={product.description}/>}
    {!!specifications.length&&<details className="shop-product-information"><summary>Product details<ChevronRight size={17}/></summary>
     <dl>{specifications.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    </details>}
   </>}
   {error&&<p className="checkout-error" role="alert">{error}</p>}
   {!product&&error&&!unavailable&&<button type="button" className="secondary-button" onClick={onRetry}>Try again</button>}
   </div>
  </ProductView>
  {product&&!embedded&&<ShopFooter storeHref={counterStorePath(product.username)}/>}
 </div>;
}
