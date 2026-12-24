import {selectedInvite,forgetInvite} from '../../receiz/creator-invite';
import { preparePaymentConnection } from '../../receiz/payment-connection';
import {EnterpriseContact} from './EnterpriseContact';
import {InlineOpening} from '../../components/InlineOpening';
import {useEffect,useLayoutEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {ArrowRight,ChevronLeft} from 'lucide-react';
import {BankMark} from '../../components/BankMark';
import {ReceizCardCheckout} from '../deposit/ReceizCardCheckout';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {TwinBillingInterval} from '../../receiz/twin-upgrade';
import {businessOffer} from '../../content/business-offer.mjs';
import type {BusinessStart} from './useBusinessEntry';
import './neurons.css';
import {twinUpgradeSession} from '../../receiz/twin-upgrade-session';

export function TwinUpgradePanel({identity,onUpgraded,onBack,backLabel="Back to conversation",initialReview=false,paymentLandingId,firstTask}:{identity:OpenIdentity;onUpgraded():void;onBack?():void;backLabel?:string;initialReview?:boolean;paymentLandingId?:string;firstTask?:BusinessStart}){
 const session=useMemo(()=>twinUpgradeSession(identity),[identity]);
 const {result,pending:busy,error,uncertain,notice}=useSyncExternalStore(session.subscribe,session.known,session.known);
 const [review,setReview]=useState(()=>initialReview||busy||uncertain||!!result),[interval,setInterval]=useState<TwinBillingInterval>('month');
 useEffect(()=>{if(result?.twinAccess)onUpgraded();},[result?.twinAccess,onUpgraded]);
 const reviewRegion=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{if(paymentLandingId&&review&&reviewRegion.current)reviewRegion.current.scrollTop=reviewRegion.current.scrollHeight;},[paymentLandingId,review]);
 const [chosen,choose]=useState<"premium"|"business"|"pro">("business");
 const uid=identity.walletReceivingAddress?.()??'';
 const [invite,setInvite]=useState(()=>selectedInvite(uid));
 const plan=result?.checkout?.plan??chosen;
 const premium=plan==="premium",automation=plan==="pro";
 const title=premium?"Premium":automation?"Automation":"Business";
 const price=premium?(interval==="month"?"$12/month":"$99/year"):automation?(interval==="month"?"$999/month":"$9,999/year"):businessOffer.prices[interval].label;
  if (review && !busy && !uncertain && !result) preparePaymentConnection();
 const target=plan==="business"?{}:{plan};
 const run=(check=false)=>session.run(check?{...target,action:'status',...(result?.checkout?{sessionId:result.checkout.sessionId}:{})}:{...target,action:'checkout',interval});
 const check=async()=>{await run(true);};
 if(result?.confirmedPlan==="premium"&&!result.twinAccess&&premium)return <div className="bank-twin-upgrade">{onBack&&<button type="button" className="bank-messaging-back" onClick={onBack}><ChevronLeft size={15}/>{backLabel}</button>}<h3>Premium is active</h3><p>Advanced Twin replies and Creator are ready. Business includes private financial tools.</p><button type="button" className="secondary-button" onClick={()=>choose("business")}>Explore Business</button></div>;
 if(result?.checkout)return <div className="bank-twin-upgrade">{onBack&&<button className="bank-messaging-back" type="button" onClick={onBack}><ChevronLeft size={15}/>{backLabel}</button>}<h3>Complete your upgrade.</h3><p>Your existing Receiz ID stays the same. Payment and plan confirmation are handled by Receiz.</p><ReceizCardCheckout checkout={result.checkout} purpose="upgrade" onCheck={check} onComplete={session.confirmCheckout}/>{busy&&<p role="status">Confirming your account…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p className="bank-messaging-error" role="alert">{error}</p>}</div>;
 return <div className="bank-twin-upgrade bank-neuron-plans" ref={reviewRegion}>{!review&&<div className="bank-twin-mark"><BankMark/></div>}{review?<><button className="bank-messaging-back" type="button" onClick={()=>onBack?onBack():setReview(false)}><ChevronLeft size={15}/>{onBack?backLabel:'Your agent'}</button>
 <div className="segmented" aria-label="Twin plans">
  {(["premium","business"] as const).map(p=><button type="button" key={p} className={plan===p?"active":""} aria-pressed={plan===p} disabled={busy||uncertain} onClick={()=>choose(p)}>{p==="premium"?"Premium":"Business"}</button>)}
 </div>
 <h3>{premium?"A Twin that remembers.":automation?"Keep follow-ups moving.":"Less financial admin."}</h3>
 <p>{premium?"Your Twin remembers earlier conversations on your profile and website. 600 monthly Neurons · 500 for you, 100 for visitors.":automation?"Connect outreach, introductions and follow-ups through APIs and webhooks. Start with 50,000 Neurons for you and 5,000 for visitors.":"See what came in and what went out. Prepare payment requests and client follow-ups. 7,600 Neurons each month, including 100 for visitors."}</p>
 {invite&&<p>Creator invite {invite} · The referrer earns on qualifying upgrades. <button type="button" className="text-button" disabled={busy||uncertain} onClick={()=>{forgetInvite(uid);setInvite(undefined);}}>Remove</button></p>}
 {firstTask&&<p className="bank-upgrade-first-task"><strong>{firstTask.title}</strong><br/>{firstTask.hint}</p>}<div className="bank-upgrade-plan"><strong>{title}</strong><span>{premium?"Advanced replies and Creator Intelligence":automation?"Everything in Business and 55,000 monthly Neurons.":"Everything in Premium plus Bankeiz financial tools and a larger monthly allowance."}</span><div className="bank-upgrade-price">{price}</div><div className="segmented"><button type="button" aria-pressed={interval==='month'} className={interval==='month'?'active':''} disabled={busy||uncertain} onClick={()=>setInterval('month')}>Monthly</button><button type="button" aria-pressed={interval==='year'} className={interval==='year'?'active':''} disabled={busy||uncertain} onClick={()=>setInterval('year')}>Yearly</button></div><p>{businessOffer.prices[interval].renewal} Review the total before paying. You can keep using your Twin in Messages without upgrading.</p></div>{result?.billingPortal?<><p>Your existing subscription is managed through Receiz billing, so a second subscription is not created.</p><a href={result.billingPortal} target="_blank" rel="noopener noreferrer" className="secondary-button">Manage existing plan<ArrowRight size={15}/></a><button type="button" className="secondary-button" disabled={busy} onClick={()=>void session.run({action:'billing'})}>Refresh billing access</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>void check()}>Check account access</button></>:uncertain?<button type="button" className="secondary-button" disabled={busy} onClick={()=>void check()}>Check account access</button>:<button className="primary-button" type="button" disabled={busy||!identity.upgradeTwin} onClick={()=>void run()}>{<>{premium?"Continue with Premium":automation?"Continue with Automation":"Continue to secure payment"}{busy&&<InlineOpening compact label="Preparing secure checkout"/>}</>}<ArrowRight size={16}/></button>}{!automation&&!result?.billingPortal&&<div className="bank-neuron-more"><button type="button" className="subtle-link" disabled={busy||uncertain} onClick={()=>{choose("pro");reviewRegion.current?.scrollIntoView?.({block:"start",behavior:"instant"});}}>Explore Automation</button><p>Outreach and workflows · $999/month or $9,999/year. 55,000 Neurons a month.</p></div>}{!busy&&!uncertain&&!result?.billingPortal&&<EnterpriseContact/>}{notice&&<p role="status">{notice}</p>}{error&&<p className="bank-messaging-error" role="alert">{error}</p>}</>:<><h3>Your agent.</h3><p>Understand the payments and records you choose, work through a cash-flow question and prepare the next request or follow-up.</p><button type="button" className="bank-upgrade-link" onClick={()=>setReview(true)}>Explore Business<ArrowRight size={15}/></button><p className="bank-upgrade-note">Your messages and calls are already included.</p></>}</div>;
}
