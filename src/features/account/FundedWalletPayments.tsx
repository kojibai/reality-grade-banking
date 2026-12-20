import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Download, Minus, Plus, QrCode, Upload } from 'lucide-react';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { WalletRecoveryFile } from '../../receiz/local-financial';
import { readWalletPairing, WALLET_RECEIPT_RETENTION_REQUIRED, WALLET_STALE_ALLOCATION, type FundedWalletReview, type FundedWalletSendResult, type WalletOffer } from '../../receiz/funded-wallet';
import { createOpticalNoteFrames, isOpticalNoteFrame, opticalNotePayloadLimit, readOpticalNoteFrames } from '../../receiz/optical-note-frames';
import { formatMoney } from '../../core/money';
import type { DeferredWalletSendEntry, DeferredWalletSendReview } from '../../receiz/wallet-send-deferred';
import { AmountInput } from '../../components/AmountInput';
import { bankOperationDollars } from '../../receiz/bank-operations';
import { PaymentScanner } from './PaymentScanner';
import { WalletPaymentReview } from './WalletSendOperation';
import { WalletPaymentCode, createNearbyPaymentCode, type NearbyPaymentCode, type OpticalFrames } from './WalletPaymentCode';
import { isNearbyWalletPayment, type NearbyWalletPayment } from '../../receiz/wallet-nearby-consent';
import { nearbyPaymentLinkBytes, readNearbyPaymentLink } from '../../receiz/wallet-nearby-link';
import { walletBalanceNotice, type WalletBalanceNotice } from './wallet-balance-notice';
import {ForwardNoteHandoff} from '../notes/ForwardNoteHandoff';
import type {BankForwardedNote,BankNoteDepositResult,BankNoteImage,BankReceivedNoteDeposit} from '../../receiz/offline-notes';
import {OfflineCashOptions} from './OfflineCashOptions';

function walletRecoveryFile(bytes:Uint8Array,operationId:string){
  return new File([new Uint8Array(bytes)],`bankeiz-wallet-${operationId}.receiz`,{type:'application/octet-stream'});
}

function downloadWalletRecoveryFile(file:File){
  const url=URL.createObjectURL(file),link=document.createElement('a');
  link.href=url;link.download=file.name;
  document.body.append(link);
  try{link.click();}
  finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
}

async function saveWalletRecoveryFile(bytes:Uint8Array,operationId:string){
  const file=walletRecoveryFile(bytes,operationId);
  try{
    if(navigator.share&&navigator.canShare?.({files:[file]})){
      await navigator.share({title:'Wallet recovery file',files:[file]});
      return;
    }
  }catch(cause){if((cause instanceof DOMException||cause instanceof Error)&&cause.name==='AbortError')return;}
  downloadWalletRecoveryFile(file);
}

const walletError=(cause:unknown)=>{
  if(cause instanceof Error){
    if(cause.message===WALLET_RECEIPT_RETENTION_REQUIRED)return 'Wallet couldn’t save the payment proof. Scan the payment again.';
    if(cause.message===WALLET_STALE_ALLOCATION)return 'This balance has older payment history. Use another available balance or scan a newer payment proof.';
    if(cause.message==='BANK_WALLET_FUNDED_RECIPIENT_REQUIRED')return 'No funded offline payment is available for this recipient on this device.';
    if(cause.message==='BANK_WALLET_DEVICE_REQUIRED')return 'This device couldn’t open secure offline Wallet custody.';
    if(cause.message==='BANK_WALLET_MOVE_BACK_AMOUNT')return 'Enter an amount within your available offline balance.';
    if(cause.message==='BANK_WALLET_MOVE_BACK_PENDING')return 'Finish moving back the previous amount first.';
    if(cause.message==='BANK_WALLET_NEARBY_WRONG_RECIPIENT')return 'This payment QR is addressed to another account.';
    if(cause.message==='BANK_WALLET_QUEUE_AMOUNT_UNAVAILABLE')return 'Choose an amount within your last available balance, after pending payments.';
  }
  return 'Wallet could not open or complete this payment. Any accepted payment remains saved on this device.';
};
function readNearbyPacket(bytes:Uint8Array):NearbyWalletPayment|null{
  if(bytes[0]!==123)return null;
  const packet:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  return isNearbyWalletPayment(packet)?packet as NearbyWalletPayment:null;
}
const connectionReplySchema='bankeiz.wallet.confirm-on-connection.v1';
function connectionReply(bytes:Uint8Array, offer:WalletOffer){
  if(bytes[0]!==123)return false;
  const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  return value?.schema===connectionReplySchema&&Object.keys(value).length===2
    && JSON.stringify(value.offer)===JSON.stringify(offer);
}
const pairFrames=(value:unknown)=>createOpticalNoteFrames('wallet',new TextEncoder().encode(JSON.stringify(value)));
const fundedWalletUnavailable=(cause:unknown)=>cause instanceof Error
  && ['BANK_WALLET_ACCOUNT_REQUIRED','BANK_WALLET_DEVICE_REQUIRED'].includes(cause.message);

type OfflineBalance = Awaited<ReturnType<Awaited<ReturnType<NonNullable<OpenIdentity['fundedWallet']>>>['offlineBalance']>>;

