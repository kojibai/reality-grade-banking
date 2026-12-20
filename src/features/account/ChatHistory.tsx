import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Search,Upload} from 'lucide-react';
import {readArchive,emptyArchive,latest,readChat,visible,recall,importChats,changedRecall,setRecall,type Archive,type Binding,type Line,type Chat,type Match,type Source} from '../../receiz/chat-import';
import {marks} from './provider-marks';

function Logo({source}:{source:Source}){
 return <span className="connect-mark connect-brand" aria-hidden="true"><img width={22} height={22} src={source==='Claude'?marks.anthropic:marks.openai} alt=""/></span>
}
export default function ChatHistory({binding,onUse}:{binding:Binding;onUse?:(text:string)=>void}){
 const [archive,setArchive]=useState<Archive>(),[notice,say]=useState(''),[error,issue]=useState(''),[busy,working]=useState(false);
 const [question,ask]=useState(''),[matches,found]=useState<Match[]>(),[limit,more]=useState(15);
 const [opened,open]=useState<{chat:Chat;lines:Line[];start:number}>();
 const job=useRef<AbortController|null>(null),picker=useRef<HTMLInputElement>(null),host=useRef<HTMLDivElement>(null);
 const chats=useMemo(()=>archive?latest(archive):[],[archive]);
 function top(){const sheet=host.current?.closest('.sheet');if(sheet)sheet.scrollTop=0}
 async function run(task:(signal:AbortSignal)=>Promise<void>){
  if(job.current)return;
  const control=new AbortController();job.current=control;working(true);issue('');say('');
  try{await task(control.signal)}
  catch(e){
   if(!control.signal.aborted){
    const code=(e as Error).message;
    issue(code==='chat_capacity'?'This export exceeds the device import limit. Choose a smaller conversations file.':
     code==='BANK_NOTE_INTENT_CHANGED'?'History changed in another window. Reopen it before continuing.':
     'Couldn’t open this history. Check available storage and choose the original ZIP or conversations JSON. Your saved history stays intact.');
   }
  }finally{if(job.current===control){job.current=null;working(false)}}
 }
 useEffect(()=>{
  void run(async signal=>{const saved=await readArchive(binding);if(!signal.aborted)setArchive(saved??emptyArchive())});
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
   setArchive(changedRecall(archive,scope));found(undefined);
   try{await setRecall(binding,archive,scope)}
   catch(error){if(!signal.aborted)setArchive(archive);throw error}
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
 <label className="connect-permission">Include in local Twin search<input type="checkbox" disabled={archive.paused.includes(opened.chat.source)} checked={visible(archive,opened.chat)} onChange={()=>toggle(opened.chat)}/></label>
 {opened.start>0&&<button className="secondary-button" onClick={()=>open({...opened,start:Math.max(0,opened.start-20)})}>Earlier messages</button>}
 {opened.lines.slice(opened.start,opened.start+20).map((line,i)=><div key={opened.start+i} className="connect-box"><strong>{line.author}</strong><p>{line.text}</p>{useExcerpt(opened.chat,line)}</div>)}
 {opened.start+20<opened.lines.length&&<button className="secondary-button" onClick={()=>{open({...opened,start:opened.start+20});top()}}>Next messages</button>}
 </section>:<>
 <h2>Chat history</h2>
 {chats.length>0&&archive?<><p>{chats.length} {chats.length===1?'conversation':'conversations'} · Encrypted on this device</p>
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
 <details><summary>Manage local search</summary>
 <p>Turn a source off to keep it out of search. Open any conversation for individual controls.</p>
 {(['ChatGPT','Claude'] as const).filter(source=>chats.some(c=>c.source===source)).map(source=><label key={source} className="connect-permission">{source}<input type="checkbox" checked={!archive.paused.includes(source)} onChange={()=>toggle(source)}/></label>)}
 </details>
 </>:<p>Bring your ChatGPT and Claude conversations together. Choose an export and your Twin finds passages on this device, even offline.</p>}
 <input ref={picker} type="file" hidden accept=".zip,.json,application/zip,application/json" aria-label="Chat export" onChange={e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  void run(async signal=>{
   say('Reading conversations…');
   const result=await importChats(binding,file,signal,count=>{if(!signal.aborted)say('Read '+count+' conversations…')});
   if(signal.aborted)return;
   setArchive(result.archive);found(undefined);ask('');more(15);
   say((result.added?result.added+' added.':'Already saved.')+(result.skipped?' '+result.skipped+' without readable text omitted.':''));
   top();
  });
 }}/>
 <button disabled={!archive} className={chats.length?'secondary-button':'primary-button'} onClick={()=>picker.current?.click()}><Upload size={16}/> {chats.length?'Import another export':'Choose chat export'}</button>
 <details><summary>Where to get your export</summary>
 <p>Choose the ZIP or conversations JSON. Only chat records are imported. Keep your original export for attachments and device recovery.</p>
 <p><a href="https://help.openai.com/en/articles/7260999" target="_blank" rel="noreferrer">Export ChatGPT chats</a> · <a href="https://support.claude.com/en/articles/9450526" target="_blank" rel="noreferrer">Export Claude chats</a></p>
 </details>
 {!matches&&chats.slice(0,limit).map(chat=><button className="connect-row" key={chat.key} onClick={()=>load(chat)}><Logo source={chat.source}/><span>{chat.title}<small>{chat.source} · {chat.count} {chat.count===1?'message':'messages'}{archive&&!visible(archive,chat)?' · Search off':''}</small></span><ChevronRight size={17}/></button>)}
 {!matches&&limit<chats.length&&<button className="secondary-button" onClick={()=>more(limit+15)}>More conversations</button>}
 </>}
 </fieldset>
 {busy&&!notice&&<p role="status">Opening local history…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
 </div>
}
