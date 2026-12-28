import {readPublicCurrencyActivity} from '../../receiz/currency-ledger-view';
import {ledgerCurrencyListing,ledgerCurrencyTransfer,ledgerRelatedCurrencyArtwork,currencyName} from '../../receiz/ledger-currency';
import {CurrencyMarketDetails,NeuronMarketChart} from '../market/CurrencyMarketDetails';
import {LedgerCurrencyArtwork,LedgerCurrencyDetails,TransferDetails} from './LedgerCurrency';
import type {HeldLedgerOriginalReader} from '../../receiz/held-ledger-original';
import {ledgerShareCertificate} from '../../receiz/ledger-share-certificate';
import {CopyFeedbackIcon,useCopyFeedback} from '../../components/CopyFeedback';
import {ledgerRecordTitle,ledgerPaymentRole} from '../../receiz/ledger-payment-records';
import {RECEIZ_VERSION} from '../../receiz/client';
import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {ArrowUpRight,Download,FileText,Link2} from 'lucide-react';
import type {PublicRecord} from '../../receiz/public-network';
import {ledgerInspectionDocument,ledgerRecordedTime,type LedgerField,type LedgerFields} from '../../receiz/ledger-inspection';
import {ledgerValueLabel,ledgerValueForRecord,type LedgerValueIndex,type LedgerValueDisplay} from '../../receiz/ledger-value';
import {receiptLink,openLedgerReceipt,localReceiptPath} from '../../receiz/ledger-receipts';
import {formatMoney,formatUnits} from '../../core/money';
import {LedgerValue} from './LedgerValue';
import {ledgerRelatedRecords,ledgerValuationContext,type indexLedgerRelations} from '../../receiz/ledger-economy';
import {ProofMedia} from '../media/ProofMedia';
import {ProofCaption} from '../media/ProofCaption';
import {publicAssetImagePreviewUrl,readPublicProofPresentation,safeReceizPublicUrl} from '../../receiz/public-market';
import {LedgerProofDetails} from './LedgerProofDetails';
import {LedgerFundingTrace} from './LedgerFundingTrace';
import {LedgerValueChange} from './LedgerValueChange';
import {LedgerAssetChart} from './LedgerAssetChart';
import {retainedProofInspection,subscribeProofInspections} from '../../receiz/proof-inspection';
import {ledgerInspectedProvenance} from '../../receiz/ledger-inspected-provenance';
import {ledgerFundingTrace} from '../../receiz/ledger-funding-trace';
import './ledger-inspector.css';
import {ledgerAssetTrade} from '../../receiz/ledger-asset-trade';
import {LedgerTradeDetails} from './LedgerTradeDetails';
import {downloadLedgerOriginal} from '../../receiz/ledger-offline-proof';
import {PublicOriginalPurchaseRequired} from '../../receiz/public-original';

