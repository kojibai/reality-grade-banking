import {loadWarmTwinOpening,type WarmTwinOpening,type WarmTwinContext,type WarmTwinDraft} from "./warm-twin-opening";
import {validCalendarTimezone} from './calendar-timezone';
import {readBookingPrice} from './booking-settings';
import {readBookingSchedule} from './public-booking';
import type {BookingPrice} from './organizer-types';
import type {PaidBookingInput} from './paid-booking';
import {bookingOverrides} from './booking-link';
import {createPublicBookingIdentity,type PublicBookingIdentity,type BookingIdentityHeaders} from './public-booking-identity';

export interface PublicBookingMessage {
 id:string;role:'user'|'assistant';body:string;status:'pending'|'streaming'|'accepted'|'interrupted';
 deviceOpening?:string;displayBody?:string;
}
export interface PendingBookingMessage {
 readonly message:string;readonly clientOperationId:string;readonly quoteExpiresAt:string;
 readonly clientUserMessageId:string;readonly clientAssistantMessageId:string;
 readonly replyToOperationId:string|null;readonly locale:string;readonly timezone:string;
 readonly tentativeOpening?:string;
}
export interface PublicTwinBookingConfirmation {
 eventId:string;title:string;startAt:string;endAt:string;attendeeName:string;attendeeEmail:string;timezone:string|null;location:string;
}
export interface PublicTwinBookingPaymentRequest {username:string;proposalOperationId:string;bookingPrice:BookingPrice;input:PaidBookingInput}
export interface PublicBookingConversationSnapshot {
 bookingPaymentRequest:PublicTwinBookingPaymentRequest|null;
 draft:string;messages:readonly PublicBookingMessage[];busy:boolean;pending:PendingBookingMessage|null;
 lastAcceptedOperationId:string|null;error:string;bookingConfirmation:PublicTwinBookingConfirmation|null;
 /** Exact accepted native reply retains proposal, memory and proof relationships. */
 reply:Record<string,unknown>|null;
}
export interface PublicBookingConversationController {
 known():PublicBookingConversationSnapshot;subscribe(listener:()=>void):()=>void;
 warmIdentity():void;refreshIdentity(identity?:PublicBookingIdentity):void;setDraft(value:string):void;send():Promise<void>;retry():Promise<void>;dispose():void;
}
// Match the existing public native relay; optional carried context is not visible text.
const MAX_NATIVE_EVENT=32*1024*1024;
const record=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const validUsername=(username:string)=>/^[a-z0-9_]{3,24}$/.test(username);

export {createPublicBookingRequest} from './public-booking-request';
function confirmation(raw:unknown):PublicTwinBookingConfirmation|null{
 if(raw===undefined||raw===null)return null;
 const value=record(raw);
 if(!['eventId','title','startAt','endAt','attendeeName','attendeeEmail','location'].every(key=>typeof value[key]==='string')||!value.eventId||!Number.isFinite(Date.parse(String(value.startAt)))||!Number.isFinite(Date.parse(String(value.endAt)))||Date.parse(String(value.endAt))<=Date.parse(String(value.startAt))||value.timezone!==null&&typeof value.timezone!=='string')throw Error('RECEIZ_RESULT_UNCONFIRMED');
 return value as unknown as PublicTwinBookingConfirmation;
}

