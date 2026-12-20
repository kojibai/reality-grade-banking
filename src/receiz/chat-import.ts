import {loadChatImport,saveChatImport,readChatBatch,retainChatBatch} from './identity-vault';
import {conversationSources} from './conversation-sources';

export type Binding={artifactSha256:string};
export type Source='ChatGPT'|'Claude';
export type Chat={key:string;version:string;title:string;source:Source;page:string;index:number;count:number;date:string};
export type Archive={chats:Chat[];paused:Source[];excluded:string[];sync?:boolean;pending?:Record<string,boolean>;revision?:string|null;received?:string[]};
export type Line={author:string;text:string};
export type Match={chat:Chat;line:Line;score:number;position:number};
type Row=Record<string,unknown>;
const obj=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const str=(v:unknown)=>typeof v==='string'?v:'';
const encoder=new TextEncoder();
const sha=async(value:string|Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof value==='string'?encoder.encode(value):value)),n=>n.toString(16).padStart(2,'0')).join('');
export const emptyArchive=():Archive=>({chats:[],paused:[],excluded:[]});
export const readArchive=async(binding:Binding)=>await loadChatImport(binding) as Archive|null;
export const visible=(archive:Archive,chat:Chat)=>!archive.paused.includes(chat.source)&&!archive.excluded.includes(chat.key);
export function latest(archive:Archive){
 const revisions=new Map<string,Chat>();
 for(const chat of archive.chats){
  const old=revisions.get(chat.key);
  if(!old||chat.date>=old.date)revisions.set(chat.key,chat);
 }
 return [...revisions.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
function lines(raw:Row){
 const rows:Line[]=[];
 function add(role:string,text:string){
  if(text.trim())rows.push({author:role==='human'||role==='user'?'You':role==='assistant'?'Assistant':role||'Message',text});
 }
 if(Array.isArray(raw.chat_messages)){
  for(const item of raw.chat_messages){
   const r=obj(item);
   add(str(r.sender),str(r.text)||(Array.isArray(r.content)?r.content.map(x=>str(obj(x).text)).filter(Boolean).join('\n'):''));
  }
 }else{
  for(const node of Object.values(obj(raw.mapping))){
   const message=obj(obj(node).message),body=obj(message.content);
   const role=str(obj(message.author).role);
   if(role!=='user'&&role!=='assistant')continue;
   add(role,Array.isArray(body.parts)?body.parts.map(p=>str(p)||str(obj(p).text)).filter(Boolean).join('\n'):str(body.text));
  }
 }
 return rows;
}
export async function describeChat(text:string,versions:Set<string>){
  const raw=obj(JSON.parse(text)),claude=Array.isArray(raw.chat_messages);
  if(!claude&&(!raw.mapping||Array.isArray(raw.mapping)||typeof raw.mapping!=='object'))throw Error('invalid_chat_export');
  const source=claude?'Claude':'ChatGPT';
  const encoded=encoder.encode(text),version=await sha(encoded);
  if(versions.has(version))return null;
  const count=lines(raw).length;
  if(!count)return undefined;
  const id=str(raw.uuid)||str(raw.conversation_id)||str(raw.id)||version;
  const time=claude?Date.parse(str(raw.updated_at)||str(raw.created_at)):Number(raw.update_time??raw.create_time)*1000;
  if(versions.size>=40000||encoded.byteLength>8000000)throw Error('chat_capacity');
  const chat:Chat={key:await sha(source+'/'+id),version,title:(str(raw.title)||str(raw.name)||'Untitled conversation').slice(0,160),source,count,page:'',index:0,date:Number.isFinite(time)&&Math.abs(time)<8.64e15?new Date(time).toISOString():''};
  versions.add(version);return {chat,bytes:encoded.byteLength};
}
export async function importChats(binding:Binding,file:Blob,signal:AbortSignal,progress:(count:number)=>void,sync?:boolean){
 const held=await readArchive(binding),next=held??emptyArchive();
 const versions=new Set(next.chats.map(c=>c.version)),added:Chat[]=[];
 let page:string[]=[],labels:Chat[]=[],length=0,processed=0,skipped=0;
 async function flush(){
  if(!page.length)return;
  signal.throwIfAborted();
  const digest=await retainChatBatch(binding,encoder.encode('['+page.join(',')+']'));
  for(const chat of labels)added.push({...chat,page:digest});
  page=[];labels=[];length=0;progress(processed);
 }
 for await(const text of conversationSources(file,signal)){
  const item=await describeChat(text,versions);processed++;
  if(!item){if(item===undefined)skipped++;continue}
  if(length+item.bytes>524288)await flush();
  labels.push({...item.chat,index:page.length});page.push(text);length+=item.bytes;
 }
 if(!processed||skipped===processed)throw Error('invalid_chat_export');
 await flush();signal.throwIfAborted();
 const archive={...next,chats:[...next.chats,...added],...(sync===undefined?{}:{sync})};
 if(added.length)await saveChatImport(binding,archive,held);
 return {archive,added:added.length,skipped};
}
export function changedRecall(current:Archive,scope:Source|Chat){
 const next={...current};
 if(typeof scope==='string')next.paused=current.paused.includes(scope)?current.paused.filter(s=>s!==scope):[...current.paused,scope];
 else next.excluded=current.excluded.includes(scope.key)?current.excluded.filter(k=>k!==scope.key):[...current.excluded,scope.key];
 if(current.sync){
  const key=typeof scope==='string'?scope:scope.key;
  next.pending={...current.pending,[key]:typeof scope==='string'?next.paused.includes(scope):next.excluded.includes(key)};
 }
 return next;
}
export async function setRecall(binding:Binding,current:Archive,scope:Source|Chat){
 const next=changedRecall(current,scope);
 await saveChatImport(binding,next,current);
 return next;
}
async function batch(binding:Binding,digest:string){
 return JSON.parse(new TextDecoder().decode(await readChatBatch(binding,digest))) as Row[];
}
export async function readChat(binding:Binding,chat:Chat){
 const rows=await batch(binding,chat.page);
 return lines(rows[chat.index]);
}
export async function recall(binding:Binding,archive:Archive,query:string,signal:AbortSignal){
 const words=Array.from(new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])).filter(w=>!/^(the|you|when|what|why|that|this|with|how|was|are|from|about|did|our|have|my|do|to|a|we|of|for|i|is|in|on)$/.test(w)).slice(0,12);
 const matches:Match[]=[];
 if(!words.length)return matches;
 const groups=new Map<string,Chat[]>();
 for(const chat of latest(archive))if(visible(archive,chat)){
  const list=groups.get(chat.page)??[];list.push(chat);groups.set(chat.page,list);
 }
 for(const [digest,chats] of groups){
  signal.throwIfAborted();const rows=await batch(binding,digest);
  for(const chat of chats){
   signal.throwIfAborted();
   const title=chat.title.toLowerCase();
   let best:Match|undefined;
   for(const [position,line] of lines(rows[chat.index]).entries()){
    const text=line.text.toLowerCase();
    const score=words.reduce((sum,w)=>sum+(text.includes(w)?3:0)+(title.includes(w)?2:0),0);
    if(score&&score>(best?.score??0)){
     const start=Math.max(0,Math.min(...words.map(w=>text.indexOf(w)).filter(i=>i>=0))-100);
     const from=Number.isFinite(start)?start:0;
     best={score,position,chat,line:{author:line.author,text:line.text.slice(from,from+750)}};
    }
   }
   if(best){matches.push(best);matches.sort((a,b)=>b.score-a.score||b.chat.date.localeCompare(a.chat.date));matches.length=Math.min(matches.length,10)}
  }
 }
 return matches;
}
