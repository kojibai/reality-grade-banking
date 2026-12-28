import {publicCapitalizationAssets,type PublicShareInventory} from '../market-share-inventory';
import type {PublicMarketPricingCatalog,PublicMarketPricingItem} from './pricing-inputs';
import {publicAssetPulseSeed} from './asset';
import type {MarketCapSource,MarketPulseSeed} from './source';
import {publicCatalogAtPulse} from './catalog-prices';
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
// The canonical valuation does not consume this creator label. Account/handle
// projection may change it without changing any retained numeric operand.
const pricingSeed=(seed:MarketPulseSeed|null|undefined)=>{if(!seed)return seed;const {userPhiKey:_creator,...operands}=seed;return operands;};
const pricingRow=(row:MarketCapSource['valueRows'][number]|undefined)=>row?.marketItem?.livePulseSeed?{...row,marketItem:{...row.marketItem,livePulseSeed:pricingSeed(row.marketItem.livePulseSeed)}}:row;
// This comparison is for display continuity only. A non-downloadable
// Original can carry the sealed claim and media without a download digest.
// Never substitute a different digest for a held download.
function samePublication(before:PublicMarketPricingItem,after:PublicMarketPricingItem){
 if(before.originalDigest||after.originalDigest)return before.originalDigest===after.originalDigest;
 const a=before.proofManifestSource,b=after.proofManifestSource;
 return !!a?.claimHashHex&&a.claimHashHex===b?.claimHashHex&&!!a.media?.sha256Hex
  &&a.media.sha256Hex===b.media?.sha256Hex&&!!a.code&&a.code===b.code
  &&!!a.pulse&&a.pulse===b.pulse&&!!a.verifyPath&&a.verifyPath===b.verifyPath
  &&same(a.proof,b.proof)&&same(a.attachments,b.attachments);
}
/** Construct the pricing inputs used to compare the signed publication with
 * its completed unsigned prefix. The selected public catalog owns authorship;
 * this comparison never grants proof or financial authority. */
export function priorOriginalAuthorshipPricing(before:PublicMarketPricingCatalog,selected:PublicMarketPricingCatalog):PublicMarketPricingCatalog|null{
 if(!before.complete||!selected.complete||before.items.length!==selected.items.length)return null;
 const known=new Map(before.items.map(item=>[item.id,item]));
 const restores=new Map<string,MarketPulseSeed>();
 for(const item of selected.items){
  const prior=known.get(item.id),seed=item.livePulseSeed,old=prior?.livePulseSeed;
  if(!old||!seed||old.creatorVerified!==false||seed.creatorVerified!==true)continue;
  const owner=prior?.ownerIdentity?.userId;
  if(!prior||item.category!=='proof'||prior.category!=='proof'||prior.assetId!==item.assetId
   ||!samePublication(prior,item)||!owner||owner!==item.ownerIdentity?.userId
   ||prior.ownerUsername!==item.ownerUsername||prior.hasPbiSignature!==false||item.hasPbiSignature!==true
   ||!(/^[a-f0-9]{64}$/.test(item.pbiReceiptHash??''))||!same(pricingSeed(old),pricingSeed({...seed,creatorVerified:false})))return null;
  restores.set(item.id,old);
 }
 return restores.size?{...selected,items:selected.items.map(item=>restores.has(item.id)?{...item,livePulseSeed:restores.get(item.id)}:item)}:null;
}

/** A complete Showcase selection may withdraw Originals and admit others
 * in one transition. Compare the survivors at the held membership, including
 * any valid authorship upgrades. This catalog is only a pricing comparison:
 * the selected catalog alone supplies the new close and visible membership. */
