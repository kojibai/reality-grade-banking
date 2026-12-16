import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Coins, Gift, ImagePlus, Tag, Ticket, LockKeyhole, SlidersHorizontal, Vote, X } from 'lucide-react';
import { formatMoney, formatUnits, parseAmount, SCALE } from '../../core/money';
import { microPulsesSinceGenesis } from '../../../native/receiz/app/utils/kai_pulse';
import { AmountInput } from '../../components/AmountInput';
import {NeuronTerms} from './NeuronTerms';
import { CurrencyMark } from '../../components/CurrencyMark';
import { InlineOpening } from '../../components/InlineOpening';
import { verifyNativeAssetSource, type NativeAssetPacket } from '../../receiz/native-asset';
import { assetHex } from '../../receiz/native-asset-protocol';
import type { OpenIdentity } from '../../receiz/native-identity';
import { bankOperationDollars } from '../../receiz/bank-operations';
import { validateAssetDefinition } from '../../receiz/asset-definition';
import type { AssetComposerDraft } from '../../receiz/asset-composer';
import { inspectNativeCurrencyPolicy, nativeCurrencyLaunch, nativeCurrencyPresets, nativeCurrencyPrice, type NativeCurrencyPreset } from '../../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import { NativeOperation } from '../account/NativeOperation';
import type { CurrencyVotingContext } from '../voting/VotingBoard';
import { currencyPresets } from '../../receiz/currency-presets';
import { isFoundingSigner } from '../voting/founding/charters';
import './asset-studio.css';
import './issue-currency.css';

const presetIcons = { currency: Coins, 'service-credit': Ticket, coupon: Tag, rewards: Gift };
const VotingBoard = lazy(() => import('../voting/VotingBoard').then(module => ({ default: module.VotingBoard })));
const CurrencyCharterLink = lazy(() => import('./CurrencyCharterLink').then(module => ({ default: module.CurrencyCharterLink })));

