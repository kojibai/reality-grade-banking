import { beginFeedback } from '../../core/interaction-feedback';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {NeuronFundingGap} from '../../receiz/neuron-funding';
import { currencyPresets } from '../../receiz/currency-presets';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import type { OpenIdentity } from '../../receiz/native-identity';
import { bankOperationError, bankOperationFailureDetails, isBankOperationReview, type BankOperationInput, type BankOperationReview, type BankOperations } from '../../receiz/bank-operations';
import type { BankOperationResult } from '../../receiz/bank-operations';
import { formatMoney, formatUnits } from '../../core/money';
import { BankExecutionRecoveryPanel } from './BankExecutionRecoveryPanel';
import { BankConnection } from './BankConnection';
import { CurrencySalesDates } from '../assets/CurrencySalesDates';
import { CurrencyTransferAmount, type CurrencyTransferDetails } from '../assets/CurrencyTransferAmount';
import { shareCapitalizationUsdCents } from '../../receiz/market-share-inventory';

const NeuronCardFunding=lazy(()=>import('./NeuronCardFunding').then(m=>({default:m.NeuronCardFunding})));

export function NativeOperation({ identity, input, inputKey, title, confirmLabel, onRefresh, children, operations, onResult, ownership, currencyTransfer, committedTitle, reviewDetails, currencyPurchaseName }: { identity?: OpenIdentity; input(): BankOperationInput | Promise<BankOperationInput>; inputKey: string; title: string; confirmLabel: string; committedTitle?: string; onRefresh(): void; children: ReactNode; reviewDetails?:ReactNode; currencyPurchaseName?:string; ownership?: { title: string; symbol: string }; currencyTransfer?: {neuron?:CurrencyTransferDetails['neuron'];unitPriceUsdCents: string; onCommitted(details:CurrencyTransferDetails):void}; operations?():Promise<BankOperations>; onResult?(result:BankOperationResult):Promise<void>|void }) {
  const [review, setReview] = useState<BankOperationReview | null>(null), [result, setResult] = useState<BankOperationResult | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [gap,setGap]=useState<NeuronFundingGap|null>(null);
  const [credited,setCredited]=useState<string>();
  const [reviewUnitPrice, setReviewUnitPrice] = useState<string>();
  const reviewedCompute=useRef<CurrencyTransferDetails['neuron']>(undefined);
  const [failure,setFailure]=useState<(ReturnType<typeof bankOperationFailureDetails>&{phase:'Review'|'Submission'})|null>(null);
  const report=(cause:unknown,stage:'Review'|'Submission')=>{setError(bankOperationError(cause, currencyPurchaseName));setFailure({...bankOperationFailureDetails(cause),phase:stage});};
  const diagnostics=failure&&<details className="transaction-proof-details transaction-failure-details"><summary>Failure details</summary><p>{failure.phase}{failure.status!==null&&` · HTTP ${failure.status}`}</p><code>{failure.code}</code>{failure.stage&&<p>Stage: {failure.stage} · {failure.errorName}</p>}<p className="small-copy">These details contain no credentials or account data.</p></details>;
  const [approved, setApproved] = useState(false), generation = useRef(0), running = useRef(false), api = useRef<BankOperations | null>(null), held = useRef<BankOperationReview | null>(null);
  useEffect(() => {
    generation.current++; running.current = false; setGap(null); setCredited(undefined); setReview(null); setReviewUnitPrice(undefined); setResult(null); setBusy(false); setApproved(false); setError('');setFailure(null);
    return () => { generation.current++; if (held.current) api.current?.discard(held.current); held.current = null; api.current = null; };
  }, [identity, inputKey]);
  const currencyReviewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review?.request.kind === 'issue-currency') currencyReviewHeading.current?.focus();
  }, [review]);
  const prepare = async () => {
    if (running.current) return; const ticket = generation.current; running.current = true; setBusy(true); setError('');setFailure(null);
    try {
      const pending = input();
      const request = pending instanceof Promise ? await pending : pending;
      if (ticket !== generation.current) return;
      if (!operations&&!identity?.operations) throw Error('BANK_OPERATION_RUNTIME_UNAVAILABLE');
      const connected = await (operations?operations():identity!.operations!()); if (ticket !== generation.current) return; api.current = connected;
      const next = await connected.prepare(request);
      if (ticket !== generation.current) { connected.discard(next); return; }
      if (!isBankOperationReview(next)) throw Error('BANK_OPERATION_SOURCE_MISMATCH');
      reviewedCompute.current=currencyTransfer?.neuron;
      held.current = next; setReview(next); setReviewUnitPrice(currencyTransfer?.unitPriceUsdCents); setApproved(false);
    } catch (cause) {
      if(ticket===generation.current){
        if(identity&&cause instanceof NeuronFundingGap&&cause.funding.keyId===identity.binding.keyId)setGap(cause);
        else report(cause,'Review');
      }
    }
    finally { if (ticket === generation.current) { running.current = false; setBusy(false); } }
  };
  const currencySummary = currencyTransfer && review?.request.kind === 'send-ownership' ? {
    ...(reviewedCompute.current?{neuron:reviewedCompute.current}:{}),
    quantityMicro: review.terms.quantityMicro,
    recipient: review.terms.recipient,
    feeUsdCents: review.terms.feeUsdCents,
    estimatedUsdCents: reviewUnitPrice && reviewUnitPrice !== '0'
      ? shareCapitalizationUsdCents(reviewUnitPrice, review.terms.quantityMicro) : undefined,
  } : null;
  const submittedSummary = useRef<typeof currencySummary>(null);
  const execute = async () => {
    if (!review || !approved || running.current || !api.current) return;
    const ticket = generation.current; running.current = true; setBusy(true); setError('');setFailure(null);
    try {
      const confirm = beginFeedback('approve','settled');
      const next = await api.current.execute(review, review.confirmationDigest);if(ticket===generation.current)await onResult?.(next);
      if (ticket === generation.current) {
        submittedSummary.current = currencySummary;
        setResult(next); setReview(null); held.current = null;
        if (next.status === 'committed') {
          confirm();
          if (currencySummary) currencyTransfer?.onCommitted({...currencySummary,retentionWarning:next.retentionWarning});
          onRefresh();
        }
      }
    } catch (cause) { if (ticket === generation.current) report(cause,'Submission'); }
    finally { if (ticket === generation.current) { running.current = false; setBusy(false); } }
  };
  if (result) return <section className="native-operation-result" aria-live="polite">
    {result.status === 'committed' && <div className="status-icon success"><Check size={30} /></div>}
    <h1 className="sheet-hero">{result.status === 'committed' ? committedTitle ?? 'Transaction complete.' : result.status === 'zero-write' ? 'Transaction not completed.' : 'Confirming your transaction.'}</h1>
    <p className="body-copy">{result.status === 'committed' ? 'The accepted transaction proof is saved on this device. Your account is refreshing from its source.' : result.status === 'zero-write' ? 'The native service confirmed that this transaction made no changes. Review new terms to try again.' : 'Keep this transaction’s reference. Check its recorded outcome before starting another; your original request is preserved.'}</p>
    {result.retentionWarning && <p className="body-copy small-copy" role="status">{result.retentionWarning}</p>}{identity && <BankExecutionRecoveryPanel identity={identity} onRefresh={onRefresh} open={result.status==='unknown'}
      operationId={result.status==='unknown'?result.operationId:undefined}
      onResolved={result.status==='unknown'?next=>{
        setResult(next);
        if(next.status==='committed'&&submittedSummary.current)currencyTransfer?.onCommitted({...submittedSummary.current});
        const ticket=generation.current;
        void Promise.resolve().then(()=>onResult?.(next)).catch(cause=>{if(ticket===generation.current)report(cause,'Submission');});
      }:undefined} />}
    {result.status === 'zero-write' && <button className="secondary-button" onClick={() => setResult(null)}>Review again</button>}
  </section>;
  const deposit=credited&&<p className="body-copy" role="status">{formatMoney(credited)} added to Reserve. Review the current order before you buy.</p>;
  if (gap&&identity) return <>{deposit}<Suspense fallback={<p role="status">Opening funding details…</p>}>
    <NeuronCardFunding gap={gap} identity={identity} edit={()=>setGap(null)}
      refresh={amount=>{setGap(null);if(amount)setCredited(amount);void prepare();}}/>
  </Suspense></>;
  if (review) {
    const t = review.terms, request = review.request, rail = 'rail' in request ? request.rail : null;
    const placement = request.kind === 'book-currency-service' ? request.placement : null;
    const fundingPlacement = placement?.kind === 'fund-service-request';
    const refundingPlacement = placement?.kind === 'cancel-service-request'
      || placement?.kind === 'reserve-service-placement' && Boolean(placement.fundedRequestId);
    const issuePolicy = request.kind === 'issue-currency' ? request.policy : null;
    const twin='twin'in request&&request.twin;
    const quote=t.neuronQuote;
    const onPurchase=issuePolicy?.kind==='fixed-reserve-pool'&&issuePolicy.issueOnPurchase;
    const creatorUnits = issuePolicy?.kind === 'constant-product-pool' ? issuePolicy.creatorQuantityMicro : '0';
    return <section className="native-operation-review"><h1 className="sheet-hero" ref={issuePolicy ? currencyReviewHeading : undefined} tabIndex={issuePolicy ? -1 : undefined}>Review {title.toLowerCase()}.</h1>
      {deposit}
      {reviewDetails}
      {currencySummary && ownership && <CurrencyTransferAmount {...currencySummary} symbol={ownership.symbol}/>}
      <div className="detail-list">
        {!currencySummary && (request.kind === 'send-ownership' || request.kind === 'sell-share' && request.buyer === 'currency-pool') && ownership && <div><span>Asset</span><strong>{ownership.title}</strong></div>}
        {request.kind==='issue-currency'&&issuePolicy&&<>
          <div><span>{currencyPresets[issuePolicy.preset ?? 'currency'].label}</span><strong>{request.definition.name} · {request.definition.symbol}</strong></div>
          <div><span>Pricing</span><strong>{issuePolicy.kind==='constant-product-pool'?'Market pool':issuePolicy.neuronSpreadBps?'Live · 0.5% to pool':formatMoney(issuePolicy.priceUsdCentsPerUnit)+' per unit'}</strong></div>
          <div><span>Units you keep</span><strong>{formatUnits(creatorUnits)} {request.definition.symbol}</strong></div>
          {onPurchase?<div><span>Issued at launch</span><strong>0 {request.definition.symbol}</strong></div>:<div><span>Units in Market</span><strong>{formatUnits((BigInt(t.quantityMicro)-BigInt(creatorUnits)).toString())} {request.definition.symbol}</strong></div>}
          <div><span>Sales control</span><strong>{issuePolicy.issuerControls?'Issuer-managed':'Fixed terms'}</strong></div>
          <CurrencySalesDates window={issuePolicy.salesWindow} />
        </>}
        {request.kind==='manage-currency'&&<>
          {request.changes.governanceCharterSha256&&<div><span>Community charter</span><strong className="proof-coordinate">{request.changes.governanceCharterSha256}</strong></div>}
          {request.changes.priceUsdCentsPerUnit!==undefined&&<div><span>New purchase price per unit</span><strong>{formatMoney(request.changes.priceUsdCentsPerUnit)}</strong></div>}
          {request.changes.salesPaused!==undefined&&<div><span>New sales</span><strong>{request.changes.salesPaused?'Paused':'Open'}</strong></div>}
        </>}
        {request.kind==='issue-currency-note'&&<div><span>Payable to</span><strong>{request.recipient??'Holder of the note'}</strong></div>}
        {twin&&<div><span>Neurons</span><strong>{request.kind==='buy-currency'?'Paid plan or purchase':'Wallet → Twin usage'}</strong></div>}
        {quote&&<>
          <div><span>Inference · Pulse {quote.pulse.toLocaleString()}</span><strong>${(quote.priceMicros/1e6).toFixed(6)}</strong></div>
          {quote.units!=='0'&&<div><span>Backing per NEU</span><strong>${(Number(quote.poolCents)/Number(quote.units)/100).toFixed(6)}</strong></div>}
          <div><span>{twin?'Market reference':'Base order'}</span><strong>{formatMoney(quote.baseCents)}</strong></div>
          {!twin&&<div><span>To pool · 0.5%</span><strong>{formatMoney(quote.spreadCents)}</strong></div>}
        </>}
        {quote&&!twin&&t.fundingComponents?.map(part=><div key={part.rail}><span>{part.rail==='reserve'?'Reserve':'Settlement'}</span><strong>{formatMoney(part.amountUsdCents)}</strong></div>)}
        {!twin&&request.kind==='buy-currency'&&<div><span>Payment destination</span><strong>Currency pool</strong></div>}
        {!twin&&request.kind==='sell-share'&&request.buyer==='currency-pool'&&<div><span>Payment source</span><strong>Currency pool</strong></div>}
        {request.kind==='fund-asset'&&<div><span>Asset</span><strong>{request.definition.name}</strong></div>}
        {rail && !(request.kind==='sell-share'&&request.buyer==='currency-pool') && <div><span>Account</span><strong>{rail === 'reserve' ? 'Reserve' : 'Settlement'}</strong></div>}
        {t.recipient && <div><span>Recipient</span><strong>{t.recipient}</strong></div>}
        {t.debitUsdCents !== '0' && <div><span>{fundingPlacement?'Maximum balance hold':issuePolicy?.kind==='constant-product-pool'?'Starting liquidity from your Wallet':'You pay'}</span><strong>{formatMoney(t.debitUsdCents)}</strong></div>}
        {t.debitPhiMicro !== '0' && <div><span>{fundingPlacement?'Exact hold':'Exact value'}</span><strong>{formatUnits(t.debitPhiMicro)} Φ</strong></div>}
        {request.kind==='sell-share'&&request.buyer==='currency-pool'&&'assetId'in request&&request.assetId===neuronAssetId&&!twin&&t.payoutComponents&&
          (['reserve','settlement'] as const).map(rail=><div key={rail}>
            <span>{rail==='reserve'?'Reserve':'Settlement'}</span>
            <strong>{formatMoney(t.payoutComponents?.find(part=>part.rail===rail)?.amountUsdCents??'0')}</strong>
          </div>)}
        {t.creditUsdCents !== '0' && <div><span>{refundingPlacement?'Balance returned':'You receive'}</span><strong>{formatMoney(t.creditUsdCents)}</strong></div>}
        {t.creditPhiMicro !== '0' && <div><span>{refundingPlacement?'Exact return':'Exact received value'}</span><strong>{formatUnits(t.creditPhiMicro)} Φ</strong></div>}
        {onPurchase&&<div><span>Supply</span><strong>On purchase · No cap</strong></div>}
        {!onPurchase && !currencySummary && t.quantityMicro !== '0' && <div><span>{request.kind === 'send-ownership' || request.kind === 'sell-share' ? 'Ownership' : request.kind === 'issue-currency' ? 'Supply cap' : request.kind === 'buy-currency' ? 'Currency units' : 'Asset units'}</span><strong>{formatUnits(t.quantityMicro)}{request.kind === 'send-ownership' && ownership ? ' ' + ownership.symbol : ''}</strong></div>}
        <div><span>{quote?'Other fees':'Fee'}</span><strong>{formatMoney(t.feeUsdCents)}</strong></div>
        {t.debitUsdCents !== '0' && !fundingPlacement && <div><span>Total debit</span><strong>{formatMoney((BigInt(t.debitUsdCents) + BigInt(t.feeUsdCents)).toString())}</strong></div>}
      </div>
      <details className="transaction-proof-details"><summary>Transaction proof</summary>
        {'prepaidMicro'in request&&request.prepaidMicro&&<div className="detail-list"><div><span>Included from plan or purchase</span><strong>{formatUnits(request.prepaidMicro)} NEU</strong></div></div>}
        {(t.fundingComponents||t.payoutComponents)&&<div className="detail-list">{(t.fundingComponents??t.payoutComponents)?.map(part=><div key={part.rail}><span>{part.rail==='reserve'?'Reserve':'Settlement'}</span><strong>{formatMoney(part.amountUsdCents)} · {formatUnits(part.amountPhiMicro)} Φ</strong></div>)}</div>}{t.assetDigest && <p className="proof-coordinate">Asset: {t.assetDigest}</p>}<p className="proof-coordinate">Review: {review.confirmationDigest}</p><p className="small-copy">Terms expire at ☤µKAI {t.expiresAtKaiUPulse}.</p></details>
      <label className="consent-option"><input type="checkbox" checked={approved} disabled={busy} onChange={event => setApproved(event.target.checked)} /><span>I approve this exact transaction and its displayed terms.</span></label>
      <button className="primary-button" disabled={busy || !approved} onClick={() => void execute()}>{busy ? 'Confirming transaction…' : confirmLabel}<ArrowRight size={17} /></button>
      <button className="secondary-button" disabled={busy} onClick={() => { api.current?.discard(review); held.current = null; setReview(null); setApproved(false); }}>Edit details</button>
      {error && <><p className="error-message" role="status">{error}</p>{diagnostics}</>}
    </section>;
  }
  return <>{deposit}<fieldset className="native-operation-fields" disabled={busy}>{children}</fieldset>{!currencyTransfer && <div className="note-box"><ShieldCheck size={18} /><p>Review verifies the available terms. Your final approval authorizes the transaction.</p></div>}<button className="primary-button" disabled={busy} onClick={() => void prepare()}>{busy ? 'Verifying transaction…' : `Review ${title.toLowerCase()}`}<ArrowRight size={17} /></button>{error && <><p className="error-message" role="status">{error}</p>{diagnostics}{identity && failure?.code==='BANK_EXECUTION_PENDING' && <BankExecutionRecoveryPanel identity={identity} open onRefresh={onRefresh} onResolved={()=>{setError('');setFailure(null);}}/>}{identity && error.startsWith('Approve the required') && <BankConnection identity={identity} onRefresh={onRefresh} />}</>}</>;
}
