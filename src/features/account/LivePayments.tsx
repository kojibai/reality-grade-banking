import type {DeferredWalletSendReview} from '../../receiz/wallet-send-deferred';
import {useDeviceOffline} from '../../core/useDeviceOffline';
import StoreManagement from './counter/StoreManagement';
import {InlineOpening} from '../../components/InlineOpening';
import {receivingUsernameForIdentity,selectReceivingUsername} from '../../../native/receiz/app/lib/profile/receivingUsername.js';
import {CopyFeedbackIcon,useCopyFeedback} from '../../components/CopyFeedback';
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Radio, Share2, ShieldCheck } from 'lucide-react';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { SharedWallet } from '../../receiz/shared-wallet';
import {buildCheckoutRequest} from '../../receiz/checkout-request';
import { AmountInput } from '../../components/AmountInput';
import { buildPaymentRequest, publicReceizId, type PaymentRequest } from '../../receiz/payment-request';
import { paymentQr, paymentQrPath } from '../../receiz/payment-qr';
import { publicAccountUsername } from '../../receiz/receiving-username';
import { verifyPaymentTag, type BankNfcConstructor } from '../../receiz/payment-nfc';
import { OfflineNotes } from '../notes/OfflineNotes';
import { WalletSendOperation } from './WalletSendOperation';
import type { PublicMarketItem } from '../../receiz/public-market';
import { SendHeldOwnership } from '../assets/SendHeldOwnership';
import { useHeldAssetSources } from '../assets/useHeldAssetSources';
import { bankOperationDollars } from '../../receiz/bank-operations';
import { PaymentScanner } from './PaymentScanner';
import {RecipientInput} from './RecipientInput';
import {PaymentTools} from './PaymentTools';
import {conversationPeople} from '../../receiz/people-search';
import {DeferredWalletPayments,FundedWalletReceive,FundedWalletSend} from './FundedWalletPayments';
const WitnessedWalletPanel = lazy(() => import('./WitnessedWalletPanel'));
function WitnessedWalletEntrance({identity,onRefresh}:{identity:OpenIdentity;onRefresh:()=>void}) {
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="text-button" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>Pay offline with a witness</button>
    {open&&<Suspense fallback={<p className="body-copy small-copy" role="status">Opening Wallet…</p>}>
      <WitnessedWalletPanel identity={identity} onRefresh={onRefresh}/>
    </Suspense>}
  </>;
}

import type {FundedWalletReview} from '../../receiz/funded-wallet';
const subscribeReceivingName=(listener:()=>void)=>{
  window.addEventListener('bankeiz:profile-updated',listener);
  return()=>window.removeEventListener('bankeiz:profile-updated',listener);
};
import {ReceivingHelp,type ReceivingHelpInput} from '../adoption/ReceivingHelp';

const Invoice=lazy(()=>import('../invoices/InvoiceComposer').then(module=>({default:module.InvoiceComposer})));
const Counter=lazy(()=>import('./MerchantCounter').then(module=>({default:module.MerchantCounter})));

// Only the standard QR artwork survives a close. Rebuild the canonical URL
// each time so address changes and custom amounts never reuse stale artwork.
const receivingQr = new WeakMap<OpenIdentity,{url:string;path:string}>();

