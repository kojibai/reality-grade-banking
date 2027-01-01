import {catalogIndex} from './market-catalog-index.js';
import {warmPublishedCard} from './imported-card.js';
import {retainPublicMomentManifest} from './public-asset-manifest.js';
import {parsePublicMarket,refusesPublicMarketSelection,retainPublicMarketSports,retainPublicArtwork,retainPublicMarket,retainPublicProfileHeaders,mergePublicQuotes,reusePublicMarketResponse,type PublicMarketCatalog,type PublicMarketItem} from './public-market.js';
import {retainedPublicProfile,retainPublicProfile,type PublicProfile} from './public-profile.js';
import {safeImportedSourceUrl} from './imported-source-url.js';
import {readAccountAppearance} from './account-appearance.js';
import {mergeShareInventory,compatibleShareInventory} from './market-share-inventory.js';
import {activeAssetPublicationReceipt,isAssetSourcePublicationPending,projectAssetPublicationReceipt,subscribeAssetPublicationDeliveries,type AssetPublicationReceipt} from './asset-publication.js';
import type {ConnectedAssetLocalAdmission} from './asset-publication-runtime';
import {jcsCanonicalize} from '../../native/receiz/app/utils/jcs.js';
type Owner=Readonly<{identityDigest:string;accountUid:string;isCurrent?():boolean;artwork?:Blob}>;
type Row=Record<string,unknown>;
type Addition={owner:{identityDigest:string;accountUid:string};username:string;sourceDigest:string;showcaseDigest:string|null;row:Row;item:PublicMarketItem;receipt?:AssetPublicationReceipt;sourceReceipt?:Extract<AssetPublicationReceipt,{status:'published'}>;sourceSeen?:boolean;marketSourceSeen?:boolean;launchPending?:boolean;signatureDeliveryHash?:string;marketSeen?:boolean;profileSeen?:boolean;artworkUrl?:string};
const previews=new Map<string,{username:string;url:string}>();
const KEY='bankeiz-admitted-public-assets-v1',additions=new Map<string,Addition>(),listeners=new Set<(catalog?:PublicMarketCatalog,snapshot?:unknown)=>void>();let restored=false;
const object=(value:unknown):Row=>value&&typeof value==='object'&&!Array.isArray(value)?value as Row:{};
const hex=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const changed=()=>{save();for(const listener of listeners){try{listener();}catch{/* A display observer cannot veto the admitted Source or its delivery. */}}};
function save(){
 try{
  const rows:string[]=[],recent=[...additions.values()].slice(-32);
  let length=2;
  for(let i=recent.length-1;i>=0;i--){
   const {owner,username,sourceDigest,showcaseDigest,row,receipt,sourceReceipt,sourceSeen,marketSourceSeen,launchPending,signatureDeliveryHash,marketSeen,profileSeen}=recent[i]!;
   const encoded=JSON.stringify({owner,username,sourceDigest,showcaseDigest,row,receipt,sourceReceipt,sourceSeen,marketSourceSeen:marketSourceSeen??false,launchPending,signatureDeliveryHash,marketSeen,profileSeen});
   length+=encoded.length+(rows.length?1:0);
   if(length>2_000_000)break;
   rows.push(encoded);
  }
  localStorage.setItem(KEY,'['+rows.reverse().join(',')+']');
 }catch{/* Exact source custody is independent of display retention. */}
}
function restore(){if(restored)return;restored=true;try{const values:unknown=JSON.parse(localStorage.getItem(KEY)??'[]');if(!Array.isArray(values)||values.length>32)return;for(const raw of values){const v=object(raw),owner=object(v.owner);if(!hex(v.sourceDigest)||!(v.showcaseDigest===null||hex(v.showcaseDigest))||!hex(owner.identityDigest)||typeof owner.accountUid!=='string'||typeof v.username!=='string'||!/^[a-z0-9_]{3,24}$/.test(v.username))continue;const item=parsePublicMarket({ok:true,transport:{publicOriginals:[v.row]}}).items[0];if(!item||item.originalDigest!==v.sourceDigest||item.ownerUsername!==v.username)continue;
 // Older retention could copy the unsigned Source acknowledgment onto a signed
 // local row. Resume its saved native proof unless this exact append was seen.
 const signed=item.hasPbiSignature&&hex(item.pbiReceiptHash),confirmed=!signed||v.signatureDeliveryHash===item.pbiReceiptHash;
 additions.set(v.sourceDigest,{owner:{identityDigest:owner.identityDigest,accountUid:owner.accountUid},username:v.username,sourceDigest:v.sourceDigest,showcaseDigest:v.showcaseDigest,row:object(v.row),item,...(confirmed&&v.receipt&&object(v.receipt).status==='published'&&hex(object(v.receipt).artifactDigest)?{receipt:v.receipt as AssetPublicationReceipt}:{}),...(object(v.sourceReceipt).status==='published'&&hex(object(v.sourceReceipt).artifactDigest)?{sourceReceipt:v.sourceReceipt as Extract<AssetPublicationReceipt,{status:'published'}>}:object(v.receipt).status==='published'&&hex(object(v.receipt).artifactDigest)?{sourceReceipt:v.receipt as Extract<AssetPublicationReceipt,{status:'published'}>}:{}),sourceSeen:v.sourceSeen===true||confirmed&&(v.marketSeen===true||v.profileSeen===true),marketSourceSeen:typeof v.marketSourceSeen==='boolean'?v.marketSourceSeen:v.marketSeen===true,launchPending:v.launchPending===true,...(signed&&confirmed?{signatureDeliveryHash:item.pbiReceiptHash}:{}),marketSeen:confirmed&&v.marketSeen===true,profileSeen:confirmed&&v.profileSeen===true});}}catch{/* Malformed display retention never admits an original. */}}
