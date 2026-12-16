import {NeuronGlyph} from '../messages/NeuronGlyph';
import {twinCreditsSession} from '../../receiz/twin-credits-session';
import {peekPrivateHistory} from '../../receiz/private-history-restore';
import {lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {CalendarDays, ChevronRight, Send} from 'lucide-react';
import {nativeCurrencyPrice} from '../../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import {CurrencyMark} from '../../components/CurrencyMark';
import {InlineOpening} from '../../components/InlineOpening';
import {Sheet} from '../../components/Sheet';
import {formatMoney, formatUnits} from '../../core/money';
import type {UIAction} from '../../core/useBank';
import {heldCurrencyPriceHistory, subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import type {HeldDeposit} from '../../receiz/deposit-source';
import {shareCapitalizationUsdCents} from '../../receiz/market-share-inventory';
import type {NativeAssetReceipt} from '../../receiz/native-asset-protocol';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {PublicMarketItem} from '../../receiz/public-market';
import {PublicAssetDetail} from '../market/PublicAssetDetail';
import {AssetsRowArtwork} from './AssetsRowArtwork';
import {issuedCurrencyListings,receiptCurrencyLabel,useHeldCurrencyReceipts} from './useHeldCurrencyReceipts';
import type {CurrencySendSource} from './CurrencySend';

const Trade = lazy(()=>import('./LiveOwnership').then(module=>({default:module.LiveOwnership})));
const CurrencySend = lazy(() => import('./CurrencySend').then(module => ({default:module.CurrencySend})));
const CurrencyPlacement = lazy(() => import('../market/CurrencyPlacement').then(module => ({default:module.CurrencyPlacement})));
type Balance = {quantity: string; kai: string; price: string; lastConfirmed?: boolean};
type CurrencyRow = {
  id: string;
  title: string;
  symbol: string;
  balance?: Balance;
  holding?: HeldDeposit;
  receipt?: NativeAssetReceipt;
  listing?: PublicMarketItem;
  issued: boolean;
};

function CurrencyBalance({row,showStatus = true}: {row:CurrencyRow;showStatus?:boolean}) {
  const {balance, id, symbol} = row;
  const heldPrice = balance?.price ?? row.listing?.nativeAsset?.currency?.priceUsdCentsPerUnit;
  const price = useSyncExternalStore(subscribeCurrencyPriceHistory, () => {
    const latest = heldCurrencyPriceHistory(id,symbol).at(-1);
    return latest && (!balance || BigInt(latest.kaiUPulse) > BigInt(balance.kai)) ? latest.usdCents : heldPrice;
  }, () => heldPrice);
  if (!balance) return <span>{row.issued ? 'Issued by you' : symbol}{price && ` · ${formatMoney(price)} per ${symbol}`}</span>;
  return <span title={price ? `At ${formatMoney(price)} per ${symbol}` : undefined}>
    {formatUnits(balance.quantity)} {symbol}{price && ` · ${formatMoney(shareCapitalizationUsdCents(price,balance.quantity))}`}{showStatus && balance.lastConfirmed && ' · Last confirmed'}
  </span>;
}

export function CurrencyAssets({identity, accountUid, active, sources, showcase, marketItems, onOpen, onRefresh}: {
  identity: OpenIdentity;
  accountUid: string | null;
  active: boolean;
  sources: readonly HeldDeposit[];
  showcase: readonly PublicMarketItem[];
  marketItems: readonly PublicMarketItem[];
  onOpen(action: UIAction): void;
  onRefresh(): void;
}) {
  const {receipts} = useHeldCurrencyReceipts(identity, active);
  const [selection,setSelection] = useState<{owner: OpenIdentity; id: string; symbol: string} & (
    {action?: undefined} | {action:'book'|'receive'|'buy'|'sell'} | {action:'send'; holding:CurrencySendSource; listing?:PublicMarketItem}
  )>();
  const rows = useMemo(() => {
    const listings = new Map<string,PublicMarketItem>();
    const rows = new Map<string,CurrencyRow>();
    const addListing = (item: PublicMarketItem) => {
      const asset = item.nativeAsset;
      if (asset?.currency && !listings.has(asset.id)) listings.set(asset.id,item);
    };
    marketItems.forEach(addListing);
    showcase.forEach(addListing);
    for (const [id,item] of issuedCurrencyListings(accountUid,marketItems,showcase)) {
      rows.set(id,{id,title:item.title,symbol:item.nativeAsset!.currency!.symbol,listing:item,issued:true});
    }
    for (const source of sources) {
      const asset = source.nativeAsset;
      if (source.kind !== 'proof' || !asset?.currency) continue;
      const listing = listings.get(asset.assetId);
      rows.set(asset.assetId,{id:asset.assetId, title:source.title, symbol:asset.symbol,
        issued:rows.get(asset.assetId)?.issued ?? false, holding:source,
        listing:listing?.nativeAsset?.currency?.symbol === asset.symbol ? listing : undefined,
        balance:{quantity:asset.quantityMicro, kai:asset.sourceKaiUPulse, price:nativeCurrencyPrice(asset.currency)}});
    }
    for (const receipt of receipts) {
      const asset = receipt.assetAfter;
      if (!asset.currency) continue;
      const listing = listings.get(asset.id);
      const previous = rows.get(asset.id);
      if (previous?.balance && BigInt(previous.balance.kai) >= BigInt(receipt.kaiUPulse)) continue;
      const request = receipt.review.request;
      const definition = request.kind === 'issue-currency' ? request.definition : undefined;
      const label=receiptCurrencyLabel(receipt);
      const symbol = listing?.nativeAsset?.currency?.symbol ?? previous?.symbol ?? label.symbol;
      if (!symbol || (!previous?.issued && !definition && (asset.status !== 'active' || asset.ownerQuantityMicro === '0'))) {
        rows.delete(asset.id);
        continue;
      }
      rows.set(asset.id,{id:asset.id, title:listing?.title ?? previous?.title ?? label.name, symbol, listing,
        issued:previous?.issued === true || !!definition, receipt,
        balance:{quantity:asset.ownerQuantityMicro, kai:receipt.kaiUPulse, price:nativeCurrencyPrice(asset.currency), lastConfirmed:true}});
    }
    for (const [id,row] of rows) {
      if (!row.issued && row.holding?.nativeAsset?.custody === 'connected-wallet'
        && (row.balance?.quantity === '0' || row.holding.nativeAsset.status !== 'active')) rows.delete(id);
    }
    return rows;
  }, [accountUid, marketItems, receipts, showcase, sources]);
  const open = selection?.owner === identity ? selection : undefined;
  const selected = open && rows.get(open.id);
  const session=twinCreditsSession(identity);
  useEffect(()=>{if(active)session.ensurePersonal();},[session,active]);
  const personal=useSyncExternalStore(session.subscribe,session.personalUnits,()=>undefined);
  const history=peekPrivateHistory(identity,accountUid??undefined)?.records;
  const purchased=useMemo(()=>history?.some(row=>row.details?.ledgerEntryKind==='ai_credit_purchase'),[history]);
  const neuron=[...rows.values()].find(row=>{
    const policy=(row.receipt?.assetAfter.currency??row.holding?.nativeAsset?.currency)?.policy;
    return row.symbol==='NEU'&&policy?.kind==='fixed-reserve-pool'&&policy.neuronSpreadBps===50;
  });
  const showNeurons=!!neuron||!!purchased||!!personal&&personal!=='0';
  if (!rows.size && !open?.action&&!showNeurons) return null;
  const selectedHolding = selected?.holding;
  const selectedReceipt = selected?.receipt;
  const sendable: CurrencySendSource | null = selected && selectedReceipt?.assetAfter.status === 'active'
    && selectedReceipt.assetAfter.ownerQuantityMicro !== '0'
    ? {receipt:selectedReceipt,title:selected.title,symbol:selected.symbol}
    : !selectedReceipt && selectedHolding?.executionDigest && selectedHolding.nativeAsset?.currency
    && selectedHolding.nativeAsset.status === 'active' && selectedHolding.nativeAsset.quantityMicro !== '0'
    ? {...selectedHolding, executionDigest:selectedHolding.executionDigest, nativeAsset:selectedHolding.nativeAsset} : null;
  const canBook = accountUid && identity.currencyGovernance && (selectedHolding?.nativeAsset?.currency?.adaptiveSupply
    || selectedReceipt?.assetAfter.currency?.adaptiveSupply || selected?.listing?.nativeAsset?.currency?.adaptiveSupply);
  const openCurrency = (row:CurrencyRow) => setSelection({owner:identity,id:row.id,symbol:row.symbol});
  const returnToCurrency = () => selected ? openCurrency(selected) : setSelection(undefined);
  const bookingLabel = open?.symbol === 'SPT' ? 'Book Discover placement' : 'Book placement';

  const position=selectedReceipt?.assetAfter??selectedHolding?.nativeAsset;
  const tradeTerms=selected&&position?.currency&&position.status==='active'?{
    symbol:selected.symbol,supplyMicro:position.supplyMicro,priceUsdCentsPerUnit:nativeCurrencyPrice(position.currency),
    ...(position.currency.policy.kind==='constant-product-pool'?{poolPricing:true as const}:{}),
    ...(position.currency.policy.quantityIncrementMicro==='1000'?{quantityIncrementMicro:'1000' as const}:{}),
  }:undefined;
  const holdingPanel = selected && <div className="holding-panel">
    {selected.balance && <span>Your balance</span>}
    <strong><CurrencyBalance row={selected} showStatus={false}/></strong>
    {selected.balance && (selected.balance.lastConfirmed || selected.issued) && <p>
      {selected.balance.lastConfirmed && 'Last confirmed'}{selected.balance.lastConfirmed && selected.issued && ' · '}{selected.issued && 'Issued by you'}
    </p>}
    {(sendable || canBook) && <div className={canBook && sendable ? "dual-actions" : undefined} style={{marginBlockStart:14}}>
      {canBook && <button type="button" className="primary-button" onClick={() =>
        setSelection({owner:identity,id:selected.id,symbol:selected.symbol,action:'book'})}>
        <CalendarDays size={16} aria-hidden="true"/>{bookingLabel}
      </button>}
      {sendable && <button type="button" className={canBook ? 'secondary-button' : 'primary-button'} onClick={() =>
        setSelection({owner:identity,id:selected.id,symbol:selected.symbol,action:'send',holding:sendable,listing:selected.listing})}>
        <Send size={16} aria-hidden="true"/>Send currency
      </button>}
    </div>}
    <button type="button" className="text-button" onClick={()=>setSelection({owner:identity,id:selected.id,symbol:selected.symbol,action:'receive'})}>Receive {selected.symbol}</button>
    {!selected.listing&&tradeTerms&&<div className="dual-actions">
      <button type="button" className="primary-button" onClick={()=>setSelection({owner:identity,id:selected.id,symbol:selected.symbol,action:'buy'})}>Buy {selected.symbol}</button>
      {sendable&&<button type="button" className="secondary-button" onClick={()=>setSelection({owner:identity,id:selected.id,symbol:selected.symbol,action:'sell'})}>Sell {selected.symbol}</button>}
    </div>}
  </div>;

  return <>{(rows.size > 0||showNeurons) && <section style={{marginBlockEnd:'clamp(24px, 5vw, 36px)'}} aria-labelledby="held-currencies-heading">
    <div className="section-heading"><h2 id="held-currencies-heading">Currencies</h2></div>
    <div className="rows-surface">
      {showNeurons&&<button type="button" className="asset-row" onClick={()=>onOpen({kind:'neurons'})}>
        <span className="asset-mark"><NeuronGlyph/></span>
        <span className="row-copy"><strong>Neurons</strong>
          <span>{neuron?.balance||personal!==undefined
            ?formatUnits(String(BigInt(neuron?.balance?.quantity??'0')+BigInt(personal??'0')*1000000n))+
              (neuron?.balance?.lastConfirmed?' NEU · Last confirmed':' NEU available')
            :'View activity'}</span>
        </span><ChevronRight size={18} aria-hidden="true"/>
      </button>}
      {[...rows.values()].map((row,index) => row===neuron?null:
      <button className="asset-row" key={row.id} onClick={() => openCurrency(row)}>
        {row.listing ? <AssetsRowArtwork item={row.listing} initiallyNear={index < 8}/> : <CurrencyMark symbol={row.symbol}/>}
        <span className="row-copy"><strong>{row.title}</strong><CurrencyBalance row={row}/></span>
        <ChevronRight size={18} aria-hidden="true"/>
      </button>)}</div>
  </section>}
    {(selected || open?.action) && <Sheet active={active}
      title={open?.action === 'book' ? bookingLabel : open?.action === 'send' ? 'Send currency' : 'Your currency'}
      navigation={open?.action ? 'back' : 'close'} onClose={open?.action ? returnToCurrency : () => setSelection(undefined)}>
      {selected && <div hidden={!!open?.action} inert={!!open?.action}>
        {selected.listing ? <PublicAssetDetail key={selected.id} item={selected.listing}
          currencyManagement={{identity,accountUid,onRefresh}}
          onTrade={(side,marketItemId) => {setSelection(undefined);onOpen({kind:'market-trade',marketItemId,side});}}
          currencyHolding={holdingPanel}/>
          : <>
            <div className="asset-detail-heading"><CurrencyMark symbol={selected.symbol}/><h1>{selected.title}</h1></div>
            {holdingPanel}
            {selectedHolding && <button type="button" className="secondary-button" onClick={() => {
              setSelection(undefined);
              onOpen({kind:'asset',assetId:selected.id});
            }}>View held proof</button>}
          </>}
      </div>}
      {open?.action==='receive'&&<><h2>Receive {open.symbol}</h2><p>Share your Receiz ID with the sender.</p><strong style={{overflowWrap:'anywhere'}}>{identity.binding.artifactOwnerReceizId}</strong></>}
      {(open?.action==='sell'||open?.action==='buy')&&(tradeTerms&&selected?<Suspense fallback={<InlineOpening label="Opening currency review"/>}>
        <Trade identity={identity} mode={open.action} nativeAssetId={selected.id} initialDigest={selected.id} assetName={selected.title} publicCurrency={tradeTerms} onRefresh={onRefresh}/>
      </Suspense>:<p role="status">This position changed. Return to your currencies to see the latest balance.</p>)}
      {open?.action === 'send' && <Suspense fallback={<InlineOpening label="Opening currency transfer"/>}>
        <CurrencySend identity={identity} holding={sendable} selected={open.holding} listing={selected?.listing ?? open.listing}
          onBack={returnToCurrency} sheetNavigation onRefresh={onRefresh}/>
      </Suspense>}
      {open?.action === 'book' && <>
        {selected?.balance && <div className="holding-panel"><span>Your balance</span><strong><CurrencyBalance row={selected}/></strong></div>}
        <Suspense fallback={<InlineOpening label="Opening placements"/>}>
          <CurrencyPlacement identity={identity} assetId={open.id} symbol={open.symbol} onRefresh={onRefresh}/>
        </Suspense>
      </>}
    </Sheet>}
  </>;
}
