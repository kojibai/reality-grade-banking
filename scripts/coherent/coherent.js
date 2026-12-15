import {CreateMLCEngine,prebuiltAppConfig} from '@mlc-ai/web-llm';
import {createReceizLocalModel} from '@receiz/local-ai';
import {BASE_ENGINE,MODEL_BASE,MODEL_ID,createModelAssetFetcher} from './coherent-assets.js';
import {coherentMobileLimits,fitCoherentContext} from './coherent-context.js';
import {prepareCoherentWeights} from './coherent-model-preparation.js';

const stock=prebuiltAppConfig.model_list.find(entry=>entry.model_id===BASE_ENGINE);
const catalog={...prebuiltAppConfig,model_list:[{...stock,model_id:MODEL_ID,model:MODEL_BASE,model_lib:MODEL_BASE+'model.wasm'}]};
const limits = coherentMobileLimits(navigator);
const adapter = navigator.gpu?.requestAdapter();
const model = createReceizLocalModel({
 gpu:()=>({requestAdapter:()=>adapter}),
 load:async()=>({prebuiltAppConfig:catalog,CreateMLCEngine(id,config,options){
  return CreateMLCEngine(id,{...config,appConfig:{...config.appConfig,cacheBackend:'cache'}},
   limits ? {...options, context_window_size:limits.contextWindow} : options);
 }})
});

export async function prepareCoherentModel(onProgress){
 if(!(await adapter)?.features.has('shader-f16'))throw Error('coherent_webgpu_unavailable');
 const fetchAsset = self.fetch.bind(self);
 const fetchVerifiedAsset = createModelAssetFetcher((url,init)=>fetchAsset(url,{...init,priority:'low'}));
 self.fetch = fetchVerifiedAsset;
 // Populate WebLLM's existing verified cache before it starts parallel reads.
 await prepareCoherentWeights({
  cache:await caches.open('webllm/model'),fetchVerifiedAsset,transfers:1,report:onProgress
 });
 await model.warm({modelIds:[MODEL_ID],onProgress});
}

export async function generateCoherentReply({messages,signal,onText}){
 if(limits){
  const {messages:fitted}=await fitCoherentContext({
   history:messages.slice(1,-1),evidence:[],limit:limits.inputTokens,
   buildMessages:recent=>[messages[0],...recent,messages.at(-1)],
   async count(candidate){
    let tokens=24;
    for(const {content} of candidate){
     signal.throwIfAborted();
     tokens+=12+(await model.engine().tokenize(content)).length;
    }
    return tokens;
   }
  });
  messages=fitted;
 }
 let text='';
 try {
  for await(const chunk of model.stream({messages,signal,maxTokens: limits?.replyTokens ?? 640,temperature:0.15})){
   text+=chunk;onText(text);
  }
 } catch (error) {
  // As in Coherent mobile, an exhausted output window can deliver its real
  // generated text. Worker and transfer errors still interrupt the reply.
  if(!limits || error?.message!=='receiz_local_model_incomplete' || !text.trim())throw error;
 }
 if(!text.trim())throw Error('coherent_no_reply');
 return text;
}