function artwork(item:PublicMarketItem){const preview=item.originalDigest?previews.get(item.originalDigest):undefined;return preview&&preview.username===item.ownerUsername&&item.artworkUrl!==preview.url?{...item,artworkUrl:preview.url}:item;}
/** Only this module's exact locally created preview, bound to its public owner
 * and source. Remote artwork fields cannot introduce an arbitrary blob URL. */
export function retainedAssetPublicationArtwork(sourceDigest:string,username?:string):string|null{const preview=previews.get(sourceDigest);return preview&&(!username||preview.username===username)?preview.url:null;}
function displayItem(entry:Addition,profile=retainedPublicProfile(entry.username)){
 let item:PublicMarketItem={...entry.item,admittedOwnerUserId:entry.owner.accountUid};
 if(profile?.username===entry.username&&profile.userId===entry.owner.accountUid){
  item={...item,ownerDisplayName:profile.displayName,ownerAvatarUrl:profile.avatarUrl};
  const observed=observedItem(profile.items,entry);
  if(observed?.verifyUrl&&item.verifyUrl){
   const current=new URL(item.verifyUrl),carried=new URL(observed.verifyUrl);
   if(current.pathname===carried.pathname&&!current.searchParams.has('c')&&carried.searchParams.has('c'))item={...item,verifyUrl:observed.verifyUrl,readingUrl:observed.readingUrl??observed.verifyUrl};
  }
 }else if(!profile){
  const appearance=readAccountAppearance();
  if(appearance?.accountUid===entry.owner.accountUid&&appearance.avatarUrl)item={...item,ownerAvatarUrl:appearance.avatarUrl};
 }
 return artwork(item);
}
/** Signing changes this Original's authorship append, not its existing share
 * observation. Reuse it only for the identical source and canonical asset. */
function retainObservedShares(item:PublicMarketItem,entry:Addition,observed:PublicMarketItem|undefined):PublicMarketItem{
 if(!observed||!matches(observed,entry))return item;
 const shareInventory=compatibleShareInventory(item,observed.shareInventory);
 return shareInventory?{...item,shareInventory}:item;
}
/** Navigate the exact admitted Original; this display selector grants no trade authority. */
export function admittedAssetPublicationItem(sourceDigest:string,username:string,accountUid?:string):PublicMarketItem|null{restore();const entry=additions.get(sourceDigest);return entry?.username===username&&!(entry.marketSeen&&entry.profileSeen)&&(accountUid===undefined||entry.owner.accountUid===accountUid)?displayItem(entry):null;}
/** Keep a completed delivery attempt in the existing display retention until
 * its exact Market listing is seen. The publication checkpoint stays unchanged. */
