import { beginFeedback } from '../../core/interaction-feedback';
import { preparePaymentConnection } from '../../receiz/payment-connection';
import {InlineOpening} from '../../components/InlineOpening';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Banknote, Building2, Check, ChevronRight, CircleDollarSign, LockKeyhole, Package, ShieldCheck, Upload } from 'lucide-react';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { HeldDeposit } from '../../receiz/deposit-source';
import type { CardCheckout, CardDepositStatus } from '../../receiz/card-deposit';
import { BANK_CARD_CONSENT } from '../../receiz/config';
import { AmountInput } from '../../components/AmountInput';
import { formatMoney } from '../../core/money';
import { ReceizCardCheckout } from './ReceizCardCheckout';
import { OfflineNotes } from '../notes/OfflineNotes';
import { CustodyDelivery } from './CustodyDelivery';
import { BuyAmountPresets } from '../market/TradeAmountPresets';
import './deposit.css';
import {UnfinishedCheckouts} from '../../components/UnfinishedCheckouts';

const ReceivedOriginal=lazy(()=>import('./ReceivedOriginal').then(module=>({default:module.ReceivedOriginal})));

function OriginalsValueLink(){
  return <a className="deposit-originals-link" href="/learn/earn-from-originals/"><span><strong>Earn from Originals</strong><small>Seal. Accrue. Sign to unlock.</small></span><ArrowUpRight size={17} aria-hidden="true"/></a>;
}

