import {includeCurrencyReceipts} from './currency-records';
import {useHeldCurrencyReceipts} from '../assets/useHeldCurrencyReceipts';
import {useHeldAssetSources} from '../assets/useHeldAssetSources';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {CurrencyActivityTarget} from './CurrencyActivityDetail';
import {createPortal} from 'react-dom';
import {CurrencyActivity,describeCurrencyGroups} from './CurrencyActivity';
import {LedgerPages} from './LedgerPages';
import {NeuronGlyph} from '../messages/NeuronGlyph';
import {readPublicCurrencyActivity,type PublicCurrencyActivity} from '../../receiz/currency-ledger-view';
import {ledgerCurrencyListing,ledgerCurrencyTransfer} from '../../receiz/ledger-currency';
import {CurrencyMarketPrice} from '../market/CurrencyMarketPrice';
import {LedgerCurrencyAmount,LedgerCurrencyArtwork,TransferAmount} from './LedgerCurrency';
import {currencyActivitySummary} from '../market/CurrencyPriceHistory';
import type {HeldLedgerOriginalReader} from '../../receiz/held-ledger-original';
import {isCertificateMovement,ledgerShareCertificate} from '../../receiz/ledger-share-certificate';
import {formatUnits} from '../../core/money';
import {InlineOpening} from '../../components/InlineOpening';
import {useScrollReveal} from '../../core/useScrollReveal';
import {CopyFeedbackIcon} from '../../components/CopyFeedback';
import {ledgerAssetTrade,ledgerTradeSummary} from '../../receiz/ledger-asset-trade';
import {LedgerExecutionRecords} from './LedgerExecutionRecords';
import {LedgerSearch} from './LedgerSearch';
import {filterLedgerGroups} from '../../receiz/ledger-search';
import {type LedgerPaymentGroup,groupLedgerPaymentRecords,ledgerRecordTitle,ledgerPaymentRole} from '../../receiz/ledger-payment-records';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck, ChevronDown, Link2, Share2 } from 'lucide-react';
import {openReceiptShare} from '../receipts/openReceiptShare';
import {copySavedReceiptLink} from '../../receiz/receipt-sharing';
import {ACTIVITY_FILTERS,completeLedgerReceipt,activityCategory,receiptLink,openLedgerReceipt,type ActivityCategory} from '../../receiz/ledger-receipts';
import { LedgerInspector } from './LedgerInspector';
import {ledgerRecordedTime} from '../../receiz/ledger-inspection';
import {indexLedgerRelations,ledgerCurrentAssetValue,ledgerValuationContext} from '../../receiz/ledger-economy';
import { AssetMark } from '../../components/AssetMark';
import { ledgerValueForRecord, type LedgerValueIndex } from '../../receiz/ledger-value';
import { LedgerValue } from './LedgerValue';
import { useLedgerValueSource } from './useLedgerValueSource';
import { PUBLIC_SOURCES, mergePublicRecords, type PublicRecord } from '../../receiz/public-network';
import type { PersonalHistory } from '../../receiz/personal-history';
import { usePublicNetwork } from '../../receiz/usePublicNetwork';
import {enrichWalletFundingContext,type PublicFundingView} from '../../receiz/ledger-wallet-enrichment';
import type { usePrivateHistory } from '../../receiz/usePrivateHistory';