subscribeAssetPublicationDeliveries(({active,ownerReceizId,sourceDigest,publication})=>{
 if(active){
  // Public acknowledgment precedes catalog refresh and the checkpoint write.
  // Observe that existing transition only for the life of this exact flight.
  const flight=activeAssetPublicationReceipt(ownerReceizId,sourceDigest);
  if(!flight)return;
  // A synchronous publisher can acknowledge before the attempt notification.
  const prepare=()=>{
   const entry=additions.get(sourceDigest);
   if(!entry?.sourceReceipt)return;
   const {item}=entry;
   queueMicrotask(()=>{
    if(additions.get(sourceDigest)?.sourceReceipt!==entry.sourceReceipt)return;
    try{warmPublishedCard(item);}catch{/* Optional presentation only. */}
   });
   return true;
  };
  if(prepare())return;
  const stop=subscribeAssetPublicationAdmissions(()=>{if(prepare())stop();});
  void flight.then(stop,stop);
  return;
 }
 if(!publication)return;
 restore();
 const entry=additions.get(sourceDigest);
 if(!entry||entry.marketSourceSeen)return;
 const waiting=publication.status!=='rejected';
 if((entry.launchPending===true)===waiting)return;
 entry.launchPending=waiting;
 changed();
});
/** Observe the running first Source delivery and its existing acknowledgments. */
export function subscribeAssetShareLaunch(listener:()=>void){
 const stopDelivery=subscribeAssetPublicationDeliveries(listener);
 const stopAdmission=subscribeAssetPublicationAdmissions(listener);
 return ()=>{stopDelivery();stopAdmission();};
}
/** The first launch continues through Source acknowledgment. The exact Market
 * listing or its carried shares can release Buy independently of authorship. */
export function assetShareLaunchPending(item:PublicMarketItem):boolean{
 if(item.category!=='proof'||item.nativeAsset||!item.admittedOwnerUserId||!item.originalDigest)return false;
 restore();
 const entry=additions.get(item.originalDigest);
 return !!entry&&matches(item,entry)&&item.ownerUsername===entry.username&&item.admittedOwnerUserId===entry.owner.accountUid
  &&(!item.ownerIdentity||item.ownerIdentity.userId===entry.owner.accountUid)
  &&!entry.marketSourceSeen
  &&(entry.launchPending===true||!!entry.sourceReceipt||isAssetSourcePublicationPending(item.originalDigest))
  &&!compatibleShareInventory(item,item.shareInventory);
}
/** Delivery acknowledgment updates this display without rereading the account. */
export function admittedAssetPublicationDelivery(sourceDigest:string,username:string):import('./asset-publication').AssetPublicationDelivery|null{restore();const entry=additions.get(sourceDigest);if(entry?.username!==username)return null;const receipt=entry.sourceReceipt??entry.receipt;if(receipt?.status==='published')return {...projectAssetPublicationReceipt(receipt)};if(entry.sourceSeen||entry.marketSeen||entry.profileSeen)return {status:'published'};return receipt?{status:receipt.status,code:receipt.code}:null;}
/** Current signature delivery only. An earlier accepted Source receipt cannot
 * confirm a later signed intent; its native admission clears this receipt. */
export function admittedAssetPublicationSignatureDelivery(sourceDigest:string,username:string):import('./asset-publication').AssetPublicationDelivery|null{restore();const entry=additions.get(sourceDigest);if(entry?.username!==username||!entry.item.hasPbiSignature||!hex(entry.item.pbiReceiptHash))return null;const receipt=entry.receipt;if(receipt?.status==='published')return {...projectAssetPublicationReceipt(receipt)};if(entry.signatureDeliveryHash===entry.item.pbiReceiptHash&&(entry.marketSeen||entry.profileSeen))return {status:'published'};return receipt?{status:receipt.status,code:receipt.code}:null;}
/** A small display locator set, never signature authority. The native runtime
 * reopens the selected source and requires its already-saved PBI proof. */
export function pendingAssetPublicationSignatures(identityDigest:string,accountUid:string,username?:string):readonly string[]{
 restore();return [...additions.values()].filter(entry=>entry.owner.identityDigest===identityDigest&&entry.owner.accountUid===accountUid&&(username===undefined||entry.username===username)&&entry.item.hasPbiSignature&&hex(entry.item.pbiReceiptHash)&&entry.receipt?.status!=='published'&&!entry.profileSeen&&!entry.marketSeen).map(entry=>entry.sourceDigest);
}
/** Recover only this account’s pending Source coordinate. Native custody still
 * reopens and verifies the saved proof before the existing public append. */
