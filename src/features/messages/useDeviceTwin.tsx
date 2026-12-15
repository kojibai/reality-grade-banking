import {useEffect,useRef,useState} from 'react';
import type {TwinAccessQuestion} from '../../receiz/messaging-retention';
import type {TwinSettings} from '../../receiz/twin-workspace';
import {hasSavedPersona} from './owner-twin';

type Message={role:'user'|'assistant'|'system';content:string};
type Coherent={
 prepareCoherentModel():Promise<unknown>;
 releaseRuntime(runtime:unknown):void;
 fitCoherentInput(input:{history:Message[];evidence:never[];buildMessages(history:Message[]):Message[];signal:AbortSignal}):Promise<{messages:Message[]}>;
 generateCoherentReply(input:{messages:Message[];signal:AbortSignal;onText(text:string):void}):Promise<string>;
};
const path='/coherent-v2/mind-coherent.js';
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
 const model=useRef<Coherent|null>(null),turn=useRef<AbortController|null>(null);
 useEffect(()=>{
  if(!active||!('gpu' in navigator)||!window.isSecureContext)return;
  const network=(navigator as Navigator&{connection?:Connection}).connection;
  let closed=false,loading=false,frame=0,idle=0;
  const eligible=()=>!closed&&!document.hidden&&!model.current&&(!navigator.onLine||allowTwinPreparation(network));
  async function prepare(){
   idle=frame=0;
   if(!eligible()||loading)return;
   loading=true;
   try{
    const storage=await navigator.storage?.estimate?.();
    if(!eligible())return;
    if(navigator.onLine&&storage?.quota&&storage.quota-(storage.usage??0)<800_000_000&&
       !await window.caches?.has('webllm/model'))return;
    const client:Coherent=await import(/* @vite-ignore */ path);
    if(!eligible())return;
    const runtime=await client.prepareCoherentModel();
    if(closed){if(!leases)client.releaseRuntime(runtime);return;}
    release=()=>client.releaseRuntime(runtime);
    model.current=client;
   }catch{/* Continue with the held Twin. Retry on reconnect or return. */}
   finally{loading=false;}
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
  leases++;
  schedule();
  window.addEventListener('online',schedule);
  document.addEventListener('visibilitychange',schedule);
  network?.addEventListener?.('change',schedule);
  return()=>{
   closed=true;model.current=null;
   if(frame)cancelAnimationFrame(frame);
   if(idle)window.cancelIdleCallback(idle);
   window.removeEventListener('online',schedule);
   document.removeEventListener('visibilitychange',schedule);
   network?.removeEventListener?.('change',schedule);
   if(!--leases){release?.();release=undefined;}
  };
 },[active,owner]);
 useEffect(()=>()=>{
  turn.current?.abort();turn.current=null;setPreview(undefined);
 },[active,owner,thread]);

 function compose(row:TwinAccessQuestion,previous:readonly TwinAccessQuestion[],settings:TwinSettings|null,commit:(answer:string)=>void){
  const client=model.current;
  if(!active||!client||turn.current)return;
  const controller=new AbortController(),signal=controller.signal;
  turn.current=controller;
  setPreview({id:row.id,text:'…'});
  let frame=0,latest='';
  const onText=(text:string)=>{
   latest=text;
   if(!frame&&!signal.aborted)frame=requestAnimationFrame(()=>{frame=0;if(!signal.aborted)setPreview({id:row.id,text:latest});});
  };
  void (async()=>{
   const {messages}=await client.fitCoherentInput({...deviceMessages(row.question,previous,settings),evidence:[],signal});
   const text=await client.generateCoherentReply({messages,signal,onText});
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
    model.current=null;
   }
  }).finally(()=>{
   cancelAnimationFrame(frame);
   if(turn.current===controller){turn.current=null;setPreview(undefined);}
  });
 }
 return {compose,preview};
}
let leases=0;
let release:(()=>void)|undefined;
