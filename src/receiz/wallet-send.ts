import {interruptedPayment} from './payment-recovery';
import {ORIGINAL_TRANSFER_ROUTE,originalPurchaseRefusals} from './original-checkout';
import {parseFixedSalePaymentNote} from './fixed-checkout';
import {parseReceivingUsername,receivingUsernameSearch,selectReceivingUsername} from '../../native/receiz/app/lib/profile/receivingUsername.js';
import {bookingOverrides} from './booking-link';
import {readBookingCheckoutContext,readBookingTransferOriginal,sameBookingCheckout,type BookingCheckoutContext} from './checkout-state';
import {readWalletTransferOriginal} from './wallet-transfer-original';
import {loadReceiz} from './client';
import {profileAvatarUrl} from './profile-avatar.js';
import {parseSharedWallet} from './shared-wallet';
import {parseCardCheckout,type CardCheckout,type CardDepositStatus} from './card-deposit';
import {parseDepositDollars} from './card-deposit';

type Json=Record<string,any>;
type WalletClient={request(path:string,options:{method:'GET'|'POST';body?:Record<string,unknown>}):Promise<unknown>;connect:{transfer(body:WalletTransferBody):Promise<unknown>}};
export type WalletTransferBody={conversationId:string;recipientUserId:string;unit:'usd';amountUsd:string;clientNonce:string;note?:string;noteVisibility?:'public';booking?:BookingCheckoutContext};
export type WalletSendQuote={amountUsdCents:string;amountPhiMicro:string;usdPerPhiMicrocents:string;settledUsdCents:string;ecosystemUsdCents:string;fundingRule:'settled_first_then_phi'};
export type CheckoutContext=Readonly<{checkoutId:string;username:string;booking?:BookingCheckoutContext;bookingOptions?:Readonly<Record<string,string>>}>;
function validCheckoutContext(value:CheckoutContext,nonce:string|undefined,booking?:BookingCheckoutContext){
 if(!uuid(value.checkoutId)||value.checkoutId!==nonce||!/^[a-z0-9_]{3,24}$/.test(value.username))return false;
 if(!booking)return Object.keys(value).sort().join('|')==='checkoutId|username';
 if(!sameBookingCheckout(value.booking,booking)||Object.keys(value).sort().join('|')!=='booking|bookingOptions|checkoutId|username'||!value.bookingOptions||Object.values(value.bookingOptions).some(v=>typeof v!=='string'))return false;
 try{return bookingOverrides(new URLSearchParams(value.bookingOptions)).size===Object.keys(value.bookingOptions).length;}catch{return false;}
}
type WalletSendRecipient={recipientUserId:string;recipientEmail?:undefined}|{recipientUserId?:undefined;recipientEmail:string};
export type WalletSendReview=Readonly<WalletSendRecipient&{schema:'bank.wallet-send-review.v1';ownerReceizId:string;accountUid:string;recipientLabel:string;recipientAvatarUrl?:string;conversationId?:string;amountUsdCents:string;clientNonce:string;note?:string;fundingPreference?:'card';cardFundingLimitUsdCents?:string;checkoutContext?:CheckoutContext;booking?:BookingCheckoutContext;quote:Readonly<WalletSendQuote>;digest:string}>;
type Funding={stage:'reviewing'|'creating'|'ready'|'credited';amountUsdCents:string;shortfallUsdCents?:string;checkout?:CardCheckout;approvalDigest?:string;refusal?:{status:'not-submitted';clientNonce:string;error:'wallet_insufficient_funds'}};
export interface WalletSendReceipt {transferId:string;clientNonce:string;senderUserId:string;recipientUserId:string;amountUsdCents:string;recordedAt:string|null;}
export type WalletSendContext=Readonly<{conversationId:string;accountUid:string;recipientUserId:string;recipientLabel:string;amountUsdCents:string;clientNonce:string}>;
export type WalletSendOutcome={status:'unknown';clientNonce:string}|{status:'recorded';clientNonce:string;transferId:string}|{status:'not-sent';clientNonce:string;reason:string}|{status:'funding';clientNonce:string;stage:Funding['stage'];amountUsdCents:string;cardAmountUsdCents?:string;shortfallUsdCents?:string;recipientLabel:string;checkout?:CardCheckout};
type RecipientResolution={email:string;userId:string;conversationId:string};
type Checkpoint={review:WalletSendReview;body:WalletTransferBody;recipientResolution?:RecipientResolution;status:WalletSendOutcome['status'];record?:unknown;reason?:string;funding?:Funding};
export type WalletSendState={schema:'bank.wallet-sends.v1';authority:'wallet-observation';current:Checkpoint;history:Checkpoint[]};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const integer=(v:unknown,positive=false):v is string=>typeof v==='string'&&/^(0|[1-9]\d{0,19})$/.test(v)&&(!positive||v!=='0');
const object=(v:unknown):Json=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('BANK_WALLET_SOURCE_INVALID');return v as Json;};
const normalizeNote=(value:unknown)=>{if(value===undefined)return undefined;if(typeof value!=='string')throw Error('BANK_WALLET_NOTE_INVALID');const note=value.replace(/\s+/g,' ').trim();if(note.length>280)throw Error('Use a note of 280 characters or fewer.');return note||undefined;};
function recipientEmail(value:unknown):string|null{if(typeof value!=='string')return null;const email=value.trim().toLowerCase();return email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:null;}
function checkpointRecipient(review:WalletSendReview,body:Json,resolution:unknown):string{
 if(review.recipientEmail!==undefined){
  const value=object(resolution);
  if(recipientEmail(review.recipientEmail)!==review.recipientEmail||review.recipientUserId!==undefined||review.conversationId!==undefined||review.booking!==undefined||Object.keys(value).sort().join('|')!=='conversationId|email|userId'||value.email!==review.recipientEmail||!uuid(value.userId)||value.userId!==body.recipientUserId||value.conversationId!==body.conversationId)throw Error('BANK_WALLET_CHECKPOINT_INVALID');
  return value.userId;
 }
 if(resolution!==undefined||!uuid(review.recipientUserId))throw Error('BANK_WALLET_CHECKPOINT_INVALID');return review.recipientUserId;
}
const dollars=(cents:string)=>`${BigInt(cents)/100n}.${(BigInt(cents)%100n).toString().padStart(2,'0')}`;
function quote(v:unknown,amount:string):WalletSendQuote{
 const q=object(v);for(const field of ['amountUsdCents','amountPhiMicro','usdPerPhiMicrocents','settledUsdCents','ecosystemUsdCents'])if(!integer(q[field],['amountUsdCents','amountPhiMicro','usdPerPhiMicrocents'].includes(field)))throw Error('BANK_WALLET_QUOTE_INVALID');
 if(q.amountUsdCents!==amount||q.fundingRule!=='settled_first_then_phi'||BigInt(q.settledUsdCents)+BigInt(q.ecosystemUsdCents)!==BigInt(amount)||BigInt(q.amountPhiMicro)!==(BigInt(amount)*1000000000000n+BigInt(q.usdPerPhiMicrocents)/2n)/BigInt(q.usdPerPhiMicrocents))throw Error('BANK_WALLET_QUOTE_INVALID');
 return {amountUsdCents:q.amountUsdCents,amountPhiMicro:q.amountPhiMicro,usdPerPhiMicrocents:q.usdPerPhiMicrocents,settledUsdCents:q.settledUsdCents,ecosystemUsdCents:q.ecosystemUsdCents,fundingRule:q.fundingRule};
}
function recorded(raw:unknown,c:Checkpoint){
 const r=object(raw);if(r.ok!==true||r.found!==true)throw Error('BANK_WALLET_OUTCOME_UNKNOWN');const t=object(r.transfer);
 if(!uuid(t.id)||t.clientNonce!==c.body.clientNonce||t.senderUserId!==c.review.accountUid||t.recipientUserId!==c.body.recipientUserId||t.conversationId!==c.body.conversationId||t.amountUsdCents!==c.review.amountUsdCents||!integer(t.amountPhiMicro,true)||!integer(t.usdPerPhiMicrocents,true))throw Error('BANK_WALLET_OUTCOME_MISMATCH');
 const original=c.review.booking?readBookingTransferOriginal(raw,c.review.booking):readWalletTransferOriginal(raw);
 if(c.review.note!==undefined&&original.carried.some(value=>value.note!==c.review.note||value.noteVisibility!=='public'))throw Error('BANK_WALLET_NOTE_MISMATCH');
 return{status:'recorded' as const,clientNonce:c.body.clientNonce,transferId:t.id};
}
function cancelled(raw:unknown,c:Checkpoint):boolean{
 const value=object(raw),closed=value.cancellation,submission=value.submission;
 return value.ok===true&&value.found===false&&submission?.status==='not-submitted'&&submission.clientNonce===c.body.clientNonce
  &&submission.error==='wallet_transfer_cancelled'&&closed?.clientNonce===c.body.clientNonce
  &&closed.senderUserId===c.review.accountUid&&closed.recipientUserId===c.body.recipientUserId
  &&closed.conversationId===c.body.conversationId&&closed.amountUsdCents===c.review.amountUsdCents;
}
/** The installed SDK's connected Wallet operation. These retained HTTP originals
 * are observations, never native financial-root receipts or edge commits. */
