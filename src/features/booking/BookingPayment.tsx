import { beginFeedback } from '../../core/interaction-feedback';
import { preparePaymentConnection } from '../../receiz/payment-connection';
import {lazy,Suspense,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {CalendarDays,ChevronLeft,LockKeyhole} from 'lucide-react';
import {InlineOpening} from '../../components/InlineOpening';
import {formatMoney} from '../../core/money';
import {CheckoutIdentity} from '../../checkout/CheckoutIdentity';
import {checkoutIdentitySession,type CheckoutIdentitySession} from '../../checkout/checkout-identity';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {CheckoutReturn} from '../../receiz/checkout-request';
import type {PaidBookingController,PaidBookingInput} from '../../receiz/paid-booking';
import type {createPublicBooking,BookingConfirmation} from '../../receiz/public-booking';
import {organizerEvent} from '../../receiz/organizer-event';
import type {BookingAvailability} from '../../receiz/organizer-types';
const Card=lazy(()=>import('../deposit/ReceizCardCheckout').then(module=>({default:module.ReceizCardCheckout})));
type Props={identitySession?:CheckoutIdentitySession;service:ReturnType<typeof createPublicBooking>;source:BookingAvailability;input?:PaidBookingInput;returned?:CheckoutReturn;onConfirmed(result:BookingConfirmation):void;onCancel():void;onIdentityChanged?():void};
const explanation=(cause:unknown)=>{const code=cause instanceof Error?cause.message:'';return code==='CHECKOUT_PAYMENT_PENDING'?'Your saved booking is kept here. Complete it or cancel it before choosing another time.':code.includes('IDENTITY')?'Use the same account that started this booking. Your saved request is kept.':code.includes('RETURN')?'This return does not match your saved booking. Open the original booking link to continue.':'Your booking needs attention. Check its status to continue.';};
export default function BookingPayment(props:Props){
 const [session,setSession]=useState<CheckoutIdentitySession|null>(null),[identity,setIdentity]=useState<OpenIdentity|null>(null),[controller,setController]=useState<PaidBookingController|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(true);
 const active=useRef(false),generation=useRef(0),owner=useRef<OpenIdentity|null>(null),api=useRef<PaidBookingController|null>(null),entry=useRef<Promise<CheckoutIdentitySession>|null>(null),running=useRef(false);
 async function adopt(next:OpenIdentity,version=++generation.current){
  owner.current=next;setIdentity(next);setController(null);api.current?.dispose();api.current=null;setError('');setBusy(true);
  try{if(!next.paidBooking)throw Error('PAID_BOOKING_UNAVAILABLE');const value=await next.paidBooking({username:props.service.username,options:props.service.linkOptions()});
   if(!active.current||generation.current!==version){value.dispose();return;}api.current=value;await value.ready;if(!active.current||generation.current!==version)return;
   const state=value.snapshot(),preparation=state.preparation??state.checkout.bookingPreparation;
   if(props.returned){if(preparation?.operationId!==props.returned.checkoutId||preparation.username!==props.returned.username||!next.hostedCheckout)throw Error('BOOKING_RETURN_MISMATCH');const hosted=await next.hostedCheckout(),inspected=await hosted.inspectReturn(props.returned.checkoutId,props.returned.sessionId);if(!active.current||generation.current!==version)return;if(!inspected.matched||inspected.username!==props.returned.username||inspected.checkoutId!==preparation.operationId||inspected.fixedSale?.digest!==preparation.review?.fixedSale.digest)throw Error('BOOKING_RETURN_MISMATCH');setController(value);await value.check();}
   else{const terminal=preparation&&['confirmed-paid','cancelled-paid','cancelled-unpaid'].includes(state.booking?.phase??'');if(!preparation||terminal&&props.input){if(!props.input)throw Error('BOOKING_PREPARATION_REQUIRED');await value.prepare(props.input);if(!active.current||generation.current!==version)return;}setController(value);}
  }catch(cause){if(active.current&&generation.current===version)setError(explanation(cause));}finally{if(active.current&&generation.current===version)setBusy(false);}
 }
 useEffect(()=>{active.current=true;const version=++generation.current;entry.current??=props.identitySession?Promise.resolve(props.identitySession):checkoutIdentitySession();void entry.current.then(async value=>{if(!active.current||version!==generation.current)return;setSession(value);const next=await value.open();if(active.current&&version===generation.current)await adopt(next,version);}).catch(()=>{if(active.current&&version===generation.current){setError('Your saved account could not be opened. Retry or use your Identity Record.');setBusy(false);}});return()=>{active.current=false;queueMicrotask(()=>{if(!active.current){api.current?.dispose();void entry.current?.then(value=>value.close());}});};},[]);
 const changeIdentity=async(next:OpenIdentity)=>{await adopt(next);props.onIdentityChanged?.();};
 async function beforeIdentityChange(){
  const value=api.current,state=value?.snapshot();
  if(!value||!state||state.checkout.approvalHistory.length||state.checkout.walletOutcome||!['ready','preparing','cancelled-unpaid'].includes(state.booking?.phase??''))throw Error('BOOKING_PAYMENT_PENDING');
  setBusy(true);try{if(state.booking?.phase!=='cancelled-unpaid')await value.cancelUnpaid();if(value.snapshot().booking?.phase!=='cancelled-unpaid')throw Error('BOOKING_PAYMENT_PENDING');}finally{if(active.current)setBusy(false);}
 }
 async function identityChangeFailed(){const value=api.current,held=value?.snapshot().preparation;if(value&&held&&value.snapshot().booking?.phase==='cancelled-unpaid')await action(()=>value.prepare(held.input));}
 async function action(work:()=>Promise<unknown>){if(running.current)return;running.current=true;setBusy(true);setError('');const selected=owner.current;try{await work();}catch(cause){if(active.current&&owner.current===selected)setError(explanation(cause));}finally{running.current=false;if(active.current&&owner.current===selected)setBusy(false);}}
 return <section className="booking-payment" aria-label="Booking payment"><header><LockKeyhole size={15}/><span>Secure booking</span></header>{controller?<PaymentState controller={controller} source={props.source} input={props.input} busy={busy} error={error} action={action} onConfirmed={props.onConfirmed} onCancel={props.onCancel}/>:<><h2>Keep this time for you.</h2>{busy?<InlineOpening label="Preparing your booking"/>:<p className="organizer-error" role="alert">{error}</p>}{!busy&&session&&<button className="organizer-primary" onClick={()=>void action(async()=>adopt(await session.open()))}>Try account again</button>}</>}{session&&<PaymentIdentity controller={controller} identity={identity} session={session} onIdentity={changeIdentity} beforeChange={beforeIdentityChange} onChangeFailed={identityChangeFailed} busy={busy}/>}</section>;
}
function PaymentIdentity({controller,identity,session,onIdentity,busy,beforeChange,onChangeFailed}:{controller:PaidBookingController|null;identity:OpenIdentity|null;session:CheckoutIdentitySession;onIdentity(identity:OpenIdentity):Promise<void>;beforeChange():Promise<void>;onChangeFailed():Promise<void>;busy:boolean}){
 const state=useSyncExternalStore(controller?.subscribe??(()=>()=>{}),controller?.snapshot??(()=>null),()=>null),preparation=state?.preparation??state?.checkout.bookingPreparation;
 const pending=!!preparation&&!['cancelled-unpaid','cancelled-paid','confirmed-paid'].includes(state?.booking?.phase??'');
 const existing=state?.booking?.existingAccountSignInAvailable===true&&!state.checkout.approvalHistory.length&&!state.checkout.walletOutcome&&['ready','preparing','cancelled-unpaid'].includes(state.booking.phase);
 return <CheckoutIdentity identity={identity} session={session} onIdentity={onIdentity} disabled={busy||pending&&!existing} balanceEmail={existing?preparation?.input.email:undefined} beforeChange={existing?beforeChange:undefined} onChangeFailed={existing?onChangeFailed:undefined}/>;
}
function PaymentState({controller,source,input,busy,error,action,onConfirmed,onCancel}:{controller:PaidBookingController;source:BookingAvailability;input?:PaidBookingInput;busy:boolean;error:string;action(work:()=>Promise<unknown>):Promise<void>;onConfirmed(result:BookingConfirmation):void;onCancel():void}){
 const state=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot),booking=state.booking,checkout=state.checkout,approval=checkout.approval,done=useRef(false);
 const approvedHere=useRef<{nonce:string;confirm:()=>void}|null>(null);
 useEffect(()=>{if(booking?.phase!=='confirmed-paid'||!booking.event||done.current)return;const event=organizerEvent(booking.event,source.owner.userId);done.current=true;if(approvedHere.current&&approvedHere.current.nonce===checkout.receipt?.clientNonce)approvedHere.current.confirm();onConfirmed({event,invitationStatus:booking.delivery,timezone:(state.preparation??state.checkout.bookingPreparation)?.input.timezone??input?.timezone});},[booking,onConfirmed,source.owner.userId]);
 const funding=checkout.walletOutcome?.status==='funding'?checkout.walletOutcome:null,retained=state.preparation??checkout.bookingPreparation;
 const date=booking?.terms.startAt??retained?.input.slotStartAt??input?.slotStartAt,timezone=retained?.input.timezone??input?.timezone;
 const timeLabel=()=>{try{const formatter=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',hour12:true,...(timezone?{timeZone:timezone}:{})});return (booking?.terms.endAt?formatter.formatRange(new Date(date!),new Date(booking.terms.endAt)):formatter.format(new Date(date!)))+(timezone?' · '+timezone.replaceAll('_',' '):'');}catch{return date;}};
 const review=!!booking&&booking.phase==='ready'&&!!approval&&!checkout.approvalHistory.length;
  if (review && approval.cardAmountUsdCents !== '0') preparePaymentConnection();
 const amount=booking?.terms.totalUsdCents;
 const remainder=approval?BigInt(approval.cardAmountUsdCents)+BigInt(approval.balanceContributionUsdCents)-BigInt(approval.amountUsdCents):0n;
 const preparingCard=busy&&approval&&approval.cardAmountUsdCents!=='0'&&checkout.approvalHistory.length>0&&
  (checkout.phase==='funding'||checkout.phase==='submitting')&&!checkout.walletOutcome;
 const issue=error||state.error&&explanation(Error(state.error));
 return <><h2>{booking?.phase==='cancelled-paid'?'Booking cancelled.':booking?.phase==='cancelled-unpaid'?'This booking is closed.':review?'Your time, reserved.':retained?'Your booking is saved.':'Review your appointment.'}</h2><p className="organizer-sub">{source.owner.displayName}</p>{date&&<p className="booking-chosen"><CalendarDays size={16}/>{timeLabel()}</p>}{amount&&<strong className="booking-payment-total" data-wide={amount.length>6||undefined}>{formatMoney(amount)}</strong>}
 {retained&&input&&retained.input.slotStartAt!==input.slotStartAt&&<p className="organizer-sub">Your earlier booking is saved here. Complete it or cancel it before choosing another time.</p>}
 {review&&<><dl className="booking-payment-details">{approval.balanceContributionUsdCents!=='0'&&<div><dt>From balance</dt><dd>{formatMoney(approval.balanceContributionUsdCents)}</dd></div>}{approval.cardAmountUsdCents!=='0'&&<div><dt>At checkout</dt><dd>{formatMoney(approval.cardAmountUsdCents)}</dd></div>}</dl>{remainder>0n&&<p className="organizer-sub">The minimum payment applies. {formatMoney(remainder.toString())} stays in your balance.</p>}<button className="organizer-primary" disabled={busy} onClick={()=>void action(()=>{
   approvedHere.current={nonce:approval.clientNonce,confirm:beginFeedback('approve','settled')};
   return controller.approve(approval.digest);
  })}>Pay {formatMoney(approval.amountUsdCents)}</button><p className="organizer-bottom-note">Your payment confirms this appointment.</p></>}
 {(funding?.checkout||preparingCard)&&<Suspense fallback={funding?.checkout?<InlineOpening label="Preparing secure payment"/>:null}><Card checkout={funding?.checkout??null} purpose="payment" loading={<InlineOpening label="Preparing secure payment"/>} onCheck={()=>action(()=>controller.check())}/></Suspense>}
 {!review&&booking?.phase!=='cancelled-unpaid'&&booking?.phase!=='cancelled-paid'&&booking?.phase!=='confirmed-paid'&&!funding?.checkout&&<button className="organizer-primary" disabled={busy} onClick={()=>void action(()=>!retained&&input?controller.prepare(input):controller.check())}>{busy?'Checking…':retained?'Check booking':'Review payment'}</button>}
 {retained&&!booking&&<button type="button" className="organizer-back" disabled={busy} onClick={()=>void action(()=>controller.prepare(retained.input))}>Retry booking request</button>}
 {booking?.phase==='cancelled-unpaid'?<button className="organizer-primary" onClick={onCancel}>Choose another time</button>:booking?.phase!=='confirmed-paid'&&booking?.phase!=='cancelled-paid'&&<button className="organizer-back" disabled={busy} onClick={()=>void action(async()=>{if(!retained){onCancel();return;}await controller.cancelUnpaid();if(controller.snapshot().booking?.phase==='cancelled-unpaid')onCancel();})}><ChevronLeft size={15}/>Cancel this booking</button>}
 {busy&&<InlineOpening label="Confirming your booking"/>}{issue&&<p className="organizer-error" role="alert">{issue}</p>}</>;
}
