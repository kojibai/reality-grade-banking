import {inspectNeuronTradeQuote,type NeuronTradeQuote} from '../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import {inspectPlacementAction,placementRequestMaximumHold,type PlacementAction} from './native-service-placement';
import {nativeCurrencyLaunch,inspectNativeCurrencyPolicy,inspectNativeCurrencyManagement,type NativeCurrencyManagement,nativeCurrencyFields,type NativeCurrencyPolicy,type NativeCurrencyState} from '../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import {parseImportedProofSourceReference,type ImportedProofSourceReference} from '../../native/receiz/app/lib/profile/showcase/importedSourceReference';
import {inspectNativeAssetBacking,inspectNativeAssetFundingComponents,type NativeAssetFundingComponent} from './native-asset-backing';
export {inspectNativeAssetFundingComponents} from './native-asset-backing';
import {canonicalizeReceizV122} from '@receiz/sdk';
import {receizBase64UrlEncode,receizBase64UrlDecode} from '@receiz/sdk';
export const ASSET_DOMAIN='receiz.bank.native-asset.root-signature.v1';
export type NativeAssetDefinition=Readonly<{name:string;symbol:string;units:string;description:string;linkedProofDigest:string|null}>;
export type NativeAssetInput=
 |Readonly<{kind:'fund-asset';fundingRule:'reserve-first-then-settlement';amountUsdCents:string;definition:NativeAssetDefinition;authoredSource?:ImportedProofSourceReference}>
 |Readonly<{kind:'fund-asset';rail:'reserve'|'settlement';amountUsdCents:string;definition:NativeAssetDefinition;authoredSource?:ImportedProofSourceReference}>
 |Readonly<{kind:'issue-currency';definition:NativeAssetDefinition;policy:NativeCurrencyPolicy;authoredSource:ImportedProofSourceReference}>
 |Readonly<({assetDigest:string}|{assetId:string})&{kind:'buy-currency';twin?:true;quantityMicro:string}>
 |Readonly<{kind:'book-currency-service';assetDigest:string;placement:PlacementAction}>
 |Readonly<{kind:'manage-currency';assetDigest:string;changes:NativeCurrencyManagement}>
 |Readonly<{kind:'issue-currency-note';assetDigest:string;quantityMicro:string;claimCommitment:string;recipient:string|null;artworkSha256:string|null}>
 |Readonly<{kind:'redeem-currency-note';assetId:string;quantityMicro:string;claimSecret:string}>
 |Readonly<({assetDigest:string}|{assetId:string})&{kind:'send-ownership';prepaidMicro?:string;quantityMicro:string;recipient:string}>
 |Readonly<({assetDigest:string}|{assetId:string})&{kind:'buy-shares';quantityMicro:string;rail:'reserve'|'settlement'}>
 |Readonly<({assetDigest:string}|{assetId:string})&{kind:'sell-share';prepaidMicro?:string;twin?:true;quantityMicro:string;rail:'reserve'|'settlement';buyer:'bank'|'market'|'currency-pool'}>
 |Readonly<{kind:'exchange';assetDigest:string;amountUsdCents:string;rail:'reserve'|'settlement'}>
 |Readonly<{kind:'redeem-asset';assetDigest:string}>;
