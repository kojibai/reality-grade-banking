import {useSyncExternalStore} from 'react';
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

/** An early tap can select a different route while the carried document is
 * hydrating. The browser path is the snapshot, including missed events. */
export function usePublicRuntimePath(initialPath?:string){
 const current=()=>location.pathname;
 return useSyncExternalStore(subscribeToPublicLocation,current,()=>initialPath??(typeof location==='undefined'?'/':current()));
}

/** Hidden retained workspaces keep their state while suspending live work. */
export function usePublicRuntimeActive(name:PublicRuntime):boolean {
 return useSyncExternalStore(subscribeToPublicLocation,()=>!publicRuntimeRoot(name).hidden,()=>true);
}
