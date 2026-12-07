export interface WarmTwinContext {
 showcase?: readonly string[];
 conversation?: readonly {role:'user'|'assistant';body:string}[];
}

export interface WarmTwinOpening {
 warmTwinOpening(): void;
 prepareTwinOpening(message: string,context?: WarmTwinContext,scope?:string): Promise<string | undefined> | undefined;
 beginTwinOpening(message: string,context?: WarmTwinContext,scope?:string): WarmTwinDraft;
}

export interface WarmTwinDraft {
 ready?: string;
 result?: Promise<string | undefined>;
}

const RECEIZ_RUNTIME = 'https://receiz.com/twin-runtime/v1/';
const OPENING_SHA256 = '94b776190d8824cd0cb1479233a4a2e46a7edb3f7053ad346bbe49d060fd189c';
let runtime: Promise<WarmTwinOpening | undefined> | undefined;

async function loadPinnedRuntime(): Promise<WarmTwinOpening> {
 const response = await fetch(RECEIZ_RUNTIME+'opening-parallel.mjs',{credentials:'omit',redirect:'error'});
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
