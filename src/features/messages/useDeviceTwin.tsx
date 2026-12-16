import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {TwinAccessQuestion} from '../../receiz/messaging-retention';
import type {TwinSettings} from '../../receiz/twin-workspace';
import {hasSavedPersona} from './owner-twin';

type Message={role:'user'|'assistant'|'system';content:string};
// One worker per open Twin session. Termination also cancels a pending
// transfer, including the interval before the first progress event.
function startDeviceTwin(){
 const worker=new Worker('/coherent-v2/twin-worker.js',{type:'module',name:'Private Twin'});
 let timer:number,closed=false;
 let fail:((error:Error)=>void)|undefined;
 const release=(error=new Error('coherent_worker_unavailable'))=>{
  if(closed)return;
  closed=true;clearTimeout(timer);worker.terminate();
  fail?.(error);fail=undefined;worker.onmessage=null;
 };
 function ask(messages?:Message[],onText?:(text:string)=>void){
  if(closed||fail)return Promise.reject(new Error('coherent_local_model_unavailable'));
  const timeout=()=>release(new Error('coherent_local_timeout'));
  const arm=()=>{clearTimeout(timer);timer=window.setTimeout(timeout,messages?90_000:120_000);};
  return new Promise<string>((resolve,reject)=>{
   fail=reject;
   worker.onmessage=({data:{type,value}})=>{
    if(type==='progress'||type==='text'){arm();if(type==='text')onText?.(value);return;}
    clearTimeout(timer);
    if(type==='ready'||type==='done')resolve(value);
    else reject(new Error(value||'coherent_worker_unavailable'));
    fail=undefined;worker.onmessage=null;
   };
   arm();
   if(messages)worker.postMessage(messages);
  });
 }
 worker.onerror=worker.onmessageerror=()=>release();
 const ready=ask().catch(error=>{release();throw error;});
 return {ready,ask,release,users:0,cancel:()=>worker.postMessage(null)};
}
type DeviceTwin=ReturnType<typeof startDeviceTwin>;
// Keep format instructions stable when a completed pair becomes history.
const oneQuestion=/\b(?:one question (?:at a time|only)|(?:only|just) (?:ask (?:me )?)?one question)\b/i;
const newTopic=/^(?:(?:new|different|unrelated|another) (?:topic|question|subject)|(?:let['’]s )?(?:switch|change) (?:gears|topics?|subjects?)|i['’]m (?:torn|deciding) between)\b/i;
function deviceRequest(text:string,prior?:TwinAccessQuestion){
 // Resolve references to a numbered alternative from the actual preceding
 // answer. Do not pass receipt, upgrade or other thread content to the model.
 if(prior?.answer&&!prior.offer&&!prior.recordId){
  const choice=/\b(?:the |only |option |number )(first|second|third|fourth|fifth|[1-5])\b/i.exec(text)?.[1].toLowerCase();
  if(choice){
   const n=Number(choice)||['','first','second','third','fourth','fifth'].indexOf(choice);
   const item=prior.answer.split('\n').find(line=>line.trimStart().startsWith(n+'. '));
   if(item)return text+'\nSelected item from your reply: '+item.slice(0,260);
  }
 }
 if(oneQuestion.test(text))return text+'\nAsk exactly one short question and stop.';
 if(/\b(?:ideas|alternatives|examples|options|objections|images|approaches)\b/i.test(text)&&/\b(?:two|three|four|five|[2-5])\b/i.test(text))
  return text+'\nUse a numbered list with one distinct idea per line.';
 if(/\b(?:turn (?:that|it|this) into|rewrite|write|compose|give me a version)\b/i.test(text))
  return text+'\nReturn the finished piece only, without commentary.';
 return text;
}
function questionOnly(text:string){
 const end=text.indexOf('?');
 return end<0?text:text.slice(0,end+1);
}
export function deviceMessages(text:string,previous:readonly TwinAccessQuestion[],settings:TwinSettings|null){
 const persona=settings&&hasSavedPersona(settings)?settings.agent!.systemPersona.slice(0,400):'';
 // Keep the previous 4 × 2 × 600 character ceiling. Short turns can
 // now reuse a longer, stable prefix in the worker's existing KV cache.
 const system:Message={role:'system',content:[
  'You are the user’s private Twin. Respond to the latest turn in their language. Follow their requested format and length.',
  'Be concise and specific. Do the requested work directly. Do not restate the request. Avoid filler and unnecessary questions.',
  'For decisions, name the tradeoff and propose a test with a measurable result. For writing, return only the requested work. For explanations, distinguish observations from possible causes.',
  'Only the user can establish personal facts or decisions. Never invent memories, quotes, or evidence. Say when you are unsure. You have no tools or live data. Never claim to have taken an action.',
  persona
 ].filter(Boolean).join(' ')};
 const history:Message[]=[];
 let remaining=4800;
 for(let i=newTopic.test(text)?-1:previous.length-1;i>=0&&history.length<24;i--){
  const row=previous[i];
  if(!row.answer||row.offer||row.recordId)continue;
  const request=deviceRequest(row.question,previous[i-1]);
  const size=request.length+row.answer.length;
  if(size>remaining)break;
  remaining-=size;
  history.push({role:'assistant',content:row.answer},{role:'user',content:request});
  if(newTopic.test(row.question))break;
 }
 history.reverse();
 return {history,buildMessages:(recent:Message[]):Message[]=>[system,...recent,{role:'user',content:deviceRequest(text,previous.at(-1))}]};
}

type Connection=EventTarget&{saveData?:boolean;type?:string;effectiveType?:string};
export function allowTwinPreparation(network?:Connection|Pick<Connection,'type'|'saveData'|'effectiveType'>){
 return !network?.saveData&&network?.type!=='cellular'&&!['slow-2g','2g','3g'].includes(network?.effectiveType??'');
}

// The held conversation always answers first. While the worker starts or
// streams, keep only the latest follow-up for this owner and thread.
export function useDeviceTwin(active:boolean,owner:object,thread:string){
 const [preview,setPreview]=useState<{id:string;text:string}>();
 const requestPreparation=useRef<()=>void>(undefined),releaseModel=useRef<()=>void>(undefined);
 const model=useRef<DeviceTwin|null>(null),turn=useRef<AbortController|null>(null);
 const waiting=useRef<(()=>void)|undefined>(undefined);
 const clearPending=()=>{waiting.current=undefined;};
 function resume(){
  if(!model.current||turn.current||document.hidden)return;
  const run=waiting.current;
  clearPending();
  run?.();
 }
 useEffect(()=>{
  if(!active||!('gpu' in navigator)||!window.isSecureContext)return;
  // A single set of weights already exceeds 600 MB before GPU allocation.
  const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory;
  // Some mobile WebViews do not report RAM. Don't assume unlimited GPU
  // headroom and start a large transfer there while the user is navigating.
  if(memory!==undefined&&memory<=2)return;
  // Even cached weights need GPU memory. On smaller touch devices wait
  // for a turn that can actually benefit, after the immediate local reply.
  const onDemand=/iPhone|iPad|iPod/.test(navigator.userAgent)||
   navigator.maxTouchPoints>0&&(navigator.platform==='MacIntel'||memory===undefined||memory<=4);
  // The pending turn itself is the request. A past request must not boot
  // a new GPU session after a visibility change, reconnect or thread switch.
  const network=(navigator as Navigator&{connection?:Connection}).connection;
  let closed=false,loading=false,frame=0,idle=0;
  let client:DeviceTwin|undefined;
  const eligible=()=>(!onDemand||!!waiting.current)&&!closed&&!document.hidden&&!model.current&&(!navigator.onLine||allowTwinPreparation(network));
  async function prepare(){
   idle=frame=0;
   if(!eligible()||loading)return;
   release();
   loading=true;
   try{
    const storage=await navigator.storage?.estimate?.();
    if(!eligible())return;
    if(navigator.onLine&&storage?.quota&&storage.quota-(storage.usage??0)<800_000_000&&
       !await window.caches?.has('webllm/model'))return;
    if(!eligible())return;
    const pending=client=shared??=startDeviceTwin();
    pending.users++;
    await pending.ready;
    if(eligible()&&client===pending){model.current=pending;resume();}
    else if(client===pending)release();
   }catch{
    clearPending();release();
   }finally{loading=false;}
  }
  function release(){
   if(!client)return;
   if(!--client.users){
    client.release();
    if(shared===client)shared=undefined;
   }
   model.current=null;client=undefined;
  }
  function schedule(){
   if(!eligible()||loading||idle||frame)return;
   frame=requestAnimationFrame(()=>{
    frame=0;
    if(!eligible())return;
    if(window.requestIdleCallback)idle=window.requestIdleCallback(()=>void prepare());
    else frame=requestAnimationFrame(()=>void prepare());
   });
  }
  function changed(){
   if(document.hidden||navigator.onLine&&!allowTwinPreparation(network)){
    clearPending();
    if(!model.current||document.hidden&&!turn.current)release();
   }else schedule();
  }
  requestPreparation.current=schedule;
  releaseModel.current=release;
  schedule();
  window.addEventListener('online',schedule);
  document.addEventListener('visibilitychange',changed);
  network?.addEventListener?.('change',changed);
  return()=>{
   closed=true;model.current=null;requestPreparation.current=releaseModel.current=undefined;
   if(frame)cancelAnimationFrame(frame);
   if(idle)window.cancelIdleCallback(idle);
   window.removeEventListener('online',schedule);
   document.removeEventListener('visibilitychange',changed);
   network?.removeEventListener?.('change',changed);
   release();
  };
 },[active,owner]);
 useLayoutEffect(()=>()=>{
  clearPending();turn.current?.abort();turn.current=null;setPreview(undefined);
 },[active,owner,thread]);

 function compose(row:TwinAccessQuestion,previous:readonly TwinAccessQuestion[]|(()=>readonly TwinAccessQuestion[]),settings:TwinSettings|null,commit:(answer:string)=>void){
  const client=model.current;
  if(!active||document.hidden)return;
  if(!client||turn.current){
   if(!requestPreparation.current)return;
   waiting.current=()=>compose(row,previous,settings,commit);
   if(!client)requestPreparation.current();
   return;
  }
  // Read again after a preceding stream commits. Its initial fallback must
  // not become the context for the next answer.
  const recent=typeof previous==='function'?previous():previous;
  const controller=new AbortController(),signal=controller.signal;
  turn.current=controller;
  setPreview({id:row.id,text:'…'});
  let frame=0,latest='';
  const single=oneQuestion.test(row.question);
  const onText=(text:string)=>{
   if(single&&latest.includes('?'))return;
   latest=single?questionOnly(text):text;
   if(!frame&&!signal.aborted)frame=requestAnimationFrame(()=>{frame=0;if(!signal.aborted)setPreview({id:row.id,text:latest});});
  };
  void (async()=>{
   const {history,buildMessages}=deviceMessages(row.question,recent,settings);
   const abort=()=>client.cancel();
   signal.addEventListener('abort',abort,{once:true});
   const text=await client.ask(buildMessages(history),onText).finally(()=>signal.removeEventListener('abort',abort));
   if(!signal.aborted&&text.trim()){
    const output=(single?questionOnly(text):text).trim();
    commit(output.length>1200?output.slice(0,1199)+'…':output);
   }
  })().catch(error=>{
   if(signal.aborted)return;
   // A failed device turn never authorizes a paid request.
   if(error?.message==='coherent_context_limit')commit('That message is longer than this device can handle. Try a shorter section.');
   else{
    // The immediate local answer is already retained. Drop any unfinished preview.
    clearPending();
    if(model.current===client)releaseModel.current?.();
   }
  }).finally(()=>{
   cancelAnimationFrame(frame);
   if(turn.current===controller){
    turn.current=null;setPreview(undefined);
    if(document.hidden&&model.current===client)releaseModel.current?.();
    else resume();
   }
  });
 }
 return {compose,preview,clearPending};
}
let shared:DeviceTwin|undefined;
