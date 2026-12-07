import {useState} from 'react';
import {counterProductImageUrl,type CounterPublicImage} from '../receiz/counter/product-checkout';

export function ProductGallery({linkId,name,images}:{linkId:string;name:string;images:CounterPublicImage[]}){
 const [selected,select]=useState(0);
 const image=images[selected]??images[0];
 if(!image)return null;
 return <section className="shop-gallery" aria-label="Product photos">
  <img className="shop-gallery-primary" src={counterProductImageUrl(linkId,image)} alt={image.alt||name} fetchPriority="high" referrerPolicy="no-referrer"/>
  {images.length>1&&<div className="shop-gallery-picker">
   {images.map((photo,index)=><button key={photo.source+index} type="button" aria-label={`View photo ${index+1}`}
    aria-pressed={photo===image} onClick={()=>select(index)}>
    <img src={counterProductImageUrl(linkId,photo)} alt="" loading="lazy" referrerPolicy="no-referrer"/>
   </button>)}
  </div>}
 </section>;
}
