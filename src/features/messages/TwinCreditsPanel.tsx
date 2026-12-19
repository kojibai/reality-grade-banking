import { feedback } from '../../core/interaction-feedback';
import { preparePaymentConnection } from '../../receiz/payment-connection';
import {CurrencySend as Send} from '../assets/CurrencySend';
import {LiveOwnership as Trade} from '../assets/LiveOwnership';
import {assetPagePath,neuronAssetId,neuronListing} from '../../receiz/public-asset-page';
import {useDeviceOffline} from '../../core/useDeviceOffline';
import {peekPrivateHistory} from '../../receiz/private-history-restore';
import {useHeldAssetSources} from '../assets/useHeldAssetSources';
import {heldNeuronPosition,useHeldCurrencyReceipts} from '../assets/useHeldCurrencyReceipts';
import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useMemo,useState,useSyncExternalStore} from 'react';
import {NeuronGlyph,touchNeuron} from './NeuronGlyph';
import {VisitorShare} from './VisitorShare';
import './neurons.css';
import {dollars,knownNeuronPoint} from './neuron-pulse';
import {NeuronPrice,type NeuronPool} from './NeuronPrice';
import {ArrowRight,ChevronLeft} from 'lucide-react';
import type {OpenIdentity} from '../../receiz/native-identity';
import {twinCreditsSession} from '../../receiz/twin-credits-session';
import {creditFundingCents} from '../../receiz/twin-credit-funding';
import {formatMoney}from'../../core/money';
import {ReceizCardCheckout} from '../deposit/ReceizCardCheckout';
const TwinUpgradePanel=lazy(()=>import('./TwinUpgradePanel').then(m=>({default:m.TwinUpgradePanel})));

