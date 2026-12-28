import {validNeuronQuantity} from './twin-credit-funding';
import {readPublicCurrencyActivity} from './currency-ledger-view';
import {readLedgerShareCertificate,isCertificateMovement} from './ledger-share-certificate';
import {readLedgerFundingContext} from './ledger-funding-context';
import type {PublicRecord} from './public-network';
import type {LedgerValueDisplay} from './ledger-value';
import {readLedgerValueOperands} from './ledger-value';
import {readPublicProofPresentation,safeReceizPublicUrl} from './public-market';
import {DEFAULT_ISSUANCE_POLICY} from './canonical-market-issuance';
import {publicSportsHistoryObservation} from './market-projection/sports-observations';
import {marketPulseAtOrAfterTime} from './market-projection/sealed-copies';
import {ledgerProofHistoryFields} from './ledger-proof-history';
import {ledgerCausalLineageFields,ledgerFundingOriginFields} from './ledger-funding-trace';
import {readLedgerCopyValuation} from './ledger-card-copy';
import {readWalletFundingAttribution,readWalletFundingLinks} from './ledger-wallet-fifo';
import {readWalletFundingHistory} from './ledger-funding-history';
import {readWalletProofCohorts} from './ledger-wallet-cohorts';
import {readLedgerAssetTrade,ledgerAssetTradeSide} from './ledger-asset-trade';
import {marketUPulseTime} from './market-projection/coordinates';

export type LedgerField = string | number | boolean | LedgerFields | LedgerField[];
export interface LedgerFields { [key:string]:LedgerField; }
// Display only. These dates never populate event pulses or order causal steps.
export function graphDisplayTime(record:PublicRecord):number {
 if(record.source!=='graph')return NaN;
 if(record.time)return Date.parse(record.time);
 const coordinate=record.kaiUpulse??(record.pulse&&/^\d{1,10}$/.test(record.pulse)?record.pulse+'000000':null);
 if(coordinate&&/^\d{1,16}$/.test(coordinate)){
   const at=marketUPulseTime(coordinate);
   if(at<=8.64e15)return at;
 }
 const at=record.kind==='card-pack'?record.details?.packRecordedAt??record.details?.cardIssuedAt:record.kind==='sports-event'?record.details?.scoreObservedAt:null;
 return typeof at==='number'&&Number.isSafeInteger(at)&&at>=0&&at<=8.64e15?at:NaN;
}
/** Calendar scheduling actions can carry a slot in their occurrence field. The
 * displayed recording date follows the admitted action's existing coordinate. */
