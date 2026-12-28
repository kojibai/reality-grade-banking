import {lazy,Suspense,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {ChevronRight,ChevronLeft,Plus,RefreshCw,Check,ShieldCheck,Link2,Layers,Webhook,Plug,Brain,FileText} from 'lucide-react';
import type {OpenIdentity} from '../../receiz/native-identity';
import {providerClient,names,comingSoon,oauth,authorizationURL,capabilities,channel,type Link,type Entry,type Provider} from '../../receiz/connections';
import {marks} from './provider-marks';
import {listenForConnection} from './connection-return';
import './connections.css';

const ChatHistory=lazy(()=>import('./ChatHistory'));
const groups: [string,Provider[]][]=[
 ['Contacts & schedule',['gmail','calendar','hubspot','salesforce']],
 ['Payments & commerce',['stripe','square','paypal','shopify','quickbooks']],
 ['Intelligence',['openai','anthropic','gemini']],
 ['Bring another tool',['custom','webhook','file']]
];
const labels:Record<string,string>={draft:'Draft email',send:'Send email',create:'Create contact',update:'Update contact',ask:'Answer with selected context',schedule:'Add calendar event',read:'Read records',import:'Import records',receive:'Receive signed updates',checkout:'Accept merchant payments',write:'Add a record',twin:'Share selected records with my Twin'};
const issues:Record<string,string>={booking_test_required:'Send the signed booking test from this connection first.',booking_provider_invalid:'Use an approved public booking address without query parameters.',checkout_already_configured:'Another account handles this checkout. Turn it off there first.',sync_in_progress:'This connection is already syncing.',provider_rate_limited:'Your provider is busy. Try again later.',provider_refused:'The provider declined access. Check your key and permissions.',popup_blocked:'Allow the provider window and try again.',proof_unavailable:'This sealed copy is unavailable on this device.',provider_setup_required:'This provider needs an update before it can connect.',provider_not_configured:'Coming soon',permission_required:'Review permissions for this connection.',twin_access_required:'Allow Twin access on each selected source first.',connection_changed:'The connection changed. Refresh before continuing.',already_connected:'That connection already exists. Choose another name or account.',reconnect_required:'Reconnect this provider to continue.',owned_twin_premium_required:'This connected service action requires an eligible plan. Your Twin is included in Messages.',request_expired:'This review expired. Start again.',invalid_address:'Check the email address.',invalid_contact:'Enter the provider contact ID.',import_capacity:'Choose up to 250 records at a time.'};
function Mark({p}:{p:Provider}){
 if(p==='file'||p==='webhook'||p==='custom'){
  const Icon=p==='file'?FileText:p==='webhook'?Webhook:Plug;
  return <span aria-hidden="true" className="connect-mark"><Icon size={20}/></span>
 }
 return <span aria-hidden="true" className="connect-mark connect-brand" data-provider={p}>
  <img src={marks[p]} width={24} height={24} alt="" draggable={false}/>
 </span>
}
type ActionResult={status:string};
type View='history'|'home'|'directory'|'settings'|'activity'|'twin';
type Draft={channel:string;revision:string;action:string;fields:Record<string,string>};
type Review={steps:Draft[];ticket:string;review:string};
function download(file:File){
 const url=URL.createObjectURL(file),a=document.createElement('a');
 a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const title=(link:Link)=>names[link.provider]+(link.label?' · '+link.label:'');
const blank:Link[]=[];
const choices:Entry[]=[];
export default function Connections({identity,active,initial='home'}:{identity:OpenIdentity;active:boolean;initial?:View}){
 const [excerpt,fill]=useState('');
 const client=useMemo(()=>providerClient(identity),[identity]);
 const data=useSyncExternalStore(client.subscribe,client.current);
 const links=data?.links??blank;
 const [view,setView]=useState<View>(initial),[p,select]=useState<Provider>('gmail');
 const [selectedId,choose]=useState<string>();
 const selected=links.find(l=>l.id===selectedId&&l.provider===p);
 const blocked=comingSoon(p,data?.readiness);
 const handoff=useRef<ReturnType<typeof listenForConnection>|null>(null);
 function stopHandoff(){handoff.current?.close();handoff.current=null}
 const [busy,setBusy]=useState(false),[message,notice]=useState(''),[error,issue]=useState(''),[secret,setSecret]=useState(''),[waiting,setWaiting]=useState(false);
 const [history,append]=useState<Entry[]>(choices),[detail,inspect]=useState<{entry:Entry;row:unknown}>(),[selectedKeys,pick]=useState<string[]>([]);
 const records=useMemo(()=>{
  const rows=data?.records??choices;
  if(!history.length)return rows;
  const seen=new Set(rows.map(r=>r.digest));
  return [...rows,...history.filter(r=>!seen.has(r.digest))];
 },[data?.records,history]);
 const [visibleCount,showCount]=useState(40);
 const [batch,next]=useState(''),[balances,setBalances]=useState<{available:{currency:string;amount:number}[];pending:{currency:string;amount:number}[]}>();
 const [steps,setSteps]=useState<Draft[]>([]),[review,confirm]=useState<Review>(),[answer,respond]=useState('');
 const alive=useRef(false),lock=useRef(false),root=useRef<HTMLDivElement>(null);
 const read=client.command;
 const refresh=()=>client.list(true).then(()=>append([]));
 function go(to:View,provider?:Provider,id?:string){
  choose(id);stopHandoff();
  if(provider)select(provider);
  setView(to);notice('');issue('');setSecret('');setWaiting(false);next('');setBalances(undefined);inspect(undefined);
  const host=root.current?.closest('.sheet');if(host)host.scrollTop=0;
 }
 async function task(action:()=>Promise<void>){
  if(lock.current)return;lock.current=true;setBusy(true);issue('');notice('');
  try{await action()}catch(e){if(alive.current)issue(issues[(e as Error).message]||'Unable to confirm the result. Check activity before trying again.')}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;stopHandoff()}},[client]);
 useEffect(()=>{
  if(!active)return;
  void client.list().catch(()=>{if(alive.current)issue('Offline or unavailable. Saved records remain here.')});
 },[client,active]);
 const subscribed=active&&links.length>0;
 useEffect(()=>{if(subscribed)return client.watch()},[client,subscribed]);
 async function accepted(result:Record<string,unknown>){
  if(!alive.current)return;
  const link=result.connection as Link;
  if(!link?.id||link.provider!==p)throw Error('connection_unavailable');
  choose(link.id);setWaiting(false);
  if(typeof result.webhookSecret==='string')setSecret(result.webhookSecret);
  await refresh();notice('Connected. Choose the records and actions below.');
 }
 async function connect(form:FormData){
  if(waiting||handoff.current)return;
  const label=String(form.get('label')??'').trim();
  if(oauth(p)){
   const win=window.open('about:blank','_blank');
   if(!win)throw Error('popup_blocked');
   win.opener=null;
   try{
    const id=crypto.randomUUID();
    const result=await read({op:'begin',provider:p,label,handoff:id});
    if(!alive.current||win.closed){win.close();throw Error('popup_blocked')}
    const url=authorizationURL(p,result.url);
    // Install the receiver before navigation, including when the authorizing
    // window has already put this tab in the background.
    const receiver=listenForConnection(win,id,ticket=>{
     if(!alive.current||handoff.current!==receiver)return;
     stopHandoff();setWaiting(false);
     if(ticket==='cancelled'){notice('Connection cancelled.');return}
     if(ticket==='failed'){issue('The provider couldn’t complete the connection. Try again.');return}
     void task(async()=>{
      const response=await read({op:'finish',provider:p,ticket,handoff:id});
      await accepted(response);
     });
    });
    handoff.current=receiver;setWaiting(true);win.location.replace(url);return;
   }catch(e){stopHandoff();setWaiting(false);win.close();throw e}
  }
  await accepted(await read({op:'connect',provider:p,label,token:form.get('token'),shop:form.get('shop')}));
 }
 async function save(link:Link,form:FormData){
  const permissions=Object.fromEntries(form);
  if(link.provider==='webhook'&&permissions.receive!=='allow')delete permissions.bookingPage;
  if(link.provider==='stripe'&&data?.readiness?.stripeCheckout===false){
   for(const key of ['counter','store','invoice','checkout'])if(link.permissions[key])permissions[key]=link.permissions[key];
  }else if(link.provider==='stripe')permissions.checkout=[permissions.counter,permissions.store,permissions.invoice].some(m=>m==='provider'||m==='both')?'allow':'off';
  await read({op:'configure',...channel(link),permissions});
  confirm(undefined);setSteps([]);await refresh();notice('Permissions saved.');
 }
 async function sync(link:Link,cursor?:string){
  const result=await read({op:'sync',...channel(link),cursor});next(typeof result.next==='string'?result.next:'');
  if(result.balance)setBalances(result.balance as typeof balances);
  if(result.added)await refresh();notice(String(result.added)+' new records saved.');
 }
 async function disconnect(link:Link){
  try{await read({op:'remove',...channel(link)})}
  catch(error){
   // A response can be lost after Receiz has already paused the grant.
   // Reconcile its new revision without guessing whether Intuit revoked it.
   if(link.provider==='quickbooks'){
    await refresh().catch(()=>{});
    const latest=client.current()?.links.find(item=>item.id===link.id);
    if(latest?.sync_error==='revocation_pending')return;
   }
   throw error;
  }
  setSteps([]);confirm(undefined);pick([]);fill('');respond('');go('home');await refresh();
 }
 function rows(provider:Provider,item?:Link){
  const disabled=!item&&comingSoon(provider,data?.readiness);
  const description=item?(item.sync_error==='revocation_pending'?'Disconnect pending':item.sync_error==='reconnect_required'?'Reconnect required':item.sync_error?'Sync pending':'Connected'):
   disabled?'Coming soon':capabilities[provider].map(c=>labels[c]).join(' · ');
  return <button type="button" key={item?.id??provider} className="connect-row" disabled={disabled} onClick={()=>go('settings',provider,item?.id)}><Mark p={provider}/><span>{item?title(item):names[provider]}<small>{description}</small></span>{item?<ChevronRight size={16}/>:!disabled&&<Plus size={16}/>}</button>
 }
 const available=links.flatMap(l=>capabilities[l.provider].filter(k=>['send','draft','create','update','schedule','write'].includes(k)&&['ask','allow'].includes(l.permissions[k])).map(k=>({link:l,action:k})));
 const brains=links.filter(l=>['ask','allow'].includes(l.permissions.ask));
 const current=selected;
 const [historyParent,setHistoryParent]=useState<'twin'|'home'>('home');
 const chats=<button type="button" className="connect-row" onClick={()=>{setHistoryParent(view==='twin'?'twin':'home');go('history')}}><span className="connect-mark"><Layers size={20}/></span><span>Chat history<small>Private ChatGPT and Claude imports</small></span><ChevronRight size={16}/></button>;
 const returnToTwin=view==='history'&&historyParent==='twin'||view==='home'&&initial==='twin';
 const back=view===initial&&(initial==='home'||initial==='twin')?null:<button type="button" className="connect-back" onClick={()=>go(returnToTwin?'twin':'home')}><ChevronLeft size={16}/> {returnToTwin?'Connected tools':'All providers'}</button>;
 return <div className="connections" ref={root}>
 <fieldset disabled={busy}>
 {view!=='history'&&back}
 {view==='history'&&<Suspense fallback={<p role="status">Opening history…</p>}><ChatHistory back={back} binding={identity.binding} request={read} active={active} canSync={data?.canOperate} onUse={data?.canOperate&&brains.length?text=>{fill(text);pick([]);respond('');go('twin')}:undefined}/></Suspense>}
 {view==='home'&&<>
 <div className="connect-title"><h2>Your providers</h2><button aria-label="Refresh connections" onClick={()=>void task(refresh)}><RefreshCw size={17}/></button></div>
 <p>Bring your tools together. Choose what stays private and what your Twin handles.</p>
 {links.slice(0,visibleCount).map(l=>rows(l.provider,l))}
 {links.length>visibleCount&&<button className="text-button" onClick={()=>showCount(n=>n+40)}>Show more accounts</button>}
 <button className="primary-button" onClick={()=>go('directory')}><Plus size={17}/> Add a provider</button>
 {chats}
 {!!(links.length||records.length||data?.kept?.length||data?.actions.length)&&<button className="connect-row" onClick={()=>go('activity')}><Layers/><span>Activity<small>Records, links and action results</small></span><ChevronRight/></button>}
 {!!links.length&&<button className="connect-row" onClick={()=>go('twin')}><Brain/><span>Your Twin<small>Ask a question or review an action</small></span><ChevronRight/></button>}
 </>}
 {view==='directory'&&groups.map(([group,list])=><section key={group}><h3>{group}</h3>{list.map(provider=>rows(provider))}</section>)}
 {view==='settings'&&<>
 <div className="connect-title"><h2>{current?title(current):names[p]}</h2><Mark p={p}/></div>
 {selectedId&&!current?<p>This connection is no longer available.</p>:!current&&blocked&&!waiting?<p role="status">Coming soon</p>:!current?<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void task(()=>connect(f))}}>
 <p>{oauth(p)?'Approve access on the provider’s site. Bankeiz finishes automatically.':p==='webhook'?'Send signed events from your existing app. Keep the signing secret private.':p==='file'?'Import CSV, JSON or JSONL. Imported rows keep their source label.':p==='custom'?'Use the HTTPS service configured by your Receiz operator. Only the fixed records endpoint receives this key.':'Your key stays encrypted on Receiz. Removing the connection removes the saved key.'}</p>
 {!waiting&&<label>Account name{!links.some(l=>l.provider===p)&&' (optional)'}<input name="label" maxLength={60} required={links.some(l=>l.provider===p)} placeholder="Work or personal"/></label>}
 {!waiting&&!oauth(p)&&!['webhook','file'].includes(p)&&<>
 {p==='shopify'&&<label>Store name before .myshopify.com<input name="shop" required pattern="[a-z0-9\\-]+"/></label>}
 <label>Provider access token<input name="token" type="password" required autoComplete="off"/></label></>}
 {waiting?<button type="button" className="text-button" onClick={()=>{stopHandoff();setWaiting(false)}}>Cancel</button>:
 <button className="primary-button">Connect {names[p]}</button>}
 </form>:<>
 {p==='quickbooks'&&current.sync_error==='revocation_pending'?<>
 <p role="status">Sync and Twin access are off. QuickBooks hasn’t confirmed disconnection. Your saved history stays here.</p>
 <button className="primary-button" onClick={()=>void task(()=>disconnect(current))}>Retry disconnect</button>
 <button className="secondary-button" onClick={()=>go('activity')}>View activity</button>
 </>:<>
 {secret&&<div className="connect-box">Copy this secret now. It appears only once.<code>{secret}</code></div>}
 {p==='webhook'&&<WebhookSetup link={current} received={records.find(r=>r.channel===current.id)}/>}
 {['allow','ask'].includes(current.permissions.read)&&<>
 <button className="primary-button" onClick={()=>void task(()=>sync(current))}>Sync records</button>
 {batch&&<button className="secondary-button" onClick={()=>void task(()=>sync(current,batch))}>Load more from {names[p]}</button>}
 </>}
 {balances&&<div className="connect-box"><strong>Held at {names[p]}</strong>
 {(['available','pending'] as const).map(k=>balances[k].map(b=><p key={k+b.currency}>{k==='pending'?'Pending':'Available'} · {b.currency.toLowerCase()==='usd'?(b.amount/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):b.amount+' minor units '+b.currency.toUpperCase()}</p>))}
 <small>These funds stay at {names[p]}. Your Bankeiz balance stays separate.</small>
 <button className="text-button" onClick={()=>go('activity')}><ShieldCheck size={16}/> Keep proof of a payment</button></div>}
 {p==='file'&&['allow','ask'].includes(current.permissions.import)&&<label>Import up to 250 rows · 48 KB<input type="file" accept=".csv,.json,.jsonl,.ndjson" onChange={e=>{
 const file=e.target.files?.[0];e.target.value='';if(!file)return;void task(async()=>{
 if(file.size>48000)throw Error('import_capacity');
 const result=await read({op:'import',...channel(current),name:file.name,text:await file.text()});await refresh();notice(String(result.added)+' new records saved.');
 })}}/></label>}
 <form key={current.revision} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void task(()=>save(current,f))}}>
 <h3>Permissions</h3>
 {capabilities[p].filter(a=>a!=='checkout').concat('twin').map(a=><label className="connect-permission" key={a}>{labels[a]}<select name={a} defaultValue={current.permissions[a]??'off'}>
 <option value="off">Off</option>{a!=='twin'&&a!=='receive'&&<option value="ask">Ask</option>}<option value="allow">Allow</option></select></label>)}
 {capabilities[p].includes('read')&&<small>Ask reads only when you sync. Allow also enables periodic imports.</small>}
 <small>Allow enables your requests. External changes still require a reviewed instruction. Your Twin sees only the records you select.</small>
 {p==='stripe'&&(data?.readiness?.stripeCheckout===false?<p>Merchant checkout setup is pending. Existing payment settings stay in place.</p>:<MerchantFields link={current}/>)}
 {p==='webhook'&&data?.readiness?.hostedBookings&&<BookingSetup link={current}/>}
 <button className="primary-button">Save settings</button></form>
 <button className="secondary-button" onClick={()=>go('activity')}>View activity</button>
 <details><summary>Remove connection</summary>
 <p>{p==='quickbooks'?'Revoke QuickBooks access and stop syncing invoices. Your saved history stays here.':'Remove the saved credential and stop new requests. Your saved history stays. Revoke provider access on its site too.'}</p>
 <button className="secondary-button" onClick={()=>void task(()=>disconnect(current))}>Disconnect {names[p]}</button></details>
 </>}
 </>}</>}
 {view==='activity'&&<>
 <h2>Activity</h2>
 {!!data?.kept?.length&&identity.readRecordExport&&<details><summary>Proof you hold · {data.kept.length}</summary>
 <p>Download your recent sealed records, even offline.</p>
 {data.kept.map(({entry,descriptor})=><button className="connect-row" key={entry.digest} onClick={()=>void task(async()=>{
 const file=await identity.readRecordExport!(descriptor);
 if(!file)throw Error('proof_unavailable');
 if(alive.current)download(file)
 })}><ShieldCheck size={18}/><span>{entry.title}<small>{names[entry.provider]} · Download sealed copy</small></span></button>)}</details>}
 {!!data?.actions.length&&<section><h3>Twin actions</h3>{data.actions.map(a=><div className="connect-box" key={a.id}><strong>{labels[a.action]} · {a.status==='dispatching'?'Awaiting confirmation':a.status}</strong>
 <small>{a.external_reference??a.id}</small>
 {a.status==='refused'&&<button className="text-button" onClick={()=>void task(async()=>{await read({op:'retry',id:a.id});await refresh()})}>Retry this step</button>}
 {a.status==='uncertain'&&<p>Check the provider before issuing another instruction. This request won’t be repeated.</p>}</div>)}</section>}
 {records.length>0?<p>Choose two records to link their history, or select records to share with your Twin.</p>:<p>Sync a connected provider to see its records here.</p>}
 {selectedKeys.length===2&&<button className="secondary-button" onClick={()=>void task(async()=>{await read({op:'link',digest:selectedKeys[0],other:selectedKeys[1]});pick([]);await refresh()})}><Link2 size={16}/> Link selected records</button>}
 {!!selectedKeys.length&&<button className="secondary-button" onClick={()=>go('twin')}>Ask your Twin about {selectedKeys.length} selected</button>}
 {records.map(r=><div key={r.digest} className="connect-activity">
 <input type="checkbox" aria-label={'Select '+r.title} checked={selectedKeys.includes(r.digest)} disabled={selectedKeys.length>=5&&!selectedKeys.includes(r.digest)} onChange={()=>pick(keys=>keys.includes(r.digest)?keys.filter(d=>d!==r.digest):[...keys,r.digest])}/>
 <button className="connect-row" onClick={()=>void task(async()=>{
 if(detail?.entry.digest===r.digest){inspect(undefined);return}
 const result=await read({op:'record',digest:r.digest});if(result.digest!==r.digest||result.provider!==r.provider)throw Error('record_mismatch');inspect({entry:r,row:result.row})
 })}><Mark p={r.provider}/><span>{r.title}<small>{links.find(l=>l.id===r.channel)?.label||names[r.provider]} · {r.reference||'Imported'}{r.project?' · Linked':''}</small></span><ChevronRight size={16}/></button>
 {detail?.entry.digest===r.digest&&<div className="connect-detail"><RecordSummary entry={r} row={detail.row}/>
 {r.project&&<><strong>Related records</strong>{records.filter(x=>x.project===r.project&&x.digest!==r.digest).map(x=><p key={x.digest}>{names[x.provider]} · {x.title}</p>)}<button className="text-button" onClick={()=>void task(async()=>{await read({op:'unlink',digest:r.digest});await refresh()})}>Unlink this record</button></>}
 {identity.sealRecordExport&&<><button className="secondary-button" onClick={()=>void task(async()=>{
 const bytes=new TextEncoder().encode(JSON.stringify({provider:r.provider,reference:r.reference,record:detail.row}));
 const file=await identity.sealRecordExport!({bytes,filename:'provider-record.json',mimeType:'application/json',recordHash:r.digest});
 if(!alive.current)return;
 download(file);
 const payloadSha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
 await client.keep(r,{recordHash:r.digest,payloadSha256,filename:'provider-record.json',mimeType:'application/json'});
 notice('Sealed on this device. Your copy opens offline.')
 })}><ShieldCheck size={15}/> Keep a sealed copy</button>
 <small>Keep the record in your hands, even offline. The seal protects your copy.{groups[1][1].includes(r.provider)?' Funds stay with the provider.':''}</small></>}
 </div>}</div>)}
 {records.length>0&&records.length%50===0&&<button className="secondary-button" onClick={()=>void task(async()=>{
 const result=await read({op:'older',before:records.at(-1)?.seq});const rows=result.records as Entry[];if(!rows.length)notice('You’ve reached the first record.');else append([...history,...rows])
 })}>Earlier records</button>}
 </>}
 {view==='twin'&&<>
 {initial!=='twin'&&<h2>Your Twin</h2>}
 {chats}
 {initial==='twin'&&<button type="button" className="connect-row" onClick={()=>go('home')}>
  <span className="connect-mark"><Link2 size={21}/></span>
  <span>Manage providers<small>Accounts, permissions and activity</small></span><ChevronRight size={16}/>
 </button>}
 {data&&!data.canOperate?<p>Your Twin is included in Messages. Using connected records here requires a plan that supports this integration.</p>:<>
 {brains.length>0&&<form key={brains.map(b=>b.id+b.revision).join()} onChange={e=>{const box=e.currentTarget.querySelector<HTMLInputElement>('input[type=checkbox]');if(box&&e.nativeEvent.target!==box)box.checked=false}} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),brain=brains.find(l=>l.id===f.get('model'))!;void task(async()=>{
 if(!f.has('consent'))return;
 const result=await read({op:'ask',...channel(brain),records:selectedKeys,prompt:f.get('prompt')});respond(String(result.answer))
 })}}>
 <h3>Ask with context</h3><label>Intelligence provider<select name="model">{brains.map(l=><option value={l.id} key={l.id}>{title(l)}</option>)}</select></label>
 <button type="button" className="text-button" onClick={()=>go('activity')}>Choose records · {selectedKeys.length} selected</button>
 {selectedKeys.map(id=><small key={id}>{records.find(r=>r.digest===id)?.title??id}</small>)}
 <label>Question<textarea aria-label="Question" name="prompt" required maxLength={3000} value={excerpt} onChange={e=>fill(e.target.value)} rows={excerpt?6:3}/></label>
 <small>Only send information you want the selected intelligence provider to receive.</small>
 <label><input required name="consent" type="checkbox" key={selectedKeys.join(',')}/> I approve sending my question and the full contents of these selected records to the provider above.</label>
 <button className="secondary-button">Send question</button>
 {answer&&<p className="connect-box">{answer}</p>}
 </form>}
 <h3>Take action</h3>
 {!available.length?<p>Choose which providers your Twin can use to send email, update contacts or schedule events.</p>:<>
 {!review&&steps.length<5&&<StepForm available={available} onAdd={step=>setSteps([...steps,step])}/>}
 {(review?.steps??steps).map((s,i)=><div className="connect-box" key={i}><strong>{links.filter(l=>l.id===s.channel).map(title).join('')||'Disconnected'} · {labels[s.action]}</strong>
 {Object.entries(s.fields).map(([key,v])=><p key={key}>{key} · {v}</p>)}
 {!review&&<button className="text-button" onClick={()=>setSteps(steps.filter((_,j)=>i!==j))}>Remove</button>}</div>)}
 {steps.length>0&&!review&&<button className="primary-button" onClick={()=>void task(async()=>{const plan=await read({op:'plan',steps});confirm(plan as unknown as Review)})}>Review {steps.length} {steps.length===1?'action':'actions'}</button>}
 {review&&<><p>Each step runs independently. Approved messages and updates leave Bankeiz.</p><button className="primary-button" onClick={()=>void task(async()=>{
 const approved=review;confirm(undefined);setSteps([]);
 go('activity');
 try{
  const result=await read({op:'execute',ticket:approved.ticket,review:approved.review});
  if((result.steps as ActionResult[]).some(step=>step.status==='check_history'))issue('Some steps could not be confirmed. Review activity before trying again.')
 }finally{await refresh()}
 })}>Approve &amp; run</button><button className="secondary-button" onClick={()=>confirm(undefined)}>Edit actions</button></>}
 </>}
 </>}
 </>}
 </fieldset>
 {busy&&<p role="status">Working…</p>}{message&&<p role="status"><Check size={15}/> {message}</p>}{error&&<p role="alert">{error}</p>}
 </div>
}
function RecordSummary({entry,row}:{entry:Entry;row:unknown}){
 const data=row as Record<string,unknown>;
 const money=entry.provider==='stripe'&&data.currency==='usd'&&Number.isSafeInteger(data.amount);
 return <div className="connect-box">
 <small>{names[entry.provider]} · {entry.reference||'Imported record'}</small>
 {money&&<h2>{(Number(data.amount)/100).toLocaleString('en-US',{style:'currency',currency:'USD'})}</h2>}
 {typeof data.status==='string'&&<strong>{data.status}</strong>}
 <details><summary>View source record</summary><pre>{JSON.stringify(row,null,2)}</pre></details>
 </div>
}
function WebhookSetup({link,received}:{link:Link;received?:Entry}){
 const endpoint='https://receiz.com/api/world/connections/webhook?channel='+link.id;
 const [copied,show]=useState(false);
 return <section className="connect-box">
  <strong>{link.permissions.receive!=='allow'?'Receiving paused':received?'Signed event received':'Waiting for a signed event'}</strong>
  {received&&<small>Latest visible record · {received.title}</small>}
  <label>Webhook URL<input readOnly value={endpoint} onFocus={e=>e.target.select()}/></label>
  {typeof navigator.clipboard?.writeText==="function"&&<button type="button" className="text-button" onClick={()=>void navigator.clipboard.writeText(endpoint).then(()=>show(true),()=>show(false))}>{copied?'Copied':'Copy URL'}</button>}
  <details><summary>Connect a service</summary>
   <p>Send a JSON event with a unique id to this URL. Your service or adapter signs the exact body with the secret above. Keep it on your server.</p>
   <small>x-receiz-timestamp · Unix seconds</small>
   <small>x-receiz-signature · sha256= followed by the hex HMAC-SHA256 of timestamp.body</small>
   <p>Each signed event appears in Activity. External payments stay with the provider.</p>
  </details>
 </section>
}
function BookingSetup({link}:{link:Link}){
 const [url,setUrl]=useState(link.permissions.bookingPage??'');
 return <details open={!!link.permissions.bookingPage}><summary>Provider bookings</summary>
  <p>Offer a separate booking page alongside your Bankeiz calendar. Your provider manages its slots, checkout and confirmations.</p>
  <label>Public booking URL<input name="bookingPage" type="url" maxLength={512} placeholder="https://provider.example/studio" value={url} onChange={e=>setUrl(e.target.value)}/></label>
  {url&&<><p>Send this exact signed test to your webhook, allow receiving, then save settings.</p>
   <pre>{JSON.stringify({id:'booking.test',url})}</pre></>}
  <small>Leave this blank to remove the link. Bankeiz meetings still require their own booking.</small>
 </details>
}
function MerchantFields({link}:{link:Link}){
 return <section><h3>Merchant checkout</h3><p>Your username and personal QR stay with Bankeiz. Choose how customers pay on new orders. Invoice settings apply to new shared links.</p>

 {['counter','store','invoice'].map(key=><label className="connect-permission" key={key}>{key==='counter'?'Counter':key==='invoice'?'Shared invoice links':'Store'}<select name={key} defaultValue={link.permissions[key]??'bank'}><option value="bank">Bankeiz</option><option value="both">Both</option><option value="provider">Stripe</option></select></label>)}
 <small>Stripe receives external payments. Your Bankeiz balance stays separate.</small></section>
}
function StepForm({available,onAdd}:{available:{link:Link;action:string}[];onAdd:(s:Draft)=>void}){
 const [selection,setSelection]=useState('');
 const key=(l:Link,a:string)=>l.id+'/'+l.revision+'/'+a;
 const {action,link}=available.find(v=>key(v.link,v.action)===selection)??available[0];
 const mail=['send','draft'].includes(action),contact=['create','update'].includes(action);
 return <form onSubmit={e=>{
 e.preventDefault();const f=new FormData(e.currentTarget);
 const fields:Record<string,string>={};f.forEach((v,k)=>fields[k]=['start','end'].includes(k)?new Date(String(v)).toISOString():String(v));
 onAdd({...channel(link),action,fields});e.currentTarget.reset();
 }}>
 <label>Action<select value={key(link,action)} onChange={e=>setSelection(e.target.value)}>{available.map(({link:l,action:a})=><option key={l.id+a} value={key(l,a)}>{title(l)} · {labels[a]}</option>)}</select></label>
 <div key={key(link,action)}>
 {action==='update'&&<label>Contact ID<input required name="id"/></label>}
 {contact&&<label>Last name<input required name="name" maxLength={120}/></label>}
 {(contact||mail)&&<label>Email address<input type="email" required name="email"/></label>}
 {mail&&<label>Subject<input required name="subject" maxLength={150}/></label>}
 {(mail||action==='write')&&<label>Message<textarea name="text" required maxLength={6000}/></label>}
 {action==='schedule'&&<><label>Event<input name="title" required/></label><label>Starts<input type="datetime-local" name="start" required/></label><label>Ends<input type="datetime-local" name="end" required/></label></>}
 </div>
 <button className="secondary-button">Add step</button>
 </form>
}