/** Projection of a tool-derived accepted reply, never financial approval. */
function paymentRequest(raw:unknown,username:string,pending:PendingBookingMessage):PublicTwinBookingPaymentRequest|null{
 if(raw===undefined||raw===null)return null;const value=record(raw),input=record(value.input),price=readBookingPrice(value.bookingPrice);
 const stamp=(v:unknown)=>typeof v==='string'&&v.length<=40&&Number.isFinite(Date.parse(v));
 if(value.username!==username||!pending.replyToOperationId||value.proposalOperationId!==pending.replyToOperationId||!price||price.priceUsdCents==='0'||input.bookingOfferId!==undefined&&(typeof input.bookingOfferId!=='string'||!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(input.bookingOfferId))||input.meeting!==true||input.bookingPolicyRevision!==price.policyRevision||Object.keys(input).some(key=>!['slotStartAt','name','email','timezone','notes','questions','scheduleConfig','meeting','bookingPolicyRevision','bookingOfferId'].includes(key))||!stamp(input.slotStartAt)||typeof input.name!=='string'||!input.name.trim()||input.name.length>72||typeof input.email!=='string'||input.email.length>200||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)||!validCalendarTimezone(input.timezone)||typeof input.notes!=='string'||input.notes.length>2000||!Array.isArray(input.questions)||input.questions.length>12||input.questions.some(raw=>{const q=record(raw);return typeof q.id!=='string'||q.id.length>200||typeof q.label!=='string'||q.label.length>1000||typeof q.required!=='boolean'||typeof q.answer!=='string'||q.answer.length>2000;}))throw Error('RECEIZ_RESULT_UNCONFIRMED');
 if(input.scheduleConfig!==undefined)readBookingSchedule(input.scheduleConfig);
 return structuredClone({username,proposalOperationId:pending.replyToOperationId,bookingPrice:price,input:input as unknown as PaidBookingInput});
}

