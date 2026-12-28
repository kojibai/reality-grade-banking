import {ClearableSearch} from '../components/ClearableSearch';
import {usePublicRuntimePath} from '../core/public-runtime';
import {readPublicCurrencyActivity,type PublicCurrencyActivity} from '../receiz/currency-ledger-view';
import {ledgerCurrencyListing,ledgerCurrencyTransfer} from '../receiz/ledger-currency';
import {CurrencyMarketPrice} from '../features/market/CurrencyMarketPrice';
import {LedgerCurrencyAmount,LedgerCurrencyArtwork,TransferAmount} from '../features/ledger/LedgerCurrency';
import {currencyActivitySummary} from '../features/market/CurrencyPriceHistory';
import {documentCatalog} from '../observatory/catalog';
import type {ObservatoryDirectory} from '../receiz/public-ledger-document-seed';
import {Observatory} from '../observatory/Observatory';
import {initialLedgerReceipt,readLedgerReceiptSelection,receiptLedgerSource} from '../receiz/receipt-snapshot';
import type {LedgerReceipt} from '../receiz/ledger-receipts';
import type {PublicNetworkCache} from '../receiz/public-network-cache';
import {CopyFeedbackIcon,useCopyFeedback} from '../components/CopyFeedback';
import {LedgerExecutionRecords} from '../features/ledger/LedgerExecutionRecords';
import {ledgerRecordedTime} from '../receiz/ledger-inspection';
import {groupLedgerPaymentRecords,ledgerRecordTitle} from '../receiz/ledger-payment-records';
import {filterLedgerGroups} from '../receiz/ledger-search';
import {ProfileFooter} from '../public-explorer/ProfileFooter';
import {LedgerProofControls} from './LedgerProofControls';
import type {PublicLedgerFileReview} from '../receiz/public-ledger-proof';
import type {LocalLedgerDisplay} from '../receiz/public-ledger-archive';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Layers3, ReceiptText, RefreshCw, Search, Share2 } from 'lucide-react';
import {openReceiptShare} from '../features/receipts/openReceiptShare';
import {copySavedReceiptLink} from '../receiz/receipt-sharing';
import {completeLedgerReceipt,readPublicLedgerSelection,receiptDisplayRecord} from '../receiz/ledger-receipts';
import {BankMark} from '../components/BankMark';
import {PublicNavigation} from '../components/PublicNavigation';
import {ledgerAssetTrade,ledgerTradeSummary} from '../receiz/ledger-asset-trade';
import { usePublicNetwork } from '../receiz/usePublicNetwork';
import { PUBLIC_SOURCES, type PublicRecord, type PublicSource } from '../receiz/public-network';
import { ACTIVITY_FILTERS, activityCategory, receiptLink,openLedgerReceipt, type ActivityCategory } from '../receiz/ledger-receipts';
import { capturedLedgerValue,ledgerValueForRecord, type LedgerValueIndex } from '../receiz/ledger-value';
import { LedgerInspector } from '../features/ledger/LedgerInspector';
import { LedgerValue } from '../features/ledger/LedgerValue';
import { useLedgerValueSource } from '../features/ledger/useLedgerValueSource';
import {indexLedgerRelations,ledgerCurrentAssetValue,ledgerValuationContext} from '../receiz/ledger-economy';
import {enrichWalletFundingContext,type PublicFundingView} from '../receiz/ledger-wallet-enrichment';
import {useScrollReveal} from '../core/useScrollReveal';

