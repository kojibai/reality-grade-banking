import {twinCreditsSession} from '../../receiz/twin-credits-session';
import {heldNeuronPosition,useHeldCurrencyReceipts} from './useHeldCurrencyReceipts';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {NeuronGlyph} from '../messages/NeuronGlyph';
import {dollars,useNeuronMarket} from '../messages/neuron-pulse';
import {neuronTradeQuote,nativeCurrencyPrice,nativeCurrencyQuantityIncrement} from '../../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import { lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { BankOperationInput, BankRail } from '../../receiz/bank-operations';
import type {PublicCurrencyTerms} from '../../receiz/native-asset-public-binding';
import { formatMoney, parseAmount } from '../../core/money';
import { AmountInput } from '../../components/AmountInput';
import { NativeOperation } from '../account/NativeOperation';
import { SendHeldOwnership } from './SendHeldOwnership';
import type { PublicMarketItem } from '../../receiz/public-market';
import { useHeldAssetSources, type HeldAssetView } from './useHeldAssetSources';

const NeuronGraph=lazy(()=>import('../messages/NeuronPrice').then(m=>({default:m.NeuronGraph})));
function NeuronOrder({assetId,quantity,sell,children}:{assetId:string;quantity:string;sell:boolean;children:ReactNode}){
  const market=useNeuronMarket(true);
  return <>
    {children}
    {assetId===neuronAssetId&&<Suspense fallback={null}><NeuronGraph active order assetId={assetId} {...market}/></Suspense>}
    {neuronTradeEstimate(assetId,quantity,sell,market)}
  </>;
}

// Local preview only. Review locks the actual order against the signed head.
function neuronTradeEstimate(assetId:string,quantity:string,sell:boolean,{series,pulse,unavailable}:ReturnType<typeof useNeuronMarket>){
  const point=series.at(-1),pool=point?.pool;
  if(!point||!pool||pool.assetId!==assetId||!/^0*[1-9]\d{0,11}$/.test(quantity)||pool.units==='0'&&pool.poolCents!=='0')return null;
  const units=BigInt(quantity);
  if(sell){
    if(pool.units==='0')return null;
    return <div className="detail-list">
      <div><span>From your Wallet</span><strong>{units.toLocaleString()} NEU</strong></div>
      <div><span>{unavailable||pulse!==point.pulse?'Last backing per NEU':'Backing per NEU'}</span>
        <strong>{dollars(Number(pool.poolCents)*10000/Number(pool.units))}</strong></div>
    </div>;
  }
  if(pool.paused)return <p role="status">Purchases paused</p>;
  const order=neuronTradeQuote(point.pulse,point.price,BigInt(pool.poolCents),BigInt(pool.units),units*1000000n,true);
  return <div className="detail-list">
    <div><span>{unavailable||pulse!==point.pulse?'Last estimate':'Estimated total'}</span><strong>{formatMoney(order.totalCents)}</strong></div>
    <div><span>Included spread</span><strong>{formatMoney(order.spreadCents)}</strong></div>
    <div><span>To your Wallet</span><strong>{units.toLocaleString()} NEU</strong></div>
  </div>;
}

type OwnershipProps = {
  identity: OpenIdentity;
  twin?:boolean;
  neuronBalance?:{held:bigint;personal:bigint};
  onPrepaid?():void;
  heldView?:HeldAssetView;
  mode?: 'send' | 'sell' | 'buy' | 'redeem';
  initialDigest?: string;
  nativeAssetId?: string;
  publicCurrency?: PublicCurrencyTerms;
  assetName?: string;
  marketItems?: readonly PublicMarketItem[];
  showcase?: PublicMarketItem[];
  onRefresh(): void;
};

export function LiveOwnership({ neuronBalance,onPrepaid,twin,heldView,identity, mode = 'send', initialDigest = '', nativeAssetId, publicCurrency, assetName, marketItems, showcase, onRefresh }: OwnershipProps) {
  if (mode === 'send') return <SendHeldOwnership key={JSON.stringify([identity.binding?.artifactSha256, initialDigest])} identity={identity} initialDigest={initialDigest} marketItems={marketItems} showcase={showcase} onRefresh={onRefresh} />;
  const props={identity,mode,initialDigest,nativeAssetId,publicCurrency,assetName,onRefresh};
  if(mode==='sell'&&!twin&&!neuronBalance&&nativeAssetId===neuronAssetId&&publicCurrency?.symbol==='NEU'&&publicCurrency.issueOnPurchase){
    return <MarketNeuronSale {...props} mode="sell"/>;
  }
  return <TradeOwnership {...props} mode={mode} heldView={heldView} twin={twin} neuronBalance={neuronBalance} onPrepaid={onPrepaid}/>;
}

