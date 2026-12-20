import {interruptedPayment} from '../../receiz/payment-recovery';
import type {DeferredWalletSendReview} from '../../receiz/wallet-send-deferred';
import { beginFeedback } from '../../core/interaction-feedback';
import {InlineOpening} from '../../components/InlineOpening';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,ArrowRight,Check} from 'lucide-react';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {WalletSend,WalletSendOutcome,WalletSendReview} from '../../receiz/wallet-send';
import type {FundedWalletReview} from '../../receiz/funded-wallet';
import {bankOperationError,bankOperationFailureDetails} from '../../receiz/bank-operations';
import {BANK_WALLET_SEND_CONSENT} from '../../receiz/config';
import {identityRecordCopy} from '../../content/identity-record-copy.mjs';
import {formatMoney,formatUnits} from '../../core/money';
import {ReceizCardCheckout} from '../deposit/ReceizCardCheckout';
import './wallet-send.css';

export function WalletSendRecovery({identity,onRefresh=()=>{},pendingActions=true}:{identity:OpenIdentity;onRefresh?:()=>void;pendingActions?:boolean}){
 const [outcome,setOutcome]=useState<WalletSendOutcome|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),generation=useRef(0),running=useRef(false);
 useEffect(()=>{generation.current++;let current=true;running.current=false;setBusy(false);setOutcome(null);setError('');void identity.walletSend?.().then(api=>api.status()).then(value=>{if(current)setOutcome(value??null);}).catch(()=>{if(current)setError('Saved payment details could not be opened. Keep this device and retry.');});return()=>{current=false;generation.current++;};},[identity]);
 async function act(action:'read'|'save'|'cancel'){
  if(running.current||!identity.walletSend)return;const ticket=generation.current;running.current=true;setBusy(true);setError('');
  try{const api=await identity.walletSend();if(action==='read'||action==='cancel'){const next=action==='cancel'?await api.cancel(true,outcome?.clientNonce):await api.resolve(true,outcome?.clientNonce);if(ticket===generation.current){setOutcome(next);if(next?.status==='recorded')onRefresh();}}
   else{const original=await api.exportRecord();if(ticket!==generation.current)return;if(!identity.sealRecordExport)throw Error('RECORD_PROOF_EXPORT_UNAVAILABLE');const file=await identity.sealRecordExport({bytes:original.bytes,filename:original.filename,mimeType:'application/json'});if(ticket!==generation.current)return;const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}
  catch{if(ticket===generation.current)setError('The payment record could not be opened. The original request stays saved; checking never sends another payment.');}
  finally{if(ticket===generation.current){running.current=false;setBusy(false);}}
 }
 if(!outcome&&!error)return null;
 if(outcome?.status==='funding')return <details className="identity-import"><summary>Pending payment</summary><p className="body-copy small-copy">Complete your card payment to send {formatMoney(outcome.amountUsdCents)} to {outcome.recipientLabel}.</p><a className="secondary-button" href="/#account/send">Resume payment</a></details>;
 return <details className="identity-import"><summary>Wallet payment record</summary>
  {outcome&&<><p className="body-copy small-copy" role="status">{outcome.status==='recorded'?'Wallet recorded this payment. Its complete response and original transaction record are saved on this device.':outcome.status==='not-sent'?'Wallet refused this request before a payment was submitted.':'The payment result is not confirmed. Check the saved reference before another payment.'}</p><code className="proof-coordinate">{outcome.clientNonce}</code>
  {outcome.status==='unknown'&&pendingActions&&<><p className="body-copy small-copy">Check the exact request, or cancel it before starting another payment. Cancellation preserves any payment already recorded.</p><button className="secondary-button" disabled={busy} onClick={()=>void act('read')}>{busy?'Checking…':'Check payment outcome'}</button><button className="secondary-button" disabled={busy} onClick={()=>void act('cancel')}>Cancel unconfirmed payment</button></>}
  {outcome.status==='recorded'&&<button className="secondary-button" disabled={busy} onClick={()=>void act('save')}>Save payment record</button>}</>}
  {error&&<p className="error-message" role="status">{error}</p>}
 </details>;
}

type SendFields={recipient:string;amountUsdCents:string;note?:string};