const sourceLabels = { actions: 'Recorded actions', wallet: 'Wallet movements', graph: 'Proof Graph', proofs: 'Showcase proofs' };
const noRecords:PublicRecord[]=[];
// A scrolled-away record must not keep an entire old market index alive.
const valueKeys=new WeakMap<LedgerValueIndex,object>();
const rowPresentations=new WeakMap<PublicRecord,{valueKey:object|null;value:ReturnType<typeof ledgerValueForRecord>;valuation:ReturnType<typeof ledgerValuationContext>;link:ReturnType<typeof receiptLink>}>();
function rowPresentation(record:PublicRecord,valueSource:LedgerValueIndex|null){
  let valueKey=valueSource?valueKeys.get(valueSource):null;
  if(valueSource&&!valueKey){valueKey={};valueKeys.set(valueSource,valueKey);}
  const held=rowPresentations.get(record);if(held&&held.valueKey===valueKey)return held;
  const value=ledgerValueForRecord(record,valueSource),valuation=ledgerValuationContext(record,valueSource,value);
  // A live display clock does not change an already captured event. Retain its
  // complete link instead of serializing/compressing its funding graph again.
  const result={valueKey:valueKey??null,value,valuation,link:held?.value===value&&held.valuation===valuation?held.link:receiptLink(record,value,valuation)};
  rowPresentations.set(record,result);return result;
}
const LedgerRow=memo(function LedgerRow({ liveNeuron,sourceReader,record, expanded, onExpand, personal = false, valueSource, relations, executionRecords = [] }: { liveNeuron:boolean;sourceReader?:HeldLedgerOriginalReader;personal?: boolean; executionRecords?:PublicRecord[]; record: PublicRecord; expanded: boolean; onExpand: (id:string) => void; valueSource: LedgerValueIndex | null; relations:ReturnType<typeof indexLedgerRelations> }) {
  const listing=ledgerCurrencyListing(record);
  const currency:PublicCurrencyActivity|null=listing?{assetId:listing.asset.id,symbol:listing.currency.symbol,priceUsdCentsPerUnit:listing.currency.priceUsdCentsPerUnit}
    :readPublicCurrencyActivity(record.details?.currency);
  const transfer=ledgerCurrencyTransfer(record,currency,relations);
  const mark=transfer??currency;
  const topUp=personal&&record.source==='wallet'&&record.details?.ledgerEntryKind==='ai_credit_purchase';
  const purchase=topUp?record.details?.neuronPurchase:undefined;
  const detail=purchase&&typeof purchase==='object'&&!Array.isArray(purchase)?purchase:null;
  const certificate=ledgerShareCertificate(record),trade=ledgerAssetTrade(record),tradeSummary=detail?Number(detail.credits).toLocaleString()+' Neurons · Personal':(currency?currencyActivitySummary(currency):null)??ledgerTradeSummary(record)??(certificate?`${formatUnits(certificate.shareQuantityMicro)} shares`:null),title=transfer?.title??(personal&&currency&&record.kind==='asset.buy-currency'?'Bought '+currency.symbol:
    personal&&currency&&record.kind==='asset.sell-currency'?'Sold '+currency.symbol:ledgerRecordTitle(record)),flow=personal&&record.authority==='account-source-projection'?record.accountFlow:undefined;
  const movement=!!transfer||!!currency&&(record.kind==='asset.buy-currency'||record.kind==='asset.sell-currency');
  const recordedAt=ledgerRecordedTime(record);
  const {value,valuation,link}=useMemo(()=>rowPresentation(record,valueSource),[record,valueSource]),[copied,setCopied]=useState(false),[copyError,setCopyError]=useState('');
  const copiedTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(copiedTimer.current),[]);
  const confirmCopy=()=>{setCopied(true);setCopyError('');clearTimeout(copiedTimer.current);copiedTimer.current=setTimeout(()=>setCopied(false),1800);};
  const copy=async()=>{try{await copySavedReceiptLink(completeLedgerReceipt(record,value,valuation));confirmCopy();}catch{setCopyError('The receipt link could not be copied. Try again.');}};
  const share=()=>openReceiptShare(()=>completeLedgerReceipt(record,value,valuation),link!,confirmCopy,undefined,{record,sourceReader});
  return <div className="ledger-event" data-currency-movement={movement||undefined}><div className="ledger-row-main"><button className="asset-row" onClick={()=>onExpand(record.id)} aria-expanded={expanded}>{topUp?<span className="asset-mark"><NeuronGlyph/></span>:mark?<LedgerCurrencyArtwork currency={mark} item={transfer?.item??listing?.item} relations={relations}/>:<AssetMark kind={flow==='in'?'deposit':flow==='out'?'send':record.source==='wallet'?'send':'proof'} small />}<span className="row-copy"><strong>{title}</strong>{tradeSummary&&<span className="ledger-trade-summary">{tradeSummary}</span>}<span>{recordedAt ? new Date(recordedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Date not supplied'}{!movement&&<> · {topUp?'Purchased':flow==='in'?'Received':flow==='out'?'Sent':flow==='self'?'Within your account':ledgerPaymentRole(record)==='movement'?'Payment':ledgerPaymentRole(record)==='execution'?'Execution record':listing?'Currency':sourceLabels[record.source]}</>}</span></span>{listing?<CurrencyMarketPrice className="row-value" assetId={listing.asset.id} currency={listing.currency} sealedAt={listing.item.sealedAt}/>:transfer?<TransferAmount transfer={transfer} currency={currency} value={value} className="row-value"/>:currency?<LedgerCurrencyAmount currency={currency} kind={record.kind} className="row-value"/>:<LedgerValue className="row-value" value={value} flow={flow} trade={trade}/>}<ChevronDown size={15} /></button>{link&&<div className="ledger-receipt-actions"><a href={link} onClick={event=>openLedgerReceipt(event,link,{record,value,valuation,valueSource,relations,sourceReader})} aria-label={`Open receipt: ${title}`} title="Open receipt"><Link2 size={15} strokeWidth={1.65}/></a><button onClick={()=>void copy()} aria-label={`Copy receipt link: ${title}`} title={copied?'Copied':'Copy receipt link'}><CopyFeedbackIcon copied={copied} size={15}/></button><button onClick={()=>void share()} aria-label={`Share receipt: ${title}`} title="Share receipt"><Share2 size={14} strokeWidth={1.65}/></button><span className="visually-hidden" role="status">{copied?'Receipt link copied.':copyError}</span></div>}</div>
    {expanded && <div className="projection-detail">{detail&&<section aria-label="Personal Neuron purchase">
      <h3>{Number(detail.credits).toLocaleString()} Neurons · Personal</h3>
      <p>Purchased at ${(Number(detail.neuronPriceMicros)/1e6).toFixed(6)} each{detail.neuronPulse?' · Pulse '+Number(detail.neuronPulse).toLocaleString():''}</p>
      <p>Wallet → Personal Twin usage</p>
    </section>}<LedgerInspector liveNeuron={liveNeuron} sourceReader={sourceReader} preparedReceipt={link} record={record} value={value} currentValue={/transfer|send/i.test(record.kind)||isCertificateMovement(record.kind)?ledgerCurrentAssetValue(record,valueSource):null} valuation={valuation} relations={relations} valueSource={valueSource} inApp/><LedgerExecutionRecords sourceReader={sourceReader} records={executionRecords} valueSource={valueSource} relations={relations}/>{!movement&&<p className="body-copy small-copy">{personal ? record.origin === 'private-account' ? 'Private activity from your authenticated account. Held proof history remains authoritative.' : 'History carried by your opened Identity Record.' : 'Public source record. Inspect the original proof for independent verification.'}</p>}</div>}
  </div>;
});
export function Ledger({ identity,currencyActivity,onCurrencyLedger,sourceReader,active = true, personalHistory = null, privateHistory,initialTab='public' }: { identity?:OpenIdentity;currencyActivity?:CurrencyActivityTarget|null;onCurrencyLedger?():void;sourceReader?:HeldLedgerOriginalReader;initialTab?:'mine'|'public';active?: boolean; personalHistory?: PersonalHistory | null; privateHistory?: ReturnType<typeof usePrivateHistory> }) {
  const scrollAnchor=useRef<HTMLDivElement>(null),scrollTools=useScrollReveal(active,'.ledger-scroll-tools .ledger-search',scrollAnchor);
  const [filter,setFilter]=useState<ActivityCategory>('all');
  const [historyFilter,setHistoryFilter]=useState<'all'|'out'|'in'|'currencies'>('all');
  const [queries,setQueries]=useState({mine:'',public:''});
  const valueSource = useLedgerValueSource(active);
  const [tab, setTab] = useState<'mine' | 'public'>(initialTab), [expanded, setExpanded] = useState<string | null>(null), [shown, setShown] = useState(50);
  const [prepareMine,setPrepareMine]=useState(initialTab==='mine');
  function resetRows(){
    // A deep sticky search must start at its first hit. Leaving the old bottom
    // anchor in view would immediately trigger the next page over and over.
    const anchor=scrollAnchor.current;
    if(anchor&&anchor.getBoundingClientRect().top<0)anchor.scrollIntoView({block:'start',behavior:'instant'});
    setShown(50);
    setExpanded(null);
  }
  const toggleExpanded=useCallback((id:string)=>setExpanded(current=>current===id?null:id),[]);
  const { records:sourceRecords, sources, bootstrap, capturedAt, refresh, loadMore } = usePublicNetwork(active && tab === 'public');
  const funding=useMemo<PublicFundingView>(()=>({}),[]);
  const records=useMemo(()=>enrichWalletFundingContext(sourceRecords,sourceRecords,funding),[sourceRecords,funding]);
  const sentinel = useRef<HTMLDivElement | null>(null), privateSentinel = useRef<HTMLDivElement | null>(null);
  // Prepare private history on its first opening, then retain it across tabs.
  // A tab switch changes the view, not the already held source relationships.
  const needsMine=prepareMine||!!currencyActivity;
  useEffect(()=>{if(currencyActivity)setPrepareMine(true);},[currencyActivity]);
  const readMine=active&&tab==='mine'&&!currencyActivity;
  const local=useHeldCurrencyReceipts(identity,readMine);
  const held=useHeldAssetSources(identity,readMine,0,identity?.readHeldDeposits??null);
  const receipts=currencyActivity?.receipts??identity?.connectedCurrencyReceipts?.known()??local.receipts;
  const deposits=currencyActivity?.sources??identity?.knownDeposits?.()??held.sources;
  const accountRows=useMemo(()=>needsMine?mergePublicRecords(privateHistory?.cache?.records??[],personalHistory?.records??[]):noRecords,
    [needsMine,privateHistory?.cache?.records,personalHistory?.records]);
  const withCurrencies=useMemo(()=>needsMine?includeCurrencyReceipts(accountRows,receipts,deposits):noRecords,
    [needsMine,accountRows,receipts,deposits]);
  const mine=useMemo(()=>needsMine?enrichWalletFundingContext(withCurrencies,records):noRecords,[needsMine,withCurrencies,records]);
  const publicRelations=useMemo(()=>indexLedgerRelations(records),[records]);
  const mineRelations=useMemo(()=>indexLedgerRelations(mine,publicRelations.currencies),[mine,publicRelations.currencies]);
  const relations=tab==='mine'?mineRelations:publicRelations;
  const liveExpanded=active?expanded:null;
  const renderRow=useCallback(({record,executionRecords}:LedgerPaymentGroup)=>
    <LedgerRow liveNeuron={liveExpanded===record.id} key={record.id} sourceReader={sourceReader} personal={tab==='mine'} executionRecords={executionRecords}
      record={record} valueSource={valueSource} relations={relations} expanded={expanded===record.id} onExpand={toggleExpanded}/>,
    [liveExpanded,sourceReader,tab,valueSource,relations,expanded,toggleExpanded]);
  const mineGroups=useMemo(()=>groupLedgerPaymentRecords(mine),[mine]);
  // Reuse one view of the current account groups across tab changes.
  const currencies=useMemo(()=>{
    let groups:LedgerPaymentGroup[]|undefined,summary:ReturnType<typeof describeCurrencyGroups>|undefined;
    const get=()=>groups??=mineGroups.filter(group=>!!group.record.details?.currency||activityCategory(group.record)==='currencies');
    return {get,describe:()=>summary??=describeCurrencyGroups(get())};
  },[mineGroups]);
  const visibleMine=useMemo(()=>filterLedgerGroups(historyFilter==='all'?mineGroups:historyFilter==='currencies'
    ?currencies.get():mineGroups.filter(group=>group.record.accountFlow===historyFilter),queries.mine),[mineGroups,currencies,historyFilter,queries.mine]);
  const openCurrencyLedger=(id?:string)=>{
    setPrepareMine(true);setTab('mine');setHistoryFilter('currencies');
    setQueries(current=>({...current,mine:id??''}));setExpanded(id??null);setShown(50);
    onCurrencyLedger?.();
  };
  const publicGroups=useMemo(()=>groupLedgerPaymentRecords(records,{matchPublicProofs:true}),[records]);
  const publicCategories=useMemo(()=>{
    const categories=Object.fromEntries(ACTIVITY_FILTERS.map(category=>[category,category==='all'?publicGroups:[]])) as Record<ActivityCategory,typeof publicGroups>;
    for(const group of publicGroups){
      const category=activityCategory(group.record);
      categories[category].push(group);
      if(category==='transfers'&&group.record.details?.currency)categories.currencies.push(group);
    }
    return categories;
  },[publicGroups]);
  useEffect(() => { if (!active || tab !== 'mine' || queries.mine.trim() || !privateSentinel.current || typeof IntersectionObserver === 'undefined') return; let alive = true; const observer = new IntersectionObserver(entries => { if (!alive || !entries.some(entry => entry.isIntersecting)) return; if (shown < visibleMine.length) setShown(count => Math.min(visibleMine.length, count + 50)); else if (!privateHistory?.busy && privateHistory?.canLoadMore) void privateHistory.loadMore(); }, { rootMargin: '600px 0px' }); observer.observe(privateSentinel.current); return () => { alive = false; observer.disconnect(); }; }, [active, tab, queries.mine, shown, visibleMine.length, privateHistory?.busy, privateHistory?.canLoadMore, privateHistory?.loadMore]);
  const hasCurrencies=publicCategories.currencies.length>0;
  const activeFilter=filter==='currencies'&&!hasCurrencies?'all':filter;
  const filtered=useMemo(()=>filterLedgerGroups(publicCategories[activeFilter],queries.public),[publicCategories,activeFilter,queries.public]);
  const sourceStates = Object.values(sources);
  const busy = sourceStates.some(source => source.busy), live = sourceStates.length === PUBLIC_SOURCES.length && sourceStates.every(source => source.status === 'live');
  const errors = PUBLIC_SOURCES.filter(source => sources[source]?.error);
  useEffect(() => {
    if (!active || tab !== 'public' || queries.public.trim() || !sentinel.current || typeof IntersectionObserver === 'undefined') return;
    let alive = true; const observer = new IntersectionObserver(entries => {
      if (!alive || !entries.some(entry => entry.isIntersecting)) return;
      if (shown < filtered.length) setShown(count => Math.min(filtered.length, count + 50)); else if (!busy && !bootstrap) void loadMore();
    }, { rootMargin: '600px 0px' });
    observer.observe(sentinel.current); return () => { alive = false; observer.disconnect(); };
  }, [active, tab, queries.public, shown, filtered.length, busy, bootstrap, loadMore]);
  return <>{currencyActivity&&createPortal(<CurrencyActivity target={currencyActivity} groups={currencies.get()} summary={currencies.describe()} history={privateHistory} onLedger={openCurrencyLedger}/>,currencyActivity.node)}
  <section data-history-error={privateHistory?.failureCode ?? undefined}><h1>Ledger</h1><p className="page-subtitle">Every movement keeps its story.</p><div ref={scrollAnchor} data-ledger-scroll-anchor aria-hidden="true"/><div className={'ledger-scroll-tools'+(scrollTools.away?' is-away':'')} onFocusCapture={scrollTools.reveal}><div className="segmented ledger-tabs"><button className={tab === 'mine' ? 'active' : ''} onClick={() => { setPrepareMine(true); if(tab!=='mine')resetRows(); setTab('mine'); setExpanded(null); }}>My history</button><button className={tab === 'public' ? 'active' : ''} onClick={() => { if(tab!=='public')resetRows(); setTab('public'); setExpanded(null); }}>Public</button></div>
    <LedgerSearch mine={tab==='mine'} query={queries[tab]} onChange={query=>{setQueries(current=>({...current,[tab]:query}));resetRows();}}/>
    {tab==='public'?<nav className="ledger-activity-filters" aria-label="Activity type">{ACTIVITY_FILTERS.filter(value=>value!=='currencies'||hasCurrencies).map(value=><button key={value} aria-pressed={value===activeFilter} onClick={()=>{setFilter(value);resetRows();}}>{value==='all'?'All activity':value[0].toUpperCase()+value.slice(1)}</button>)}</nav>:personalHistory?.available||privateHistory?.cache?<nav className="ledger-activity-filters" aria-label="Your activity direction">{(['all','out','in','currencies'] as const).map(direction=><button key={direction} aria-pressed={historyFilter===direction} onClick={()=>{setHistoryFilter(direction);resetRows();}}>{direction==='all'?'All':direction==='out'?'Sent':direction==='currencies'?'Currencies':'Received'}</button>)}</nav>:null}</div>
    {tab === 'public' ? <><div className="ledger-public-header"><span><ShieldCheck size={16} />{live ? 'Public activity' : bootstrap ? <InlineOpening label="Preparing public activity"/> : 'Public activity · updating sources'}</span><div className="ledger-public-tools"><button onClick={() => void refresh()} disabled={busy || bootstrap}><RefreshCw size={14} />{busy ? 'Updating…' : 'Refresh'}</button></div></div>
      <p className="body-copy small-copy">{records.length.toLocaleString()} source entries{capturedAt && !live ? ` · retained capture ${new Date(capturedAt).toLocaleDateString()}` : ''}</p>
      {errors.length > 0 && <p className="body-copy small-copy" role="status">Some public sources are unavailable: {errors.map(source => sourceLabels[source]).join(', ')}. Retained activity stays visible.</p>}
      <div className="rows-surface ledger-public-rows"><LedgerPages active={active} groups={filtered} shown={shown} expanded={expanded} renderRow={renderRow}/>{!filtered.length && <div className="empty-state">{bootstrap || busy ? <InlineOpening label="Preparing public activity"/> : records.length ? 'No matching activity in the loaded sources.' : 'Public activity could not be retrieved. Refresh to try again.'}</div>}</div>
      <div ref={sentinel} className="public-market-sentinel" aria-hidden="true" />{(typeof IntersectionObserver === 'undefined'||!!queries.public.trim()&&shown<filtered.length) && <button className="text-button public-market-more" onClick={() => shown < filtered.length ? setShown(count => count + 50) : void loadMore()}>Show more activity</button>}
    </> : personalHistory?.available || privateHistory?.cache || mine.length>0 ? <><div className="ledger-public-header"><span>{privateHistory?.cache ? 'Your private activity' : privateHistory ? 'Your private activity' : 'History carried by your Identity Record'}</span>{privateHistory && <button onClick={() => void privateHistory.refresh()} disabled={privateHistory.busy}><RefreshCw size={14} />Refresh</button>}</div>{privateHistory?.error && <p className="body-copy small-copy" role="status">{privateHistory.error}</p>}<div className="rows-surface ledger-personal-rows"><LedgerPages active={active} windowFirstBatch={historyFilter==='all'&&!queries.mine.trim()} groups={visibleMine} shown={shown} expanded={expanded} renderRow={renderRow}/>{!visibleMine.length && <div className="empty-state">{privateHistory?.busy ? <InlineOpening label="Preparing your activity"/> : privateHistory?.error ? 'Your activity could not be loaded. Refresh to try again.' : queries.mine.trim() ? 'No matching activity in your loaded history.' : historyFilter==='currencies'?'No currency activity in the loaded history.':historyFilter!=='all' ? `No ${historyFilter==='in'?'received':'sent'} activity in the loaded history.` : privateHistory?.cache ? 'No account activity recorded yet.' : 'Previous activity is not available yet.'}</div>}</div><div ref={privateSentinel} className="public-market-sentinel" aria-hidden="true" />{(shown < visibleMine.length || privateHistory?.canLoadMore) && <button className="text-button" disabled={privateHistory?.busy} onClick={() => shown < visibleMine.length ? setShown(count => count + 50) : void privateHistory?.loadMore()}>{privateHistory?.busy ? 'Loading activity…' : 'Show more activity'}</button>}{active&&<a className="settings-link" href="/guide/#account-walkthrough">Received payment walkthrough</a>}</> : <div className="empty-state"><h2>Your history</h2><p>{privateHistory?.busy ? <InlineOpening label="Preparing your private activity"/> : personalHistory ? 'Your account is open. Previous activity is not available yet.' : 'Open your account to see your transactions and receipts.'}</p>{privateHistory?.error && <p className="body-copy small-copy" role="status">{privateHistory.error}</p>}{privateHistory && <button className="secondary-button" onClick={() => void privateHistory.refresh()} disabled={privateHistory.busy}>Retry history</button>}</div>}
  </section></>;
}
