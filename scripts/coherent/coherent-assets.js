import release from './coherent-model/release.json' with {type:'json'};

export const MODEL_BASE='https://coherent.receiz.com/models/coherent/resolve/v2.0.0/q4f16_1/';
export const MODEL_ID=release.engine;
export const BASE_ENGINE=release.baseEngine;
export const MODEL_NOTICE_SHA256='43e1f8419ce65a034c5c09521c33e0cce5ea2a76ee1afee6555b6a6af9bf1835';

const hashes={...release.sha256,'NOTICE-Coherent.txt':MODEL_NOTICE_SHA256};
const interruptedTransferErrors=new Set(['TypeError','NetworkError','AbortError']);

async function readModelAsset(fetchAsset,url,options){
 const {signal}=options;
 for(let attempt=0;;attempt++){
  signal?.throwIfAborted();
  let response;
  try{
   response=await fetchAsset(url,options);
   if(response.ok){
    const bytes=await response.arrayBuffer();
    return {bytes,contentType:response.headers.get('Content-Type')||'application/octet-stream'};
   }
  }catch(error){
   signal?.throwIfAborted();
   if(attempt||globalThis.navigator?.onLine===false||!interruptedTransferErrors.has(error?.name))throw error;
   continue;
  }
  void response.body?.cancel().catch(()=>{});
  signal?.throwIfAborted();
  const transient=response.status===408||response.status===429||response.status>=500;
  if(attempt||globalThis.navigator?.onLine===false||!transient)throw Error('Coherent model asset unavailable');
 }
}

// The model origin serves immutable public bytes. Verify them before WebLLM
// admits them to its existing local asset store.
export function createModelAssetFetcher(fetchAsset){
 return async (input,init)=>{
  const url=new URL(input instanceof Request?input.url:input);
  const file=url.href.slice(MODEL_BASE.length);
  if(!url.href.startsWith(MODEL_BASE)||!Object.hasOwn(hashes,file))throw Error('Unknown Coherent model asset');
  const signal=init?.signal??(input instanceof Request?input.signal:undefined);
  const {bytes,contentType}=await readModelAsset(fetchAsset,url.href,{...init,method:'GET',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});
  signal?.throwIfAborted();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),byte=>byte.toString(16).padStart(2,'0')).join('');
  signal?.throwIfAborted();
  if(digest!==hashes[file])throw Error('Coherent model asset checksum mismatch');
  return new Response(bytes,{headers:{'Content-Type':contentType,'Content-Length':String(bytes.byteLength)}});
 };
}
