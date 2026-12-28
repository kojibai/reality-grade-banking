import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {ArrowUpRight,Copy,Download,Share2,Play,ChevronDown,PenLine,Plus,RefreshCw} from 'lucide-react';
import {campaigns,disclosure} from '../../content/creator-playbook.mjs';
import {identityProfileUsername} from '../../receiz/profile-avatar';
import {receivingUsernameForIdentity} from '../../../native/receiz/app/lib/profile/receivingUsername.js';
import {profilePagePath,profileUsername} from '../../receiz/account-name';
import {creatorState,getReport,inviteSymbol,prepareCreatorReport,restoreCreatorDisplay} from './creator-session';
import type {CreatorReport} from '../../receiz/creator-report';
import {forgetInvite,selectInvite,selectedInvite} from '../../receiz/creator-invite';
import type {OpenIdentity} from '../../receiz/native-identity';
import {twinUpgradeSession} from '../../receiz/twin-upgrade-session';
import {TwinUpgradePanel} from '../messages/TwinUpgradePanel';
import {AssetCreationSheet} from '../assets/AssetCreationSheet';
import {CreateAsset} from '../assets/CreateAsset';
import type {PublicMarketItem} from '../../receiz/public-market';
import './creator-circle.css';

// Public media stays outside the generated-code inventory and is installed offline.
export const creatorTools='/creator-circle/creator-tools.webp';

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const plans={premium:'Premium',business:'Business',pro:'Automation'};
const stages={pending:'Pending',approved:'Approved or hold elapsed',paid:'Paid',reversed:'Reversed'};
const feedPath='/learn/film-feed.js';
type Feed={showCreatorFilm:(button:HTMLButtonElement)=>void};
function DashboardTitle(){
 const ready=useRef<Feed|null>(null),button=useRef<HTMLButtonElement>(null);
 const [unavailable,setUnavailable]=useState(false);
 useEffect(()=>{
   let active=true;
   const host=button.current?.parentElement;
   void import(/* @vite-ignore */ feedPath).then(module=>{if(active)ready.current=module;}).catch(()=>{});
   return()=>{active=false;host?.querySelector<HTMLDialogElement>('.bank-film-reel')?.close();};
 },[]);
 function play(){
   const show=(feed:Feed)=>{
     if(button.current?.isConnected&&!button.current.closest('[hidden]'))feed.showCreatorFilm(button.current);
   };
   if(ready.current?.showCreatorFilm)show(ready.current);
   else void import(/* @vite-ignore */ feedPath).then(show).catch(()=>setUnavailable(true));
 }
 return <div className="creator-heading">
   <h2>Your studio</h2>
   {unavailable?<a href="/creators" className="creator-watch" aria-label="Open Creator Circle film"><Play size={17}/></a>:
   <button type="button" ref={button} className="creator-watch" aria-label="Watch Creator Circle, 32 seconds" title="Watch Creator Circle · 0:32" aria-haspopup="dialog" data-creator-explainer onClick={play}><Play size={14} fill="currentColor"/> 0:32</button>}
 </div>;
}
function LinkKit({link,symbol}:{link:string;symbol:ReturnType<typeof inviteSymbol>}){
 const [notice,setNotice]=useState(''),[format,setFormat]=useState(0);
 const copy=async(text:string)=>{
  try{await navigator.clipboard.writeText(text);setNotice('Copied.');}
  catch{setNotice('Select the text and copy it from this screen.');}
 };
 const campaign=campaigns[format];
 const [draft,setDraft]=useState<string>();
 const text=[disclosure,draft??campaign.hook+' '+campaign.script,link].join('\n\n');
 async function share(){
  if(!navigator.share)return copy(text);
  try{await navigator.share({text});}catch(error){if((error as Error).name!=='AbortError')await copy(text);}
 }
 function download(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=symbol.edge*16;
  const context=canvas.getContext('2d');if(!context)return;
  context.fillStyle='white';context.fillRect(0,0,canvas.width,canvas.height);
  context.scale(16,16);context.fillStyle='#081731';context.fill(new Path2D(symbol.path));
  const a=document.createElement('a');a.href=canvas.toDataURL();a.download='bankeiz-creator-invite.png';a.click();
 }
 return <>
  <div className="creator-code"><svg viewBox={[0,0,symbol.edge,symbol.edge].join(' ')} role="img" aria-label="Profile invitation QR"><path d={symbol.path}/></svg>
   <div><h3>Profile invite</h3><a href={link} title={link}>{link.replace('https://','').split('?')[0].replace(/\/$/,'')}</a>
    <button className="text-button" type="button" onClick={download}><Download size={15}/> Save QR</button></div>
  </div>
  <p>Visitors accept your invite on your profile before upgrading.</p>
  <div className="creator-actions"><button className="primary-button" onClick={()=>void copy(link)}><Copy size={16}/> Copy link</button>
   <button className="secondary-button" onClick={()=>void share()}><Share2 size={16}/> Share</button></div>
  <p className="small-copy" role="status">{notice}</p>
  <details><summary><PenLine size={17} aria-hidden/>Create a post<ChevronDown size={17} aria-hidden/></summary>
   <select aria-label="Post topic" value={format} onChange={e=>{setFormat(Number(e.target.value));setDraft(undefined);setNotice('');}}>
    {campaigns.map((item,i)=><option key={item.format} value={i}>{item.format} · {item.title}</option>)}</select>
   <h4>“{campaign.hook}”</h4>
   <ol className="creator-shots">{campaign.shots.map(shot=><li key={shot}>{shot}</li>)}</ol>
   <a className="text-button" href={'/learn/#tour='+campaign.lesson}><Play size={14}/>{campaign.learn}<ArrowUpRight size={14}/></a>
   <small>{disclosure}</small>
   <textarea aria-label="Personalize your script" value={draft??campaign.hook+' '+campaign.script} rows={6} onChange={e=>{setDraft(e.target.value);setNotice('');}}/>
   <small>Show the disclosure from the first frame and say it up front. Your caption includes it and your invite.</small>
   <button className="primary-button" onClick={()=>void copy(text)}><Copy size={16}/>Copy caption and link</button>
   <p><strong>Make it yours</strong> · {campaign.remix}</p>
  </details>
 </>;
}
function Activity({report}:{report:CreatorReport}){
 return <section><h3>Referral activity</h3>
 {report.activity===null?<p>Live reporting is unavailable. Your invite code is confirmed.</p>:<>
 <small>Last 30 days · Saved report</small>
 <dl className="creator-metrics"><div><dt>Clicks</dt><dd>{report.clicks}</dd></div><div><dt>Paid signups</dt><dd>{report.paidSignups}</dd></div></dl>
 {report.activity.length>0&&<><small>By status · latest {report.activity.length} referrals</small>
 <dl className="creator-totals">{(Object.keys(stages) as (keyof typeof stages)[]).map(status=>{
   const rows=report.activity!.filter(row=>row.status===status);
   if(!rows.length)return null;
   const cents=rows.reduce((total,row)=>total+(row.commissionCents??0),0);
   return <div key={status}><dt>{stages[status]}</dt><dd>{rows.some(row=>row.commissionCents===null)||!Number.isSafeInteger(cents)?'Unavailable':usd.format(cents/100)}</dd></div>;
 })}</dl></>}
 {report.activity.length===0?<p>No recorded upgrades yet.</p>:<><h4>Latest commissions</h4><ul>{report.activity.map((row,i)=><li key={i}>
 <span>{plans[row.plan]}<small>{stages[row.status]}</small></span>
 <strong>{row.commissionCents===null?'Amount unavailable':usd.format(row.commissionCents/100)}</strong>
 </li>)}</ul></>}
 </>}
 <small>Receiz handles payouts after a 45-day hold. Only Paid confirms a payout. This report adds nothing to your Wallet.</small>
 </section>;
}
export function CreatorCircle(props:Parameters<typeof CreatorDashboard>[0]){
 const id=props.identity;
 return <CreatorDashboard key={[id.binding?.artifactSha256,id.walletReceivingAddress?.(),props.invite].join(':')} {...props}/>;
}
function CreatorDashboard({identity,invite,onClose,onRefresh,active=true,marketItems}:{identity:OpenIdentity;invite?:string;onClose:()=>void;onRefresh:()=>void;active?:boolean;marketItems?:PublicMarketItem[]}){
 const [studio,setStudio]=useState<OpenIdentity|null>(null);
 const closeStudio=()=>setStudio(null);
 const state=creatorState(identity);
 const report=useSyncExternalStore(state.subscribe,()=>state.report,()=>undefined);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [plansOpen,showPlans]=useState(false);
 const alive=useRef(false),working=useRef(false);
 const uid=identity.walletReceivingAddress?.()??'';
 const [selected,setSelected]=useState(()=>selectedInvite(uid));
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
   if(!active||invite||report)return;
   let current=true;
   const load=async()=>{
     await restoreCreatorDisplay(identity);
     if(!current||state.report)return;
     const pending=prepareCreatorReport(identity);
     if(pending)void submit(pending);
   };
   void load();
   window.addEventListener('online',load);
   document.addEventListener('visibilitychange',load);
   return ()=>{current=false;window.removeEventListener('online',load);document.removeEventListener('visibilitychange',load);};
 },[active,identity,invite,state,report]);
 async function submit(pending?:Promise<CreatorReport>){
  if(working.current)return;
  working.current=true;setBusy(true);setMessage('');
  try{
   if(invite){
    const response=await identity.upgradeTwin?.({action:'creator-invite',ref:invite});
    if(!alive.current)return;
    if(!response||response.invite!==invite)throw Error('INVITE_UNAVAILABLE');
    selectInvite(response.accountUid,invite);
    setSelected(invite);showPlans(true);
   }else{
    await (pending??getReport(identity,state));
   }
  }catch{if(alive.current)setMessage(invite?'Invite unavailable. Check the link or continue without it.':'Receiz could not confirm your creator details. Try again when connected.');}
  finally{working.current=false;if(alive.current)setBusy(false);}
 }
 const checkout=invite?twinUpgradeSession(identity).known():undefined;
 const unfinished=checkout?.pending||checkout?.uncertain||!!checkout?.result?.checkout;
 const name=identityProfileUsername(identity);
 const handle=name&&profileUsername(receivingUsernameForIdentity(name,identity.username??''));
 const link=report&&handle&&report.status==='active'?'https://bankeiz.com'+profilePagePath(handle)+'?via='+report.code:null;
 if(plansOpen)return <TwinUpgradePanel identity={identity} initialReview onBack={()=>{setSelected(selectedInvite(identity.walletReceivingAddress?.()??uid));showPlans(false);}} backLabel="Back to invite" onUpgraded={onClose}/>;
 return <><div className="creator-panel">
 {invite?<><h2>Explore the plans</h2>
 <p>Using invite <strong>{invite}</strong> lets the referrer earn a commission on a qualifying paid plan. Your price stays the same. The invite applies to this account in this tab.</p>
 {unfinished?<><p>You already started a checkout. This invite leaves that checkout unchanged.</p>
 <button className="primary-button" onClick={()=>showPlans(true)}>Return to checkout</button></>:
 <button className="primary-button" disabled={busy} onClick={()=>selected===invite?showPlans(true):void submit()}>{busy?'Checking invite…':selected===invite?'See plans':'Use invite & see plans'}</button>}
 <button className="secondary-button" onClick={onClose}>Stay on the free plan</button></>:<>
 <DashboardTitle/>
 <div className="creator-folders">
  <button type="button" aria-label="Create an asset" aria-haspopup="dialog" onClick={()=>setStudio(identity)}>
   <img src={creatorTools} alt="" width="500" height="366" draggable={false}/>
   <strong>Create an asset <Plus size={16} aria-hidden/></strong>
   <small>Seal and share</small>
  </button>
  <a href="/creators#studio">
   <img src={creatorTools} alt="" width="500" height="366" draggable={false}/>
   <strong>Creator kit <ArrowUpRight size={16} aria-hidden/></strong>
   <small>Scripts &amp; shoot guide</small>
  </a>
 </div>
 {!report&&<p>Share your profile invite to earn a commission on qualifying plan upgrades. Joining is free.</p>}
 {link&&<LinkKit link={link} symbol={inviteSymbol(state,link)}/>}
 {report&&!link&&<p>{report.status==='active'?'Set up your public profile to share a profile invite.':'Your Receiz affiliate status is '+report.status+'. Sharing is unavailable.'}</p>}
 {report&&<Activity report={report}/>}
 {!report&&!message?<p role="status">{busy?'Preparing your profile invite…':'Your invite appears when connected.'}</p>:<button disabled={busy} className={report?'secondary-button':'primary-button'} onClick={()=>void submit()}>{report&&<RefreshCw size={16} aria-hidden/>}{busy?'Checking with Receiz…':report?'Refresh activity':'Retry connection'}</button>}
 </>}
 {message&&<p role="alert">{message}</p>}
 {selected&&!unfinished&&<p>Invite {selected} selected. <button className="text-button" onClick={()=>{forgetInvite(identity.walletReceivingAddress?.()??uid);setSelected(undefined);}}>Remove invite</button></p>}
 {invite&&<a className="text-button" href="/creators#studio">Creator kit & first-week plan <ArrowUpRight size={14}/></a>}
 </div>
 {!invite&&studio===identity&&<AssetCreationSheet active={active} onClose={closeStudio}>
  <CreateAsset identity={identity} active={active} marketItems={marketItems} onClose={closeStudio} onRefresh={onRefresh}/>
 </AssetCreationSheet>}
 </>;
}
