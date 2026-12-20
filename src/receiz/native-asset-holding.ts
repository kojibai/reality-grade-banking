import {loadReceiz} from './client';
import type {ReceizIdentityPublicBinding} from '@receiz/sdk';
import {verifyNativeAssetHoldingSignature,type NativeAssetHolding} from './native-asset-holding-protocol';
import type {HeldDeposit} from './deposit-source';
import {openCanonicalProofFile} from './proof-capture';
export interface VerifiedNativeHolding {certificate:NativeAssetHolding;deposit:HeldDeposit;}
/** An accepted position certificate is read beneath canonical v129 verification.
 * It cannot confer title or replace current execution-source admission. */
export async function openNativeAssetHolding(bytes:Uint8Array,filename:string,owner:Pick<ReceizIdentityPublicBinding,'keyId'|'artifactOwnerReceizId'>):Promise<VerifiedNativeHolding>{
 return openNativeAssetHoldingFile(new File([new Uint8Array(bytes)],filename,{type:'application/vnd.receiz.bundle+json'}),owner);
}
/** The same immutable File may already have its real SDK open retained by the
 * general source reader. Native signature and owner checks still run here. */
export async function openNativeAssetHoldingFile(file:File,owner:Pick<ReceizIdentityPublicBinding,'keyId'|'artifactOwnerReceizId'>):Promise<VerifiedNativeHolding>{
 const result=await readRetainedHolding(file,owner);
 const sdk=await loadReceiz();
 if(BigInt(result.certificate.issuedAtKaiUPulse)>BigInt(sdk.receizKaiNow().uPulse))throw Error('BANK_ASSET_HOLDING_UNVERIFIED');
 return result;
}
/** Historical view of a previously retained certificate. Never use this
 * read for a new delivery, import, offer or execution. The enclosing seal,
 * pinned signature, pulse, owner and exact record binding still apply. */
export async function readRetainedHolding(file:File,owner:Pick<ReceizIdentityPublicBinding,'keyId'|'artifactOwnerReceizId'>):Promise<VerifiedNativeHolding>{
 const sdk=await loadReceiz(),opened=await openCanonicalProofFile(file),filename=file.name;
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(opened.verifiedPayload.bytes),parsed=JSON.parse(raw),certificate=await verifyNativeAssetHoldingSignature(parsed);
 if(!certificate||sdk.canonicalizeReceizV122(certificate)!==raw||opened.sealedArtifact.kind!=='receiz.native-record-seal'||opened.sealedArtifact.continuity.ownerReceizId!==owner.artifactOwnerReceizId||certificate.holder.receizId!==owner.artifactOwnerReceizId||certificate.holder.keyId!==owner.keyId||opened.sealedArtifact.continuity.recordId!==`record:${opened.verifiedPayload.sha256}`||String(opened.verification.bundle?.kaiPulseEternal)!==(BigInt(certificate.issuedAtKaiUPulse)/1000000n).toString())throw Error('BANK_ASSET_HOLDING_UNVERIFIED');
 const a=certificate.asset,bytes=new Uint8Array(await file.arrayBuffer());
 return {certificate,deposit:{digest:opened.sealedArtifact.artifactSha256,filename,title:a.definition.name,kind:'proof',status:'held-proof',pulse:(BigInt(certificate.issuedAtKaiUPulse)/1000000n).toString(),bytes,executionDigest:a.headSourceSha256,nativeAsset:{...(certificate.custody?{custody:certificate.custody,walletHead:certificate.holder.walletHead}:{}),assetId:a.id,quantityMicro:a.quantityMicro,lockedQuantityMicro:a.lockedAskQuantityMicro,supplyMicro:a.supplyMicro,symbol:a.definition.symbol,backingRail:a.backingRail,...(Object.hasOwn(a,'backingComponents')?{backingComponents:a.backingComponents}:{}),...(a.currency?{currency:a.currency}:{}),backingUsdCents:a.backingUsdCents,backingPhiMicro:a.backingPhiMicro,status:a.status,sourceKaiUPulse:a.headKaiUPulse,issuedAtKaiUPulse:certificate.issuedAtKaiUPulse}}};
}
export function selectNativeAssetHoldings(sources:readonly HeldDeposit[]):HeldDeposit[]{
 // Keep quantity changes on the selected view, without retaining old proof
 // bytes or using the display history to select a spendable position.
 const positions=new Map<string,import('./currency-observations').CurrencyPositionPoint[]>();
 const current=new Map<string,HeldDeposit>(),other:HeldDeposit[]=[];
 for(const source of sources){const a=source.nativeAsset;if(!a){other.push(source);continue;}const prior=current.get(a.assetId);
  if(a.custody==='connected-wallet'&&a.currency&&source.executionDigest){
   const points=positions.get(a.assetId)??[];
   if(source.currencyPositions)for(const point of source.currencyPositions)points.push(point);
   points.push({kai:a.sourceKaiUPulse,quantity:a.quantityMicro,head:source.executionDigest});
   positions.set(a.assetId,points);
  }
  if(!prior||BigInt(a.sourceKaiUPulse)>BigInt(prior.nativeAsset!.sourceKaiUPulse)||a.sourceKaiUPulse===prior.nativeAsset!.sourceKaiUPulse&&source.executionDigest===prior.executionDigest&&BigInt(a.issuedAtKaiUPulse)>BigInt(prior.nativeAsset!.issuedAtKaiUPulse))current.set(a.assetId,source);
  else if(a.sourceKaiUPulse===prior.nativeAsset!.sourceKaiUPulse&&source.executionDigest!==prior.executionDigest)throw Error('BANK_ASSET_HOLDING_CONFLICT');
 }
 for(const [id,points] of positions){
  const latest=current.get(id)!;
  if(points.length<2||latest.nativeAsset?.custody!=='connected-wallet')continue;
  points.sort((a,b)=>BigInt(a.kai)<BigInt(b.kai)?-1:BigInt(a.kai)>BigInt(b.kai)?1:0);
  const changes=points.filter((point,index)=>!index||points[index-1].quantity!==point.quantity);
  if(changes.length>1||changes[0].kai!==latest.nativeAsset.sourceKaiUPulse)
    current.set(id,{...latest,currencyPositions:changes});
 }
 return [...other,...[...current.values()].filter(v=>v.nativeAsset!.custody==='connected-wallet'||v.nativeAsset!.status==='active'&&BigInt(v.nativeAsset!.quantityMicro)+BigInt(v.nativeAsset!.lockedQuantityMicro)>0n)];
}
