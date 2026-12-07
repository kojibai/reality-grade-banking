export interface WarmTwinContext {
 showcase?: readonly string[];
 conversation?: readonly {role:'user'|'assistant';body:string}[];
}

export interface WarmTwinOpening {
 warmTwinOpening(): void;
 prepareTwinOpening(message: string,context?: WarmTwinContext,scope?:string): Promise<string | undefined> | undefined;
 takeTwinOpening(message: string,context?: WarmTwinContext,scope?:string): Promise<string | undefined> | undefined;
}

const RECEIZ_RUNTIME = 'https://receiz.com/twin-runtime/v1/';
const OPENING_SHA256 = '494813c9a11074d1f8646a9c57708f2e482e86a64aadc23ef51f42a86deed498';
let runtime: Promise<WarmTwinOpening | undefined> | undefined;

async function loadPinnedRuntime(): Promise<WarmTwinOpening> {
 const response = await fetch(RECEIZ_RUNTIME+'opening.mjs',{credentials:'omit',redirect:'error'});
 if(!response.ok)throw Error('TWIN_OPENING_UNAVAILABLE');
 const code = await response.arrayBuffer();
 const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',code));
 const digest = Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
 if(digest!==OPENING_SHA256)throw Error('TWIN_OPENING_INTEGRITY');
 const moduleUrl = URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
 try{
  const loaded = await import(/* @vite-ignore */ moduleUrl) as WarmTwinOpening & {setTwinOpeningWorkerAddress(address:string):void};
  loaded.setTwinOpeningWorkerAddress(RECEIZ_RUNTIME+'worker.mjs');
  return loaded;
 }finally{URL.revokeObjectURL(moduleUrl);}
}

export function loadWarmTwinOpening(): Promise<WarmTwinOpening | undefined> {
 if(typeof window==='undefined'||!('gpu' in navigator)||!navigator.onLine)return Promise.resolve(undefined);
 runtime ??= loadPinnedRuntime().catch(() => {
  runtime = undefined;
  return undefined;
 });
 return runtime;
}
