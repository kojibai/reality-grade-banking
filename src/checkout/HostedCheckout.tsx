import {readProviderMode,chooseMerchantRail,type ProviderMode} from '../receiz/merchant-checkout';
import { beginFeedback } from '../core/interaction-feedback';
import { preparePaymentConnection } from '../receiz/payment-connection';
import type {CounterProductOrder} from '../receiz/counter/product-checkout';
import {profileUsernameLabel} from '../receiz/account-name';
import './checkout.css';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Banknote,LockKeyhole,ShieldCheck} from 'lucide-react';
import {BankMark} from '../components/BankMark';
import {ProfileAvatar} from '../components/ProfileAvatar';
import {UnfinishedCheckouts} from '../components/UnfinishedCheckouts';
import type {CardDepositStatus} from '../receiz/card-deposit';
import {fetchRecipientPortrait,retainedRecipientPortrait,retainRecipientPortrait} from '../receiz/recipient-portrait';
import {AmountInput} from '../components/AmountInput';
import {formatMoney} from '../core/money';
import type {CheckoutRequest,CheckoutReturn} from '../receiz/checkout-request';
import {OriginalDownload} from './OriginalDownload';
import {publicCounterRequestStatus} from '../receiz/counter/status';
import {buildFixedSaleUrl,createFixedSale,type FixedSaleFields} from '../receiz/fixed-checkout';
const sameSale=(a?:FixedSaleFields,b?:FixedSaleFields)=>a===undefined?b===undefined:b!==undefined&&a.saleId===b.saleId&&a.recipientUserId===b.recipientUserId&&a.username===b.username&&a.amountUsdCents===b.amountUsdCents&&a.currency===b.currency&&a.schema===b.schema&&a.originalId===b.originalId&&a.originalSha256===b.originalSha256;
import {emptyCheckoutSnapshot,type CheckoutSnapshot,type CheckoutReceipt as Receipt} from '../receiz/checkout-state';
import type {OpenIdentity} from '../receiz/native-identity';
import type {HostedCheckoutController} from '../receiz/hosted-checkout';
import type {CheckoutIdentitySession} from './checkout-identity';
import {CheckoutIdentity} from './CheckoutIdentity';
import {CheckoutReceipt} from './CheckoutReceipt';
const Notes=lazy(()=>import('./CheckoutNotes').then(module=>({default:module.CheckoutNotes})));
const Card=lazy(()=>import('../features/deposit/ReceizCardCheckout').then(module=>({default:module.ReceizCardCheckout})));
const money=(value:string)=>{const match=/^(0|[1-9]\d{0,15})(?:\.(\d{1,2}))?$/.exec(value);if(!match)throw Error('Enter a dollar amount with up to two decimal places.');const cents=BigInt(match[1])*100n+BigInt((match[2]??'').padEnd(2,'0'));if(cents<=0n)throw Error('Enter an amount greater than zero.');return cents.toString();};
type IdentitySession=CheckoutIdentitySession;
/** Wallet and card share one outline; the overlapping edges stay transparent. */
function BalanceCardIcon({size=26}:{size?:number}){
 return <svg className="checkout-balance-card-icon" width={size*36/28} height={size} viewBox="0 0 36 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
  <path d="M23 11V9a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h10"/>
  <path d="M3 7V5.5a2 2 0 0 1 1.7-2l13-1.8A2 2 0 0 1 20 3.7V6"/>
  <rect x="15" y="11" width="19" height="14" rx="2.5"/>
  <path d="M15 16h19m-15 5h4"/>
 </svg>;
}

