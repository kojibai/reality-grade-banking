import {useEffect,useRef,useState} from 'react';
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
export function deviceMessages(text:string,previous:readonly TwinAccessQuestion[],settings:TwinSettings|null){
 const persona=settings&&hasSavedPersona(settings)?settings.agent!.systemPersona.slice(0,400):'';
 const system:Message={role:'system',content:'You are a private Twin. Answer the last question concisely. Use only the conversation for personal facts. Ask for missing information. You cannot access external tools or perform actions. Never claim to send, save, pay, schedule or verify. '+persona};
 const history:Message[]=previous.slice(-4).flatMap<Message>(row=>row.answer&&!row.offer&&!row.recordId?
   [{role:'user',content:row.question.slice(0,600)},{role:'assistant',content:row.answer.slice(0,600)}]:[]);
 return {history,buildMessages:(recent:Message[]):Message[]=>[system,...recent,{role:'user',content:text}]};
}

type Connection=EventTarget&{saveData?:boolean;type?:string;effectiveType?:string};
export function allowTwinPreparation(network?:Connection|Pick<Connection,'type'|'saveData'|'effectiveType'>){
 return !network?.saveData&&network?.type!=='cellular'&&!['slow-2g','2g','3g'].includes(network?.effectiveType??'');
}

// The held conversation always answers first. Only a later turn may use the
// ready worker. An open identity never shares its prompt or preview with another.
export function useDeviceTwin(active:boolean,owner:object,thread:string){
 const [preview,setPreview]=useState<{id:string;text:string}>();
 const requestPreparation=useRef<()=>void>(undefined),releaseModel=useRef<()=>void>(undefined);
 const model=useRef<DeviceTwin|null>(null),turn=useRef<AbortController|null>(null);
 useEffect(()=>{
  if(!active||!('gpu' in navigator)||!window.isSecureContext)return;
  // A single set of weights already exceeds 600 MB before GPU allocation.
  const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory;
  // Some mobile WebViews do not report RAM. Don't assume unlimited GPU
  // headroom and start a large transfer there while the user is navigating.
  if(memory!==undefined&&memory<=2)return;
  // Even cached weights need GPU memory. On smaller touch devices wait
  // for a turn that can actually benefit, after the immediate local reply.
  let requested=!(navigator.maxTouchPoints>0&&(memory===undefined||memory<=4));
  const network=(navigator as Navigator&{connection?:Connection}).connection;
  let closed=false,loading=false,frame=0,idle=0;
  let client:DeviceTwin|undefined;
  const eligible=()=>requested&&!closed&&!document.hidden&&!model.current&&(!navigator.onLine||allowTwinPreparation(network));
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
    if(eligible()&&client===pending)model.current=pending;
   }catch{
    release();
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
    if(!model.current||document.hidden&&!turn.current)release();
   }else schedule();
  }
  requestPreparation.current=()=>{requested=true;schedule();};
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
 useEffect(()=>()=>{
  turn.current?.abort();turn.current=null;setPreview(undefined);
 },[active,owner,thread]);

 function compose(row:TwinAccessQuestion,previous:readonly TwinAccessQuestion[],settings:TwinSettings|null,commit:(answer:string)=>void){
  const client=model.current;
  if(!active||turn.current)return;
  if(!client){requestPreparation.current?.();return;}
  const controller=new AbortController(),signal=controller.signal;
  turn.current=controller;
  setPreview({id:row.id,text:'…'});
  let frame=0,latest='';
  const onText=(text:string)=>{
   latest=text;
   if(!frame&&!signal.aborted)frame=requestAnimationFrame(()=>{frame=0;if(!signal.aborted)setPreview({id:row.id,text:latest});});
  };
  void (async()=>{
   const {history,buildMessages}=deviceMessages(row.question,previous,settings);
   const abort=()=>client.cancel();
   signal.addEventListener('abort',abort,{once:true});
   const text=await client.ask(buildMessages(history),onText).finally(()=>signal.removeEventListener('abort',abort));
   if(!signal.aborted&&text.trim()){
    const output=text.trim();
    commit(output.length>1200?output.slice(0,1199)+'…':output);
   }
  })().catch(error=>{
   if(signal.aborted)return;
   // A failed device turn never authorizes a paid request.
   if(error?.message==='coherent_context_limit')commit('That message is longer than this device can handle. Try a shorter section.');
   else{
    // The immediate local answer is already retained. Drop any unfinished preview.
    if(model.current===client)releaseModel.current?.();
   }
  }).finally(()=>{
   cancelAnimationFrame(frame);
   if(turn.current===controller){
    turn.current=null;setPreview(undefined);
    if(document.hidden&&model.current===client)releaseModel.current?.();
   }
  });
 }
 return {compose,preview};
}
let shared:DeviceTwin|undefined;
