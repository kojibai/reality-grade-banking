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
