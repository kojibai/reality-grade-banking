import {useSyncExternalStore} from 'react';

/** Optional preview code is shared only while requested. A failed chunk must
 * leave the held card in place and never reject the surrounding React tree. */
export function previewModule<T>(load:()=>Promise<{default:T}>){
 let ready:T|undefined,pending=false;
 const listeners=new Set<()=>void>();
 const empty=()=>undefined,off=()=>empty,read=()=>ready;
 function request(){
  if(ready||pending||!listeners.size)return;
  pending=true;
  void load().then(module=>{
   pending=false;ready=module.default;
   window.removeEventListener('online',request);
   for(const listener of listeners)listener();
  },()=>{
   pending=false;
   if(listeners.size)window.addEventListener('online',request);
  });
 }
 function subscribe(listener:()=>void){
  if(ready)return empty;
  listeners.add(listener);request();
  return ()=>{
   listeners.delete(listener);
   if(!listeners.size)window.removeEventListener('online',request);
  };
 }
 return function usePreview(active:boolean){
  return useSyncExternalStore(active?subscribe:off,active?read:empty,empty);
 };
}
