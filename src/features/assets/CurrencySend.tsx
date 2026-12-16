import { lazy, Suspense, useState, useSyncExternalStore } from 'react';
import { Check } from 'lucide-react';
import { AmountInput } from '../../components/AmountInput';
import { CurrencyMark } from '../../components/CurrencyMark';
import { InlineOpening } from '../../components/InlineOpening';
import { formatMoney, formatUnits, parseAmount, SCALE } from '../../core/money';
import {useNeuronMarket} from '../messages/neuron-pulse';
import { neuronTradeQuote, nativeCurrencyPrice, nativeCurrencyQuantityIncrement } from '../../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import { bankOperationDollars } from '../../receiz/bank-operations';
import { heldCurrencyPriceHistory, subscribeCurrencyPriceHistory } from '../../receiz/currency-ledger-view';
import { currencyPresets } from '../../receiz/currency-presets';
import type { NativeAssetReceipt } from '../../receiz/native-asset-protocol';
import type { HeldDeposit } from '../../receiz/deposit-source';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { PublicMarketItem } from '../../receiz/public-market';
import { shareCapitalizationUsdCents } from '../../receiz/market-share-inventory';
import { BankExecutionRecoveryPanel } from '../account/BankExecutionRecoveryPanel';
import { NativeOperation } from '../account/NativeOperation';
import { RecipientInput } from '../account/RecipientInput';
import { usePublicObjectArtwork } from '../media/usePublicObjectArtwork';
import { NeuronTransferBreakdown, CurrencyTransferAmount, type CurrencyTransferDetails } from './CurrencyTransferAmount';
import './currency-send.css';

const IssueCurrencyNote = lazy(() => import('../notes/CurrencyNotes').then(module => ({default:module.IssueCurrencyNote})));
export type CurrencyHolding = HeldDeposit & { executionDigest: string; nativeAsset: NonNullable<HeldDeposit['nativeAsset']> };
export type CurrencyReceiptHolding = {receipt: NativeAssetReceipt; title: string; symbol: string};
export type CurrencySendSource = CurrencyHolding | CurrencyReceiptHolding;
type Entry = 'units' | 'usd';

function useHeldCurrencyUnitPrice(assetId: string, symbol: string, kai: string, heldPrice: string) {
  return useSyncExternalStore(subscribeCurrencyPriceHistory, () => {
    const latest = heldCurrencyPriceHistory(assetId, symbol).at(-1);
    return latest && BigInt(latest.kaiUPulse) > BigInt(kai) ? latest.usdCents : heldPrice;
  }, () => heldPrice);
}

export function CurrencyHoldingValue({source}: {source: CurrencySendSource}) {
  const held = 'receipt' in source ? source.receipt.assetAfter : source.nativeAsset;
  const assetId = 'id' in held ? held.id : held.assetId;
  const quantity = 'ownerQuantityMicro' in held ? held.ownerQuantityMicro : held.quantityMicro;
  const kai = 'receipt' in source ? source.receipt.kaiUPulse : source.nativeAsset.sourceKaiUPulse;
  const symbol = 'receipt' in source ? source.symbol : source.nativeAsset.symbol;
  const price = useHeldCurrencyUnitPrice(assetId,symbol,kai,held.currency ? nativeCurrencyPrice(held.currency) : '0');
  // A launch reference in cents is not an executable price for a measured
  // currency. Keep the held quantity even when the trade tape is unavailable.
  if(held.currency?.policy.kind==='fixed-reserve-pool'&&held.currency.policy.neuronSpreadBps)return null;
  return price === '0' ? null : <span className="row-value currency-holding-value"
    title={`At ${formatMoney(price)} per ${symbol}`}>{formatMoney(shareCapitalizationUsdCents(price,quantity))}</span>;
}

