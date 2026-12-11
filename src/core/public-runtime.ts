import {useCallback,useRef,useSyncExternalStore} from 'react';
import {flushSync} from 'react-dom';

export type PublicRuntime='ledger'|'explore'|'verify'|'conformance'|'receipt'|'feed'|'discover'|'vote';
export function publicRuntimeRoot(name:PublicRuntime):HTMLElement {
 const root=document.querySelector<HTMLElement>(`[data-public-runtime="${name}"]`)??document.getElementById(name==='vote'?'vote-root':'root');
 if(!root)throw Error('PUBLIC_WORKSPACE_ROOT_MISSING');
 return root;
}
function subscribeToPublicLocation(notify:()=>void){
 const changed=()=>flushSync(notify);
 addEventListener('popstate',changed);
 addEventListener('receiz-bank:surface',changed);
 return()=>{removeEventListener('popstate',changed);removeEventListener('receiz-bank:surface',changed);};
}

/** Hydrate from the carried path and then observe the browser path. A held
 * destination prepared before navigation owns its first frame until the router
 * commits or the browser moves away from its origin. */
export function usePublicRuntimePath(initialPath?:string,mountedBeforeNavigationFrom?:string){
 const pending=useRef(mountedBeforeNavigationFrom);
 const subscribe=useCallback((notify:()=>void)=>subscribeToPublicLocation(()=>{
  pending.current=undefined;
  notify();
 }),[]);
 const current=()=>initialPath&&pending.current===location.pathname?initialPath:location.pathname;
 return useSyncExternalStore(subscribe,current,()=>initialPath??(typeof location==='undefined'?'/':current()));
}

/** Hidden retained workspaces keep their state while suspending live work. */
export function usePublicRuntimeActive(name:PublicRuntime):boolean {
 return useSyncExternalStore(subscribeToPublicLocation,()=>!publicRuntimeRoot(name).hidden,()=>false);
}
