import type {CounterProductPreview,CounterStorePage} from '../receiz/counter/product-checkout';

export function readShopFirstFrame<T extends CounterProductPreview|CounterStorePage>():T|undefined{
 const state=document.querySelector<HTMLScriptElement>('#bank-shop-first-frame')?.textContent;
 if(!state)return undefined;
 try{return JSON.parse(state) as T;}catch{return undefined;}
}
