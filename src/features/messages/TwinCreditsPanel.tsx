import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {NeuronGlyph,touchNeuron} from './NeuronGlyph';
import {VisitorShare} from './VisitorShare';
import {TwinUpgradePanel} from './TwinUpgradePanel';
import './neurons.css';
import {NeuronPrice} from './NeuronPrice';
import {ArrowRight,ChevronLeft} from 'lucide-react';
import type {OpenIdentity} from '../../receiz/native-identity';
import {twinCreditsSession} from '../../receiz/twin-credits-session';
import {creditFundingCents} from '../../receiz/twin-credit-funding';
import {formatMoney}from'../../core/money';
import {ReceizCardCheckout} from '../deposit/ReceizCardCheckout';
export function TwinCreditsPanel({identity,onBack,onFunded,account=false,active=true}:{account?:boolean;active?:boolean;identity:OpenIdentity;onBack():void;onFunded?():void}){
 const session=useMemo(()=>twinCreditsSession(identity),[identity]),state=useSyncExternalStore(session.subscribe,session.known,session.known),[amount,setAmount]=useState(()=>session.known().amountUsd??'25');
 useEffect(()=>{void session.balance().then(()=>session.prepare(amount));},[session]);
 useEffect(()=>{if(state.settled)onFunded?.();},[state.settled,onFunded]);
 const [plans,showPlans]=useState(false);
 if(plans)return <TwinUpgradePanel identity={identity} initialReview backLabel="Back to Neurons" onBack={()=>showPlans(false)} onUpgraded={()=>{showPlans(false);void session.balance();}}/>;
 const selectedAmount=state.amountUsd??amount;
 const q=state.funding?.quote,extra=q&&state.reserveEligible&&BigInt(q.cardShortfallUsdCents)>0n&&BigInt(q.cardShortfallUsdCents)<50n?50n-BigInt(q.cardShortfallUsdCents):0n;
 return <div className="bank-twin-upgrade bank-twin-credits bank-neurons">{!account&&<button className="bank-messaging-back" type="button" onClick={onBack}><ChevronLeft size={15}/>Back to conversation</button>}
  {state.settled?<><h3>Ready to keep going.</h3><p>Your top-up is confirmed.</p></>:!account&&<h3>Add Twin Neurons</h3>}
  {state.balance&&<p className="bank-credits-balance"><strong>{BigInt(state.balance.totalRemaining).toLocaleString()}</strong><span>personal Neurons</span><button type="button" className="subtle-link" onPointerDown={touchNeuron} onClick={()=>document.getElementById("bank-neuron-funding")?.scrollIntoView({block:"center"})}><NeuronGlyph/>Add Neurons</button></p>}
  {state.settled?<><button className="primary-button" type="button" onClick={onBack}>{account?'Return to account':'Continue your conversation'}<ArrowRight size={16}/></button><button className="bank-messaging-back" type="button" onClick={()=>{session.newTopUp();void session.prepare(amount);}}>Add another top-up</button></>:state.checkout?<ReceizCardCheckout checkout={state.checkout} purpose="credits" onCheck={()=>session.check()}/>:state.uncertain?<button className="primary-button" type="button" disabled={state.pending} onClick={()=>void session.retry()}>Check this same top-up<ArrowRight size={16}/></button>:state.fundingStarted?<button className="primary-button" type="button" disabled={state.pending} onClick={()=>void session.check()}>Check this top-up<ArrowRight size={16}/></button>:<><NeuronPrice active={active}/><div id="bank-neuron-funding" className="bank-credits-amounts" aria-label="Top-up amount">{['10','25','50','100'].map(value=><button type="button" key={value} disabled={state.pending} aria-pressed={creditFundingCents(selectedAmount)===creditFundingCents(value)} onClick={()=>{setAmount(value);void session.prepare(value);}}>${value}</button>)}</div>
   {q&&<div className="bank-money-review bank-neuron-order">
     <strong>{BigInt(q.credits).toLocaleString()} Neurons</strong>
     <p>Personal balance · Never expires</p>
     <small>Advanced replies start with Premium.</small>
     {q.neuronPriceMicros&&<small>${(q.neuronPriceMicros/1e6).toFixed(6)} each · Pulse {q.neuronPulse?.toLocaleString()}</small>}
     <dl>
       {state.reserveEligible&&q.bankContributionUsdCents!=='0'&&<>
         {(q.reserveContributionUsdCents??q.bankContributionUsdCents)!=='0'&&<><dt>From Reserve</dt><dd>{formatMoney(q.reserveContributionUsdCents??q.bankContributionUsdCents)}</dd></>}
         {q.settlementContributionUsdCents&&q.settlementContributionUsdCents!=='0'&&<><dt>From Settlement</dt><dd>{formatMoney(q.settlementContributionUsdCents)}</dd></>}
       </>}
       {(!state.reserveEligible||q.cardShortfallUsdCents!=='0')&&<><dt>Applied from card</dt><dd>{formatMoney(state.reserveEligible?q.cardShortfallUsdCents:q.amountUsdCents)}</dd></>}
       <dt>One-time purchase</dt><dd>{formatMoney(q.amountUsdCents)}</dd>
     </dl>
     {extra>0n&&<p>Your card will be charged $0.50, the card minimum. {formatMoney(String(extra))} stays in your Reserve after this top-up.</p>}
     <small>Price locked until {new Date(q.expiresAt).toLocaleTimeString()}</small>
   </div>}
   <button className="primary-button" type="button" disabled={state.pending||!q} onClick={()=>void (q&&Date.parse(q.expiresAt)<=Date.now()?session.prepare(amount):session.approve())}>{state.pending?'Checking funding…':q&&Date.parse(q.expiresAt)<=Date.now()?'Refresh funding quote':state.reserveEligible&&q?.cardShortfallUsdCents==='0'?'Add Neurons from your balance':'Continue to secure payment'}<ArrowRight size={16}/></button>{!q&&!state.pending&&<button className="secondary-button" type="button" onClick={()=>void session.prepare(amount)}>Check funding options</button>}</>}
  {account&&!state.pending&&!state.fundingStarted&&!state.uncertain&&!state.checkout&&!state.settled&&
    <VisitorShare identity={identity} onBalance={session.reflectBalance}/>}
  {account&&!state.fundingStarted&&!state.uncertain&&!state.checkout&&<button type="button" className="subtle-link" disabled={state.pending} onClick={()=>showPlans(true)}>Compare monthly plans</button>}
  {state.notice&&<p role="status">{state.notice}</p>}{state.error&&<p className="bank-messaging-error" role="alert">{state.error}</p>}
 </div>;
}