export function FundedWalletBalance({identity,onRefresh,onSendNearby}:{identity:OpenIdentity;onRefresh:()=>void;onSendNearby?:()=>void}){
  const [balance,setBalance]=useState<OfflineBalance|null>(null);
  const [online,setOnline]=useState(()=>navigator.onLine!==false);
  const [editing,setEditing]=useState<'add'|'moveBack'|null>(null),[amount,setAmount]=useState('');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[notice,setNotice]=useState<WalletBalanceNotice|null>(null);
  const running=useRef(false),formId=useId();
  useEffect(()=>{
    let active=true;
    const refresh=async()=>{
      setOnline(navigator.onLine!==false);
      try{
        const wallet=await identity.fundedWallet!();
        const current=await wallet.offlineBalance();
        if(active)setBalance(current);
      }catch(cause){if(active&&!running.current)setNotice(walletBalanceNotice(cause,'read'));}
    };
    void refresh();
    window.addEventListener('online',refresh);
    window.addEventListener('offline',refresh);
    return()=>{active=false;window.removeEventListener('online',refresh);window.removeEventListener('offline',refresh);};
  },[identity]);
  const movingBack=balance?.movingBackUsdCents;
  const canEnable=balance?.canEnable===true;
  const canSendNearby=!!identity.nearbyWalletReceive;
  function edit(next:NonNullable<typeof editing>){
    setEditing(editing===next?null:next);setAmount('');setMessage('');setNotice(null);
  }
  async function change(moveBack:boolean){
    if(running.current||navigator.onLine===false||!moveBack&&!canEnable)return;
    running.current=true;setBusy(true);setNotice(null);setMessage('');
    try{
      const wallet=await identity.fundedWallet!();
      if(moveBack){
        const result=await wallet.moveBack(movingBack??bankOperationDollars(amount));
        setMessage(result.status==='published'?'Funds moved back.':'Move back is pending.');
      }else{
        await wallet.prepareOffline(bankOperationDollars(amount));
        setMessage('Ready to send offline.');
      }
      setEditing(null);setAmount('');
      setBalance(await wallet.offlineBalance());
      onRefresh();
    }catch(cause){
      setNotice(walletBalanceNotice(cause,moveBack?'moveBack':'enable'));
      const wallet=await identity.fundedWallet!().catch(()=>null);
      if(wallet)setBalance(await wallet.offlineBalance().catch(()=>balance));
    }finally{running.current=false;setBusy(false);}
  }
  if(!canEnable&&!movingBack&&(!balance||balance.availableUsdCents==='0'))return null;
  return <section className="detail-list wallet-offline-balance" aria-label="Offline cash">
    <div>
      <span>Offline cash</span>
      <div className="wallet-offline-balance-controls">
        <strong aria-live="polite">{balance?formatMoney(balance.availableUsdCents):'—'}</strong>
        {canEnable&&<button type="button" className="icon-button" aria-label="Enable more funds offline" title="Enable offline"
          aria-expanded={editing==='add'} aria-controls={editing==='add'?formId:undefined}
          disabled={busy||!online||!!movingBack} onClick={()=>edit('add')}><Plus size={18} aria-hidden="true"/></button>}
        <button type="button" className="icon-button" aria-label="Move back" title="Move back"
          aria-expanded={editing==='moveBack'} aria-controls={editing==='moveBack'?formId:undefined}
          disabled={!balance||balance.availableUsdCents==='0'||busy||!online||!!movingBack} onClick={()=>edit('moveBack')}><Minus size={18} aria-hidden="true"/></button>
      </div>
    </div>
    {movingBack?<button type="button" className="secondary-button" disabled={busy||!online}
      onClick={()=>void change(true)}>Finish moving back {formatMoney(movingBack)}</button>:
      editing&&(editing==='moveBack'||canEnable)&&<form id={formId} onSubmit={event=>{event.preventDefault();void change(editing==='moveBack');}}>
        <AmountInput label={editing==='add'?'Amount to enable offline':'Amount to move back'} dollars value={amount} onChange={setAmount} disabled={busy||!online}/>
        {editing==='add'&&<p className="body-copy small-copy">Use this amount to pay nearby without internet. Your device may ask you to approve setup.</p>}
        <button className="primary-button" disabled={busy||!online||!amount.trim()}>{editing==='add'?'Enable offline':'Move back funds'}</button>
      </form>}
    {!online&&<p className="body-copy small-copy">Connect to enable offline funds or move them back.</p>}
    {message&&<p role="status" className="body-copy">{message}</p>}
    {notice&&<OfflineCashOptions notice={notice} canSendNearby={canSendNearby} onSendNearby={onSendNearby}/>}
  </section>;
}

