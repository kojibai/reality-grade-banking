import {useEffect,useRef,useState} from 'react';
import type {TwinAccessQuestion} from '../../receiz/messaging-retention';
import type {TwinSettings} from '../../receiz/twin-workspace';
import {hasSavedPersona} from './owner-twin';

type Message={role:'user'|'assistant'|'system';content:string};
type Coherent={
 prepareCoherentModel(progress?:(report:{progress:number})=>void):Promise<unknown>;
 releaseRuntime(runtime:unknown):void;
 fitCoherentInput(input:{history:Message[];evidence:never[];buildMessages(history:Message[]):Message[];signal:AbortSignal}):Promise<{messages:Message[]}>;
 generateCoherentReply(input:{messages:Message[];signal:AbortSignal;onText(text:string):void}):Promise<string>;
};
const path='/coherent-v2/mind-coherent.js';
const preference='bankeiz.coherent-v2.enabled';
const enabled=()=>{try{return localStorage.getItem(preference)==='1';}catch{return false;}};
const supported=()=>typeof navigator!=='undefined'&&'gpu' in navigator;

export function deviceMessages(text:string,previous:readonly TwinAccessQuestion[],settings:TwinSettings|null){
 const persona=settings&&hasSavedPersona(settings)?settings.agent!.systemPersona.slice(0,400):'';
 const system:Message={role:'system',content:'You are a private Twin. Answer the last question concisely. Use only the conversation for personal facts. Ask for missing information. You cannot access external tools or perform actions. Never claim to send, save, pay, schedule or verify. '+persona};
 const history:Message[]=previous.slice(-4).flatMap<Message>(row=>row.answer&&!row.offer&&!row.recordId?
   [{role:'user',content:row.question.slice(0,600)},{role:'assistant',content:row.answer.slice(0,600)}]:[]);
 return {history,buildMessages:(recent:Message[]):Message[]=>[system,...recent,{role:'user',content:text}]};
}

// Coherent owns worker startup, verified weights, token limits and cancellation.
// Only a device preference survives here. No second conversation or Mind store.
export function useDeviceTwin(active:boolean,owner:object,thread:string){
 const [opted,setOpted]=useState(()=>supported()&&enabled());
 const [state,setState]=useState<'off'|'loading'|'ready'|'failed'>('off');
 // Progress belongs only to settings. Do not reconcile the message list or
 // run its scroll pinning effects for each model shard.
 const progress=useRef(0),label=useRef<HTMLSpanElement|null>(null);
 const [preview,setPreview]=useState<{id:string;text:string}>();
 const model=useRef<Coherent|null>(null),turn=useRef<AbortController|null>(null);
 useEffect(()=>{
  if(!active||!opted)return;
  let closed=false,release:(()=>void)|undefined;
  setState('loading');progress.current=0;
  void (async()=>{
   const client:Coherent=await import(/* @vite-ignore */ path);
   if(closed)return;
   const runtime=await client.prepareCoherentModel(report=>{
    if(closed||!Number.isFinite(report.progress))return;
    const value=Math.max(0,Math.min(99,Math.floor(report.progress*100)));
    if(progress.current===value)return;
    progress.current=value;
    if(label.current)label.current.textContent=String(value);
   });
   // A second mount can share the same in-flight WebGPU load.
   if(closed){if(!leases)client.releaseRuntime(runtime);return;}
   release=()=>client.releaseRuntime(runtime);
   model.current=client;setState('ready');
   try{localStorage.setItem(preference,'1');}catch{/* session only */}
  })().catch(()=>{if(!closed)setState('failed');});
  leases++;
  return()=>{
   closed=true;model.current=null;
   if(!--leases)release?.();
   setState('off');
  };
 },[active,opted,owner]);
 useEffect(()=>()=>{
  turn.current?.abort();turn.current=null;setPreview(undefined);
 },[active,owner,thread,opted]);
 const control=active&&supported()?<div className="bank-twin-reply bank-twin-access-reply">
  <p role="status">{state==='ready'?'Coherent is ready on this device.':state==='loading'?<>Preparing Coherent · <span ref={label}>{progress.current}</span>% · You can keep chatting.</>:
   state==='failed'?'Coherent couldn’t start here. Your saved records and free tools still work.':
   'Write and brainstorm offline with Coherent. Free · About 670 MB once.'}</p>
  <button type="button" onClick={()=>{
   if(opted){try{localStorage.removeItem(preference);}catch{/* session only */}}
   setOpted(!opted);
  }}>{opted?'Turn off Coherent':'Enable Coherent'}</button>
 </div>:null;

 function compose(row:TwinAccessQuestion,previous:readonly TwinAccessQuestion[],settings:TwinSettings|null,commit:(answer:string)=>void){
  const client=model.current;
  if(!active||state!=='ready'||!opted||!client||turn.current)return;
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
    setState('failed');
    commit('Coherent couldn’t finish this reply. You can retry here or keep using your free tools.');
   }
  }).finally(()=>{
   cancelAnimationFrame(frame);
   if(turn.current===controller){turn.current=null;setPreview(undefined);}
  });
 }
 return {control,compose,preview};
}
let leases=0;
