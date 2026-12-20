import {profileUsernameLabel} from '../../receiz/account-name';
import {lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,Check,ChevronDown,Code2,LayoutGrid,Share2} from 'lucide-react';
import {BankMark} from '../../components/BankMark';
import {EntranceConformanceStatus} from '../identity/EntranceConformanceStatus';
import {AmountInput} from '../../components/AmountInput';
import {CopyFeedbackIcon,useCopyFeedback} from '../../components/CopyFeedback';
import {formatMoney} from '../../core/money';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {MerchantCounterController} from '../../receiz/merchant-counter';
import {watchMerchantCounter} from '../../receiz/merchant-counter-watch';
import {buildFixedPaymentTools} from '../../receiz/payment-tools';
import {paymentQr,paymentQrPath} from '../../receiz/payment-qr';
import './merchant-counter.css';
type CounterProps={identity:OpenIdentity;onBack():void;visible?:boolean;initialRegisterView?:'activity';backLabel?:string};
const CounterRegister=lazy(()=>import('./counter/CounterRegister'));
let sessionSequence=0;
export function MerchantCounter(props:CounterProps){
 const session=useMemo(()=>++sessionSequence,[props.identity]);return <CounterSession key={session} {...props}/>;
}
function CounterSession({identity,onBack,visible=true,initialRegisterView,backLabel='Back to Receive'}:CounterProps){
 const[api,setApi]=useState<MerchantCounterController|null>(null),[view,setView]=useState<ReturnType<MerchantCounterController['snapshot']>|null>(null),[amount,setAmount]=useState(''),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[historyLimit,setHistoryLimit]=useState(100),[registerOpen,setRegisterOpen]=useState(!!initialRegisterView),[registerSeen,setRegisterSeen]=useState(!!initialRegisterView),[cancelConfirm,setCancelConfirm]=useState<string|null>(null);
 // Provider status is display only. Wallet confirmation continues to use the
 // original transfer reader. Reuse its foreground watcher, with no second timer.
 const [external,setExternal]=useState(''),seen=useRef(''),connected=useRef(false);
 useEffect(()=>{
  if(!identity.twinWorkspace)return;
  let live=true,stop:(()=>void)|undefined;
  void import('../../receiz/connections').then(async({providerClient})=>{
   const client=providerClient(identity);
   await client.restore();if(!live)return;
   const update=()=>{
    const enabled=!!client.current()?.links.some(g=>g.provider==='stripe'&&g.permissions.checkout==='allow'&&[g.permissions.counter,g.permissions.store,g.permissions.invoice].some(mode=>mode==='both'||mode==='provider'));
    if(enabled&&!connected.current)watch.current?.wake();
    connected.current=enabled;
   };
   stop=client.subscribe(update);update();void client.prime().catch(()=>{});
  }).catch(()=>{});
  return()=>{live=false;stop?.()};
 },[identity]);
 const visibility=useRef(visible),lastVisibility=useRef(visible);visibility.current=visible;
 const watch=useRef<ReturnType<typeof watchMerchantCounter>|null>(null),active=useRef(true),running=useRef(false);
 useEffect(()=>{let current=true,unsubscribe:(()=>void)|undefined;active.current=true;
  void(async()=>{if(!identity.merchantCounter)throw Error('Counter is unavailable. Reopen your account to continue.');const controller=await identity.merchantCounter();await controller.ready;if(!current)return;const saved=controller.snapshot();setApi(controller);setView(saved);if(saved.active?.requestStatus==='cancelled'&&!saved.active.receipts.length&&!saved.active.paymentRecorded)setEditing(true);unsubscribe=controller.subscribe(()=>{if(current)setView(controller.snapshot());});watch.current=watchMerchantCounter({check:async signal=>{
   const selected=controller.snapshot().active;
   if(!selected||seen.current===selected.request.digest)return 'unchanged';
   const native=controller.check(signal,[selected.request.saleId]);
   if(!connected.current||selected.receipts.length||selected.requestStatus!=='open')return native;
   const status=import('../../receiz/counter/transport').then(async({publicCounterRequestStatus})=>{
    let stripe=false;
    const phase=await publicCounterRequestStatus(selected.request,mode=>{stripe=mode==='provider'},signal);
    if(current&&!signal.aborted&&stripe&&phase==='paid'&&controller.snapshot().active?.request.digest===selected.request.digest){
     seen.current=selected.request.digest;setExternal(seen.current);
    }
   }).catch(()=>{});
   return (await Promise.all([native,status]))[0];
  },onError:()=>{if(current)setNotice('Automatic checking paused. Your checkout is saved. Check payment to try again.');},isVisible:()=>visibility.current&&document.visibilityState!=='hidden',isOnline:()=>navigator.onLine!==false,shouldPoll:()=>!!controller.snapshot().active&&seen.current!==controller.snapshot().active!.request.digest&&!controller.snapshot().active!.receipts.length&&!['opening','cancelled'].includes(controller.snapshot().active!.requestStatus??'')});})().catch(()=>{if(current)setNotice('Your saved Counter could not be opened. Reopen your account to try again.');});
  return()=>{current=false;active.current=false;unsubscribe?.();watch.current?.dispose();watch.current=null;};
 },[identity]);
 useEffect(()=>{if(lastVisibility.current===visible)return;lastVisibility.current=visible;const saved=api?.snapshot().active;if(visible&&saved?.requestStatus==='cancelled'&&!saved.receipts.length&&!saved.paymentRecorded){setEditing(true);setCancelConfirm(null);}watch.current?.wake();},[visible,api]);
 const history=[...(view?.archives??[]),...(view?.sales??[])].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
 const sale=view?.active,externalPaid=!!sale&&sale.request.digest===external,tools=useMemo(()=>sale&&!externalPaid&&!sale.paymentRecorded&&!['opening','cancelled'].includes(sale.requestStatus??'')?buildFixedPaymentTools(sale.request,sale.requestStatus?{counter:true}:undefined):null,[sale?.request.digest,sale?.requestStatus,sale?.paymentRecorded,externalPaid]),qr=useMemo(()=>tools?paymentQrPath(paymentQr(tools.hostedCheckoutLink)):'',[tools?.hostedCheckoutLink]);
 const linkCopy=useCopyFeedback(tools?.hostedCheckoutLink??''),buttonCopy=useCopyFeedback(tools?.buttonHtml??'');
 async function act(work:()=>Promise<unknown>){if(running.current)return;running.current=true;setBusy(true);setNotice('');try{await work();}catch(cause){if(active.current)setNotice(cause instanceof Error&&!/^[A-Z_]+$/.test(cause.message)?cause.message:'Your checkout is saved. Please try again.');}finally{running.current=false;if(active.current)setBusy(false);}}
 const copy=async(value:string,feedback:ReturnType<typeof useCopyFeedback>)=>{try{await navigator.clipboard.writeText(value);feedback.confirm();}catch{feedback.clear();setNotice('Copying is unavailable. Select and copy the link or code below.');}};
 async function share(){if(!tools)return;try{if(navigator.share)await navigator.share({title:'Payment request',url:tools.hostedCheckoutLink});else await copy(tools.hostedCheckoutLink,linkCopy);}catch(cause){if(!(cause instanceof Error&&cause.name==='AbortError'))setNotice('Sharing is unavailable. Copy the checkout link below.');}}
 const saveEvidence=()=>{if(!sale)return;const source=sale;void act(async()=>{
  if(!identity.sealRecordExport)throw Error('RECORD_PROOF_EXPORT_UNAVAILABLE');
  const bytes=new TextEncoder().encode(JSON.stringify(source,null,2)),file=await identity.sealRecordExport({bytes,filename:`checkout-${source.request.saleId}.json`,mimeType:'application/json'});
  if(!active.current)return;const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });};
 const username=sale?.request.username??identity.accountUsername?.()??identity.username??'',paid=!!sale?.receipts.length,recorded=(externalPaid||!!sale?.paymentRecorded)&&!paid,cancelled=sale?.requestStatus==='cancelled',opening=sale?.requestStatus==='opening',showForm=editing||!sale;
 return <><section className="merchant-counter" hidden={registerOpen}><button type="button" className="counter-back" onClick={onBack}><ArrowLeft size={16}/>{backLabel}</button><header className="counter-heading"><span className="counter-bank-mark"><BankMark/></span><span><small>Counter</small><strong>@{profileUsernameLabel(username)}</strong></span><button type="button" className="counter-register-entry" aria-label="Open offerings and register" disabled={!api} onClick={()=>{setRegisterSeen(true);setRegisterOpen(true);}}><LayoutGrid size={20} strokeWidth={1.6}/></button><EntranceConformanceStatus/></header>
 {showForm?<form onSubmit={event=>{event.preventDefault();void act(async()=>{if(!api)throw Error('Your Counter is still opening.');if(!/^(0|[1-9]\d{0,17})(?:\.\d{1,2})?$/.test(amount))throw Error('Enter a sale total with up to two decimal places.');const[whole,fraction='']=amount.split('.');const cents=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));if(cents<=0n)throw Error('Enter a sale total greater than zero.');await api.create(String(cents));setEditing(false);setAmount('');watch.current?.wake();});}}><h1>Ready when they are.</h1><p className="body-copy">One total. One checkout. A payment you can confirm.</p><AmountInput label="Sale total" value={amount} onChange={setAmount} dollars disabled={busy}/><button type="submit" className="primary-button" disabled={!api||busy||!amount}>{busy?'Creating checkout…':'Create checkout'}</button>{sale&&!paid&&!cancelled&&<p className="counter-caption">Your earlier checkout stays saved. Its link can still receive payment.</p>}{sale&&<button type="button" className="counter-text" onClick={()=>setEditing(false)}>Return to saved checkout</button>}</form>:<>
 <p className="counter-eyebrow">Sale total</p><strong className="counter-amount">{formatMoney(sale.request.amountUsdCents)}</strong><div className="counter-status" data-paid={paid} role="status" aria-live="polite">{paid?<><span className="counter-paid-mark"><Check size={30}/></span><h1>Paid</h1><p>Payment received. Original retained.</p></>:cancelled?<><h1>Checkout cancelled</h1><p>Its payment link is closed. The record stays saved.</p></>:externalPaid?<><h1>Paid through Stripe</h1><p>Open Connections → Activity to keep your receipt. Your Bankeiz balance stays separate.</p></>:recorded?<><h1>Payment recorded</h1><p>Check payment to open its exact Original.</p></>:opening?<><span className="counter-wait-mark"/><h1>Opening checkout</h1><p>Your exact request is saved. Its link opens after registration.</p></>:<><span className="counter-wait-mark"/><h1>Waiting for payment</h1><p>Scan to pay by balance, card or Note.</p></>}</div>
 {!paid&&!recorded&&!cancelled&&!opening&&<div className="counter-qr-wrap"><svg viewBox="0 0 61 61" className="counter-qr" role="img" aria-label="Checkout QR"><rect width="61" height="61" fill="#fff"/><path d={qr} fill="#172b45"/></svg></div>}
 {sale.receipts.length>1&&<p className="counter-attention">{sale.receipts.length} separate payments were received for this checkout. Review each payment below before fulfilling again.</p>}
 <div className="counter-actions">{paid||recorded||cancelled?<button type="button" className="primary-button" onClick={()=>{setEditing(true);setNotice('');}}>Next sale<ArrowUpRight size={17}/></button>:opening?<button type="button" className="primary-button" disabled={busy} onClick={()=>void act(async()=>{await api!.resumeOpening();watch.current?.wake();})}>Resume saved checkout</button>:<><button type="button" className="secondary-button" aria-label={linkCopy.copied?'Checkout link copied':'Copy checkout link'} onClick={()=>void copy(tools!.hostedCheckoutLink,linkCopy)}><CopyFeedbackIcon copied={linkCopy.copied}/>Copy link</button><button type="button" className="secondary-button" onClick={()=>void share()}><Share2 size={17}/>Share</button></>}</div>
 {!opening&&!externalPaid&&<button type="button" className="counter-text" disabled={busy||view?.phase==='checking'} onClick={()=>{setNotice('');watch.current?.wake();}}>Check payment</button>}
 {tools&&<details className="counter-disclosure"><summary><span><Code2 size={16}/>Checkout link and website button</span><ChevronDown size={16}/></summary><a className="counter-link" href={tools!.hostedCheckoutLink}>{tools!.hostedCheckoutLink}</a><label><span>Payment button</span><textarea aria-label="Fixed payment button code" rows={4} readOnly value={tools!.buttonHtml}/></label><button type="button" className="counter-text" aria-label={buttonCopy.copied?'Payment button code copied':'Copy payment button code'} onClick={()=>void copy(tools!.buttonHtml,buttonCopy)}><CopyFeedbackIcon copied={buttonCopy.copied} size={15}/>Copy button</button><p className="counter-caption">The checkout reference is recorded with payment. The customer approves the fixed total.</p></details>}
 {!!sale.receipts.length&&<details className="counter-disclosure"><summary>Payment evidence<ChevronDown size={16}/></summary>{sale.receipts.map(receipt=><dl className="counter-evidence" key={receipt.transferId}><div><dt>Received</dt><dd>{formatMoney(receipt.amountUsdCents)}</dd></div><div><dt>Payment reference</dt><dd><code>{receipt.transferId}</code></dd></div><div><dt>Original request</dt><dd><code>{receipt.clientNonce}</code></dd></div>{receipt.recordedAt&&<div><dt>Recorded</dt><dd>{new Date(receipt.recordedAt).toLocaleString()}</dd></div>}</dl>)}<button type="button" className="counter-text" disabled={busy} onClick={saveEvidence}>Save payment evidence</button></details>}
 {!paid&&!recorded&&!cancelled&&!opening&&<button type="button" className="counter-text" onClick={()=>setEditing(true)}>New checkout</button>}
 {!paid&&!recorded&&!cancelled&&(cancelConfirm===sale.request.saleId?<div className="counter-cancel-confirm"><strong>Cancel this checkout?</strong><p>The shared link will close. An accepted payment is always kept.</p><div><button className="counter-text" disabled={busy} onClick={()=>setCancelConfirm(null)}>Keep open</button><button className="counter-text" disabled={busy} onClick={()=>void act(async()=>{await api!.cancel(sale.request.saleId);setCancelConfirm(null);})}>Cancel checkout</button></div></div>:<button className="counter-text counter-cancel" disabled={busy} onClick={()=>setCancelConfirm(sale.request.saleId)}>Cancel checkout</button>)}</>}
 {history.length>0&&<details className="counter-disclosure"><summary>Saved checkouts<ChevronDown size={16}/></summary><ul className="counter-history">{history.slice(0,historyLimit).map(held=><li key={held.request.saleId}><button type="button" disabled={busy} aria-current={!showForm&&held.request.saleId===sale?.request.saleId?'true':undefined} onClick={()=>void act(async()=>{await api!.select(held.request.saleId);setEditing(false);watch.current?.wake();})}><span>{formatMoney(held.request.amountUsdCents)}<small>{new Date(held.createdAt).toLocaleString()}</small></span><span>{'receipts'in held?(held.receipts.length?'Paid':held.paymentRecorded?'Check payment':held.requestStatus==='cancelled'?'Cancelled':held.requestStatus==='opening'?'Opening':'Waiting'):'Open record'}</span></button></li>)}</ul>{history.length>historyLimit&&<button type="button" className="counter-text" onClick={()=>setHistoryLimit(value=>value+100)}>Earlier checkouts</button>}</details>}
 {(notice||view?.error)&&<p className="counter-attention" role="status">{notice||view?.error}</p>}<p className="counter-caption counter-footer">Every payment keeps its original and funding continuity.</p></section>{registerOpen&&!api&&<p className="counter-caption" role="status">{notice||"Opening your orders…"}</p>}{registerSeen&&api&&<div hidden={!registerOpen}><Suspense fallback={<p className="counter-caption">Opening your register…</p>}><CounterRegister counter={api} initialView={initialRegisterView} sealRecordExport={identity.sealRecordExport} visible={registerOpen} onBack={()=>initialRegisterView?onBack():setRegisterOpen(false)} onCheckout={()=>{setRegisterOpen(false);setEditing(false);watch.current?.wake();}}/></Suspense></div>}</>;
}