export function DeferredWalletPayments({identity}:{identity:OpenIdentity}){
  const [entries,setEntries]=useState<readonly DeferredWalletSendEntry[]>([]);
  const [savedCode,setSavedCode]=useState<{id:string;frames:NearbyPaymentCode}|null>(null);
  useEffect(()=>{
    let active=true,unsubscribe:(()=>void)|undefined;
    setEntries([]);
    void identity.deferredWalletSend?.().then(wallet=>{
      if(!active||!wallet.list||!wallet.subscribe)return;
      const refresh=()=>{void wallet.list().then(value=>{if(active)setEntries(value);}).catch(()=>{});};
      unsubscribe=wallet.subscribe(refresh);refresh();
    }).catch(()=>{});
    return()=>{active=false;unsubscribe?.();};
  },[identity]);
  const outstanding=entries.filter(entry=>entry.status!=='recorded');
  if(!outstanding.length)return null;
  return <details className="transaction-proof-details">
    <summary>Saved payments</summary>
    <div className="detail-list">{outstanding.map(entry=><div key={entry.clientNonce}>
      <span>{entry.recipientLabel}<br/><small>{entry.status==='pending'?'Waiting for confirmation':'Not sent'}</small></span>
      <strong>{formatMoney(entry.amountUsdCents)}</strong>
      {entry.payment&&!entry.split&&entry.status==='pending'&&(savedCode?.id===entry.clientNonce
        ? <><WalletPaymentCode frames={savedCode.frames} label="Saved payment QR" onError={()=>setSavedCode(null)}/>
          <button className="text-button" onClick={()=>setSavedCode(null)}>Hide QR</button></>
        : <button className="text-button" onClick={()=>{const payment=entry.payment;if(payment)
          void createNearbyPaymentCode(payment).then(frames=>setSavedCode({id:entry.clientNonce,frames}));}}>Show payment QR</button>)}
    </div>)}</div>
  </details>;
}