const labels:Record<string,string>={kaiUpulse:'☤µKAI',upulse:'☤µKAI',pulse:'☤KAI',valuePulse:'Value at ☤KAI',amountPhiMicro:'Phi · exact micro-units',usdPerPhiMicrocents:'USD rate · exact microcents / Phi',amountUsdCents:'Recorded amount · cents',considerationUsdCents:'Consideration · cents',cardValueUsdCents:'Card value at transfer · cents',proofValueUsdCents:'Carried value · cents',settledUsdCents:'Reserve component · cents',phiUsdCents:'Settlement component · cents',prevHash:'Previous entry hash',entryHash:'Entry hash',proofBundle:'Proof evidence',proofCapsule:'Proof coordinate',seq:'Sequence',receiz:'Sealed moment',pv:'Intrinsic Phi',live:'Quoted Phi',originalUrl:'Original file',actorUserId:'Actor public identity',subjectUserId:'Subject public identity',sortKaiPulse:'Source valuation ☤KAI',marketAssetChart:'Carried market quote'};
export function ledgerFieldLabel(key:string){return labels[key]??key.replace(/([a-z\d])([A-Z])/g,'$1 $2').replace(/[_-]/g,' ').replace(/^./,c=>c.toUpperCase());}
function Field({value}:{value:LedgerField}){
 const [opened,setOpened]=useState(false);
 if(value!==null&&typeof value==='object')return <details className="ledger-field-object" onToggle={event=>{if(event.currentTarget.open)setOpened(true);}}><summary>{Array.isArray(value)?`${value.length} values`:'Inspect fields'}</summary>{opened&&<LedgerFieldsView fields={Array.isArray(value)?Object.fromEntries(value.map((v,i)=>[String(i+1),v])):value}/>}</details>;
 return <span>{String(value)}</span>;
}
export function LedgerFieldsView({fields}:{fields:LedgerFields}){
 return <dl className="ledger-field-tree">{Object.entries(fields).map(([key,value])=><div key={key}><dt>{ledgerFieldLabel(key)}</dt><dd><Field value={value}/></dd></div>)}</dl>;
}
function ExactRecordJson({value,initiallyExpanded=false}:{value:unknown;initiallyExpanded?:boolean}){
 const [opened,setOpened]=useState(initiallyExpanded),text=useMemo(()=>opened?JSON.stringify(value,null,2):'', [opened,value]);
 return <details className="ledger-exact-json" onToggle={event=>{if(event.currentTarget.open)setOpened(true);}}><summary>Exact selected record · JSON</summary>{opened&&<pre>{text}</pre>}</details>;
}

