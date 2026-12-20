import {syncChatHistory,setChatSync} from '../src/receiz/chat-continuity';
import {IDBFactory} from 'fake-indexeddb';
import {zipSync,strToU8} from 'fflate';
import {afterEach,expect,it,vi} from 'vitest';
import {importChats,latest,readArchive,readChat,recall,setRecall} from '../src/receiz/chat-import';
import {saveDeviceIdentity} from '../src/receiz/identity-vault';

const gpt={id:'project',title:'Studio',mapping:{first:{message:{author:{role:'user'},content:{parts:['What about the "new" studio?']}}},next:{message:{author:{role:'assistant'},content:{parts:['I found the blue prints {final} 🎹']}}}}};
const claude={uuid:'client',name:'Client',chat_messages:[{sender:'human',text:'I prefer the green room.'},{sender:'assistant',content:[{type:'text',text:'Saved'}]}]};
const zip=()=>zipSync({'export/conversations-000.json':strToU8(JSON.stringify([gpt])),'export/conversations-001.json':strToU8(JSON.stringify([claude])),'account.json':strToU8('not chat data')});
const signal=new AbortController().signal;
async function fixture(){
 vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('fetch',vi.fn(()=>{throw Error('network forbidden')}));
 const source=strToU8('test-only-custody');
 await saveDeviceIdentity(source,'test.bin','test-only-phrase',true);
 const artifactSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(source))),n=>n.toString(16).padStart(2,'0')).join('');
 return {artifactSha256};
}
afterEach(()=>vi.unstubAllGlobals());
it('reads ZIP shards across providers, deduplicates and reopens encrypted sources offline',async()=>{
 const owner=await fixture(),input=new Blob([new Uint8Array(zip())]);
 expect((await importChats(owner,input,signal,()=>{})).added).toBe(2);
 expect((await importChats(owner,input,signal,()=>{})).added).toBe(0);
 const archive=(await readArchive(owner))!;
 expect(archive.chats.map(c=>c.source)).toEqual(['ChatGPT','Claude']);
 expect((await readChat(owner,archive.chats[0]))[1].text).toContain('{final} 🎹');
 expect((await readChat(owner,archive.chats[1]))[1].text).toBe('Saved');
 expect((await recall(owner,archive,'Where are my blue prints?',signal))[0].chat.title).toBe('Studio');
 expect(fetch).not.toHaveBeenCalled();
 await expect(readArchive({artifactSha256:'b'.repeat(64)})).rejects.toThrow();
});
it('keeps older versions and respects both source and conversation opt-outs across imports',async()=>{
 const owner=await fixture(),load=(data:unknown)=>importChats(owner,new Blob([JSON.stringify(data)]),signal,()=>{});
 const {archive}=await load([gpt,claude]);
 const paused=await setRecall(owner,archive,'Claude');
 const excluded=await setRecall(owner,paused,archive.chats[0]);
 expect(await recall(owner,excluded,'green blue',signal)).toHaveLength(0);
 const refreshed=(await load([{...gpt,title:'Next studio'}])).archive;
 expect(refreshed.chats).toHaveLength(3);
 expect(latest(refreshed)).toHaveLength(2);
 expect(await recall(owner,refreshed,'studio green',signal)).toHaveLength(0);
 const enabled=await setRecall(owner,refreshed,'Claude');
 expect((await recall(owner,enabled,'studio green',signal))[0].chat.source).toBe('Claude');
 expect(await readChat(owner,enabled.chats[0])).toHaveLength(2);
});
it('refuses broken ZIPs, interrupted imports and unrelated JSON without replacing the held index',async()=>{
 const owner=await fixture();
 const good=new Blob([JSON.stringify([gpt])]);
 const {archive}=await importChats(owner,good,signal,()=>{});
 const truncated=new Blob([new Uint8Array(zip()).subarray(0,-8)]);
 for(const bad of [truncated,new Blob(['[{}]']),new Blob(['[{"mapping": {}}']),new Blob(['[{"mapping": {}}]'])]){
  await expect(importChats(owner,bad,signal,()=>{})).rejects.toThrow();
 }
 await expect(importChats(owner,good,AbortSignal.abort(),()=>{})).rejects.toThrow();
 expect(await readArchive(owner)).toEqual(archive);
});
it('streams a multi-page text archive with split Unicode and bounds the result list',async()=>{
 const owner=await fixture(),rows=Array.from({length:36},(_,i)=>({...claude,uuid:String(i),chat_messages:[{sender:'human',text:'🎹'.repeat(5000)+' session '+i}]}));
 const {archive}=await importChats(owner,new Blob([JSON.stringify(rows)]),signal,()=>{});
 expect(new Set(archive.chats.map(c=>c.page)).size).toBeGreaterThan(1);
 expect((await readChat(owner,archive.chats[35]))[0].text).toEqual(rows[35].chat_messages[0].text);
 expect((await recall(owner,archive,'session',signal)).length).toBe(10);
});