export function retainedAssetSignatureOriginalUrl(identityDigest:string,accountUid:string,sourceDigest:string):string|null{
 restore();const entry=additions.get(sourceDigest);
 if(!entry||entry.owner.identityDigest!==identityDigest||entry.owner.accountUid!==accountUid||!entry.item.hasPbiSignature
  ||!hex(entry.item.pbiReceiptHash)||entry.signatureDeliveryHash===entry.item.pbiReceiptHash)return null;
 const reference=object(object(object(entry.row.profileOriginal).importedSource).reference);
 if(reference.artifactSha256!==sourceDigest)return null;
 return safeImportedSourceUrl('/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference)}),'artifact');
}
export function hasObservedAssetPublicationSignature(identityDigest:string,accountUid:string,sourceDigest:string,pbiReceiptHash:string){
 restore();const entry=additions.get(sourceDigest);
 return entry?.owner.identityDigest===identityDigest&&entry.owner.accountUid===accountUid&&entry.signatureDeliveryHash===pbiReceiptHash;
}
export function readAdmittedAssetSignatureHash(identityDigest:string,accountUid:string,sourceDigest:string){
 restore();const entry=additions.get(sourceDigest);
 return entry?.owner.identityDigest===identityDigest&&entry.owner.accountUid===accountUid&&entry.item.hasPbiSignature&&hex(entry.item.pbiReceiptHash)?entry.item.pbiReceiptHash:null;
}
/** Bounded owner display locators only. Exact bytes and the canonical Source
 * opener, never delivery status or these rows, decide local projection. */
export function retainedAssetPublicationDigests(identityDigest:string,accountUid:string,username:string):readonly string[]{
 restore();return [...additions.values()]
  .filter(entry=>entry.owner.identityDigest===identityDigest&&entry.owner.accountUid===accountUid&&entry.username===username)
  .slice(-32)
  // A wake must not reopen and republish the same local preview. Cold
  // locators never contain object URLs. Replacement files, lost previews
  // and evictions still go through the canonical source reader.
  .filter(entry=>!entry.artworkUrl||entry.artworkUrl!==retainedAssetPublicationArtwork(entry.sourceDigest,username)
    ||!sourceFiles.has(entry.sourceDigest)||replacedSource.has(entry))
  .map(entry=>entry.sourceDigest);
}
const publicDisplayReaders=new Set<()=>PublicMarketCatalog|null>();
export function subscribeAssetPublicationAdmissions(listener:(catalog?:PublicMarketCatalog,snapshot?:unknown)=>void,selected?:()=>PublicMarketCatalog|null){listeners.add(listener);if(selected)publicDisplayReaders.add(selected);return()=>{listeners.delete(listener);if(selected)publicDisplayReaders.delete(selected);};}
/** Only the canonical runtime's local-admission callback calls this seam.
 * The Source is already verified and held. These public display additions have
 * no admission, ownership or publication authority; an unusable projection is
 * refused here without vetoing the canonical Source's existing transport. */
export function retainAssetPublicationAdmission(admission:ConnectedAssetLocalAdmission,owner:Owner):void{
 if(owner.isCurrent&&!owner.isCurrent())return;restore();
 const original=object(admission.original),reference=object(admission.sourceReference),carriedReference=object(object(original.importedSource).reference),id=original.id;
 const username=admission.username;
 if(!hex(owner.identityDigest)||!owner.accountUid||!/^[a-z0-9_]{3,24}$/.test(username)||typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(id)||original.showOnProfile!==true||!hex(reference.artifactSha256)||jcsCanonicalize(reference)!==jcsCanonicalize(carriedReference)||(admission.firstPaint!==null&&!hex(admission.firstPaint.artifactDigest))||!safeImportedSourceUrl('/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference)}),'artifact'))return;
 const profile=retainedPublicProfile(username);if(profile&&profile.userId!==owner.accountUid)return;
 const previous=additions.get(reference.artifactSha256);
 const knownSignature=original.hasPbiSignature!==true&&previous?.owner.accountUid===owner.accountUid&&previous.username===username&&previous.item.hasPbiSignature&&hex(previous.item.pbiReceiptHash)?previous.item.pbiReceiptHash:undefined;
 const media=original.media===null?null:object(original.media),long=object(original.longForm),preview=object(original.marketPreview);
 const projection={id,importedSource:original.importedSource,originalCreator:original.originalCreator,ownershipKind:original.ownershipKind,ownershipRole:original.ownershipRole,nativeAsset:original.nativeAsset,assetTitle:original.assetTitle,claim:original.claim,code:original.code,pulse:original.pulse,verifyPath:original.verifyPath,proof:original.proof,claimHashHex:original.claimHashHex,hasPbiSignature:original.hasPbiSignature===true||!!knownSignature,pbiReceiptHash:knownSignature??original.pbiReceiptHash,recordCardMediaSha256Hex:original.recordCardMediaSha256Hex,media,mediaKind:media===null?'moment':media.kind,longForm:original.longForm,hasLongForm:typeof long.text==='string'&&long.text.length>0,attachments:Array.isArray(original.attachments)?original.attachments.map(value=>{const file=object(value);return{id:file.id,name:file.name,sha256Hex:file.sha256Hex,src:file.src,downloadName:file.downloadName};}):[]};
 const row={id:`profile:${username}:${id}`,receizId:id,title:original.assetTitle,summary:original.claim,visibility:'public',ownerUsername:username,ownerUserId:owner.accountUid,ownerDisplayName:profile?.displayName??username,...(profile?{ownerAvatarUrl:profile.avatarUrl}:{}),canonicalHref:`https://receiz.com/${username}/verified/${encodeURIComponent(id)}`,verifyHref:knownSignature?previous?.row.verifyHref:original.verifyUrl??original.verifyPath,pulse:original.pulse,createdAt:original.createdAt,valueUsd:preview.priceUsd,livePulseSeed:preview.livePulseSeed,profileOriginal:projection};
 let item:PublicMarketItem|undefined;try{item=parsePublicMarket({ok:true,transport:{publicOriginals:[row]}}).items[0];}catch{return;}if(!item||item.originalDigest!==reference.artifactSha256)return;
 const signatureChanged=previous?.item.hasPbiSignature!==item.hasPbiSignature||object(previous?.row.profileOriginal).pbiReceiptHash!==projection.pbiReceiptHash;
 if(previous&&(previous.item.id!==item.id||previous.owner.accountUid!==owner.accountUid))return;
 let artworkUrl=previews.get(reference.artifactSha256)?.url;try{artworkUrl??=owner.artwork&&typeof URL.createObjectURL==='function'?URL.createObjectURL(owner.artwork):undefined;}catch{/* Optional image realization cannot refuse a verified Source. */}if(artworkUrl){previews.set(reference.artifactSha256,{username,url:artworkUrl});if(previews.size>32){const oldest=previews.keys().next().value!;try{URL.revokeObjectURL(previews.get(oldest)!.url);}catch{/* Image disposal has no Source authority. */}previews.delete(oldest);}}
 additions.set(reference.artifactSha256,{...previous,owner:{identityDigest:owner.identityDigest,accountUid:owner.accountUid},username,sourceDigest:reference.artifactSha256,showcaseDigest:admission.firstPaint?.artifactDigest??(signatureChanged?null:previous?.showcaseDigest??null),...(signatureChanged?{receipt:undefined,signatureDeliveryHash:undefined}:{}),row,item,sourceReceipt:previous?.sourceReceipt??(previous?.receipt?.status==='published'?previous.receipt:undefined),marketSeen:signatureChanged?false:previous?.marketSeen,profileSeen:signatureChanged?false:previous?.profileSeen,...(artworkUrl?{artworkUrl}:{})});
 if(additions.size>128){const oldest=additions.keys().next().value!;drop(oldest);}
 changed();if(profile){try{retainPublicProfile(profile);}catch{/* The held Source remains retained when a profile display observer fails. */}}
 if(typeof dispatchEvent==='function'){try{dispatchEvent(new CustomEvent('bankeiz:profile-updated',{detail:{username}}));}catch{/* A page notification cannot veto Source transport. */}}
}
export function acknowledgeAssetPublication(sourceDigest:string,receipt:AssetPublicationReceipt,signaturePbiReceiptHash?:string):void{restore();const entry=additions.get(sourceDigest);if(!entry)return;if(signaturePbiReceiptHash!==undefined&&!hex(signaturePbiReceiptHash)||receipt.status==='published'&&(!hex(receipt.artifactDigest)||!Number.isSafeInteger(receipt.operationCount)||!Number.isSafeInteger(receipt.visibleChildCount)))return;
 // Source delivery may complete after its signature was admitted. Its older
 // acknowledgment cannot confirm or replace that current signed delivery.
 if(receipt.status==='published')entry.sourceReceipt??=receipt;
 if(!entry.item.hasPbiSignature&&signaturePbiReceiptHash===undefined||hex(signaturePbiReceiptHash)&&entry.item.pbiReceiptHash===signaturePbiReceiptHash){entry.receipt=receipt;if(receipt.status==='published'&&signaturePbiReceiptHash)entry.signatureDeliveryHash=signaturePbiReceiptHash;}
 changed();}
export function assetPublicationFreshnessHint():string|undefined{restore();return [...additions.values()].reverse().find(entry=>entry.receipt?.status==='published'&&!entry.marketSeen)?.sourceDigest;}
function matchesSignature(item:PublicMarketItem,entry:Addition){return !entry.item.hasPbiSignature||item.hasPbiSignature&&hex(entry.item.pbiReceiptHash)&&item.pbiReceiptHash===entry.item.pbiReceiptHash;}
function matches(item:PublicMarketItem,entry:Addition){return item.id===entry.item.id&&item.assetId===entry.item.assetId&&item.originalDigest===entry.sourceDigest;}
function observedItem(items:PublicMarketItem[],entry:Addition){
 const item=catalogIndex(items).ids.get(entry.item.id)?.item;
 return item&&matches(item,entry)?item:undefined;
}
function drop(digest:string){additions.delete(digest);}
/** Called only with a parsed membership response, before display/quote merges.
 * Cloning a displayed item cannot acknowledge remote publication. */
export function acceptDiscoveredPublicAssets(catalog:PublicMarketCatalog):void{
 restore();let changed=false;
 for(const entry of additions.values()){
  if(entry.marketSeen&&entry.marketSourceSeen&&entry.sourceSeen)continue;
  const observed=observedItem(catalog.items,entry);
  if(!observed||observed.admittedOwnerUserId||observed.ownerUsername!==entry.username||
   (observed.ownerIdentity?observed.ownerIdentity.userId!==entry.owner.accountUid:entry.item.hasPbiSignature))continue;
  // Market and profile observations can both confirm Source delivery. Only
  // a Market observation releases the first Buy, even before the PBI append.
  if(!entry.marketSourceSeen&&observed.ownerIdentity){entry.marketSourceSeen=true;entry.launchPending=false;changed=true;}
  if(!entry.sourceSeen){entry.sourceSeen=true;changed=true;}
  if(!entry.marketSeen&&matchesSignature(observed,entry)){
   entry.marketSeen=true;
   if(entry.item.hasPbiSignature&&hex(entry.item.pbiReceiptHash))entry.signatureDeliveryHash=entry.item.pbiReceiptHash;
   changed=true;
  }
 }
 if(changed){save();for(const listener of listeners)listener();}
}
export function acceptDiscoveredProfileAssets(profile:PublicProfile):void{
 restore();let changed=false;
 for(const entry of additions.values()){
  if(entry.username!==profile.username||entry.owner.accountUid!==profile.userId||entry.profileSeen&&entry.sourceSeen)continue;
  const observed=observedItem(profile.items,entry);if(!observed)continue;
  if(!entry.sourceSeen){entry.sourceSeen=true;changed=true;}
  if(!entry.profileSeen&&matchesSignature(observed,entry)){
   entry.profileSeen=true;
   if(entry.item.hasPbiSignature&&hex(entry.item.pbiReceiptHash))entry.signatureDeliveryHash=entry.item.pbiReceiptHash;
   changed=true;
  }
 }
 if(changed){save();for(const listener of listeners)listener();}
}
/** Accepted discovery retires the display overlay independently per surface.
 * Its bounded owner locator still realizes exact held media after a cold
 * reopen; delivery acknowledgment never discards that local Source operand. */
function overlay(items:PublicMarketItem[],profile?:PublicProfile){
 const fresh:PublicMarketItem[]=[];
 for(const entry of additions.values()){
  if(profile?entry.profileSeen||entry.username!==profile.username||entry.owner.accountUid!==profile.userId:entry.marketSeen)continue;
  const observed=observedItem(items,entry);
  if(!observed||!matchesSignature(observed,entry))fresh.push(retainObservedShares(displayItem(entry,profile),entry,observed));
 }
 if(!fresh.length)return;
 const ids=catalogIndex(items).ids,replaced=new Set<string>();
 let added=0;
 for(const item of fresh){
  replaced.add(item.id);
  if(!ids.has(item.id))added++;
 }
 return {items:fresh.reverse().concat(added===fresh.length?items:items.filter(item=>!replaced.has(item.id))),added};
}
export function mergeAdmittedPublicAssets(catalog:PublicMarketCatalog):PublicMarketCatalog{
 restore();
 const local=overlay(catalog.items);
 if(local)return {...catalog,items:local.items,sourceCount:catalog.sourceCount+local.added,complete:false};
 if(!previews.size)return catalog;
 const index=catalogIndex(catalog.items);
 let items:PublicMarketItem[]|undefined;
 for(const [digest,preview] of previews){
  const entry=additions.get(digest);
  if(!entry||entry.username!==preview.username)continue;
  const match=index.ids.get(entry.item.id);
  if(!match)continue;
  const {position,item:current}=match;
  if(!matches(current,entry)||current.ownerUsername!==entry.username||
     current.ownerIdentity?.userId&&current.ownerIdentity.userId!==entry.owner.accountUid)continue;
  const next=artwork(current);
  if(next===current)continue;
  items??=catalog.items.slice();
  items[position]=next;
 }
 return items?{...catalog,items}:catalog;
}
export function mergeAdmittedProfileAssets(profile:PublicProfile):PublicProfile{
 restore();
 const local=overlay(profile.items,profile);
 return local?{...profile,items:local.items,stats:{...profile.stats,originals:profile.stats.originals===null?null:profile.stats.originals+local.added}}:profile;
}
export function forgetAssetPublicationAdmissions(username?:string){restore();if(!username){sourceFiles.clear();sourceBytes=0;}else for(const [digest,entry]of additions)if(entry.username===username)forgetSourceFile(digest);for(const[digest,preview]of previews)if(!username||preview.username===username){URL.revokeObjectURL(preview.url);previews.delete(digest);}for(const [digest,entry]of additions)if(!username||entry.username===username)drop(digest);changed();}

/** Share a freshly read public projection with the existing display consumers.
 * This does not qualify a prepared document or create ownership authority. */
let discoveredPublicCatalog:PublicMarketCatalog|null=null;
/** The exact accepted display projection may precede its first mounted owner. */
export const retainedDiscoveredPublicCatalog=()=>discoveredPublicCatalog;
function carriedPublicCatalog():PublicMarketCatalog|null{
 const marker=typeof document==='undefined'?null:document.getElementById('receiz-navigation') as (HTMLElement&{publicMarketCatalog?:()=>PublicMarketCatalog|null;publicDiscoveryDocument?:()=>{catalog:PublicMarketCatalog}|null;publicMarketDocument?:()=>{catalog:PublicMarketCatalog}|null})|null;
 try{const selected=marker?.publicMarketCatalog?.()??marker?.publicDiscoveryDocument?.()?.catalog??marker?.publicMarketDocument?.()?.catalog;if(selected?.complete)return selected;}catch{/* A missing navigation marker does not erase an existing display. */}
 for(const read of publicDisplayReaders)try{const selected=read();if(selected?.complete)return selected;}catch{/* Optional display continuation. */}return null;
}
/** A saved membership can open before the Ledger document. Its selection
 * wins, but it may carry no quotes. Fill only missing, exactly bound inventory
 * from the already decoded Originals. Never copy membership or profile state. */
export function supplyDocumentShareInventory(current:PublicMarketCatalog,documentCatalog:PublicMarketCatalog){
 if(!current.complete||!documentCatalog.complete||current.items===documentCatalog.items||
    refusesPublicMarketSelection(current,discoveredPublicCatalog))return;
 let known:ReturnType<typeof catalogIndex>|undefined,items:PublicMarketItem[]|undefined;
 current.items.forEach((item,index)=>{
  if(item.category!=='proof'||item.nativeAsset?.currency||item.shareInventory)return;
  known??=catalogIndex(documentCatalog.items);
  const prior=known.ids.get(item.id)?.item;
  if(!prior?.shareInventory||prior.category!=='proof'||prior.assetId!==item.assetId||
     prior.originalDigest!==item.originalDigest||prior.pulse!==item.pulse||prior.verifyUrl!==item.verifyUrl||
     prior.ownerIdentity?.userId!==item.ownerIdentity?.userId||prior.ownerUsername!==item.ownerUsername)return;
  const shareInventory=compatibleShareInventory(item,prior.shareInventory);
  if(!shareInventory)return;
  items??=current.items.slice();
  items[index]={...item,shareInventory};
 });
 if(!items)return;
 // This is already the selected membership with its full presentation.
 // Reuse its response and publish without merging the same rows a second time.
 const selected={...current,items};
 reusePublicMarketResponse(current,selected);
 publishDiscoveredPublicCatalog(selected,undefined,null);
}
export function publishDiscoveredPublicCatalog(catalog:PublicMarketCatalog,snapshot?:unknown,previous:PublicMarketCatalog|null=carriedPublicCatalog()??discoveredPublicCatalog):boolean{
 if(refusesPublicMarketSelection(catalog,previous)||refusesPublicMarketSelection(catalog,discoveredPublicCatalog))return false;
 let carried=retainPublicProfileHeaders(catalog,previous);
 // Carry compatible held display once, before every surface receives this
 // successor. These public operands never become financial authority.
 if(previous&&carried.items!==previous.items){
  const known=catalogIndex(previous.items);let changed=false;
  const items=carried.items.map(item=>{
   const prior=known.ids.get(item.id)?.item;if(!prior||prior.assetId!==item.assetId||prior.originalDigest!==item.originalDigest||prior.ownerIdentity?.userId!==item.ownerIdentity?.userId||prior.ownerUsername!==item.ownerUsername)return item;
   let next=retainPublicMomentManifest(retainPublicArtwork(item,prior),prior);
   const inventory=mergeShareInventory(compatibleShareInventory(item,prior.shareInventory),compatibleShareInventory(item,item.shareInventory)??null);
   if(inventory!==next.shareInventory)next={...next,shareInventory:inventory};
   if(!next.chart.length&&prior.chart.length)next={...next,priceUsd:prior.priceUsd,changePct:prior.changePct,chart:prior.chart};
   if(!next.livePulseSeed&&prior.livePulseSeed)next={...next,livePulseSeed:prior.livePulseSeed,valuationBinding:prior.valuationBinding};
   if(next!==item)changed=true;return next;
  });if(changed)carried={...carried,items};
  if(!carried.items.some(item=>item.category==='sports')&&previous.items.some(item=>item.category==='sports'))carried=retainPublicMarketSports(carried,previous);
 }
 const selected=snapshot?mergePublicQuotes(carried,snapshot):carried;
 if(selected!==catalog)reusePublicMarketResponse(catalog,selected);if(selected.complete)discoveredPublicCatalog=selected;for(const listener of listeners)listener(selected,snapshot);if(selected.complete)retainPublicMarket(catalog,snapshot,selected,previous);
 return true;
}
function publishDiscoveredPublicQuotes(snapshot:unknown):void{
 const catalog=discoveredPublicCatalog;
 if(catalog){const selected=mergePublicQuotes(catalog,snapshot);reusePublicMarketResponse(catalog,selected);discoveredPublicCatalog=selected;retainPublicMarket(catalog,snapshot,selected);}
 // A stalled membership request cannot hold up a distinct available quote.
 // Each existing consumer applies it to its own selected, exact public family.
 for(const listener of listeners)listener(undefined,snapshot);
}
const publicationRefreshes=new Map<string,Promise<void>>();
export function refreshAssetPublicationCatalog(sourceDigest:string):Promise<void>{
 const existing=publicationRefreshes.get(sourceDigest);if(existing)return existing;
 const read=import('./public-market.js').then(async module=>{
  // Membership and share observations have independent read lifetimes. Publish
  // the accepted collection immediately; delayed/failed quotes cannot hide it.
  let snapshot:unknown;
  const membership=module.fetchPublicMarket(undefined,sourceDigest).then(catalog=>publishDiscoveredPublicCatalog(catalog,module.readRetainedPublicQuotes()?.snapshot??snapshot),()=>{});
  const quotes=module.fetchPublicQuotes(undefined,undefined,sourceDigest).then(value=>{snapshot=value;publishDiscoveredPublicQuotes(value);},()=>{});
  await Promise.all([membership,quotes]);
 }).catch(()=>{/* The admitted object remains visible; normal refresh retries the same hint. */}).finally(()=>publicationRefreshes.delete(sourceDigest));
 publicationRefreshes.set(sourceDigest,read);return read;
}

// Exact source bytes stay in the existing encrypted vault. This bounded memory
// handoff only avoids downloading the public artifact we just retained.
const sourceFiles=new Map<string,File>();
let sourceBytes=0;
function forgetSourceFile(digest:string){
 const file=sourceFiles.get(digest);
 if(file){sourceBytes-=file.size;sourceFiles.delete(digest);}
}
// Admission replaces the display entry only after the new source is opened.
const replacedSource=new WeakSet<Addition>();
export function retainAssetPublicationSource(digest:string,file:File):void{
 if(!hex(digest)||!file.size||file.size>16*1024*1024)throw Error('BANK_ASSET_PUBLICATION_SOURCE_INVALID');
 const previous=additions.get(digest);
 if(previous&&sourceFiles.get(digest)!==file)replacedSource.add(previous);
 forgetSourceFile(digest);sourceFiles.set(digest,file);sourceBytes+=file.size;
 while(sourceFiles.size>32||sourceBytes>32*1024*1024)forgetSourceFile(sourceFiles.keys().next().value!);
}
export function retainedAssetPublicationSource(digest:string):File|null{return sourceFiles.get(digest)??null;}