const actions={buy:'Buy',send:'Send',receive:'Receive',sell:'Sell',use:'Use for replies'} as const;
export function TwinCreditsPanel({identity,onBack,onReceive,onFunded,onRefresh=()=>{},account=false,active=true}:{account?:boolean;active?:boolean;identity:OpenIdentity;onBack():void;onReceive?():void;onFunded?():void;onRefresh?():void}){
 const session=useMemo(()=>twinCreditsSession(identity),[identity]),state=useSyncExternalStore(session.subscribe,session.known,session.known);
 const offline=useDeviceOffline(active);
 useEffect(()=>{if(active)void session.open(account,offline);},[session,active,account,offline]);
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
 const [rate,setRate]=useState<number|undefined>(()=>knownNeuronPoint()?.price);
 const confirmed=useRef<HTMLDivElement>(null);
 const notified=useRef(false);
 useLayoutEffect(()=>{
   if(!state.settled){notified.current=false;return;}
   if(!active||notified.current)return;
   notified.current=true;
   confirmed.current?.focus({preventScroll:true});
   confirmed.current?.scrollIntoView?.({block:'nearest',behavior:'instant'});
   onFunded?.();
 },[active,state.settled,onFunded]);
 useEffect(()=>()=>{if(notified.current)session.newTopUp();},[session,active]);
 const [observedPool,setPool]=useState<NeuronPool|undefined>(()=>knownNeuronPoint()?.pool);
 const pool=identity.operations&&observedPool?.assetId!==neuronAssetId?undefined:observedPool;
 const view=useHeldAssetSources(identity,active,0,identity.readHeldDeposits??null);
 const {receipts,ready}=useHeldCurrencyReceipts(identity,active);
 // Share the wallet's coalesced portfolio discovery. Received units arrive
 // through the same verified holding event as other connected currencies.
 useEffect(()=>{
   if(active&&!offline)void identity.refreshHeldCurrencyPositions?.().catch(()=>{ /* Keep the held position. */ });
 },[active,offline,identity]);
 const official=identity.operations?neuronAssetId:undefined;
 const position=useMemo(()=>heldNeuronPosition(view.sources,receipts,official??pool?.assetId),[view.sources,receipts,official,pool?.assetId]);
 const quantity=position?.quantity;
 const available=!!quantity&&quantity!=='0';
 const uid=identity.walletReceivingAddress?.()??identity.knownWallet?.()?.wallet.userId;
 const history=peekPrivateHistory(identity,uid??undefined)?.records;
 const purchases=useMemo(()=>{
   if(!history)return;
   const recent=[];
   for(const record of history){
     if(record.details?.ledgerEntryKind==='ai_credit_purchase')recent.push(record);
     if(recent.length===8)break;
   }
   return recent;
 },[history]);
 // A connected identity can open the same signed market order even before
 // the first live pulse arrives. Never change funding paths on a slow read.
 const marketId=official??pool?.assetId??position?.id;
 const walletUnits=BigInt(quantity??'0')/1000000n;
 const personal=BigInt(session.personalUnits()??'0');
 // During a move the new receipt may precede the refreshed allocation.
 // Never add the pre-move allowance to the post-move Wallet.
 const showWalletOnly=state.awaitingBalance||state.readError&&!state.balance;
 const total=walletUnits+(showWalletOnly?0n:personal);
 // The previous aggregate is a display only. Send and Sell below always use
 // the currently held position and eligible personal units independently.
 const previous=session.lastTotal();
 const walletReady=!view.busy&&!view.error&&ready&&(!identity.connectedCurrencyReceipts||identity.connectedCurrencyReceipts.known()!=null);
 const settledView=walletReady&&!!state.balance&&!state.awaitingBalance&&!state.readError;
 const usePrevious=previous!==undefined&&!settledView;
 const displayed=usePrevious?BigInt(previous):total;
 const balanceLabel=!usePrevious&&(showWalletOnly||!state.balance)?'NEU in Wallet':
   state.readError||state.awaitingBalance||usePrevious&&(!state.balance||offline||view.error)
     ?'Personal Neurons · last confirmed':'Personal Neurons';
 useEffect(()=>{
   if(active&&settledView)session.rememberTotal(total);
 },[active,settledView,total,session]);
 type Action=Exclude<keyof typeof actions,'receive'>;
 const [selection,select]=useState<{owner:OpenIdentity;action:Action;id?:string;position?:typeof position;opened:boolean}>();
 const current=selection?.owner===identity?selection:undefined;
 const action=current?.action;
 const eligible=pool?.paused||showWalletOnly?0n:personal;
 const canMove=!!marketId&&(available||eligible>0n);
 const choose=(next:Action)=>select({owner:identity,action:next,id:marketId,
   position:available?position:undefined,opened:next==='buy'||next==='use'||canMove});
 // A tap can precede the first owner observation. Open the selected editor
 // once, then keep its review or receipt mounted even after sending all units.
 useEffect(()=>{
   if(active&&current&&!current.opened&&canMove&&(!current.id||current.id===marketId)){
     select({...current,opened:true,id:marketId,position:available?position:undefined});
   }
 },[active,current,canMove,marketId,available,position]);
 const [plans,showPlans]=useState(false);
 const back=()=>{showPlans(false);select(undefined);};
 const backButton=<button className="bank-messaging-back" type="button" onClick={back}><ChevronLeft size={15}/>Back to Neurons</button>;
 if(plans)return <Suspense fallback={backButton}><TwinUpgradePanel identity={identity} initialReview backLabel="Back to Neurons" onBack={()=>showPlans(false)} onUpgraded={()=>{showPlans(false);void session.balance();}}/></Suspense>;
 const assetId=current?.id;
 const intent=action==='send'||action==='sell'?action:undefined;
 const unavailable=intent&&!current?.opened;
 if(current&&action&&assetId&&!unavailable)return <>
   {backButton}
   <Suspense fallback={<p>Opening {actions[action]}…</p>}>
     {action==='send'?<Send key={assetId} identity={identity}
       selected={current.position?.source??{neuronId:assetId,title:'Neuron'}}
       holding={available&&position?.id===assetId?position.source:null}
       prepaidUnits={eligible} sheetNavigation onRefresh={onRefresh} onBack={back}
       onPrepaid={()=>session.refreshAfterSettlement()}/>:
      <Trade key={assetId+action} identity={identity} initialDigest={assetId} heldView={view}
       neuronBalance={action==='sell'?{held:position?.id===assetId?walletUnits:0n,personal:eligible}:undefined}
       nativeAssetId={assetId} assetName="Neuron" mode={action==='use'?'sell':action}
       twin={action==='use'} publicCurrency={{symbol:'NEU',supplyMicro:current.position?.supplyMicro??String(BigInt(pool?.units??'0')*1000000n),
         priceUsdCentsPerUnit:'1',issueOnPurchase:true,issuerControls:true,preset:'currency'}}
       onRefresh={()=>{if(action==='use')session.refreshAfterSettlement();onRefresh();}}
       onPrepaid={()=>session.refreshAfterSettlement()}/>}
   </Suspense>
 </>;
 const marketReady=!!(identity.operations||pool)&&!quote&&!locking&&!state.fundingStarted;
 const add=()=>{
   if(marketReady)choose('buy');
   else document.getElementById('bank-neuron-funding')?.scrollIntoView({block:'center',behavior:'instant'});
 };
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
  if (active && q && !expired && !state.fundingStarted && q.cardShortfallUsdCents !== '0') preparePaymentConnection();
 const error=state.error&&<p className="bank-messaging-error" role="alert">{state.error}</p>;
 const extra=q&&state.reserveEligible&&BigInt(q.cardShortfallUsdCents)>0n&&BigInt(q.cardShortfallUsdCents)<50n?50n-BigInt(q.cardShortfallUsdCents):0n;
 return <div className="bank-twin-upgrade bank-twin-credits bank-neurons">{!account&&<button className="bank-messaging-back" type="button" onClick={()=>{session.newTopUp();onBack();}}><ChevronLeft size={15}/>Back to conversation</button>}
  {state.settled?<div className="bank-neuron-confirmed" ref={confirmed} role="status" tabIndex={-1}>
   <NeuronGlyph/><h3>Ready to keep going.</h3>
   {quote&&<strong>+{BigInt(quote.credits).toLocaleString()} Neurons</strong>}
   <p>{quote?formatMoney(quote.amountUsdCents)+' paid · ':''}Added to your balance.</p>
   {quote?.neuronPriceMicros&&<small>{dollars(quote.neuronPriceMicros)} each · Pulse {quote.neuronPulse?.toLocaleString()}</small>}
   <p>View receipt in Ledger → My history → Currencies.</p>
  </div>:!account&&!state.balance&&<h3>Add Neurons</h3>}
  {(usePrevious||state.balance||available||(account||marketReady)&&!state.settled)&&<div className="bank-credits-balance">
    <div>{usePrevious||state.balance||available?<><strong>{displayed.toLocaleString()}</strong><span>{balanceLabel}</span></>:<span>Your Neurons</span>}</div>
    {!state.settled&&!state.checkout&&!state.uncertain&&!state.fundingStarted&&<button type="button" className="bank-neuron-add"
      onPointerDown={touchNeuron} disabled={busy||marketReady&&pool?.paused} onClick={add}>
      <NeuronGlyph/>Add Neurons
    </button>}
  </div>}
  {state.settled?<><button className="primary-button" type="button" onClick={()=>{session.newTopUp();onBack();}}>{account?'Done':'Continue your conversation'}<ArrowRight size={16}/></button><button className="bank-messaging-back" type="button" onClick={()=>{session.newTopUp();}}>Add another top-up</button></>:state.fundingStarted&&state.pending&&!state.checkout?<><div className="bank-neuron-confirmed" role="status"><NeuronGlyph/><strong>{q&&BigInt(q.credits).toLocaleString()} Neurons</strong><p>{q?.cardShortfallUsdCents==='0'?'Confirming your top-up…':'Preparing secure payment…'}</p></div>
    {active && q && state.reserveEligible && q.bankContributionUsdCents !== '0' && q.cardShortfallUsdCents !== '0' &&
      <ReceizCardCheckout key="topup" checkout={null} purpose="credits" onCheck={()=>session.check()}/>}</>:state.checkout?<><ReceizCardCheckout key="topup" checkout={state.checkout} purpose="credits" onCheck={()=>session.check()}/></>:state.uncertain?<button className="primary-button" type="button" disabled={state.pending} onClick={()=>void session.retry()}>Check this same top-up<ArrowRight size={16}/></button>:state.fundingStarted?<button className="primary-button" type="button" disabled={state.pending} onClick={()=>void session.check()}>Check this top-up<ArrowRight size={16}/></button>:<>
   <section className="bank-neuron-market" aria-label="NEU market">
     <div className="bank-credits-amounts bank-neuron-actions">{(Object.keys(actions) as (keyof typeof actions)[]).map(key=>{
       if(key==='receive')return onReceive?<button key={key} type="button" disabled={busy} onClick={()=>{feedback('receive');onReceive();}}>{actions[key]}</button>:null;
       if(key==='buy'||key==='use'&&(!pool||!available))return null;
       return <button key={key} type="button" disabled={busy} onClick={()=>{
         choose(key);
       }}>{actions[key]}</button>;
     })}</div>
     {unavailable&&<p role="status" className="small-copy">{!ready||view.busy?'Checking your Wallet…':
       !pool?'No NEU confirmed in Wallet. Reconnect to verify your prepaid Neurons.':
       pool.paused?'New purchases and prepaid issuance are paused.':
       'You need NEU in your Wallet to '+intent+'. Buy or receive NEU first.'}</p>}
     {marketReady&&<p className="small-copy">Buy NEU at the Market price. Send it, sell it or use it for Twin replies.</p>}
   </section>
   <NeuronPrice active={active} assetId={official} onPool={setPool} onRate={setRate}/>
   {!!purchases?.length&&<details className="bank-neuron-activity"><summary>Purchase history</summary>
     {purchases.map(row=>{
       const q=row.details?.neuronPurchase;
       const detail=q&&typeof q==='object'&&!Array.isArray(q)?q:undefined;
       return <div key={row.id}>
         <strong>{detail?BigInt(String(detail.credits)).toLocaleString()+' Neurons':'Neurons'} · {row.amountUsdCents&&formatMoney(row.amountUsdCents)}</strong>
         {detail&&<small>{dollars(Number(detail.neuronPriceMicros))} each{detail.neuronPulse?' · Pulse '+Number(detail.neuronPulse).toLocaleString():''}</small>}
         <small>{row.time&&new Date(row.time).toLocaleString()} · {row.sourceId.slice(-8)}</small>
       </div>;
     })}
     <small>See Ledger → My history → Currencies for all purchases.</small>
   </details>}
   {marketReady?<a className="subtle-link" href={assetPagePath(neuronListing)}>View NEU on Market</a>:<>
   <p className="bank-neuron-terms">Top-ups fund advanced Twin replies and never expire.</p>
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
     <strong>{estimate?`About ${estimate.toLocaleString()} Neurons`:'Neurons'}</strong>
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
   </button></>}</>}
  {account&&!state.settled&&!state.fundingStarted&&!state.uncertain&&!state.checkout&&
    <VisitorShare identity={identity} share={state.share} unavailable={state.readError} retryRead={()=>void session.open(true)} onBalance={session.reflectBalance}/>}
  {account&&!state.settled&&!state.fundingStarted&&!state.uncertain&&!state.checkout&&<button type="button" className="subtle-link" disabled={state.pending} onClick={()=>showPlans(true)}>Compare monthly plans</button>}
  {!state.settled&&state.notice&&<p role="status">{state.notice}</p>}{(state.checkout||state.fundingStarted||state.uncertain||state.settled)&&error}
 </div>;
}