export function LedgerInspector({liveNeuron=false,sourceReader,record,value,currentValue,valuation,relations,valueSource=null,inApp=false,receiptMode=false,preparedReceipt,initiallyExpanded=false}:{liveNeuron?:boolean;sourceReader?:HeldLedgerOriginalReader;record:PublicRecord;value:LedgerValueDisplay;currentValue?:LedgerValueDisplay|null;valuation?:LedgerFields|null;relations?:ReturnType<typeof indexLedgerRelations>;valueSource?:LedgerValueIndex|null;inApp?:boolean;receiptMode?:boolean;preparedReceipt?:string|null;initiallyExpanded?:boolean}){
 const currency=readPublicCurrencyActivity(record.details?.currency),listing=ledgerCurrencyListing(record);
 const transfer=ledgerCurrencyTransfer(record,currency,relations),mark=transfer??currency;
 const exchange=currency&&(record.kind==='asset.buy-currency'||record.kind==='asset.sell-currency');
 const instrument=transfer??(exchange?{symbol:currency.symbol,name:currencyName(currency,ledgerRelatedCurrencyArtwork(currency,relations))}:null);
 const title=transfer?.title??ledgerRecordTitle(record),paymentRole=ledgerPaymentRole(record);
 const recordedAt=ledgerRecordedTime(record),scheduledFor=record.appointment?.scheduledFor;
 const {copied,confirm,clear}=useCopyFeedback(record.id);
 const [notice,setNotice]=useState(''),[connectionsOpen,setConnectionsOpen]=useState(initiallyExpanded),[shownRelated,setShownRelated]=useState(20);
 const [downloading,setDownloading]=useState(false),downloadEpoch=useRef(0),downloadPending=useRef(false);
 useEffect(()=>{downloadEpoch.current++;downloadPending.current=false;setDownloading(false);setNotice('');return()=>{downloadEpoch.current++;};},[record.id,record.evidence.artifactDigest,sourceReader]);
 const originalInspection=useSyncExternalStore(subscribeProofInspections,()=>retainedProofInspection(record.evidence.artifactDigest),()=>null);
 const receiptRecord=useMemo(()=>originalInspection&&(originalInspection.report.proofHistory||originalInspection.report.causalLineage)?{...record,details:{...record.details,...(originalInspection.report.proofHistory?{proofHistory:originalInspection.report.proofHistory as unknown as LedgerFields,proofHistoryArtifactDigest:originalInspection.report.artifactSha256}:{}),...(originalInspection.report.causalLineage?{causalLineage:originalInspection.report.causalLineage as unknown as LedgerFields}:{})}}:record,[record,originalInspection]);
 const document=useMemo(()=>({...ledgerInspectionDocument(receiptRecord,value),valuation:valuation??null,fundingTrace:ledgerInspectedProvenance(record,originalInspection?.report)??ledgerFundingTrace(record)}),[record,receiptRecord,value,valuation,originalInspection]);
 const exactJson=()=>JSON.stringify(document,null,2),link=useMemo(()=>receiptMode?null:receiptRecord===record&&preparedReceipt!==undefined?preparedReceipt:receiptLink(receiptRecord,value,valuation),[receiptMode,receiptRecord,record,preparedReceipt,value,valuation]);
 const related=useMemo(()=>relations?ledgerRelatedRecords(record,relations):[],[record,relations]);
 const details=document.details,original=typeof details.originalUrl==='string'?details.originalUrl:null,reading=typeof details.readingUrl==='string'?details.readingUrl:null;
 const carriedAsset=record.source==='proofs'?readPublicProofPresentation(details.publicAsset):null;
 const imageProof=carriedAsset&&carriedAsset.id===record.sourceId&&carriedAsset.originalUrl===original
   &&carriedAsset.originalDigest===record.evidence.artifactDigest?carriedAsset:undefined;
 const renderImageProof=record.source==='proofs'?()=> <LedgerProofDetails record={record} sourceReader={sourceReader}/>:undefined;
 const participants=Object.fromEntries(Object.entries(details).filter(([key])=>['actor','subject','sender','recipient','fromActor','toActor','owner','previousOwner','newOwner','creator','actorUserId','subjectUserId'].includes(key)));
 const context=Object.fromEntries(Object.entries(details).filter(([key])=>!Object.hasOwn(participants,key)&&key!=='originalUrl'&&key!=='proofBundle'&&key!=='publicNote'&&key!=='causalLineage'));
 const copy=async()=>{try{await navigator.clipboard.writeText(exactJson());confirm();setNotice('');}catch{clear();setNotice('Open Exact selected record · JSON to copy these display details.');}};
 const download=async()=>{if(downloadPending.current)return;downloadPending.current=true;const epoch=downloadEpoch.current;setDownloading(true);setNotice('');try{const file=await downloadLedgerOriginal(record,originalInspection?.report,undefined,sourceReader);if(epoch!==downloadEpoch.current)return;const url=URL.createObjectURL(file),a=globalThis.document.createElement('a');a.href=url;a.download=file.name;globalThis.document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice('Retained Original downloaded with its existing evidence.');}catch(cause){if(epoch===downloadEpoch.current)setNotice(cause instanceof PublicOriginalPurchaseRequired?cause.message:cause instanceof Error&&cause.message==='ORIGINAL_NOT_SUPPLIED'?'The exact transaction proof is not attached to this record. No incomplete proof was downloaded.':'The original proof could not be downloaded. No display record was substituted.');}finally{if(epoch===downloadEpoch.current){downloadPending.current=false;setDownloading(false);}}};
 const fields=<div className="ledger-inspector-grid"><section><h4>The record</h4><LedgerFieldsView fields={{reference:record.sourceId,activity:record.kind,source:record.source,...(recordedAt?{recordedAt}:{}),...(scheduledFor?{scheduledFor}:{}),...(record.pulse?{pulse:record.pulse}:{}),...(record.kaiUpulse?{kaiUpulse:record.kaiUpulse}:{}),...(record.actor?{publicIdentity:record.actor}:{}),...(record.sender?{from:record.sender}:{}),...(record.recipient?{to:record.recipient}:{})}}/></section>
  {Object.keys(participants).length>0&&<section><h4>People &amp; ownership</h4><LedgerFieldsView fields={participants}/></section>}
  {Object.keys(document.valueOperands).length>0&&<section><h4>Value inputs</h4><LedgerFieldsView fields={document.valueOperands as LedgerFields}/></section>}
  {Object.keys(record.evidence).length>0&&<section><h4>Evidence &amp; continuity</h4><LedgerFieldsView fields={record.evidence}/></section>}
  {Object.keys(context).length>0&&<section><h4>Carried source details</h4><LedgerFieldsView fields={context}/></section>}</div>;
 return <section className="ledger-inspector" aria-label={`Record details: ${title}`}>
  <div className="ledger-inspector-heading"><div><span>{transfer?'Currency transfer':exchange?record.kind==='asset.buy-currency'?'Currency purchase':'Currency sale':listing?'Currency':record.source==='proofs'?'Proof object':'Activity record'}</span><h3>{instrument?instrument.name===instrument.symbol?instrument.symbol:instrument.name+" · "+instrument.symbol:title}</h3></div>{mark?<LedgerCurrencyArtwork currency={mark} item={transfer?.item} relations={relations}/>:<FileText size={18} strokeWidth={1.3}/>}</div>
  {record.detail&&record.detail!==record.title&&(record.source==='proofs'?<ProofCaption caption={record.detail}/>:<p className="ledger-inspector-description">{record.detail}</p>)}
  {!listing&&!currency&&!transfer&&<div className="ledger-inspector-values"><div><span>{paymentRole==='execution'?'Referenced transfer amount':value.basis==='unavailable'?'No amount carried':ledgerValueLabel(value)}</span><LedgerValue value={value} showPulse={false}/>{value.amountUsdCents!==null&&value.pulse&&<small>Value at ☤KAI {value.pulse}</small>}</div>{value.considerationUsdCents!==null&&<div><span>Consideration</span><strong>{formatMoney(value.considerationUsdCents)}</strong><small>Recorded payment, separate from asset value.</small></div>}{currentValue&&currentValue.amountUsdCents!==null&&<div><span>{currentValue.basis==='intrinsic-model'||currentValue.basis==='live-model'?'Current live value':'Latest source quote'}</span><LedgerValue value={currentValue}/><small>Separate from the value at this event.</small></div>}<LedgerValueChange value={value} currentValue={currentValue}/></div>}
  {ledgerShareCertificate(record)&&<section className="detail-list" aria-label="Certificate movement"><div><span>Shares {record.kind.endsWith('export')?'in certificate':'deposited'}</span><strong>{formatUnits(ledgerShareCertificate(record)!.shareQuantityMicro)}</strong></div><div><span>Share certificate</span><a className="source-link" href={'/shares/'+encodeURIComponent(ledgerShareCertificate(record)!.noteToken)+'/'}>Live value &amp; shares<ArrowUpRight size={14}/></a></div></section>}
  {transfer?<TransferDetails compareAt={receiptMode?null:record.kaiUpulse} transfer={transfer} currency={currency} value={value}/>:listing?<CurrencyMarketDetails liveNeuron={liveNeuron} assetId={listing.asset.id} currency={listing.currency} sealedAt={listing.item.sealedAt}/>:currency?<LedgerCurrencyDetails deferMarket={!!exchange} liveNeuron={liveNeuron} currency={currency} at={recordedAt} kind={record.kind}/>:liveNeuron&&record.source==='wallet'&&record.details?.ledgerEntryKind==='ai_credit_purchase'?<NeuronMarketChart/>:<LedgerAssetChart record={record} valueSource={valueSource}/>}
  <LedgerTradeDetails trade={ledgerAssetTrade(record)}/>
  {!receiptMode&&<LedgerFundingTrace record={record} relations={relations} initiallyExpanded={initiallyExpanded}/>}
  {typeof details.publicNote==='string'&&<section className="ledger-public-note"><h4>Payment memo</h4><p>{details.publicNote}</p></section>}
  {original&&record.evidence.artifactDigest&&safeReceizPublicUrl(original,"original")&&<ProofMedia key={[record.evidence.artifactDigest,original,reading??''].join(':')} imageProof={imageProof} renderImageProof={renderImageProof} publicImageUrl={imageProof?publicAssetImagePreviewUrl(imageProof):undefined} title={record.title} source={{kind:"public",url:original,digest:record.evidence.artifactDigest,...(reading?{postUrl:reading,hasLongForm:details.hasLongForm===true}:{})}}/>}
  {!listing&&!currency&&!transfer&&value.gap&&<p className="ledger-inspector-note">{value.gap}</p>}
  {instrument?<details className="ledger-technical"><summary>Record &amp; evidence</summary>{fields}</details>:fields}
  {related.length>0&&<details className="ledger-technical" onToggle={event=>setConnectionsOpen(event.currentTarget.open)}><summary>Connected records <span>{related.length}</span></summary><p>Exact shared references in the loaded history. Inspect each original to verify its claims.</p><div className="ledger-related-records">{connectionsOpen&&related.slice(0,shownRelated).map(({record:other,relation})=>{const receipt=receiptLink(other,ledgerValueForRecord(other,valueSource),ledgerValuationContext(other,valueSource));return receipt?<a key={other.id} href={localReceiptPath(receipt)} onClick={inApp?event=>openLedgerReceipt(event,receipt,{record:other,value:ledgerValueForRecord(other,valueSource),valuation:ledgerValuationContext(other,valueSource),valueSource,relations,sourceReader}):undefined}><span><small>{relation}</small><strong>{ledgerRecordTitle(other)}</strong><code>{other.sourceId}</code></span><ArrowUpRight size={14}/></a>:null;})}{connectionsOpen&&shownRelated<related.length&&<button className="ledger-related-more" onClick={()=>setShownRelated(count=>count+20)}>Show more connected records</button>}</div></details>}
  <details className="ledger-technical"><summary>Technical proof details <span>v{RECEIZ_VERSION}</span></summary><p>Exact source fields and display calculations. Hash references identify evidence; they do not replace verification of the enclosing original.</p><LedgerFieldsView fields={{sdk:RECEIZ_VERSION,authority:record.authority,amountUnit:'USD cents · integer',phiUnit:'Phi micro-units · 10⁻⁶ Phi',rateUnit:'USD microcents per Phi · 10⁻⁸ USD/Phi',eventCoordinatePrecision:record.kaiUpulse?'Exact carried micro-pulse':record.pulse?'Carried whole pulse':'Not supplied',...(document.valueOperands.amountPhiMicro&&document.valueOperands.usdPerPhiMicrocents?{quotedCentsNumerator:String(BigInt(document.valueOperands.amountPhiMicro)*BigInt(document.valueOperands.usdPerPhiMicrocents)),quotedCentsDenominator:'1000000000000',quoteFormula:'amountPhiMicro × usdPerPhiMicrocents / 10¹² = cents before rounding'}:{})}}/>{valuation&&<><h4>Valuation context</h4><LedgerFieldsView fields={valuation}/></>}<LedgerProofDetails key={record.id} record={record} sourceReader={sourceReader}/>{details.proofBundle&&<><h4>Exact carried proof fields</h4><LedgerFieldsView fields={{proofBundle:details.proofBundle}}/></>}<ExactRecordJson value={document} initiallyExpanded={initiallyExpanded}/></details>
  <div className="ledger-inspector-links">{!receiptMode&&link&&<a href={localReceiptPath(link)} onClick={inApp?event=>openLedgerReceipt(event,link,{record,value,valuation,valueSource,relations,sourceReader}):undefined} aria-label="Open full receipt"><Link2 size={14}/>Receipt<ArrowUpRight size={13}/></a>}{record.sourceUrl&&<a href={record.sourceUrl} target="_blank" rel="noreferrer" aria-label="Open original source">Original source<ArrowUpRight size={14}/></a>}{original&&<a href={original} target="_blank" rel="noreferrer">Original file<ArrowUpRight size={14}/></a>}<a href="/learn/how-value-works/">Valuation rules<ArrowUpRight size={13}/></a><button onClick={()=>void copy()} aria-label={copied?'Record details copied':'Copy record details'} title="Copy details"><CopyFeedbackIcon copied={copied} size={14}/></button><button disabled={downloading} onClick={()=>void download()} aria-label="Download original proof" title="Download original proof"><Download size={14}/></button></div>
  <p className="ledger-inspector-note">{record.authority==='account-source-projection'?'Selected account record.':'Public source projection.'} The original proof determines which claims can be independently verified. This record does not establish an available balance.</p><p className="ledger-inspector-status" role="status">{notice}</p>
 </section>;
}
