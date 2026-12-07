import {BANK_PUBLIC_ORIGIN} from '../config.js';

export const COUNTER_PRODUCT_PATH='/api/connect/merchant-counter/product';
export const counterProductId=(value:unknown):value is string=>
 typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);

export function counterProductPath(linkId:string){
 if(!counterProductId(linkId))throw Error('This buy link is invalid.');
 return `/pay/product/${linkId}/`;
}

export function counterProductUrl(linkId:string){
 return new URL(counterProductPath(linkId),BANK_PUBLIC_ORIGIN).href;
}

export function counterProductEmbedUrl(linkId:string){
 if(!counterProductId(linkId))throw Error('This buy link is invalid.');
 return new URL(`/embed/product/${linkId}/`,BANK_PUBLIC_ORIGIN).href;
}

export function counterProductEmbedRoute(pathname:string){
 const id=/^\/embed\/product\/([a-f0-9-]{36})\/?$/.exec(pathname)?.[1];
 return counterProductId(id)?id:null;
}

export const counterStoreUsername=(value:unknown):value is string=>
 typeof value==='string'&&/^[a-z0-9_]{3,24}$/.test(value);

export function counterStorePath(username:string){
 if(!counterStoreUsername(username))throw Error('This store link is invalid.');
 return `/shop/${username}/`;
}

export function counterStoreUrl(username:string){
 return new URL(counterStorePath(username),BANK_PUBLIC_ORIGIN).href;
}

export const counterStoreRoute=(pathname:string)=>/^\/shop\/([a-z0-9_]{3,24})\/?$/.exec(pathname)?.[1]??null;

export function permittedCounterProductQuery(params:URLSearchParams){
 if(params.has('store'))return params.getAll('store').length===1&&counterStoreUsername(params.get('store'))&&
  [...params.keys()].every(key=>key==='store'||key==='after')&&
  (!params.has('after')||params.getAll('after').length===1&&!!params.get('after')&&params.get('after')!.length<=100);
 return params.getAll('link').length===1&&counterProductId(params.get('link'))&&
  [...params.keys()].every(key=>key==='link'||key==='order')&&
  (!params.has('order')||params.getAll('order').length===1&&counterProductId(params.get('order')));
}

export const counterStoreEmbedRoute=(pathname:string)=>/^\/embed\/shop\/([a-z0-9_]{3,24})\/?$/.exec(pathname)?.[1]??null;
export function counterStoreEmbedUrl(username:string){
 return new URL('/embed'+counterStorePath(username),BANK_PUBLIC_ORIGIN).href;
}