export function createWalletSend(input:{onInterrupted?():void;ownerReceizId:string;assertOpen():void;assertNoOtherPending(continuingFundingNonce?:string):Promise<void>;onRecorded?(response:unknown,accountUid:string):Promise<void>;afterRecorded?(response:unknown,accountUid:string):Promise<void>;lock<T>(operation:()=>Promise<T>):Promise<T>;store:{read():Promise<unknown>;write(next:WalletSendState,previous:unknown):Promise<void>};connect(readOnly?:boolean):Promise<{client:WalletClient;accountUid:string}>;funding?:{begin(amount:string,referenceId:string,context?:CheckoutContext):Promise<CardCheckout>;check(checkout:CardCheckout,beforeCredit:()=>Promise<void>):Promise<CardDepositStatus>}}){
 const held=new WeakSet<WalletSendReview>();
 const digest=async(value:unknown)=>(await loadReceiz()).digestReceizCanonicalV122(value);
 const withoutDigest=(r:WalletSendReview)=>Object.fromEntries(Object.entries(r).filter(([k])=>k!=='digest'));
 async function read(){
  input.assertOpen();const raw=await input.store.read();input.assertOpen();if(raw==null)return null;const s=object(raw);
  if(s.schema!=='bank.wallet-sends.v1'||s.authority!=='wallet-observation'||!Array.isArray(s.history)||s.history.length>1000)throw Error('BANK_WALLET_CHECKPOINT_INVALID');
  for(const item of [...s.history,s.current]){const c=object(item),r=object(c.review) as WalletSendReview,b=object(c.body),recipientId=checkpointRecipient(r,b,c.recipientResolution);
   if(r.schema!=='bank.wallet-send-review.v1'||r.ownerReceizId!==input.ownerReceizId||!uuid(r.accountUid)||!uuid(recipientId)||r.accountUid===recipientId||!uuid(r.clientNonce)||!integer(r.amountUsdCents,true)||r.digest!==await digest(withoutDigest(r))||!uuid(b.conversationId)||(r.conversationId!==undefined&&(!uuid(r.conversationId)||r.conversationId!==b.conversationId))||b.clientNonce!==r.clientNonce||b.recipientUserId!==recipientId||b.unit!=='usd'||b.amountUsd!==dollars(r.amountUsdCents)||Object.keys(b).sort().join('|')!==['amountUsd','clientNonce','conversationId','recipientUserId','unit',...(r.note===undefined?[]:['note','noteVisibility']),...(r.booking?['booking']:[])].sort().join('|')||normalizeNote(r.note)!==r.note||b.note!==r.note||(r.note!==undefined&&b.noteVisibility!=='public')||!['unknown','recorded','not-sent','funding'].includes(c.status))throw Error('BANK_WALLET_CHECKPOINT_INVALID');
   if(r.booking!==undefined&&(!sameBookingCheckout(r.booking,b.booking)||readBookingCheckoutContext(r.booking).operationId!==r.clientNonce||!r.note))throw Error('BANK_WALLET_BOOKING_MISMATCH');
   if(r.cardFundingLimitUsdCents!==undefined&&(!integer(r.cardFundingLimitUsdCents)||BigInt(r.cardFundingLimitUsdCents)>10000000n))throw Error('BANK_WALLET_FUNDING_INVALID');
   if(r.fundingPreference!==undefined&&r.fundingPreference!=='card'||r.checkoutContext&&!validCheckoutContext(r.checkoutContext,r.clientNonce,r.booking))throw Error('BANK_WALLET_CHECKPOINT_INVALID');
   if(r.recipientAvatarUrl!==undefined&&profileAvatarUrl(r.recipientAvatarUrl)!==r.recipientAvatarUrl)throw Error('BANK_WALLET_CHECKPOINT_INVALID');
   if(originalPurchaseRefusals.has(c.reason??'')&&!r.note?.startsWith('bank.original.v1:'))throw Error('BANK_WALLET_NOTE_MISMATCH');
   quote(r.quote,r.amountUsdCents);if(c.status==='recorded')recorded(c.record,c as Checkpoint);if(c.status==='not-sent'&&!['wallet_transfer_cancelled','wallet_insufficient_funds','wallet_funding_changed','invalid_token','insufficient_scope','access_denied','public_note_unavailable','card_unpaid','card_expired','card_cancelled','calendar_booking_closed','merchant_counter_closed','merchant_counter_payment_mismatch',...originalPurchaseRefusals].includes(c.reason))throw Error('BANK_WALLET_CHECKPOINT_INVALID');
   if(c.status==='not-sent'&&c.reason==='wallet_transfer_cancelled'&&!cancelled(c.record,c as Checkpoint))throw Error('BANK_WALLET_CHECKPOINT_INVALID');
   if(c.reason==='calendar_booking_closed'&&!r.booking)throw Error('BANK_WALLET_CHECKPOINT_INVALID');if(['merchant_counter_closed','merchant_counter_payment_mismatch'].includes(c.reason)&&parseFixedSalePaymentNote(r.note)?.clientNonce!==r.clientNonce)throw Error('BANK_WALLET_CHECKPOINT_INVALID');
   if((c.status==='funding'||r.fundingPreference==='card')&&!c.funding)throw Error('BANK_WALLET_FUNDING_INVALID');
   if(c.funding){const f=object(c.funding);
    if(!['reviewing','creating','ready','credited'].includes(f.stage)||!integer(f.amountUsdCents,true))throw Error('BANK_WALLET_FUNDING_INVALID');
    if(r.fundingPreference==='card'){if(f.approvalDigest!==r.digest||f.refusal!==undefined||f.stage==='reviewing'||f.amountUsdCents!==r.amountUsdCents||f.shortfallUsdCents!==r.amountUsdCents)throw Error('BANK_WALLET_FUNDING_INVALID');}
    else{const refusal=object(f.refusal);if(f.approvalDigest!==undefined||refusal.status!=='not-submitted'||refusal.clientNonce!==r.clientNonce||refusal.error!=='wallet_insufficient_funds')throw Error('BANK_WALLET_FUNDING_INVALID');}
    if(f.stage==='reviewing'){if(f.amountUsdCents!==r.amountUsdCents||f.shortfallUsdCents!==undefined||f.checkout!==undefined)throw Error('BANK_WALLET_FUNDING_INVALID');}
    else{if(BigInt(f.amountUsdCents)<50n||BigInt(f.amountUsdCents)>10000000n)throw Error('BANK_WALLET_FUNDING_INVALID');
     // Older pending checkouts retain their already-approved full amount.
     if(f.shortfallUsdCents===undefined){if(f.amountUsdCents!==r.amountUsdCents)throw Error('BANK_WALLET_FUNDING_INVALID');}
     else if(!integer(f.shortfallUsdCents,true)||BigInt(f.shortfallUsdCents)>BigInt(r.amountUsdCents)||BigInt(f.amountUsdCents)!==(BigInt(f.shortfallUsdCents)<50n?50n:BigInt(f.shortfallUsdCents)))throw Error('BANK_WALLET_FUNDING_INVALID');
     if(f.stage!=='creating')parseCardCheckout({ok:true,checkout:{...object(f.checkout),mode:'embedded',currency:'usd'}},f.amountUsdCents);
    }if(['unknown','recorded'].includes(c.status)&&f.stage!=='credited')throw Error('BANK_WALLET_FUNDING_INVALID');
   }
  }return s as WalletSendState;
 }
 const outcome=(c:Checkpoint):WalletSendOutcome=>c.status==='recorded'?recorded(c.record,c):c.status==='not-sent'?{status:'not-sent',clientNonce:c.body.clientNonce,reason:c.reason!}:c.status==='funding'?{status:'funding',clientNonce:c.body.clientNonce,stage:c.funding!.stage,amountUsdCents:c.review.amountUsdCents,...(c.funding!.stage==='reviewing'?{}:{cardAmountUsdCents:c.funding!.amountUsdCents,shortfallUsdCents:c.funding!.shortfallUsdCents??c.funding!.amountUsdCents}),recipientLabel:c.review.recipientLabel,...(c.funding!.checkout?{checkout:{...c.funding!.checkout}}:{})}:{status:'unknown',clientNonce:c.body.clientNonce};
 // onRecorded admits/publishes accepted effects; only afterRecorded is optional.
 async function retainRecorded(s:WalletSendState,raw:unknown,result:WalletSendOutcome,response?:unknown):Promise<WalletSendOutcome>{
  await input.store.write({...s,current:{...s.current,status:'recorded',record:raw}},s);input.assertOpen();
  try{await input.onRecorded?.(response,s.current.review.accountUid);}catch{/* Retained payment remains terminal if presentation is unavailable. */}
  void Promise.resolve().then(()=>input.afterRecorded?.(response,s.current.review.accountUid)).catch(()=>{});
  return result;
 }
 async function lookup(s:WalletSendState,context:Awaited<ReturnType<typeof input.connect>>,response?:unknown):Promise<WalletSendOutcome>{
  input.assertOpen();if(context.accountUid!==s.current.review.accountUid)throw Error('BANK_WALLET_IDENTITY_CHANGED');
  const raw=await context.client.request(`/api/connect/transfers?clientNonce=${encodeURIComponent(s.current.body.clientNonce)}`,{method:'GET'});input.assertOpen();
  if(cancelled(raw,s.current)){const next:WalletSendState={...s,current:{...s.current,status:'not-sent',reason:'wallet_transfer_cancelled',record:raw}};await input.store.write(next,s);input.assertOpen();return outcome(next.current);}
  if(object(raw).ok===true&&object(raw).found===false){const value=object(raw);if(s.current.review.booking&&sameBookingCheckout(value.booking,s.current.review.booking)&&value.submission?.status==='not-submitted'&&value.submission.clientNonce===s.current.body.clientNonce&&value.submission.error==='calendar_booking_closed'){const next:WalletSendState={...s,current:{...s.current,status:'not-sent',reason:'calendar_booking_closed'}};await input.store.write(next,s);input.assertOpen();return outcome(next.current);}return{status:'unknown',clientNonce:s.current.body.clientNonce};}
  return retainRecorded(s,raw,recorded(raw,s.current),response);
 }
 async function openFunding(s:WalletSendState,context:Awaited<ReturnType<typeof input.connect>>):Promise<WalletSendOutcome>{
  if(s.current.funding!.stage==='reviewing'){
   // Only an explicit zero-write refusal reaches this read. The requested
   // quote is not the available balance; never infer a shortfall from it.
   let available:string;
   try{const raw=await context.client.request('/api/connect/wallet/me',{method:'GET'});input.assertOpen();
    const wallet=parseSharedWallet(raw,s.current.review.accountUid),source=object(object(raw).wallet),sync=object(source.sync);
    // No profile entitlement means account-only is the complete spendable
    // amount. Otherwise an incomplete projection may omit held Settlement.
    const accountOnly=source.creationSigilEntitlementEnabled===false&&sync.source==='account_only'&&sync.lawfulActionProjectionAvailable===true;
    if(sync.lawfulActionProjectionAvailable===false||!wallet.projectionComplete&&!accountOnly)return outcome(s.current);
    available=wallet.totalUsdCents;
   }
   catch{input.assertOpen();return outcome(s.current);}
   const missing=BigInt(s.current.review.amountUsdCents)-BigInt(available);
   if(missing<=0n){const next:WalletSendState={...s,current:{...s.current,status:'unknown',funding:undefined}};await input.store.write(next,s);input.assertOpen();return submit(next,context,false);}
   if(missing>10000000n){const next:WalletSendState={...s,current:{...s.current,status:'not-sent',reason:'wallet_insufficient_funds',funding:undefined}};await input.store.write(next,s);return outcome(next.current);}
   const charge=missing<50n?50n:missing;
   if(s.current.review.cardFundingLimitUsdCents!==undefined&&charge>BigInt(s.current.review.cardFundingLimitUsdCents)){const stopped:WalletSendState={...s,current:{...s.current,status:'not-sent',reason:'wallet_funding_changed',funding:undefined}};await input.store.write(stopped,s);return outcome(stopped.current);}
   const next:WalletSendState={...s,current:{...s.current,funding:{...s.current.funding!,stage:'creating',shortfallUsdCents:missing.toString(),amountUsdCents:(missing<50n?50n:missing).toString()}}};
   await input.store.write(next,s);input.assertOpen();s=next;
  }
  // The saved approval retains the recipient, public note and original nonce.
  // Its reference locates the retained native checkout after interruption.
  try{
   const args=[dollars(s.current.funding!.amountUsdCents),s.current.body.clientNonce] as const;
   const checkout=parseCardCheckout({ok:true,checkout:{...await (s.current.review.checkoutContext?input.funding!.begin(...args,s.current.review.checkoutContext):input.funding!.begin(...args)),mode:'embedded',currency:'usd'}},s.current.funding!.amountUsdCents);input.assertOpen();
   const next:WalletSendState={...s,current:{...s.current,funding:{...s.current.funding!,stage:'ready',checkout}}};await input.store.write(next,s);return outcome(next.current);
  }catch{input.assertOpen();return outcome(s.current);}
 }
 async function submit(s:WalletSendState,context:Awaited<ReturnType<typeof input.connect>>,allowFunding=true,retrying=false):Promise<WalletSendOutcome>{
  const {body,review}=s.current,originalPurchase=review.note?.startsWith('bank.original.v1:');let acknowledgement:unknown,interrupted=false;
  try{acknowledgement=review.note?await context.client.request(originalPurchase?ORIGINAL_TRANSFER_ROUTE:'/api/connect/transfers/public-note',{method:'POST',body}):await context.client.connect.transfer(body);}catch(error){
   input.assertOpen();interrupted=interruptedPayment(error);const e=error as {status?:number;payload?:Json},p=e.payload;
   const bookingClosed=!!review.booking&&(p?.error==='calendar_booking_closed'||p?.submission?.error==='calendar_booking_closed')&&p?.submission?.status==='not-submitted'&&p.submission.clientNonce===body.clientNonce&&sameBookingCheckout(p.booking,review.booking);
   const originalRefused=originalPurchase&&originalPurchaseRefusals.has(p?.error)&&p?.submission?.status==='not-submitted'&&p.submission.clientNonce===body.clientNonce;
   const counterRefused=!!parseFixedSalePaymentNote(review.note)&&parseFixedSalePaymentNote(review.note)?.clientNonce===body.clientNonce&&['merchant_counter_closed','merchant_counter_payment_mismatch'].includes(p?.error)&&p?.submission?.status==='not-submitted'&&p.submission.clientNonce===body.clientNonce;
   const refused=['wallet_insufficient_funds','wallet_funding_changed'].includes(p?.error)&&p?.submission?.status==='not-submitted'&&p?.submission?.clientNonce===body.clientNonce;
   const denied=[401,403].includes(e.status??0)&&['invalid_token','insufficient_scope','access_denied'].includes(p?.error);
   const unavailable=!!review.note&&[404,405].includes(e.status??0);
   if(refused||!retrying&&(denied||unavailable)||bookingClosed||counterRefused||originalRefused){
    if(refused&&p!.error==='wallet_insufficient_funds'&&input.funding&&!s.current.funding&&allowFunding){
     const next:WalletSendState={...s,current:{...s.current,status:'funding',funding:{stage:'reviewing',amountUsdCents:review.amountUsdCents,refusal:{status:'not-submitted',clientNonce:body.clientNonce,error:'wallet_insufficient_funds'}}}};
     await input.store.write(next,s);input.assertOpen();return openFunding(next,context);
    }
    try{const reason=unavailable?'public_note_unavailable':bookingClosed?'calendar_booking_closed':String(p!.error);await input.store.write({...s,current:{...s.current,status:'not-sent',reason}},s);return{status:'not-sent',clientNonce:body.clientNonce,reason};}catch{/* Preserve unknown if the explicit refusal cannot be retained. */}
   }
  }
  input.assertOpen();
  let result:WalletSendOutcome|undefined;try{result=recorded(acknowledgement,s.current);}catch{/* Only incomplete/foreign originals need the outcome read. */}
  if(result){try{return await retainRecorded(s,acknowledgement,result,acknowledgement);}catch{return{status:'unknown',clientNonce:body.clientNonce};}}
  try{
   const status=await lookup(s,context,acknowledgement);
   if(status.status==='unknown'&&interrupted)input.onInterrupted?.();
   return status;
  }catch(error){
   if(interruptedPayment(error)&&(interrupted||acknowledgement!==undefined))input.onInterrupted?.();
   return{status:'unknown',clientNonce:body.clientNonce};
  }
 }
 return Object.freeze({
  async status():Promise<(WalletSendOutcome&{context?:WalletSendContext})|null>{const s=await read();if(!s)return null;const {review,body}=s.current;return{...outcome(s.current),...(review.conversationId?{context:{conversationId:body.conversationId,accountUid:review.accountUid,recipientUserId:body.recipientUserId,recipientLabel:review.recipientLabel,amountUsdCents:review.amountUsdCents,clientNonce:body.clientNonce}}:{})};},
  async prepare(value:{recipient:string;amountUsdCents:string;note?:string},options?:{conversationId?:string;clientNonce?:string;fundingPreference?:'card';cardFundingLimitUsdCents?:string;checkoutContext?:CheckoutContext;booking?:BookingCheckoutContext}):Promise<WalletSendReview>{return input.lock(async()=>{
   if(options?.conversationId!==undefined&&!uuid(options.conversationId))throw Error('BANK_WALLET_CONVERSATION_INVALID');
   const note=normalizeNote(value.note),booking=options?.booking===undefined?undefined:readBookingCheckoutContext(options.booking);if(booking&&(booking.operationId!==options?.clientNonce||!note))throw Error('BANK_WALLET_BOOKING_MISMATCH');await input.assertNoOtherPending(booking?.operationId);const state=await read();if(state&&['unknown','funding'].includes(state.current.status))throw Error('BANK_EXECUTION_PENDING');if(!integer(value.amountUsdCents,true))throw Error('Enter an amount greater than zero.');
   if(options?.clientNonce!==undefined&&(!uuid(options.clientNonce)||state&&[state.current,...state.history].some(c=>c.review.clientNonce===options.clientNonce)))throw Error('BANK_WALLET_NONCE_ALREADY_USED');
   if(options?.cardFundingLimitUsdCents!==undefined&&(!integer(options.cardFundingLimitUsdCents)||BigInt(options.cardFundingLimitUsdCents)>10000000n))throw Error('BANK_WALLET_FUNDING_INVALID');
   if(options?.fundingPreference!==undefined&&options.fundingPreference!=='card')throw Error('BANK_WALLET_FUNDING_INVALID');
   if(options?.fundingPreference==='card'){if(!input.funding)throw Error('BANK_WALLET_FUNDING_UNAVAILABLE');parseDepositDollars(dollars(value.amountUsdCents));}
   if(options?.checkoutContext&&!validCheckoutContext(options.checkoutContext,options.clientNonce,booking))throw Error('BANK_WALLET_CHECKPOINT_INVALID');
   const email=recipientEmail(value.recipient),alias=email??parseReceivingUsername(value.recipient)??value.recipient.trim().toLowerCase();
   if(!email&&!parseReceivingUsername(alias)&&!uuid(alias))throw Error('Enter a Receiz ID or email.');
   if(email&&(options?.conversationId!==undefined||booking))throw Error('BANK_WALLET_RECIPIENT_UNAVAILABLE');
   const context=await input.connect();input.assertOpen();if(!uuid(context.accountUid))throw Error('BANK_WALLET_IDENTITY_CHANGED');
   if(uuid(alias)&&alias===context.accountUid)throw Error('BANK_WALLET_RECIPIENT_UNAVAILABLE');
   // Both reads use already validated, independent inputs. A quote is advisory;
   // it never submits a payment, creates a conversation or changes funding.
   const quoteRead=context.client.request(`/api/connect/transfers?amountUsd=${dollars(value.amountUsdCents)}`,{method:'GET'}).then(value=>({value}),error=>({error}));
   let userId:string|undefined=email?undefined:alias,label=alias,avatarUrl:string|null=null;
   if(!email&&!uuid(alias)){const found=object(await context.client.request(`/api/chat/users/search?q=${encodeURIComponent(receivingUsernameSearch(alias))}`,{method:'GET'}));input.assertOpen();
    const match=found.ok===true&&Array.isArray(found.users)?selectReceivingUsername(found.users.filter((u:Json)=>u&&typeof u==='object'&&typeof u.username==='string'&&typeof u.userId==='string'&&typeof u.kind==='string'),alias):null;
    if(!match)throw Error('BANK_WALLET_RECIPIENT_UNAVAILABLE');userId=match.userId;label=`@${match.username}`;avatarUrl=profileAvatarUrl(match.avatarUrl);
   }
   if(userId===context.accountUid)throw Error('BANK_WALLET_RECIPIENT_UNAVAILABLE');
   const quoted=await quoteRead;if('error'in quoted)throw quoted.error;const raw=object(quoted.value);input.assertOpen();if(raw.ok!==true||raw.senderUserId!==context.accountUid)throw Error('BANK_WALLET_IDENTITY_CHANGED');if(note&&raw.capabilities?.publicTransferNotes!==true)throw Error('BANK_WALLET_PUBLIC_NOTE_UNAVAILABLE');
   const recipient:WalletSendRecipient=email?{recipientEmail:email}:{recipientUserId:userId!};
   const preview={schema:'bank.wallet-send-review.v1' as const,ownerReceizId:input.ownerReceizId,accountUid:context.accountUid,...recipient,recipientLabel:label,...(options?.conversationId?{conversationId:options.conversationId}:{}),...(avatarUrl?{recipientAvatarUrl:avatarUrl}:{}),amountUsdCents:value.amountUsdCents,clientNonce:options?.clientNonce??crypto.randomUUID(),...(note?{note}:{}),...(options?.fundingPreference?{fundingPreference:options.fundingPreference}:{}),...(options?.cardFundingLimitUsdCents!==undefined?{cardFundingLimitUsdCents:options.cardFundingLimitUsdCents}:{}),...(options?.checkoutContext?{checkoutContext:Object.freeze({...options.checkoutContext})}:{}),...(booking?{booking}:{}),quote:Object.freeze(quote(raw.quote,value.amountUsdCents))};
   const review=Object.freeze({...preview,digest:await digest(preview)});input.assertOpen();held.add(review);return review;
  });},
  async execute(review:WalletSendReview,confirmation:string):Promise<WalletSendOutcome>{return input.lock(async()=>{
   input.assertOpen();if(!held.has(review)||confirmation!==review.digest)throw Error('BANK_WALLET_EXACT_CONFIRMATION_REQUIRED');await input.assertNoOtherPending(review.booking?.operationId);const previous=await read();if(previous&&['unknown','funding'].includes(previous.current.status))throw Error('BANK_EXECUTION_PENDING');
   const context=await input.connect();input.assertOpen();if(context.accountUid!==review.accountUid)throw Error('BANK_WALLET_IDENTITY_CHANGED');
   let conversationId=review.conversationId,recipientUserId=review.recipientUserId,recipientResolution:RecipientResolution|undefined;
   if(!conversationId){const response=object(await context.client.request('/api/chat/conversations',{method:'POST',body:{kind:'dm',participantUserIds:review.recipientEmail?[]:[review.recipientUserId],participantEmails:review.recipientEmail?[review.recipientEmail]:[],aiAgentIds:[],defaultAiId:null,title:null}}));input.assertOpen();
    if(response.ok!==true||!uuid(response.conversation?.id))throw Error('BANK_WALLET_RECIPIENT_UNAVAILABLE');conversationId=response.conversation.id;
    if(review.recipientEmail){const resolved=object(response.recipient);if(resolved.email!==review.recipientEmail||!uuid(resolved.userId)||resolved.userId===context.accountUid)throw Error('BANK_WALLET_RECIPIENT_UNAVAILABLE');recipientUserId=resolved.userId;recipientResolution={email:review.recipientEmail,userId:resolved.userId,conversationId:conversationId!};}}
   if(!uuid(recipientUserId)||recipientUserId===context.accountUid)throw Error('BANK_WALLET_RECIPIENT_UNAVAILABLE');
   const body:WalletTransferBody={conversationId:conversationId!,recipientUserId,unit:'usd',amountUsd:dollars(review.amountUsdCents),clientNonce:review.clientNonce,...(review.note?{note:review.note,noteVisibility:'public' as const}:{}),...(review.booking?{booking:review.booking}:{})};
   const card=review.fundingPreference==='card';
   const next:WalletSendState={schema:'bank.wallet-sends.v1',authority:'wallet-observation',current:{review,body,...(recipientResolution?{recipientResolution}:{}),status:card?'funding':'unknown',...(card?{funding:{stage:'creating' as const,amountUsdCents:review.amountUsdCents,shortfallUsdCents:review.amountUsdCents,approvalDigest:review.digest}}:{})},history:previous?[...previous.history,previous.current]:[]};if(next.history.length>1000)throw Error('BANK_WALLET_CAPACITY');
   await input.store.write(next,previous);input.assertOpen();held.delete(review);
   return card?openFunding(next,context):submit(next,context);
  });},
  async resumeFunding(clientNonce?:string):Promise<WalletSendOutcome|null>{return input.lock(async()=>{
   let s=await read();if(clientNonce!==undefined&&(!s||s.current.body.clientNonce!==clientNonce))throw Error('BANK_WALLET_ATTEMPT_CHANGED');if(!s)return null;if(s.current.status!=='funding')return outcome(s.current);if(!input.funding)throw Error('BANK_WALLET_FUNDING_UNAVAILABLE');
   await input.assertNoOtherPending(s.current.body.clientNonce);
   const context=await input.connect();input.assertOpen();if(context.accountUid!==s.current.review.accountUid)throw Error('BANK_WALLET_IDENTITY_CHANGED');
   if(['reviewing','creating'].includes(s.current.funding!.stage))return openFunding(s,context);
   if(s.current.funding!.stage==='ready'){
    let credited=false;
    const status=await input.funding.check(s.current.funding!.checkout!,async()=>{
     input.assertOpen();const next:WalletSendState={...s!,current:{...s!.current,funding:{...s!.current.funding!,stage:'credited'}}};await input.store.write(next,s);s=next;credited=true;
    });input.assertOpen();
    if(status.status!=='credited'){
     if(status.status==='expired'||status.status==='unpaid'){const next:WalletSendState={...s,current:{...s.current,status:'not-sent',reason:`card_${status.status}`}};await input.store.write(next,s);return outcome(next.current);}
     return outcome(s.current);
    }
    if(!credited)throw Error('BANK_WALLET_FUNDING_CREDIT_NOT_RETAINED');
   }
   const next:WalletSendState={...s,current:{...s.current,status:'unknown'}};await input.store.write(next,s);input.assertOpen();return submit(next,context);
  });},
  async cancelFunding(clientNonce?:string):Promise<void>{return input.lock(async()=>{const s=await read();if(!s||s.current.status!=='funding'||clientNonce!==undefined&&s.current.body.clientNonce!==clientNonce)throw Error('BANK_WALLET_FUNDING_NOT_PENDING');await input.store.write({...s,current:{...s.current,status:'not-sent',reason:'card_cancelled'}},s);});},
  async resolve(approved=false,clientNonce?:string):Promise<WalletSendOutcome|null>{return input.lock(async()=>{const s=await read();if(clientNonce!==undefined&&(!s||s.current.body.clientNonce!==clientNonce))throw Error('BANK_WALLET_ATTEMPT_CHANGED');if(!s)return null;if(s.current.status!=='unknown')return outcome(s.current);if(!approved)throw Error('BANK_WALLET_RECOVERY_CONSENT_REQUIRED');return lookup(s,await input.connect(true));});},
  async resumeDeferred(clientNonce:string):Promise<WalletSendOutcome|null>{
   return input.lock(async()=>{
    const s=await read();
    if(!s)return null;
    if(input.funding||s.current.body.clientNonce!==clientNonce||s.current.review.fundingPreference||s.current.review.booking||s.current.review.checkoutContext)
     throw Error('BANK_WALLET_ATTEMPT_CHANGED');
    if(s.current.status!=='unknown')return outcome(s.current);
    await input.assertNoOtherPending();
    const context=await input.connect();
    const result=await lookup(s,context);
    return result.status==='unknown'?submit(s,context,false,true):result;
   });
  },
  async cancel(approved=false,clientNonce?:string):Promise<WalletSendOutcome|null>{return input.lock(async()=>{
   const s=await read();if(clientNonce!==undefined&&(!s||s.current.body.clientNonce!==clientNonce))throw Error('BANK_WALLET_ATTEMPT_CHANGED');
   if(!s)return null;if(s.current.status!=='unknown')return outcome(s.current);
   if(!approved)throw Error('BANK_WALLET_CANCELLATION_CONSENT_REQUIRED');
   if(s.current.review.booking)throw Error('BANK_WALLET_BOOKING_CANCELLATION_REQUIRED');
   const context=await input.connect();input.assertOpen();if(context.accountUid!==s.current.review.accountUid)throw Error('BANK_WALLET_IDENTITY_CHANGED');
   const raw=await context.client.request('/api/connect/transfers/cancel',{method:'POST',body:s.current.body});input.assertOpen();
   if(cancelled(raw,s.current)){const next:WalletSendState={...s,current:{...s.current,status:'not-sent',reason:'wallet_transfer_cancelled',record:raw}};await input.store.write(next,s);input.assertOpen();return outcome(next.current);}
   return retainRecorded(s,raw,recorded(raw,s.current));
  });},
  async exportRecord(){const s=await read();if(!s||s.current.status!=='recorded')throw Error('BANK_WALLET_RECORDED_RESULT_REQUIRED');return{bytes:new TextEncoder().encode(JSON.stringify({schema:s.schema,authority:s.authority,current:s.current})),filename:`wallet-${s.current.body.clientNonce}.receiz-wallet-observation.json`};},
  async retainedResult(clientNonce:string){if(!uuid(clientNonce))throw Error('BANK_WALLET_NONCE_INVALID');const s=await read(),c=s&&[s.current,...s.history].find(c=>c.body.clientNonce===clientNonce);if(!c)return null;
   const result=outcome(c);let receipt:WalletSendReceipt|null=null;
   if(result.status==='recorded'){const source=object(c.record),at=source.transfer?.createdAt??source.source?.transfer?.created_at;receipt={transferId:result.transferId,clientNonce,senderUserId:c.review.accountUid,recipientUserId:c.body.recipientUserId,amountUsdCents:c.review.amountUsdCents,recordedAt:typeof at==='string'&&Number.isFinite(Date.parse(at))?at:null};}
   return{outcome:result,receipt,fundingSessionId:c.funding?.checkout?.sessionId,...(c.review.note?{note:c.review.note}:{}),...(c.review.booking?{booking:c.review.booking}:{})};},
  discard(review:WalletSendReview){held.delete(review);},
 });
}
export type WalletSend=ReturnType<typeof createWalletSend>;