export function WalletSendOperation({identity,input,inputKey,onRefresh,children,secondaryAction,fundedReview}:{identity?:OpenIdentity;input():SendFields;inputKey:string;onRefresh():void;children:ReactNode;secondaryAction?:ReactNode;
 fundedReview?:{prepare(value:SendFields):Promise<FundedWalletReview|null>;show(review:FundedWalletReview):void;
   fallback?:{recipient:string;label:string;show(review:DeferredWalletSendReview):void}};

}){
 const approval=useRef<{nonce:string;confirm:()=>void}|null>(null);
 const [review,setReview]=useState<WalletSendReview|null>(null),[outcome,setOutcome]=useState<WalletSendOutcome|null>(null),[approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[error,setError]=useState('');
 const [failure,setFailure]=useState<ReturnType<typeof bankOperationFailureDetails>|null>(null),api=useRef<WalletSend|null>(null),held=useRef<WalletSendReview|null>(null),running=useRef(false),generation=useRef(0);
 useEffect(()=>{approval.current=null;const ticket=++generation.current;running.current=false;setReady(false);setBusy(false);setReview(null);setOutcome(null);setApproved(false);setError('');setFailure(null);
  if(!identity?.walletSend){setReady(true);return;}
  void identity.walletSend().then(async next=>{let pending=await next.status();if(ticket!==generation.current)return;api.current=next;const resumingFunding=pending?.status==='funding';if(resumingFunding){setOutcome(pending);setBusy(true);try{pending=await next.resumeFunding();}finally{if(ticket===generation.current)setBusy(false);}}if(ticket===generation.current){setOutcome(resumingFunding?pending:pending?.status==='unknown'?pending:null);setReady(true);if(resumingFunding&&pending?.status==='recorded')onRefresh();}}).catch(()=>{if(ticket===generation.current){setReady(true);setError('Saved payment details could not be opened. Keep this device and try again.');}});
  return()=>{generation.current++;if(held.current)api.current?.discard(held.current);held.current=null;api.current=null;};
 },[identity,inputKey]);
 const report=(cause:unknown)=>{setError(bankOperationError(cause));setFailure(bankOperationFailureDetails(cause));};
 async function prepare(){if(running.current||!ready)return;const ticket=generation.current;running.current=true;setBusy(true);setError('');setFailure(null);
  try{
   const value=input();
   if(fundedReview){
    const funded=await fundedReview.prepare(value);
    if(ticket!==generation.current)return;
    if(funded){fundedReview.show(funded);return;}
   }
   if(!api.current)throw Error('BANK_OPERATION_RUNTIME_UNAVAILABLE');
   let next:WalletSendReview;
   try{next=await api.current.prepare(value);}
   catch(error){
    // Only a read failed. Never enter this path after approval or execution.
    const fallback=fundedReview?.fallback;
    if(ticket!==generation.current)return;
    if(!fallback||!identity?.deferredWalletSend||!interruptedPayment(error))throw error;
    const queue=await identity.deferredWalletSend();
    if(ticket!==generation.current)return;
    const review=await queue.prepare({...value,recipient:fallback.recipient},fallback.label);
    if(ticket===generation.current)fallback.show(review);
    return;
   }
   if(ticket!==generation.current){api.current?.discard(next);return;}
   held.current=next;setReview(next);setApproved(false);
  }
  catch(cause){if(ticket===generation.current)report(cause);}finally{if(ticket===generation.current){running.current=false;setBusy(false);}}
 }
 async function send(){if(running.current||!approved||!review||!api.current)return;const ticket=generation.current;running.current=true;setBusy(true);setError('');setFailure(null);
  approval.current={nonce:review.clientNonce,confirm:beginFeedback('approve','settled')};
  try{const next=await api.current.execute(review,review.digest);if(ticket===generation.current){held.current=null;setReview(null);setOutcome(next);if(next.status==='recorded'){if(approval.current?.nonce===next.clientNonce)approval.current.confirm();onRefresh();}}}
  catch(cause){if(ticket===generation.current)report(cause);}finally{if(ticket===generation.current){running.current=false;setBusy(false);}}
 }
 async function check(){if(running.current||!api.current)return;const ticket=generation.current;running.current=true;setBusy(true);setError('');
  try{const next=outcome?.status==='funding'?await api.current.resumeFunding():await api.current.resolve(true,outcome?.clientNonce);if(ticket===generation.current){setOutcome(next);if(next?.status==='recorded'){if(approval.current?.nonce===next.clientNonce)approval.current.confirm();onRefresh();}}}
  catch(cause){if(ticket===generation.current)report(cause);}finally{if(ticket===generation.current){running.current=false;setBusy(false);}}
 }
 async function cancel(){if(running.current||!api.current||outcome?.status!=='unknown')return;const ticket=generation.current;running.current=true;setBusy(true);setError('');setFailure(null);
  try{const next=await api.current.cancel(true,outcome.clientNonce);if(ticket===generation.current){setOutcome(next);if(next?.status==='recorded')onRefresh();}}
  catch(cause){if(ticket===generation.current)report(cause);}finally{if(ticket===generation.current){running.current=false;setBusy(false);}}
 }
 async function backToSend(){
  if(running.current||!api.current)return;const currentApi=api.current,ticket=generation.current;running.current=true;setBusy(true);setError('');setFailure(null);
  try{await currentApi.cancelFunding();if(ticket!==generation.current)return;const next=await currentApi.status();if(ticket!==generation.current)return;
   setOutcome(next?.status==='not-sent'&&next.reason==='card_cancelled'?null:next);setReview(null);setApproved(false);
   if(next?.status==='recorded')onRefresh();
  }catch(cause){if(ticket===generation.current)report(cause);}finally{if(ticket===generation.current){running.current=false;setBusy(false);}}
 }
 const diagnostics=error&&<><p className="error-message" role="status">{error}</p>{failure&&<details className="transaction-proof-details"><summary>Failure details</summary><code>{failure.code}</code>{failure.stage&&<p>Stage: {failure.stage} · {failure.errorName}</p>}{failure.status&&<p>HTTP {failure.status}</p>}<p className="small-copy">These details contain no credentials or account data.</p></details>}</>;
 if(outcome?.status==='funding'){
  const cardAmount=outcome.cardAmountUsdCents??outcome.checkout?.amountUsdCents,shortfall=outcome.shortfallUsdCents??cardAmount;
  const fromBalance=shortfall?(BigInt(outcome.amountUsdCents)-BigInt(shortfall)).toString():null;
  const remainder=cardAmount&&shortfall?(BigInt(cardAmount)-BigInt(shortfall)).toString():'0';
  return <section className="native-operation-result" aria-live="polite"><button type="button" className="text-button" disabled={busy} onClick={()=>void backToSend()}><ArrowLeft size={15}/>Back to send</button><h1 className="sheet-hero">{cardAmount?`Pay ${formatMoney(cardAmount)}.`:'Complete your payment.'}</h1><p className="body-copy">{fromBalance&&BigInt(fromBalance)>0n?`Your ${formatMoney(fromBalance)} balance and this card payment send ${formatMoney(outcome.amountUsdCents)} to ${outcome.recipientLabel}.`:`Complete your card payment to send ${formatMoney(outcome.amountUsdCents)} to ${outcome.recipientLabel}.`}</p>
   {BigInt(remainder)>0n&&<p className="body-copy small-copy">{formatMoney(cardAmount!)} card minimum. {formatMoney(remainder)} stays in your balance.</p>}
   {outcome.checkout?<ReceizCardCheckout checkout={outcome.checkout} purpose="payment" onCheck={check}/>:<><p className="body-copy small-copy">{outcome.stage==='reviewing'?'Your send is saved. Check your balance to continue with the amount needed.':'Your approved payment is saved. Resume the same checkout to continue.'}</p><button className="primary-button" disabled={busy} onClick={()=>void check()}>{<>Resume secure checkout{busy&&<InlineOpening compact label="Preparing secure checkout"/>}</>}</button></>}
   {busy&&<p className="body-copy small-copy" role="status">Confirming your payment…</p>}
   {diagnostics}</section>;
 }
 if(outcome)return <WalletPaymentResult outcome={outcome} busy={busy} onCheck={()=>void check()} onCancel={()=>void cancel()} onAgain={()=>{setOutcome(null);setApproved(false);}}>{identity&&<WalletSendRecovery key={outcome.status} identity={identity} onRefresh={onRefresh} pendingActions={false}/>} {diagnostics}</WalletPaymentResult>;
 if(review)return <WalletPaymentReview review={review} approved={approved} busy={busy} onApprove={setApproved} onSend={()=>void send()} onEdit={()=>{api.current?.discard(review);held.current=null;setReview(null);setApproved(false);}}>{diagnostics}</WalletPaymentReview>;
 return <>
  <fieldset className="native-operation-fields" disabled={busy}>{children}</fieldset>
  <button className="primary-button" disabled={busy||!ready} onClick={()=>void prepare()}>{busy?'Checking payment…':'Review payment'}<ArrowRight size={17}/></button>
  {diagnostics}
  <details className="transaction-proof-details"><summary>Wallet access</summary><p className="small-copy">{identityRecordCopy(BANK_WALLET_SEND_CONSENT)}</p></details>
  {secondaryAction&&<fieldset className="native-operation-fields" disabled={busy}>{secondaryAction}</fieldset>}
 </>;
}

/** Shared presentation only. Financial authority remains in WalletSendOperation. */
export function WalletPaymentReview({review,approved,busy,onApprove,onSend,onEdit,children,offline=false,deferred=false,nearby=false}:{review:Pick<WalletSendReview,'recipientLabel'|'amountUsdCents'|'note'>&{connectUsdCents?:string;quote?:Pick<WalletSendReview['quote'],'amountPhiMicro'|'settledUsdCents'|'ecosystemUsdCents'>};offline?:boolean;deferred?:boolean;nearby?:boolean;approved:boolean;busy:boolean;onApprove(value:boolean):void;onSend():void;onEdit():void;children?:ReactNode}){
 const amount=formatMoney(review.amountUsdCents);
 return <section className="native-operation-review wallet-payment-review">
  <h1 className="sheet-hero">Review payment.</h1>
  <dl className="wallet-payment-summary">
    <div><dt>You send</dt><dd>{amount}</dd></div>
    <div><dt>Recipient</dt><dd>{review.recipientLabel}</dd></div>
  </dl>
  <div className="detail-list wallet-payment-breakdown">
  {review.connectUsdCents&&<>
    <div><span>Available offline</span><strong>{formatMoney(String(BigInt(review.amountUsdCents)-BigInt(review.connectUsdCents)))}</strong></div>
    <div><span>After confirmation</span><strong>{formatMoney(review.connectUsdCents)}</strong></div>
  </>}
  {nearby&&<div><span>Recipient can use funds</span><strong>After confirmation</strong></div>}
  {review.quote&&!review.connectUsdCents&&<><div><span>Φ at this quote</span><strong>{formatUnits(review.quote.amountPhiMicro)} Φ</strong></div>
  <div><span>From</span><strong>{BigInt(review.quote.settledUsdCents)>0n?(BigInt(review.quote.ecosystemUsdCents)>0n?'Composite balance':'Reserve'):'Settlement'}</strong></div>
  {BigInt(review.quote.settledUsdCents)>0n&&BigInt(review.quote.ecosystemUsdCents)>0n&&<><div><span>Reserve</span><strong>{formatMoney(review.quote.settledUsdCents)}</strong></div><div><span>Settlement</span><strong>{formatMoney(review.quote.ecosystemUsdCents)}</strong></div></>}</>}
  {review.note&&<div><span>Payment memo</span><strong className="send-public-note">{review.note}</strong></div>}
  <div><span>Fee</span><strong>$0.00</strong></div></div>
  <p className="body-copy small-copy">{review.connectUsdCents?'The recipient gets one payment QR. The regular balance portion is charged after they connect and confirm.':nearby?'The recipient can save the payment now. The Wallet balance is charged when they connect and the payment is confirmed.':deferred?'Wallet will use your balance when you reconnect. The dollar amount stays fixed.':offline?'The signed Wallet Source fixes the payment amount and its funding.':'Your dollar amount is fixed. When you send, Wallet calculates the Φ amount and uses Reserve first, then Settlement for the remainder.'}</p>
  <label className="consent-option"><input type="checkbox" checked={approved} disabled={busy} onChange={event=>onApprove(event.target.checked)}/><span>I approve sending {amount} to {review.recipientLabel} using my {review.connectUsdCents?'Offline Cash and Wallet balance':nearby?'Wallet balance':deferred?'balance when I reconnect':offline?'funded Wallet balance':'balance and a card payment for any amount needed'}{review.note?', and publishing the memo shown above':''}.</span></label>
  <button className="primary-button" disabled={busy||!approved} onClick={onSend}>{busy?'Sending payment…':'Send payment'}<ArrowRight size={17}/></button>
  <button className="secondary-button" disabled={busy} onClick={onEdit}>Edit details</button>{children}</section>;
}

export function WalletPaymentResult({outcome,busy,onCheck,onCancel,onAgain,children}:{outcome:WalletSendOutcome;busy:boolean;onCheck():void;onCancel?():void;onAgain():void;children?:ReactNode}){return <section className="native-operation-result" aria-live="polite">
  {outcome.status==='recorded'&&<div className="status-icon success"><Check size={30}/></div>}
  <h1 className="sheet-hero">{outcome.status==='recorded'?'Payment sent.':outcome.status==='not-sent'?(outcome.reason==='wallet_transfer_cancelled'?'Payment cancelled.':'Payment not sent.'):'Confirming your payment.'}</h1>
  <p className="body-copy">{outcome.status==='recorded'?'Wallet recorded your payment. Its transaction record is saved on this device, and your account and Ledger are refreshing.':outcome.status==='not-sent'?(outcome.reason==='wallet_transfer_cancelled'?'This request is closed and cannot send later. You can review another payment.':'Wallet did not submit this payment. Check your available value and review again.'):'Your exact request is saved. Check its outcome or cancel it safely before starting another payment.'}</p>
  {outcome.status==='unknown'?<button className="primary-button" disabled={busy} onClick={onCheck}>{busy?'Checking outcome…':'Check payment outcome'}</button>:<button className="secondary-button" onClick={onAgain}> {outcome.status==='recorded'?'Send another payment':'Review again'}</button>}
  {outcome.status==='unknown'&&onCancel&&<button className="secondary-button" disabled={busy} onClick={onCancel}>Cancel unconfirmed payment</button>}
  {children}
 </section>;
}
