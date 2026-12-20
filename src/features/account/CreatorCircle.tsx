import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,Copy,Download,Share2,Play,ChevronDown,PenLine,Plus,ChevronRight} from 'lucide-react';
import {campaigns,disclosure} from '../../content/creator-playbook.mjs';
import {paymentQr,paymentQrPath} from '../../receiz/payment-qr';
import {identityProfileUsername} from '../../receiz/profile-avatar';
import {receivingUsernameForIdentity} from '../../../native/receiz/app/lib/profile/receivingUsername.js';
import {profilePagePath,profileUsername} from '../../receiz/account-name';
import {creatorState,getReport,prepareCreatorReport} from './creator-session';
import type {CreatorReport} from '../../receiz/creator-report';
import {forgetInvite,selectInvite,selectedInvite} from '../../receiz/creator-invite';
import type {OpenIdentity} from '../../receiz/native-identity';
import {twinUpgradeSession} from '../../receiz/twin-upgrade-session';
import {TwinUpgradePanel} from '../messages/TwinUpgradePanel';
import {AssetCreationSheet} from '../assets/AssetCreationSheet';
import {CreateAsset} from '../assets/CreateAsset';
import type {PublicMarketItem} from '../../receiz/public-market';
import './creator-circle.css';

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const plans={premium:'Premium',business:'Business',pro:'Automation'};
const stages={pending:'Pending',approved:'Approved or hold elapsed',paid:'Paid',reversed:'Reversed'};
const feedPath='/learn/film-feed.js';
type Feed={showCreatorFilm:(button:HTMLButtonElement)=>void};
function DashboardTitle({joined}:{joined:boolean}){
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
   <h2>{joined?'Creator dashboard':<>Seal it here.<br/>Share it everywhere.</>}</h2>
   {unavailable?<a href="/creators" className="creator-watch" aria-label="Open Creator Circle film"><Play size={17}/></a>:
   <button type="button" ref={button} className="creator-watch" aria-label="Watch Creator Circle, 32 seconds" title="Watch Creator Circle · 0:32" aria-haspopup="dialog" data-creator-explainer onClick={play}><Play size={16} fill="currentColor"/></button>}
 </div>;
}
function LinkKit({link}:{link:string}){
 const [notice,setNotice]=useState(''),[format,setFormat]=useState(0);
 const symbol=useMemo(()=>{
  const matrix=paymentQr(link),edge=matrix.length+8;
  return {edge,path:paymentQrPath(matrix)};
 },[link]);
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
  <p className="body-copy">Your invite opens your public profile. Visitors accept it before upgrading.</p>
  <div className="creator-code"><svg viewBox={[0,0,symbol.edge,symbol.edge].join(' ')} role="img" aria-label="Profile invitation QR"><path d={symbol.path}/></svg>
   <div><small>Profile invite</small><a href={link} title={link}>{link.replace('https://','').split('?')[0].replace(/\/$/,'')}</a>
    <button className="text-button" onClick={download}><Download size={15}/> Save QR</button></div>
  </div>
  <div className="creator-actions"><button className="primary-button" onClick={()=>void copy(link)}><Copy size={16}/> Copy link</button>
   <button className="secondary-button" onClick={()=>void share()}><Share2 size={16}/> Share</button></div>
  <p className="small-copy" role="status">{notice}</p>
  <details><summary><PenLine size={17} aria-hidden/>Create a post<ChevronDown size={17} aria-hidden/></summary>
   <select aria-label="Post topic" value={format} onChange={e=>{setFormat(Number(e.target.value));setDraft(undefined);setNotice('');}}>
    {campaigns.map((item,i)=><option key={item.format} value={i}>{item.format} · {item.title}</option>)}</select>
   <p>{campaign.shots}</p>
   <small>{disclosure}</small>
   <textarea aria-label="Personalize your script" value={draft??campaign.hook+' '+campaign.script} rows={6} onChange={e=>{setDraft(e.target.value);setNotice('');}}/>
   <small>Keep the disclosure on screen and say it before the invitation. The disclosure and your link travel with the post.</small>
   <button className="text-button" onClick={()=>void copy(text)}>Copy caption and link</button>
   <p><strong>Make it yours</strong> · {campaign.remix}</p>
   <a className="text-button" href={'/learn/#tour='+campaign.lesson}>{campaign.learn} <ArrowUpRight size={14}/></a>
  </details>
 </>;
}
function Activity({report}:{report:CreatorReport}){
 return <section><h3>Referral activity</h3>
 {report.activity===null?<p>Live reporting is unavailable. Your invite code is confirmed.</p>:<>
 <p>Last 30 days · {report.clicks} clicks · {report.paidSignups} paid signups</p>
 {report.activity.length>0&&<><small>By status · latest {report.activity.length} referrals</small>
 <dl className="creator-totals">{(Object.keys(stages) as (keyof typeof stages)[]).map(status=>{
   const rows=report.activity!.filter(row=>row.status===status);
   if(!rows.length)return null;
   const cents=rows.reduce((total,row)=>total+(row.commissionCents??0),0);
   return <div key={status}><dt>{stages[status]}</dt><dd>{rows.some(row=>row.commissionCents===null)||!Number.isSafeInteger(cents)?'Unavailable':usd.format(cents/100)}</dd></div>;
 })}</dl></>}
 {report.activity.length===0?<p>No recorded upgrades yet.</p>:<><p>Latest commissions</p><ul>{report.activity.map((row,i)=><li key={i}>
 <span>{plans[row.plan]}<small>{stages[row.status]}</small></span>
 <strong>{row.commissionCents===null?'Amount unavailable':usd.format(row.commissionCents/100)}</strong>
 </li>)}</ul></>}
 </>}
 <p>Receiz handles payouts. A 45-day hold applies. Only Paid marks a recorded payout. This report adds nothing to your Wallet.</p>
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
 const report=state.report;
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [plansOpen,showPlans]=useState(false);
 const alive=useRef(false),working=useRef(false);
 const uid=identity.walletReceivingAddress?.()??'';
 const [selected,setSelected]=useState(()=>selectedInvite(uid));
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
   if(!active||invite)return;
   const load=()=>{
     const pending=prepareCreatorReport(identity);
     if(pending)void submit(pending);
   };
   load();
   window.addEventListener('online',load);
   document.addEventListener('visibilitychange',load);
   return ()=>{window.removeEventListener('online',load);document.removeEventListener('visibilitychange',load);};
 },[active,identity,invite,state]);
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
 <DashboardTitle joined={!!report}/>
 <button type="button" className="creator-seal" aria-label="Create an asset" aria-haspopup="dialog" onClick={()=>setStudio(identity)}>
  <span aria-hidden="true" className="creator-stack"><Plus size={20}/></span>
  <span><strong>Create an asset</strong><small>Seal here. Share anywhere.</small></span>
  <ChevronRight size={17} aria-hidden/>
 </button>
 {!report&&<><p>Start with work you want public. Share your profile with your invite and earn a commission on qualifying plan upgrades. Joining is free.</p></>}
 {link&&<LinkKit link={link}/>}
 {report&&!link&&<p>{report.status==='active'?'Set up your public profile to share a profile invite.':'Your Receiz affiliate status is '+report.status+'. Sharing is unavailable.'}</p>}
 {report&&<Activity report={report}/>}
 {!report&&!message?<p role="status">{busy?'Preparing your profile invite…':'Your invite appears when connected.'}</p>:<button disabled={busy} className={report?'secondary-button':'primary-button'} onClick={()=>void submit()}>{busy?'Checking with Receiz…':report?'Refresh activity':'Retry connection'}</button>}
 </>}
 {message&&<p role="alert">{message}</p>}
 {selected&&!unfinished&&<p>Invite {selected} selected. <button className="text-button" onClick={()=>{forgetInvite(identity.walletReceivingAddress?.()??uid);setSelected(undefined);}}>Remove invite</button></p>}
 <a className="text-button" href="/creators#studio">Creator kit & first-week plan <ArrowUpRight size={14}/></a>
 </div>
 {!invite&&studio===identity&&<AssetCreationSheet active={active} onClose={closeStudio}>
  <CreateAsset identity={identity} active={active} marketItems={marketItems} onClose={closeStudio} onRefresh={onRefresh}/>
 </AssetCreationSheet>}
 </>;
}
