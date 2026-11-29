import {lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {ChevronRight} from 'lucide-react';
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
import type {CurrencyHolding} from './CurrencySend';

const CurrencySend = lazy(() => import('./CurrencySend').then(module => ({default:module.CurrencySend})));
const noReceipts: readonly NativeAssetReceipt[] = [];
type Balance = {quantity: string; kai: string; price: string; lastConfirmed?: boolean};
type CurrencyRow = {
  id: string;
  title: string;
  symbol: string;
  balance?: Balance;
  holding?: HeldDeposit;
  listing?: PublicMarketItem;
  issued: boolean;
};

function useCurrencyReceipts(identity: OpenIdentity, active: boolean) {
  const source = identity.connectedCurrencyReceipts;
  const [view,setView] = useState(() => ({source, receipts: source?.known() ?? noReceipts}));
  useEffect(() => {
    if (!active || !source) return;
    let open = true;
    const read = () => {
      void source.read().then(receipts => {
        if (open) setView(previous => previous.source === source && previous.receipts === receipts ? previous : {source, receipts});
      }).catch(() => {});
    };
    read();
    addEventListener('bankeiz:currency-receipts', read);
    return () => {
      open = false;
      removeEventListener('bankeiz:currency-receipts', read);
    };
  }, [active, source]);
  return view.source === source ? view.receipts : source?.known() ?? noReceipts;
}

function CurrencyBalance({row}: {row:CurrencyRow}) {
  const {balance, id, symbol} = row;
  const heldPrice = balance?.price ?? row.listing?.nativeAsset?.currency?.priceUsdCentsPerUnit;
  const price = useSyncExternalStore(subscribeCurrencyPriceHistory, () => {
    const latest = heldCurrencyPriceHistory(id,symbol).at(-1);
    return latest && (!balance || BigInt(latest.kaiUPulse) > BigInt(balance.kai)) ? latest.usdCents : heldPrice;
  }, () => heldPrice);
  if (!balance) return <span>{row.issued ? 'Issued by you' : symbol}{price && ` · ${formatMoney(price)} per ${symbol}`}</span>;
  return <span title={price ? `At ${formatMoney(price)} per ${symbol}` : undefined}>
    {formatUnits(balance.quantity)} {symbol}{price && ` · ${formatMoney(shareCapitalizationUsdCents(price,balance.quantity))}`}{balance.lastConfirmed && ' · Last confirmed'}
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
  const receipts = useCurrencyReceipts(identity, active);
  const [selection,setSelection] = useState<{owner: OpenIdentity; id: string; send?: CurrencyHolding; listing?: PublicMarketItem}>();
  const rows = useMemo(() => {
    const listings = new Map<string,PublicMarketItem>();
    const rows = new Map<string,CurrencyRow>();
    const addListing = (item: PublicMarketItem) => {
      const asset = item.nativeAsset;
      if (asset?.currency && !listings.has(asset.id)) listings.set(asset.id,item);
    };
    marketItems.forEach(addListing);
    showcase.forEach(addListing);
    for (const item of showcase) {
      const asset = item.nativeAsset, currency = asset?.currency;
      const issuer = item.ownerIdentity?.userId ?? item.admittedOwnerUserId;
      if (accountUid && issuer === accountUid && asset && currency)
        rows.set(asset.id,{id:asset.id, title:item.title, symbol:currency.symbol, listing:listings.get(asset.id), issued:true});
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
      const symbol = listing?.nativeAsset?.currency?.symbol ?? definition?.symbol;
      if (!symbol || (!previous?.issued && !definition && (asset.status !== 'active' || asset.ownerQuantityMicro === '0'))) {
        rows.delete(asset.id);
        continue;
      }
      rows.set(asset.id,{id:asset.id, title:listing?.title ?? definition?.name ?? symbol, symbol, listing,
        issued:previous?.issued === true || !!definition,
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
  if (!rows.size && !open?.send) return null;
  const selectedHolding = selected?.holding;
  const sendable = selectedHolding?.executionDigest && selectedHolding.nativeAsset?.currency
    && selectedHolding.nativeAsset.status === 'active' && selectedHolding.nativeAsset.quantityMicro !== '0'
    ? {...selectedHolding, executionDigest:selectedHolding.executionDigest, nativeAsset:selectedHolding.nativeAsset} : null;
  return <>{rows.size > 0 && <section aria-labelledby="held-currencies-heading">
    <div className="section-heading"><h2 id="held-currencies-heading">Currencies</h2></div>
    <div className="rows-surface">{[...rows.values()].map((row,index) =>
      <button className="asset-row" key={row.id} onClick={() => {
        if (row.listing || !row.holding) setSelection({owner:identity,id:row.id});
        else onOpen({kind:'asset',assetId:row.id});
      }}>
        {row.listing ? <AssetsRowArtwork item={row.listing} initiallyNear={index < 8}/> : <CurrencyMark symbol={row.symbol}/>}
        <span className="row-copy"><strong>{row.title}</strong><CurrencyBalance row={row}/></span>
        <ChevronRight size={18} aria-hidden="true"/>
      </button>)}</div>
  </section>}
    {open?.send ? <Sheet active={active} title="Send currency" onClose={() => setSelection(undefined)}>
      <Suspense fallback={<InlineOpening label="Opening currency transfer"/>}><CurrencySend
        identity={identity} holding={sendable} selected={open.send} listing={selected?.listing ?? open.listing}
        onBack={() => setSelection(selected ? {owner:identity,id:selected.id} : undefined)} onRefresh={onRefresh}/>
      </Suspense>
    </Sheet> : selected && <Sheet active={active} title="Your currency" onClose={() => setSelection(undefined)}>
      {selected.listing
        ? <PublicAssetDetail key={selected.id} item={selected.listing}
            currencyManagement={{identity,accountUid,onRefresh}}
            onTrade={(side,marketItemId) => {setSelection(undefined);onOpen({kind:'market-trade',marketItemId,side});}}
            currencyHolding={<div className="holding-panel"><span>{selected.issued ? 'Issued by you' : 'Your balance'}</span>
              {selected.balance && <strong><CurrencyBalance row={selected}/></strong>}
              {sendable && <button className="secondary-button" onClick={() =>
                setSelection({owner:identity,id:selected.id,send:sendable,listing:selected.listing})}>Send currency</button>}
            </div>}/>
        : <div className="holding-panel"><span>{selected.title}</span><strong><CurrencyBalance row={selected}/></strong></div>}
    </Sheet>}
  </>;
}