type SelectedPricing=PublicMarketPricingCatalog & Pick<import('../public-market').PublicMarketCatalog,'selection'>;
export function priorSelectionPricing(before:SelectedPricing,selected:SelectedPricing):PublicMarketPricingCatalog|null{
 if(!before.complete||!selected.complete)return null;
 const next=new Map(selected.items.map(item=>[item.id,item]));
 const known=new Set(before.items.map(item=>item.id));
 if(next.size!==selected.items.length||known.size!==before.items.length)return null;
 const removed=before.items.filter(item=>!next.has(item.id));
 if(removed.some(item=>item.category!=='proof'))return null;
 for(const item of selected.items){
  if(!known.has(item.id)&&(item.category!=='proof'||!item.livePulseSeed))return null;
 }
 // Receiz also projects the creator's current account status separately
 // from an Original's PBI signature. Compare the previous pricing flag only
 // for an ordered successor of the exact same proof and owner. The new
 // close always uses the selected flag. Never promote a missing PBI.
 const a=before.selection,b=selected.selection;
 const ordered=a&&b&&a.provider===b.provider&&a.sequence<b.sequence;
 let changed=false;
 const held={...selected,items:before.items.map(old=>{
  const item=next.get(old.id)??old,seed=item.livePulseSeed,prior=old.livePulseSeed;
  if(!ordered||!seed||!prior||seed.creatorVerified===prior.creatorVerified)return item;
  if(old.category!=='proof'||item.category!=='proof'||old.assetId!==item.assetId||
   !old.ownerIdentity?.userId||old.ownerIdentity.userId!==item.ownerIdentity?.userId||
   !old.ownerUsername||old.ownerUsername!==item.ownerUsername||
   old.hasPbiSignature!==false||item.hasPbiSignature!==false||old.pbiReceiptHash||item.pbiReceiptHash||
   !same(pricingSeed(prior),pricingSeed({...seed,creatorVerified:prior.creatorVerified})))return item;
  const left=old.proofManifestSource,right=item.proofManifestSource;
  if(!samePublication(old,item)&&!(left&&right&&!old.originalDigest&&!item.originalDigest&&
   !left.media&&!right.media&&left.claimHashHex&&left.proof&&left.code&&left.pulse&&left.verifyPath&&
   same({...left,recordMediaSha256Hex:undefined},{...right,recordMediaSha256Hex:undefined})))return item;
  changed=true;
  return {...item,livePulseSeed:prior};
 })};
 return priorOriginalAuthorshipPricing(before,held)??(removed.length||changed?held:null);
}

/** Whole-pulse quantity intervals and exact-price anchors of the existing share
 * reader, bounded to the completed history. Later observations do not rewrite
 * that prefix; any changed past quantity or price refuses reuse. */
function inventoryPrefix(inventory:PublicShareInventory,last:number){
 const end=BigInt(last),observed=BigInt(inventory.observedAtKaiUPulse),release=inventory.releaseCapitalization;
 const history=inventory.family==='generic'?(release?[release,...(inventory.capitalizationHistory??[]).filter(point=>BigInt(point.kaiUPulse)>BigInt(release.kaiUPulse))]:inventory.capitalizationHistory??[]):inventory.history??[];
 const points=new Map<bigint,string|null>([[0n,history.length?'0':null]]),anchors=new Map<bigint,string>();
 for(const point of history){const at=BigInt(point.kaiUPulse),pulse=(at+999999n)/1000000n;if(at>observed||pulse>end)continue;
  const quantity=inventory.family==='native'?point.outstandingShareQuantityMicro:(BigInt(point.outstandingShareQuantityMicro)+BigInt((point as NonNullable<PublicShareInventory['capitalizationHistory']>[number]).availableShareQuantityMicro)).toString();
  points.set(pulse,quantity);
  if(inventory.family==='generic'&&at%1000000n===0n)anchors.set(pulse,(point as {unitPriceUsdCents:string}).unitPriceUsdCents);
 }
 const current=observed/1000000n+1n;
 if(current<=end)points.set(current,inventory.family==='native'?inventory.outstandingShareQuantityMicro:inventory.availableShareQuantityMicro===null?null:(BigInt(inventory.outstandingShareQuantityMicro)+BigInt(inventory.availableShareQuantityMicro)).toString());
 const intervals:[string,string|null][]=[];for(const [at,quantity]of [...points].sort((a,b)=>a[0]<b[0]?-1:1))if(!intervals.length||intervals.at(-1)![1]!==quantity)intervals.push([String(at),quantity]);
 return {family:inventory.family,quantityScope:inventory.quantityScope,nativeAssetId:inventory.nativeAssetId,issuanceSourceSha256:inventory.issuanceSourceSha256,intervals,anchors:[...anchors].map(([at,price])=>[String(at),price])};
}
export function sameShareInventoryPrefix(previous:PublicShareInventory,current:PublicShareInventory,last:number){
 return same(inventoryPrefix(previous,last),inventoryPrefix(current,last));
}
const identity=(item:PublicMarketPricingItem)=>item.nativeAsset?'native:'+item.nativeAsset.id:'asset:'+item.assetId;
/** Shared membership, binding and prior-row checks for Original additions. */
function originalAdditionInputs(beforeSource:MarketCapSource,source:MarketCapSource,before:PublicMarketPricingCatalog,catalog:PublicMarketPricingCatalog){
 if(!before.complete||!catalog.complete||source.firstIssuancePulse!==beforeSource.firstIssuancePulse)return null;
 // Global shares rebuild the sports-only residual from these same rows; the
 // full-universe residual/sourceEvaluation is deliberately cleared there.
 const context=(value:MarketCapSource)=>[value.unpricedSealedBirths,value.sportsHistorySnapshot,value.sportsHistoryEvaluationPulse];
 if(!same(context(beforeSource),context(source)))return null;
 const rows=new Map(source.valueRows.map(row=>[row.id,row]));if(rows.size!==source.valueRows.length)return null;
 for(const row of beforeSource.valueRows)if(!same(pricingRow(row),pricingRow(rows.get(row.id))))return null;
 const priorRows=new Set(beforeSource.valueRows.map(row=>row.id)),addedRows=source.valueRows.filter(row=>!priorRows.has(row.id));
 if(addedRows.some(row=>row.source!=='market-desk-live-asset'))return null;
 const membership=new Map(catalog.items.map(item=>[item.id,item])),priorMembership=new Map(before.items.map(item=>[item.id,item]));
 if(membership.size!==catalog.items.length||priorMembership.size!==before.items.length)return null;
 for(const item of before.items){const next=membership.get(item.id);if(!next||next.assetId!==item.assetId||next.category!==item.category||next.originalDigest!==item.originalDigest||next.pulse!==item.pulse)return null;}
 return {membership,priorMembership,addedRows};
}
/** Only later births can retain rounded unit-value samples exactly: rounding
 * a retroactive contribution separately can differ from the canonical sum. */
