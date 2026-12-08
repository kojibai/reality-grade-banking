export interface WarmTwinContext {
 showcase?: readonly string[];
 conversation?: readonly {role:'user'|'assistant';body:string}[];
}

export interface WarmTwinOpening {
 warmTwinOpening(preferFull?:boolean): void;
 prepareTwinOpening(message: string,context?: WarmTwinContext,scope?:string): Promise<string | undefined> | undefined;
 beginTwinOpening(message: string,context?: WarmTwinContext,scope?:string): WarmTwinDraft;
 projectStableTwinReply?(opening:string|undefined,nativeText:string):string;
}

export interface WarmTwinDraft {
 ready?: string;
 result?: Promise<string | undefined>;
}

const RECEIZ_RUNTIME = 'https://receiz.com/twin-runtime/v1/';
const MODEL_ORIGIN = 'https://coherent.receiz.com';
const OPENING_SHA256 = '77b9537f855072df350f0dc693c3e0592552bce8cb7336ae3f365382021fdbe2';
let runtime: Promise<WarmTwinOpening | undefined> | undefined;

async function loadPinnedRuntime(): Promise<WarmTwinOpening> {
 if(!document.head.querySelector(`link[rel="preconnect"][href="${MODEL_ORIGIN}"]`)){
  const link=document.createElement('link');
  link.rel='preconnect';link.href=MODEL_ORIGIN;link.crossOrigin='anonymous';document.head.append(link);
 }
 const response = await fetch(RECEIZ_RUNTIME+'opening-stable.mjs',{credentials:'omit',redirect:'error'});
 if(!response.ok)throw Error('TWIN_OPENING_UNAVAILABLE');
 const code = await response.arrayBuffer();
 const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',code));
 const digest = Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
 if(digest!==OPENING_SHA256)throw Error('TWIN_OPENING_INTEGRITY');
 const moduleUrl = URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
 try{
  const loaded = await import(/* @vite-ignore */ moduleUrl) as WarmTwinOpening & {setTwinOpeningWorkerAddress(address:string):void};
  loaded.setTwinOpeningWorkerAddress(RECEIZ_RUNTIME+'worker-stable.mjs');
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

/** Use idle time on the booking page while the calendar and chat load normally. */
export function warmBookingTwinInBackground(): () => void {
 const browser=navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string};deviceMemory?:number};
 const {connection,deviceMemory}=browser;
 if(connection?.saveData||/2g$/.test(connection?.effectiveType??'')||
  (browser.maxTouchPoints>0&&typeof deviceMemory==='number'&&deviceMemory<=4))return ()=>{};
 const start=()=>{
  if(document.visibilityState!=='hidden')void loadWarmTwinOpening().then(runtime=>runtime?.warmTwinOpening(true));
 };
 if(typeof window.requestIdleCallback==='function'){
  const idle=window.requestIdleCallback(start);
  return ()=>window.cancelIdleCallback(idle);
 }
 let timer:number|undefined;
 const frame=window.requestAnimationFrame(()=>{timer=window.setTimeout(start,0);});
 return ()=>{window.cancelAnimationFrame(frame);window.clearTimeout(timer);};
}
