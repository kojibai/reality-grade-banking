import {CreateWebWorkerMLCEngine,prebuiltAppConfig,WebWorkerMLCEngineHandler} from '@mlc-ai/web-llm';
import {createReceizLocalModel} from '@receiz/local-ai';
import {BASE_ENGINE,MODEL_BASE,MODEL_ID,createModelAssetFetcher} from './coherent-assets.js';
import {coherentMobileLimits,fitCoherentContext} from './coherent-context.js';
import {prepareCoherentWeights} from './coherent-model-preparation.js';

const stock=prebuiltAppConfig.model_list.find(entry=>entry.model_id===BASE_ENGINE);
const catalog={...prebuiltAppConfig,model_list:[{...stock,model_id:MODEL_ID,model:MODEL_BASE,model_lib:MODEL_BASE+'model.wasm'}]};
let active,warming,progressListener;

export function startCoherentWorker(){
 const fetchVerifiedAsset = createModelAssetFetcher(self.fetch.bind(self));
 self.fetch = fetchVerifiedAsset;
 const handler = new WebWorkerMLCEngineHandler();
 self.onmessage = async event => {
  const {kind,content,uuid} = event.data;
  const contextWindow = content?.chatOpts?.[0]?.context_window_size;
  if (kind === 'reload' && content.modelId?.[0] === MODEL_ID && contextWindow < 4096) {
   try {
    await prepareCoherentWeights({
     cache: await caches.open('webllm/model'),
     fetchVerifiedAsset,
     transfers: contextWindow === 768 ? 1 : 2,
     report(progress) {
      self.postMessage({kind:'initProgressCallback',uuid:'',content:{progress,text:'Fetching param cache'}});
     },
    });
   } catch (error) {
    self.postMessage({kind:'throw',uuid,content:String(error)});
    return;
   }
  }
  handler.onmessage(event);
 };
}

function releaseRuntime(runtime){
 runtime.worker.terminate();
 if(active===runtime)active=undefined;
}

export async function prepareCoherentModel(onProgress){
 if(onProgress)progressListener=onProgress;
 if(active?.model.modelId())return active;
 if(!warming)warming=warmRuntime().finally(()=>{warming=undefined;progressListener=undefined;});
 return warming;
}

async function warmRuntime(){
 const adapter=await navigator.gpu?.requestAdapter();
 if(!adapter?.features.has('shader-f16'))throw Error('coherent_webgpu_unavailable');
 const limits = coherentMobileLimits(navigator);
 const worker=new Worker(new URL('./mind-coherent-worker.js',import.meta.url),{type:'module',name:'Receiz Mind Coherent v2'});
 const model=createReceizLocalModel({
  gpu:()=>({requestAdapter:async()=>adapter}),
  load:async()=>({prebuiltAppConfig:catalog,CreateWebWorkerMLCEngine(candidate,id,config,options){
   return CreateWebWorkerMLCEngine(candidate,id,{...config,appConfig:{...config.appConfig,cacheBackend:'cache'}},
    limits ? {...options, context_window_size: limits.contextWindow} : options);
  }})
 });
 const runtime={model,worker,limits};
 let timer,workerFailed;
 const unavailable=new Promise((_,reject)=>{workerFailed=()=>reject(Error('coherent_worker_unavailable'));});
 const armTimeout=()=>{
  clearTimeout(timer);
  timer=setTimeout(workerFailed,120_000);
 };
 worker.addEventListener('error',workerFailed,{once:true});
 armTimeout();
 try{
  await Promise.race([unavailable,model.warm({modelIds:[MODEL_ID],worker,onProgress(report){
   armTimeout();progressListener?.(report);
  }})]);
  active=runtime;
  return runtime;
 }catch(error){releaseRuntime(runtime);throw error;}
 finally{clearTimeout(timer);worker.removeEventListener('error',workerFailed);}
}

export async function fitCoherentInput({buildMessages,history,evidence,signal}){
 const runtime = await prepareCoherentModel();
 signal.throwIfAborted();
 if (!runtime.limits) return {messages: buildMessages(history,evidence), evidenceCount: evidence.length};

 const engine = runtime.model.engine();
 let timer, abort;
 const interrupted = new Promise((_,reject)=>{
  abort = () => reject(signal.reason);
  timer = setTimeout(()=>reject(Error('coherent_local_timeout')),10_000);
 });
 signal.addEventListener('abort',abort,{once:true});
 try{
  return await Promise.race([interrupted,fitCoherentContext({
   buildMessages,history,evidence,limit:runtime.limits.inputTokens,
   async count(messages){
    let tokens = 24;
    for (const {content} of messages) {
     signal.throwIfAborted();
     tokens += 12 + (await engine.tokenize(content)).length;
    }
    return tokens;
   }
  })]);
 }catch(error){
  if(error?.message==='coherent_local_timeout')releaseRuntime(runtime);
  throw error;
 }finally{
  clearTimeout(timer);
  signal.removeEventListener('abort',abort);
 }
}

export async function generateCoherentReply({messages,signal,onText}){
 signal.throwIfAborted();
 const runtime=await prepareCoherentModel();
 signal.throwIfAborted();
 let timer,fail;
 const interruption=new Promise((_,reject)=>{fail=reject;});
 const abort=()=>fail(signal.reason);
 const workerFailed=()=>fail(Error('coherent_worker_unavailable'));
 const armTimeout=()=>{clearTimeout(timer);timer=setTimeout(()=>fail(Error('coherent_local_timeout')),90_000);};
 signal.addEventListener('abort',abort,{once:true});
 runtime.worker.addEventListener('error',workerFailed,{once:true});
 armTimeout();
 async function generate(){
  let text='';
  try {
   for await(const chunk of runtime.model.stream({messages,signal,maxTokens: runtime.limits?.replyTokens ?? 640,temperature:0.15})){
    armTimeout();text+=chunk;onText(text);
   }
  } catch (error) {
   // As in Coherent mobile, an exhausted output window can deliver its real
   // generated text. Worker and transfer errors still interrupt the reply.
   if(!runtime.limits || error?.message!=='receiz_local_model_incomplete' || !text.trim())throw error;
  }
  if(!text.trim())throw Error('coherent_no_reply');
  return text;
 }
 try{return await Promise.race([generate(),interruption]);}
 catch(error){releaseRuntime(runtime);throw error;}
 finally{
  clearTimeout(timer);
  signal.removeEventListener('abort',abort);
  runtime.worker.removeEventListener('error',workerFailed);
 }
}
