import {type ReactNode,useEffect,useMemo,useRef,useState} from 'react';
import {ChevronDown,ChevronLeft,ChevronRight,Search,Upload} from 'lucide-react';
import {readArchive,emptyArchive,latest,readChat,visible,recall,importChats,changedRecall,setRecall,type Archive,type Binding,type Line,type Chat,type Match,type Source} from '../../receiz/chat-import';
import {setChatSync,syncChatHistory} from '../../receiz/chat-continuity';
import {marks} from './provider-marks';

function Logo({source}:{source:Source}){
 return <span className="connect-mark connect-brand" aria-hidden="true"><img width={22} height={22} src={source==='Claude'?marks.anthropic:marks.openai} alt=""/></span>
}
export default function ChatHistory({binding,onUse,request,active,canSync,back}:{back:ReactNode;binding:Binding;request:Parameters<typeof syncChatHistory>[2];active:boolean;canSync?:boolean;onUse?:(text:string)=>void}){
 const [archive,setArchive]=useState<Archive>(),[notice,say]=useState(''),[error,issue]=useState(''),[busy,working]=useState(false);
 const [question,ask]=useState(''),[matches,found]=useState<Match[]>(),[limit,more]=useState(15);
 const [opened,open]=useState<{chat:Chat;lines:Line[];start:number}>();
 const job=useRef<AbortController|null>(null),picker=useRef<HTMLInputElement>(null),host=useRef<HTMLDivElement>(null);
 const [ready,loaded]=useState(false),[status,report]=useState(''),[cycle,retry]=useState(0);
 const held=useRef<Archive|null>(null),delivery=useRef<AbortController|null>(null);
 function retain(next:Archive|null){
  held.current=next;setArchive(next??emptyArchive());found(undefined);
 }
 function editing(){
  delivery.current?.abort();
  if(held.current?.sync)report('Saving changes…');
 }
 function changed(next:Archive){
  delivery.current?.abort();
  retain(next);retry(n=>n+1);
 }
 useEffect(()=>{
  if(!ready||!active||!canSync)return;
  const current=held.current;
  if(current&&!current.sync){report('');return}
  let mounted=true;
  function refresh(){
   if(document.visibilityState==='hidden'||delivery.current)return;
   const base=held.current;
   if(base&&!base.sync)return;
   const control=new AbortController();delivery.current=control;
   report('Syncing with your Receiz ID…');
   void syncChatHistory(binding,base,request,control.signal,next=>{
    if(mounted&&!control.signal.aborted)retain(next);
   }).then(next=>{
    if(!mounted||control.signal.aborted)return;
    if(next!==held.current)retain(next);
    report(next?.chats.length?'Synced with your Receiz ID':'');
   }).catch(async()=>{
    if(!mounted||control.signal.aborted)return;
    const saved=await readArchive(binding).catch(()=>base);
    if(!mounted||control.signal.aborted)return;
    if(saved)retain(saved);
    report('Sync pending. Your saved chats stay available here.');
   }).finally(()=>{if(delivery.current===control)delivery.current=null});
  }
  refresh();
  window.addEventListener('online',refresh);
  document.addEventListener('visibilitychange',refresh);
  return()=>{
   mounted=false;window.removeEventListener('online',refresh);
   document.removeEventListener('visibilitychange',refresh);
   delivery.current=null;
  };
 },[ready,active,canSync,request,binding,cycle]);
 const chats=useMemo(()=>archive?latest(archive):[],[archive]);
 function top(){const sheet=host.current?.closest('.sheet');if(sheet)sheet.scrollTop=0}
 async function run(task:(signal:AbortSignal)=>Promise<void>){
  if(job.current)return;
  const control=new AbortController();job.current=control;working(true);issue('');say('');
  try{await task(control.signal)}
  catch(e){
   if(!control.signal.aborted){
    retry(n=>n+1);
    const code=(e as Error).message;
    issue(code==='chat_capacity'?'This export exceeds the device import limit. Choose a smaller conversations file.':
     code==='BANK_NOTE_INTENT_CHANGED'?'History changed in another window. Reopen it before continuing.':
     'Couldn’t open this history. Check available storage and choose the original ZIP or conversations JSON. Your saved history stays intact.');
   }
  }finally{if(job.current===control){job.current=null;working(false)}}
 }
 useEffect(()=>{
  void run(async signal=>{const saved=await readArchive(binding);if(!signal.aborted){retain(saved);loaded(true)}});
  return()=>{job.current?.abort();job.current=null};
 },[binding]);
 function load(chat:Chat,position=0){
  void run(async signal=>{
   const lines=await readChat(binding,chat);
   if(!signal.aborted){open({chat,lines,start:Math.max(0,position-1)});top()}
  })
 }
 function toggle(scope:Source|Chat){
  if(!archive)return;
  void run(async signal=>{
   editing();
   setArchive(changedRecall(archive,scope));found(undefined);
   try{const next=await setRecall(binding,archive,scope);if(!signal.aborted)changed(next)}
   catch(error){if(!signal.aborted){setArchive(archive);retry(n=>n+1)}throw error}
  })
 }
 const useExcerpt=(chat:Chat,line:Line)=>onUse&&archive&&visible(archive,chat)&&<button type="button" className="text-button" onClick={()=>onUse((question.trim()+'\n\nExcerpt from '+chat.source+' · '+chat.title+'\n'+line.author+': '+line.text).trim().slice(0,3000))}>Use in a question</button>;
 return <div ref={host}>
 <fieldset disabled={busy}>
 {archive&&opened?<section>
 <button className="connect-back" onClick={()=>{open(undefined);top()}}><ChevronLeft size={16}/> Chat history</button>
 <h2>{opened.chat.title}</h2>
 {archive.chats.filter(c=>c.key===opened.chat.key).length>1&&<label>Saved version<select value={opened.chat.version} onChange={e=>{
 const chosen=archive.chats.find(c=>c.version===e.target.value);if(chosen)load(chosen);
 }}>{archive.chats.filter(c=>c.key===opened.chat.key).map((chat,i)=><option key={chat.version} value={chat.version}>Version {i+1}{chat.date?' · '+chat.date.slice(0,10):''}</option>)}</select></label>}<small>{opened.chat.source} · {opened.lines.length} {opened.lines.length===1?'message':'messages'}</small>
 <label className="connect-permission">Include in Twin search<input type="checkbox" disabled={archive.paused.includes(opened.chat.source)} checked={visible(archive,opened.chat)} onChange={()=>toggle(opened.chat)}/></label>
 {opened.start>0&&<button className="secondary-button" onClick={()=>open({...opened,start:Math.max(0,opened.start-20)})}>Earlier messages</button>}
 {opened.lines.slice(opened.start,opened.start+20).map((line,i)=><div key={opened.start+i} className="connect-box"><strong>{line.author}</strong><p>{line.text}</p>{useExcerpt(opened.chat,line)}</div>)}
 {opened.start+20<opened.lines.length&&<button className="secondary-button" onClick={()=>{open({...opened,start:opened.start+20});top()}}>Next messages</button>}
 </section>:<>
 {back}
 <h2>Chat history</h2>
 {chats.length>0&&archive?<><p>{chats.length} {chats.length===1?'conversation':'conversations'} · {archive.sync?'Private history':'Only on this device'}</p>
 <form onSubmit={e=>{e.preventDefault();void run(async signal=>{
  const results=await recall(binding,archive,question,signal);
  if(!signal.aborted)found(results);
 })}}>
 <input type="search" value={question} required maxLength={240} placeholder="What do you want to remember?" aria-label="Search chat history" onChange={e=>{ask(e.target.value);found(undefined)}}/>
 <button className="primary-button"><Search size={16}/> Search with your Twin</button>
 </form>
 <small>Search stays on this device. Review any excerpt before sharing.</small>
 {matches&&<section><h3>{matches.length?'Related conversations':'No matching passages'}</h3>
 {matches.map(m=><div className="connect-box" key={m.chat.version}>
 <button className="connect-row" onClick={()=>load(m.chat,m.position)}><Logo source={m.chat.source}/><span>{m.chat.title}<small>{m.chat.source} · {m.line.author}</small></span><ChevronRight size={16}/></button>
 <p>{m.line.text}</p>{useExcerpt(m.chat,m.line)}</div>)}
 <button className="text-button" onClick={()=>{found(undefined);ask('')}}>Show all conversations</button></section>}
 <details><summary>Manage search<ChevronDown size={16} aria-hidden/></summary>
 <p>Turn a source off to keep it out of search. Open any conversation for individual controls.</p>
 {(['ChatGPT','Claude'] as const).filter(source=>chats.some(c=>c.source===source)).map(source=><label key={source} className="connect-permission">{source}<input type="checkbox" checked={!archive.paused.includes(source)} onChange={()=>toggle(source)}/></label>)}
 </details>
 </>:<p>Import a ChatGPT or Claude export. Your Twin can search it on this device, even offline.</p>}
 <div className="connect-sync">
 <label className="connect-permission">Sync with my Receiz ID<input type="checkbox" role="switch" checked={archive?.sync??!archive?.chats.length} disabled={!ready} onChange={e=>{
  const enabled=e.target.checked;
  editing();
  void run(async signal=>{
   const prior=held.current;
   setArchive({...prior??emptyArchive(),sync:enabled});
   try{
    const next=await setChatSync(binding,prior,enabled);
    if(!signal.aborted)changed(next);
   }catch(error){if(!signal.aborted)retain(prior);throw error}
  });
 }}/></label>
 <small>{archive?.sync??!archive?.chats.length
  ?'Receiz encrypts chats and search settings for your other devices. You approve every shared excerpt.'
  :'Imports stay on this device. Turning sync on includes saved chats. Pausing leaves earlier copies in place.'}</small>
 {canSync===false&&(archive?.sync??!archive?.chats.length)&&<p>Cross-device sync requires Twin access. Local search works offline.</p>}

 {canSync&&status&&<small role="status">{status} {status.startsWith('Sync pending')&&<button className="text-button" onClick={()=>retry(n=>n+1)}>Retry</button>}</small>}
 </div>
 <input ref={picker} type="file" hidden accept=".zip,.json,application/zip,application/json" aria-label="Chat export" onChange={e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  void run(async signal=>{
   editing();say('Reading conversations…');
   const result=await importChats(binding,file,signal,count=>{if(!signal.aborted)say('Read '+count+' conversations…')},archive?.sync??!archive?.chats.length);
   if(signal.aborted)return;
   changed(result.archive);ask('');more(15);
   say((result.added?result.added+' added.':'Already saved.')+(result.skipped?' '+result.skipped+' without readable text omitted.':''));
   top();
  });
 }}/>
 <button disabled={!archive} className={chats.length?'secondary-button':'primary-button'} onClick={()=>picker.current?.click()}><Upload size={16}/> {chats.length?'Import another export':'Choose chat export'}</button>
 <details><summary>Where to get your export<ChevronDown size={16} aria-hidden/></summary>
 <p>Choose the ZIP or conversations JSON. Only chat records are imported. Keep your original export for attachments and a separate backup.</p>
 <p><a href="https://help.openai.com/en/articles/7260999" target="_blank" rel="noreferrer">Export ChatGPT chats</a> · <a href="https://support.claude.com/en/articles/9450526" target="_blank" rel="noreferrer">Export Claude chats</a></p>
 </details>
 {!matches&&chats.slice(0,limit).map(chat=><button className="connect-row" key={chat.key} onClick={()=>load(chat)}><Logo source={chat.source}/><span>{chat.title}<small>{chat.source} · {chat.count} {chat.count===1?'message':'messages'}{archive&&!visible(archive,chat)?' · Search off':''}</small></span><ChevronRight size={17}/></button>)}
 {!matches&&limit<chats.length&&<button className="secondary-button" onClick={()=>more(limit+15)}>More conversations</button>}
 </>}
 </fieldset>
 {busy&&!notice&&<p role="status">Opening local history…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
 </div>
}