export function marketHistoryOriginalUnitAdditions(beforeSource:MarketCapSource,source:MarketCapSource,before:PublicMarketPricingCatalog,catalog:PublicMarketPricingCatalog):MarketCapSource['valueRows']|null{
 const inputs=originalAdditionInputs(beforeSource,source,before,catalog);if(!inputs)return null;
 if(!same([beforeSource.undatedHistory,beforeSource.sourceEvaluation],[source.undatedHistory,source.sourceEvaluation]))return null;
 for(const item of before.items){const next=inputs.membership.get(item.id)!;
  if(item.category==='sports'?!same(item,next):!same(pricingSeed(publicAssetPulseSeed(item,beforeSource)),pricingSeed(publicAssetPulseSeed(next,source))))return null;
 }
 for(const row of inputs.addedRows){const item=inputs.membership.get(row.marketItem?.id??'');
  if(!item||item.category!=='proof'||item.assetId!==row.seed||!row.marketItem?.livePulseSeed||row.marketItem.livePulseSeed.claimPulse<=beforeSource.serverPulse||!same(publicAssetPulseSeed(item,source),row.marketItem.livePulseSeed))return null;
 }
 return inputs.addedRows;
}
/** A new public Original can add to exact completed samples. Every former
 * membership, pricing model and share prefix must still be present. This is a
 * display optimization; no input, quantity, coverage or law is manufactured. */
export function marketHistoryOriginalAdditions(beforeSource:MarketCapSource,source:MarketCapSource,before:PublicMarketPricingCatalog,catalog:PublicMarketPricingCatalog,last:number):PublicMarketPricingCatalog|null{
 const inputs=originalAdditionInputs(beforeSource,source,before,catalog);if(!inputs)return null;
 const {membership,priorMembership}=inputs;
 const previous=publicCapitalizationAssets(publicCatalogAtPulse(before,beforeSource,last)).items,next=publicCapitalizationAssets(publicCatalogAtPulse(catalog,source,source.serverPulse)).items,selected=new Map(next.map(item=>[identity(item),item]));
 for(const item of previous){const current=selected.get(identity(item));if(!current)return null;
  if(item.category==='sports'){if(!same(priorMembership.get(item.id),membership.get(current.id)))return null;continue;}
  if(current.id!==item.id||!same(pricingSeed(publicAssetPulseSeed(item,beforeSource)),pricingSeed(publicAssetPulseSeed(current,source)))||!sameShareInventoryPrefix(item.shareInventory!,current.shareInventory!,last))return null;
 }
 const prior=new Set(previous.map(identity)),added=next.filter(item=>!prior.has(identity(item)));
 if(added.some(item=>item.category!=='proof'||!publicAssetPulseSeed(item,source)))return null;
 return {...catalog,items:added,complete:false};
}