export function FundedWalletSend({identity,request,recipientLabel,onRefresh,onNext,initialReview,initialDeferred,onEdit,preferNearby=false,children}:{
  identity:OpenIdentity; request:()=>{recipient:string;amountUsdCents:string;note?:string;nearby:boolean};
  recipientLabel?:string;onRefresh:()=>void;onNext:()=>void;initialReview?:FundedWalletReview;initialDeferred?:DeferredWalletSendReview;onEdit?:()=>void;preferNearby?:boolean;children:ReactNode;
}){
  const [review,setReview]=useState<FundedWalletReview|null>(initialReview??null),[result,setResult]=useState<FundedWalletSendResult|null>(null);
  const [deferredReview,setDeferredReview]=useState<DeferredWalletSendReview|null>(initialDeferred??null);
  const [deferredAmount,setDeferredAmount]=useState<string|null>(null);
  const [nearbyCode,setNearbyCode]=useState<NearbyPaymentCode|null>(null);
  const [noteSend,setNoteSend]=useState<{note:BankNoteImage|BankReceivedNoteDeposit|BankForwardedNote;recipient:string}>();
  const [pairing,setPairing]=useState<{offer:WalletOffer;frames:OpticalFrames;input:ReturnType<typeof request>}|null>(null);
  const [connectionNotice,setConnectionNotice]=useState('');
  const [pairReader]=useState(()=>({current:readOpticalNoteFrames('wallet')}));
  const [pendingBundle,setPendingBundle]=useState<string|null>(null);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[approved,setApproved]=useState(false);
  const running=useRef(false);
  const activeIdentity=useRef<OpenIdentity|null>(null);
  const automaticRecoveryDownload=(navigator as Navigator&{standalone?:boolean}).standalone===true;
  useEffect(()=>{
    let current=true;
    activeIdentity.current=identity;
    void identity.fundedWallet!().then(async wallet=>{
      const saved=await wallet.outgoing();
      const pending=saved?null:await wallet.pendingBundle?.();
      if(current){if(saved)setResult(saved);setPendingBundle(pending??null);}
    }).catch(cause=>{if(current&&!fundedWalletUnavailable(cause))setError(walletError(cause));});
    return()=>{current=false;activeIdentity.current=null;};
  },[identity]);
  async function act(work:()=>Promise<void>){
    if(running.current)return;
    running.current=true;setError('');setBusy(true);
    try{await work();}catch(error){setError(walletError(error));}finally{running.current=false;setBusy(false);}
  }
  function showConfirmedPayment(payment:FundedWalletSendResult){
    if(activeIdentity.current!==identity)return;
    if(automaticRecoveryDownload&&payment.recoveryProof){
      // Files is an extra recovery copy. A download request gives no
      // assurance of persistence and cannot change the retained payment.
      try{downloadWalletRecoveryFile(walletRecoveryFile(payment.recoveryProof,payment.operationId));}
      catch{/* The manual save remains available with the exact same proof. */}
    }
    setResult(payment);
    onRefresh();
  }
  const errors=error&&<p className="error-message" role="alert">{error}</p>;
  async function scanReply(bytes:Uint8Array){
    if(!pairing||!isOpticalNoteFrame(bytes))return false;
    try{
      const pending=pairReader.current.push(bytes);if(!pending)return false;
      const exact=(await pending).bytes;
      if(identity.deferredWalletSend&&connectionReply(exact,pairing.offer)){
        await act(async()=>{
          const wallet=await identity.deferredWalletSend!();
          setDeferredReview(await wallet.prepare(pairing.input,recipientLabel,true));
          setPairing(null);
        });
        pairReader.current=readOpticalNoteFrames('wallet');
        return true;
      }
      const reply=readWalletPairing(exact);
      if((reply?.schema!=='bankeiz.wallet.answer.v1'&&reply?.schema!=='bankeiz.wallet.answer.v2')||JSON.stringify(reply.offer)!==JSON.stringify(pairing.offer))throw Error('BANK_WALLET_PAIRING_INVALID');
      await act(async()=>{const wallet=await identity.fundedWallet!();setReview(await wallet.review({...pairing.input,paired:reply}));setPairing(null);});
    }catch(cause){setError(walletError(cause));}
    pairReader.current=readOpticalNoteFrames('wallet');return true;
  }
  const recoveryProof=result?.recoveryProof;
  if(result)return <section className="native-operation-result" aria-live="polite">
    <h1 className="sheet-hero">{result.qr?'Show payment QR.':'Payment kept on this device.'}</h1>
    {result.qr?<><p className="body-copy small-copy">Ask the recipient to scan this code in Bankeiz under Receive nearby.</p>
      <WalletPaymentCode frames={result.qr} label="Wallet payment QR" onError={cause=>setError(walletError(cause))}/></>:
      <p className="body-copy">Wallet will deliver the signed payment when this device reconnects.</p>}
    {recoveryProof&&<>
      <button className="text-button" type="button" disabled={busy} onClick={()=>void act(()=>saveWalletRecoveryFile(recoveryProof,result.operationId))}><Download size={16}/>Save recovery file</button>
      <p className="body-copy small-copy">{automaticRecoveryDownload
        ?'Look for your private recovery file in Files under Downloads. To reopen it offline, choose Restore Wallet from file under Receive nearby.'
        :'On iPhone, choose Save to Files. Keep this file private. If you save it in iCloud Drive, it can help recover the payment after it syncs.'}</p>
    </>}
    <button className="secondary-button" disabled={busy} onClick={()=>void act(async()=>{
      const wallet=await identity.fundedWallet!();await wallet.completeOutgoing(result.operationId);
      setResult(null);setPendingBundle(null);setReview(null);setApproved(false);onNext();
    })}>Send another payment</button>
    {errors}
  </section>;
  if(pendingBundle&&!review)return <section className="native-operation-result">
    <h1 className="sheet-hero">Continue payment.</h1>
    <p className="body-copy">{formatMoney(pendingBundle)} is saved for this recipient.</p>
    <button type="button" className="primary-button" disabled={busy} onClick={()=>void act(async()=>{
      const wallet=await identity.fundedWallet!();
      try{showConfirmedPayment(await wallet.resumeBundle());}
      finally{setPendingBundle(await wallet.pendingBundle());}
    })}>Continue payment</button>{errors}
  </section>;
  if(noteSend)return <section className="native-operation-result">
    <h1 className="sheet-hero">{'status' in noteSend.note&&noteSend.note.status==='forwarded'?'Show Note QR.':'Send a funded Note.'}</h1>
    <p className="body-copy">{formatMoney(noteSend.note.amountUsdCents)} · The recipient can send this Note offline or connect to add it to their balance.</p>
    <ForwardNoteHandoff identity={identity} note={noteSend.note} recipient={noteSend.recipient} startScanning
      onForwarded={note=>{setNoteSend({...noteSend,note});onRefresh();}}/>
    <button className="text-button" type="button" onClick={()=>{setNoteSend(undefined);onNext();}}>Back to Send</button>
  </section>;
  if(nearbyCode)return <section className="native-operation-result" aria-live="polite">
    <h1 className="sheet-hero">Show payment QR.</h1>
    <p className="body-copy">The recipient can save this payment now and use the funds once they connect and it’s confirmed.</p>
    <p className="body-copy small-copy">{typeof nearbyCode==='string'?'Scan in Bankeiz or open the link from your camera.':'Scan in Bankeiz using Receive nearby.'}</p>
    <WalletPaymentCode frames={nearbyCode} label="Wallet payment QR" onError={cause=>setError(walletError(cause))}/>
    <button className="secondary-button" onClick={()=>{setNearbyCode(null);onNext();}}>Send another payment</button>
    {errors}
  </section>;
  if(deferredAmount)return <section className="native-operation-result" aria-live="polite">
    <h1 className="sheet-hero">Payment saved.</h1>
    <p className="body-copy">Wallet will send {formatMoney(deferredAmount)} when you reconnect and the balance is available.</p>
    <button className="secondary-button" onClick={()=>{setDeferredAmount(null);onNext();}}>Send another payment</button>
  </section>;
  if(deferredReview)return <WalletPaymentReview deferred={!deferredReview.nearby} nearby={deferredReview.nearby} review={deferredReview} approved={approved} busy={busy} onApprove={setApproved}
    onEdit={()=>{setDeferredReview(null);setApproved(false);onEdit?.();}}
    onSend={()=>{if(approved)void act(async()=>{
      const wallet=await identity.deferredWalletSend!();
      const entry=await wallet.approve(deferredReview,deferredReview.confirmationDigest);
      if(deferredReview.nearby){
        if(!entry?.payment)throw Error('BANK_WALLET_QUEUE_INVALID');
        setNearbyCode(await createNearbyPaymentCode(entry.payment));
      }else setDeferredAmount(deferredReview.amountUsdCents);
      setDeferredReview(null);setApproved(false);
      void wallet.resume().catch(()=>{});
    });}}>{errors}</WalletPaymentReview>;
  if(review)return <WalletPaymentReview offline review={review} busy={busy} approved={approved} onApprove={setApproved}
    onEdit={()=>{setReview(null);setApproved(false);onEdit?.();}}
    onSend={()=>{if(approved)void act(async()=>{const wallet=await identity.fundedWallet!();showConfirmedPayment(await wallet.confirm(review));});}}>
    {automaticRecoveryDownload&&<p className="body-copy small-copy">For payments by QR, Bankeiz requests a private recovery download.</p>}
    {errors}
  </WalletPaymentReview>;
  if(pairing)return <section className="native-operation-result">
    <h1 className="sheet-hero">Pair with the recipient.</h1>
    <p className="body-copy">Show this QR to the recipient, then scan their reply.</p>
    <WalletPaymentCode frames={pairing.frames} label="Wallet pairing QR" onError={cause=>setError(walletError(cause))}/>
    <PaymentScanner compact onBytes={scanReply}/>
    <button type="button" className="text-button" onClick={()=>{setPairing(null);onEdit?.();}}>Edit payment</button>{errors}
  </section>;
  function preparePayment(nearbyOverride?:boolean){
    return act(async()=>{
      setConnectionNotice('');
      const draft=request();
      const input={...draft,nearby:nearbyOverride??draft.nearby};
      try{
        const wallet=await identity.fundedWallet!();
        try{
          setReview(await wallet.review(input));
          return;
        }catch(cause){
          if(!(cause instanceof Error)||cause.message!=='BANK_WALLET_FUNDED_RECIPIENT_REQUIRED')throw cause;
        }
        const offer=await wallet.offer({...input,connectRemainder:!!identity.deferredWalletSend});
        if(offer){
          setPairing({offer,input,frames:await pairFrames(offer)});
          return;
        }
      }catch(cause){
        if(!fundedWalletUnavailable(cause))throw cause;
      }
      if(input.nearby&&identity.offlineNotes){
        const inventory=await identity.offlineNotes().then(async notes=>{
          const saved=await notes.savedNotes();
          const received:BankNoteDepositResult[]=await notes.receivedNotes?.()??[];
          return {saved,received};
        }).catch(()=>null);
        const owned=inventory?.saved.find(note=>note.forwardable&&!note.transferred&&!note.transferPending&&!note.selfDeposit
          &&note.amountUsdCents===input.amountUsdCents&&note.recipientUserId===input.recipient);
        const incoming=inventory?.received.find((note):note is BankReceivedNoteDeposit=>note.status==='received'&&(note.forwardable===true||note.handoffRecovery===true)
          &&note.amountUsdCents===input.amountUsdCents);
        const note=owned??incoming;
        if(note){setNoteSend({note,recipient:input.recipient});return;}
      }
      if(identity.deferredWalletSend){
        try{
          const deferred=await identity.deferredWalletSend();
          setDeferredReview(await (input.nearby?deferred.prepare(input,recipientLabel,true):deferred.prepare(input,recipientLabel)));
          return;
        }catch(cause){
          if(!(cause instanceof Error)||!['BANK_WALLET_QUEUE_RECIPIENT_REQUIRED','BANK_WALLET_QUEUE_BALANCE_REQUIRED'].includes(cause.message))throw cause;
          setConnectionNotice(cause.message==='BANK_WALLET_QUEUE_RECIPIENT_REQUIRED'
            ? 'Scan the recipient’s Receive QR to find them offline.'
            : 'Open your balance while connected once to prepare this device for offline payments.');
          return;
        }
      }
      setConnectionNotice('Connect to pay from your balance.');
      onEdit?.();
    });
  }
  return <><fieldset className="native-operation-fields" disabled={busy}>{children}</fieldset>
    <button type="button" className="primary-button" disabled={busy} onClick={()=>void preparePayment(preferNearby?true:undefined)}>
      {busy?'Checking payment…':preferNearby?'Create a payment QR':'Review payment'}
    </button>
    {preferNearby&&<button type="button" className="text-button" disabled={busy} onClick={()=>void preparePayment(false)}>Send when I reconnect</button>}
    {connectionNotice&&<p className="body-copy small-copy" role="status">{connectionNotice}</p>}{errors}</>;
}

