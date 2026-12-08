import type {CounterProductPreview,CounterStorePage} from '../receiz/counter/product-checkout';
import {CounterProductError} from '../receiz/counter/product-checkout';
import {counterStorePath} from '../receiz/counter/product-links';

export function readShopFirstFrame<T extends CounterProductPreview|CounterStorePage>(page:Document=document):T|undefined{
 return parseShopFrame<T>(page.querySelector<HTMLScriptElement>('#bank-shop-first-frame')?.textContent);
}

function parseShopFrame<T>(state?:string|null):T|undefined{
 if(!state)return undefined;
 try{return JSON.parse(state) as T;}catch{return undefined;}
}

/** The worker serves the exact saved document immediately. Only that document
 * asks for a successor, using the same anonymous HTML transport as first visit. */
export async function refreshHeldShopFrame<T extends CounterProductPreview|CounterStorePage>(selection:string,signal:AbortSignal){
 if(document.querySelector<HTMLMetaElement>('meta[name="bank-shop-frame"]')?.content!=='held')return undefined;
 const response=await fetch(location.pathname,{
  credentials:'omit',cache:'no-store',redirect:'error',signal,headers:{'X-Bankeiz-Shop-Refresh':'1'},
 });
 if(response.headers.get('X-Bankeiz-Shop-Document')!==selection)return undefined;
 if(response.status===404)throw new CounterProductError(selection.startsWith('store:')?'merchant_counter_store_unavailable':'merchant_counter_product_unavailable');
 if(!response.ok)return undefined;
 const html=await response.text();
 return parseShopFrame<T>(/<script type="application\/json" id="bank-shop-first-frame">([\s\S]*?)<\/script>/.exec(html)?.[1]);
}

export function keepLoadedShopImage(image:HTMLImageElement|null){
 if(image?.complete&&image.naturalWidth)navigator.serviceWorker?.controller?.postMessage({type:'BANK_VISITED_SHOP_IMAGE',url:image.currentSrc});
}

export function refreshPublishedStorefront(username:string){
 if(!navigator.serviceWorker?.controller)return;
 void fetch(counterStorePath(username),{
  credentials:'omit',cache:'no-store',redirect:'error',headers:{'X-Bankeiz-Shop-Refresh':'1'},
 }).catch(()=>{});
}