export type NativeAssetRequest=NativeAssetInput&Readonly<{schema:'bankeiz.operation-request.v1';applicationId:string;requestId:string;actorReceizId:string}>;
export type NativeAssetTerms=Readonly<{neuronQuote?:NeuronTradeQuote;debitUsdCents:string;debitPhiMicro:string;creditUsdCents:string;creditPhiMicro:string;feeUsdCents:string;quantityMicro:string;assetDigest:string|null;recipient:string|null;expiresAtKaiUPulse:number;fundingComponents?:readonly NativeAssetFundingComponent[];payoutComponents?:readonly NativeAssetFundingComponent[]}>;
export type NativeAssetReview=Readonly<{schema:'receiz.bank.native-asset-review.v1';request:NativeAssetRequest;keyId:string;planDigest:string;terms:NativeAssetTerms}>;
export type NativeAssetPrepared=NativeAssetReview&Readonly<{ticket:string;challengeB64Url:string}>;
export type NativeAssetReceipt=Readonly<{schema:'receiz.bank.native-asset-receipt.v1';domain:typeof ASSET_DOMAIN;issuerRootKid:string;review:NativeAssetReview;transactionId:string;kaiUPulse:string;issuedAtKaiUPulse:string;nativeAssetSourceSha256:string;actorAfter:Readonly<{balancePhiMicro:string;reserveUsdCents:string;reserveBackingPhiMicro:string}>;assetAfter:Readonly<{id:string;sourceSha256:string;supplyMicro:string;ownerQuantityMicro:string;backingRail:'reserve'|'settlement'|'composite';backingComponents?:readonly NativeAssetFundingComponent[];currency?:NativeCurrencyState;backingPhiMicro:string;backingUsdCents:string;status:'active'|'redeemed'}>;rootSignature:Readonly<{kid:string;alg:'Ed25519';sig:string}>}>;
export type NativeAssetRefusal=Readonly<{schema:'receiz.bank.native-asset-refusal.v1';domain:typeof ASSET_DOMAIN;issuerRootKid:string;review:NativeAssetReview;reasonCode:'EXPIRED';kaiUPulse:string;rootSignature:Readonly<{kid:string;alg:'Ed25519';sig:string}>}>;
export const assetSame=(a:unknown,b:unknown)=>canonicalizeReceizV122(a)===canonicalizeReceizV122(b);
export const assetHex=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/u.test(v);
const integer=(v:unknown,positive=false):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]{0,39})$/u.test(v)&&(!positive||v!=='0');
const text=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/u.test(v);
function record(v:unknown,keys:readonly string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k)))throw Error('BANK_ASSET_CLOSED_SOURCE_INVALID');return v as Record<string,unknown>;}
export function nativeAssetSupplyMicro(units:unknown):string{
 if(typeof units!=='string'||!/^\d{1,30}(\.\d{1,6})?$/u.test(units))throw Error('BANK_ASSET_SUPPLY_INVALID');const [whole,fraction='']=units.split('.'),supply=BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,'0'));if(supply===0n)throw Error('BANK_ASSET_SUPPLY_INVALID');return supply.toString();
}
export function inspectNativeAssetDefinition(input:unknown):NativeAssetDefinition{
 const d=record(input,['name','symbol','units','description','linkedProofDigest']);
 if(!text(d.name,80)||d.name.trim()!==d.name||typeof d.symbol!=='string'||! /^[A-Z][A-Z0-9]{1,7}$/u.test(d.symbol)||typeof d.description!=='string'||d.description.length>2000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(d.description)||d.linkedProofDigest!==null&&!assetHex(d.linkedProofDigest))throw Error('BANK_ASSET_DEFINITION_INVALID');nativeAssetSupplyMicro(d.units);return structuredClone(d) as NativeAssetDefinition;
}
export function inspectNativeAssetRequest(input:unknown):NativeAssetRequest{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('BANK_ASSET_REQUEST_INVALID');const v=input as Record<string,unknown>;
 const fields:Record<string,readonly string[]>={'fund-asset':[Object.hasOwn(v,'fundingRule')?'fundingRule':'rail','amountUsdCents','definition',...(Object.hasOwn(v,'authoredSource')?['authoredSource']:[])],'issue-currency':['definition','policy','authoredSource'],'buy-currency':[...(Object.hasOwn(v,'twin')?['twin']:[]),Object.hasOwn(v,'assetId')?'assetId':'assetDigest','quantityMicro'],'book-currency-service':['assetDigest','placement'],'manage-currency':['assetDigest','changes'],'issue-currency-note':['assetDigest','quantityMicro','claimCommitment','recipient','artworkSha256'],'redeem-currency-note':['assetId','quantityMicro','claimSecret'],'send-ownership':[...(Object.hasOwn(v,'prepaidMicro')?['prepaidMicro']:[]),Object.hasOwn(v,'assetId')?'assetId':'assetDigest','quantityMicro','recipient'],'buy-shares':[Object.hasOwn(v,'assetId')?'assetId':'assetDigest','quantityMicro','rail'],'sell-share':[...(Object.hasOwn(v,'prepaidMicro')?['prepaidMicro']:[]),...(Object.hasOwn(v,'twin')?['twin']:[]),Object.hasOwn(v,'assetId')?'assetId':'assetDigest','quantityMicro','rail','buyer'],exchange:['assetDigest','amountUsdCents','rail'],'redeem-asset':['assetDigest']};
 if(typeof v.kind!=='string'||!Object.hasOwn(fields,v.kind))throw Error('BANK_ASSET_REQUEST_INVALID');record(v,['schema','applicationId','requestId','actorReceizId','kind',...fields[v.kind]]);
 if(v.schema!=='bankeiz.operation-request.v1'||typeof v.applicationId!=='string'||!/^rc_[A-Za-z0-9_-]{1,128}$/u.test(v.applicationId)||typeof v.requestId!=='string'||!/^[A-Za-z0-9._:-]{8,120}$/u.test(v.requestId)||!text(v.actorReceizId,160)||! /^[A-Za-z0-9_@.-]+$/u.test(v.actorReceizId))throw Error('BANK_ASSET_REQUEST_INVALID');
 if('fundingRule'in v&&v.fundingRule!=='reserve-first-then-settlement'||'rail'in v&&!['reserve','settlement'].includes(String(v.rail))||'assetDigest'in v&&!assetHex(v.assetDigest)||'assetId'in v&&!assetHex(v.assetId)||'quantityMicro'in v&&!integer(v.quantityMicro,true)||'amountUsdCents'in v&&!integer(v.amountUsdCents,true)||'recipient'in v&&!(v.kind==='issue-currency-note'&&v.recipient===null)&&(!text(v.recipient,160)||! /^[A-Za-z0-9_@.-]+$/u.test(v.recipient))||'buyer'in v&&!['bank','market','currency-pool'].includes(String(v.buyer)))throw Error('BANK_ASSET_REQUEST_INVALID');
 if('prepaidMicro'in v&&(!assetHex(v.assetId)||'twin'in v||!integer(v.prepaidMicro,true)||
   BigInt(v.prepaidMicro as string)%1000000n!==0n||BigInt(v.prepaidMicro as string)>BigInt(v.quantityMicro as string)||
   v.kind==='sell-share'&&v.buyer!=='currency-pool'))throw Error('BANK_ASSET_REQUEST_INVALID');
 if('twin' in v && (v.twin!==true||!assetHex(v.assetId)||v.kind==='sell-share'&&v.buyer!=='currency-pool'))throw Error('BANK_ASSET_REQUEST_INVALID');
 if(v.kind==='sell-share'&&v.buyer==='currency-pool'&&v.rail!=='reserve')throw Error('BANK_ASSET_REQUEST_INVALID');
 if(v.kind==='issue-currency')nativeCurrencyLaunch(inspectNativeCurrencyPolicy(v.policy),nativeAssetSupplyMicro((v.definition as NativeAssetDefinition | null)?.units));
 if(v.kind==='manage-currency')inspectNativeCurrencyManagement(v.changes);
 if(v.kind==='book-currency-service')inspectPlacementAction(v.placement);
 if(v.kind==='issue-currency-note'&&(!assetHex(v.claimCommitment)||v.artworkSha256!==null&&!assetHex(v.artworkSha256))
   ||v.kind==='redeem-currency-note'&&!assetHex(v.claimSecret))throw Error('BANK_ASSET_CURRENCY_NOTE_INVALID');
 if(v.kind==='fund-asset'||v.kind==='issue-currency'){const definition=inspectNativeAssetDefinition(v.definition);if(Object.hasOwn(v,'authoredSource')){const source=parseImportedProofSourceReference(v.authoredSource as ImportedProofSourceReference);if(definition.linkedProofDigest!==source.artifactSha256)throw Error('BANK_ASSET_AUTHORED_SOURCE_MISMATCH');}else if(definition.linkedProofDigest!==null)throw Error('BANK_ASSET_AUTHORED_SOURCE_REQUIRED');}return structuredClone(v) as NativeAssetRequest;
}
export function inspectNativeAssetReview(input:unknown):NativeAssetReview{
 const v=record(input,['schema','request','keyId','planDigest','terms']);if(v.schema!=='receiz.bank.native-asset-review.v1'||!assetHex(v.keyId)||!assetHex(v.planDigest))throw Error('BANK_ASSET_REVIEW_INVALID');
 const request=inspectNativeAssetRequest(v.request);
 const pooledIssue=request.kind==='issue-currency'&&request.policy.kind==='constant-product-pool';
 const twin='twin'in request && request.twin===true;
 const hasQuote=!!v.terms&&Object.hasOwn(v.terms,'neuronQuote');
 const t=record(v.terms,[...(hasQuote?['neuronQuote']:[]),'debitUsdCents','debitPhiMicro','creditUsdCents','creditPhiMicro','feeUsdCents','quantityMicro','assetDigest','recipient','expiresAtKaiUPulse',...('fundingRule'in request||request.kind==='buy-currency'&&!twin||pooledIssue?['fundingComponents']:[]),...(request.kind==='sell-share'&&request.buyer==='currency-pool'&&!twin?['payoutComponents']:[])]);
 if(!['debitUsdCents','debitPhiMicro','creditUsdCents','creditPhiMicro','feeUsdCents','quantityMicro'].every(k=>integer(t[k]))||!Number.isSafeInteger(t.expiresAtKaiUPulse)||Number(t.expiresAtKaiUPulse)<=0||t.assetDigest!==null&&!assetHex(t.assetDigest)||t.recipient!==null&&!text(t.recipient,160)||t.quantityMicro==='0'&&request.kind!=='manage-currency'||t.feeUsdCents!=='0')throw Error('BANK_ASSET_REVIEW_INVALID');
 if('assetId'in request&&!assetHex(t.assetDigest)||'assetDigest'in request&&t.assetDigest!==request.assetDigest||'quantityMicro'in request&&t.quantityMicro!==request.quantityMicro||t.recipient!==(request.kind==='send-ownership'||request.kind==='issue-currency-note'?request.recipient:null))throw Error('BANK_ASSET_REVIEW_INVALID');
 if(request.kind==='fund-asset'&&(t.assetDigest!==null||t.quantityMicro!==nativeAssetSupplyMicro(request.definition.units)||t.debitUsdCents!==request.amountUsdCents||t.debitPhiMicro==='0'||t.creditUsdCents!=='0'||t.creditPhiMicro!=='0'))throw Error('BANK_ASSET_REVIEW_INVALID');
 if(request.kind==='issue-currency'){
  const launch=nativeCurrencyLaunch(request.policy,nativeAssetSupplyMicro(request.definition.units));
  if(t.assetDigest!==null||t.quantityMicro!==nativeAssetSupplyMicro(request.definition.units)||t.debitUsdCents!==launch.seedUsdCents
    ||(pooledIssue?t.debitPhiMicro==='0':t.debitPhiMicro!=='0')||t.creditUsdCents!=='0'||t.creditPhiMicro!=='0')throw Error('BANK_ASSET_REVIEW_INVALID');
 }
 const placement=request.kind==='book-currency-service'?request.placement:undefined;
 if(placement?.kind==='fund-service-request'){
  if(t.quantityMicro!==placement.quantityMicro||t.debitUsdCents!==placementRequestMaximumHold(placement)
    ||t.debitPhiMicro==='0'||t.creditUsdCents!=='0'||t.creditPhiMicro!=='0')throw Error('BANK_ASSET_REVIEW_INVALID');
 }else if(placement?.kind==='cancel-service-request'||placement?.kind==='reserve-service-placement'&&placement.fundedRequestId){
  if(t.debitUsdCents!=='0'||t.debitPhiMicro!=='0'||t.creditPhiMicro==='0'&&(t.creditUsdCents!=='0'||placement.kind==='cancel-service-request'))
    throw Error('BANK_ASSET_REVIEW_INVALID');
 }else if((placement||request.kind==='send-ownership'||request.kind==='manage-currency'||request.kind==='issue-currency-note'||request.kind==='redeem-currency-note')
   &&['debitUsdCents','debitPhiMicro','creditUsdCents','creditPhiMicro'].some(k=>t[k]!=='0'))throw Error('BANK_ASSET_REVIEW_INVALID');
 if(placement?.kind==='reserve-service-placement'&&t.quantityMicro!==placement.terms.quantityMicro)throw Error('BANK_ASSET_REVIEW_INVALID');
 if(hasQuote){
  if(request.kind!=='buy-currency'||!assetHex(t.assetDigest))throw Error('BANK_ASSET_REVIEW_INVALID');
  const q=inspectNeuronTradeQuote(t.neuronQuote,request.quantityMicro,!twin);
  if(!twin&&q.totalCents!==t.debitUsdCents)throw Error('BANK_ASSET_REVIEW_INVALID');
 }
 if(twin){
  if((request.kind==='buy-currency')!==hasQuote||BigInt(request.quantityMicro)%1000000n||
    [t.debitUsdCents,t.debitPhiMicro,t.creditUsdCents,t.creditPhiMicro].some(amount=>amount!=='0'))
    throw Error('BANK_ASSET_REVIEW_INVALID');
  return structuredClone(v) as NativeAssetReview;
 }
 if(request.kind==='buy-currency'&&(t.debitUsdCents==='0'||t.debitPhiMicro==='0'||t.creditUsdCents!=='0'||t.creditPhiMicro!=='0'))throw Error('BANK_ASSET_REVIEW_INVALID');
 if((request.kind==='buy-shares'||request.kind==='exchange')&&(request.rail==='reserve'&&t.debitUsdCents==='0'||t.debitPhiMicro==='0'||t.creditUsdCents!=='0'||t.creditPhiMicro!=='0'||request.kind==='exchange'&&BigInt(t.debitUsdCents as string)>BigInt(request.amountUsdCents)))throw Error('BANK_ASSET_REVIEW_INVALID');
 if(['sell-share','redeem-asset'].includes(request.kind)&&(t.debitUsdCents!=='0'||t.debitPhiMicro!=='0'||t.creditPhiMicro==='0'))throw Error('BANK_ASSET_REVIEW_INVALID');
 if('fundingRule'in request||request.kind==='buy-currency'||pooledIssue)inspectNativeAssetFundingComponents(t.fundingComponents,{amountUsdCents:t.debitUsdCents as string,amountPhiMicro:t.debitPhiMicro as string});
 if(request.kind==='sell-share'&&request.buyer==='currency-pool')inspectNativeAssetFundingComponents(t.payoutComponents,{amountUsdCents:t.creditUsdCents as string,amountPhiMicro:t.creditPhiMicro as string},false,true);
 return structuredClone(v) as NativeAssetReview;
}
export const nativeAssetChallenge=(review:NativeAssetReview)=>receizBase64UrlEncode(new TextEncoder().encode(canonicalizeReceizV122({schema:'receiz.bank.native-asset-consent.v1',review:inspectNativeAssetReview(review)})));
export function nativeAssetReviewFromChallenge(challenge:string):NativeAssetReview{
 if(typeof challenge!=='string'||challenge.length>20000)throw Error('BANK_ASSET_CONSENT_INVALID');const raw=new TextDecoder('utf-8',{fatal:true}).decode(receizBase64UrlDecode(challenge)),v=record(JSON.parse(raw),['schema','review']);if(v.schema!=='receiz.bank.native-asset-consent.v1'||canonicalizeReceizV122(v)!==raw)throw Error('BANK_ASSET_CONSENT_INVALID');return inspectNativeAssetReview(v.review);
}
export function inspectNativeAssetReceipt(input:unknown):NativeAssetReceipt{
 const v=record(input,['schema','domain','issuerRootKid','review','transactionId','kaiUPulse','issuedAtKaiUPulse','nativeAssetSourceSha256','actorAfter','assetAfter','rootSignature']);
 if(v.schema!=='receiz.bank.native-asset-receipt.v1'||v.domain!==ASSET_DOMAIN||!text(v.issuerRootKid,256)||!assetHex(v.nativeAssetSourceSha256)||!integer(v.kaiUPulse)||!integer(v.issuedAtKaiUPulse)||BigInt(v.issuedAtKaiUPulse)<BigInt(v.kaiUPulse)||!text(v.transactionId,128))throw Error('BANK_ASSET_RECEIPT_INVALID');const review=inspectNativeAssetReview(v.review);
 const a=record(v.actorAfter,['balancePhiMicro','reserveUsdCents','reserveBackingPhiMicro']),asset=record(v.assetAfter,['id','sourceSha256','supplyMicro','ownerQuantityMicro','backingRail','backingPhiMicro','backingUsdCents','status',...(v.assetAfter&&typeof v.assetAfter==='object'&&Object.hasOwn(v.assetAfter,'backingComponents')?['backingComponents']:[]),...nativeCurrencyFields(v.assetAfter)]),signature=record(v.rootSignature,['kid','alg','sig']);
 if(!Object.values(a).every(x=>integer(x))||BigInt(a.reserveBackingPhiMicro as string)>BigInt(a.balancePhiMicro as string)||!text(asset.id,128)||!assetHex(asset.sourceSha256)||!['supplyMicro','ownerQuantityMicro','backingPhiMicro','backingUsdCents'].every(k=>integer(asset[k]))||BigInt(asset.ownerQuantityMicro as string)>BigInt(asset.supplyMicro as string)||!['reserve','settlement','composite'].includes(String(asset.backingRail))||!['active','redeemed'].includes(String(asset.status))||asset.status==='redeemed'&&['supplyMicro','backingPhiMicro','backingUsdCents'].some(k=>asset[k]!=='0')||signature.kid!==v.issuerRootKid||signature.alg!=='Ed25519'||typeof signature.sig!=='string'||!/^[A-Za-z0-9_-]{86}$/u.test(signature.sig))throw Error('BANK_ASSET_RECEIPT_INVALID');inspectNativeAssetBacking(asset);
 if('prepaidMicro'in review.request){
  const policy=(asset.currency as NativeCurrencyState|undefined)?.policy;
  if(!('assetId'in review.request)||asset.id!==review.request.assetId||policy?.kind!=='fixed-reserve-pool'||
    policy.neuronSpreadBps!==50||!policy.issueOnPurchase)throw Error('BANK_ASSET_RECEIPT_INVALID');
 }
 if((review.terms.neuronQuote||'twin'in review.request)&&
   (review.request.kind!=='buy-currency'&&review.request.kind!=='sell-share'||!('assetId'in review.request)||asset.id!==review.request.assetId||
    (asset.currency as NativeCurrencyState|undefined)?.policy.kind!=='fixed-reserve-pool'||
    !('neuronSpreadBps' in (asset.currency as NativeCurrencyState).policy)))throw Error('BANK_ASSET_RECEIPT_INVALID');
 const expectsCurrency=review.request.kind==='book-currency-service'||review.request.kind==='issue-currency'||review.request.kind==='buy-currency'||review.request.kind==='manage-currency'||review.request.kind==='issue-currency-note'||review.request.kind==='redeem-currency-note'||(review.request.kind==='sell-share'&&review.request.buyer==='currency-pool');
 if(expectsCurrency&&!Object.hasOwn(asset,'currency')||Object.hasOwn(asset,'currency')&&!expectsCurrency&&review.request.kind!=='send-ownership')throw Error('BANK_ASSET_RECEIPT_INVALID');
 if(asset.currency&&BigInt(asset.ownerQuantityMicro as string)+BigInt((asset.currency as NativeCurrencyState).availableQuantityMicro)>BigInt(asset.supplyMicro as string))throw Error('BANK_ASSET_RECEIPT_INVALID');
 if(review.request.kind==='issue-currency'){
  const currency=asset.currency as NativeCurrencyState;
  const launch=nativeCurrencyLaunch(review.request.policy,review.terms.quantityMicro);
  const funding=review.terms.fundingComponents;
  const reserves=funding?.find(part=>part.rail==='reserve'),settlement=funding?.find(part=>part.rail==='settlement');
  if(asset.ownerQuantityMicro!==launch.creatorQuantityMicro||BigInt(asset.supplyMicro as string)!==BigInt(launch.creatorQuantityMicro)+BigInt(launch.marketQuantityMicro)
    ||currency.availableQuantityMicro!==launch.marketQuantityMicro||!assetSame(currency.policy,review.request.policy)
    ||currency.liquidityReserveUsdCents!==(reserves?.amountUsdCents??'0')||currency.liquidityReservePhiMicro!==(reserves?.amountPhiMicro??'0')
    ||currency.liquiditySettlementPhiMicro!==(settlement?.amountPhiMicro??'0'))throw Error('BANK_ASSET_RECEIPT_INVALID');
 }else if(review.request.kind==='manage-currency'){
  const currency=asset.currency as NativeCurrencyState,changes=review.request.changes;
  if(!currency.policy.issuerControls||asset.supplyMicro==='0'&&!(currency.policy.kind==='fixed-reserve-pool'&&currency.policy.issueOnPurchase)||asset.supplyMicro!==review.terms.quantityMicro
    ||changes.priceUsdCentsPerUnit!==undefined&&(currency.policy.kind!=='fixed-reserve-pool'||changes.priceUsdCentsPerUnit!==currency.policy.priceUsdCentsPerUnit)
    ||changes.governanceCharterSha256!==undefined&&changes.governanceCharterSha256!==currency.governanceCharterSha256
    ||changes.salesPaused!==undefined&&changes.salesPaused!==currency.salesPaused)throw Error('BANK_ASSET_RECEIPT_INVALID');
 }else if(review.request.kind==='buy-currency'){
  const currency=asset.currency as NativeCurrencyState;
  if(BigInt(asset.ownerQuantityMicro as string)<BigInt(review.terms.quantityMicro)||BigInt(currency.liquidityReservePhiMicro)+BigInt(currency.liquiditySettlementPhiMicro)<BigInt(review.terms.debitPhiMicro))throw Error('BANK_ASSET_RECEIPT_INVALID');
 }
 if(review.request.kind==='fund-asset'&&('fundingRule'in review.request? !assetSame(asset.backingComponents,review.terms.fundingComponents):Object.hasOwn(asset,'backingComponents')))throw Error('BANK_ASSET_RECEIPT_INVALID');return structuredClone(v) as NativeAssetReceipt;
}
export function inspectNativeAssetRefusal(input:unknown):NativeAssetRefusal{
 const v=record(input,['schema','domain','issuerRootKid','review','reasonCode','kaiUPulse','rootSignature']),s=record(v.rootSignature,['kid','alg','sig']);const review=inspectNativeAssetReview(v.review);
 if(v.schema!=='receiz.bank.native-asset-refusal.v1'||v.domain!==ASSET_DOMAIN||v.reasonCode!=='EXPIRED'||!integer(v.kaiUPulse)||BigInt(v.kaiUPulse)<BigInt(review.terms.expiresAtKaiUPulse)||!text(v.issuerRootKid,256)||s.kid!==v.issuerRootKid||s.alg!=='Ed25519'||typeof s.sig!=='string'||!/^[A-Za-z0-9_-]{86}$/u.test(s.sig))throw Error('BANK_ASSET_REFUSAL_INVALID');return structuredClone(v) as NativeAssetRefusal;
}
