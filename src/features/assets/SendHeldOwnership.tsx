import { lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ChevronRight, FileCheck2, Layers, Search } from 'lucide-react';
import {NeuronGlyph} from '../messages/NeuronGlyph';
import {twinCreditsSession} from '../../receiz/twin-credits-session';
import {peekPrivateHistory} from '../../receiz/private-history-restore';
import { InlineOpening } from '../../components/InlineOpening';
import { AmountInput } from '../../components/AmountInput';
import { CurrencyMark } from '../../components/CurrencyMark';
import { AssetsRowArtwork } from './AssetsRowArtwork';
import { formatUnits } from '../../core/money';
import { nativeAssetSupplyMicro } from '../../receiz/native-asset-protocol';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { MarketPosition } from '../../receiz/market-portfolio';
import { readOpenPortfolio, subscribeOpenPortfolio } from '../../receiz/market-portfolio-presentation';
import type { HeldDeposit } from '../../receiz/deposit-source';
import type { PublicMarketItem } from '../../receiz/public-market';
import { retainedPublicCurrencyAsset } from '../../receiz/public-asset-page';
import { RecipientInput } from '../account/RecipientInput';
import { NativeOperation } from '../account/NativeOperation';
import {useHeldOriginalPieces} from './useHeldOriginalPieces';
import { useHeldAssetSources, type HeldAssetView } from './useHeldAssetSources';
import { issuedCurrencyListings, receiptCurrencyLabel, useHeldCurrencyReceipts } from './useHeldCurrencyReceipts';
import { CurrencyHoldingValue, CurrencySend, type CurrencySendSource } from './CurrencySend';
import './ownership-send.css';

type SendableHolding = HeldDeposit & {
  executionDigest: string;
  nativeAsset: NonNullable<HeldDeposit['nativeAsset']>;
};

function isSendableHolding(source: HeldDeposit): source is SendableHolding {
  return !!source.executionDigest && source.nativeAsset?.status === 'active'
    && source.nativeAsset.quantityMicro !== '0';
}

const pageSize = 24;
const SendOriginal = lazy(() => import('./SendOriginal').then(module => ({default: module.SendOriginal})));
const categories = {shares: 'Shares', originals: 'Originals', currencies: 'Currencies'} as const;
type Category = keyof typeof categories;
const SendMarketShares = lazy(() => import('./SendMarketShares').then(module => ({default:module.SendMarketShares})));
const emptyItems: PublicMarketItem[] = [];
const absentPortfolio = () => null;
const originalDigestPattern = /^[a-f0-9]{64}$/u;

