import {lazy,Suspense,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowUpRight,Brain,Camera,Check,ChevronDown,RefreshCw} from 'lucide-react';
import type {OpenIdentity} from '../../receiz/native-identity';
import {twinEmbedCode,type TwinSettings,type TwinWorkspace,type TwinWork} from '../../receiz/twin-workspace';
import {TwinWorkspaceOpening} from './TwinWorkspaceOpening';
import {readHeldTwinMind,type HeldMindConversation,type HeldMindLedger} from '../../receiz/twin-mind-display';
import {businessCapabilities} from '../../receiz/business-setup';
import {CopyFeedbackIcon,useCopyFeedback} from '../../components/CopyFeedback';
import {ConnectionEntry} from '../account/ConnectionEntry';
import {TwinWorkCard} from './TwinWorkCard';
import {projectTwinWorkTask} from '../../receiz/twin-work-display';
import './twin-workspace.css';
let mindCode:Promise<typeof import('./twin-mind/TwinMindView')>|undefined;
const prepareMindCode=()=>mindCode??=import('./twin-mind/TwinMindView').catch(cause=>{mindCode=undefined;throw cause;});
const TwinMindView=lazy(prepareMindCode);
const WorkUpgrade=lazy(()=>import('./TwinUpgradePanel').then(m=>({default:m.TwinUpgradePanel})));
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const rows=(v:unknown)=>Array.isArray(v)?v.map(record):[];
const text=(v:unknown)=>typeof v==='string'?v:'';
const number=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&/^\d+$/.test(v)?Number(v):0;
const permissions:Record<string,string>={allowAutonomousReplies:'Reply for you',allowDirectMessages:'Reply to messages',allowReceizEmailOutreach:'Email outreach',allowSmsOutreach:'Text message outreach',allowAppWebhookOutreach:'Connected app outreach',allowScheduling:'Schedule appointments',allowPaymentRouting:'Share payment links',allowVentureRouting:'Route opportunities',allowBusinessIntake:'Capture client details',allowBusinessRouting:'Route business requests',allowTeamHandoff:'Hand off to your team',allowAutonomousCommerce:'Act within your commerce permissions',requireOwnerForHighRisk:'Ask you about high-risk actions'};
const skills:Record<string,string>={'lead-qualifier':'Qualify leads','offer-matcher':'Match your offers','deposit-closer':'Request deposits','quote-framer':'Draft quotes','post-call-closer':'Follow up after calls','follow-up-engine':'Follow up with leads','objection-handler':'Answer objections','upsell-renewal':'Renew relationships','team-router':'Route to your team','proof-pack-recommender':'Share relevant proof'};
const presentations:Record<string,{label:string;values:string[]}>={embodimentMode:{label:'Presence',values:['text','voice','avatar-live']},renderMode:{label:'Portrait display',values:['portrait','live-video']},replyVoiceMode:{label:'Voice',values:['muted','browser','generated']},fallbackVoiceStyle:{label:'Voice style',values:['neutral','feminine','masculine']},outreachOfferMode:{label:'Offer to share',values:['saved-business','receiz-affiliate']}};
const title=(s:string)=>s.replace(/-/g,' ').replace(/^./,v=>v.toUpperCase());
export function TwinWorkspacePanel({workAccess, onWorkUpgraded,identity,accountUid,heldConversations,heldLedger,active,initialTab='settings',onBack,onWorkContact}:{workAccess?:boolean;onWorkUpgraded?:()=>void;identity:OpenIdentity;accountUid:string;heldConversations?:readonly HeldMindConversation[];heldLedger?:HeldMindLedger;active:boolean;initialTab?:'settings'|'mind'|'work'|'embed';onBack():void;onWorkContact?:(email:string,name:string)=>void}){
 const [api,setApi]=useState<TwinWorkspace|null>(()=>identity.knownTwinWorkspace?.()??null),[settings,setSettings]=useState<TwinSettings|null>(()=>{
  const held=api?.knownSettings()??identity.knownMessagingDisplay?.()?.twinHistory?.settings;
  return held?.profile.userId===accountUid?held:null;
 }),[tab,setTab]=useState<'settings'|'mind'|'work'|'embed'>(initialTab);
 const [observed,setWork]=useState<{client:TwinWorkspace;value:TwinWork}|null>(null),[settingsError,setSettingsError]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const client=tab==='work'?(identity.knownTwinWorkspace?.()??api):null;
 const currentWork=client?.accountUid===accountUid?client.knownWork()??(observed?.client===client?observed.value:null):null;
 const saved=tab==='work'&&!currentWork?identity.knownMessagingDisplay?.():null;
 const work=currentWork??(saved?.accountUid===accountUid&&saved.twinHistory?.work?.ownerUid===accountUid?saved.twinHistory.work:null);
 const [review,setReview]=useState(false);
 const locked=(workAccess??identity.knownTwinAccess?.())===false;
 const embed=tab==='embed'&&settings?twinEmbedCode(settings):'';
 const previewFrame=useRef<HTMLIFrameElement>(null),[previewExpanded,setPreviewExpanded]=useState(false);
 const apiRef=useRef(api);apiRef.current=api;
 const settingsRef=useRef(settings);settingsRef.current=settings;
 const mind=useMemo(()=>tab==='mind'&&active?readHeldTwinMind(identity,accountUid,heldConversations,heldLedger):null,[identity,accountUid,tab,active,heldConversations,heldLedger]);
 const alive=useRef(true),currentIdentity=useRef(identity),copy=useCopyFeedback(embed);currentIdentity.current=identity;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[identity]);
 useEffect(()=>{
  if(tab==='mind'||!active||tab==='work'&&locked||tab!=='work'&&settingsRef.current)return;
  let current=true,connected=!!apiRef.current,stopWork:(()=>void)|undefined;
  const held=apiRef.current??identity.knownTwinWorkspace?.();
  void (async()=>held??await identity.twinWorkspace?.()??null)().then(client=>{
   if(!current)return;if(!client)throw Error('TWIN_WORKSPACE_UNAVAILABLE');connected=true;setApi(client);
   if(tab==='work'){
    stopWork=client.watchWork(value=>{if(current){setWork({client,value});setError('');}},()=>{if(current)setError('Your latest work could not be read. Your saved work is still available.');});
   }else return client.settings().then(value=>{if(current){setSettings(value);setSettingsError('');}});
  }).catch(()=>{if(current){const message='Your Twin could not be opened. Your existing settings are unchanged.';if(connected&&tab!=='work')setSettingsError(message);else setError(message);}});
  return()=>{current=false;stopWork?.();};
 },[identity,tab,active,locked]);
 useEffect(()=>{
  if(tab!=='embed'||!active||!settings)return;
  const message=(event:MessageEvent)=>{if(event.source!==previewFrame.current?.contentWindow||event.origin!=='https://receiz.com')return;const value=record(event.data);if(value.type==='receiz:twin-stage'&&value.username===settings.profile.username&&typeof value.open==='boolean')setPreviewExpanded(value.open);};
  window.addEventListener('message',message);return()=>window.removeEventListener('message',message);
 },[tab,active,settings]);
 async function run(action:(client:TwinWorkspace)=>Promise<unknown>,message:string){
  if(busy)return false;
  const isCurrent=()=>alive.current&&currentIdentity.current===identity;
  let client=apiRef.current;
  setBusy(true);setError('');setNotice('');
  try{
   client??=await identity.twinWorkspace?.()??null;
   if(!client||!isCurrent())throw Error('TWIN_WORKSPACE_UNAVAILABLE');
   setApi(client);
   await action(client);
   const current=await client.settings();
   if(isCurrent()){setSettings(current);setNotice(message);}
   return true;
  }catch{
   if(isCurrent())setError(client?.hasPending()?'The result is not confirmed. Your request is retained; it has not been repeated.':'This could not be completed. Your current settings are kept.');
   return false;
  }finally{if(isCurrent())setBusy(false);}
 }
 const choose=(value:typeof tab)=>{setReview(false);setError('');setNotice('');if(value!=='embed')setPreviewExpanded(false);setTab(value);};
 return <div className="bank-twin-workspace" data-active={active}><div className="twin-workspace-top"><button type="button" onClick={onBack}><ArrowLeft size={15}/>Conversation</button><span><Brain size={16}/>Your Twin</span></div><nav aria-label="Twin controls">{(['settings','mind','work','embed'] as const).map(value=><button type="button" key={value} aria-current={tab===value?'page':undefined} onPointerEnter={value==='mind'?()=>void prepareMindCode().catch(()=>{}):undefined} onPointerDown={value==='mind'?()=>void prepareMindCode().catch(()=>{}):undefined} onFocus={value==='mind'?()=>void prepareMindCode().catch(()=>{}):undefined} onClick={()=>choose(value)}>{value==='embed'?'Add to website':title(value)}</button>)}</nav><div className="twin-workspace-scroll">
  {tab==='settings'&&settings&&<ConnectionEntry identity={identity} active={active} twin/>}
  {tab==='settings'&&settings&&<TwinSettingsForm key={settings.agent?.updatedAt??'new'} value={settings} busy={busy} onSave={patch=>void run(client=>client.save(patch),'Your Twin settings are saved.')} onPortrait={(file,style,prompt)=>run(client=>client.portrait(file,style,prompt),'Your Twin portrait is saved.')} />}
  {tab==='settings'&&!settings&&!settingsError&&!error&&<TwinWorkspaceOpening view="settings" active={active}/>}
  {tab==='mind'&&<><h3>Your continuity.</h3><p className="twin-muted">Your available sources and conversations, together.</p>{mind&&<Suspense fallback={<TwinWorkspaceOpening view="mind" active={active}/>}><TwinMindView value={mind} active={active}/></Suspense>}</>}
  {tab==='work'&&locked&&(review?
    <Suspense fallback={<TwinWorkspaceOpening view="work" active={active}/>}>
      <WorkUpgrade identity={identity} initialReview backLabel="Back to Work" onBack={()=>setReview(false)}
        onUpgraded={()=>{setReview(false);onWorkUpgraded?.();}}/>
    </Suspense>:
    <div className="bank-twin-reply bank-twin-access-reply">
      <h3>Put your Twin to work.</h3>
      <p>Turn a conversation into tasks, review client follow-ups and track campaigns in one place.</p>
      <button type="button" onClick={()=>setReview(true)}>Explore Business<ArrowUpRight size={15}/></button>
    </div>)}
  {tab==='work'&&locked&&!review&&work&&<TwinWorkView value={work}/>}
  {tab==='work'&&!locked&&<><div className="twin-work-heading"><h3>Work, moving forward.</h3><button type="button" aria-label="Refresh agent work" disabled={!api} onClick={()=>void api?.refreshWork()}><RefreshCw size={15}/></button></div><p className="twin-muted">Your existing tasks and campaigns. Keep the conversation going while your agent works.</p>{work?<TwinWorkView value={work} openWorkClient={currentWork?identity.twinWorkspace:undefined} onWorkContact={currentWork?onWorkContact:undefined}/>:!error&&<TwinWorkspaceOpening view="work" active={active}/>}</>}
  {tab==='embed'&&<><h3>Your Twin, anywhere.</h3><p className="twin-muted">Add your existing Twin to your website. Its identity, settings and continuity stay together.</p>{embed&&<><div className="twin-embed"><code>{embed}</code><button type="button" aria-label={copy.copied?'Embed copied':'Copy Twin embed'} onClick={()=>{void navigator.clipboard.writeText(embed).then(copy.confirm).catch(()=>setError('The embed could not be copied.'));}}><CopyFeedbackIcon copied={copy.copied}/></button></div><iframe ref={previewFrame} className="twin-embed-preview" data-open={previewExpanded} title="Your Twin website preview" src={'https://receiz.com/world/embed/'+settings!.profile.username} loading="lazy" referrerPolicy="no-referrer"/></>}</>}
  {tab==='embed'&&!embed&&!settingsError&&!error&&<TwinWorkspaceOpening view="embed" active={active}/>}
  {api?.hasPending()&&<button type="button" className="twin-text-link" disabled={busy} onClick={()=>void run(async client=>{if(client.pendingKind()==='portrait')return client.retry();setSettings(await client.refresh());},api.pendingKind()==='portrait'?'Your Twin portrait is saved.':'Current settings are shown. Review any changes before saving again.')}>{api.pendingKind()==='portrait'?'Check portrait request':'Review current settings'}</button>}
  {(tab==='settings'||tab==='embed')&&settingsError&&<p className="twin-error" role="alert">{settingsError}</p>}{notice&&<p className="twin-notice" role="status"><Check size={14}/>{notice}</p>}{error&&<p className="twin-error" role="alert">{error}</p>}
 </div></div>;
}
function TwinSettingsForm({value,busy,onSave,onPortrait}:{value:TwinSettings;busy:boolean;onSave(patch:Record<string,unknown>):void;onPortrait(file:File,style:string,prompt:string):Promise<boolean>}){
 const agent=value.agent,policy=agent?.policy??{},[patch,setPatch]=useState<Record<string,unknown>>({}),[file,setFile]=useState<File|null>(null),[style,setStyle]=useState('photoreal'),[prompt,setPrompt]=useState('');
 const source=useRef<string|null>(null),imageEpoch=useRef(0),[preview,setPreview]=useState(''),[preparingImage,setPreparingImage]=useState(false),[imageError,setImageError]=useState('');useEffect(()=>()=>{imageEpoch.current++;if(source.current)URL.revokeObjectURL(source.current);},[]);
 async function selectImage(chosen:File){const epoch=++imageEpoch.current;setPreparingImage(true);setImageError('');try{const {prepareProfileImage}=await import('../../receiz/profile-image'),prepared=await prepareProfileImage(chosen,'avatar');if(imageEpoch.current!==epoch)return;if(source.current)URL.revokeObjectURL(source.current);source.current=URL.createObjectURL(prepared);setPreview(source.current);setFile(prepared);}catch{if(imageEpoch.current===epoch)setImageError('This image could not be opened. Choose another image.');}finally{if(imageEpoch.current===epoch)setPreparingImage(false);}}

 const nested=(group:string,key:string,v:unknown)=>setPatch(current=>({...current,[group]:{...record(current[group]),[key]:v}}));
 const field=(key:string,fallback:unknown)=>Object.hasOwn(patch,key)?patch[key]:fallback;
 const option=(group:string,key:string)=>Object.hasOwn(record(patch[group]),key)?record(patch[group])[key]:group==='revenueSkills'?record(policy.revenueSkills)[key]:policy[key];
 const creating=!agent||policy.seededBySystem===true&&policy.configuredByOwner!==true;
 const persona=String(field('systemPersona',creating?'':agent?.systemPersona??''));
 const canSave=!!Object.keys(patch).length&&!!persona.trim();
 const submit=(event:FormEvent)=>{event.preventDefault();if(canSave&&!busy)onSave(patch);};
 return <><div className="twin-portrait-row">{(preview||value.avatar?.avatarImageUrl)?<img src={preview||value.avatar!.avatarImageUrl} alt="Your Twin portrait"/>:<Brain size={30}/>}<div><h3>{agent?.displayName||value.profile.displayName||'Your Twin'}</h3><label className="twin-text-link"><Camera size={14}/>{file?'Change selected image':'Set Twin image'}<input type="file" accept="image/*" disabled={busy} aria-label="Choose Twin image" onChange={event=>{const chosen=event.currentTarget.files?.[0];if(!chosen)return;void selectImage(chosen);}}/></label><small>Your Twin portrait is separate from your profile picture.</small></div></div>
 {preparingImage&&<p className="twin-muted" role="status">Preparing your image…</p>}{imageError&&<p className="twin-error" role="alert">{imageError}</p>}
 {file&&<section className="twin-portrait-options"><label>Portrait style<select value={style} disabled={busy} onChange={e=>setStyle(e.target.value)}>{['photoreal','illustrated','stylized-3d','sigil-born'].map(value=><option key={value} value={value}>{title(value)}</option>)}</select></label><label>Direction, if you like<textarea value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={2400}/></label><button type="button" className="twin-primary" disabled={busy||preparingImage} onClick={()=>void onPortrait(file,style,prompt).then(saved=>{if(saved){if(source.current)URL.revokeObjectURL(source.current);source.current=null;setPreview('');setFile(null);}})}>{busy?'Saving portrait…':'Create Twin portrait'}<ArrowUpRight size={14}/></button><small>Uses your existing Twin plan and usage credits.</small></section>}
 <form onSubmit={submit}><label>Name<input maxLength={120} required value={String(field('displayName',agent?.displayName??value.profile.displayName??''))} onChange={e=>setPatch(p=>({...p,displayName:e.target.value}))}/></label><label>How your Twin should help<textarea maxLength={2400} required placeholder="Help me plan my day and write warm, direct replies." value={persona} onChange={e=>setPatch(p=>({...p,systemPersona:e.target.value}))}/></label><label>Memory<select value={String(field('memoryScope',agent?.memoryScope??'relationship'))} onChange={e=>setPatch(p=>({...p,memoryScope:e.target.value}))}>{['none','session','relationship','venture'].map(value=><option key={value} value={value}>{title(value)}</option>)}</select></label>
 <details><summary>Capabilities<ChevronDown size={14}/></summary><div className="twin-checks">{businessCapabilities.map(key=><label key={key}><input type="checkbox" checked={(field('capabilities',agent?.capabilities??[]) as string[]).includes(key)} onChange={e=>setPatch(p=>{const values=(p.capabilities??agent?.capabilities??[]) as string[];return{...p,capabilities:e.target.checked?[...values,key]:values.filter(v=>v!==key)};})}/><span>{title(key)}</span></label>)}</div></details>
 <details><summary>Permissions<ChevronDown size={14}/></summary><p className="twin-muted">Your existing plan, connected services and action approvals still apply.</p><div className="twin-checks">{Object.entries(permissions).map(([key,label])=><label key={key}><input type="checkbox" checked={option('permissions',key)===true} onChange={e=>nested('permissions',key,e.target.checked)}/><span>{label}</span></label>)}</div><label>Actions per session<input type="number" min={1} max={100} value={number(record(patch.limits).maxVentureActionsPerSession??policy.maxVentureActionsPerSession)||5} onChange={e=>nested('limits','maxVentureActionsPerSession',Number(e.target.value))}/></label></details>
 <details><summary>Voice & presence<ChevronDown size={14}/></summary>{Object.entries(presentations).map(([key,{label,values}])=><label key={key}>{label}<select value={text(option('presentation',key))||values[0]} onChange={e=>nested('presentation',key,e.target.value)}>{values.map(v=><option key={v} value={v}>{title(v)}</option>)}</select></label>)}<label>Preferred voice<input value={text(option('presentation','preferredVoiceName'))} maxLength={120} onChange={e=>nested('presentation','preferredVoiceName',e.target.value)}/></label><div className="twin-checks">{['autoplayReplies','captions'].map(key=><label key={key}><input type="checkbox" checked={option('presentation',key)===true} onChange={e=>nested('presentation',key,e.target.checked)}/>{key==='captions'?'Show captions':'Play replies automatically'}</label>)}</div></details>
 <details><summary>Your offer<ChevronDown size={14}/></summary>{Object.entries({offerName:'Offer name',offerSummary:'What you provide',idealCustomerProfile:'Who it helps',proofPoints:'Why choose you',primaryCallToAction:'What happens next'}).map(([key,label])=><label key={key}>{label}<textarea value={text(Object.hasOwn(record(patch.offer),key)?record(patch.offer)[key]:record(policy.commercialOffer)[key])} maxLength={key==='offerName'?120:key==='primaryCallToAction'?180:320} onChange={e=>nested('offer',key,e.target.value)}/></label>)}</details>
 <details><summary>Business skills<ChevronDown size={14}/></summary><div className="twin-checks">{Object.entries(skills).map(([key,label])=><label key={key}><input type="checkbox" checked={option('revenueSkills',key)===true} onChange={e=>nested('revenueSkills',key,e.target.checked)}/>{label}</label>)}</div></details>
 <button className="twin-primary" type="submit" disabled={busy||!canSave}>{busy?'Saving…':creating?'Create my Twin':'Save changes'}<Check size={14}/></button></form></>;
}
function TwinWorkView({value,openWorkClient,onWorkContact}:{value:TwinWork;openWorkClient?:()=>Promise<TwinWorkspace>;onWorkContact?:(email:string,name:string)=>void}){
 const metrics=rows(value.attribution?.metrics);
 const campaigns=value.campaigns.filter(campaign=>campaign.isArchived!==true);
 return <>{!!metrics.length&&<dl className="twin-work-totals">{metrics.map(metric=><div key={text(metric.id)}><dt>{text(metric.label)}</dt><dd>{text(metric.value)}</dd></div>)}</dl>}{!!value.attribution?.sourceLine&&<p className="twin-muted">{text(value.attribution.sourceLine)}</p>}{!value.tasks.length&&!campaigns.length&&<p className="twin-muted">Ask your agent to find leads, prepare a campaign or organize your next steps. Its work appears here.</p>}{value.tasks.map(task=><TwinWorkCard key={text(task.id)} task={projectTwinWorkTask(task)} openWorkClient={openWorkClient} onContact={onWorkContact}/>)}{campaigns.map(campaign=><details key={text(campaign.id)}><summary>{text(campaign.title)}<small>{title(text(campaign.status))}</small></summary><p>{text(campaign.objective)}</p><p className="twin-muted">{number(record(campaign.metrics).contactCount)} contacts · {number(record(campaign.metrics).bookedCount)} appointments booked</p><p className="twin-muted">{text(campaign.latestRunSummary)}</p>{text(campaign.nextAction)&&<p>Next: {text(campaign.nextAction)}</p>}</details>)}</>;
}
