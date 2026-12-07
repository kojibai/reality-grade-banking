import type {Plugin} from 'vite';
import {counterProductEmbedRoute,counterStoreEmbedRoute,counterStoreRoute} from '../src/receiz/counter/product-links';
export function checkoutEntryPath(url:string){
 const path=url.split('?')[0];
 if(counterStoreRoute(path)||counterStoreEmbedRoute(path))return '/pay/shop.html';
 if(counterProductEmbedRoute(path))return '/pay/checkout.html';
 return !['/pay/checkout.html','/pay/shop.html','/pay/index.html','/pay/','/pay'].includes(path)&&path.startsWith('/pay/')?'/pay/checkout.html':null;
}
export function checkoutPreviewPlugin():Plugin{
 const middleware=(req:{url?:string},_res:unknown,next:()=>void)=>{const entry=checkoutEntryPath(req.url??'');if(entry)req.url=entry;next();};
 return{name:'bankeiz-hosted-checkout',configureServer(server){server.middlewares.use(middleware);},configurePreviewServer(server){server.middlewares.use(middleware);}};
}