// Market entry uses the panel's existing account snapshot and custody
// readers. Only a missing personal balance needs a background observation.
function MarketNeuronSale(props:OwnershipProps & {mode:'sell'}){
  const {identity}=props;
  const view=useHeldAssetSources(identity,true,0,identity.readHeldDeposits??null);
  const {receipts}=useHeldCurrencyReceipts(identity,true);
  const position=useMemo(()=>heldNeuronPosition(view.sources,receipts,neuronAssetId),[view.sources,receipts]);
  const session=twinCreditsSession(identity);
  const personal=useSyncExternalStore(session.subscribe,()=>session.known().balance?.totalRemaining,()=>undefined);
  useEffect(()=>{
    if(identity.upgradeTwin&&!session.known().balance&&!session.known().awaitingBalance)void session.open(false);
  },[identity,session]);
  const neuronBalance=personal===undefined?undefined:{held:BigInt(position?.quantity??'0')/1000000n,personal:BigInt(personal)};
  return <TradeOwnership {...props} heldView={view} neuronBalance={neuronBalance} onPrepaid={session.refreshAfterSettlement}/>;
}

function TradeOwnership({ neuronBalance,onPrepaid,twin,heldView,identity, mode, initialDigest, nativeAssetId, publicCurrency, assetName, onRefresh }: Omit<OwnershipProps, 'mode'> & { mode: 'sell' | 'buy' | 'redeem' }) {
  const observed=useHeldAssetSources(identity,!heldView);
  const held=(heldView??observed).sources;
  const heldCurrency=held.find(source=>source.nativeAsset?.currency&&source.nativeAsset.assetId===nativeAssetId);
  const heldInstrument = heldCurrency?.nativeAsset;
  const currency = publicCurrency ?? (heldInstrument?.currency ? {
    symbol: heldInstrument.symbol, supplyMicro: heldInstrument.supplyMicro, priceUsdCentsPerUnit: nativeCurrencyPrice(heldInstrument.currency),
    poolPricing: heldInstrument.currency.policy.kind === 'constant-product-pool',
  } : null);
  const increment=publicCurrency ? BigInt(publicCurrency.quantityIncrementMicro??'1000000')
    : nativeCurrencyQuantityIncrement(heldInstrument?.currency?.policy);
  const wholeUnits=increment===1_000_000n;
  const sources=held.filter(source=>!source.nativeAsset?.currency||source===heldCurrency);
  const [assetDigest, setDigest] = useState(initialDigest ?? ''), [quantity, setQuantity] = useState('1'), [rail, setRail] = useState<BankRail>('reserve'), [buyer, setBuyer] = useState<'bank' | 'market'>(nativeAssetId?'market':'bank');
  const neuron=currency?.symbol==='NEU' && (publicCurrency?.issueOnPurchase||
    heldInstrument?.currency?.policy.kind==='fixed-reserve-pool'&&heldInstrument.currency.policy.neuronSpreadBps===50);
  const extra=neuronBalance&&/^\d{1,18}(?:\.0{1,6})?$/.test(quantity.trim())
    ?BigInt(quantity.trim().split('.')[0])-neuronBalance.held:0n;
  const title = twin?(mode==='buy'?'Prepaid Neurons':'Twin allocation'):currency && mode==='sell' ? (neuron?'NEU sale':'sale to currency pool') : { sell: 'Sale', buy: 'Purchase', redeem: 'Redemption' }[mode];
  const input = (): BankOperationInput => {
    const selectedDigest=sources.find(source=>source.digest===assetDigest||source.nativeAsset?.assetId===(nativeAssetId??assetDigest))?.executionDigest??assetDigest;
    if (mode === 'redeem') return { kind: 'redeem-asset', assetDigest:selectedDigest };
    const quantityMicro=parseAmount(quantity);
    if (currency && nativeAssetId) {
      if (BigInt(quantityMicro) === 0n || BigInt(quantityMicro) % increment !== 0n) {
        throw Error(wholeUnits ? 'Enter a whole number of units.' : 'Enter units in increments of 0.001.');
      }
      if(mode==='buy')return {kind:'buy-currency',assetId:nativeAssetId,quantityMicro,...(twin?{twin:true as const}:{})};
      if(neuronBalance&&extra>neuronBalance.personal)throw Error('Enter an amount within your available Neurons.');
      return { kind:'sell-share', assetId:nativeAssetId, quantityMicro,
        ...(neuronBalance&&extra>0n?{prepaidMicro:String(extra*1000000n)}:{}),...(twin?{twin:true as const}:{}), rail:'reserve', buyer:'currency-pool' };
    }
    if (mode === 'sell') return { kind: 'sell-share', ...(nativeAssetId?{assetId:nativeAssetId}:{assetDigest:selectedDigest}), quantityMicro, rail, buyer };
    return { kind: 'buy-shares', ...(nativeAssetId?{assetId:nativeAssetId}:{assetDigest:selectedDigest}), quantityMicro, rail };
  };
  const amount=mode!=='redeem'&&<AmountInput label={twin?'Whole NEU to move':currency ? mode==='sell'?(wholeUnits?'Whole units to return':'Units to return'):(wholeUnits?'Whole units to buy':'Units to buy') : { sell: 'Ownership to sell', buy: 'Ownership to buy' }[mode]} value={quantity} onChange={setQuantity} suffix={currency?.symbol??"units"} />;
  // A connected NEU command references the currency by ID. A receipt
  // arriving during execution must not reset its result or discard consent.
  // The signed review still binds the head and execution checks it again.
  const inputKey=neuron&&nativeAssetId&&mode!=='redeem'
    ?JSON.stringify([mode,twin,nativeAssetId,quantity])
    :JSON.stringify([mode,twin,nativeAssetId, assetDigest, sources.find(source=>source.digest===assetDigest||source.nativeAsset?.assetId===(nativeAssetId??assetDigest))?.executionDigest, quantity, rail, buyer, currency, increment.toString()]);
  const committedTitle=neuron?(twin?(mode==='buy'?'Neurons ready.':'Neurons ready for replies.'):mode==='buy'?'NEU added to Wallet.':'NEU sold.'):undefined;
  const confirmLabel=twin?(mode==='buy'?'Confirm prepaid NEU':'Use for inference')
    :{sell:'Confirm sale',buy:'Confirm purchase',redeem:'Confirm redemption'}[mode];
  return <NativeOperation identity={identity} input={input} inputKey={inputKey} title={title} committedTitle={committedTitle}
    onResult={extra>0n?result=>{if(result.status==='committed')onPrepaid?.();}:undefined}
    currencyPurchaseName={mode==='buy'&&currency?assetName??heldCurrency?.title:undefined}
    confirmLabel={confirmLabel} onRefresh={onRefresh} ownership={heldCurrency&&currency?{title:heldCurrency.title,symbol:currency.symbol}:undefined}>
    <h1 className="sheet-hero">{neuron&&<NeuronGlyph/>}{neuron?(twin?(mode==='buy'?'Prepaid Neurons':'Power your Twin'):mode==='buy'?'Buy NEU':'Sell NEU'):{ sell: 'Unlock what you need.', buy: 'Make it yours.', redeem: 'Redeem your asset.' }[mode]}</h1>
    <p className="body-copy">{twin?(mode==='buy'?'Review the exact Neurons from your paid plan or purchase.':'Set aside NEU for Twin replies. You can send or sell any unused Neurons.'):
    neuron&&mode==='sell'?'Review your share of the pool and any gain in Settlement before signing.':
    neuron&&mode==='buy'?'Use Reserve first, then Settlement. Add only what’s missing by card. The pool keeps the 0.5% spread.':currency ? currency.poolPricing ? 'The pool prices your whole-unit trade. Review the exact quote before approving.' : mode==='sell'?
    'Return units for their share of the currency pool. Review the exact proceeds before selling.':wholeUnits
      ? `Purchase whole units at ${formatMoney(currency.priceUsdCentsPerUnit)} each from your available balance.`
      : `Purchase in increments of 0.001 ${currency.symbol} at ${formatMoney(currency.priceUsdCentsPerUnit)} per unit from your available balance.`
    : mode === 'redeem' ? 'Review your ownership and the custodian’s release terms.' : 'Choose the exact ownership to move. Its original proof stays connected.'}</p>
    {!nativeAssetId&&<label className="form-field"><span>Asset</span><select aria-label="Owned asset" value={assetDigest} onChange={event => setDigest(event.target.value)}><option value="">Choose an original source</option>{assetDigest && !sources.some(source => source.digest === assetDigest || source.nativeAsset?.assetId===(nativeAssetId??assetDigest)) && <option value={assetDigest}>Selected asset · {assetDigest.slice(0, 12)}…</option>}{sources.map(source => <option key={source.digest} value={source.nativeAsset?.assetId??source.digest}>{source.title}</option>)}</select></label>}
    {neuronBalance&&<div className="bank-neuron-split">
      <span>{(neuronBalance.held+neuronBalance.personal).toLocaleString()} NEU available</span>
      {neuronBalance.held+neuronBalance.personal>0n&&<button type="button" className="text-button"
        onClick={()=>setQuantity(String(neuronBalance.held+neuronBalance.personal))}>All</button>}
    </div>}
    {mode!=='redeem'&&(neuron&&!twin&&nativeAssetId
      ?<NeuronOrder sell={mode==='sell'} assetId={nativeAssetId} quantity={quantity}>{amount}</NeuronOrder>:amount)}
    {mode === 'sell' && !nativeAssetId && <div className="segmented"><button className={buyer === 'bank' ? 'active' : ''} onClick={() => setBuyer('bank')}>Sell to bank</button><button className={buyer === 'market' ? 'active' : ''} onClick={() => setBuyer('market')}>Sell on Market</button></div>}
    {!currency && (mode === 'sell' || mode === 'buy') && <label className="form-field"><span>{mode === 'sell' ? 'Receive in' : 'Use value from'}</span><select value={rail} onChange={event => setRail(event.target.value as BankRail)}><option value="reserve">Reserve</option><option value="settlement">Settlement</option></select></label>}
  </NativeOperation>;
}
