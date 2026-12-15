import {MODEL_BASE} from './coherent-assets.js';

export async function prepareCoherentWeights({cache,fetchVerifiedAsset,transfers,report}){
 const manifestUrl = MODEL_BASE + 'tensor-cache.json';
 let manifest = await cache.match(manifestUrl);
 if (!manifest) {
  manifest = await fetchVerifiedAsset(manifestUrl);
  await cache.put(manifestUrl,manifest.clone());
 }
 const {records} = await manifest.json();
 if (!Array.isArray(records) || !records.length || records.length > 32 || records.some(({dataPath,nbytes})=>
  !/^params_shard_\d+\.bin$/.test(dataPath) || !Number.isSafeInteger(nbytes) || nbytes <= 0)) {
  throw Error('Invalid pinned Coherent weight manifest');
 }

 const weights = records.slice().sort((a,b)=>b.nbytes-a.nbytes);
 const totalBytes = weights.reduce((sum,{nbytes})=>sum+nbytes,0);
 const controller = new AbortController();
 let completedBytes = 0;
 async function prepareLane(){
  try {
   while (weights.length && !controller.signal.aborted) {
    const {dataPath,nbytes} = weights.shift();
    const url = MODEL_BASE + dataPath;
    if (await cache.match(url)) {
     completedBytes += nbytes;
     continue;
    }
    const response = await fetchVerifiedAsset(url,{signal:controller.signal});
    if (response.headers.has('Content-Length') && Number(response.headers.get('Content-Length')) !== nbytes) {
     throw Error('Pinned Coherent weight size mismatch');
    }
    await cache.put(url,response);
    completedBytes += nbytes;
    report(completedBytes/totalBytes);
   }
  } catch (error) {
   controller.abort(error);
   throw error;
  }
 }

 // WebLLM reads this same Cache Storage scope after the bounded lanes finish.
 // Retried or reopened workers reuse each verified file already in the cache.
 await Promise.all(Array.from({length:Math.min(transfers,weights.length)},prepareLane));
}