const sourceNames:Record<PublicSource,string>={actions:'Actions',wallet:'Transactions',graph:'Proof Graph',proofs:'Proof objects'};
function recordTime(time:string,format?:{locale:string;timeZone:string}){
 const label=new Date(time).toLocaleString(format?.locale,{...(format?{timeZone:format.timeZone}:{}),month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
 // WebKit and Node use different English date/time connectors, even with the same locale.
 return format&&/^en(?:-|$)/i.test(format.locale)?label.replace(/\s+at\s+(?=\d)/,', '):label;
}
const PublicRow=memo(function PublicRow({record,valueSource,relations,capture,executionRecords=[],selected=false,initialFormat,selectedReceipt}:{selectedReceipt?:LedgerReceipt;initialFormat?:{locale:string;timeZone:string};selected?:boolean;executionRecords?:PublicRecord[];record:PublicRecord;valueSource:LedgerValueIndex|null;capture?:LocalLedgerDisplay;relations:ReturnType<typeof indexLedgerRelations>}){
  const listing=ledgerCurrencyListing(record);
  const currency:PublicCurrencyActivity|null=listing?
    {assetId:listing.asset.id,symbol:listing.currency.symbol,priceUsdCentsPerUnit:listing.currency.priceUsdCentsPerUnit}
    :readPublicCurrencyActivity(record.details?.currency);
  const transfer=ledgerCurrencyTransfer(record,currency,relations);
  const mark=transfer??currency;
  const title=transfer?.title??ledgerRecordTitle(record),trade=ledgerAssetTrade(record),tradeSummary=currency?currencyActivitySummary(currency):ledgerTradeSummary(record),recordedAt=ledgerRecordedTime(record);
  const [open,setOpen]=useState(selected),[copyError,setCopyError]=useState(false);
  useEffect(()=>{if(selected)setOpen(true);},[selected]);
  const {copied,confirm}=useCopyFeedback(record.id);
  const value=useMemo(()=>(selectedReceipt||capture?capturedLedgerValue(record,selectedReceipt?.value??capture?.value):null)??ledgerValueForRecord(record,valueSource),[record,valueSource,capture,selectedReceipt]),valuation=useMemo(()=>selectedReceipt?selectedReceipt.valuation??undefined:capture?capture.valuation:ledgerValuationContext(record,valueSource,value),[capture,record,valueSource,value,selectedReceipt]),receipt=useMemo(()=>receiptLink(record,value,valuation),[record,value,valuation]),kind=activityCategory(record);
  const copy=async()=>{try{await copySavedReceiptLink(completeLedgerReceipt(record,value,valuation));confirm();setCopyError(false);}catch{setCopyError(true);}};
  const share=()=>openReceiptShare(()=>completeLedgerReceipt(record,value,valuation),receipt!,()=>{confirm();setCopyError(false);},undefined,{record});
  const currentValue=useMemo(()=>capture?capture.currentValue:/transfer|send/i.test(record.kind)?ledgerCurrentAssetValue(record,valueSource):null,[record,valueSource,capture]);
  const localReceipt=receipt?new URL(receipt).pathname+new URL(receipt).hash:null;
  return <article className={`public-ledger-row ${open?'is-open':''}`}>
    <div className="public-ledger-row-line"><button className="public-ledger-event" onClick={()=>setOpen(!open)} aria-expanded={open}>{mark?<LedgerCurrencyArtwork currency={mark} item={transfer?.item??listing?.item} relations={relations}/>:<span className={`public-ledger-event-icon ${kind}`}><Layers3 size={17} strokeWidth={1.5}/></span>}<span><strong>{title}</strong>{tradeSummary&&<span className="ledger-trade-summary">{tradeSummary}</span>}<small>{recordedAt?recordTime(recordedAt,initialFormat):'Time not supplied'}</small></span></button><span className="public-ledger-source">{kind==='transfers'?'Transfers':kind==='currencies'?'Currencies':kind==='transactions'?'Transactions':sourceNames[record.source]}</span><span className="public-ledger-coordinate" title={record.kaiUpulse??record.pulse??undefined}>{record.kaiUpulse?`☤µKAI ${record.kaiUpulse}`:record.pulse?`☤KAI ${record.pulse}`:'—'}</span><button className="public-ledger-amount-toggle" onClick={()=>setOpen(!open)} aria-expanded={open} aria-label={`${open?'Close':'Inspect'} value: ${title}`}>{listing&&!capture&&!selectedReceipt?<CurrencyMarketPrice className="public-ledger-amount" assetId={listing.asset.id} currency={listing.currency} sealedAt={listing.item.sealedAt}/>:transfer?<TransferAmount transfer={transfer} currency={currency} value={value} className="public-ledger-amount"/>:!listing&&currency?<LedgerCurrencyAmount currency={currency} kind={record.kind} className="public-ledger-amount"/>:<LedgerValue inlineChange className="public-ledger-amount" value={value} currentValue={currentValue} trade={trade}/>}<ChevronDown className="public-ledger-chevron" size={14} strokeWidth={1.5}/></button><div className="public-ledger-receipts">{receipt&&<><a href={localReceipt!} onClick={event=>openLedgerReceipt(event,receipt,{record,value,valuation,valueSource,relations})} aria-label={`Open receipt: ${title}`} title="Open receipt"><ReceiptText size={16} aria-hidden="true"/></a><button onClick={()=>void copy()} aria-label={`${copied?'Receipt copied':'Copy receipt'}: ${title}`} title={copied?'Copied':'Copy receipt link'}><CopyFeedbackIcon copied={copied} size={15}/></button><button onClick={()=>void share()} aria-label={`Share receipt: ${title}`} title="Share receipt"><Share2 size={14}/></button></>}</div></div>
    {open&&<div className="public-ledger-record-detail"><LedgerInspector liveNeuron receiptMode={!!selectedReceipt} preparedReceipt={receipt} inApp record={record} value={value} currentValue={currentValue} valuation={valuation} relations={relations} valueSource={valueSource}/><LedgerExecutionRecords records={executionRecords} valueSource={valueSource} relations={relations}/>{copyError&&<p role="status">Open the receipt to copy its link from the address bar.</p>}</div>}
  </article>;
});

type LedgerProps = {active?:boolean;initialSnapshot?:PublicNetworkCache;initialDirectory?:ObservatoryDirectory;initialMarketHistory?:import('../receiz/market-projection/history').MarketHistorySnapshot;initialHref?:string;mountedBeforeNavigationFrom?:string;initialFilter?:ActivityCategory;initialFormat?:{locale:string;timeZone:string}};
function observatoryPath(path:string){return /^\/(?:analytics|observatory)(?:\/index\.html|\/)?$/.test(path);}
export function PublicLedgerApp(props:LedgerProps){
  const path=usePublicRuntimePath(props.initialHref?new URL(props.initialHref,'https://bankeiz.com').pathname:undefined,props.mountedBeforeNavigationFrom);
  const observing=observatoryPath(path);
  const visitedLedger=useRef(!observing),visitedObservatory=useRef(observing);
  const [captured,setCaptured]=useState<PublicLedgerFileReview|null>(null);
  const active=props.active??true;
  const network=usePublicNetwork(active&&(observing||!captured?.archive),props.initialSnapshot,true,documentCatalog(props.initialSnapshot,props.initialDirectory));
  if(observing)visitedObservatory.current=true;
  else if(/^\/ledger(?:\/|$)/.test(path))visitedLedger.current=true;
  return <>{visitedLedger.current&&<div hidden={observing} inert={observing}><LedgerContents {...props} active={active&&!observing} liveLedger={network} captured={captured} setCaptured={setCaptured}/></div>}
    {visitedObservatory.current&&<div hidden={!observing} inert={!observing}><Observatory initialDirectory={props.initialDirectory} initialSnapshot={props.initialSnapshot} initialMarketHistory={props.initialMarketHistory} network={network} active={active&&observing}/></div>}</>;
}
function LedgerContents({active=true,initialHref,initialFilter='all',initialFormat:format,liveLedger,captured,setCaptured}:LedgerProps&{liveLedger:ReturnType<typeof usePublicNetwork>;captured:PublicLedgerFileReview|null;setCaptured:(review:PublicLedgerFileReview|null)=>void}){
  const scrollAnchor=useRef<HTMLDivElement>(null),scrollTools=useScrollReveal(active,'.public-ledger-tools .public-ledger-search',scrollAnchor);
  const [initialFormat,setInitialFormat]=useState(format);useEffect(()=>{setInitialFormat(undefined);},[]);
  const href=()=>typeof location==='undefined'?(initialHref??'https://bankeiz.com/ledger/'):initialHref??location.href;
  const archive=captured?.archive;
  const liveValueSource=useLedgerValueSource(active&&!archive),valueSource=archive?null:liveValueSource;
  const funding=useMemo<PublicFundingView>(()=>({}),[archive]);
  const enrichedRecords=useMemo(()=>archive?archive.records:enrichWalletFundingContext(liveLedger.records,liveLedger.records,funding),[archive,liveLedger.records,funding]);
  const ledger=useMemo(()=>archive?{...liveLedger,records:enrichedRecords,capturedAt:archive.capturedAt,bootstrap:false,sources:Object.fromEntries(PUBLIC_SOURCES.map(source=>[source,{status:'stale' as const,complete:archive.coverage.find(item=>item.source===source)?.complete===true,busy:false,cursor:null,error:null}]))}:{...liveLedger,records:enrichedRecords},[archive,liveLedger,enrichedRecords]);
  const [selection,setSelection]=useState(()=>readPublicLedgerSelection(href())),[selectedReceipt,setSelectedReceipt]=useState(()=>initialLedgerReceipt(href())),[receiptError,setReceiptError]=useState(false);
  useEffect(()=>{const changed=()=>{const next=readPublicLedgerSelection(location.href);setSelection(next);setSelectedReceipt(initialLedgerReceipt(location.href));setReceiptError(false);if(next){setSearch(next.search);setFilter('all');setShown(60);}};if(initialHref&&location.href!==initialHref)changed();addEventListener('popstate',changed);addEventListener('hashchange',changed);addEventListener('receiz-bank:surface',changed);return()=>{removeEventListener('popstate',changed);removeEventListener('hashchange',changed);removeEventListener('receiz-bank:surface',changed);};},[initialHref]);
  const [filter,setFilter]=useState<ActivityCategory>(initialFilter),[search,setSearch]=useState(()=>readPublicLedgerSelection(href())?.search??''),[shown,setShown]=useState(60);
  useEffect(()=>{if(!selection)return;const held=initialLedgerReceipt(location.href);if(held){setSelectedReceipt(held);return;}if(!receiptLedgerSource(location.href))return;let current=true;void readLedgerReceiptSelection(location.href).then(value=>{if(current)setSelectedReceipt(value);},()=>{if(current)setReceiptError(true);});return()=>{current=false;};},[selection]);
  const states=Object.values(ledger.sources),busy=states.some(value=>value.busy),complete=states.length===4&&states.every(value=>value.complete),live=states.length===4&&states.every(value=>value.status==='live');
  const paymentGroups=useMemo(()=>groupLedgerPaymentRecords(ledger.records,{matchPublicProofs:true}),[ledger.records]);
  const categories=useMemo(()=>{
    const result=Object.fromEntries(ACTIVITY_FILTERS.map(category=>[category,category==='all'?paymentGroups:[]])) as Record<ActivityCategory,typeof paymentGroups>;
    for(const group of paymentGroups){
      const category=activityCategory(group.record);
      result[category].push(group);
      if(category==='transfers'&&group.record.details?.currency)result.currencies.push(group);
    }
    return result;
  },[paymentGroups]);
  const carriedRecord=useMemo(()=>selectedReceipt&&selection?.key===selectedReceipt.source+':'+selectedReceipt.id&&!ledger.records.some(row=>row.source+':'+row.sourceId===selection.key)?receiptDisplayRecord(selectedReceipt):null,[selectedReceipt,selection,ledger.records]);
  const carriedCategory=carriedRecord?activityCategory(carriedRecord):null;
  const hasCurrencies=categories.currencies.length>0||carriedCategory==='currencies';
  const activeFilter=filter==='currencies'&&!hasCurrencies?'all':filter;
  const records=useMemo(()=>{const matched=filterLedgerGroups(categories[activeFilter],search);if(!carriedRecord||activeFilter!=='all'&&carriedCategory!==activeFilter)return matched;return [...filterLedgerGroups(groupLedgerPaymentRecords([carriedRecord]),search),...matched];},[categories,activeFilter,search,carriedRecord,carriedCategory]);
  const moreButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const button=moreButton.current;
    if(!active||!button||shown>=records.length||typeof IntersectionObserver==='undefined')return;
    let observing=true;
    const observer=new IntersectionObserver(entries=>{
      if(!observing||!entries.some(entry=>entry.isIntersecting))return;
      observing=false;
      setShown(Math.min(shown+60,records.length));
    },{rootMargin:'600px 0px'});
    observer.observe(button);
    return ()=>{observing=false;observer.disconnect();};
  },[active,shown,records.length]);
  const relations=useMemo(()=>indexLedgerRelations(ledger.records),[ledger.records]),capturedValues=useMemo(()=>new Map(archive?.displayValues.map(value=>[value.id,value])??[]),[archive]);
  const {transactions,representedSources,publicRecords}=useMemo(()=>{
    const representedSources=new Set<PublicSource>();let transactions=0,publicRecords=ledger.records.length;
    for(const record of ledger.records)representedSources.add(record.source);
    for(const {record,proofGraphRecord} of paymentGroups){
      if(['transactions','transfers'].includes(activityCategory(record)))transactions++;
      if(proofGraphRecord)publicRecords--;
    }
    return {transactions,representedSources,publicRecords};
  },[ledger.records,paymentGroups]);
  // Coverage counts represented feeds, not whether their latest pagination
  // finished. A partial refresh cannot erase a feed's already retained rows.
  const coveredSources=PUBLIC_SOURCES.filter(source=>representedSources.has(source)||ledger.sources[source]?.complete).length;
  return <div className="public-ledger-page"><a className="public-ledger-skip" href="#ledger-main">Skip to public ledger</a><header className="public-ledger-header"><a className="public-ledger-brand" href="/" aria-label="Bankeiz home"><BankMark/></a><span>Public Ledger</span><PublicNavigation current="/ledger/" omitCurrent/></header>
    <main id="ledger-main"><section className="public-ledger-hero"><h1>History. In the open.</h1><p>Inspect transactions, ownership changes, and the proofs they carry.</p></section>
      <section className="public-ledger-summary" aria-label="Loaded public records"><div><span>Public records</span><strong>{publicRecords?publicRecords.toLocaleString(initialFormat?.locale):'—'}</strong></div><div><span>Transactions &amp; transfers</span><strong>{ledger.records.length?transactions.toLocaleString(initialFormat?.locale):'—'}</strong></div><div title="Public feeds represented in retained records or successfully read. Earlier history and current refresh progress are separate."><span>Source coverage</span><strong>{coveredSources} <small>/ {PUBLIC_SOURCES.length}</small></strong></div><div className="public-ledger-observation"><span className={`public-ledger-status ${live?'is-live':''}`}><i/>{live?'Public sources current':ledger.bootstrap?'Opening retained history':'Retained public history'}</span><p>{ledger.capturedAt&&!live?`Captured ${new Date(ledger.capturedAt).toLocaleDateString(initialFormat?.locale,initialFormat?{timeZone:initialFormat.timeZone}:undefined)}`:'Original proofs remain authoritative.'}</p></div></section>
      <div className="public-ledger-value-clock"><span>{archive?'Values in this saved Ledger':valueSource?`Valuation ☤KAI ${valueSource.evaluationPulse??valueSource.source.serverPulse}`:'Opening value sources…'}</span><a href="/learn/how-value-works/">Valuation rules<ArrowUpRight size={12}/></a></div>{archive&&<p className="public-ledger-captured" role="status"><span>Captured Ledger · {archive.records.length.toLocaleString(initialFormat?.locale)} sealed records</span><button onClick={()=>{setCaptured(null);setShown(60);}}>Return to live Ledger</button></p>}<LedgerProofControls initialHref={initialHref} ledger={{...ledger,valueSource,...archive?{displayValues:archive.displayValues}:{}}} onOpenArchive={review=>{setCaptured(review);setFilter('all');setSearch('');setShown(60);}}/><section className="public-ledger-workspace" aria-label="Public activity"><div ref={scrollAnchor} data-ledger-scroll-anchor aria-hidden="true"/><div className={'public-ledger-tools'+(scrollTools.away?' is-away':'')} onFocusCapture={scrollTools.reveal}><div className="public-ledger-toolbar"><nav aria-label="Activity type">{ACTIVITY_FILTERS.filter(value=>value!=='currencies'||hasCurrencies).map(value=><button key={value} aria-pressed={activeFilter===value} onClick={()=>{setFilter(value);setShown(60);}}>{value==='all'?'All activity':value[0].toUpperCase()+value.slice(1)}</button>)}</nav><button className="public-ledger-refresh" onClick={()=>void ledger.refresh()} disabled={!!archive||busy||ledger.bootstrap} aria-label="Refresh public activity" title="Refresh"><RefreshCw size={16} className={busy?'is-spinning':''}/></button></div><div className="public-ledger-search"><Search size={16}/><ClearableSearch aria-label="Search public activity" placeholder="Search activity, records or coordinates" value={search} onChange={value=>{setSearch(value);setShown(60);}}/><span>{records.length.toLocaleString(initialFormat?.locale)} {records.length===1?'record':'records'}</span></div></div>
        {carriedRecord&&records[0]?.record===carriedRecord&&<p className="body-copy small-copy">Showing the transaction carried by your receipt.</p>}<div className="public-ledger-table-heading" aria-hidden="true"><span>Activity</span><span>Source</span><span>Coordinate</span><span>Amount</span><span>Receipt</span></div><div className="public-ledger-records">{records.slice(0,shown).map(({record:primary,executionRecords,proofGraphRecord})=>{
          const record=proofGraphRecord&&selection?.key===proofGraphRecord.id?proofGraphRecord:primary;
          return <PublicRow selectedReceipt={record===carriedRecord?selectedReceipt??undefined:undefined} initialFormat={initialFormat} selected={selection?.key===record.source+':'+record.sourceId||executionRecords.some(row=>selection?.key===row.source+':'+row.sourceId)} executionRecords={executionRecords} key={record.id} record={record} valueSource={valueSource} relations={relations} capture={capturedValues.get(record.id)}/>;
        })}{!records.length&&<p className="public-ledger-empty">{search.trim()&&search!==selection?.search&&(selectedReceipt||ledger.records.length)?'No matching public records.':selection&&!selectedReceipt&&receiptLedgerSource(location.href)?receiptError?'Open this transaction’s receipt to inspect its carried record.':'Opening the selected transaction…':ledger.bootstrap?'Opening public history…':search?'No matching public records.':'Public activity is unavailable. Refresh to try again.'}</p>}</div>
        {(shown<records.length||!complete&&!archive)&&<button ref={moreButton} className="public-ledger-more" disabled={shown>=records.length&&busy} onClick={()=>shown<records.length?setShown(count=>count+60):void ledger.loadMore()}>{shown<records.length?'Show more activity':busy?'Reading sources…':'Read earlier history'}<ChevronDown size={15}/></button>}
      </section><p className="public-ledger-scope">This view brings together public source projections. A listed amount, record or receipt image is not an independently verified balance. Inspect the original proof for its supported claims.</p>
    </main><div className="public-ledger-footer"><ProfileFooter navigationLabel="Ledger footer" resource="conformance"/></div>
  </div>;
}