export function HostedCheckout({request,identitySession,returnContext,onPaid,embeddedOriginalPriceCents,product,initialCounterStatus,providerMode}:{providerMode?:ProviderMode;request:CheckoutRequest;identitySession:IdentitySession;returnContext?:CheckoutReturn;onPaid?(receipt:Receipt):void;embeddedOriginalPriceCents?:number;product?:CounterProductOrder['terms'];initialCounterStatus?:CounterProductOrder['status']}){
 const [identity,setIdentity]=useState<OpenIdentity|null>(null),[controller,setController]=useState<HostedCheckoutController|null>(null),[snapshot,setSnapshot]=useState<CheckoutSnapshot>(emptyCheckoutSnapshot),[amount,setAmount]=useState(request.amount??''),[method,setMethod]=useState<'balance'|'note'|'card'>('balance'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[entryError,setEntryError]=useState(false),[engaged,setEngaged]=useState(Boolean(returnContext)),[backView,setBackView]=useState(false),[returnedReceipt,setReturnedReceipt]=useState<Receipt|null>(null),[returnBlocked,setReturnBlocked]=useState(false),[returnedStatus,setReturnedStatus]=useState<string|null>(null);
 const[counterStatus,setCounterStatus]=useState<'open'|'paid'|'cancelled'|'legacy'|null>(initialCounterStatus??null),[counterStatusError,setCounterStatusError]=useState('');const counterStatusFlight=useRef<Promise<'open'|'paid'|'cancelled'|'legacy'>|null>(null);
 const [rail,setRail]=useState<ProviderMode>(request.counter?providerMode??'bank':'bank');
 const selectedRail=useRef(rail);
 const readCounterStatus=()=>counterStatusFlight.current??=(async()=>{return publicCounterRequestStatus(await createFixedSale(request.fixedSale!),value=>{
   if(active.current){selectedRail.current=readProviderMode(value);setRail(selectedRail.current)}
  });})();
 const [restoredSale,setRestoredSale]=useState<FixedSaleFields|undefined>(undefined),fixedSale=restoredSale??request.fixedSale;
 const originalId=request.originalId??fixedSale?.originalId;
 const embeddedOriginal=originalId!==undefined&&embeddedOriginalPriceCents!==undefined;
 const CheckoutSurface=embeddedOriginal?'section':'main';
 const directCard=Boolean(embeddedOriginal&&identity?.freshAccount&&fixedSale&&BigInt(fixedSale.amountUsdCents)>=50n);
 const [originalPaid,setOriginalPaid]=useState(false),[offerError,setOfferError]=useState('');
 const [cardObservation,setCardObservation]=useState<{sessionId:string;status:CardDepositStatus['status']}|null>(null);
 const [portrait,setPortrait]=useState(()=>retainedRecipientPortrait(request.username));
 useEffect(()=>{if(embeddedOriginal)return;const held=retainedRecipientPortrait(request.username);setPortrait(held);if(held)return;const abort=new AbortController();void fetchRecipientPortrait(request.username,abort.signal).then(value=>{if(!abort.signal.aborted)setPortrait(value);}).catch(()=>{});return()=>abort.abort();},[embeddedOriginal,request.username]);
 const owner=useRef<OpenIdentity|null>(null),active=useRef(true),remove=useRef<(()=>void)|null>(null),running=useRef(false);
 async function adopt(next:OpenIdentity){
  if(!active.current)return;owner.current=next;remove.current?.();setIdentity(next);setController(null);setCardObservation(null);setReturnedReceipt(null);setOriginalPaid(false);setOfferError('');setEntryError(false);setError('');
  // Inspection publishes a pending snapshot before it resolves. Initialize
  // this owner's Counter view now, so a later result never undoes a tap
  // on "Check my saved payment" while the receipt is being recovered.
  if(request.counter)setEngaged(Boolean(returnContext));
  if(request.originalId){setRestoredSale(undefined);setSnapshot(emptyCheckoutSnapshot());setEngaged(Boolean(returnContext));setBackView(false);setMethod('balance');}
  if(!next.hostedCheckout)throw Error('Checkout could not be opened.');const api=await next.hostedCheckout();if(!active.current||owner.current!==next)return;
  remove.current=api.subscribe(()=>{if(active.current&&owner.current===next)setSnapshot(api.snapshot());});setController(api);await api.ready;if(!active.current||owner.current!==next)return;
  let selectedSale=request.fixedSale;
  if(returnContext){const result=await api.inspectReturn(returnContext.checkoutId,returnContext.sessionId);if(!active.current||owner.current!==next)return;
   if(!result.matched||result.username!==request.username){setReturnBlocked(true);return;}
   if(result.fixedSale){const{digest:_,...fields}=result.fixedSale;selectedSale=fields;setRestoredSale(fields);}
   if(result.status==='not-sent'||result.checkoutId!==api.snapshot().approval?.checkoutId&&!result.receipt){setReturnedStatus(result.status??'unknown');return;}
   if(result.receipt){setReturnedReceipt(result.receipt);setEngaged(true);return true;}
  }
  if(request.originalId){
   const held=await api.inspectOriginal(request.originalId,request.username);
   if(!active.current||owner.current!==next)return;
   if(held){
    const {digest:_,...fields}=held.sale;
    selectedSale=fields;setRestoredSale(fields);
    if(held.receipt){setReturnedReceipt(held.receipt);setEngaged(true);return;}
   }else{
    try{
     if(!next.originalPurchase)throw Error('ORIGINAL_PURCHASE_ACCOUNT_REQUIRED');
     const offer=await next.originalPurchase.quote(request.originalId,request.username);
     if(!active.current||owner.current!==next)return;
     if(offer.paid){setOriginalPaid(true);return;}
     selectedSale=offer.terms;setRestoredSale(offer.terms);
    }catch{
     if(active.current&&owner.current===next)setOfferError('This Original is unavailable for purchase. No payment was sent.');
     return;
    }
   }
  }
  // Original entry already checked its local history and the seller quote also reports paid purchases.
  if(selectedSale&&!request.originalId){const receipt=await api.inspectFixedSale(selectedSale);if(!active.current||owner.current!==next)return;if(receipt){setReturnedReceipt(receipt);setEngaged(true);return true;}}
  const state=api.snapshot();setSnapshot(state);const pending=state.approvalHistory.length>0&&!['paid','not-sent'].includes(state.phase);
  if((pending||Boolean(request.originalId)&&state.phase==='reviewed')&&state.approval?.recipient.username===request.username&&sameSale(state.approval.fixedSale,selectedSale)){
   if(!request.counter||state.phase==='reviewed')setEngaged(Boolean(returnContext)||state.phase==='reviewed');
   setMethod(state.approval.method==='note'||embeddedOriginal&&state.approval.method==='card'?state.approval.method:'balance');setAmount(`${BigInt(state.approval.amountUsdCents)/100n}.${String(BigInt(state.approval.amountUsdCents)%100n).padStart(2,'0')}`);}
 }
 async function openProductCheckout(isCurrent:()=>boolean){
  const held=await identitySession.restore?.();
  if(!isCurrent())return;
  if(held&&await adopt(held))return;
  if(!isCurrent())return;
  let status;
  try{status=initialCounterStatus??await readCounterStatus();}
  catch(cause){
   counterStatusFlight.current=null;
   if(isCurrent())setCounterStatusError((cause as Error).message);
   return;
  }
  if(!isCurrent())return;
  setCounterStatus(status);setCounterStatusError('');
  if(!held&&status==='open'&&selectedRail.current!=='provider'){
   const next=await identitySession.open();
   if(isCurrent())await adopt(next);
  }
 }
 useEffect(()=>{
  let current=true;active.current=true;
  void(async()=>{
   if(product){await openProductCheckout(()=>current);return;}
   let canOpen=!request.counter;
   if(request.counter){
    try{const status=await readCounterStatus();if(!current)return;setCounterStatus(status);canOpen=status==='open'&&selectedRail.current!=='provider';}
    catch(cause){if(current)setCounterStatusError((cause as Error).message);}
   }
   if(!current)return;
   const next=canOpen?await identitySession.open():await identitySession.restore?.();
   if(current&&next)await adopt(next);
  })().catch(()=>{
   if(current&&active.current){setEntryError(true);setError('Your saved account could not be opened. Retry or use your original Identity Record.');}
  });
  return()=>{current=false;active.current=false;owner.current=null;remove.current?.();if(!embeddedOriginal)identitySession.close();};
 },[identitySession,embeddedOriginal]);
 async function act(work:()=>Promise<unknown>){if(running.current)return;const selected=owner.current;running.current=true;setBusy(true);setError('');try{await work();}catch(cause){if(active.current&&owner.current===selected)setError(controller?.snapshot().error??(cause instanceof Error&&!/^[A-Z_]+$/.test(cause.message)?cause.message:'Your payment could not be completed. Check the saved result to continue.'));}finally{if(active.current){running.current=false;setBusy(false);}}}
 const saved=snapshot.approval,shown=engaged&&!backView&&(!saved||saved.recipient.username===request.username&&sameSale(saved.fixedSale,fixedSale)),paid=returnedReceipt||(shown&&snapshot.phase==='paid'&&snapshot.receipt),reviewed=shown&&snapshot.phase==='reviewed'&&saved,submitted=shown&&['funding','submitting','confirming','attention-required'].includes(snapshot.phase)&&snapshot.approvalHistory.length>0;
 useEffect(()=>{if(saved?.recipient.avatarUrl){const value=retainRecipientPortrait(saved.recipient.username,saved.recipient.avatarUrl);if(value.username===request.username)setPortrait(value);}},[saved?.recipient.username,saved?.recipient.avatarUrl,request.username]);
 const outcome=snapshot.walletOutcome,funding=outcome?.status==='funding'?outcome:null;
 const pending=snapshot.approvalHistory.length>0&&!['paid','not-sent'].includes(snapshot.phase),sameRecipient=saved?.recipient.username===request.username&&sameSale(saved.fixedSale,fixedSale);
 const approvedHere=useRef<{nonce:string;confirm:()=>void}|null>(null);
 const paidCallback=useRef(onPaid);paidCallback.current=onPaid;const notifiedPaid=useRef<string|null>(null);
 useEffect(()=>{if(paid&&notifiedPaid.current!==paid.clientNonce){notifiedPaid.current=paid.clientNonce;if(!returnedReceipt&&approvedHere.current?.nonce===paid.clientNonce)approvedHere.current.confirm();paidCallback.current?.(paid);}},[paid]);
 const originalCheckout=saved?.fixedSale?buildFixedSaleUrl(saved.fixedSale):'/pay/'+saved?.recipient.username+'/';
 const cardStatus=cardObservation?.sessionId===funding?.checkout?.sessionId?cardObservation?.status:null,cardForm=['credited','settling'].includes(cardStatus??'')?null:funding?.checkout;
  if (reviewed && saved && saved.cardAmountUsdCents !== '0') preparePaymentConnection();
 // Start the empty frame during an approved card request, never on a
 // public visit, a balance-only payment or an unapproved review.
 const preparingCard=busy&&submitted&&saved&&saved.cardAmountUsdCents!=='0'&&
  (snapshot.phase==='submitting'||snapshot.phase==='funding')&&!snapshot.walletOutcome;
 async function cancelUnfinished(){
  if(!identity?.cancelCardDeposit||!funding?.checkout||!controller)return;
  const originalId=saved!.checkoutId,selected=identity,result=await identity.cancelCardDeposit(funding.checkout);
  if(!active.current||owner.current!==selected||controller.snapshot().approval?.checkoutId!==originalId)return;setCardObservation({sessionId:funding.checkout.sessionId,status:result.status});
  if(result.status==='expired'||result.status==='unpaid'){if(await controller.back(originalId)){setBackView(true);setCardObservation(null);}}
  else setError(result.status==='credited'?'This card payment already completed. Resume to confirm your original payment.':result.status==='settling'?'This payment is processing. Its original checkout remains saved.':'This checkout is still open. Try cancelling again.');
 }
 useEffect(()=>{
  if(!controller)return;let checking=false;
  const confirmed=()=>{const state=controller.snapshot();if(state.approval?.recipient.username!==request.username||!sameSale(state.approval?.fixedSale,fixedSale)||checking||running.current||state.phase!=='funding'||state.walletOutcome||!state.notes.some(note=>note.status==='received'))return;
   checking=true;void controller.check(state.approval!.checkoutId).catch(()=>{}).finally(()=>{checking=false;});};
  addEventListener('bankeiz:note-history-recorded',confirmed);return()=>removeEventListener('bankeiz:note-history-recorded',confirmed);
 },[controller,request.username,fixedSale]);
 const totalFunding=saved?BigInt(saved.cardAmountUsdCents)+BigInt(saved.balanceContributionUsdCents)+BigInt(saved.noteAmountUsdCents??'0'):0n,cardRemainder=saved?totalFunding-BigInt(saved.amountUsdCents)-BigInt(saved.noteSurplusUsdCents??'0'):0n;
 const heading=saved?.recipient.username??request.username;
 const external=request.counter&&fixedSale&&rail!=='bank'&&counterStatus==='open'&&!paid&&!pending&&!reviewed&&!submitted?
  <button type="button" disabled={busy} className={rail==='both'?'secondary-button':'primary-button'} onClick={()=>void act(async()=>{
    const destination=await chooseMerchantRail(fixedSale,'stripe');
    if(!active.current)return;
    if(destination==='closed'){location.reload();return}
    if(destination)location.assign(destination);
  })}>Pay {formatMoney(fixedSale.amountUsdCents)} with Stripe</button>:null;
 if(rail==='provider'&&request.counter&&fixedSale&&!paid&&!pending&&counterStatus==='open')return <main className="checkout-shell"><section className="checkout-card">
 <BankMark/><p>Payment to @{request.username}</p><h1>{formatMoney(fixedSale.amountUsdCents)}</h1>
 <p>{product?.name} · Order {fixedSale.saleId}</p>{external}{error&&<p role="alert">{error}</p>}</section></main>;
 if(originalPaid&&originalId)return <CheckoutSurface className={embeddedOriginal?"checkout-card checkout-card--original-sheet":"checkout-opening"}><p>Bankeiz · Original purchase</p><h1>Original unlocked.</h1><OriginalDownload identity={identity} originalId={originalId}/></CheckoutSurface>;
 if(request.counter&&!paid&&(counterStatus==='cancelled'||counterStatus==='paid'||counterStatus==='legacy'||!product&&counterStatusError))return <main className="checkout-opening"><p>Bankeiz · Saved checkout</p><h1>{counterStatus==='cancelled'?'This checkout was cancelled.':counterStatus==='paid'?'This checkout is already paid.':'This checkout is unavailable.'}</h1><p>{counterStatusError||'Ask the business for a new checkout. No payment was submitted by opening this link.'}</p>{controller&&sameRecipient&&pending&&<button className="primary-button" disabled={busy} onClick={()=>{setEngaged(true);void act(()=>controller.check(saved!.checkoutId));}}>{busy?'Checking saved payment…':'Check my saved payment'}</button>}{error&&<p role="alert">{error}</p>}<a href={'/'+request.username+'/'}>Return to their profile</a></main>;
 if(returnedStatus)return <main className="checkout-opening"><p>Bankeiz · Original payment</p><h1>{returnedStatus==='not-sent'?'This payment was not sent.':'Open the original payment to continue.'}</h1><p>This return belongs to an earlier payment. Your current payment has not been changed.</p><a href={'/pay/'+request.username+'/'}>Return to checkout</a></main>;
 if(returnBlocked)return <main className="checkout-opening"><p>Bankeiz · Secure payment</p><h1>This return does not match a saved payment.</h1><p>Open your original payment link to check its retained result. No payment was submitted by this return.</p><a href={'/pay/'+request.username+'/'}>Open original checkout</a></main>;
 return <div className={embeddedOriginal?undefined:"checkout-shell"}>{!embeddedOriginal&&<header className="checkout-header"><a href="/" aria-label="Bankeiz home" className="checkout-logo"><BankMark/></a><span><LockKeyhole size={13}/>Secure payment</span></header>}<CheckoutSurface className={embeddedOriginal?"checkout-card checkout-card--original-sheet":"checkout-card"} aria-busy={busy}>
 {paid?<CheckoutReceipt receipt={paid} identity={identity} product={product} autoDownloadOriginal={embeddedOriginal&&!returnedReceipt} onAgain={()=>void act(async()=>{await controller!.back(paid.checkoutId);setReturnedReceipt(null);setEngaged(false);setBackView(false);})}/>:<>{!embeddedOriginal&&<header className="checkout-recipient"><ProfileAvatar name={shown?heading:request.username} src={(shown?saved?.recipient.avatarUrl:null)??(portrait?.username===(shown?heading:request.username)?portrait.avatarUrl:null)}/><span className="checkout-eyebrow">You're paying</span><h1>@{profileUsernameLabel(shown?heading:request.username)}</h1><p>{originalId?'Purchase the Original':'Directly. Simply. Yours.'}</p></header>}
 {reviewed?<section className="checkout-review"><p className="checkout-eyebrow">Review payment</p><strong className="checkout-review-amount">{formatMoney(saved.amountUsdCents)}</strong><dl><div><dt>To</dt><dd>@{profileUsernameLabel(saved.recipient.username)}</dd></div>{saved.fixedSale&&<div><dt>{product?'Order reference':'Checkout reference'}</dt><dd><code>{saved.fixedSale.saleId}</code></dd></div>}<div><dt>Pay with</dt><dd>{saved.method==='note'?'Note':saved.cardAmountUsdCents==='0'?'Balance':saved.balanceContributionUsdCents==='0'?'Card':'Balance + card'}</dd></div>{saved.noteAmountUsdCents&&saved.noteAmountUsdCents!=='0'&&<div><dt>Selected Notes</dt><dd>{formatMoney(saved.noteAmountUsdCents)}</dd></div>}{saved.balanceContributionUsdCents!=='0'&&<div><dt>From balance</dt><dd>{formatMoney(saved.balanceContributionUsdCents)}</dd></div>}{saved.cardAmountUsdCents!=='0'&&<div><dt>Card payment</dt><dd>{formatMoney(saved.cardAmountUsdCents)}</dd></div>}</dl>{saved.method==='note'&&<p className="checkout-caption">Your selected Notes are deposited under their existing ownership rules, then this payment continues. Any shortfall is shown before a card charge.</p>}{cardRemainder>0n&&<p className="checkout-caption">The card minimum applies. {formatMoney(cardRemainder.toString())} stays in your balance.</p>}<>{saved.noteSurplusUsdCents&&saved.noteSurplusUsdCents!=='0'&&<p className="checkout-caption">{formatMoney(saved.noteSurplusUsdCents)} of Note value stays in your balance after payment.</p>}{saved.method==='note'&&<details className="checkout-add-note"><summary>Add another Note</summary><Suspense fallback={<p className="checkout-caption">Opening Notes…</p>}><Notes notes={snapshot.notes} busy={busy} onChoose={file=>void act(()=>controller!.inspectNote(file))}/></Suspense></details>}</><button className="primary-button" disabled={busy} onClick={()=>void act(()=>{
   approvedHere.current={nonce:saved.clientNonce,confirm:beginFeedback('approve','settled')};
   if(request.counter&&rail==='both'&&fixedSale){
    return chooseMerchantRail(fixedSale,'bank').then(()=>{if(active.current&&controller) return controller.approve(saved.digest)});
   }
   return controller!.approve(saved.digest);
  })}>Pay {formatMoney(saved.amountUsdCents)}</button><button className="checkout-back" type="button" disabled={busy} onClick={()=>{setBackView(true);void act(()=>controller!.back(saved!.checkoutId));}}><ArrowLeft size={15}/>Back</button></section>:submitted?<section className="checkout-progress"><h2 role="status" aria-live="polite">{cardForm?'Complete your payment.':snapshot.phase==='confirming'||cardStatus==='settling'||cardStatus==='credited'?'Confirming your payment.':snapshot.error?'Your payment is saved.':'Preparing your payment.'}</h2><p>{formatMoney(saved!.amountUsdCents)} to @{profileUsernameLabel(saved!.recipient.username)}</p>{(cardForm||preparingCard)&&<Suspense fallback={cardForm?<p className="checkout-caption">Opening secure card form…</p>:null}><Card checkout={cardForm??null} purpose="payment" onCheck={()=>act(()=>controller!.check(saved!.checkoutId))}/></Suspense>}{!cardForm&&<><p className="checkout-caption">{snapshot.notes.some(n=>n.status==='received')?'Your Note is received. Confirming its credit before payment continues.':'Your exact payment request is retained. Check the original result to continue.'}</p><button className="primary-button" disabled={busy} onClick={()=>void act(()=>controller!.check(saved!.checkoutId))}>{busy?'Checking…':'Check payment status'}</button></>}<button className="checkout-back" disabled={busy} onClick={()=>{setBackView(true);void act(()=>controller!.back(saved!.checkoutId));}}><ArrowLeft size={15}/>Back</button></section>:<form onSubmit={event=>{event.preventDefault();void act(async()=>{if(!controller||originalId&&!fixedSale)throw Error('Your checkout is still preparing.');const confirm=directCard?beginFeedback('open','settled'):undefined;const approval=await controller.prepare({recipient:request.username,amountUsdCents:fixedSale?.amountUsdCents??money(amount),method:directCard?'card':method,...(fixedSale?{fixedSale}:{}),...(request.counter?{counter:true as const}:{})});setEngaged(true);setBackView(false);if(confirm){approvedHere.current={nonce:approval.clientNonce,confirm};await controller.approve(approval.digest);}});}}>
 {embeddedOriginal?<div className="original-checkout-price"><span>Original price</span><strong>{formatMoney(fixedSale?.amountUsdCents??String(embeddedOriginalPriceCents))}</strong></div>:<AmountInput label="Payment amount" value={fixedSale?`${BigInt(fixedSale.amountUsdCents)/100n}.${String(BigInt(fixedSale.amountUsdCents)%100n).padStart(2,'0')}`:amount} onChange={setAmount} dollars disabled={busy||pending||Boolean(fixedSale)||Boolean(originalId)}/>}{!originalId&&<div className="checkout-methods" role="group" aria-label="Payment method">{([['balance','Card or balance',BalanceCardIcon],['note','Note',Banknote]]as const).map(([value,label,Icon])=><button key={value} type="button" aria-label={label} aria-pressed={method===value} disabled={busy||pending} onClick={()=>{setMethod(value);setError('');}}><Icon size={26} aria-hidden="true"/></button>)}</div>}
 {directCard?<p className="checkout-caption checkout-funding-hint">Pay securely by card.</p>:method==='balance'&&<p className="checkout-caption checkout-funding-hint">Your balance is used first. A card covers only what’s left.</p>}
 {method==='note'&&<Suspense fallback={<p className="checkout-caption">Opening Note payment…</p>}><Notes notes={snapshot.notes} busy={busy||pending||!controller} onChoose={file=>void act(()=>controller!.inspectNote(file))}/></Suspense>}
 {pending?<p className="checkout-caption">{sameRecipient?'Your unfinished payment is saved below.':<>An earlier payment needs attention. <a href={originalCheckout}>Open its original checkout</a></>}</p>:originalId&&(offerError||entryError)?null:<button className="primary-button" disabled={busy||!controller||!(originalId?fixedSale:amount)||method==='note'&&!snapshot.notes.length}>{busy?'Preparing…':originalId&&!fixedSale?(embeddedOriginal?'Opening secure checkout…':'Opening Original…'):controller?(directCard?`Pay by card · ${formatMoney(fixedSale!.amountUsdCents)}`:embeddedOriginal?'Review purchase':'Continue'):'Preparing your account…'}<ArrowRight size={16}/></button>}
 {external}
 {snapshot.phase==='not-sent'&&engaged&&<p className="checkout-caption">Payment was not sent. Review your amount and payment method to try again.</p>}<p className="checkout-approval-note"><ShieldCheck size={14}/>{directCard?'Confirm your payment in the secure card form.':'You approve the amount before any payment.'}</p></form>}
 {!shown&&pending&&sameRecipient&&saved&&<UnfinishedCheckouts title="Unfinished payments" entries={[{id:saved.checkoutId,amountUsdCents:saved.amountUsdCents,label:funding?.checkout?'Resume secure checkout':'Resume payment',cancellable:Boolean(funding?.checkout)&&!['credited','settling'].includes(cardStatus??'')}]} busy={busy} onResume={()=>{setEngaged(true);setBackView(false);setError('');}} onCancel={identity?.cancelCardDeposit?()=>void act(cancelUnfinished):undefined}/>}
 {(offerError||error||shown&&snapshot.error)&&<p className="checkout-error" role="alert">{offerError||error||snapshot.error}</p>}{(offerError||originalId&&snapshot.phase==='not-sent')&&identity&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>void act(()=>adopt(identity))}>{embeddedOriginal?'Try again':'Refresh Original'}</button>}{entryError&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>void act(async()=>{await adopt(await identitySession.open());})}>Try account again</button>}
 {product&&fixedSale&&<p className="checkout-caption checkout-product-reference">Order <code>{fixedSale.saleId}</code></p>}
 {product&&counterStatusError&&!paid&&<div className="checkout-error" role="status">{counterStatusError}<button type="button" className="secondary-button" disabled={busy} onClick={()=>void act(()=>openProductCheckout(()=>active.current))}>Try again</button></div>}
 <CheckoutIdentity identity={identity} session={identitySession} onIdentity={async next=>{await adopt(next);}} disabled={pending||busy}/></>}
 </CheckoutSurface>{!embeddedOriginal&&<footer className="checkout-footer"><span>Bankeiz</span><span>Proof-native payments</span><a href="/learn/get-paid/">Accept payments<ArrowRight size={12}/></a></footer>}</div>;
}