export function LiveReceive({ identity, onRefresh = () => {}, active = true, initialLinkMode='send', initialToolsMode='button', linkedPayment, onLinkedPaymentSaved }: { identity: OpenIdentity; onRefresh?: () => void; active?: boolean; initialLinkMode?:'send'|'checkout';initialToolsMode?:'button'|'checkout';linkedPayment?:string;onLinkedPaymentSaved?:()=>void }) {
  const offline=useDeviceOffline();
  const receiveOptionsHeading=useId();
  const [noteMode, setNoteMode] = useState(false),[counterMode,setCounterMode]=useState(false),[invoiceMode,setInvoiceMode]=useState(false),[storeMode,setStoreMode]=useState(false);
  const [linkMode,setLinkMode]=useState<'send'|'checkout'>(initialLinkMode);
  const heldName=useSyncExternalStore(subscribeReceivingName,()=>publicAccountUsername(identity.knownReceivingUsername?.()),()=>null);
  const offlineCoordinate=!heldName&&offline&&linkMode==='send'&&identity.fundedWallet?publicReceizId(identity.binding.artifactOwnerReceizId):null;
  const [amount, setAmount] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [tagWritten, setTagWritten] = useState(false), [tagHelp, setTagHelp] = useState(false); const nfc = useRef<AbortController | null>(null);
  const [receiving,setReceiving]=useState<{identity:OpenIdentity|null;username:string|null;pending:boolean;error:string}>({identity:null,username:null,pending:false,error:''}),[receivingAttempt,setReceivingAttempt]=useState(0);
  useEffect(()=>{
    if(linkedPayment||heldName||offlineCoordinate||!identity.prepareReceivingUsername)return;
    let active=true;setReceiving({identity,username:null,pending:true,error:''});
    void Promise.resolve().then(()=>identity.prepareReceivingUsername!()).then(value=>{if(!active)return;const username=publicReceizId(value)?.slice(0,-10)??null;setReceiving({identity,username,pending:false,error:username?'':'Your public receiving ID is still being prepared. Try again.'});},()=>{if(active)setReceiving({identity,username:null,pending:false,error:'Your public receiving ID could not be prepared yet. Try again.'});});
    return()=>{active=false;};
  },[identity,receivingAttempt,heldName,offlineCoordinate,linkedPayment]);
  useEffect(() => () => nfc.current?.abort(), []);
  const receivingPending=!heldName&&!offlineCoordinate&&!!identity.prepareReceivingUsername&&(receiving.identity!==identity||receiving.pending);
  const canonical = heldName??(identity.prepareReceivingUsername?(receiving.identity===identity?receiving.username??'':''):(publicAccountUsername(identity.accountUsername?.())??publicAccountUsername(identity.username)??''));
  const coordinate = offlineCoordinate??receivingUsernameForIdentity(canonical,identity.username??'');
  const nearbyAccount = identity.nearbyWalletReceive ? identity.walletReceivingAddress?.() ?? undefined : undefined;
  const request = useMemo(() => {
    try {
      if(!coordinate)throw Error('Open your Wallet connection to obtain your public Receiz ID.');
      const link=linkMode==='checkout'?buildCheckoutRequest(canonical,amount):buildPaymentRequest(coordinate,amount);
      const url=linkMode==='send'&&nearbyAccount?buildPaymentRequest(coordinate,amount,nearbyAccount):link;
      const standard=!amount&&linkMode==='send';
      const cached=standard?receivingQr.get(identity):undefined;
      if(cached?.url===url)return {link,nfcUrl:link,path:cached.path,error:''};
      const path=paymentQrPath(paymentQr(url));
      if(standard)receivingQr.set(identity,{url,path});
      return {link,nfcUrl:link,path,error:''};
    } catch(cause) {
      return {link:'',nfcUrl:'',path:'',error:cause instanceof Error?cause.message:'This request could not be created.'};
    }
  }, [identity,coordinate,canonical,amount,linkMode,nearbyAccount]);
  const receivingError=(!heldName&&!offlineCoordinate&&receiving.identity===identity&&receiving.error)||request.error;
  const addressCopy=useCopyFeedback(amount?request.link:coordinate),linkCopy=useCopyFeedback(request.link),nfcCopy=useCopyFeedback(request.nfcUrl);
  const copy = async () => { try { await navigator.clipboard.writeText(amount?request.link:coordinate); setNotice('');addressCopy.confirm(); } catch { addressCopy.clear();setNotice('Select and copy your receiving ID below.'); } };
  const linkCopied = linkCopy.copied;
  const copyLink = async () => { try { await navigator.clipboard.writeText(request.link); setNotice('');linkCopy.confirm(); } catch { linkCopy.clear();setNotice('Select and copy your payment link below.'); } };
  const share = async () => { try { if (navigator.share) await navigator.share({title:amount?'Payment request':'Payment link',url:request.link}); else await copyLink(); } catch (cause) { if (!(cause instanceof Error && cause.name === 'AbortError')) setNotice('Sharing is unavailable. Copy your payment link below.'); } };
  const writeTag = async () => { const Reader = (window as unknown as { NDEFReader?: BankNfcConstructor }).NDEFReader; if (!Reader || !isSecureContext) { setTagHelp(true); setNotice('This browser cannot write NFC tags. Use the NFC URL below in your tag writer as a URL record, or open this bank in Chrome on an NFC-enabled Android phone.'); return; } if (busy) return; setBusy(true); nfc.current?.abort(); const controller = new AbortController(); nfc.current = controller; setNotice('Hold a writable NFC tag near your phone.'); try { await new Reader().write({ records: [{ recordType: 'url', data: request.nfcUrl }] }, { signal: controller.signal }); if (!controller.signal.aborted) { setTagWritten(true); setNotice('Tag ready. A tap opens your bank payment request.'); } } catch (cause) { if (!controller.signal.aborted) setNotice(cause instanceof Error && cause.name === 'NotAllowedError' ? 'Allow NFC access to program this tag.' : 'The tag could not be written. Try a writable tag or use your QR code.'); } finally { if (!controller.signal.aborted) setBusy(false); } };
  useEffect(() => { nfc.current?.abort(); setBusy(false); setTagWritten(false); }, [request.link]);
  const verifyTag = async () => { const Reader = (window as unknown as { NDEFReader?: BankNfcConstructor }).NDEFReader; if (!Reader || busy) return; const controller = new AbortController(); nfc.current?.abort(); nfc.current = controller; setBusy(true); setNotice('Hold the programmed tag near your phone again.'); try { await verifyPaymentTag(Reader, request.nfcUrl, controller.signal); if (!controller.signal.aborted) setNotice('Verified. This tag opens your exact bank payment request.'); } catch (error) { if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : 'The tag could not be verified.'); } finally { controller.abort(); if (nfc.current === controller) setBusy(false); } };
  if(linkedPayment)return <FundedWalletReceive key={'linked-wallet:'+identity.binding.artifactSha256} identity={identity}
    offline={offline} onRefresh={onRefresh} linkedPayment={linkedPayment} onLinkedPaymentSaved={onLinkedPaymentSaved}/>;
  if(storeMode)return <StoreManagement identity={identity} username={canonical} onBack={()=>setStoreMode(false)}/>;
  if(invoiceMode)return <Suspense fallback={<p className="body-copy" role="status">Opening invoice editor…</p>}><Invoice identity={identity} active={active} onBack={()=>setInvoiceMode(false)}/></Suspense>;
  if(counterMode)return <Suspense fallback={<p className="body-copy"><InlineOpening label="Preparing Counter"/></p>}><Counter identity={identity} visible={active} onBack={()=>setCounterMode(false)}/></Suspense>;
  if (noteMode) return <OfflineNotes identity={identity} mode="deposit" allowCurrencyNotes onBack={() => setNoteMode(false)} onRefresh={onRefresh} />;
  return <div className="receive-options">
    <h1 className="sheet-hero receive-heading">Your value has a home.</h1>
    <p className="body-copy receive-intro">Share a link or show this QR code.</p>
    <div className="segmented receive-link-modes" role="group" aria-label="Payment link type"><button type="button" aria-pressed={linkMode==='send'} className={linkMode==='send'?'active':''} onClick={()=>setLinkMode('send')}>Send link</button><button type="button" aria-pressed={linkMode==='checkout'} className={linkMode==='checkout'?'active':''} onClick={()=>setLinkMode('checkout')}>Checkout link</button></div>
    <div className="receiving-card receive-payment-card">{request.path ? <svg viewBox="0 0 61 61" className="payment-qr" role="img" aria-label="Your payment QR"><rect width="61" height="61" fill="#fff" /><path d={request.path} fill="#142d50" /></svg> : <ShieldCheck size={45} />}<span>Your receiving address</span><strong className="receiving-coordinate">{coordinate||(receivingPending?'Preparing Receiz ID…':'Receiz ID unavailable')}</strong></div>
    {request.link&&<div className="receive-payment-link">
      <div>
        <a className="payment-link" href={request.link}>{request.link.replace(/^https:\/\//,'')}</a>
        <button type="button" className="text-button receive-link-copy" aria-label={linkCopied?'Payment link copied':'Copy payment link'} data-copied={linkCopied} onClick={()=>void copyLink()}>
          <CopyFeedbackIcon copied={linkCopied} size={15}/>{linkCopied?'Copied':'Copy link'}
        </button>
      </div>
    </div>}
    {active&&identity.fundedWallet&&<FundedWalletReceive key={'nearby-wallet:'+identity.binding.artifactSha256} identity={identity} offline={offline} onRefresh={onRefresh}/>}
    <div className="receive-top-actions" role="group" aria-label="Receive tools">
      <button type="button" className="text-button note-action" onClick={()=>setNoteMode(true)}>Deposit note</button>
      <button type="button" className="text-button note-action" onClick={()=>setCounterMode(true)}>Counter</button>
      {identity.merchantCounter&&<button type="button" className="text-button note-action" onClick={()=>setStoreMode(true)}>Store</button>}
      <button type="button" className="text-button note-action" onClick={()=>setInvoiceMode(true)}>Invoice</button>
    </div>
    <AmountInput label="Request amount (optional)" value={amount} onChange={setAmount} dollars />
    {!receivingPending && receivingError && <p role="alert" className="error-message">{receivingError}</p>}
    {identity.prepareReceivingUsername&&!receivingPending&&!coordinate&&<button className="secondary-button" onClick={()=>setReceivingAttempt(value=>value+1)}>Try receiving ID again</button>}
    <button className="primary-button" disabled={!request.link} onClick={() => void share()}><Share2 size={17} />{amount?'Share payment request':'Share payment link'}</button>
    <p className="body-copy small-copy receive-hint">{linkMode==='checkout'?'The payer reviews and pays by card, balance or Note.':'Send opens with your address filled in. The payer reviews before sending money or ownership.'}</p>
    {notice&&<p className="body-copy" role="status">{notice}</p>}

    <section className="receive-section" aria-labelledby={receiveOptionsHeading}>
      <h2 id={receiveOptionsHeading}>Other receiving options</h2>
      <div className="dual-actions"><button className="secondary-button" aria-label={addressCopy.copied?(amount?'Payment request copied':'Address copied'):(amount?'Copy payment request':'Copy address')} disabled={!request.link} onClick={() => void copy()}><CopyFeedbackIcon copied={addressCopy.copied}/>{amount?'Copy payment request':'Copy address'}</button><button className="secondary-button" disabled={!request.link || busy} onClick={() => void writeTag()}><Radio size={17} />{busy ? 'Hold tag nearby…' : 'Set up NFC tag'}</button></div>
      {busy && <button className="text-button" onClick={() => { nfc.current?.abort(); setBusy(false); setNotice('NFC setup cancelled. Your account is unchanged.'); }}>Cancel NFC operation</button>}
      {tagWritten && <button className="secondary-button" disabled={busy} onClick={() => void verifyTag()}>Verify NFC tag</button>}
      {tagHelp&&<div className="nfc-manual-url"><p className="body-copy small-copy">Write this URL record in your NFC tag writer. Test the tag with another phone before sharing it.</p><code className="payment-link">{request.nfcUrl}</code><button aria-label={nfcCopy.copied?'NFC URL copied':'Copy NFC URL'} disabled={!request.nfcUrl} className="text-button" onClick={()=>void navigator.clipboard.writeText(request.nfcUrl).then(()=>{nfcCopy.confirm();setNotice('');}).catch(()=>{nfcCopy.clear();setNotice('Select and copy the NFC URL above.');})}><CopyFeedbackIcon copied={nfcCopy.copied}/>Copy NFC URL</button></div>}
      {active&&identity.witnessedWallet&&<WitnessedWalletEntrance key={'witnessed-wallet:'+identity.binding.artifactSha256} identity={identity} onRefresh={onRefresh}/>}
    </section>

    <PaymentTools username={canonical} amount={amount} initialMode={initialToolsMode}/>
  </div>;
}

export function LiveSend({ identity,onNeurons,onBuyCurrency, active = true, onRefresh = () => {}, initialRequest, initialRecipient, initialMemo='', initialNearbyGuide, marketItems, showcase, onClose: _onClose }: { onNeurons?:()=>void;onBuyCurrency?:(item:PublicMarketItem)=>void;identity?: OpenIdentity; active?: boolean; onRefresh?: () => void; wallet: SharedWallet | null; marketItems?: PublicMarketItem[]; showcase?: PublicMarketItem[]; initialRequest?: PaymentRequest | null;initialMemo?:string; initialNearbyGuide?:{amount?:string}; initialRecipient?: {userId:string;username:string;displayName?:string}; onClose: () => void }) {
  const offline=useDeviceOffline();
  const heldView = useHeldAssetSources(identity, active, 0, identity?.readHeldDeposits ?? null);
  const [nearby,setNearby]=useState(!!initialRequest?.nearbyRecipient),[keepOffline,setKeepOffline]=useState(false);
  const [savedReview,setSavedReview]=useState<{identity:OpenIdentity;review:DeferredWalletSendReview}>();
  const [fundedReview,setFundedReview]=useState<{identity:OpenIdentity;review:FundedWalletReview}>();
  const [noteMode, setNoteMode] = useState<'create'|'deposit'|null>(null);
  const [nearbyGuide,setNearbyGuide]=useState(!!initialNearbyGuide);
  const [recipient, setRecipient] = useState(initialRequest?.recipient ?? initialRecipient?.username ?? ''), [amount, setAmount] = useState(initialNearbyGuide?.amount ?? initialRequest?.amount ?? ''), [mode, setMode] = useState<'value' | 'asset'>('value'), [sendNote,setSendNote]=useState(initialMemo);
  // The displayed handle is presentation. A chat handoff keeps its selected
  // account ID for review even if that handle is renamed or reassigned.
  const [selectedRecipient,setSelectedRecipient]=useState(initialRequest?undefined:initialRecipient);
  const [scannedAccount,setScannedAccount]=useState(initialRequest?.nearbyRecipient);
  function applyPaymentRequest(request:PaymentRequest,fromCamera:boolean){
    setNearby(fromCamera||!!request.nearbyRecipient);
    setSelectedRecipient(undefined);
    setScannedAccount(request.nearbyRecipient);
    setRecipient(request.recipient);
    if(nearbyGuide)setKeepOffline(!!request.nearbyRecipient);
    if(request.amount||!nearbyGuide)setAmount(request.amount??'');
  }
  const retainedContacts=recipient?identity?.knownMessagingDisplay?.():null;
  const retainedRecipient=useMemo(()=>{
    if(!retainedContacts)return null;
    const people=conversationPeople(retainedContacts.inbox,retainedContacts.accountUid);
    return selectReceivingUsername(people.filter((person):person is typeof person & {username:string}=>person.username!==null),recipient);
  },[retainedContacts,recipient]);
  const nearbyAccount=scannedAccount??selectedRecipient?.userId??retainedRecipient?.userId;
  const recipientCoordinate=((offline||keepOffline)&&nearbyAccount)
    ||(selectedRecipient&&recipient===selectedRecipient.username?selectedRecipient.userId:recipient);
  const noteHint=useId();
  const [receivingHelp,setReceivingHelp]=useState(false);
  function useSendNearby(noteAmount:string){
    setNoteMode(null);
    setMode('value');
    setAmount(noteAmount);
    setNearbyGuide(true);
    setNearby(false);
    setKeepOffline(false);
    setScannedAccount(undefined);
    setSelectedRecipient(undefined);
    setRecipient('');
    setSendNote('');
  }
  if (noteMode && identity) return <OfflineNotes identity={identity} mode={noteMode} onBack={() => setNoteMode(null)} backLabel="Back to payment" onRefresh={onRefresh} onUseSendNearby={identity.nearbyWalletReceive?useSendNearby:undefined} />;
  const choices = <>
    <div className={`segmented${mode === 'value' ? '' : ' send-ownership-mode'}`} role="group" aria-label="Send type">
      <button type="button" className={mode === 'value' ? 'active' : ''} aria-pressed={mode === 'value'} onClick={() => setMode('value')}>Send money</button>
      <button type="button" className={mode === 'asset' ? 'active' : ''} aria-pressed={mode === 'asset'} onClick={() => setMode('asset')}>Send ownership</button>
    </div>
  </>;
  if (mode === 'asset' && identity) return <>{choices}
    <SendHeldOwnership key={identity.binding?.artifactSha256} identity={identity} initialDigest=""
      showAllCategories onNeurons={onNeurons} onBuyCurrency={onBuyCurrency} active={active} heldView={identity.readHeldDeposits ? heldView : undefined}
      marketItems={marketItems} showcase={showcase} onRefresh={onRefresh}/>
  </>;
  const request=()=>({amountUsdCents:bankOperationDollars(amount),recipient:recipientCoordinate,note:sendNote});
  const initialReview=fundedReview?.identity===identity?fundedReview?.review:undefined;
  const initialDeferred=savedReview?.identity===identity?savedReview?.review:undefined;
  const useFunded=active&&!!identity?.fundedWallet&&(offline||keepOffline||!!initialReview||!!initialDeferred);
  const returnToSend=()=>{setSavedReview(undefined);setFundedReview(undefined);setKeepOffline(false);};
  const checkFunded=active&&identity?.fundedWallet?{
    async prepare(value:ReturnType<typeof request>){
      try{return await (await identity.fundedWallet!()).review({...value,nearby:false});}
      catch(error){
        if(error instanceof Error&&['BANK_WALLET_ACCOUNT_REQUIRED','BANK_WALLET_DEVICE_REQUIRED','BANK_WALLET_FUNDED_RECIPIENT_REQUIRED'].includes(error.message))return null;
        throw error;
      }
    },
    show(review:FundedWalletReview){setFundedReview({identity,review});},
    fallback:nearbyAccount&&identity.deferredWalletSend&&(!scannedAccount||!retainedRecipient||scannedAccount===retainedRecipient.userId)
      ? {recipient:nearbyAccount,label:selectedRecipient?.displayName??recipient,
          show(review:DeferredWalletSendReview){setSavedReview({identity,review});}}
      : undefined,
  }:undefined;
  const witness=active&&identity?.witnessedWallet&&<WitnessedWalletEntrance key={'witnessed-wallet:'+identity.binding.artifactSha256} identity={identity} onRefresh={onRefresh}/>;
  const fields=<>
    <div className="send-form-heading">
      <h1 className="sheet-hero">{nearbyGuide?'Send nearby.':'Move money. Send it anywhere.'}</h1>
      {identity&&<button type="button" className="text-button send-create-note" onClick={()=>setNoteMode('create')}>Create note</button>}
    </div>
    {nearbyGuide&&<p className="body-copy small-copy" role="status">Scan the recipient’s QR from their Receive screen. Then show them your payment QR. They can save the payment offline and spend the regular-balance portion after they connect to confirm.</p>}
    <AmountInput label="Amount to send" value={amount} onChange={setAmount} dollars />
    <div className="send-recipient"><RecipientInput allowEmail identity={identity} value={recipient} onChange={value=>{if(nearbyGuide)setKeepOffline(false);setNearby(false);setScannedAccount(undefined);setSelectedRecipient(undefined);setRecipient(value);}} onSelect={person=>{if(nearbyGuide)setKeepOffline(false);setNearby(false);setScannedAccount(undefined);setSelectedRecipient(person);setRecipient(person.username);}}/><PaymentScanner compact onRequest={request=>applyPaymentRequest(request,false)} onCameraRequest={request=>applyPaymentRequest(request,true)}/></div>
    <details className="send-note-field"><summary>Add a memo <span>Optional</span></summary><label className="form-field"><span>Payment memo</span><small id={noteHint}>This memo is included with your payment in the public Ledger.</small><textarea aria-label="Payment memo" aria-describedby={noteHint} value={sendNote} onChange={event=>setSendNote(event.target.value)} maxLength={280} rows={2} placeholder="What is this payment for?"/></label></details>
  </>;
  return <>{choices}{useFunded?<FundedWalletSend key={identity!.binding.artifactSha256} identity={identity!} request={()=>{setKeepOffline(true);return {...request(),nearby};}} recipientLabel={selectedRecipient?.displayName??recipient} preferNearby={offline&&!!identity!.deferredWalletSend} onRefresh={onRefresh} initialReview={initialReview} initialDeferred={initialDeferred} onEdit={returnToSend} onNext={returnToSend}>{fields}{witness}</FundedWalletSend>:
  <WalletSendOperation identity={identity} inputKey={JSON.stringify([recipientCoordinate,amount,sendNote])} input={request} fundedReview={checkFunded} onRefresh={onRefresh} secondaryAction={identity&&<>{nearbyAccount&&identity.deferredWalletSend&&<button type="button" className="text-button" onClick={()=>{setNearby(true);setKeepOffline(true);}}>Recipient offline? Create a payment QR</button>}
    <details className="transaction-proof-details receiving-help-entrance"><summary>More receiving options</summary><p className="small-copy">For receiving through another application or institution.</p><button className="receiving-help-launch" type="button" onClick={()=>setReceivingHelp(true)}>Help someone receive</button></details>
    {witness}</>}>{fields}</WalletSendOperation>}
  {active&&identity?.deferredWalletSend&&<DeferredWalletPayments key={'deferred:'+identity.binding.artifactSha256} identity={identity}/> }
  {identity&&receivingHelp&&<ReceivingHelp active={active} key={identity.binding.artifactSha256} identity={identity} initial={{recipient,amount,purpose:sendNote,...(selectedRecipient?{recipientUserId:selectedRecipient.userId,recipientUsername:selectedRecipient.username,recipientName:selectedRecipient.displayName}:{})} satisfies ReceivingHelpInput} onClose={()=>setReceivingHelp(false)} onPay={input=>{const label=input.recipientUserId?input.recipientUsername||input.recipient:input.recipient;if(label!==recipient||input.amount!==amount)setSendNote('');if(nearbyGuide)setKeepOffline(false);setScannedAccount(undefined);setNearby(false);setSelectedRecipient(input.recipientUserId?{userId:input.recipientUserId,username:label}:undefined);setRecipient(label);setAmount(input.amount);}}/>}</>;
}
