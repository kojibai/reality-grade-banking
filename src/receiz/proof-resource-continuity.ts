export type BankProofResources={wasm:Uint8Array;zkey:Uint8Array};
type ResourceCache={match(path:string):Promise<Response|undefined>};
// A single, disposable preparation for the visible new-account entrance.
// Only public circuit bytes are held. A caller with its own cache, lifecycle
// or fetch implementation always retains its original isolation.
let prepared: {network:typeof fetch;read:Promise<BankProofResources>;controller:AbortController}|undefined;
export function prepareEntryResources(network:typeof fetch){
 if(prepared)return;
 const controller=new AbortController();
 const read=loadBankProofResources(network,undefined,controller.signal);
 prepared={network,read,controller};
 void read.catch(()=>{if(prepared?.read===read)prepared=undefined;});
}
export function releaseEntryResources(){
 const idle=prepared;prepared=undefined;
 idle?.controller.abort();
}

/** Public proving resources are also in the versioned offline installation.
 * SDK/native sealing checks their canonical hashes before generating a proof. */
export async function loadBankProofResources(network:typeof fetch,local?:ResourceCache,signal?:AbortSignal):Promise<BankProofResources>{
 if(!local&&!signal&&prepared?.network===network){
  const pending=prepared;prepared=undefined;
  try{return await pending.read;}catch{/* Speculation cannot prevent an ordinary retry. */}
 }
 const retained=local??(typeof caches!=='undefined'?{match:(path:string)=>caches.match(new URL(path,location.origin).href)}:undefined);
 const resources=await Promise.all(['/zk/document-seal.wasm','/zk/document-seal.zkey'].map(async path=>{
   const cached=await retained?.match(path).catch(()=>undefined);
   const response=cached?.ok?cached:await network(path,{credentials:'omit',signal});
   if(!response.ok)throw Error('Receiz proof resources are unavailable.');
   const bytes=new Uint8Array(await response.arrayBuffer());
   if(!bytes.length||bytes.length>32*1024*1024)throw Error('Receiz proof resources are unavailable.');
   return bytes;
 }));return{wasm:resources[0],zkey:resources[1]};
}