export function createPublicBookingConversation({username,options,request=globalThis.fetch,identity=createPublicBookingIdentity(),opening,ownerUserId}:{username:string;options:URLSearchParams;request?:typeof fetch;identity?:PublicBookingIdentity;opening?:WarmTwinOpening;ownerUserId?:string}):PublicBookingConversationController{
 if(!validUsername(username))throw Error('BOOKING_USERNAME_REQUIRED');
 const params=bookingOverrides(new URLSearchParams(options));params.sort();
 const path='/api/bank/booking/'+username+'/conversation'+(params.size?'?'+params:'');
 const empty=():PublicBookingConversationSnapshot=>({draft:'',messages:[],busy:false,pending:null,lastAcceptedOperationId:null,error:'',bookingConfirmation:null,bookingPaymentRequest:null,reply:null});
 let state=empty(),selectedScope=identity.scope?.()??null,generation=0;
 const scopedStates=new Map<string,PublicBookingConversationSnapshot>();
 const listeners=new Set<()=>void>();let disposed=false,active:AbortController|null=null,work:Promise<void>|null=null;
 let openingRuntime=opening,openingTimer:ReturnType<typeof setTimeout>|undefined;
 let heldShowcase: readonly string[]=[];
 const openingContext=():WarmTwinContext=>({
  showcase:heldShowcase,
  conversation:state.messages.filter(row=>row.status==='accepted').slice(-4),
 });
 const openingScope=()=>JSON.stringify([username,selectedScope,state.lastAcceptedOperationId]);

 const operationProofs=new Map<string,Promise<BookingIdentityHeaders>|null>();
 const publish=(patch:Partial<PublicBookingConversationSnapshot>)=>{if(disposed)return;state={...state,...patch};for(const listener of listeners)listener();};
 const reviseMessage=(id:string,patch:Partial<PublicBookingMessage>)=>publish({messages:state.messages.map(row=>row.id===id?{...row,...patch}:row)});
 const replyText=(held:PublicBookingMessage|undefined,body:string)=>({
  body,deviceOpening:held?.deviceOpening,
  displayBody:held?.deviceOpening?openingRuntime?.projectStableTwinReply?.(held.deviceOpening,body):undefined,
 });
 const assertLive=(pending?:PendingBookingMessage,version=generation)=>{if(disposed||version!==generation||active?.signal.aborted||pending&&state.pending?.clientOperationId!==pending.clientOperationId)throw Error('CONVERSATION_CLOSED');};
 const interrupted=(value:PublicBookingConversationSnapshot):PublicBookingConversationSnapshot=>({...value,busy:false,messages:value.messages.map(row=>row.status==='accepted'?row:{...row,status:'interrupted'})});
 const invalidate=()=>{generation++;active?.abort();active=null;work=null;};
 function selectScope(next:string|null){
  if(disposed||next===selectedScope||selectedScope===null&&next!==null&&(state.pending||state.busy))return;
  const anonymous=selectedScope===null?state:empty();
  if(selectedScope!==null)scopedStates.set(selectedScope,interrupted(state));
  invalidate();selectedScope=next;
  const held=next?scopedStates.get(next):undefined;
  if(!held){publish(next?interrupted(anonymous):empty());return;}
  const messages=[...new Map([...held.messages,...anonymous.messages].map(row=>[row.id,row])).values()];
  publish({...held,...(anonymous.messages.length?anonymous:{}),messages,busy:false,draft:anonymous.draft||held.draft,pending:held.pending??anonymous.pending,lastAcceptedOperationId:held.pending?held.lastAcceptedOperationId:anonymous.lastAcceptedOperationId??held.lastAcceptedOperationId,bookingConfirmation:anonymous.bookingConfirmation??held.bookingConfirmation,bookingPaymentRequest:anonymous.bookingPaymentRequest??held.bookingPaymentRequest});
 }
 function syncScope(){selectScope(identity.scope?.()??null);}

 const accept=(event:Record<string,unknown>,pending:PendingBookingMessage)=>{
  const reply=record(event.reply);
  if(record(event.world).username!==username||typeof reply.message!=='string'||event.assistantMessage&&record(event.assistantMessage).id!==pending.clientAssistantMessageId)throw Error('RECEIZ_SOURCE_MISMATCH');
  const booked=confirmation(reply.bookingConfirmation),payment=paymentRequest(reply.bookingPaymentRequest,username,pending);
  // Preserve prior accepted history; native memory may be a bounded window.
  // UUID transport identities let the current provisional rows become the
  // actual native rows without remounting or comparing message text.
  const rows=new Map(state.messages.map(row=>[row.id,row]));
  const incoming=new Map<string,PublicBookingMessage>();
  if(Array.isArray(reply.memory))for(const raw of reply.memory){const row=record(raw);if(typeof row.id!=='string'||!['user','assistant'].includes(String(row.role))||typeof row.body!=='string')continue;
   const alias=typeof row.transportId==='string'&&rows.has(row.transportId)?row.transportId:row.id;
   const held=rows.get(alias);
   // Match the existing native continuity projection: an accepted text may be
   // extended, never shortened by a later bounded memory representation.
   const body=held?.status==='accepted'&&!row.body.startsWith(held.body)?held.body:row.body;
   incoming.set(alias,{...row,id:alias,role:row.role as 'user'|'assistant',...replyText(held,body),status:'accepted'});
  }
  incoming.set(pending.clientUserMessageId,{...rows.get(pending.clientUserMessageId),id:pending.clientUserMessageId,role:'user',body:pending.message,status:'accepted'});
  incoming.set(pending.clientAssistantMessageId,{...rows.get(pending.clientAssistantMessageId),id:pending.clientAssistantMessageId,role:'assistant',...replyText(rows.get(pending.clientAssistantMessageId),reply.message),status:'accepted'});
  // Keep held order and DOM identities. Native source order places historical
  // additions before/after their known anchors, including the current turn.
  const order=[...rows.keys()];let nextAnchor:string|undefined;
  for(const [id,row] of [...incoming].reverse()){
   rows.set(id,row);
   if(!order.includes(id)){const at=nextAnchor===undefined?-1:order.indexOf(nextAnchor);order.splice(at<0?order.length:at,0,id);}
   nextAnchor=id;
  }
  publish({messages:order.map(id=>rows.get(id)!),pending:null,lastAcceptedOperationId:pending.clientOperationId,reply,bookingConfirmation:booked??state.bookingConfirmation,bookingPaymentRequest:payment,error:''});
 };
 const refuse=(value:Record<string,unknown>,pending:PendingBookingMessage)=>{
  const status=value.operationStatus,error=typeof value.error==='string'?value.error:'RECEIZ_RESULT_UNCONFIRMED';
  // A terminal refusal that did not accept the operation allows an explicit
  // new turn. Accepted-without-output and indeterminate results stay locked to
  // the exact operation: neither licenses a fresh confirmation/payment attempt.
  const released=['released','rejected','quote_expired'].includes(String(status));
  publish({error,pending:released?null:pending,...(released&&!state.draft?{draft:pending.message}:{})});
 };
 async function consume(response:Response,pending:PendingBookingMessage,version:number){
  if(!response.ok||!response.headers.get('content-type')?.includes('text/event-stream')){
   const value=record(await response.json());assertLive(pending,version);
   if(!response.ok||value.ok!==true){refuse(value,pending);return;}accept(value,pending);return;
  }
  if(!response.body)throw Error('RECEIZ_RESULT_UNCONFIRMED');
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',complete=false,streamed='';
  const frame=(raw:string)=>{
   const data=raw.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');if(!data)return;
   const value=record(JSON.parse(data));assertLive(pending,version);
   if(value.type==='error'){refuse(value,pending);complete=true;return;}
   if(['reply_start','reply_delta','reply_preview'].includes(String(value.type))&&value.messageId!==pending.clientAssistantMessageId)throw Error('RECEIZ_SOURCE_MISMATCH');
   if(value.type==='reply_delta'){
    if(typeof value.delta!=='string')throw Error('RECEIZ_RESULT_UNCONFIRMED');
    streamed+=value.delta;if(streamed.length>2_000_000)throw Error('RECEIZ_RESULT_UNCONFIRMED');
    const held=state.messages.find(row=>row.id===pending.clientAssistantMessageId);
    reviseMessage(pending.clientAssistantMessageId,{...replyText(held,held?.body.startsWith(streamed.trimStart())?held.body:streamed),status:'streaming'});
   }else if(value.type==='reply_preview'){
    if(typeof value.message!=='string'||value.message.length>2_000_000)throw Error('RECEIZ_RESULT_UNCONFIRMED');
    const held=state.messages.find(row=>row.id===pending.clientAssistantMessageId);
    reviseMessage(pending.clientAssistantMessageId,{...replyText(held,held?.body.startsWith(value.message)?held.body:value.message),status:'streaming'});
   }else if(value.type==='reply_done'){accept(value,pending);complete=true;}
  };
  try{
   for(;;){const {value,done}=await reader.read();assertLive(pending,version);if(done)break;buffer+=decoder.decode(value,{stream:true});let match;
    while((match=/\r?\n\r?\n/.exec(buffer))){const raw=buffer.slice(0,match.index);buffer=buffer.slice(match.index+match[0].length);if(raw.length>MAX_NATIVE_EVENT)throw Error('RECEIZ_RESULT_UNCONFIRMED');frame(raw);if(complete)return;}
    if(buffer.length>MAX_NATIVE_EVENT)throw Error('RECEIZ_RESULT_UNCONFIRMED');
   }
   buffer+=decoder.decode();if(buffer.trim())frame(buffer);if(!complete)throw Error('RECEIZ_RESULT_UNCONFIRMED');
  }finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
 }
 function dispatch(pending:PendingBookingMessage,opening?:WarmTwinDraft):Promise<void>{
  if(disposed)return Promise.resolve();if(work)return work;
  const version=generation,controller=new AbortController();active=controller;
  publish({busy:true,error:'',pending,messages:state.messages.map(row=>row.id===pending.clientAssistantMessageId?{...row,status:'pending'}:row)});
  const showOpening=(text:string|undefined)=>{
   if(!text||disposed||generation!==version||active!==controller||controller.signal.aborted||
    state.pending?.clientOperationId!==pending.clientOperationId)return;
   const held=state.messages.find(row=>row.id===pending.clientAssistantMessageId);
   if(held&&!held.body.trim()&&!held.deviceOpening)reviseMessage(held.id,{deviceOpening:text,displayBody:text,status:'streaming'});
  };
  showOpening(opening?.ready);
  void opening?.result?.then(showOpening,()=>{});
  const run=(async()=>{
   try{
    const body=JSON.stringify(pending);if(!operationProofs.has(pending.clientOperationId))operationProofs.set(pending.clientOperationId,identity.sign(path,body));const proof=operationProofs.get(pending.clientOperationId),headers=new Headers({'Content-Type':'application/json',Accept:'text/event-stream'});if(proof)for(const [name,value]of Object.entries(await proof))headers.set(name,value);assertLive(pending,version);const response=await request(path,{method:'POST',credentials:'same-origin',headers,body,signal:AbortSignal.any([active!.signal,AbortSignal.timeout(120000)])});assertLive(pending,version);await consume(response,pending,version);}
   catch(error){if(!disposed&&version===generation)publish({error:error instanceof Error?error.message:'RECEIZ_RESULT_UNCONFIRMED'});}
   finally{if(!disposed&&version===generation){if(!state.pending)operationProofs.delete(pending.clientOperationId);publish({busy:false,messages:state.messages.map(row=>(row.id===pending.clientAssistantMessageId||row.id===pending.clientUserMessageId)&&row.status!=='accepted'?{...row,status:'interrupted'}:row)});}if(active===controller)active=null;if(!disposed&&version===generation)syncScope();}
  })();work=run;void run.finally(()=>{if(work===run)work=null;});return run;
 }
 return{
  known:()=>state,
  warmIdentity(){
   void identity.warm().then(syncScope);
   if(openingRuntime)openingRuntime.warmTwinOpening();
   else void loadWarmTwinOpening().then(runtime=>{
    if(!disposed&&runtime){openingRuntime=runtime;runtime.warmTwinOpening();}
   });
   // Use only the selected public Showcase already carried in this document
   // or tab. Loading its existing reader never blocks the booking or send.
   if(ownerUserId&&typeof document!=='undefined'){
    const marker=document.getElementById('receiz-navigation') as
     (HTMLElement&{publicMarketCatalog?:()=>import('./public-market').PublicMarketCatalog|null})|null;
    if(marker?.publicMarketCatalog||document.getElementById('public-profile-seed')){
     void import('./public-profile').then(({selectHeldPublicProfile})=>{
      if(disposed)return;
      const held=selectHeldPublicProfile(username,marker?.publicMarketCatalog?.()??null,{artwork:false});
      if(held?.userId===ownerUserId)heldShowcase=held.items.slice(0,3).map(item=>`${item.title}. ${item.summary}`);
     }).catch(()=>{});
    }
   }
  },
  refreshIdentity(next=createPublicBookingIdentity()){if(disposed){next.dispose();return;}if(selectedScope!==null)selectScope(null);else{invalidate();publish(interrupted(state));}identity.dispose();identity=next;void identity.warm().then(syncScope);},
  subscribe(listener){if(!disposed)listeners.add(listener);return()=>{listeners.delete(listener);};},
  setDraft(value){
   publish({draft:value});
   clearTimeout(openingTimer);
   if(openingRuntime&&value.trim())openingTimer=setTimeout(()=>{void openingRuntime?.prepareTwinOpening(value,openingContext(),openingScope());},250);
  },
  send(){
   syncScope();if(disposed||state.pending||state.busy)return work??Promise.resolve();const message=state.draft.trim();
   if(!message)return Promise.resolve();if(message.length>6500){publish({error:'MESSAGE_TOO_LONG'});return Promise.resolve();}
   const candidate=openingRuntime?.beginTwinOpening(message,openingContext(),openingScope());
   const pending=Object.freeze({message,clientOperationId:crypto.randomUUID(),quoteExpiresAt:new Date(Date.now()+10*60000).toISOString(),clientUserMessageId:crypto.randomUUID(),clientAssistantMessageId:crypto.randomUUID(),replyToOperationId:state.lastAcceptedOperationId,locale:typeof navigator==='undefined'?'en':navigator.language,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',...(candidate?.ready?{tentativeOpening:candidate.ready}:{})});
   publish({draft:'',pending,messages:[...state.messages,{id:pending.clientUserMessageId,role:'user',body:message,status:'pending'},{id:pending.clientAssistantMessageId,role:'assistant',body:'',status:'pending'}]});
   clearTimeout(openingTimer);
   return dispatch(pending,candidate);
  },
  retry(){syncScope();return state.pending?dispatch(state.pending):Promise.resolve();},
  dispose(){if(disposed)return;disposed=true;clearTimeout(openingTimer);active?.abort();identity.dispose();operationProofs.clear();scopedStates.clear();listeners.clear();},
 };
}