export function SendHeldOwnership({ identity, initialDigest, onNeurons, onBuyCurrency, marketItems = emptyItems, showcase = emptyItems, onRefresh, showAllCategories = false, heldView, active = true }: {
  onNeurons?:()=>void;
  onBuyCurrency?:(item:PublicMarketItem)=>void;
  identity: OpenIdentity;
  initialDigest: string;
  marketItems?: readonly PublicMarketItem[];
  showcase?: PublicMarketItem[];
  showAllCategories?: boolean;
  heldView?: HeldAssetView;
  active?: boolean;
  onRefresh(): void;
}) {
  const observed = useHeldAssetSources(identity, active && !heldView, 0, identity.readHeldDeposits);
  const { sources, busy, error } = heldView ?? observed;
  const retainedPieces = useHeldOriginalPieces(identity, active, true);
  const canSendOriginals = Boolean(identity.originalPieces);
  const accountUid = identity.walletReceivingAddress?.() ?? identity.knownWallet?.()?.wallet.userId;
  const {heldPieces, originals, showcaseOriginals} = useMemo(() => {
    const heldPieces = retainedPieces.filter(piece => piece.ownedBytes > 0);
    const knownDigests = new Set(retainedPieces.map(piece => piece.originalSha256));
    const originals = canSendOriginals ? sources.filter(source => source.kind === 'proof' && !source.nativeAsset
      && source.bytes?.length && !knownDigests.has(source.digest)) : [];
    for (const source of originals) knownDigests.add(source.digest);
    const showcaseOriginals = canSendOriginals ? showcase.filter(item => {
      const owner = item.admittedOwnerUserId ?? item.ownerIdentity?.userId;
      const digest = item.originalDigest?.toLowerCase();
      if (!digest || !originalDigestPattern.test(digest) || knownDigests.has(digest)
        || (owner && accountUid && owner !== accountUid)) return false;
      knownDigests.add(digest);
      return true;
    }) : [];
    return {heldPieces, originals, showcaseOriginals};
  }, [accountUid, canSendOriginals, retainedPieces, showcase, sources]);
  const openPortfolio = useSyncExternalStore(subscribeOpenPortfolio, readOpenPortfolio, absentPortfolio);
  const portfolio = openPortfolio && openPortfolio.owner === identity.binding?.artifactSha256
    ? openPortfolio.portfolio : identity.knownMarketPortfolio?.();
  const [marketShare, setMarketShare] = useState<MarketPosition | null>(null);
  const [recoverShare, setRecoverShare] = useState(false), [pendingShare, setPendingShare] = useState(false);
  const [currencySelection, setCurrencySelection] = useState<CurrencySendSource | null>(null);
  useEffect(() => {
    if (!active || initialDigest || !identity.pendingOwnershipShare) return;
    let current = true;
    void identity.pendingOwnershipShare().then(pending => { if (current) setPendingShare(pending); }).catch(() => {});
    return () => { current = false; };
  }, [active, initialDigest,identity, marketShare, recoverShare]);
  const [selectedId, setSelectedId] = useState(initialDigest), [search, setSearch] = useState('');
  const [limit, setLimit] = useState(pageSize), [quantity, setQuantity] = useState('1');
  const [recipient, setRecipient] = useState(''), [recipientUid, setRecipientUid] = useState('');
  const [category, setCategory] = useState<Category | null>(initialDigest ? 'currencies' : null);
  const [pinned, setPinned] = useState<{source?:HeldDeposit; showcase?:PublicMarketItem; piece?:(typeof heldPieces)[number]} | null>(null);
  const positions = useMemo(() => sources.filter(isSendableHolding), [sources]);
  const {receipts, ready: receiptsReady} = useHeldCurrencyReceipts(identity, active && (category === 'currencies' || Boolean(initialDigest) || !showAllCategories));
  const currencies = useMemo(() => {
    const entries = new Map<string, {id:string; symbol:string; quantity:string; source:CurrencySendSource}>();
    const held = new Map(sources.filter(source => source.nativeAsset?.currency).map(source => [source.nativeAsset!.assetId,source]));
    for (const source of held.values()) {
      if (!isSendableHolding(source)) continue;
      const {assetId,symbol,quantityMicro} = source.nativeAsset;
      entries.set(assetId,{id:assetId,symbol,quantity:quantityMicro,source});
    }
    for (const receipt of receipts) {
      const asset = receipt.assetAfter, prior = held.get(asset.id);
      if (!asset.currency || prior && BigInt(prior.nativeAsset!.sourceKaiUPulse) >= BigInt(receipt.kaiUPulse)) continue;
      entries.delete(asset.id);
      if (asset.status !== 'active' || asset.ownerQuantityMicro === '0') continue;
      const listing = currencyListing(asset.id);
      const definition = receiptCurrencyLabel(receipt);
      const symbol = listing?.nativeAsset?.currency?.symbol ?? prior?.nativeAsset?.symbol ?? definition?.symbol;
      if (!symbol) continue;
      entries.set(asset.id,{id:asset.id,symbol,quantity:asset.ownerQuantityMicro,
        source:{receipt,symbol,title:listing?.title ?? prior?.title ?? definition?.name ?? symbol}});
    }
    return entries;
  },[marketItems,receipts,showcase,sources]);
  const unheld=useMemo(()=>{
    if(category!=='currencies' || !showAllCategories)return [];
    const issued=issuedCurrencyListings(accountUid,marketItems,showcase);
    return [...issued.values()].filter(item=>!currencies.has(item.nativeAsset!.id));
  },[category,showAllCategories,accountUid,marketItems,showcase,currencies]);
  const session=twinCreditsSession(identity);
  const showPersonal=active&&!!onNeurons&&category==='currencies';
  useEffect(()=>{if(showPersonal)session.ensurePersonal();},[session,showPersonal]);
  const personal=useSyncExternalStore(session.subscribe,session.personalUnits,()=>undefined);
  const history=category==='currencies'&&onNeurons?peekPrivateHistory(identity,accountUid??undefined)?.records:undefined;
  const purchased=useMemo(()=>history?.some(row=>row.details?.ledgerEntryKind==='ai_credit_purchase'),[history]);
  const neuronHolding=useMemo(()=>[...currencies.values()].find(row=>{
    const policy=('receipt' in row.source?row.source.receipt.assetAfter:row.source.nativeAsset).currency?.policy;
    return row.symbol==='NEU'&&policy?.kind==='fixed-reserve-pool'&&policy.neuronSpreadBps===50;
  }),[currencies]);
  const refreshCurrencies = identity.refreshHeldCurrencyPositions;
  const checkCurrencyHoldings = active && (category === 'currencies' || Boolean(initialDigest && !currencies.has(initialDigest))) &&
    !!refreshCurrencies && (!currencies.size || !!accountUid || sources.some(row=>row.nativeAsset?.currency));
  const [currencyCheck, setCurrencyCheck] = useState<'checking' | 'ready' | 'unavailable'>('checking');
  useEffect(() => {
    if (!checkCurrencyHoldings || !refreshCurrencies) return;
    let current = true;
    setCurrencyCheck('checking');
    void refreshCurrencies().then(() => {
      if (current) setCurrencyCheck('ready');
    }, () => {
      if (current) setCurrencyCheck('unavailable');
    });
    return () => { current = false; };
  }, [checkCurrencyHoldings, refreshCurrencies]);
  const selected = selectedId ? positions.find(source => !source.nativeAsset.currency
    && (source.nativeAsset.assetId === selectedId || source.digest === selectedId)) : undefined;
  const selectedOriginal = pinned?.source ?? (selectedId ? originals.find(source => source.digest === selectedId) : undefined);
  const selectedShowcase = pinned?.showcase ?? (selectedId ? showcaseOriginals.find(item => item.originalDigest?.toLowerCase() === selectedId) : undefined);
  const selectedPiece = pinned ? pinned.piece : selectedId
    ? heldPieces.find(source => source.proofDigest === selectedId || source.originalSha256 === selectedId) : undefined;
  const selectedCurrencyRow = selectedId ? currencies.get(selectedId) ?? [...currencies.values()].find(row =>
    'nativeAsset' in row.source && row.source.digest === selectedId) : undefined;
  const selectedCurrency = selectedCurrencyRow?.source ?? null;
  useEffect(() => {
    if (selectedCurrency) setCurrencySelection(previous=>{
      if(previous&&'receipt' in previous&&'receipt' in selectedCurrency&&previous.receipt===selectedCurrency.receipt&&
        previous.symbol===selectedCurrency.symbol&&previous.title===selectedCurrency.title)return previous;
      return selectedCurrency;
    });
  }, [selectedCurrency]);

  function currencyListing(assetId: string, symbol?: string) {
    const matches = (item: PublicMarketItem) => item.nativeAsset?.id === assetId && !!item.nativeAsset.currency
      && (symbol === undefined || item.nativeAsset.currency.symbol === symbol);
    const market = marketItems.find(matches);
    if (market?.artworkUrl) return market;
    const profile = showcase.find(matches);
    if (profile?.artworkUrl) return profile;
    const retained = retainedPublicCurrencyAsset(assetId);
    const heldListing = retained && matches(retained) ? retained : undefined;
    return heldListing?.artworkUrl ? heldListing : market ?? profile ?? heldListing;
  }

  if (marketShare || recoverShare) return <>
    <button type="button" className="back-link" onClick={() => {setMarketShare(null);setRecoverShare(false);}}>All holdings</button>
    <Suspense fallback={<InlineOpening label="Opening share transfer"/>}>
      <SendMarketShares identity={identity} position={portfolio?.positions.find(position => position.id === marketShare?.id) ?? marketShare ?? undefined} marketItems={marketItems} onRefresh={onRefresh}/>
    </Suspense>
  </>;

  if (selectedOriginal || selectedPiece || selectedShowcase) return <>
    <button type="button" className="back-link" onClick={() => {setSelectedId('');setPinned(null);}}>All holdings</button>
    <Suspense fallback={<InlineOpening label="Opening your Original"/>}>
      <SendOriginal key={selectedId} identity={identity} source={selectedOriginal} held={selectedPiece} showcase={selectedShowcase} onRefresh={onRefresh}/>
    </Suspense>
  </>;

  const currency = selectedCurrency ?? currencySelection;
  if (currency) {
    const id = 'receipt' in currency ? currency.receipt.assetAfter.id : currency.nativeAsset.assetId;
    const symbol = 'receipt' in currency ? currency.symbol : currency.nativeAsset.symbol;
    return <CurrencySend key={id} identity={identity} prepaidUnits={neuronHolding?.id===id?BigInt(personal??'0'):0n}
      onPrepaid={session.refreshAfterSettlement} holding={selectedCurrency} selected={currency} listing={currencyListing(id,symbol)}
      onBack={() => {setSelectedId('');setCurrencySelection(null);setCategory('currencies');}} onRefresh={onRefresh}/>;
  }

  if (selected) {
    const { nativeAsset, executionDigest, title } = selected;
    const available = formatUnits(nativeAsset.quantityMicro);
    return <NativeOperation identity={identity} title="Ownership transfer" confirmLabel="Send ownership" onRefresh={onRefresh}
      ownership={{ title, symbol: nativeAsset.symbol }}
      inputKey={JSON.stringify([executionDigest, quantity, recipient, recipientUid])}
      input={() => {
        let quantityMicro: string;
        try {
          quantityMicro = nativeAssetSupplyMicro(quantity.trim());
        } catch {
          throw Error('Enter a positive quantity with up to 6 decimal places.');
        }
        if (BigInt(quantityMicro) > BigInt(nativeAsset.quantityMicro)) {
          throw Error('Enter a quantity within your available units.');
        }
        return { kind: 'send-ownership', assetDigest: executionDigest, quantityMicro, recipient: recipientUid || recipient };
      }}>
      <button type="button" className="back-link" onClick={() => setSelectedId('')}>All holdings</button>
      <div className="holding-panel">
        <span>Send ownership</span>
        <strong>{title}</strong>
        <p>{available} {nativeAsset.symbol} available</p>
        {nativeAsset.lockedQuantityMicro !== '0' && <p>{formatUnits(nativeAsset.lockedQuantityMicro)} {nativeAsset.symbol} committed to offers</p>}
      </div>
      <div className="ownership-send-amount">
        <AmountInput label="Ownership to send" value={quantity} onChange={setQuantity} suffix={nativeAsset.symbol} />
        <button type="button" className="secondary-button" onClick={() => setQuantity(available)}>All</button>
      </div>
      <RecipientInput identity={identity} value={recipient} placeholder="Receiz ID or public username"
        onChange={value => {setRecipient(value);setRecipientUid('');}}
        onSelect={person => {setRecipient(person.username);setRecipientUid(person.userId);}}/>
    </NativeOperation>;
  }

  const query = search.trim().toLowerCase();
  const marketPositions = identity.ownershipShares ? portfolio?.positions ?? [] : [];
  const showNeurons=!!onNeurons&&!neuronHolding&&(personal!==undefined?personal!=='0':!!purchased);
  const availableByCategory = {
    shares: marketPositions.length > 0 || positions.some(source => !source.nativeAsset.currency),
    originals: Boolean(originals.length || heldPieces.length || showcaseOriginals.length),
    currencies: currencies.size > 0 || showNeurons || unheld.length>0,
  };
  const offered = (Object.keys(categories) as Category[]).filter(value => showAllCategories || value==='currencies'&&!!initialDigest || availableByCategory[value]);
  const visibleCategory = category && offered.includes(category) ? category : offered[0];
  const matching = visibleCategory !== 'shares' ? [] : positions.filter(source => !source.nativeAsset.currency
    && (!query || [source.title, source.nativeAsset.symbol, source.nativeAsset.assetId].some(value => value.toLowerCase().includes(query))));
  const matchingCurrencies = visibleCategory !== 'currencies' ? [] : [...currencies.values()].filter(({id,symbol,source}) =>
    !query || [id,symbol,source.title].some(value => value.toLowerCase().includes(query)));
  const matchingMarket = visibleCategory !== 'shares' ? [] : query
    ? marketPositions.filter(position => [position.title, position.marketItemId].some(value => value.toLowerCase().includes(query))) : marketPositions;
  const matchingOriginals = visibleCategory !== 'originals' ? [] : [
    ...originals.map(source => ({id: source.digest, title: source.title, source})),
    ...showcaseOriginals.map(item => ({id: item.originalDigest!.toLowerCase(), title: item.title, showcase: item})),
    ...heldPieces.map(piece => ({id: piece.proofDigest, title: piece.filename, piece})),
  ].filter(original => !query || original.title.toLowerCase().includes(query) || original.id.toLowerCase().includes(query));
  const matchNeurons=visibleCategory==='currencies'&&showNeurons&&'neurons'.includes(query);
  const matchingIssued=visibleCategory==='currencies'?unheld.filter(item=>!query||[item.title,item.nativeAsset!.currency!.symbol,item.nativeAsset!.id].some(v=>v.toLowerCase().includes(query))):[];
  const matchCount = matchingIssued.length + Number(matchNeurons) + matching.length + matchingCurrencies.length + matchingMarket.length + matchingOriginals.length;
  const available = visibleCategory && availableByCategory[visibleCategory];
  const emptyCurrencies = !receiptsReady || checkCurrencyHoldings && currencyCheck === 'checking'
    ? 'Checking your Wallet for available currencies…'
    : checkCurrencyHoldings && currencyCheck === 'unavailable'
      ? 'Your currency holdings could not be checked.'
      : 'You have no currency units available to send.';

  return <section>
    <h1 className="sheet-hero">{visibleCategory === 'currencies' ? 'Send currency.' : 'Send ownership.'}</h1>
    {pendingShare && <button type="button" className="text-button" onClick={() => setRecoverShare(true)}>Resume share transfer</button>}
    {offered.length > 1 && <div className="segmented ownership-send-types" aria-label="Holding type" role="group">
        {offered.map(value => <button key={value} type="button" aria-pressed={visibleCategory === value}
          className={visibleCategory === value ? 'active' : ''} onClick={() => { setCategory(value); setSearch(''); setLimit(pageSize); }}>
          {categories[value]}
        </button>)}
    </div>}
    {available && <>
      <label className="search-field ownership-send-search"><Search size={17} aria-hidden="true" /><input
        type="search" aria-label="Search holdings" placeholder="Search holdings" value={search}
        onChange={event => { setSearch(event.target.value); setLimit(pageSize); }} /></label>
      <div className="rows-surface">{matchingCurrencies.slice(0,limit).map(({id,symbol,quantity,source},index) => {
        const listing = currencyListing(id,symbol);
        return <button key={id} type="button" className="asset-row" onClick={() => {
          setSelectedId(id);
          setCurrencySelection(source);
        }}>
          {neuronHolding?.id===id?<span className="asset-mark"><NeuronGlyph/></span>:listing ? <AssetsRowArtwork item={listing} initiallyNear={index < 8}/> : <CurrencyMark symbol={symbol}/>}
          <span className="row-copy"><strong>{source.title}</strong>
            <span>{formatUnits(neuronHolding?.id===id?String(BigInt(quantity)+BigInt(personal??'0')*1000000n):quantity)} {symbol}{'receipt' in source ? ' · Last confirmed' : ' available'}</span>
          </span>
          <CurrencyHoldingValue source={source}/>
          <ChevronRight size={17} aria-hidden="true"/>
        </button>;
      })}{matchNeurons&&matchingCurrencies.length<limit&&
      <button type="button" className="asset-row" onClick={onNeurons}>
        <span className="asset-mark"><NeuronGlyph/></span><span className="row-copy"><strong>Neurons</strong>
        <span>{personal!==undefined?BigInt(personal).toLocaleString()+' NEU available · ':''}Open Neurons</span></span><ChevronRight size={17} aria-hidden="true"/>
      </button>}
      {matchingIssued.slice(0,Math.max(0,limit-matchingCurrencies.length-Number(matchNeurons))).map(item=>{
        const symbol=item.nativeAsset!.currency!.symbol;
        return <div className="asset-row" key={item.nativeAsset!.id}>
          <AssetsRowArtwork item={item} initiallyNear={false}/>
          <span className="row-copy"><strong>{item.title}</strong>
            <span>Issued by you · {symbol}</span>
            <span>{!receiptsReady||checkCurrencyHoldings&&currencyCheck==='checking'?'Checking for units…':currencyCheck==='unavailable'?'Wallet update unavailable':'No confirmed units to send'}</span>
          </span>
          {onBuyCurrency&&<button className="text-button" type="button" onClick={()=>onBuyCurrency(item)}>Buy {symbol}</button>}
        </div>;
      })}
      {matching.slice(0, limit).map(source => {
        const { assetId, quantityMicro, symbol } = source.nativeAsset;
        return <button key={assetId} type="button" className="asset-row" onClick={() => {
          setSelectedId(assetId);
          setRecipient('');
          setRecipientUid('');
          setQuantity(BigInt(quantityMicro) < 1_000_000n ? formatUnits(quantityMicro) : '1');
        }}>
          <span className="asset-mark"><Layers size={20} aria-hidden="true"/></span>
          <span className="row-copy"><strong>{source.title}</strong><span>{formatUnits(quantityMicro)} {symbol} available</span></span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>;
      })}{matchingMarket.slice(0, Math.max(0, limit - matching.length)).map(position => (
        <button key={position.id} type="button" className="asset-row" onClick={() => setMarketShare(position)}>
          <span className="asset-mark"><Layers size={20} aria-hidden="true" /></span>
          <span className="row-copy"><strong>{position.title}</strong><span>{formatUnits(position.shareQuantityMicro)} Market shares</span></span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      ))}{matchingOriginals.slice(0, limit).map(original => <button key={original.id} type="button" className="asset-row" onClick={() => {setSelectedId(original.id);setPinned(original);}}>
        <span className="asset-mark"><FileCheck2 size={20} aria-hidden="true"/></span>
        <span className="row-copy"><strong>{original.title}</strong><span>{'piece' in original
          ? `${original.piece.percentage} of Original · ${original.piece.ownedBytes.toLocaleString()} bytes`
          : 'source' in original ? 'Whole Original' : 'From your Showcase'}</span></span>
        <ChevronRight size={17} aria-hidden="true"/>
      </button>)}</div>
      {!matchCount && <p role="status" className="body-copy">No holdings match your search.</p>}
      {matchCount > limit && <button type="button" className="text-button" onClick={() => setLimit(value => value + pageSize)}>Show more holdings</button>}
    </>}
    {!available && <p role="status" className="body-copy">{busy ? 'Opening your holdings…' : error || (visibleCategory === 'currencies'
      ? emptyCurrencies : 'You have no asset units available to send.')}</p>}
  </section>;
}
