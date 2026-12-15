import {useHeldAssetSources} from '../assets/useHeldAssetSources';
import {useHeldCurrencyReceipts} from '../assets/useHeldCurrencyReceipts';
import {formatUnits} from '../../core/money';
import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useMemo,useState,useSyncExternalStore} from 'react';
import {NeuronGlyph,touchNeuron} from './NeuronGlyph';
import {VisitorShare} from './VisitorShare';
import {TwinUpgradePanel} from './TwinUpgradePanel';
import './neurons.css';
import {dollars} from './neuron-pulse';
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
 const session=useMemo(()=>twinCreditsSession(identity),[identity]),state=useSyncExternalStore(session.subscribe,session.known,session.known);
 useEffect(()=>{if(active)void session.open(account);},[session,active,account]);
 const [locking,lock]=useState<{rate?:number}>();
 const order=useRef<HTMLDivElement>(null);
 const quote=state.funding?.quote;
 const [,refreshExpiry]=useState(0);
 useEffect(()=>{
   if(!active||!quote||state.fundingStarted)return;
   const remaining=Date.parse(quote.expiresAt)-Date.now();
   if(remaining<=0||remaining>2147483647)return;
   const timer=setTimeout(()=>refreshExpiry(n=>n+1),remaining);
   return ()=>clearTimeout(timer);
 },[active,quote,state.fundingStarted]);
 useLayoutEffect(()=>{
   if(active&&locking)order.current?.scrollIntoView?.({block:'start',behavior:'instant'});
 },[active,locking]);
 const [rate,setRate]=useState<number>();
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
 const amount=state.amountUsd??'25';
 const cents=/^\d{1,4}(?:\.\d{1,2})?$/.test(amount)?creditFundingCents(amount):'0';
 const valid=Number(cents)>=1000&&Number(cents)<=100000;
 const busy=state.pending||!!locking;
 const displayRate=locking?locking.rate:rate;
 const estimate=displayRate?Math.floor(Number(cents)*10000/displayRate):undefined;
 const review=async()=>{
   if(busy||!valid)return;
   lock({rate});
   try{await session.prepare(amount,rate);}finally{lock(undefined);}
 };
 const q=locking?undefined:quote;
 const expired=q&&Date.parse(q.expiresAt)<=Date.now();
 const error=state.error&&<p className="bank-messaging-error" role="alert">{state.error}</p>;
 const extra=q&&state.reserveEligible&&BigInt(q.cardShortfallUsdCents)>0n&&BigInt(q.cardShortfallUsdCents)<50n?50n-BigInt(q.cardShortfallUsdCents):0n;
 return <div className="bank-twin-upgrade bank-twin-credits bank-neurons">{!account&&<button className="bank-messaging-back" type="button" onClick={onBack}><ChevronLeft size={15}/>Back to conversation</button>}
  {state.settled?<><h3>Ready to keep going.</h3><p>Your top-up is confirmed.</p></>:!account&&<h3>Add Twin Neurons</h3>}
  {(state.balance||account)&&<div className="bank-credits-balance">
    <div>{state.balance?<><strong>{BigInt(state.balance.totalRemaining).toLocaleString()}</strong><span>Personal Neurons</span></>:<span>Your Neurons</span>}</div>
    {!state.settled&&!state.checkout&&!state.uncertain&&!state.fundingStarted&&<button type="button" className="bank-neuron-add"
      onPointerDown={touchNeuron} onClick={()=>document.getElementById("bank-neuron-funding")?.scrollIntoView({block:"center",behavior:"instant"})}>
      <NeuronGlyph/>Add Neurons
    </button>}
  </div>}
  {state.settled?<><button className="primary-button" type="button" onClick={onBack}>{account?'Return to account':'Continue your conversation'}<ArrowRight size={16}/></button><button className="bank-messaging-back" type="button" onClick={()=>{session.newTopUp();}}>Add another top-up</button></>:state.checkout?<ReceizCardCheckout checkout={state.checkout} purpose="credits" onCheck={()=>session.check()}/>:state.uncertain?<button className="primary-button" type="button" disabled={state.pending} onClick={()=>void session.retry()}>Check this same top-up<ArrowRight size={16}/></button>:state.fundingStarted?<button className="primary-button" type="button" disabled={state.pending} onClick={()=>void session.check()}>Check this top-up<ArrowRight size={16}/></button>:<><NeuronPrice active={active} onPool={setPool} onRate={setRate}/>
   {pool&&<section className="bank-neuron-market" aria-label="NEU market">
     <h3>{quantity!==undefined?formatUnits(quantity)+' NEU in Wallet':'NEU market'}</h3>
     <div className="bank-credits-amounts bank-neuron-actions">{(Object.keys(actions) as (keyof typeof actions)[]).map(key=><button key={key} type="button"
       disabled={state.pending||pool.paused&&(key==='buy'||key==='plan')} onClick={()=>choose(key)}>{actions[key]}</button>)}</div>
     <p className="small-copy">Sales return your share of the pool. Proceeds can be higher or lower than you paid.</p>
   </section>}
   {pool&&<h3>Top up Twin usage</h3>}
   <p className="bank-neuron-terms">For advanced Twin replies only. Top-ups stay personal and never expire.</p>
   <div id="bank-neuron-funding" className="bank-credits-amounts" aria-label="Top-up amount">{['10','25','50','100'].map(value=>{
     const selected=cents===creditFundingCents(value);
     const units=selected&&q?Number(q.credits):displayRate?Math.floor(Number(value)*1e6/displayRate):undefined;
     return <button type="button" key={value} disabled={busy} aria-pressed={selected} onClick={()=>session.select(value)}>
       ${value}{units!==undefined&&<small>{units.toLocaleString()}<span> Neurons</span></small>}
     </button>;
   })}</div>
   <label className="bank-neuron-amount">Amount · USD
     <input type="text" inputMode="decimal" aria-label="Top-up dollars" autoComplete="off" value={amount} disabled={busy}
       onChange={event=>{const value=event.target.value.replace(',','.');if(/^\d{0,4}(?:\.\d{0,2})?$/.test(value))session.select(value);}}/>
   </label>
   {locking&&<div ref={order} className="bank-money-review bank-neuron-order" role="status">
     <strong>{estimate?`About ${estimate.toLocaleString()} Neurons`:'Twin Neurons'}</strong>
     {displayRate&&<small>{dollars(displayRate)} each · Estimate</small>}
     <dl><dt>One-time purchase</dt><dd>{formatMoney(cents)}</dd></dl>
   </div>}
   {!locking&&!q&&<p className="small-copy">{valid?estimate?'About '+estimate.toLocaleString()+' Neurons for replies.':'For Twin replies.':'Enter $10 to $1,000.'} Review the locked price before paying.</p>}
   {q&&<div ref={order} className="bank-money-review bank-neuron-order" aria-live="polite">
     <strong>{BigInt(q.credits).toLocaleString()} Neurons</strong>
     {state.previewRate&&state.previewRate!==(q.neuronPriceMicros??10000)&&
       <small role="status">Rate updated from {dollars(state.previewRate)}.</small>}
     <small>Advanced replies start with Premium.</small>
     {q.neuronPriceMicros&&<small>{dollars(q.neuronPriceMicros)} each · Pulse {q.neuronPulse?.toLocaleString()}</small>}
     <dl>
       {state.reserveEligible&&q.bankContributionUsdCents!=='0'&&<>
         {(q.reserveContributionUsdCents??q.bankContributionUsdCents)!=='0'&&<><dt>From Reserve</dt><dd>{formatMoney(q.reserveContributionUsdCents??q.bankContributionUsdCents)}</dd></>}
         {q.settlementContributionUsdCents&&q.settlementContributionUsdCents!=='0'&&<><dt>From Settlement</dt><dd>{formatMoney(q.settlementContributionUsdCents)}</dd></>}
       </>}
       {(!state.reserveEligible||q.cardShortfallUsdCents!=='0')&&<><dt>Applied from card</dt><dd>{formatMoney(state.reserveEligible?q.cardShortfallUsdCents:q.amountUsdCents)}</dd></>}
       <dt>One-time purchase</dt><dd>{formatMoney(q.amountUsdCents)}</dd>
     </dl>
     {extra>0n&&<p>Your card will be charged $0.50, the card minimum. {formatMoney(String(extra))} stays in your Reserve after this top-up.</p>}
     <small>{expired?'Price expired. Refresh to review the latest rate.':'Price locked until '+new Date(q.expiresAt).toLocaleTimeString()}</small>
   </div>}
   {error}
   <button className="primary-button" type="button" disabled={busy||!valid}
     onClick={()=>void (!q||Date.parse(q.expiresAt)<=Date.now()?review():session.approve())}>
     {busy?'Locking price…':!q?'Buy Neurons':expired?'Refresh price':state.reserveEligible&&q.cardShortfallUsdCents==='0'?'Add Neurons from your balance':'Continue to secure payment'}<ArrowRight size={16}/>
   </button></>}
  {account&&!state.fundingStarted&&!state.uncertain&&!state.checkout&&!state.settled&&
    <VisitorShare identity={identity} share={state.share} unavailable={state.readError} retryRead={()=>void session.open(true)} onBalance={session.reflectBalance}/>}
  {account&&!state.fundingStarted&&!state.uncertain&&!state.checkout&&<button type="button" className="subtle-link" disabled={state.pending} onClick={()=>showPlans(true)}>Compare monthly plans</button>}
  {state.notice&&<p role="status">{state.notice}</p>}{(state.checkout||state.fundingStarted||state.uncertain||state.settled)&&error}
 </div>;
}
