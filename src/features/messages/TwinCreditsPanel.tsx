import {useHeldAssetSources} from '../assets/useHeldAssetSources';
import {useHeldCurrencyReceipts} from '../assets/useHeldCurrencyReceipts';
import {formatUnits} from '../../core/money';
import {lazy,Suspense,useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {NeuronGlyph,touchNeuron} from './NeuronGlyph';
import {VisitorShare} from './VisitorShare';
import {TwinUpgradePanel} from './TwinUpgradePanel';
import './neurons.css';
import {NeuronPrice,type NeuronPool} from './NeuronPrice';
import {ArrowRight,ChevronLeft} from 'lucide-react';
import type {OpenIdentity} from '../../receiz/native-identity';
import {twinCreditsSession} from '../../receiz/twin-credits-session';
import {creditFundingCents} from '../../receiz/twin-credit-funding';
import {formatMoney}from'../../core/money';
import {ReceizCardCheckout} from '../deposit/ReceizCardCheckout';
const Trade=lazy(()=>import('../assets/LiveOwnership').then(m=>({default:m.LiveOwnership})));
const actions={buy:'Buy',sell:'Sell',send:'Send',receive:'Receive',plan:'Move from plan',use:'Use for inference'} as const;
export function TwinCreditsPanel({identity,onBack,onFunded,account=false,active=true}:{account?:boolean;active?:boolean;identity:OpenIdentity;onBack():void;onFunded?():void}){
 const session=useMemo(()=>twinCreditsSession(identity),[identity]),state=useSyncExternalStore(session.subscribe,session.known,session.known),[amount,setAmount]=useState(()=>session.known().amountUsd??'25');
 useEffect(()=>{void session.balance().then(()=>session.prepare(amount));},[session]);
 useEffect(()=>{if(state.settled)onFunded?.();},[state.settled,onFunded]);
 const [pool,setPool]=useState<NeuronPool>();
 const {sources}=useHeldAssetSources(identity,active&&!!pool,0,identity.readHeldDeposits);
 const {receipts}=useHeldCurrencyReceipts(identity,active&&!!pool);
 const held=pool&&sources.find(s=>s.nativeAsset?.assetId===pool.assetId)?.nativeAsset;
 const accepted=pool&&receipts.reduce<(typeof receipts)[number]|undefined>((latest,r)=>
  r.assetAfter.id===pool.assetId&&(!latest||BigInt(r.kaiUPulse)>BigInt(latest.kaiUPulse))?r:latest,undefined);
 const quantity=accepted&&(!held||BigInt(accepted.kaiUPulse)>BigInt(held.sourceKaiUPulse))
  ?accepted.assetAfter.ownerQuantityMicro:held?.quantityMicro;
 const [action,choose]=useState<keyof typeof actions>();
 const [plans,showPlans]=useState(false);
 if(plans)return <TwinUpgradePanel identity={identity} initialReview backLabel="Back to Neurons" onBack={()=>showPlans(false)} onUpgraded={()=>{showPlans(false);void session.balance();}}/>;
 if(pool&&action)return <>
   <button className="bank-messaging-back" type="button" onClick={()=>{choose(undefined);void session.balance();}}><ChevronLeft size={15}/>Back to Neurons</button>
   {action==='receive'?<><h2>Receive NEU</h2><p>Senders can use your Receiz ID.</p><strong>{identity.binding.artifactOwnerReceizId}</strong></>:
    <Suspense fallback={<p>Opening {actions[action]}…</p>}><Trade key={pool.assetId+action} identity={identity} initialDigest={pool.assetId}
     nativeAssetId={pool.assetId} assetName="Neuron" mode={action==='plan'?'buy':action==='use'?'sell':action}
     twin={action==='plan'||action==='use'} publicCurrency={{symbol:'NEU',supplyMicro:String(BigInt(pool.units)*1000000n),
       priceUsdCentsPerUnit:'1',issueOnPurchase:true,issuerControls:true,preset:'currency'}}
     onRefresh={()=>{void session.balance();}}/></Suspense>}
 </>;
 const selectedAmount=state.amountUsd??amount;
 const q=state.funding?.quote,extra=q&&state.reserveEligible&&BigInt(q.cardShortfallUsdCents)>0n&&BigInt(q.cardShortfallUsdCents)<50n?50n-BigInt(q.cardShortfallUsdCents):0n;
 return <div className="bank-twin-upgrade bank-twin-credits bank-neurons">{!account&&<button className="bank-messaging-back" type="button" onClick={onBack}><ChevronLeft size={15}/>Back to conversation</button>}
  {state.settled?<><h3>Ready to keep going.</h3><p>Your top-up is confirmed.</p></>:!account&&<h3>Add Twin Neurons</h3>}
  {state.balance&&<p className="bank-credits-balance"><strong>{BigInt(state.balance.totalRemaining).toLocaleString()}</strong><span>personal Neurons</span><button type="button" className="subtle-link" onPointerDown={touchNeuron} onClick={()=>document.getElementById("bank-neuron-funding")?.scrollIntoView({block:"center"})}><NeuronGlyph/>Add Neurons</button></p>}
  {state.settled?<><button className="primary-button" type="button" onClick={onBack}>{account?'Return to account':'Continue your conversation'}<ArrowRight size={16}/></button><button className="bank-messaging-back" type="button" onClick={()=>{session.newTopUp();void session.prepare(amount);}}>Add another top-up</button></>:state.checkout?<ReceizCardCheckout checkout={state.checkout} purpose="credits" onCheck={()=>session.check()}/>:state.uncertain?<button className="primary-button" type="button" disabled={state.pending} onClick={()=>void session.retry()}>Check this same top-up<ArrowRight size={16}/></button>:state.fundingStarted?<button className="primary-button" type="button" disabled={state.pending} onClick={()=>void session.check()}>Check this top-up<ArrowRight size={16}/></button>:<><NeuronPrice active={active} onPool={setPool}/>
   {pool&&<section className="bank-neuron-market" aria-label="NEU market">
     <h3>{quantity!==undefined?formatUnits(quantity)+' NEU in Wallet':'NEU market'}</h3>
     <div className="bank-credits-amounts bank-neuron-actions">{(Object.keys(actions) as (keyof typeof actions)[]).map(key=><button key={key} type="button"
       disabled={state.pending||pool.paused&&(key==='buy'||key==='plan')} onClick={()=>choose(key)}>{actions[key]}</button>)}</div>
     <p className="small-copy">Sales return your share of the pool. Proceeds can be higher or lower than you paid.</p>
     <h3>Prepay Twin usage</h3>
   </section>}
   {pool&&<h3>Top up Twin usage</h3>}
   <div id="bank-neuron-funding" className="bank-credits-amounts" aria-label="Top-up amount">{['10','25','50','100'].map(value=><button type="button" key={value} disabled={state.pending} aria-pressed={creditFundingCents(selectedAmount)===creditFundingCents(value)} onClick={()=>{setAmount(value);void session.prepare(value);}}>${value}</button>)}</div>
   {q&&<div className="bank-money-review bank-neuron-order">
     <strong>{BigInt(q.credits).toLocaleString()} Neurons</strong>
     <p>For replies only · Never expires</p>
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
