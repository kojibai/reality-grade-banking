import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,Copy,Download,Share2} from 'lucide-react';
import {paymentQr,paymentQrPath} from '../../receiz/payment-qr';
import {identityProfileUsername} from '../../receiz/profile-avatar';
import {receivingUsernameForIdentity} from '../../../native/receiz/app/lib/profile/receivingUsername.js';
import {profilePagePath,profileUsername} from '../../receiz/account-name';
import {creatorCode,type CreatorReport} from '../../receiz/creator-report';
import {forgetInvite,selectInvite,selectedInvite} from '../../receiz/creator-invite';
import type {OpenIdentity} from '../../receiz/native-identity';
import {twinUpgradeSession} from '../../receiz/twin-upgrade-session';
import {TwinUpgradePanel} from '../messages/TwinUpgradePanel';
import './creator-circle.css';

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const plans={premium:'Premium',business:'Business',pro:'Automation'};
const stages={pending:'Pending',approved:'Approved or hold elapsed',paid:'Paid',reversed:'Reversed'};
const reports=new WeakMap<OpenIdentity,Promise<CreatorReport>>();
function getReport(owner:OpenIdentity){
 const current=reports.get(owner);
 if(current)return current;
 const request=Promise.resolve().then(async()=>{
  const result=await owner.upgradeTwin?.({action:'creator-report'});
  if(!result?.creator||!creatorCode(result.creator.code))throw Error('REPORT_UNAVAILABLE');
  return result.creator;
 }).finally(()=>reports.delete(owner));
 reports.set(owner,request);
 return request;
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
 const caption=['I sealed this work as an Original. Open my profile and inspect the proof behind it.',
 'Explore my work, book a session or start your own profile on Bankeiz.',
 'Here’s how I share what I make. Open my Bankeiz profile, explore an Original and follow its history.'][format];
 const text='Ad · I earn a commission on qualifying plan upgrades through my link.\n\n'+caption+'\n'+link;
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
  <p className="body-copy">This invite opens your profile. Visitors choose the invite before upgrading. Share only a profile you want public.</p>
  <div className="creator-code"><svg viewBox={[0,0,symbol.edge,symbol.edge].join(' ')} role="img" aria-label="Profile invitation QR"><path d={symbol.path}/></svg>
   <div><a href={link} target="_blank" rel="noopener noreferrer">{link}</a>
    <button className="text-button" onClick={download}><Download size={15}/> Save QR</button></div>
  </div>
  <div className="dual-action"><button className="primary-button" onClick={()=>void copy(link)}><Copy size={16}/> Copy link</button>
   <button className="secondary-button" onClick={()=>void share()}><Share2 size={16}/> Share</button></div>
  <p className="small-copy" role="status">{notice}</p>
  <details><summary>Make your first post</summary>
   <select aria-label="Post topic" value={format} onChange={e=>setFormat(Number(e.target.value))}><option value="0">My Original</option><option value="1">Bookings</option><option value="2">My process</option></select>
   <p className="creator-caption">{text}</p>
   <button className="text-button" onClick={()=>void copy(text)}>Copy caption and link</button>
   <p>Adapt this to your experience. Keep the disclosure with the post and say it in your video.</p>
  </details>
 </>;
}
function Activity({report}:{report:CreatorReport}){
 return <section><h3>Referral activity</h3>
 {report.activity===null?<p>Live reporting is unavailable. Your invite code is confirmed.</p>:<>
 <p>Last 30 days · {report.clicks} clicks · {report.paidSignups} paid signups</p>
 {report.activity.length===0?<p>No recorded upgrades yet.</p>:<><p>Latest commissions</p><ul>{report.activity.map((row,i)=><li key={i}>
 <span>{plans[row.plan]}<small>{stages[row.status]}</small></span>
 <strong>{row.commissionCents===null?'Amount unavailable':usd.format(row.commissionCents/100)}</strong>
 </li>)}</ul></>}
 </>}
 <p>Receiz handles payouts. A 45-day hold applies. Only Paid marks a recorded payout. This report adds nothing to your Wallet.</p>
 </section>;
}
export function CreatorCircle({identity,invite,onClose}:{identity:OpenIdentity;invite?:string;onClose:()=>void}){
 const [report,setReport]=useState<CreatorReport>(),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [plansOpen,showPlans]=useState(false);
 const alive=useRef(false),working=useRef(false);
 const uid=identity.walletReceivingAddress?.()??'';
 const [selected,setSelected]=useState(()=>selectedInvite(uid));
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function submit(){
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
    const next=await getReport(identity);
    if(alive.current)setReport(next);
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
 return <div className="creator-panel">
 {invite?<><h2>Explore the plans</h2>
 <p>Using invite <strong>{invite}</strong> lets the referrer earn a commission on a qualifying paid plan. Your price stays the same. The invite applies to this account in this tab.</p>
 {unfinished?<><p>You already started a checkout. This invite leaves that checkout unchanged.</p>
 <button className="primary-button" onClick={()=>showPlans(true)}>Return to checkout</button></>:
 <button className="primary-button" disabled={busy} onClick={()=>selected===invite?showPlans(true):void submit()}>{busy?'Checking invite…':selected===invite?'See plans':'Use invite & see plans'}</button>}
 <button className="secondary-button" onClick={onClose}>Stay on the free plan</button></>:<>
 {!report&&<><h2>Share your work.<br/>Earn on introductions.</h2><p>Open or join Creator Circle free with this Receiz ID. Receiz creates your referral code and records eligible plan commissions. No subscription required.</p></>}
 {link&&<LinkKit link={link}/>}
 {report&&!link&&<p>{report.status==='active'?'Set up your public profile to share a profile invite.':'Your Receiz affiliate status is '+report.status+'. Sharing is unavailable.'}</p>}
 {report&&<Activity report={report}/>}
 <button disabled={busy} className={report?'secondary-button':'primary-button'} onClick={()=>void submit()}>{busy?'Checking with Receiz…':report?'Refresh activity':'Get my free link'}</button>
 </>}
 {message&&<p role="alert">{message}</p>}
 {selected&&!unfinished&&<p>Invite {selected} selected. <button className="text-button" onClick={()=>{forgetInvite(identity.walletReceivingAddress?.()??uid);setSelected(undefined);}}>Remove invite</button></p>}
 <a className="text-button" href="/creator-circle/">How it works & creator kit <ArrowUpRight size={14}/></a>
 </div>;
}