function salesDateToKai(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw Error('Enter a valid sales date and time.');
  const kai = microPulsesSinceGenesis(date);
  if (kai <= 0n || kai > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Enter a sales date within the supported calendar.');
  return kai.toString();
}

export function IssueCurrency({ identity, onRefresh, onDone }: { identity: OpenIdentity; onRefresh(): void; onDone?():void }) {
  const [step, setStep] = useState<'details' | 'terms'>('details');
  const [neuronOwner,setNeuronOwner] = useState<OpenIdentity>();
  const [loadingMark,setLoadingMark] = useState(false);
  const [markError,setMarkError] = useState('');
  const neuron = neuronOwner === identity && isFoundingSigner(identity.binding);
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [preset, setPreset] = useState<NativeCurrencyPreset>('currency');
  const [units, setUnits] = useState('');
  const [creatorUnits, setCreatorUnits] = useState('');
  const [seed, setSeed] = useState('');
  const [price, setPrice] = useState('');
  const [issuerControls, setIssuerControls] = useState(false);
  const [includeGovernance, setIncludeGovernance] = useState(false);
  const [fractionalUnits, setFractionalUnits] = useState(false);
  const [salesStart, setSalesStart] = useState('');
  const [salesEnd, setSalesEnd] = useState('');
  const [description, setDescription] = useState('');
  const [artwork, setArtwork] = useState<File | null>(null);
  const draft = useMemo<AssetComposerDraft>(() => ({
    title: name, description, kind: artwork ? 'image' : 'moment', longForm: '',
    files: artwork ? [{ id: 'currency-artwork', role: 'primary', file: artwork }] : [],
  }), [artwork, description, name]);
  const [artworkPreview, setArtworkPreview] = useState<{ file: File; url: string } | null>(null);
  const [issueSource, setIssueSource] = useState<NativeAssetPacket | null>(null);
  const [governance, setGovernance] = useState<{ name: string; code: string; accountUid: string; digest: string; currency: CurrencyVotingContext } | null>(null);
  const [linkedCharter, setLinkedCharter] = useState<string>();
  const [readingCharter,setReadingCharter]=useState(false);
  const [openingGovernance, setOpeningGovernance] = useState(false);
  const [governanceError, setGovernanceError] = useState('');
  const governanceButton = useRef<HTMLButtonElement>(null);
  const returningFromGovernance = useRef(false);
  const governanceHeading = useRef<HTMLHeadingElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const changedStep = useRef(false);
  const controlGroup = useId();

  useEffect(() => {
    if (!artwork) return;
    const url = URL.createObjectURL(artwork);
    setArtworkPreview({ file: artwork, url });
    return () => URL.revokeObjectURL(url);
  }, [artwork]);

  useEffect(() => {
    if (changedStep.current) stepHeading.current?.focus();
  }, [step]);

  useEffect(() => {
    if (governance) governanceHeading.current?.focus();
    else if (returningFromGovernance.current) { returningFromGovernance.current = false; governanceButton.current?.focus(); }
  }, [governance,readingCharter]);

  async function prepareNeuron() {
    if (!isFoundingSigner(identity.binding) || loadingMark) return;
    setLoadingMark(true);
    setMarkError('');
    try {
      const response = await fetch('/neuron.png', {redirect:'error'});
      if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'image/png') throw Error();
      const bytes=await response.arrayBuffer();
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
      if(digest!=='0b287468f0d97b7fce476426e1aa10993c73c47b31f752a2e1bfdc16e4a80d55')throw Error();
      setArtwork(new File([bytes],'Neuron.png',{type:'image/png'}));
      setName('Neuron'); setSymbol('NEU'); setPreset('currency');
      setDescription('NEU · Neuron. Each funded purchase issues whole units. Send them directly to a Receiz ID. Selling returns the proportional backing shown in the wallet review and retires the units.');
      setUnits('1'); setCreatorUnits(''); setSeed(''); setPrice('0.01');
      setSalesStart(''); setSalesEnd(''); setIssuerControls(true); setIncludeGovernance(true); setFractionalUnits(false);
      setNeuronOwner(identity);
      openStep('terms');
    } catch {setMarkError('The Neuron artwork could not be verified. Try again.');}
    finally {setLoadingMark(false);}
  }

  const quantityIncrementMicro = fractionalUnits ? '1000' : undefined;
  const increment = BigInt(quantityIncrementMicro ?? SCALE);
  const readUnits = (value: string) => /^\d{1,18}(?:\.\d{1,6})?$/u.test(value.trim()) ? BigInt(parseAmount(value)) : null;
  const supplyQuantityMicro = readUnits(units);
  const creatorQuantityMicro = creatorUnits.trim() ? readUnits(creatorUnits) : 0n;
  const pooled = creatorQuantityMicro !== null && creatorQuantityMicro > 0n;
  const marketUnits = supplyQuantityMicro !== null && creatorQuantityMicro !== null ? supplyQuantityMicro - creatorQuantityMicro : null;
  const marketShort = marketUnits !== null && pooled && marketUnits < 2n * SCALE;
  let openingPrice: string | null = null;
  if (pooled && marketUnits !== null && !marketShort) {
    try {
      const cents = BigInt(bankOperationDollars(seed)) * SCALE / marketUnits;
      openingPrice = formatMoney((cents > 0n ? cents : 1n).toString());
    } catch { /* The seed amount is still being entered. */ }
  }

  async function openGovernance(source: NativeAssetPacket) {
    if (openingGovernance) return;
    setOpeningGovernance(true);
    setGovernanceError('');
    try {
      const { receipt } = await verifyNativeAssetSource(source);
      if (receipt.schema !== 'receiz.bank.native-asset-receipt.v1' || receipt.review.request.kind !== 'issue-currency'
        || receipt.review.request.actorReceizId !== identity.binding.artifactOwnerReceizId) throw new Error('CURRENCY_ISSUE_SOURCE_MISMATCH');
      const { id, currency, sourceSha256 } = receipt.assetAfter;
      if (!assetHex(id) || !assetHex(sourceSha256) || !currency?.policy.issuerControls || !currency.issuerAccountId) throw new Error('CURRENCY_GOVERNANCE_UNAVAILABLE');
      setGovernance({
        name: receipt.review.request.definition.name, code: receipt.review.request.definition.symbol,
        accountUid: currency.issuerAccountId,
        digest: sourceSha256,
        currency: { assetId: id,
          ...(currency.policy.kind==='fixed-reserve-pool' && currency.policy.issueOnPurchase
            ? {issueOnPurchase:true as const, ...(neuron && currency.policy.neuronSpreadBps===50 && receipt.review.request.definition.symbol==='NEU'?{neuronDraft:true as const,poolPricing:true as const}:{})} : {}),
          charterArtwork: artwork, priceUsdCentsPerUnit: nativeCurrencyPrice(currency), ...(currency.policy.kind === 'constant-product-pool' ? { poolPricing: true } : {}), salesPaused: currency.salesPaused === true },
      });
    } catch {
      setGovernanceError('Could not open the signed issuance terms. You can open Currency settings from your currency in Market.');
    } finally {
      setOpeningGovernance(false);
    }
  }

  function openStep(value: typeof step) {
    changedStep.current = true;
    setStep(value);
  }

  function definition() {
    if (!/^[1-9]\d{0,17}$/.test(units.trim())) throw Error('Enter a whole number of units.');
    return validateAssetDefinition({ name, symbol, units, description, linkedProofDigest: null });
  }

  const PreviewIcon = presetIcons[preset];
  const previewArtwork = artwork && artworkPreview?.file === artwork ? artworkPreview.url : undefined;
  const currencyPreview = (editable: boolean) => <section className="currency-preview" aria-label="Your currency preview">
    <CurrencyMark preview symbol={symbol} artwork={previewArtwork} placeholder={<PreviewIcon size={28} strokeWidth={1.5} />} />
    <div className="currency-preview-label">
      <small>{currencyPresets[preset].label}{symbol && <> · {symbol}</>}</small>
      <strong>{name.trim() || 'Your currency'}</strong>
      {editable && <div className="currency-creation-artwork">
        <label className="currency-artwork-picker"><ImagePlus size={17} aria-hidden="true" />
          <span>{artwork ? 'Replace artwork' : 'Add artwork'}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
            const file = event.target.files?.[0];
            if (file) setArtwork(file);
            event.target.value = '';
          }} />
        </label>
        {artwork && <button type="button" className="currency-artwork-remove" aria-label="Remove artwork" title="Remove artwork" onClick={() => setArtwork(null)}><X size={17} aria-hidden="true" /></button>}
        {artwork && <small className="currency-artwork-filename" title={artwork.name}>{artwork.name}</small>}
      </div>}
    </div>
  </section>;

  if (neuronOwner && !neuron) return <p role="alert">Reopen the currency with the original identity.</p>;
  if (step === 'details') return <div className="currency-creation">
    <form onSubmit={event => {
      event.preventDefault();
      openStep('terms');
    }}>
      <header className="creation-intro">
        <h1 ref={stepHeading} tabIndex={-1} className="sheet-hero">Create a currency.</h1>
      </header>
      {isFoundingSigner(identity.binding) && !name && !symbol && !description && !artwork &&
        <button type="button" className="secondary-button" disabled={loadingMark} onClick={()=>void prepareNeuron()}>
          <img width="26" height="26" alt="" src="/neuron.png"/>Prepare Neuron · NEU<ArrowRight size={16}/>
        </button>}
      {markError && <p role="alert">{markError}</p>}
      {currencyPreview(true)}
      <fieldset className="currency-creation-panel currency-controls">
        <legend>Currency type</legend>
        <div className="currency-control-options">
          {nativeCurrencyPresets.map(value => {
            const Icon = presetIcons[value];
            return <label className="currency-control-option" key={value}>
              <input type="radio" name={controlGroup + '-preset'} value={value} checked={preset === value} onChange={() => setPreset(value)} />
              <Icon size={17} aria-hidden="true" />
              <span><strong>{currencyPresets[value].label}</strong><small>{currencyPresets[value].use}</small></span>
            </label>;
          })}
        </div>
      </fieldset>
      <div className="currency-creation-pair currency-creation-identity">
        <label className="form-field"><span>Name</span>
          <input required pattern={'.*\\S.*'} value={name} maxLength={80} onChange={event => setName(event.target.value)} placeholder="Your currency name" />
        </label>
        <label className="form-field"><span>Currency code</span>
          <input required pattern="[A-Z][A-Z0-9]{1,7}" value={symbol} maxLength={8} onChange={event => setSymbol(event.target.value.toUpperCase())}
            placeholder="CODE" autoCapitalize="characters" aria-describedby={controlGroup + '-code'} />
        </label>
      </div>
      <p className="small-copy currency-creation-hint" id={controlGroup + '-code'}>Use 2–8 letters or numbers, starting with a letter.</p>
      <label className="form-field"><span>What can people use it for?</span>
        <textarea value={description} maxLength={2000} rows={2} onChange={event => setDescription(event.target.value)} placeholder={currencyPresets[preset].placeholder} />
      </label>
      <button disabled={loadingMark} className="primary-button">Set currency terms<ArrowRight size={17} /></button>
    </form>
  </div>;

  if(governance && linkedCharter) return <div className="currency-creation">
    <section className="currency-creation-charter currency-complete">
      {readingCharter&&<button className="back-link" type="button" onClick={()=>setReadingCharter(false)}>
        <ArrowLeft size={16}/>Back to confirmation
      </button>}
      <h1 className="sheet-hero" ref={governanceHeading} tabIndex={-1}>{governance.name} · {governance.code}</h1>
      {readingCharter?<Suspense fallback={<InlineOpening label="Opening charter"/>}>
        <VotingBoard accountIdentity={identity} accountUid={governance.accountUid}
          initialDigest={linkedCharter} currency={governance.currency}/>
      </Suspense>:<>
        <div className="currency-preview">
          <CurrencyMark preview symbol={governance.code} artwork={previewArtwork}/>
          <div className="currency-preview-label">
            <small>Charter linked</small>
            <strong role="status">{governance.currency.neuronDraft?'Neuron governance is active.':'Community governance is active.'}</strong>
          </div>
        </div>
        <p className="body-copy">The charter is permanently linked. Review decisions and their signed records in Currency settings.</p>
        {governance.currency.neuronDraft&&<NeuronTerms assetId={governance.currency.assetId}/>}
        <button type="button" className="primary-button" onClick={()=>setReadingCharter(true)}>
          View charter<ArrowRight size={17}/>
        </button>
        {onDone&&<button type="button" className="secondary-button" onClick={onDone}>Done</button>}
      </>}
    </section>
  </div>;

  return <div className="currency-creation">
    <div hidden={!!governance}>
      <NativeOperation identity={identity} title="Currency" confirmLabel="Issue currency" committedTitle="Currency issued." onRefresh={onRefresh}
        inputKey={JSON.stringify([neuron,name, symbol, preset, units, creatorUnits, seed, price, description, issuerControls, includeGovernance, quantityIncrementMicro, salesStart, salesEnd])}
        reviewDetails={(quantityIncrementMicro || includeGovernance) && <div className="detail-list">
          {quantityIncrementMicro && <div><span>Smallest transferable amount</span><strong>{formatUnits(quantityIncrementMicro)} {symbol}</strong></div>}
          {includeGovernance && <div><span>Community governance</span><strong>Charter setup follows issuance</strong></div>}
        </div>}
        onResult={async result => {
          if (result.status !== 'committed' || !('nativeAssetSource' in result)) return;
          setIssueSource(result.nativeAssetSource);
          if (includeGovernance) await openGovernance(result.nativeAssetSource);
        }}
        input={() => {
          if(neuron && (!artwork || symbol!=='NEU' || name!=='Neuron' || !issuerControls || !includeGovernance ||
            preset!=='currency' || fractionalUnits || units!=='1' || creatorUnits || pooled)) throw Error('Reopen the Neuron draft.');
          const asset = definition();
          const supply = parseAmount(asset.units);
          if (creatorQuantityMicro === null) throw Error('Enter a valid amount for units you keep.');
          if (creatorQuantityMicro % increment !== 0n || BigInt(supply) % increment !== 0n) {
            throw Error(fractionalUnits ? 'Enter units in increments of 0.001.' : 'Enter whole units or choose thousandths in Advanced terms.');
          }
          if (marketShort) throw Error('Leave at least two units in the pool so it can quote a buy.');
          const opensAtKaiUPulse = salesStart ? salesDateToKai(salesStart) : undefined;
          const closesAtKaiUPulse = salesEnd ? salesDateToKai(salesEnd) : undefined;
          if (opensAtKaiUPulse && closesAtKaiUPulse && BigInt(opensAtKaiUPulse) >= BigInt(closesAtKaiUPulse)) {
            throw Error('Enter an end date after the sales start.');
          }
          const salesWindow = opensAtKaiUPulse || closesAtKaiUPulse ? {
            ...(opensAtKaiUPulse ? { opensAtKaiUPulse } : {}), ...(closesAtKaiUPulse ? { closesAtKaiUPulse } : {}),
          } : undefined;
          const common = { preset, ...(neuron ? {issueOnPurchase:true,neuronSpreadBps:50} : {}), ...(issuerControls ? { issuerControls: true } : {}), ...(salesWindow ? { salesWindow } : {}),
            ...(quantityIncrementMicro ? { quantityIncrementMicro } : {}) };
          const policy = inspectNativeCurrencyPolicy(pooled
            ? { ...common, kind: 'constant-product-pool', creatorQuantityMicro: creatorQuantityMicro.toString(), seedUsdCents: bankOperationDollars(seed) }
            : { ...common, kind: 'fixed-reserve-pool', priceUsdCentsPerUnit: bankOperationDollars(price) });
          nativeCurrencyLaunch(policy, supply);
          return { kind: 'issue-currency', definition: asset, policy };
        }}
        operations={async () => (await identity.backedAssetPublication()).operations(draft)}>
        <button type="button" className="back-link" onClick={() => {
          if(neuron){setNeuronOwner(undefined);setName('');setSymbol('');setArtwork(null);setDescription('');
            setUnits('');setPrice('');setIncludeGovernance(false);setIssuerControls(false);}
          openStep('details');
        }}><ArrowLeft size={16} />{neuron?'Back to currencies':'Edit currency details'}</button>
        <header className="creation-intro currency-terms-heading">
          <h1 ref={stepHeading} tabIndex={-1} className="sheet-hero">Set currency terms.</h1>
        </header>
        {currencyPreview(false)}
        {neuron ? <section className="currency-creation-panel">
          <h2>Issued on purchase</h2>
          <div className="detail-list">
            <div><span>Opening supply</span><strong>0 NEU</strong></div>
            <div><span>Supply cap</span><strong>None</strong></div>
            <div><span>Founder allocation</span><strong>0 NEU</strong></div>
          </div>
          <div className="detail-list"><div><span>Buy spread</span><strong>0.5% to the pool</strong></div><div><span>Inference floor</span><strong>$0.002</strong></div></div>
          <p className="small-copy">Each purchase funds the pool. Transfers keep supply unchanged. Sales retire units and return their share of the pool.</p>
          <p className="small-copy">The live buy price follows measured inference costs and backing per NEU. Review the charter after signing.</p>
        </section> : <><section className="currency-creation-panel" aria-labelledby={controlGroup + '-supply'}>
          <h2 id={controlGroup + '-supply'}>Supply and pricing</h2>
          <div className="currency-creation-pair">
            <label className="form-field"><span>Supply cap</span>
              <div className="amount-input">
                <input value={units} onChange={event => setUnits(event.target.value)} inputMode={fractionalUnits ? 'decimal' : 'numeric'} autoComplete="off" placeholder="0" aria-label="Supply cap" />
                <span className="amount-suffix">units</span>
              </div>
            </label>
            <AmountInput label="Units you keep" value={creatorUnits} onChange={setCreatorUnits} suffix="units" />
          </div>
          {marketUnits !== null && marketUnits > 0n && !marketShort && <p className="small-copy">{formatUnits(marketUnits.toString())} {marketUnits === SCALE ? 'unit goes' : 'units go'} to Market.</p>}
          {marketShort && <p className="small-copy">Leave at least two units in the pool so it can quote a buy.</p>}
          {pooled ? <>
            <AmountInput label="Starting liquidity" value={seed} onChange={setSeed} dollars />
            <p className="small-copy">Your Wallet funds the pool at launch. The ratio of pool funds to units sets the price. Buys raise it and sells lower it.</p>
            {openingPrice && <p className="small-copy">Opening pool quote <strong>{openingPrice}</strong> per unit. Each trade has its own quote.</p>}
          </> : <>
            <AmountInput label="Purchase price per unit" value={price} onChange={setPrice} dollars />
            <p className="small-copy">All units start for sale. Their purchases fund the pool for sell-backs.</p>
          </>}
        </section>
        <details className="currency-creation-panel currency-advanced">
          <summary><SlidersHorizontal size={18} aria-hidden="true" /><span>
            <strong>Advanced terms</strong><small>{issuerControls ? 'Issuer-managed' : 'Fixed terms'}</small>
          </span><ChevronDown size={17} aria-hidden="true" /></summary>
          <fieldset className="currency-controls">
            <legend>{pooled ? 'Sales control' : 'Price and sales control'}</legend>
            <div className="currency-control-options">
              <label className="currency-control-option">
                <input type="radio" name={controlGroup} value="fixed" checked={!issuerControls} onChange={() => { setIssuerControls(false); setIncludeGovernance(false); }} />
                <LockKeyhole size={17} aria-hidden="true" />
                <span><strong>Fixed terms</strong><small>{pooled ? 'Keep the signed sales terms.' : 'Keep the opening price and sales terms.'}</small></span>
              </label>
              <label className="currency-control-option">
                <input type="radio" name={controlGroup} value="managed" checked={issuerControls} onChange={() => setIssuerControls(true)} />
                <SlidersHorizontal size={17} aria-hidden="true" />
                <span><strong>Issuer-managed</strong><small>{pooled ? 'Pause or resume new sales.' : 'Change the price or pause new sales.'}</small></span>
              </label>
            </div>
          </fieldset>
          <label className="form-field"><span>Smallest transferable amount</span>
            <select value={quantityIncrementMicro ?? '1000000'} onChange={event => setFractionalUnits(event.currentTarget.value === '1000')}>
              <option value="1000000">Whole units (1)</option>
              <option value="1000">Thousandths (0.001)</option>
            </select>
          </label>
          <fieldset className="currency-sales-schedule">
            <legend>Sales schedule</legend>
            <div className="currency-creation-pair">
              <label className="form-field"><span>Sales start</span>
                <input type="datetime-local" value={salesStart} onChange={event => setSalesStart(event.target.value)} />
              </label>
              <label className="form-field"><span>Sales end</span>
                <input type="datetime-local" value={salesEnd} onChange={event => setSalesEnd(event.target.value)} />
              </label>
            </div>
            <p className="small-copy">Set either date in your local time. The schedule applies to new purchases and is fixed at issuance.</p>
          </fieldset>
          <section className="currency-governance-intro" aria-labelledby={controlGroup + '-governance'}>
            <Vote size={20} aria-hidden="true" />
            <div><h2 id={controlGroup + '-governance'}>Community governance</h2>
              {issuerControls ? <>
                <label className="consent-option">
                  <input type="checkbox" checked={includeGovernance} onChange={event => setIncludeGovernance(event.target.checked)} />
                  <span>Set up governance during issuance</span>
                </label>
                <p className="small-copy">Review, ratify and link your charter here, or add one later in Currency settings.</p>
              </> : <p className="small-copy">Choose Issuer-managed to enable community governance.</p>}
            </div>
          </section>
        </details></>}
      </NativeOperation>
      {issueSource && issuerControls && <section className="currency-creation-launch" aria-label="Configure currency governance">
        <button ref={governanceButton} type="button" className="primary-button" disabled={openingGovernance} onClick={() => void openGovernance(issueSource)}>
          <Vote size={17} />{openingGovernance ? 'Opening governance…' : 'Set up voting and governance'}<ArrowRight size={17} />
        </button>
        {governanceError && <p className="error-message" role="status">{governanceError}</p>}
      </section>}
    </div>
    {governance && <section className="currency-creation-charter">
      <button type="button" className="back-link" onClick={() => {
        returningFromGovernance.current = true;
        setGovernance(null);
      }}><ArrowLeft size={16} />Back to issuance</button>
      <h1 ref={governanceHeading} tabIndex={-1} className="sheet-hero">{governance.name} · {governance.code}</h1>
      {governance.currency.neuronDraft&&<NeuronTerms assetId={governance.currency.assetId}/>}
      <p className="body-copy">Your currency is issued. {governance.currency.neuronDraft||governance.currency.poolPricing ? 'Set who can vote on new sales.' : 'Set who can vote on price and sales.'} Once the founders ratify the charter, link it here.</p>
        <Suspense fallback={<InlineOpening label="Opening community governance" />}>
          <CurrencyCharterLink identity={identity} assetId={governance.currency.assetId} digest={governance.digest}
            inIssuance onRefresh={onRefresh} onLinked={({ currency,digest }) => {
              const charterDigest=currency.governanceCharterSha256;
              if(!charterDigest)return;
              setGovernance({...governance,digest,currency:{...governance.currency,charterDigest,
                settingsHead:currency.governanceSettingsHead??digest,salesPaused:currency.salesPaused===true}});
              setLinkedCharter(charterDigest);
            }} />
          <VotingBoard accountIdentity={identity} accountUid={governance.accountUid} currency={governance.currency}
            inCurrencyIssuance={includeGovernance} />
        </Suspense>
    </section>}
  </div>;
}
