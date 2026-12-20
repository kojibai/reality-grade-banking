import {describeChat,emptyArchive,type Archive,type Binding,type Chat,type Source} from './chat-import';
import {conversationSources} from './conversation-sources';
import {saveChatImport,readChatBatch,retainChatBatch} from './identity-vault';
import {vaultBase64,vaultBytes} from './vault/encoding';

type Request=(input:Record<string,unknown>)=>Promise<Record<string,unknown>>;
const size=768*1024;
const valid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function check(ok:unknown):asserts ok{if(!ok)throw Error('invalid_chat_delivery')}
function isSource(key:string):key is Source{return key==='Claude'||key==='ChatGPT'}
const inFlight=new WeakMap<Request,{base:Archive|null;job:Promise<Archive|null>}>();

// The account continuation authenticates every command. This is private
// imported text, never a native message, execution instruction or proof.
export async function setChatSync(binding:Binding,held:Archive|null,sync:boolean){
 const prior=held??emptyArchive();
 const pending=sync?Object.fromEntries([...prior.paused,...prior.excluded].map(k=>[k,true])):{};
 const next={...prior,sync,pending};
 await saveChatImport(binding,next,held);
 return next;
}
export function syncChatHistory(binding:Binding,held:Archive|null,request:Request,signal:AbortSignal,onProgress?:(archive:Archive)=>void){
 // Legacy imports explicitly promised this device only.
 if(held&&!held.sync)return Promise.resolve(held);
 const active=inFlight.get(request);
 if(active&&active.base===held)return active.job;
 const job=(async()=>{
  if(active)await active.job.catch(()=>{});
  signal.throwIfAborted();
  return reconcile(binding,held,request,signal,onProgress);
 })().finally(()=>{if(inFlight.get(request)?.job===job)inFlight.delete(request)});
 inFlight.set(request,{base:held,job});return job;
}
async function reconcile(binding:Binding,held:Archive|null,request:Request,signal:AbortSignal,onProgress?:(archive:Archive)=>void){
 const call=async(input:Record<string,unknown>)=>{
  signal.throwIfAborted();
  const response=await request(input);
  signal.throwIfAborted();
  return response;
 };
 const local=held??emptyArchive();
 const remote=new Set<string>();
 let after=0,hidden=new Set<string>(),revision:string|null=null;
 for(;;){
  const response=await call({op:'chat-index',after});
  if(!after){
   const prefs=response.prefs as {hidden:string[];revision:string|null};
   check(prefs&&Array.isArray(prefs.hidden)&&prefs.hidden.every(k=>isSource(k)||valid(k))&&(prefs.revision===null||typeof prefs.revision==='string'));
   hidden=new Set(prefs.hidden);revision=prefs.revision;
  }
  check(Array.isArray(response.pages)&&response.pages.length<=500);
  for(const page of response.pages){check(valid(page)&&remote.size<40000&&!remote.has(page));remote.add(page)}
  if(response.after===null)break;
  check(response.pages.length===500&&typeof response.after==='number'&&Number.isSafeInteger(response.after)&&response.after>after);
  after=response.after;
 }
 // Never silently restore a previously hidden conversation over a newer
 // privacy choice from another device.
 const edits=Object.entries(local.pending??{}).filter(([key,value])=>hidden.has(key)!==value&&(value||local.revision===revision));
 for(let i=0;i<edits.length;i+=500){
  const changes=edits.slice(i,i+500);
  const saved=await call({op:'chat-search',revision,changes:Object.fromEntries(changes)});
  check(typeof saved.revision==='string');revision=saved.revision;
  for(const [key,value] of changes)if(value)hidden.add(key);else hidden.delete(key);
 }
 const pages=new Set(local.chats.map(chat=>chat.page));
 const seen=new Set([...pages,...local.received??[]]);
 const versions=new Set(local.chats.map(c=>c.version));
 const added:Chat[]=[],duplicates:string[]=[];
 let result=held,total=0;
 let preferencesChanged=revision!==(local.revision??null)||!!Object.keys(local.pending??{}).length;
 async function checkpoint(){
  if(!added.length&&!duplicates.length&&!preferencesChanged)return;
  signal.throwIfAborted();
  const prior=result??local;
  const next:Archive={...prior,sync:true,chats:[...prior.chats,...added],received:[...prior.received??[],...duplicates],
   paused:[...hidden].filter(isSource),excluded:[...hidden].filter(valid),revision,pending:{}};
  await saveChatImport(binding,next,result);
  result=next;
  preferencesChanged=false;added.length=0;duplicates.length=0;
  if(!signal.aborted)onProgress?.(next);
 }
 async function receive(page:string){
  const slices:Uint8Array<ArrayBuffer>[]=[];
  let count=1,length=0;
  for(let index=0;index<count;index++){
   const response=await call({op:'chat-get',page,index});
   check(typeof response.count==='number'&&Number.isInteger(response.count)&&response.count>=1&&response.count<=11&&(!index||response.count===count));
   count=response.count;
   const bytes=vaultBytes(response.encoded,size);
   length+=bytes.length;total+=bytes.length;
   check((index===count-1||bytes.length===size)&&length<=8000002&&total<=512*1024*1024);
   slices.push(bytes);
  }
  const file=new Blob(slices),accepted:Chat[]=[];
  let index=0;
  for await(const text of conversationSources(file,signal)){
   const item=await describeChat(text,versions);
   check(item!==undefined);
   if(item)accepted.push({...item.chat,page,index});
   index++;
  }
  check(index);
  const data=slices.length===1?slices[0]:new Uint8Array(await file.arrayBuffer());
  // Verify the expected content address before putting anything in custody.
  await retainChatBatch(binding,data,page);
  if(!accepted.length)duplicates.push(page);
  else for(const chat of accepted)added.push(chat);
 }
 // Publish the first complete page immediately. Coalesce subsequent index
 // writes, and drain fully admitted pages if a later transfer is interrupted.
 let buffered=0;
 for(const page of remote){
  if(seen.has(page))continue;
  try{await receive(page)}catch(error){
   if(!signal.aborted)await checkpoint();
   throw error;
  }
  if(!result?.chats.length||++buffered===32){await checkpoint();buffered=0}
 }
 await checkpoint();
 for(const page of pages){
  if(remote.has(page))continue;
  signal.throwIfAborted();
  const bytes=await readChatBatch(binding,page),count=Math.ceil(bytes.length/size);
  for(let index=count-1;index>=0;index--){
   const got=await call({op:'chat-put',page,index,count,encoded:vaultBase64(bytes.subarray(index*size,(index+1)*size))});
   check(got.page===page&&got.index===index);
  }
 }
 return result;
}