export function ledgerRecordedTime(record: PublicRecord): string | null {
 if(record.source==='graph'){
   if(record.time)return record.time;
   // An issuance or snapshot label is never the transaction's recorded time.
   if(!record.kaiUpulse&&!record.pulse)return null;
   const at=graphDisplayTime(record);
   return Number.isFinite(at)?new Date(at).toISOString():null;
 }
 if (record.source !== 'actions' || !record.kind.startsWith('calendar.event.')) return record.time;
 const legacyCreation = /^calendar\.event\.(manual|message|embed|system)\.created$/.test(record.kind);
 if (!legacyCreation && !record.appointment && record.kind !== 'calendar.event.owner.created') return record.time;
 const coordinate = record.kaiUpulse ?? (record.pulse && record.pulse !== '0' ? `${record.pulse}000000` : record.pulse);
 if (coordinate && /^(0|[1-9]\d{0,29})$/.test(coordinate)) {
  const time = marketUPulseTime(coordinate);
  if (time <= 8.64e15) return new Date(time).toISOString();
 }
 return legacyCreation ? record.appointment?.createdAt ?? null : record.time;
}
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const primitive=(value:unknown):string|number|boolean|undefined=>typeof value==='string'&&value.length>0&&value.length<=4096?value:typeof value==='number'&&Number.isFinite(value)?value:typeof value==='boolean'?value:undefined;
function select(raw:unknown,keys:readonly string[]):LedgerFields {
 const result:LedgerFields={},source=object(raw);
 for(const key of keys){const value=primitive(source[key]);if(value!==undefined)result[key]=value;}
 return result;
}
function identity(raw:unknown):LedgerFields {
 const result=select(raw,['username','displayName','createdAt','kaiSignature','pulse','chakraDay']),source=object(raw);
 for(const key of ['userId','phiKey'])if(typeof source[key]==='string'&&/^[1-9A-HJ-NP-Za-km-z]{26,36}$/.test(source[key]))result[key]=source[key];
 return result;
}
/** Selected public evidence only. Never retain arbitrary metadata or custody payloads. */
export function readLedgerDetails(raw:unknown):LedgerFields {
 const source=object(raw),result=select(source,['sourceObservedAt','seq','actionScope','chakraDay','objectId','objectLabel','assetId','marketItemId','collectibleId','receizId','claimHash','noteId','sortKaiPulse','sortOrdinal','transactionLinkKind','fundingTransferId','ledgerEntryKind','reserveCreditKind']);
 if(typeof source.packRecordedAt==='number'&&Number.isSafeInteger(source.packRecordedAt)&&source.packRecordedAt>0&&source.packRecordedAt<=8.64e15)result.packRecordedAt=source.packRecordedAt;
 else if(typeof source.cardIssuedAt==='number')result.cardIssuedAt=source.cardIssuedAt;
 if(typeof source.scoreObservedAt==='number')result.scoreObservedAt=source.scoreObservedAt;
 if(result.ledgerEntryKind==='ai_credit_purchase'){
   const q=object(source.neuronPurchase);
   if(typeof q.credits==='string'&&typeof q.amountUsdCents==='string'&&typeof q.neuronPriceMicros==='number'&&
     (source.amountUsdCents===undefined||String(source.amountUsdCents)===q.amountUsdCents)&&
     (q.neuronPulse===undefined?q.neuronPriceMicros===10000&&q.credits===q.amountUsdCents&&/^[1-9]\d{0,5}$/.test(q.credits)
      :typeof q.neuronPulse==='number'&&validNeuronQuantity({credits:q.credits,amountUsdCents:q.amountUsdCents,neuronPriceMicros:q.neuronPriceMicros,neuronPulse:q.neuronPulse})))
       result.neuronPurchase=select(q,['credits','amountUsdCents','neuronPriceMicros','neuronPulse']);
 }
 const currency=readPublicCurrencyActivity(source.currency);if(currency)result.currency=currency;
 const certificate=readLedgerShareCertificate(source.certificate??(isCertificateMovement(String(source.actionKind??source.kind))?source.payload:null));if(certificate)result.certificate=certificate as unknown as LedgerFields;
 const tradeSide=ledgerAssetTradeSide({kind:String(source.actionKind??source.kind??''),details:result}),metadata=object(source.metadata);
 const assetTrade=readLedgerAssetTrade(source.assetTrade??(/^market\.share\.(buy|sell)$/.test(String(source.actionKind??source.kind))?source.payload:tradeSide?{...metadata,side:metadata.side??tradeSide}:null));
 if(assetTrade)result.assetTrade=assetTrade as unknown as LedgerFields;
 if(typeof source.proofHistoryArtifactDigest==='string'&&/^[a-f0-9]{64}$/.test(source.proofHistoryArtifactDigest))result.proofHistoryArtifactDigest=source.proofHistoryArtifactDigest;
 const proofHistory=ledgerProofHistoryFields(source);if(proofHistory)result.proofHistory=proofHistory;
 const causalLineage=ledgerCausalLineageFields(source);if(causalLineage)result.causalLineage=causalLineage;
 const fundingOrigin=ledgerFundingOriginFields(source);if(fundingOrigin)result.fundingOrigin=fundingOrigin;
 const noteReceipt=select(source.noteReceipt,['schema','sourceDigest','issuerKeyId','receiverKeyId','noteId','operationId','rail','amountPhiMicro','amountUsdCents','usdPerPhiMicrocents','fundedAtKai','acceptedAtKai','debitLedgerId','creditLedgerId','redemptionDigest','terminalSourceSha256','privateAccountSnapshotSha256']);
 if(Object.keys(noteReceipt).length){
  const parts=object(object(source.noteReceipt).fundingParts),fundingParts:LedgerFields={};
  for(const rail of ['reserve','settlement']){const part=select(parts[rail],['amountUsdCents','amountPhiMicro']);if(Object.keys(part).length)fundingParts[rail]=part;}
  if(Object.keys(fundingParts).length)noteReceipt.fundingParts=fundingParts;
  result.noteReceipt=noteReceipt;
 }
 const context=readLedgerFundingContext(source.fundingContext);if(context)result.fundingContext=context as unknown as LedgerFields;
 const attribution=readWalletFundingAttribution(source.fundingAttribution);if(attribution)result.fundingAttribution=attribution as unknown as LedgerFields;
 const history=readWalletFundingHistory(source.fundingHistory,attribution);if(history)result.fundingHistory=history as unknown as LedgerFields[];
 const links=readWalletFundingLinks(source.fundingLinks);if(links)result.fundingLinks=links as unknown as LedgerFields[];
 const cohorts=readWalletProofCohorts(source.fundingCohorts);if(cohorts)result.fundingCohorts=cohorts as unknown as LedgerFields[];
 if(typeof source.publicNote==='string'&&source.publicNote.length<=280&&source.publicNote.trim())result.publicNote=source.publicNote;
 for(const key of ['actorUserId','subjectUserId'])if(typeof source[key]==='string'&&/^[1-9A-HJ-NP-Za-km-z]{26,36}$/.test(source[key]))result[key]=source[key];
 for(const key of ['actorKaiSignature','subjectKaiSignature','actorCreatedAt','subjectCreatedAt','actorPulse','subjectPulse','actorChakraDay','subjectChakraDay']){const value=primitive(source[key]);if(value!==undefined)result[key]=value;}
 for(const key of ['actor','subject','sender','recipient','fromActor','toActor','owner','previousOwner','newOwner','creator']){
  const value=identity(source[key]);if(Object.keys(value).length)result[key]=value;
 }
 const bundle=object(source.proofBundle),proof=select(bundle,['capsuleHash','bundleHash','claimHash','artifactDigest','verificationVersion','verifiedAtPulse','verifier','zkPoseidonHash','groth16ProofDigest']);
 // These are public proof fields, never arbitrary metadata or custody data.
 if(typeof bundle.groth16Proof==='string'&&bundle.groth16Proof.length<=65536&&bundle.groth16Proof.startsWith('g16:'))proof.groth16Proof=bundle.groth16Proof;
 const verifierUrl=typeof bundle.verifierUrl==='string'?bundle.verifierUrl:null;
 if(verifierUrl&&verifierUrl.length<=8192){try{const url=new URL(verifierUrl);if(url.origin==='https://receiz.com'&&!url.username&&!url.password&&!url.hash&&(/^\/[tv]\//.test(url.pathname)||/^\/verify\/?$/.test(url.pathname)&&!url.search)&&[...url.searchParams.keys()].every(key=>['a','ms','c','p','tz','r'].includes(key)))proof.verifierUrl=verifierUrl;}catch{/* Unsupported locator. */}}
 const hints=select(bundle.proofHints,['source','eventId','eventKind','createdAt']);if(Object.keys(hints).length)proof.proofHints=hints;
 const capsule=select(bundle.proofCapsule,['v','upulse','pulse','chakraDay','kaiKlok','kaiSignature','phiKey','verifierSlug']);
 if(Object.keys(capsule).length)proof.proofCapsule=capsule;
 if(Object.keys(proof).length)result.proofBundle=proof;
 const valueReceipt=select(source.valueReceipt,['settledUsdCents','phiUsdCents','fundingSource','fundingRule','certificateSharesMicro']);if(Object.keys(valueReceipt).length)result.valueReceipt=valueReceipt;
 const moment=select(source.receiz,['ts','slug','code','pulse','ms','anchorId']);if(Object.keys(moment).length)result.receiz=moment;
 const chart=select(source.marketAssetChart,['live','pv','premiumX','momentX','usdPerPhi','changePct','liveValueLabel','sourceValueLabel']);
 const points=object(source.marketAssetChart).chart;
 if(Array.isArray(points)&&points.length<=512&&points.every(point=>typeof point==='number'&&Number.isFinite(point)))chart.chart=points;
 if(Object.keys(chart).length)result.marketAssetChart=chart;
 const original=safeReceizPublicUrl(source.originalUrl,'original');if(original)result.originalUrl=original;
 const reading=safeReceizPublicUrl(source.readingUrl,'proof');if(reading){result.readingUrl=reading;if(typeof source.hasLongForm==='boolean')result.hasLongForm=source.hasLongForm;}
 const publicAsset=readPublicProofPresentation(source.publicAsset);
 if(publicAsset&&publicAsset.id===result.marketItemId&&publicAsset.assetId===result.assetId&&publicAsset.originalUrl===original)result.publicAsset=publicAsset as unknown as LedgerFields;
 return result;
}
export function readLedgerValuationTrace(raw:unknown):LedgerFields|null {
 const source=object(raw),result=select(source,['sdk','calculationKind','cardValueUsdCents','projectionDigest','projectionObservedAt','projectionPulse','valuationRow','source','sourceValueUsd','evaluationPulse','intrinsicFunction','quoteFunction','rounding']);
 // Keep the carried calculation version for all supported SDK generations.
 if(typeof source.sdk!=='string'||!/^(?:129|130|131|132)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(source.sdk)||!Object.keys(result).length)return null;
 if(source.calculationKind==='native-copy-valuation-projection'&&typeof source.projectionPulse==='number'&&Number.isSafeInteger(source.projectionPulse)&&source.projectionPulse>=0&&source.projectionPulse<=1e10){
  const copy=readLedgerCopyValuation(source.sealedCopy,source.projectionPulse);
  if(copy&&copy.issue===source.issuePulse&&copy.copy.valuationPulse===source.observationPulse){Object.assign(result,select(source,['issuePulse','observationPulse','valuationFunction','meaning']));result.sealedCopy=JSON.parse(JSON.stringify(copy.copy)) as LedgerFields;}
 }
 if(source.calculationKind==='native-card-history-projection'){
  const observation=publicSportsHistoryObservation(source.observation),sealedAt=source.sealedAt,birth=source.birthUsdValue;
  if(observation?.scope==='single-copy'&&observation.model&&observation.collectibleId===source.collectibleId&&observation.claimHash===source.claimHash&&typeof sealedAt==='string'&&Number.isFinite(Date.parse(sealedAt))&&Date.parse(sealedAt)<=Date.parse(observation.at)&&typeof birth==='number'&&Number.isFinite(birth)&&birth>=0&&birth<=1e13){
   try{if(marketPulseAtOrAfterTime(sealedAt)===source.issuePulse&&marketPulseAtOrAfterTime(observation.at)===source.observationPulse){
    Object.assign(result,select(source,['collectibleId','claimHash','sealedAt','birthUsdValue','issuePulse','observationPulse','valuationFunction','meaning']));
    result.observation=JSON.parse(JSON.stringify(observation)) as LedgerFields;
   }}catch{/* Unsupported temporal bounds cannot supply model operands. */}
  }
 }
 const seed=select(source.seed,['kind','claimPulse','beat','stepIndex','frequencyHz','creatorVerified','chakraDay','kaiSignature','userPhiKey']);if(Object.keys(seed).length)result.seed=seed;
 const quote=select(source.quote,['referenceUsd','currentStreakDays','lifetimeUsdSoFar','plannedHoldBeats']);if(Object.keys(quote).length)result.quote=quote;
 // The display model is version-pinned, so a transported policy must exactly
 // match the public implementation before it is included in its trace.
 if(JSON.stringify(source.policy)===JSON.stringify(DEFAULT_ISSUANCE_POLICY))result.policy=JSON.parse(JSON.stringify(DEFAULT_ISSUANCE_POLICY)) as LedgerFields;
 return result;
}
export function ledgerInspectionDocument(record:PublicRecord,value:LedgerValueDisplay) {
 return {schema:'bankeiz.ledger-inspection.v1',authority:record.authority,id:record.sourceId,source:record.source,kind:record.kind,title:record.title,detail:record.detail,time:record.time,pulse:record.pulse,kaiUpulse:record.kaiUpulse,actor:record.actor,sender:record.sender??null,recipient:record.recipient??null,amountUsdCents:record.amountUsdCents,value,valueOperands:readLedgerValueOperands(record.valueOperands),evidence:record.evidence,details:readLedgerDetails(record.details),sourceUrl:record.sourceUrl};
}