export function FundedWalletReceive({identity,offline,onRefresh,linkedPayment,onLinkedPaymentSaved}:{
  identity:OpenIdentity;offline:boolean;onRefresh:()=>void;linkedPayment?:string;onLinkedPaymentSaved?:()=>void;
}){
  const panelId=useId();
  const [expanded,setExpanded]=useState(offline||!!linkedPayment);
  const [savedLink,setSavedLink]=useState<string>();
  const [recoveryCopies,setRecoveryCopies]=useState<{identity:OpenIdentity;files:readonly WalletRecoveryFile[]}>();
  const recoveryFiles=recoveryCopies?.identity===identity?recoveryCopies.files:[];
  const paymentToAccept=linkedPayment&&linkedPayment!==savedLink?linkedPayment:undefined;
  useEffect(()=>{if(offline||linkedPayment)setExpanded(true);},[offline,linkedPayment]);
  const [reader]=useState(()=>({current:readOpticalNoteFrames('wallet')}));
  const [status,setStatus]=useState(''),[error,setError]=useState('');
  const [noteHandoff,setNoteHandoff]=useState<BankReceivedNoteDeposit|BankForwardedNote>();
  const [noteReceivingQr,setNoteReceivingQr]=useState<OpticalFrames>();
  const [received,setReceived]=useState<{allocationId:string}|null>(null);
  const [reply,setReply]=useState<OpticalFrames|null>(null);
  const [receiptProof,setReceiptProof]=useState<{frames:OpticalFrames;index:number}|null>(null);
  const [receiptCount,setReceiptCount]=useState(0);
  const [nearbyReceipts,setNearbyReceipts]=useState<readonly {payment:NearbyWalletPayment;original?:unknown}[]>([]);
  const latestRefresh=useRef(onRefresh);
  latestRefresh.current=onRefresh;
  const refreshHistory=useRef<()=>void>(undefined);
  const showHistory=useRef(expanded);
  useEffect(()=>{
    showHistory.current=expanded;
    if(expanded)refreshHistory.current?.();
  },[expanded]);
  useEffect(()=>{
    let current=true,unsubscribe:(()=>void)|undefined;
    void identity.nearbyWalletReceive?.().then(inbox=>{
      if(!current)return;
      let reading=false,changed=false;
      const update=async()=>{
        if(!showHistory.current)return;
        if(reading){changed=true;return;}
        reading=true;
        do {
          changed=false;
          try {
            const rows=await inbox.list();
            if(current&&showHistory.current&&!changed)setNearbyReceipts(rows);
          }catch{ /* Keep the last verified rows. */ }
        }while(current&&showHistory.current&&changed);
        reading=false;
      };
      refreshHistory.current=update;
      unsubscribe=inbox.subscribe(()=>{void update();latestRefresh.current();});
      void update();
      // Confirmation continues even when the history disclosure is closed.
      if(!offline)void inbox.resume().catch(()=>{});
    }).catch(()=>{});
    return()=>{current=false;unsubscribe?.();refreshHistory.current=undefined;};
  },[identity,offline]);
  const [offer,setOffer]=useState<WalletOffer|null>(null);
  const [busy,setBusy]=useState(false);
  const active=useRef(true);
  const activeIdentity=useRef(identity);
  activeIdentity.current=identity;
  useEffect(()=>{
    active.current=true;
    return()=>{active.current=false;};
  },[identity]);
  useEffect(()=>{
    if(!expanded)return;
    let current=true;
    void identity.fundedWallet!().then(async wallet=>{
      if(!current)return;
      void wallet.latestRecoveryFiles?.().then(files=>{
        if(current&&files)setRecoveryCopies({identity,files});
      }).catch(()=>{});
      void wallet.receiptProofCount?.().then(count=>{if(current)setReceiptCount(count);}).catch(()=>{});
      const receipt=await wallet.availableReceipt();
      if(current)setReceived(receipt&&{allocationId:receipt.allocationId});
    }).catch(()=>{});
    return()=>{current=false;};
  },[identity,expanded]);
  async function saveNearby(packet:NearbyWalletPayment|null){
    if(!packet||!identity.nearbyWalletReceive)throw Error('BANK_WALLET_NEARBY_CONSENT_INVALID');
    const inbox=await identity.nearbyWalletReceive();
    if(!active.current)return;
    const entry=await inbox.receive(packet);
    if(!active.current)return;
    reader.current=readOpticalNoteFrames('wallet');
    setReply(null);
    setError('');
    setStatus(entry.original?'Payment already confirmed.':'Payment saved on this device.');
    void inbox.resume().catch(()=>{});
  }
  async function restoreFromFile(file:File){
    if(busy)return;
    const current=()=>active.current&&activeIdentity.current===identity;
    setBusy(true);setError('');setStatus('');
    let bytes:Uint8Array|undefined;
    try{
      if(!file.size||file.size>opticalNotePayloadLimit)throw Error('BANK_WALLET_RECOVERY_FILE_INVALID');
      bytes=new Uint8Array(await file.arrayBuffer());
      if(!current())return;
      const wallet=await identity.fundedWallet!();
      if(!current())return;
      const restored=await wallet.restoreWalletRecoveryFile(bytes);
      if(!restored)throw Error('BANK_WALLET_RECOVERY_FILE_INVALID');
      if(!current())return;
      if(restored.freshness==='older'){
        setStatus('This file is older than the payment history on this device. Bankeiz kept the newer history.');
      }else if(restored.freshness==='matches-held'){
        setStatus('This file matches the payment history on this device.');
      }else{
        const result=restored.count>0?'Wallet history recovered.':'Wallet proof verified.';
        setStatus(`${result} Bankeiz can’t confirm this is the latest copy.`);
      }
      onRefresh();
      void wallet.latestRecoveryFiles?.().then(files=>{
        if(current())setRecoveryCopies({identity,files});
      }).catch(()=>{});
    }catch(cause){
      if(!current())return;
      const code=cause instanceof Error?cause.message:'';
      if(code==='BANK_WALLET_DEVICE_REQUIRED'||code==='BANK_WALLET_DEVICE_MISMATCH'){
        const verified=bytes&&await identity.verifyWalletRecoveryOwner?.(bytes).catch(()=>false);
        if(!current())return;
        if(verified){
          setStatus('The signed payment matches this Receiz ID. Keep the recovery file. Sending again requires the Wallet’s original signing credential.');
          return;
        }
      }
      setError('This file could not be verified for this Wallet. Open the matching Receiz ID and choose the original recovery file.');
    }finally{if(current())setBusy(false);}
  }
  async function acceptLink(){
    if(!paymentToAccept||busy)return;
    setBusy(true);setError('');
    try{
      const bytes=nearbyPaymentLinkBytes(paymentToAccept);
      if(!bytes)throw Error('BANK_WALLET_NEARBY_CONSENT_INVALID');
      await saveNearby(readNearbyPacket(bytes));
      if(active.current){setSavedLink(paymentToAccept);onLinkedPaymentSaved?.();}
    }catch(cause){if(active.current)setError(walletError(cause));}
    finally{if(active.current)setBusy(false);}
  }
  async function scan(bytes:Uint8Array){
    try {
      if(!isOpticalNoteFrame(bytes)){
        const linked=readNearbyPaymentLink(new TextDecoder().decode(bytes));
        if(!linked){
          if(active.current)setStatus('Use the payment QR from the sender’s Send screen.');
          return false;
        }
        await saveNearby(readNearbyPacket(linked));
        return true;
      }
      const next=reader.current.push(bytes);
      if(!next){if(active.current)setStatus(`${reader.current.received} of ${reader.current.count} frames scanned.`);return false;}
      const proof=await next;
      if(!active.current)return true;
      const nearby=readNearbyPacket(proof.bytes);
      if(nearby){
        await saveNearby(nearby);
        return true;
      }
      if(identity.offlineNotes&&proof.bytes[0]===123
        &&JSON.parse(new TextDecoder().decode(proof.bytes))?.schema==='receiz.bank.connected-note.handover-source.v1'){
        const notes=await identity.offlineNotes(),retained=await notes.deposit(proof.bytes);
        if(active.current){
          if(retained.status==='received'||retained.status==='forwarded')setNoteHandoff(retained);
          setStatus(retained.status==='forwarded'?'Note already passed on.':retained.status==='received'
            ?`${formatMoney(retained.amountUsdCents)} received. ${retained.handoffRecovery?'This Note was passed on. Recover the saved handoff.':retained.forwardable?'You can send this Note offline.':'Connect to add it to your balance.'}`
            :'Note already added to your account.');
          setNoteReceivingQr(undefined);
          reader.current=readOpticalNoteFrames('wallet');setError('');onRefresh();
        }
        return true;
      }
      const pair=readWalletPairing(proof.bytes);
      if(pair){
        if(pair.schema!=='bankeiz.wallet.offer.v1'&&pair.schema!=='bankeiz.wallet.offer.v2')throw Error('BANK_WALLET_PAIRING_INVALID');
        const custody=await identity.fundedWallet?.().then(wallet=>wallet.hasReceivingCustody?.()).catch(()=>false);
        if(!active.current)return true;
        reader.current=readOpticalNoteFrames('wallet');setError('');
        if(custody)setOffer(pair);
        else await offerFromBalance(pair);
        return true;
      }
      const wallet=await identity.fundedWallet!();
      if(!active.current)return true;
      const outcome=await wallet.receive(proof.bytes).then(
        payment=>({kind:'received',payment} as const),
        async cause=>{
          if(!(cause instanceof Error)||cause.message!=='ACCOUNT_FINANCIAL_SOURCE_WALLET_RECIPIENT')throw cause;
          const recovered=await wallet.recoverWalletProof(proof.bytes);
          if(recovered===null)throw cause;
          return {kind:'recovered',recovered} as const;
        },
      );
      if(active.current){
        reader.current=readOpticalNoteFrames('wallet');
        setError('');
        setReply(null);
        if(outcome.kind==='recovered'){
          setStatus(outcome.recovered>0?'Wallet history recovered.':'Wallet already holds this payment proof.');
        }else{
          const {payment}=outcome;
          const spendable=BigInt(payment.wallet.availableUsdCents)>0n;
          setReceiptCount(count=>Math.max(1,count));
          void wallet.receiptProofCount?.().then(count=>{if(active.current)setReceiptCount(count);}).catch(()=>{});
          setReceived(spendable&&(!('bundle' in payment)||!payment.bundle)?payment:null);
          setStatus(spendable?`${formatMoney(payment.wallet.availableUsdCents)} available to send from this device.`:'Wallet has already recorded this payment.');
        }
        onRefresh();
      }
      return true;
    }catch(cause){
      if(active.current){setError(walletError(cause));reader.current=readOpticalNoteFrames('wallet');}
      return true;
    }
  }
  async function showNoteReceivingQr(){
    if(!identity.offlineNotes||busy)return;
    setBusy(true);setError('');
    try{
      const notes=await identity.offlineNotes();
      const frames=await createOpticalNoteFrames('request',await notes.receivingRequest());
      if(active.current)setNoteReceivingQr(frames);
    }catch(cause){if(active.current)setError(walletError(cause));}
    finally{if(active.current)setBusy(false);}
  }
  async function offerFromBalance(offer:WalletOffer){
    const address=identity.walletReceivingAddress?.();
    if(identity.nearbyWalletReceive&&offer.recipient===address){
      const frames=await pairFrames({schema:connectionReplySchema,offer});
      if(!active.current)return;
      setReply(frames);
      setStatus('Connect to use these funds after you scan the payment.');
    }else{
      setReply(null);
      setStatus('Ask the sender to use Send Nearby from their balance.');
    }
    setOffer(null);
  }
  async function approveOffer(){
    if(!offer||busy)return;
    setBusy(true);setStatus('');setError('');
    try{
      const wallet=await identity.fundedWallet!();
      const frames=await pairFrames(await wallet.answer(offer));
      if(active.current){setReply(frames);setOffer(null);}
    }catch(cause){
      if(!active.current)return;
      if(fundedWalletUnavailable(cause))await offerFromBalance(offer);
      else setError(walletError(cause));
    }
    finally{if(active.current)setBusy(false);}
  }
  async function release(){
    if(!received||busy)return;
    setBusy(true);setError('');
    try{
      const wallet=await identity.fundedWallet!(),result=await wallet.release(received.allocationId);
      if(active.current){setStatus(result.status==='published'?'Wallet synchronized the payment.':'Payment saved for synchronization on reconnect.');setReceived(null);onRefresh();}
    }catch(cause){if(active.current)setError(walletError(cause));}
    finally{if(active.current)setBusy(false);}
  }
  async function showReceipt(index=0){
    setError('');
    try{
      const wallet=await identity.fundedWallet!(),frames=await wallet.receiptQr(index);
      if(active.current&&frames)setReceiptProof({frames,index});
    }catch(cause){if(active.current)setError(walletError(cause));}
  }
  return <section className="receive-nearby">
    <button type="button" className="receive-nearby-toggle" aria-controls={panelId} aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>
      <QrCode size={16} aria-hidden="true"/><span>Receive nearby</span><ChevronDown size={16} aria-hidden="true"/>
    </button>
    <div id={panelId} className="receive-nearby-panel" hidden={!expanded}>{expanded&&<>
      {paymentToAccept ? <>
        <p className="body-copy">Save this nearby payment to your account. Once confirmed, it will be available to spend.</p>
        <button className="primary-button" type="button" disabled={busy} onClick={()=>void acceptLink()}>Accept payment</button>
      </> : !offer&&!receiptProof&&<>
        {noteReceivingQr?<><WalletPaymentCode frames={noteReceivingQr} label="Note receiving QR" onError={cause=>setError(walletError(cause))}/>
          <button className="text-button" type="button" onClick={()=>setNoteReceivingQr(undefined)}>Scan their Note QR</button></>
          : <><p className="body-copy small-copy">Scan the sender’s payment QR or use a photo of it. For a moving QR, keep the camera on the code until all frames are scanned.</p>
            <PaymentScanner imageLabel="Use QR image" onBytes={scan}/>
            <label className="text-button qr-upload"><Upload size={16}/>Restore Wallet from file
              <input type="file" aria-label="Restore Wallet from file" disabled={busy} onChange={event=>{
                const picker=event.currentTarget,file=picker.files?.[0];
                if(file)void restoreFromFile(file).finally(()=>{picker.value='';});
              }}/>
            </label>
            {recoveryFiles.map(file=><button key={file.operationId} className="text-button" type="button" disabled={busy} onClick={()=>{
              setError('');
              void saveWalletRecoveryFile(file.recoveryProof,file.operationId).catch(()=>{
                if(active.current&&activeIdentity.current===identity)setError('The recovery file couldn’t be saved. Try saving it again.');
              });
            }}><Download size={16}/>{recoveryFiles.length===1?'Save latest recovery file':`Save ${formatMoney(file.amountUsdCents)} recovery file`}</button>)}
            {recoveryFiles.length>0&&<p className="body-copy small-copy">Keep this file private. In iPhone Files, save it to iCloud Drive and use Keep Downloaded for offline access.</p>}
            {identity.offlineNotes&&<button className="text-button" type="button" disabled={busy} onClick={()=>void showNoteReceivingQr()}>Show Note receiving QR</button>}</>}
        {noteHandoff&&<ForwardNoteHandoff key={noteHandoff.noteId} identity={identity} note={noteHandoff} onForwarded={value=>{setNoteHandoff(value);setStatus('Note ready to hand off.');onRefresh();}}/>}
      </>}
    {offer&&<><p className="body-copy">Approve receiving {formatMoney(offer.amountUsdCents)} on this device.</p>
      <button type="button" className="primary-button" disabled={busy} onClick={()=>void approveOffer()}>Approve receiving</button>
      <button type="button" className="text-button" disabled={busy} onClick={()=>setOffer(null)}>Cancel</button></>}
    {reply&&<><p className="body-copy">Show this reply to the sender, then scan their payment QR.</p>
      <WalletPaymentCode frames={reply} label="Wallet recipient reply QR" onError={cause=>setError(walletError(cause))}/></>}
    {status&&<p className="body-copy small-copy" role="status">{status}</p>}
    {nearbyReceipts.length>0&&<div className="detail-list" aria-label="Nearby payment history">
      {nearbyReceipts.slice().reverse().map(({payment,original})=><div key={payment.clientNonce}>
        <span>{original?'Confirmed':offline?'Connect to confirm':'Awaiting confirmation'}
          {payment.split&&<><br/><small>{formatMoney(payment.split.offlineUsdCents)} received as Offline Cash</small></>}
        </span>
        <strong>{formatMoney(payment.amountUsdCents)}</strong>
      </div>)}
    </div>}
    {error&&<p className="error-message" role="alert">{error}</p>}
    {receiptCount>0&&!receiptProof&&<button type="button" className="text-button" onClick={()=>void showReceipt()}>Show payment proof</button>}
    {receiptProof&&<><WalletPaymentCode frames={receiptProof.frames} label="Wallet payment proof QR" onError={cause=>setError(walletError(cause))}/>
      {receiptProof.index+1<receiptCount&&<button type="button" className="text-button" onClick={()=>void showReceipt(receiptProof.index+1)}>Older payment</button>}
      {receiptProof.index>0&&<button type="button" className="text-button" onClick={()=>void showReceipt(receiptProof.index-1)}>Newer payment</button>}
      <button type="button" className="text-button" onClick={()=>setReceiptProof(null)}>Done</button></>}
    {received&&<button className="text-button" onClick={()=>void release()} disabled={busy}>Sync to account</button>}
    </>}</div>
  </section>;
}