function exactCurrencyQuantity(value: string, entry: Entry, unitPrice: string, increment: bigint) {
  try {
    if (entry === 'units') {
      const quantity = BigInt(parseAmount(value));
      return quantity % increment === 0n ? quantity : null;
    }
    if (unitPrice !== '0') return BigInt(bankOperationDollars(value)) * SCALE / BigInt(unitPrice) / increment * increment;
  } catch { /* Keep the amount editable until review. */ }
  return null;
}

function editableDollars(cents: string) {
  return (BigInt(cents) / 100n).toString() + '.' + (BigInt(cents) % 100n).toString().padStart(2, '0');
}

export function CurrencySend({prepaidUnits=0n,onPrepaid,identity, holding, selected, listing, onBack, onRefresh, sheetNavigation = false}: {
  identity: OpenIdentity;
  holding: CurrencySendSource | null;
  selected: CurrencySendSource|{neuronId:string;title:string};
  listing?: PublicMarketItem;
  prepaidUnits?:bigint;
  onPrepaid?():void;
  sheetNavigation?: boolean;
  onBack(): void;
  onRefresh(): void;
}) {
  const [entry, setEntry] = useState<Entry>('units');
  const [value, setValue] = useState('');
  const [recipient, setRecipient] = useState('');
  const [recipientUid, setRecipientUid] = useState('');
  const [note, showNote] = useState(false);
  const [receipt, setReceipt] = useState<CurrencyTransferDetails | null>(null);
  const [failedArtwork, setFailedArtwork] = useState<string | null>(null);
  const source = holding ?? selected;
  const {title} = source;
  // A paid allocation has no currency receipt yet. Keep its display
  // coordinate separate from the held source until the signed operation.
  const fromReceipt='receipt'in source;
  const native='nativeAsset'in source?source.nativeAsset:undefined;
  const assetId=fromReceipt?source.receipt.assetAfter.id:'neuronId'in source?source.neuronId:source.nativeAsset.assetId;
  const head=fromReceipt?source.receipt.assetAfter.sourceSha256:'executionDigest'in source?source.executionDigest:null;
  const kai=fromReceipt?source.receipt.kaiUPulse:native?.sourceKaiUPulse??'0';
  const committed=native?.lockedQuantityMicro??'0';
  const currency=fromReceipt?source.receipt.assetAfter.currency:native?.currency;
  const symbol=fromReceipt?source.symbol:native?.symbol??'NEU';
  const heldUnits=!holding?0n:BigInt('receipt'in holding?holding.receipt.assetAfter.ownerQuantityMicro:holding.nativeAsset.quantityMicro);
  const measured='neuronId'in source||currency?.policy.kind==='fixed-reserve-pool'&&currency.policy.neuronSpreadBps===50;
  const availableUnits=String(heldUnits+(measured?prepaidUnits*SCALE:0n));
  const noteHolding = holding && 'nativeAsset' in holding && holding.nativeAsset.custody !== 'connected-wallet' ? holding : null;
  const preset = currencyPresets[currency?.policy.preset ?? 'currency'].label;
  const heldPrice = useHeldCurrencyUnitPrice(assetId,symbol,kai,currency?nativeCurrencyPrice(currency):'0');
  const artwork = usePublicObjectArtwork(measured?undefined:listing?.artworkUrl, measured?undefined:listing);
  const price=measured?'0':heldPrice;
  const lastFill=useSyncExternalStore(subscribeCurrencyPriceHistory,
    ()=>measured?heldCurrencyPriceHistory(assetId,symbol).at(-1)?.unitMicros:undefined,()=>undefined);
  const increment = nativeCurrencyQuantityIncrement(currency?.policy);
  const wholeUnits = increment === SCALE;
  const units = exactCurrencyQuantity(value, entry, price, increment);
  const quantityMicro = units?.toString();
  const prepaidMicro=measured&&units&&units>heldUnits?String(units-heldUnits):undefined;
  const market=useNeuronMarket(measured&&!receipt);
  const point=market.series.at(-1);
  const pool=point?.pool?.assetId===assetId?point.pool:undefined;
  const count=measured&&units&&units>0n?units/SCALE:0n;
  // Display only. The signed transfer remains denominated in whole units.
  const compute=count*2n;
  const base=count&&point&&pool&&(pool.units!=='0'||pool.poolCents==='0')
    ?neuronTradeQuote(point.pulse,point.price,BigInt(pool.poolCents),BigInt(pool.units),count*SCALE,false).baseCents
    :undefined;
  const replies=point&&point.messages&&BigInt(point.units)>0n?count*BigInt(point.messages)/BigInt(point.units):0n;
  const neuron=count?{
    compute:'$'+(compute/1000n).toLocaleString('en-US')+'.'+(compute%1000n).toString().padStart(3,'0'),
    ...(base?{basis:market.unavailable||point?.pulse!==market.pulse?'Last base value':'Market base value',base:formatMoney(base)}
      :lastFill?{basis:'At the last trade',base:formatMoney(String((count*BigInt(lastFill)+5000n)/10000n))}:{}),
    ...(replies?{replies:replies.toLocaleString()}:{}),
  }:undefined;
  const estimate = quantityMicro && units !== 0n && price !== '0'
    ? shareCapitalizationUsdCents(price, quantityMicro) : undefined;
  const roundsDown = entry === 'usd' && estimate !== undefined && estimate !== bankOperationDollars(value);
  const available = formatUnits(availableUnits);

  function switchEntry(next: Entry) {
    if (next === entry) return;
    setValue(units !== null && units > 0n
      ? next === 'units' ? formatUnits(units.toString()) : editableDollars(shareCapitalizationUsdCents(price,units.toString()))
      : '');
    setEntry(next);
  }

  const identityBlock = <div className="currency-send-identity">
    <CurrencyMark symbol={symbol} artwork={measured?'/neuron.png':artwork === failedArtwork ? null : artwork}
      onArtworkError={() => setFailedArtwork(artwork ?? null)}/>
    <div><strong>{title}</strong><p>{symbol} · {preset}{currency?.governanceCharterSha256 && ' · Community governed'}</p></div>
  </div>;

  if (receipt) return <section className="currency-send-receipt" aria-live="polite">
    {identityBlock}
    <h1 className="currency-send-receipt-title"><Check size={19} aria-hidden="true"/>Currency sent.</h1>
    <CurrencyTransferAmount {...receipt} symbol={symbol}/>
    <div className="detail-list">
      {receipt.recipient && <div><span>To</span><strong>{receipt.recipient}</strong></div>}
      <div><span>Fee</span><strong>{formatMoney(receipt.feeUsdCents)}</strong></div>
    </div>
    <p className="body-copy small-copy">Transaction proof saved on this device.</p>
    {receipt.retentionWarning && <p className="body-copy small-copy" role="status">{receipt.retentionWarning}</p>}
    <BankExecutionRecoveryPanel identity={identity} onRefresh={onRefresh}/>
    <button type="button" className="secondary-button" onClick={onBack}>Send another</button>
  </section>;

  if (noteHolding && note) return <>
    <button type="button" className="back-link" onClick={() => showNote(false)}>Back to send</button>
    <Suspense fallback={<InlineOpening label="Opening currency note"/>}>
      <IssueCurrencyNote identity={identity} asset={noteHolding} onRefresh={onRefresh}/>
    </Suspense>
  </>;

  return <section className="currency-send">
    {!sheetNavigation && <button type="button" className="back-link" onClick={onBack}>All holdings</button>}
    {identityBlock}
    <NativeOperation identity={identity} title="Currency transfer" confirmLabel="Send currency" onRefresh={onRefresh}
      onResult={prepaidMicro?result=>{if(result.status==='committed')onPrepaid?.();}:undefined}
      ownership={{title,symbol}} currencyTransfer={{unitPriceUsdCents:price,neuron,onCommitted:setReceipt}}
      inputKey={JSON.stringify([measured?assetId:holding ? head : null, entry, value, recipient, recipientUid])}
      input={() => {
        if (!holding&&(!measured||!prepaidUnits)) throw Error('This currency is no longer available in your holdings.');
        if (entry === 'usd' && units === 0n) {
          const minimum = (BigInt(price)*increment+SCALE-1n)/SCALE;
          throw Error(`Enter at least ${formatMoney(minimum.toString())} for ${wholeUnits?'one':formatUnits(increment.toString())} ${symbol}.`);
        }
        if (!quantityMicro || units === 0n) throw Error(entry === 'units'
          ? wholeUnits?'Enter a positive whole number of units.':'Enter units in increments of 0.001.'
          : 'Enter a valid amount in USD.');
        if (BigInt(quantityMicro) > BigInt(availableUnits)) throw Error('Enter a quantity within your available units.');
        const coordinate = !holding || 'receipt' in holding || holding.nativeAsset.custody === 'connected-wallet'
          ? {assetId} : {assetDigest:holding.executionDigest};
        return {kind:'send-ownership',...coordinate,quantityMicro,...(prepaidMicro?{prepaidMicro}:{}),recipient:recipientUid || recipient};
      }}>
      <div className="currency-send-amount">
        <div className="currency-send-amount-top">
          <span>{available} {symbol}{fromReceipt ? ' · Last confirmed' : ' available'}
            {holding && price !== '0' && <strong className="currency-send-held-value"> · {formatMoney(shareCapitalizationUsdCents(price,availableUnits))}</strong>}
          </span>
          {measured?<span>No transfer fee</span>:<div className="currency-send-denomination" role="group" aria-label="Enter amount in">
            <button type="button" aria-pressed={entry === 'units'} onClick={() => switchEntry('units')}>{symbol}</button>
            <button type="button" aria-pressed={entry === 'usd'} disabled={price === '0'} onClick={() => switchEntry('usd')}>USD</button>
          </div>}
        </div>
        <div className="ownership-send-amount">
          <AmountInput key={entry} label={entry === 'units' ? (wholeUnits?'Whole units to send':'Units to send') : 'Amount in USD'}
            value={value} onChange={setValue} suffix={entry === 'units' ? symbol : undefined}
            dollars={entry === 'usd'} inputMode={entry === 'units' && wholeUnits ? 'numeric' : 'decimal'}/>
          <button type="button" className="secondary-button" onClick={() => setValue(entry === 'units' ? available
            : editableDollars(shareCapitalizationUsdCents(price, availableUnits)))}>All</button>
        </div>
        {entry === 'usd' && quantityMicro && <p className="currency-send-equivalent" role="status">
          {units === 0n ? `One ${symbol} is ${formatMoney(price)}` : `You send ${formatUnits(quantityMicro)} ${symbol}`}
        </p>}
        {neuron&&<NeuronTransferBreakdown value={neuron}/>}
        {measured&&<p className="small-copy body-copy">Each NEU carries $0.002 of Twin compute. The recipient can use it for replies, send it or sell it. Sale proceeds depend on the pool.</p>}
        {estimate !== undefined && <p className="currency-send-estimate">Estimated market value {formatMoney(estimate)}</p>}
        {roundsDown && <p className="small-copy body-copy">Rounded down to {wholeUnits?'whole':'0.001'} {symbol} units.</p>}
        {committed !== '0' && <p className="small-copy body-copy">{formatUnits(committed)} {symbol} committed to offers</p>}
      </div>
      <RecipientInput identity={identity} value={recipient} placeholder="Receiz ID or public username"
        onChange={next => {setRecipient(next);setRecipientUid('');}}
        onSelect={person => {setRecipient(person.username);setRecipientUid(person.userId);}}/>
      {noteHolding && identity.currencyNotes && <button type="button" className="text-button" onClick={() => showNote(true)}>Create currency note</button>}
    </NativeOperation>
  </section>;
}