export function LiveDeposit({ identity, onClose, onRefresh, resumeSessionId, onResumeConsumed, funding, onCreateAsset, onAssetBack, initialKind='choose' }: { onAssetBack?:()=>void;initialKind?:'choose'|'asset'; onCreateAsset?:()=>void;resumeSessionId?:string|null;onResumeConsumed?:()=>void;identity: OpenIdentity; onClose: () => void; onRefresh: () => void; funding?:{purchase?:{itemId:string;title:string};purpose?:'purchase'|'payment';initialAmount?:string;onBack?(amount:string):void;onCheckout?(checkout:Pick<CardCheckout,'sessionId'|'amountUsdCents'>):void;onPurchaseApproved?(checkout:Pick<CardCheckout,'sessionId'|'amountUsdCents'>):void;onCredited(checkout:Pick<CardCheckout,'sessionId'|'amountUsdCents'>):void} }) {
  const [kind, setKind] = useState<'choose' | 'asset' | 'dollars' | 'note'>(funding?'dollars':initialKind);
  const [amount, setAmount] = useState(funding?.initialAmount??'');
  const [deposit, setDeposit] = useState<HeldDeposit | null>(null), [checkout, setCheckout] = useState<CardCheckout | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [cardStatus, setCardStatus] = useState('');
  const [retainedCheckouts, setRetainedCheckouts] = useState<CardCheckout[]>([]);
  const [observedStatuses,setObservedStatuses]=useState<Record<string,CardDepositStatus['status']>>({});
  const credit=useRef<{sessionId:string;confirm:()=>void}|null>(null);
  const returnedSession=useRef(resumeSessionId);
  const generation = useRef(0), pending = useRef(false), terminalCheckouts = useRef(new Set<string>());
  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => {if(initialKind==='asset'&&!resumeSessionId)return;let alive=true;generation.current++;pending.current=false;setBusy(false);
    const read=identity.pendingCardDeposits?identity.pendingCardDeposits():identity.pendingCardDeposit?identity.pendingCardDeposit().then(value=>value?[value]:[]):Promise.resolve([]);
    void read.then(values=>{if(!alive)return;setRetainedCheckouts(current=>[...current,...values.filter(value=>!terminalCheckouts.current.has(value.sessionId)&&!current.some(item=>item.sessionId===value.sessionId))]);
      const sessionId=returnedSession.current;if(!sessionId)return;returnedSession.current=null;onResumeConsumed?.();setKind('dollars');const saved=values.find(value=>value.sessionId===sessionId);
      if(!saved){setError('This checkout is not saved under the open ID. Open the ID that started the deposit to check its result.');return;}
      setCheckout(saved);setCardStatus('checking');void checkCheckout(saved);
    }).catch(cause=>{if(alive)setError(cause instanceof Error?cause.message:'Check your unfinished deposit before trying again.');});
    return()=>{alive=false;generation.current++;};
  },[identity]);
  const run = async (operation: () => Promise<void>) => { if (pending.current) return; pending.current = true; const ticket = generation.current; setBusy(true); setError(''); try { await operation(); } catch (cause) { if (ticket === generation.current) setError(cause instanceof Error ? cause.message : 'This deposit could not be opened.'); } finally { if (ticket === generation.current) {pending.current = false;setBusy(false);} } };
  const hold = async (file?: File) => { if (!file) return;
    const ticket = generation.current; await run(async () => { const value = await identity.holdProof(file); if (ticket === generation.current) { setDeposit(value); onRefresh(); } }); };
  const applyCardStatus=(value:CardCheckout,result:CardDepositStatus)=>{setObservedStatuses(values=>({...values,[value.sessionId]:result.status}));const firstCredit=result.status==='credited'&&!terminalCheckouts.current.has(value.sessionId);if(['credited','expired','unpaid'].includes(result.status)){terminalCheckouts.current.add(value.sessionId);setRetainedCheckouts(values=>values.filter(item=>item.sessionId!==value.sessionId));}setCardStatus(result.status);if(result.status==='credited')onRefresh();if(firstCredit&&credit.current?.sessionId===value.sessionId)credit.current.confirm();if(firstCredit)funding?.onCredited({sessionId:value.sessionId,amountUsdCents:value.amountUsdCents});};
  const checkCheckout=(value:CardCheckout)=>run(async()=>{const ticket=generation.current;try{const result=await identity.checkCardDeposit(value);if(ticket===generation.current)applyCardStatus(value,result);}catch(cause){if(ticket===generation.current)setCardStatus('needs-check');throw cause;}});
  if (kind === 'dollars' && !checkout && !amount && !resumeSessionId) preparePaymentConnection();
  const checkCard=()=>checkout?checkCheckout(checkout):Promise.resolve();
  const cancelCheckout=(value:CardCheckout)=>run(async()=>{
    if(!identity.cancelCardDeposit)return;const ticket=generation.current,result=await identity.cancelCardDeposit(value);if(ticket!==generation.current)return;
    setObservedStatuses(values=>({...values,[value.sessionId]:result.status}));
    if(['expired','unpaid','credited'].includes(result.status)){terminalCheckouts.current.add(value.sessionId);setRetainedCheckouts(values=>values.filter(item=>item.sessionId!==value.sessionId));if(result.status==='credited'){onRefresh();setError('This payment already completed. Its funds are in your balance.');}}
    else setError(result.status==='settling'?'This payment is processing. Its original checkout remains saved.':'This checkout is still open. Try cancelling again.');
  });
  const startCheckout = () => run(async () => {
    const ticket = generation.current;
    const confirm = beginFeedback('open','credited');
    const value = await identity.beginCardDeposit(amount, true);
    if (ticket !== generation.current) return;
    credit.current = {sessionId:value.sessionId,confirm};
    const approved = {sessionId: value.sessionId, amountUsdCents: value.amountUsdCents};
    funding?.onCheckout?.(approved);
    if (funding?.purchase) funding.onPurchaseApproved?.(approved);
    setCheckout(value);
    setRetainedCheckouts(values => [value, ...values.filter(item => item.sessionId !== value.sessionId)]);
  });
  const saveProof = () => { if (!deposit) return; const url = URL.createObjectURL(new Blob([new Uint8Array(deposit.bytes)])), link = document.createElement('a'); link.href = url; link.download = deposit.filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  if (kind === 'note') return <OfflineNotes identity={identity} mode="deposit" allowCurrencyNotes={!funding} backLabel={funding?(funding.purpose==='payment'?'Back to payment':'Back to purchase'):'All add options'} onBack={() => funding?funding.onBack?.(amount):setKind('choose')} onRefresh={onRefresh} />;
  return <div className="deposit-flow">
    {kind !== 'choose' && !funding?.purchase && <button className="back-link" aria-label={kind==='asset'&&onAssetBack?'Back to creating':undefined} disabled={busy} onClick={() => { if(kind==='asset'&&onAssetBack){onAssetBack();return;}if(funding){funding.onBack?.(amount);return;}setKind('choose'); setDeposit(null); setAmount(''); setCheckout(null); setCardStatus(''); setError(''); }}><ArrowLeft size={16} />{kind==='asset'&&onAssetBack?'Back to creating':funding?(funding.purpose==='payment'?'Back to payment':'Back to purchase'):'All options'}</button>}
    {kind === 'choose' && <><header className="deposit-intro"><div><h1 className="sheet-hero">Add money to<br/>your account.</h1><p className="body-copy">Money and assets.<br/>One account.</p></div><img src="/art/proof-assets-384.webp" width="1024" height="896" alt="" decoding="async"/></header><p className="deposit-choice-label">Choose what you’re adding.</p><div className="deposit-options">
      <button className="deposit-money-choice" onClick={() => setKind('dollars')}><span className="choice-icon green"><CircleDollarSign /></span><span><strong>Add money</strong><small>Secure payment checkout</small></span><ChevronRight size={20} /></button>
      <button onClick={() => onCreateAsset?onCreateAsset():setKind('asset')}><span className="choice-icon blue"><Building2 /></span><span><strong>An asset</strong><small>Create or upload its original proof object</small></span><ChevronRight size={20} /></button>
      <button onClick={() => setKind('note')}><span className="choice-icon green"><Banknote aria-hidden="true" /></span><span><strong>Notes</strong><small>Settlement and currency Notes</small></span><ChevronRight size={20} /></button>
    </div><p className="trust-line"><ShieldCheck size={18} />Your source and history stay connected.</p><details className="deposit-consent-details"><summary>Details</summary><p className="body-copy small-copy">Adding funds brings money into your proof-native account. Its Original carries the value and proof. A completed Note can travel directly between people, including offline. Bankeiz provides convenient tools; any receiving implementation preserves the exact value, ownership and history.</p></details><OriginalsValueLink/></>}
    {deposit && <><div className={`status-icon ${deposit.kind === 'proof' ? 'success' : ''}`}>{deposit.kind === 'proof' ? <Check size={34} /> : <Package size={31} />}</div><h1 className="sheet-hero">{deposit.kind === 'intake' ? 'Your deposit request is saved.' : 'Your proof is in your account.'}</h1><p className="body-copy">{deposit.kind === 'intake' ? `${deposit.title} stays yours while custody, ownership terms and funding are verified.` : 'The complete original proof is verified and held privately on this device.'}</p>
      <div className="detail-list"><div><span>Asset</span><strong>{deposit.title}</strong></div>{deposit.intake && <div><span>Quantity</span><strong>{deposit.intake.quantity}</strong></div>}<div><span>Status</span><strong>{deposit.kind === 'intake' ? deposit.delivery ? 'Awaiting verified receipt' : 'Awaiting custody instructions' : 'Original proof held'}</strong></div>{deposit.pulse && <div><span>☤KAI</span><strong>{deposit.pulse}</strong></div>}</div>
      {deposit.delivery && <CustodyDelivery instructions={deposit.delivery} />}
      <div className="note-box"><ShieldCheck size={18} /><p>{deposit.kind === 'intake' ? deposit.delivery ? 'Your request is saved. Physical custody and value are confirmed by the verified receipt after your item arrives.' : 'Add the delivery or ownership instructions for this asset. Its verified intake and financial records establish custody and any funds added to your account.' : 'Ownership recovery and spendable value follow the proof’s verification and execution rules.'}</p></div>
      <button className="primary-button" onClick={saveProof}>Save original proof</button><button className="secondary-button" onClick={onClose}>Done</button>
    </>}
    {kind === 'dollars' && !checkout && <>
      <div className="deposit-payment-step">
        <header className="deposit-payment-heading">
          <div>
            <h1 className="sheet-hero">{funding?.purchase ? 'Buy ownership.' : 'Add to your balance.'}</h1>
            {funding?.purchase && <p className="body-copy">{funding.purchase.title}</p>}
          </div>
          <span className="deposit-payment-symbol" aria-hidden="true">
            {funding?.purchase ? <Building2 size={23}/> : <CircleDollarSign size={23}/>}
          </span>
        </header>
        {funding && <p className="body-copy">{funding.purpose === 'payment'
          ? 'Add money to your account. You’ll review the payment after your deposit is credited.'
          : funding.purchase
            ? 'Choose your dollar budget. Your payment buys that amount of ownership at the live Market price; the final quantity can change.'
            : 'Choose an amount for this purchase. You can buy a fraction of the asset. You’ll review the trade after your deposit is credited.'}</p>}
        <div className="deposit-payment-amount">
          <AmountInput label="Amount" value={amount} onChange={setAmount} dollars suffix="USD" disabled={busy}/>
          <BuyAmountPresets value={amount} onChange={setAmount} disabled={busy}
            label={funding?.purchase ? undefined : 'Suggested deposit amounts'}/>
        </div>
        {funding && !funding.purchase && <button type="button" className="secondary-button" disabled={busy} onClick={() => setKind('note')}>Pay with a Note</button>}
        <p className="deposit-payment-summary">
          <LockKeyhole size={16} aria-hidden="true"/>
          <span>{funding?.purchase
            ? 'Continue to approve this purchase budget. After your payment is credited, the purchase continues automatically for this asset.'
            : 'Choose how to pay at secure checkout. Your progress is saved on this device.'}</span>
        </p>
        <button type="button" className="primary-button" disabled={busy} onClick={() => void startCheckout()}>
          {funding?.purchase ? 'Continue to payment' : funding ? 'Continue' : 'Continue to checkout'}
          {busy ? <InlineOpening compact label="Preparing secure payment"/> : <ArrowRight size={17} aria-hidden="true"/>}
        </button>
        <details className="deposit-consent-details">
          <summary>{funding?.purchase ? 'Purchase details' : 'Details'}</summary>
          <p className="body-copy small-copy">{funding?.purchase
            ? 'You approve the displayed dollar budget for this asset at the live Market execution price. The payment funds the purchase; its final ownership quantity can change. The existing Receiz payment and trade rules apply, and your signing key stays on this device.'
            : BANK_CARD_CONSENT}</p>
          {!funding?.purchase && <p className="body-copy small-copy">Your funds enter the proof-native economy. The Original carries their value and proof. Completed Notes can travel directly between people, including offline. Any receiving implementation keeps the exact value, ownership, history and use rights together.</p>}
        </details>
      </div>
      <UnfinishedCheckouts entries={retainedCheckouts.map(value=>({id:value.sessionId,amountUsdCents:value.amountUsdCents,label:observedStatuses[value.sessionId]==='settling'?'Check payment status':undefined,cancellable:observedStatuses[value.sessionId]!=='settling'}))} busy={busy} onResume={id=>{const value=retainedCheckouts.find(row=>row.sessionId===id);if(!value)return;funding?.onCheckout?.({sessionId:value.sessionId,amountUsdCents:value.amountUsdCents});setCheckout(value);setCardStatus(observedStatuses[value.sessionId]??'');setError('');}} onCancel={identity.cancelCardDeposit?id=>{const value=retainedCheckouts.find(row=>row.sessionId===id);if(value)void cancelCheckout(value);}:undefined}/>
    </>}
    {kind === 'dollars' && checkout && cardStatus !== 'credited' && <><h1 className="sheet-hero">{funding?.purchase?'Buy':'Add'} {formatMoney(checkout.amountUsdCents)}{funding?.purchase?' of ownership.':'.'}</h1><p className="body-copy">{funding?.purchase?funding.purchase.title:'Complete your secure payment.'}</p></>}
    {kind === 'dollars' && (checkout ? ['', 'open'].includes(cardStatus) : Boolean(amount.trim())) &&
      <ReceizCardCheckout checkout={checkout} onCheck={checkCard}/>}
    {kind === 'dollars' && checkout && cardStatus !== 'credited' && <>{!['','open'].includes(cardStatus) && <><p className="body-copy" role="status">{cardStatus==='checking'?'Checking your saved deposit…':cardStatus==='needs-check'?'Your saved deposit needs a status check.':''}</p><button className="secondary-button" disabled={busy} onClick={()=>void checkCard()}>Check deposit status</button></>}{['open','settling','expired','unpaid'].includes(cardStatus) && <p className="body-copy" role="status">{cardStatus === 'settling' ? 'Your payment is processing. Account credit is pending.' : cardStatus === 'expired' ? 'This checkout expired. No deposit was confirmed.' : cardStatus === 'unpaid' ? 'Payment was not completed.' : 'This payment is still open.'}</p>}</>}
    {kind === 'dollars' && checkout && cardStatus === 'credited' && <><div className="status-icon success"><Check size={34} /></div><h1 className="sheet-hero">Added to your balance.</h1><div className="success-amount">{formatMoney(checkout.amountUsdCents)}</div><p className="body-copy">Your funds are credited to your account.</p><button className="primary-button" onClick={onClose}>Done</button></>}
    {kind === 'asset' && identity.receivedProof&&<Suspense fallback={<p className="body-copy" role="status"><InlineOpening label="Preparing original verification"/></p>}><ReceivedOriginal identity={identity} onRefresh={onRefresh} onClose={onClose} onCreateAsset={onCreateAsset}/></Suspense>}
    {kind === 'asset' && !identity.receivedProof && !deposit && <><header className="deposit-step-intro"><img src="/art/proof-assets-384.webp" width="1024" height="896" alt="" decoding="async"/><h1 className="sheet-hero">Deposit an asset.</h1><p className="body-copy">Upload its original proof object to verify its source and ownership.</p></header><label className="file-drop"><Upload size={30} /><strong>{busy ? 'Verifying original proof…' : 'Upload proof object'}</strong><span>Original PNG, PDF, SVG, JSON or supported file</span><input disabled={busy} type="file" onChange={event => void hold(event.target.files?.[0])} aria-label="Choose original proof object" /></label>{onCreateAsset&&<p className="deposit-create-route">Don’t have a proof object? <button type="button" aria-label="Create an asset instead" onClick={onCreateAsset}>Create an asset<ArrowRight size={13}/></button></p>}</>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </div>;
}