function relay(){
 const pages=new Map<string,Map<number,Record<string,unknown>>>();
 let revision:string|null=null;
 const hidden=new Set<string>();
 const request=vi.fn(async(input:Record<string,unknown>):Promise<Record<string,unknown>>=>{
  const {op,page,index}=input;
  if(op==='chat-index')return {pages:[...pages].filter(([,data])=>data.has(0)).map(([id])=>id),after:null,prefs:{hidden:[...hidden],revision}};
  if(op==='chat-search'){
   expect(input.revision).toBe(revision);
   for(const [key,value] of Object.entries(input.changes as Record<string,boolean>))if(value)hidden.add(key);else hidden.delete(key);
   revision=crypto.randomUUID();return {revision};
  }
  if(typeof page!=='string'||typeof index!=='number')throw Error('bad request');
  if(op==='chat-put'){
   const set=pages.get(page)??new Map();set.set(index,input);pages.set(page,set);
   return {page,index};
  }
  if(op==='chat-get')return pages.get(page)!.get(index)!;
  throw Error('unexpected');
 });
 return {request,pages};
}
it('restores the same owner in an independent encrypted vault, transfers only new pages and merges exclusions offline',async()=>{
 const {request}=relay(),binding=await fixture(),first=indexedDB;
 const sync=(archive:Awaited<ReturnType<typeof readArchive>>)=>syncChatHistory(binding,archive,request,signal);
 const load=(source:unknown)=>importChats(binding,new Blob([JSON.stringify(source)]),signal,()=>{},true);
 let a=(await load([gpt])).archive;
 await Promise.all([sync(a),sync(a)]);
 expect(request.mock.calls.map(([c])=>c.op)).toEqual(['chat-index','chat-put']);
 request.mockClear();
 await fixture();const second=indexedDB;
 expect(await readArchive(binding)).toBeNull();
 let b=(await sync(null))!;
 expect(request.mock.calls.map(([c])=>c.op)).toEqual(['chat-index','chat-get']);
 expect((await readChat(binding,b.chats[0]))[1].text).toContain('🎹');
 request.mockClear();
 expect(await sync(b)).toBe(b);
 expect(request.mock.calls.map(([c])=>c.op)).toEqual(['chat-index']);
 b=await setRecall(binding,b,b.chats[0]);b=(await load([claude])).archive;
 request.mockClear();await sync(b);
 expect(request.mock.calls.map(([c])=>c.op)).toEqual(['chat-index','chat-search','chat-put']);
 vi.stubGlobal('indexedDB',first);
 a=await setRecall(binding,a,'Claude');
 request.mockClear();a=(await sync(a))!;
 expect(request.mock.calls.map(([c])=>c.op)).toEqual(['chat-index','chat-search','chat-get']);
 expect(a.chats).toHaveLength(2);
 expect(await recall(binding,a,'green blue',signal)).toHaveLength(0);
 vi.stubGlobal('indexedDB',second);
 await sync(await readArchive(binding));
 expect((await readArchive(binding))!.paused).toEqual(['Claude']);
 expect(await readChat(binding,a.chats[0])).toHaveLength(2);
});
it('honors legacy device-only history and an explicit pause, refuses changed bytes and retains local history during outages',async()=>{
 const binding=await fixture(),{pages,request}=relay();
 const sync=(archive:Awaited<ReturnType<typeof readArchive>>)=>syncChatHistory(binding,archive,request,signal);
 const {archive}=await importChats(binding,new Blob([JSON.stringify([gpt])]),signal,()=>{});
 await sync(archive);expect(request).not.toHaveBeenCalled();
 const enabled=await setChatSync(binding,archive,true);
 request.mockRejectedValueOnce(Error('offline'));
 await expect(sync(enabled)).rejects.toThrow('offline');
 expect(await readArchive(binding)).toEqual(enabled);
 await sync(enabled);
 const paused=await setChatSync(binding,enabled,false);
 request.mockClear();await sync(paused);expect(request).not.toHaveBeenCalled();
 await fixture();
 const one=pages.get(archive.chats[0].page)!.get(0)!;
 one.encoded=Buffer.from(JSON.stringify([claude])).toString('base64url');
 await expect(sync(null)).rejects.toThrow('BANK_NOTE_SOURCE_REFERENCE_INVALID');
 expect(await readArchive(binding)).toBeNull();
});
it('publishes a large page only after all of its parts and reopens the complete text',async()=>{
 const owner=await fixture(),{request}=relay();
 const text='🎹'.repeat(210000);
 const {archive}=await importChats(owner,new Blob([JSON.stringify([{...claude,chat_messages:[{sender:'human',text}]}])]),signal,()=>{},true);
 await syncChatHistory(owner,archive,request,signal);
 expect(request.mock.calls.slice(1).map(([c])=>c.index)).toEqual([1,0]);
 await fixture();
 const restored=await syncChatHistory(owner,null,request,signal);
 expect((await readChat(owner,restored!.chats[0]))[0].text).toBe(text);
});

it('opens complete pages before the next download and resumes at the missing page after disconnect',async()=>{
 const binding=await fixture(),{request}=relay();
 const {archive}=await importChats(binding,new Blob([JSON.stringify([{...gpt,title:'First',padding:'x'.repeat(524288)},claude])]),signal,()=>{},true);
 await syncChatHistory(binding,archive,request,signal);
 await fixture();
 const reads:string[]=[];
 const interrupted=async(input:Record<string,unknown>)=>{
  if(input.op==='chat-get'){
   reads.push(String(input.page));
   if(reads.length===2)throw Error('lost_connection');
  }
  return request(input);
 };
 const visible:string[]=[];
 await expect(syncChatHistory(binding,null,interrupted,signal,next=>visible.push(next.chats[0].title))).rejects.toThrow('lost_connection');
 expect(visible).toEqual(['First']);
 const saved=await readArchive(binding);
 expect(saved?.chats).toHaveLength(1);
 expect(await readChat(binding,saved!.chats[0])).toHaveLength(2);
 const complete=await syncChatHistory(binding,saved,interrupted,signal);
 expect(complete?.chats).toHaveLength(2);
 expect(reads).toEqual([archive.chats[0].page,archive.chats[1].page,archive.chats[1].page]);
});
