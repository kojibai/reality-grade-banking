import {membershipCoding,expandMembership,membershipValidator} from './public-membership-wire.js';
import {projectPublicOriginalOffer,type PublicOriginalOffer} from './public-original-purchase.js';
import {readPublicProfileHeads,readPublicProfileHeadRefusals,type PublicProfileHead,type PublicProfileHeadRefusal} from './public-profile-header.js';
import {preparedPublicCatalogCache} from './prepared-bank-cache.js';
import {publicAccountDisplayName,publicProfileUsername} from './account-name.js';
import {publicCarriedText,type PublicCarriedText} from './public-carried-text.js';
import {readPublicShareInventory,mergeShareInventory,compatibleShareInventory} from './market-share-inventory.js';
import type {PublicShareInventory} from './market-share-inventory.js';
import {publicNativeAssetBinding,type PublicNativeAssetBinding} from './native-asset-public-binding.js';
import {assetPublicationFreshnessHint,acceptDiscoveredPublicAssets} from './asset-publication-adoption.js';
import {safeImportedSourceUrl} from "./imported-source-url.js";
import {publicMarketPulseSeed,type MarketPulseSeed,type MarketValueRow} from './market-projection/source.js';
import type {MarketSealedBirth} from './market-projection/sealed-copies.js';
import type {SportsHistorySnapshot} from './market-projection/sports-observations.js';
import {readPublicAssetManifestSource,retainPublicMomentManifest,type PublicAssetManifestRow,type PublicAssetManifestSource} from './public-asset-manifest.js';
import {publicAssetTitle} from './asset-title.js';
import type {PublicCollectiblePresentation} from './public-collectible-presentation.js';
import {publicMediaPlayback,type PublicPlayback} from './public-asset-embed.js';
import {publicDocumentUrl,approvedCopy,pageRoot} from './public-document.js';
import {publicBookSource,type PublicBookSource} from './public-book.js';
import {profileAvatarUrl} from './profile-avatar.js';
import {createHeldPublicMarketInput,readHeldPublicMarketInput} from './public-market-held-catalog.js';
import {readPublicSpotlightPlacements} from './spotlight-placement-view.js';
import type {PublicSpotlightPlacement} from './public-ledger-statement.js';
/** Public discovery and quotes are display projections; they grant no ownership. */
export interface PublicMarketItem {
  originalCreator?:Readonly<{userId:string|null;username:string|null;displayName:string|null}>;
  sourceProvenance?:Readonly<{sourceArtifactSha256:string;payloadSha256?:string;artifactId?:string;namespace?:string;genesisOwnerReceizId?:string;sourceProofHead?:string}>;
  shareInventory?:PublicShareInventory;
  /** Existing Original authorship projection; never ownership or funding authority. */
  hasPbiSignature?:boolean;
  pbiReceiptHash?:string;
  id: string; assetId: string; title: string; summary: string; category: 'proof' | 'sports'; circulationCount?: number; pricedCount?: number; capitalizationUsdCents?: string | null;
  sourceUrl: string | null; verifyUrl: string | null; originalUrl: string | null;
  originalDigest: string | null; pulse: string | null; sealedAt: string | null;
  nativeAsset?:PublicNativeAssetBinding;
  originalOffer?:PublicOriginalOffer;
  hasLongForm?: boolean;
  carriedText?:PublicCarriedText|null;
  mediaKind?:PublicMediaKind;
  artworkUrl?:string|null;
  videoPosterUrl?:string|null;
  /** Exact public card discovery claim; a display binding, never custody. */
  cardClaimHash?:string;
  collectiblePresentation?:PublicCollectiblePresentation;
  playback?:PublicPlayback|null;
  documentUrl?:string|null;
  /** True only for artwork selected from the explicit PDF cover slot. */
  hasDocumentCover?:true;
  documentHidden?:true;
  book?:PublicBookSource;
  proofManifest?:PublicAssetManifestRow[];
  proofManifestSource?:PublicAssetManifestSource;
  readingUrl?: string | null;
  livePulseSeed?:MarketPulseSeed;
  sportsValuation?:MarketValueRow;
  sealedBirths?:MarketSealedBirth[];
  sealedCopies?:{collectibleId:string;claimHash:string;sealedAt:string;ownerUsername:string|null;ownerDisplayName:string|null;ownerProfileUrl:string|null}[];
  localValuationPulse?:number;
  valuationBinding?:{itemId:string;assetId:string};
  ownerUsername: string | null; ownerReceivingUsername?:string; ownerDisplayName: string | null; ownerProfileUrl: string | null;
  ownerAvatarUrl?:string|null;
  /** Local admission's existing owner UID for presentation after overlay retirement. */
  admittedOwnerUserId?:string;
  /** Initial-page thumbnail of the same local public Seal artwork. */
  ownerAvatarFallback?:string|null;
  /** Public original-account coordinates for its deterministic seal portrait only. */
  ownerIdentity?:{userId:string;username:string;createdAt:string};
  priceUsd: number | null; changePct: number | null; chart: number[];
  authority: 'projection-only'; canTrade: false;
}
type PublicMarketSelection=Readonly<{provider:string;sequence:string}>;
export interface PublicMarketCatalog { spotlight?:readonly PublicSpotlightPlacement[];publicProfileHeads?:readonly PublicProfileHead[];publicProfileHeadRefusals?:readonly PublicProfileHeadRefusal[];publicProfileHeadsRevision?:string;items: PublicMarketItem[]; complete: boolean; revision: string; selection?:PublicMarketSelection;observedAt: string | null; sourceCount: number; sportsCoverage?: 'complete' | 'partial' | 'missing'; sportsObservedAt?:string|null;sportsSealedBirthsObservedAt?:string|null;sportsHistorySnapshot?:SportsHistorySnapshot; }
export function readPublicMarketSelection(value:unknown):PublicMarketSelection|undefined{
 const {provider,sequence}=record(value);
 return typeof provider==='string'&&/^[a-f0-9]{64}$/.test(provider)&&typeof sequence==='string'&&/^\d{20}$/.test(sequence)?{provider,sequence}:undefined;
}
/** Order display replacements by the selected native vector. Its sequence is
 * scoped to its provider and carries no proof or financial authority. */
export function refusesPublicMarketSelection(candidate:PublicMarketCatalog,held:PublicMarketCatalog|null|undefined):boolean{
 if(!held?.selection||!candidate.complete)return false;
 const next=candidate.selection,previous=held.selection;
 if(!next)return true;
 return next.provider===previous.provider&&(next.sequence<previous.sequence||next.sequence===previous.sequence&&candidate.revision!==held.revision);
}
/** Both public display indexes participate in selection, including profiles
 * with no Originals. Neither revision supplies proof or transaction authority. */
export function samePublicMarketMembership(a:Pick<PublicMarketCatalog,'revision'|'publicProfileHeadsRevision'>|null|undefined,b:Pick<PublicMarketCatalog,'revision'|'publicProfileHeadsRevision'>|null|undefined):boolean{
 return !!a&&!!b&&a.revision===b.revision&&(a.publicProfileHeadsRevision??'')===(b.publicProfileHeadsRevision??'');
}
type RecordValue = Record<string, unknown>;
export type PublicMediaKind='image'|'video'|'audio'|'pdf'|'epub'|'file'|'moment';
const mediaKinds=new Set(['image','video','audio','pdf','epub','file','moment']);
export function publicMediaKind(value:unknown):PublicMediaKind|undefined {
  return value===null?'moment':typeof value==='string'&&mediaKinds.has(value)?value as PublicMediaKind:undefined;
}
function record(input: unknown): RecordValue { return input !== null && typeof input === 'object' && !Array.isArray(input) ? input as RecordValue : {}; }
function text(input: unknown, max = 4096): string | null { return typeof input === 'string' && input.length > 0 && input.length <= max ? input : null; }
function nonnegative(input: unknown): number | null { return typeof input === 'number' && Number.isFinite(input) && input >= 0 && input <= 1e18 ? input : null; }
/** Selected facts already public on the Original; no profile/custody lookup. */
export function publicOriginalCreator(input:unknown):PublicMarketItem['originalCreator']{
 const value=record(input);if(value.isPrivate===true)return;const username=text(value.username,64),displayName=text(value.displayName,128),userId=text(value.userId,128);
 if(!username&&!displayName&&!userId)return;return{userId,username:username&&/^[a-zA-Z0-9_-]{1,64}$/.test(username)?username:null,displayName};
}
/** Reuse a known profile alias only when this public Original explicitly
 * identifies that owner as its creator. The source identity remains unchanged. */
export function publicProfileOriginalCreator(input:unknown,ownerInput:unknown):PublicMarketItem['originalCreator']{
 const original=record(input),creator=publicOriginalCreator(original.originalCreator);if(!creator)return;
 if(original.ownershipKind!=='creator'||original.ownershipRole!==undefined&&original.ownershipRole!=='creator'||!creator.userId||!creator.username||!/^receiz_[a-z0-9]{17,18}$/.test(creator.username)||creator.userId!==creator.username+'.receiz.id')return creator;
 const imported=record(original.importedSource),identity=record(imported.sourceIdentity),owner=record(ownerInput);
 if(imported.ownerReceizId!==creator.userId||identity.genesisOwnerReceizId!==creator.userId||!text(owner.ownerUserId,128))return creator;
 const alias=publicOriginalCreator({userId:creator.userId,username:owner.ownerUsername,displayName:owner.ownerDisplayName});
 return alias?.username?{...creator,username:publicProfileUsername(alias.username,text(owner.ownerReceivingUsername,64)),displayName:creator.displayName&&creator.displayName!==creator.username?creator.displayName:alias.displayName??creator.displayName}:creator;
}
export function publicOriginalProvenance(input:unknown):PublicMarketItem['sourceProvenance']{
 const value=record(input),identity=record(value.sourceIdentity??input),sourceArtifactSha256=text(value.sourceArtifactSha256,64),payloadSha256=text(value.payloadSha256,64);
 if(!sourceArtifactSha256||!/^[a-f0-9]{64}$/i.test(sourceArtifactSha256))return;const result:NonNullable<PublicMarketItem['sourceProvenance']>={sourceArtifactSha256:sourceArtifactSha256.toLowerCase()};
 if(payloadSha256&&/^[a-f0-9]{64}$/i.test(payloadSha256))Object.assign(result,{payloadSha256:payloadSha256.toLowerCase()});
 for(const key of ['artifactId','namespace','genesisOwnerReceizId']as const){const field=text(identity[key],256);if(field&&!/[\x00-\x1f\x7f]/.test(field))Object.assign(result,{[key]:field});}
 const head=text(value.sourceProofHead,128);if(head&&/^[a-f0-9]{16,128}$/i.test(head))Object.assign(result,{sourceProofHead:head});return result;
}
/** Display artwork only. This never identifies or verifies an original artifact. */
export function safeReceizArtworkUrl(input:unknown):string|null {
  const value=text(input,8192);if(!value||/[\x00-\x20\x7f\\]/.test(value))return null;
  try {
    const url=new URL(value,'https://receiz.com');
    if(url.origin!=='https://receiz.com'||url.username||url.password||url.hash)return null;
    if(/^\/api\/game\/sports\/(?:baseball\/player-image\/[1-9][0-9]{0,11}|soccer\/player-image\/[A-Za-z0-9]{2,5}\/[0-9]{1,3}\/[a-z0-9-]{1,100}|fight\/fighter-image\/[a-z0-9-]{1,100})$/.test(url.pathname))return !url.search?url.href:null;
    const imported=safeImportedSourceUrl(value,"media");if(imported)return imported;
    const params=url.searchParams,only=(keys:string[])=>[...params.keys()].every(key=>keys.includes(key)&&params.getAll(key).length===1),image=(path:string)=>/\.(?:avif|gif|jpe?g|png|webp|svg)$/i.test(path),pathSafe=(path:string)=>path.length<=2048&&/^[a-zA-Z0-9_./-]+$/.test(path)&&path.split('/').every(part=>part&&part!=='.'&&part!=='..');
    if(url.pathname==='/api/profile/originals/media')return only(['receizId','slot','width'])&&/^[a-zA-Z0-9_-]{1,128}$/.test(params.get('receizId')??'')&&/^(?:preview|audioCover|videoPoster|epubCover|imageVariant|audioCoverVariant|videoPosterVariant|epubCoverVariant)$/.test(params.get('slot')??'')&&(!params.has('width')||/^\d{2,4}$/.test(params.get('width')!)&&Number(params.get('width'))<=4096)?url.href:null;
    if(/^\/api\/proof-material\/packages\/[a-f0-9]{64}\/artifact$/.test(url.pathname))return !url.search?url.href:null;
    // Only the public profile rendition emitted by Receiz avatarStudio.
    // The source, texture and private World paths are not public artwork.
    if(url.pathname==='/api/storage/object'&&params.get('bucket')==='receiz-world-media'){
      return only(['bucket','path'])&&/^world\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/avatar-profile\/\d{17}_[a-f0-9]{16}\.(?:jpg|png|webp|gif|avif|heif)$/.test(params.get('path')??'')?url.href:null;
    }
    const publicBuckets=['receiz-profile-originals','receiz-profile-media'];
    if(url.pathname==='/api/storage/object')return only(['bucket','path'])&&publicBuckets.includes(params.get('bucket')??'')&&pathSafe(params.get('path')??'')&&image(params.get('path')??'')?url.href:null;
    const storage=/^\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/.exec(url.pathname);
    if(storage)return !url.search&&publicBuckets.includes(storage[1])&&pathSafe(storage[2])&&image(storage[2])?url.href:null;
    if(url.pathname==='/api/receiz/download')return only(['a','ms','p','c','tz','name','ts'])&&/^[a-f0-9]{8,64}$/i.test(params.get('a')??'')&&/^\d{10,17}$/.test(params.get('ms')??'')&&Number.isSafeInteger(Number(params.get('ms')))&&/^\d{1,24}$/.test(params.get('p')??'')&&/^[a-f0-9]{8,64}$/i.test(params.get('c')??'')&&/^[a-zA-Z0-9_.-]{1,200}\.png$/.test(params.get('name')??'')&&(!params.has('tz')||/^-?\d{1,4}$/.test(params.get('tz')!)&&Math.abs(Number(params.get('tz')))<=840)&&(!params.has('ts')||/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(params.get('ts')!))?url.href:null;
    return !url.search&&!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/storage/')&&pathSafe(url.pathname.slice(1))&&image(url.pathname)?url.href:null;
  }catch{return null;}
}
/** Display-only publication for older seals with no carried reading attachment.
 * Bind the approval to the exact owner, enclosing proof and protected file. */
export function withApprovedReadingPages(item:PublicMarketItem):PublicMarketItem{
 if(item.mediaKind!=='pdf'||item.documentHidden||item.documentUrl||!item.originalOffer||!item.originalUrl)return item;
 const copy=approvedCopy(item.assetId);
 if(!copy||item.ownerUsername!==copy.owner||item.id!=='profile:'+copy.owner+':'+item.assetId||
    item.originalDigest!==copy.source||item.proofManifestSource?.media?.originalDownloadSha256Hex?.toLowerCase()!==copy.primary||
    item.proofManifestSource.attachments?.length!==0)return item;
 return {...item,documentUrl:pageRoot+copy.pages+'.pdf',hasDocumentCover:true,
   artworkUrl:item.hasDocumentCover&&item.artworkUrl?item.artworkUrl:pageRoot+copy.cover+'.jpg',
   originalOffer:{...item.originalOffer,locked:false}};
}

// Generic artwork can be a receipt. A document without a designated
// cover must render its own first page, including on a cold reopen.
export function publicDocumentCover(item:PublicMarketItem):string|null {
  if(!item.documentUrl||!item.artworkUrl||item.artworkUrl===item.documentUrl)return null;
  const url=safeReceizArtworkUrl(item.artworkUrl);
  if(!url||url.startsWith('https://receiz.com/api/receiz/download?'))return null;
  if(item.hasDocumentCover===true)return url;
  // Older compact projections can still carry an unambiguous cover slot.
  const parsed=new URL(url);
  if(parsed.pathname==='/api/profile/originals/media'&&parsed.searchParams.get('receizId')===item.assetId&&
    ['epubCover','epubCoverVariant'].includes(parsed.searchParams.get('slot')??''))return url;
  return parsed.pathname==='/api/profile/showcase/imported-source'&&parsed.searchParams.get('file')==='collection-reading-cover'?url:null;
}
/** Use the same cover priorities carried by Receiz's live player. */
export function publicMediaArtworkUrl(input:unknown,retainedArtwork?:unknown):string|null {
  const media=record(input),kind=publicMediaKind(media.kind),material=record(media.material),digest=media.originalDownloadSha256Hex;
  const primary=kind==='audio'?media.audioCoverSrc:kind==='video'?media.videoPosterSrc:kind==='epub'||kind==='pdf'||kind==='file'?media.epubCoverSrc:kind==='image'?media.src:null;
  const imageOriginal=kind==='image'&&typeof digest==='string'&&/^[a-f0-9]{64}$/i.test(digest)&&digest.toLowerCase()===String(material.sealedArtifactSha256Hex).toLowerCase()&&(!media.originalDownloadMime||/^image\/(?:png|jpeg|webp|gif|avif|bmp)$/i.test(String(media.originalDownloadMime)))?publicMaterialOriginalUrl(material.originalArtifactSrc)??publicMaterialOriginalUrl(material.proofObjectUrl):null;
  for(const candidate of [primary,imageOriginal,retainedArtwork,media.derivativeDownloadSrc,media.receiptDownloadSrc]){const url=safeReceizArtworkUrl(candidate);if(url)return url;}return null;
}
// A compacted image row can retain only its receipt. The existing public
// preview serves the image for that exact Receiz ID without granting a download.
function publicOriginalArtworkUrl(media:Record<string,unknown>,profile:Record<string,unknown>,assetId:string):string|null{
  const kind=profile.mediaKind??media.kind,art=publicMediaArtworkUrl({...media,kind},profile.artworkUrl);
  if(kind==='image'&&art?.startsWith('https://receiz.com/api/receiz/download?')&&
     !profile.importedSource&&/^[a-f0-9]{64}$/i.test(String(media.sha256Hex))&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(assetId)){
    return safeReceizArtworkUrl('/api/profile/originals/media?receizId='+assetId+'&slot=preview');
  }
  return art;
}
/** Keep available display artwork when an equivalent source projection is
 * thinner. Never carry an image across an artifact or publication change. */
export function retainPublicArtwork(item:PublicMarketItem,previous?:PublicMarketItem):PublicMarketItem{
 if(item.artworkUrl||!previous||!item.originalDigest||item.id!==previous.id||item.assetId!==previous.assetId||item.originalDigest!==previous.originalDigest||item.pulse!==previous.pulse||item.verifyUrl!==previous.verifyUrl||item.mediaKind!==previous.mediaKind)return item;
 const artworkUrl=safeReceizArtworkUrl(previous.artworkUrl);
 return artworkUrl?{...item,artworkUrl}:item;
}
/** Public images remain viewable independently of canonical Original
 * preparation. This does not verify the artifact or grant it. */
export function publicAssetImagePreviewUrl(item:PublicMarketItem):string|null{
  if(item.mediaKind!=='image')return null;
  const image=safeReceizArtworkUrl(item.artworkUrl);
  if(!image||new URL(image).pathname==='/api/receiz/download')return null;
  if(item.originalUrl){
    // The imported primary payload is a public display role of this exact
    // carried reference. It never substitutes for canonical artifact reading.
    const artifact=safeImportedSourceUrl(item.originalUrl,'artifact'),media=safeImportedSourceUrl(image,'media');
    if(artifact&&media){
      const preview=new URL(media);if(preview.searchParams.get('payload')!=='1')return null;
      const sourceReference=JSON.parse(new URL(artifact).searchParams.get('reference')!),imageReference=JSON.parse(preview.searchParams.get('reference')!);
      if(item.originalDigest?.toLowerCase()!==sourceReference.artifactSha256||!['schema','artifactSha256','byteLength','filename','mimeType'].every(key=>sourceReference[key]===imageReference[key])||!['kind','sha256','byteLength','contentByteLength','height'].every(key=>sourceReference.bytes[key]===imageReference.bytes[key]))return null;
      return image;
    }
    // Legacy public images do not require the separate sealed-download sale.
    // Self-contained proof packages continue through their canonical opener.
    const original=safeReceizPublicUrl(item.originalUrl,'original');if(!original||new URL(original).pathname!=='/api/profile/originals/download')return null;
  }
  return image;
}
export function safeReceizPublicUrl(input: unknown, kind: 'source' | 'proof' | 'original' = 'source'): string | null {
  const value = text(input, 8192); if (!value) return null;
  try {
    const url = new URL(value, 'https://receiz.com');
    if (url.origin !== 'https://receiz.com' || url.username || url.password || url.hash) return null;
    if(kind==='original'){const imported=safeImportedSourceUrl(value,'artifact');if(imported)return imported;}
    if (kind === 'source' && /^\/game\/sports\/card\/rsc_[a-f0-9]{16}\/?$/i.test(url.pathname)) return [...url.searchParams.keys()].length === 1 && /^[a-f0-9]{64}$/i.test(url.searchParams.get('claimHash') ?? '') ? url.href : null;
    if (kind === 'source') return !url.search && (/^\/[a-zA-Z0-9_-]{1,64}\/verified\/[a-zA-Z0-9_-]{1,128}\/?$/.test(url.pathname) || /^\/market\/assets\/[a-zA-Z0-9_-]{1,128}\/?$/.test(url.pathname)) ? url.href : null;
    if (kind === 'proof') return /^\/v\/[a-zA-Z0-9_-]{1,64}\/[a-fA-F0-9]{8,64}\/\d{1,24}\/?$/.test(url.pathname) && [...url.searchParams.keys()].every(key => ['a', 'ms', 'c', 'p', 'tz'].includes(key) && url.searchParams.getAll(key).length === 1) ? url.href : null;
    if (/^\/api\/proof-material\/packages\/[a-f0-9]{64}\/artifact$/i.test(url.pathname)) return !url.search ? url.href : null;
    return url.pathname === '/api/profile/originals/download' && [...url.searchParams.keys()].every(key => ['receizId', 'kind'].includes(key)) && url.searchParams.getAll('receizId').length === 1 && url.searchParams.getAll('kind').length === 1 && /^[a-zA-Z0-9_-]{1,128}$/.test(url.searchParams.get('receizId') ?? '') && url.searchParams.get('kind') === 'original' ? url.href : null;
  } catch { return null; }
}
/** A public material coordinate locates exact sealed bytes; it does not verify them. */
export function publicMaterialOriginalUrl(input: unknown): string | null {
  const value = text(input, 8192); if (!value) return null;
  try {
    const direct = safeReceizPublicUrl(value, 'original');
    if (direct && new URL(direct).pathname.startsWith('/api/proof-material/packages/')) return direct;
    const coordinate = new URL(value, 'https://receiz.com'), fragment = new URLSearchParams(coordinate.hash.slice(1));
    if ([...fragment.keys()].length !== 1) return null;
    const token = fragment.get('material') ?? ''; if (!/^rmc[12]:[a-f0-9]{64}$/i.test(token)) return null;
    coordinate.hash = ''; if (!safeReceizPublicUrl(coordinate.href, 'proof')) return null;
    return `https://receiz.com/api/proof-material/packages/${token.slice(5).toLowerCase()}/artifact`;
  } catch { return null; }
}
export function parsePublicMarket(membership: unknown, snapshot?: unknown): PublicMarketCatalog {
  if(record(membership).schema==='bank.public-market.held-catalog.v1'){
   const held=readHeldPublicMarketInput(membership);if(!held)throw Error('Receiz held public collection is unavailable.');return mergePublicQuotes(held,snapshot);
  }
  const envelope = record(membership), transport = record(envelope.transport), meta = record(transport.publicMembership);
  if (envelope.ok !== true || !Array.isArray(transport.publicOriginals) || transport.publicOriginals.length > 100_000) throw new Error('Receiz public collection is unavailable.');
  const items: PublicMarketItem[] = [], ids = new Set<string>();
  for (const raw of transport.publicOriginals) {
    const source = record(raw), id = text(source.id, 256), assetId = text(source.receizId, 256), title = publicAssetTitle(source);
    if (!id || !assetId || !title || ids.has(id) || source.visibility === 'private') continue;
    ids.add(id);
    const profile=record(source.profileOriginal),media = record(profile.media), material = record(media.material);
    const pdfCover=(profile.mediaKind??media.kind)==='pdf'?safeReceizArtworkUrl(media.epubCoverSrc):null;
    const originalOffer=projectPublicOriginalOffer(source);
    // The canonical imported Source encloses the composer and its media. A
    // protected primary's download digest identifies that file, not this Source.
    const imported=record(profile.importedSource),reference=record(imported.reference),carriesSource=profile.importedSource!==undefined&&profile.importedSource!==null;
    const importedOriginal=carriesSource?safeImportedSourceUrl('/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference)}),'artifact'):null;
    const digest = carriesSource ? importedOriginal ? text(reference.artifactSha256,64) : null : text(media.originalDownloadSha256Hex ?? material.sealedArtifactSha256Hex, 64);
    const materialOriginal = typeof material.sealedArtifactSha256Hex === 'string' && material.sealedArtifactSha256Hex.toLowerCase() === digest?.toLowerCase() ? publicMaterialOriginalUrl(material.originalArtifactSrc) ?? publicMaterialOriginalUrl(material.proofObjectUrl) : null;
    const verifyUrl=safeReceizPublicUrl(source.verifyHref,'proof'),readingTz=profile.readingTzMinutesEast??media.receiptTzMinutesEast;
    let readingUrl=verifyUrl;if(readingUrl&&typeof readingTz==='number'&&Number.isInteger(readingTz)&&readingTz>=-840&&readingTz<=840){const coordinate=new URL(readingUrl);coordinate.searchParams.set('tz',String(readingTz));readingUrl=coordinate.href;}
    const sealedAt = text(source.createdAt, 64), nativeAsset=publicNativeAssetBinding(profile.nativeAsset);
    const book=publicBookSource(source),publicUsername = text(source.ownerUsername, 64);
    const ownerUsername = publicUsername && /^[a-zA-Z0-9_-]{1,64}$/.test(publicUsername) ? publicUsername : null;
    const ownerUserId=text(source.ownerUserId,64),ownerCreatedAt=text(source.ownerCreatedAt,64),rawOwnerName=text(source.ownerDisplayName,128);
    const originalCreator=publicProfileOriginalCreator(profile,source);
    const ownerDisplayName=rawOwnerName&&rawOwnerName!=='Receiz ID'?rawOwnerName:ownerCreatedAt?publicAccountDisplayName({displayName:rawOwnerName,username:ownerUsername,createdAt:ownerCreatedAt},ownerUsername??''):rawOwnerName;
    const sourceProvenance=publicOriginalProvenance(profile.sourceProvenance??profile.importedSource);
    const pbiReceiptHash=typeof profile.pbiReceiptHash==='string'&&/^[a-f0-9]{64}$/i.test(profile.pbiReceiptHash)?profile.pbiReceiptHash.toLowerCase():null;
    const carriedText=publicCarriedText(profile.longForm);
    const item:PublicMarketItem={ id, assetId, title,...(originalCreator?{originalCreator}:{}),...(sourceProvenance?.sourceArtifactSha256===digest?.toLowerCase()?{sourceProvenance}:{}),
      ...(pbiReceiptHash?{pbiReceiptHash}:{}), hasPbiSignature:profile.hasPbiSignature===true||!!pbiReceiptHash||typeof profile.signedArtifactDownloadUrl==='string'&&Boolean(safeReceizPublicUrl(profile.signedArtifactDownloadUrl,'original')), summary: text(source.summary, 8192) ?? '', category: 'proof',
      sourceUrl: safeReceizPublicUrl(source.canonicalHref, 'source'), verifyUrl,readingUrl,
      ...(originalOffer?{originalOffer}:{}),
      originalUrl: importedOriginal ?? (carriesSource ? null : materialOriginal ?? safeReceizPublicUrl(media.originalDownloadSrc, 'original')), originalDigest: digest && /^[a-f0-9]{64}$/i.test(digest) ? digest.toLowerCase() : null,
      ...(nativeAsset?{nativeAsset}:{}),
      ...(carriedText?{carriedText}:{}),
      hasLongForm:typeof profile.hasLongForm==='boolean'?profile.hasLongForm:Object.hasOwn(profile,'longForm')?Boolean(profile.longForm):undefined,
      mediaKind:publicMediaKind(profile.mediaKind??media.kind??(profile.media===null?null:undefined)),
      artworkUrl:pdfCover??publicOriginalArtworkUrl(media,profile,assetId),
      ...(pdfCover?{hasDocumentCover:true as const}:{}),
      ...(profile.mediaKind==='video'||media.kind==='video'?{videoPosterUrl:safeReceizArtworkUrl(media.videoPosterSrc)}:{}),
      playback:publicMediaPlayback(source,materialOriginal),
      documentUrl:publicDocumentUrl(source,materialOriginal),
      ...((profile.mediaKind??media.kind)==='pdf'&&media.gateAudioPlayback===true?{documentHidden:true as const}:{}),
      ...(book?{book}:{}),
      proofManifestSource:readPublicAssetManifestSource(profile),
      pulse: typeof source.pulse === 'string' && /^\d{1,24}$/.test(source.pulse) ? source.pulse : null,livePulseSeed:publicMarketPulseSeed(source.livePulseSeed,source.pulse),valuationBinding:{itemId:id,assetId},
      sealedAt: sealedAt && Number.isFinite(Date.parse(sealedAt)) ? sealedAt : null,
      ownerUsername,...(typeof source.ownerReceivingUsername==='string'&&ownerUsername&&publicProfileUsername(ownerUsername,source.ownerReceivingUsername)===source.ownerReceivingUsername?{ownerReceivingUsername:source.ownerReceivingUsername}:{}), ownerDisplayName, ownerProfileUrl: ownerUsername ? `https://receiz.com/${encodeURIComponent(ownerUsername)}` : null,
      ...(source.ownerAvatarUrl!==undefined?{ownerAvatarUrl:profileAvatarUrl(source.ownerAvatarUrl)}:{}),
      ...(ownerUserId&&ownerUsername&&ownerCreatedAt&&Number.isFinite(Date.parse(ownerCreatedAt))?{ownerIdentity:{userId:ownerUserId,username:ownerUsername,createdAt:ownerCreatedAt}}:{}),
      priceUsd: nativeAsset?.currency?Number(nativeAsset.currency.priceUsdCentsPerUnit)/100:nonnegative(source.valueUsd), changePct: null, chart: [], authority: 'projection-only', canTrade: false };
    items.push(withApprovedReadingPages(item));
  }
  const publicProfileHeadRefusals=readPublicProfileHeadRefusals(transport.publicProfileHeads),refusedOwners=new Set(publicProfileHeadRefusals.map(head=>head.profile.userId)),publicProfileHeads=readPublicProfileHeads(transport.publicProfileHeads).filter(head=>!refusedOwners.has(String(head.profile.userId))),headRevision=text(transport.publicProfileHeadsRevision,64),selection=readPublicMarketSelection(meta.selection);
  const catalog: PublicMarketCatalog = { ...(publicProfileHeads.length?{publicProfileHeads}:{}),...(publicProfileHeadRefusals.length?{publicProfileHeadRefusals}:{}),...(headRevision&&/^[a-f0-9]{64}$/.test(headRevision)?{publicProfileHeadsRevision:headRevision}:{}),items, complete: meta.version === 1 && meta.scope === 'whole-market-visible-showcase' && meta.source === 'canonical-complete' && meta.isComplete === true && meta.itemCount === items.length,
    revision: text(meta.revision, 256) ?? '', ...(selection?{selection}:{}),observedAt: text(transport.generatedAt, 64), sourceCount: Number.isSafeInteger(meta.itemCount) && Number(meta.itemCount) >= 0 ? Number(meta.itemCount) : items.length };
  const spotlight=selection&&catalog.complete?readPublicSpotlightPlacements(transport.spotlight):undefined;
  return mergePublicQuotes(spotlight?{...catalog,spotlight}:catalog, snapshot);
}
/** Curated proof presentation carried by Ledger records and receipts. Reuse the
 * public URL/model/quantity readers; never transport full works or authority. */
const publicProofPresentations=new WeakSet<object>();
export function readPublicProofPresentation(input:unknown):PublicMarketItem|null{
 if(input&&typeof input==='object'&&publicProofPresentations.has(input))return input as PublicMarketItem;
 const value=record(input);if(value.category!=='proof'||value.authority!=='projection-only'||value.canTrade!==false||!text(value.id,256)||!text(value.assetId,256)||!text(value.title,4096))return null;
 const manifest=record(value.proofManifestSource),manifestMedia=record(manifest.media),owner=record(value.ownerIdentity),book=record(value.book);
 // A display manifest marks imports with a boolean. Restore its existing
 // enclosing reference from the validated artifact URL before projecting.
 // The protected media digest cannot stand in for the imported Source.
 const importedUrl=typeof value.originalUrl==='string'&&value.originalUrl.includes('/api/profile/showcase/imported-source?')?safeImportedSourceUrl(value.originalUrl,'artifact'):null;
 const profile={...manifest,...(importedUrl?{importedSource:{reference:JSON.parse(new URL(importedUrl).searchParams.get('reference')!)}}:{}),originalOffer:value.originalOffer,assetTitle:value.title,mediaKind:value.mediaKind,artworkUrl:value.artworkUrl,hasLongForm:value.hasLongForm,hasPbiSignature:value.hasPbiSignature,pbiReceiptHash:value.pbiReceiptHash,nativeAsset:value.nativeAsset,originalCreator:publicOriginalCreator(value.originalCreator),sourceProvenance:publicOriginalProvenance(value.sourceProvenance),playback:value.playback,documentUrl:value.documentUrl,media:{...manifestMedia,...(value.documentHidden===true?{gateAudioPlayback:true}:{}),...(value.mediaKind==='pdf'&&value.hasDocumentCover===true?{epubCoverSrc:value.artworkUrl}:{}),kind:value.mediaKind,sha256Hex:manifestMedia.sha256Hex??(book.assetId===value.assetId?book.payloadDigest:undefined),originalDownloadSrc:value.originalUrl,originalDownloadSha256Hex:importedUrl?manifestMedia.originalDownloadSha256Hex:value.originalDigest}};
 const item=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:value.id,receizId:value.assetId,title:value.title,summary:value.summary,canonicalHref:value.sourceUrl,verifyHref:value.verifyUrl,pulse:value.pulse,createdAt:value.sealedAt,valueUsd:value.priceUsd,livePulseSeed:value.livePulseSeed,ownerUsername:value.ownerUsername,ownerDisplayName:value.ownerDisplayName,...(value.ownerAvatarUrl!==undefined?{ownerAvatarUrl:value.ownerAvatarUrl}:{}),ownerUserId:owner.userId,ownerCreatedAt:owner.createdAt,profileOriginal:profile}]}}).items[0];
 if(!item||item.originalDigest!==value.originalDigest||item.pulse!==value.pulse)return null;
 const reading=safeReceizPublicUrl(value.readingUrl,'proof');if(reading&&item.verifyUrl&&new URL(reading).pathname===new URL(item.verifyUrl).pathname)item.readingUrl=reading;
 if(!item.nativeAsset?.currency){
  const inventory=readPublicShareInventory(value.shareInventory,item);if(inventory)item.shareInventory=inventory;
  if(Array.isArray(value.chart)&&value.chart.length<=256&&value.chart.every(point=>typeof point==='number'&&Number.isFinite(point)&&point>=0))item.chart=[...value.chart];
  if(typeof value.changePct==='number'&&Number.isFinite(value.changePct)&&Math.abs(value.changePct)<=1e6)item.changePct=value.changePct;
 }
 // Reuse this exact curated display result through inspection/receipt passes.
 // Only this module's immutable result qualifies; a claimed digest does not.
 const freeze=(value:object)=>{for(const child of Object.values(value))if(child&&typeof child==='object'&&!Object.isFrozen(child))freeze(child);Object.freeze(value);};freeze(item);publicProofPresentations.add(item);return item;
}
export {retainPublicMarketSports} from './market-projection/catalog-sports.js';
/** A thinner public refresh cannot erase metadata already held for the same
 * still-public account. An absent/rebound owner never inherits another head. */
export function retainPublicProfileHeaders(catalog:PublicMarketCatalog,previous:PublicMarketCatalog|null|undefined):PublicMarketCatalog{
 if(!previous)return catalog;
 const known=new Map(previous.items.map(item=>[item.id,item]));let changed=false;
 const items=catalog.items.map(item=>{
  const prior=known.get(item.id),full=prior?.ownerReceivingUsername;
  if(!item.ownerReceivingUsername&&full&&item.assetId===prior.assetId&&item.ownerIdentity?.userId&&item.ownerIdentity.userId===prior.ownerIdentity?.userId&&item.ownerUsername&&item.ownerUsername===prior.ownerUsername&&publicProfileUsername(item.ownerUsername,full)===full){changed=true;return{...item,ownerReceivingUsername:full};}return item;
 });
 if(changed)catalog={...catalog,items};
 // A header hash detects a changed delivery, not complete profile coverage.
 // Only an explicit owner-bound refusal can withdraw compatible held metadata.
 const heads=catalog.publicProfileHeads??[],uids=new Set(heads.map(head=>head.profile.userId)),names=new Set(heads.map(head=>head.profile.username)),policies=catalog.publicProfileHeadRefusals??[],refused=new Set(policies.map(head=>head.profile.userId));
 const priorPolicies=(previous.publicProfileHeadRefusals??[]).filter(head=>!uids.has(head.profile.userId)&&!refused.has(head.profile.userId));
 for(const policy of priorPolicies)refused.add(policy.profile.userId);
 const bindings=catalog.items.flatMap(item=>item.ownerIdentity?[item.ownerIdentity]:[]);
 const retained=(previous.publicProfileHeads??[]).filter(head=>!uids.has(head.profile.userId)&&!names.has(head.profile.username)&&!refused.has(String(head.profile.userId))&&!bindings.some(owner=>(owner.userId===head.profile.userId||owner.username===head.profile.username)&&(owner.userId!==head.profile.userId||owner.username!==head.profile.username)));
 return retained.length||priorPolicies.length?{...catalog,...(retained.length?{publicProfileHeads:[...heads,...retained]}:{}),...(priorPolicies.length?{publicProfileHeadRefusals:[...policies,...priorPolicies]}:{})}:catalog;
}
function carryPublicProfileHeaders(input:unknown,catalog:PublicMarketCatalog,previous?:PublicMarketCatalog|null):unknown{
 const source=record(input),transport=record(source.transport),held=retainPublicProfileHeaders(catalog,previous),selected=[...(held.publicProfileHeads??[]),...(held.publicProfileHeadRefusals??[])];
 if(source.schema==='bank.public-market.held-catalog.v1')return source.catalog===held?input:{...source,catalog:held};
 if(JSON.stringify(transport.publicProfileHeads??[])===JSON.stringify(selected)&&transport.publicProfileHeadsRevision===held.publicProfileHeadsRevision)return input;
 return{...source,transport:{...transport,publicProfileHeads:selected,...(held.publicProfileHeadsRevision?{publicProfileHeadsRevision:held.publicProfileHeadsRevision}:{})}};
}

// Locators are public display projections, retained only for the exact artifact
// digest. They never replace verification of bytes returned by that locator.
const originalLocators = new Map<string, string>();
export function rememberPublicOriginalLocators(catalog: PublicMarketCatalog): void {
  for (const item of [...catalog.items].reverse()) {
    const url = publicMaterialOriginalUrl(item.originalUrl); if (!url || !item.originalDigest) continue;
    const key = `${item.assetId}:${item.originalDigest}`;
    originalLocators.delete(key); originalLocators.set(key, url);
    if (originalLocators.size > 2048) originalLocators.delete(originalLocators.keys().next().value!);
  }
}
export function retainedPublicOriginalUrl(assetId: string, digest: string): string | null { return originalLocators.get(`${assetId}:${digest.toLowerCase()}`) ?? null; }
export function mergePublicQuotes(catalog: PublicMarketCatalog, snapshot: unknown): PublicMarketCatalog {
  const envelope = record(snapshot), data = record(envelope.data);
  if (envelope.ok !== true || data.schema !== 'receiz.market.public-snapshot.v1' || !Array.isArray(data.liveMarkets)) return catalog;
  const quotes = new Map<string, RecordValue>();
  for (const raw of data.liveMarkets) { const quote = record(raw), id = text(quote.itemId, 256); if (id && quote.visibility === 'public') quotes.set(id, quote); }
  if(!quotes.size)return catalog;
  return { ...catalog, items: catalog.items.map(item => {
    const quote = quotes.get(item.id); if (!quote || item.nativeAsset?.currency) return item;
    // The public snapshot chart is in Phi; convert only with its own display basis.
    const basis = nonnegative(quote.quoteUsdPerPhi);
    const chart = Array.isArray(quote.chart) ? quote.chart.slice(-256).map(point => nonnegative(record(point).value)).filter((v): v is number => v !== null).map(value => basis ? value * basis : value).filter(Number.isFinite) : [];
    return { ...item, priceUsd: nonnegative(quote.priceUsd) ?? item.priceUsd,
      changePct: typeof quote.changePct === 'number' && Number.isFinite(quote.changePct) && Math.abs(quote.changePct) <= 1e6 ? quote.changePct : null,
      chart: basis ? chart : [],shareInventory:mergeShareInventory(compatibleShareInventory(item,item.shareInventory),readPublicShareInventory(quote.shareInventory,item)) };
  }) };
}
export function validatePublicQuotes(snapshot: unknown): unknown {
  const envelope = record(snapshot), data = record(envelope.data);
  if (envelope.ok !== true || data.schema !== 'receiz.market.public-snapshot.v1' || !Array.isArray(data.liveMarkets) || data.liveMarkets.length > 100_000) throw new Error('Public quotes returned an unsupported response.');
  return snapshot;
}
const publicMarketResponses=new WeakMap<PublicMarketCatalog,{response:Response|null;input:unknown;basis:PublicMarketCatalog;status:number;contentType:string;retained?:true;directory?:true;lastSnapshot?:WeakSet<object>;quotes?:unknown}>();
function publicQuoteSnapshot(snapshot:unknown,catalog:PublicMarketCatalog,previous?:unknown){
 validatePublicQuotes(snapshot);const data=record(record(snapshot).data),prior=record(record(previous).data),rows=new Map<string,RecordValue>();
 const collect=(values:unknown[])=>{for(const raw of values){const quote=record(raw),id=text(quote.itemId,256);if(id&&quote.visibility==='public')rows.set(id,quote);}};
 if(Array.isArray(prior.liveMarkets)&&prior!==data)collect(prior.liveMarkets);
 collect(data.liveMarkets as unknown[]);
 return{ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:catalog.items.flatMap(item=>{
  const quote=rows.get(item.id);if(!quote)return[];
  const inventory=compatibleShareInventory(item,item.shareInventory);
  return[{itemId:item.id,visibility:'public',priceUsd:nonnegative(item.priceUsd),quoteUsdPerPhi:nonnegative(quote.quoteUsdPerPhi),changePct:typeof quote.changePct==='number'&&Number.isFinite(quote.changePct)&&Math.abs(quote.changePct)<=1e6?quote.changePct:null,
   chart:Array.isArray(quote.chart)?quote.chart.slice(-256).map(point=>nonnegative(record(point).value)).filter((value):value is number=>value!==null).map(value=>({value})):[],...(inventory?{shareInventory:inventory}:{})}];
 })}};
}
/** Restore the same weak response association from an already parsed public
 * transport. This performs no read and supplies no currentness verdict. */
export function rememberPublicMarketResponse(catalog:PublicMarketCatalog,input:unknown,response:Response|null=null):void{
 if(!catalog.complete)return;const source=record(input);let quotes:unknown;
 if(source.snapshot)try{quotes=publicQuoteSnapshot(source.snapshot,catalog);}catch{/* Unsupported quote fields are not retained. */}
 const selectedInput=source.snapshot?{...source,snapshot:quotes}:input;
 const directory=typeof source.bankProfileDirectoryRevision==='string'&&/^[a-f0-9]{64}$/.test(source.bankProfileDirectoryRevision)&&source.bankProfileDirectoryRevision===catalog.publicProfileHeadsRevision;
 publicMarketResponses.set(catalog,{response:source.snapshot?null:response,input:selectedInput,basis:catalog,status:response?.status??200,contentType:response?.headers.get('content-type')??'application/json',...(quotes?{quotes}:{}),...(directory?{directory:true as const}:{})});
 if(source.snapshot)void response?.body?.cancel().catch(()=>{});
}
let restoredPublicMarketResponse:PublicMarketCatalog|null|undefined;
/** Reuse the public response already selected and saved on this device. This
 * is display restoration only: no Source read or publication acknowledgment. */
export function restorePublicMarketResponse():PublicMarketCatalog|null{
 if(typeof document==='undefined')return null;
 if(restoredPublicMarketResponse!==undefined)return restoredPublicMarketResponse;
 restoredPublicMarketResponse=null;
 try{
  const serial=localStorage.getItem('receiz-bank-public-discovery-v2');if(!serial||serial.length>32*1024*1024)return null;
  const input=JSON.parse(serial),catalog=parsePublicMarket(input,input?.snapshot);if(!catalog.complete)return null;
  rememberPublicMarketResponse(catalog,input);rememberPublicOriginalLocators(catalog);
  const held=publicMarketResponses.get(catalog);if(held)held.retained=true;
  return restoredPublicMarketResponse=catalog;
 }catch{return null;}
}
function carriedMomentInput(input:unknown,basis:PublicMarketCatalog,selected:PublicMarketCatalog){
 // Header-only selections have no new artwork or Moment descriptors to carry.
 if(basis.items===selected.items)return input;
 const source=record(input),transport=record(source.transport);if(!Array.isArray(transport.publicOriginals))return input;
 const known=new Map(basis.items.map(item=>[item.id,item])),current=new Map(selected.items.map(item=>[item.id,item]));let changed=false;
 const originals=transport.publicOriginals.map(raw=>{const row=record(raw),id=text(row.id,256),original=id?known.get(id):null,hint=id?current.get(id):null;if(!original||!hint)return raw;
  const retained=retainPublicMomentManifest(original,hint),hash=retained.proofManifestSource?.recordCardMediaSha256Hex,profile=record(row.profileOriginal),artwork=retainPublicArtwork(original,hint).artworkUrl;
  const fields={...(retained!==original&&hash&&profile.recordCardMediaSha256Hex!==hash?{recordCardMediaSha256Hex:hash}:{}),...(artwork&&artwork!==original.artworkUrl&&profile.artworkUrl!==artwork?{artworkUrl:artwork}:{})};
  if(!Object.keys(fields).length)return raw;changed=true;return{...row,profileOriginal:{...profile,...fields}};
 });return changed?{...source,transport:{...transport,publicOriginals:originals}}:input;
}
/** Retain the response selected by an existing consumer. Its supported optional
 * snapshot carries public quote fields through their existing source guards. */
export function reusePublicMarketResponse(previous:PublicMarketCatalog,selected:PublicMarketCatalog):void{const held=publicMarketResponses.get(previous);if(held)publicMarketResponses.set(selected,held);}
/** Give an already-selected HTML family the same optional display retention
 * channel as a parsed response. No fetch, proof work or new storage occurs. */
export function prepareHeldPublicMarketResponse(catalog:PublicMarketCatalog):void{
 if(!publicMarketResponses.has(catalog)){const input=createHeldPublicMarketInput(catalog);if(input)rememberPublicMarketResponse(catalog,input);}const held=publicMarketResponses.get(catalog);if(held)held.directory=true;
}
export function retainPublicMarket(catalog:PublicMarketCatalog,snapshot?:unknown,selected=catalog,previousCatalog?:PublicMarketCatalog|null):void{
 const inherited=previousCatalog?publicMarketResponses.get(previousCatalog)?.quotes:undefined;snapshot??=inherited;
 const held=publicMarketResponses.get(catalog);if(!held)return;publicMarketResponses.set(selected,held);
 const carried=carryPublicProfileHeaders(held.input,selected,previousCatalog),input=carriedMomentInput(carried,held.basis,selected),changed=input!==held.input;if(changed){held.input=input;void held.response?.body?.cancel().catch(()=>{});held.response=null;}
 if(!changed&&held.retained&&(!snapshot||held.lastSnapshot?.has(snapshot as object)))return;
 const quotes=snapshot?publicQuoteSnapshot(snapshot,selected,held.quotes??inherited):held.quotes,baseInput=quotes?{...record(held.input),snapshot:quotes}:held.input,retainedInput=held.directory&&selected.publicProfileHeadsRevision?{...record(baseInput),bankProfileDirectoryRevision:selected.publicProfileHeadsRevision}:baseInput,serialized=JSON.stringify(retainedInput);
 let previous:string|null|undefined,saved=false;
 try { previous=localStorage.getItem('receiz-bank-public-discovery-v2');localStorage.setItem('receiz-bank-public-discovery-v2',serialized);saved=true; } catch { /* Storage capacity does not change source availability. */ }
 const directory:Record<string,string>=held.directory&&selected.publicProfileHeadsRevision?{'x-bankeiz-profile-directory':selected.publicProfileHeadsRevision}:{};
 const exact=held.response&&!snapshot&&!held.directory?new Response(held.response.body,{status:held.status,headers:{'content-type':held.contentType}}):preparedPublicCatalogCache?new Response(serialized,{status:held.status,headers:{'content-type':held.contentType,...directory}}):null;
 // The accepted projection carries the next partial update. Remember only
 // identity for duplicates, without pinning the transport or its first quote set.
 held.response=null;held.retained=true;held.input=baseInput;
 if(snapshot)held.lastSnapshot=new WeakSet([snapshot as object]);
 if(quotes)held.quotes=quotes;
 if(exact)void preparedPublicCatalogCache!.write(exact,()=>{if(!saved&&previous!==undefined)try{if(localStorage.getItem('receiz-bank-public-discovery-v2')===previous)localStorage.removeItem('receiz-bank-public-discovery-v2');}catch{/* A newer or unavailable copy stays untouched. */}}).catch(()=>{/* Optional display retention never gates the selected response. */});
}
// Keep the last network transport by reference. Saved presentation may add
// compatible artwork or profile edits and cannot serve as the HTTP base.
type PublicMembershipResponse={catalog:PublicMarketCatalog;etag:string|null;transport:RecordValue};
let selectedPublicMembership:PublicMembershipResponse|null=null;
let publicMembershipEpoch=0;
const publicMembershipReads=new Map<string,Promise<PublicMarketCatalog|null>>();
async function readPublicMembership(signal?:AbortSignal,afterPublication=assetPublicationFreshnessHint(),heldRevision?:string,heldHeadsRevision?:string):Promise<PublicMarketCatalog|null>{
  const prior=selectedPublicMembership,epoch=++publicMembershipEpoch;
  const held=heldRevision===undefined?null:{revision:heldRevision,publicProfileHeadsRevision:heldHeadsRevision};
  // A locally received profile header can advance independently. Reuse the
  // actual last Source ETag for this membership instead of downloading its
  // unchanged complete body merely because the held header selection grew.
  const etag=held?(prior?.catalog.revision===held.revision?prior.etag:!heldHeadsRevision&&/^[a-f0-9]{64}$/.test(heldRevision!)?'"'+heldRevision+'"':undefined):prior?.etag;
  const url='/api/bank/public-market/membership'+(afterPublication?'?afterPublication='+afterPublication:'');
  const conditional=etag&&!afterPublication?{'If-None-Match':etag}:undefined;
  const base=prior&&prior.etag===etag&&etag?.startsWith('"')&&globalThis.crypto?.subtle?prior.transport:undefined;
  const negotiate=Array.isArray(record(base).publicOriginals);
  const read=(changes:boolean)=>fetch(url,{signal,credentials:'omit',headers:changes&&etag?{...conditional,'A-IM':membershipCoding,...(afterPublication?{'Delta-Base':etag}:{})}:conditional});
  let response=await read(negotiate);
  let expanded:Awaited<ReturnType<typeof expandMembership>>|undefined;
  if(response.status===226&&negotiate&&etag){
   try{expanded=await expandMembership(response,record(base),etag);}
   catch{
    if(signal?.aborted)throw signal.reason;
    void response.body?.cancel().catch(()=>{});
    response=await read(false);
   }
  }
  if(response.status===304)return heldRevision?null:prior?.catalog??null;
  if(!response.ok||response.status===226&&!expanded)throw new Error('The public Market could not be refreshed.');
  const exact=preparedPublicCatalogCache&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')??'')
   ?expanded?new Response(expanded.full,{headers:{'content-type':'application/json'}}):response.clone():null;
  const input=expanded?.input??await response.json(),catalog=parsePublicMarket(input,input?.snapshot);
  if(!refusesPublicMarketSelection(catalog,selectedPublicMembership?.catalog)){
   rememberPublicOriginalLocators(catalog);acceptDiscoveredPublicAssets(catalog);
   if(catalog.complete&&(epoch===publicMembershipEpoch||!!catalog.selection))selectedPublicMembership={catalog,etag:membershipValidator(response.headers),transport:record(input.transport)};
  }
  rememberPublicMarketResponse(catalog,input,exact);
  return samePublicMarketMembership(catalog,held)?null:catalog;
}
export async function fetchPublicMarket(signal?:AbortSignal,afterPublication=assetPublicationFreshnessHint()):Promise<PublicMarketCatalog>{
  const catalog=await readPublicMembership(signal,afterPublication);
  if(!catalog)throw Error('The public Market could not be refreshed.');
  return catalog;
}
/** Conditional background observation only. A held generation needs no new
 * body or presentation work. Sharing the read cannot cancel another surface. */
export function observePublicMarketMembership(revision:string,headsRevision?:string):Promise<PublicMarketCatalog|null>{
  const key=JSON.stringify([revision,headsRevision??'']),current=publicMembershipReads.get(key);if(current)return current;
  const read=readPublicMembership(AbortSignal.timeout(90000),undefined,revision,headsRevision);
  publicMembershipReads.set(key,read);
  void read.finally(()=>{if(publicMembershipReads.get(key)===read)publicMembershipReads.delete(key);}).catch(()=>{});
  return read;
}
export interface PublicQuoteObservation {snapshot:unknown;receivedAt:number;}
interface PublicQuoteRead {controller:AbortController;epoch:number;pending:Promise<unknown>;consumers:Set<symbol>;}
const quoteReads=new Map<string,PublicQuoteRead>(),quoteListeners=new Set<()=>void>();
let quoteEpoch=0,retainedQuotes:PublicQuoteObservation|null=null,pendingTrade:string|undefined,pendingPublication:string|undefined;
export function readRetainedPublicQuotes():PublicQuoteObservation|null{return retainedQuotes;}
export function subscribePublicQuotes(listener:()=>void):()=>void{quoteListeners.add(listener);return()=>{quoteListeners.delete(listener);};}
const tradeNonce=(value?:string)=>value&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)?value:undefined;
const selectQuoteFields=(input:unknown,keys:readonly string[])=>{const source=record(input);return Object.fromEntries(keys.filter(key=>source[key]===null||typeof source[key]==='boolean'||typeof source[key]==='string'&&(source[key] as string).length<=8192||typeof source[key]==='number'&&Number.isFinite(source[key])).map(key=>[key,source[key]]));};
/** Retain only the existing public quote operands, never account/owner payloads.
 * Full inventory validation still occurs against the actual held public asset. */
function publicQuoteObservation(input:unknown):unknown{
 const envelope=record(input),data=record(envelope.data);
 return{ok:true,data:{...selectQuoteFields(data,['schema','generatedAt','serverPulse']),liveMarkets:(data.liveMarkets as unknown[]).filter(raw=>record(raw).visibility==='public').map(raw=>{
  const quote=record(raw),inventory=record(quote.shareInventory),selected=selectQuoteFields(quote,['itemId','assetId','visibility','priceUsd','changePct','quoteUsdPerPhi']);
  if(Array.isArray(quote.chart))selected.chart=quote.chart.slice(-256).map(point=>selectQuoteFields(point,['value']));
  if(Object.keys(inventory).length){const stock=selectQuoteFields(inventory,['schema','marketItemId','assetId','family','quantityScope','observedAtKaiUPulse','outstandingShareQuantityMicro','availableShareQuantityMicro','maxPurchaseShareQuantityMicro','availability','originalIssuedShareQuantityMicro','positionsMicro','certificatesMicro','reservedBuyMicro','nativeAssetId','issuanceSourceSha256','sourceHeadSha256','historyBasis']);
   if(inventory.capacity)stock.capacity=selectQuoteFields(inventory.capacity,['askPriceUsdCents','hardCapUsdCents','openInterestUsdCents','maxSingleTradeUsdCents']);
   const pointFields=['kaiUPulse','unitPriceUsdCents','outstandingShareQuantityMicro','availableShareQuantityMicro'];
   if(inventory.releaseCapitalization)stock.releaseCapitalization=selectQuoteFields(inventory.releaseCapitalization,[...pointFields,'modelVersion']);
   for(const key of ['history','capitalizationHistory'])if(Array.isArray(inventory[key])&&inventory[key].length<=10001)stock[key]=inventory[key].map(point=>selectQuoteFields(point,pointFields));
   selected.shareInventory=stock;
  }return selected;
 })}};
}
function olderQuoteSnapshot(next:unknown,previous:unknown):boolean{
 const a=record(record(next).data),b=record(record(previous).data),pulse=(value:unknown)=>typeof value==='string'&&/^\d{1,24}$/.test(value)?BigInt(value):typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?BigInt(value):null;
 const ap=pulse(a.serverPulse),bp=pulse(b.serverPulse),at=Date.parse(String(a.generatedAt??'')),bt=Date.parse(String(b.generatedAt??''));
 return bp!==null&&(ap===null||ap<bp)||Number.isFinite(bt)&&(!Number.isFinite(at)||at<bt);
}
/** One public request/decode per intent. Cancellation belongs to a consumer;
 * a closing surface cannot cancel another surface's pending observation. */
export async function fetchPublicQuotes(signal?:AbortSignal,afterTrade?:string,afterPublication?:string):Promise<unknown>{
 if(signal?.aborted)return Promise.reject(new DOMException('The operation was aborted.','AbortError'));
 if(afterPublication!==undefined&&(!/^[a-f0-9]{64}$/.test(afterPublication)||afterTrade!==undefined))throw Error('Unsupported publication freshness reference.');
 const nonce=tradeNonce(afterTrade);if(nonce)pendingTrade=nonce;
 if(afterPublication)pendingPublication=afterPublication;
 const publication=afterPublication??(nonce?undefined:pendingPublication),trade=nonce??pendingTrade,key=publication?'publication:'+publication:trade??'';let read=quoteReads.get(key);
 if(!read||read.controller.signal.aborted||read.epoch!==quoteEpoch){
  const controller=new AbortController(),epoch=++quoteEpoch,acceptedBefore=retainedQuotes;
  const query=publication?'?afterPublication='+publication:trade?'?afterTrade='+trade:'';
  const pending=fetch('/api/bank/public-market/quotes'+query,{signal:controller.signal,credentials:'omit'}).then(async response=>{
   if(!response.ok)throw new Error('Public quotes could not be refreshed.');
   const value=validatePublicQuotes(await response.json());
   if(!controller.signal.aborted&&epoch===quoteEpoch){
    if(!retainedQuotes||!olderQuoteSnapshot(value,retainedQuotes.snapshot)){
     retainedQuotes={snapshot:publicQuoteObservation(value),receivedAt:Date.now()};
     if(publication&&pendingPublication===publication)pendingPublication=undefined;
     if(!publication&&pendingTrade===trade)pendingTrade=undefined;
     for(const listener of quoteListeners)listener();
    }
   }return retainedQuotes&&(epoch!==quoteEpoch||olderQuoteSnapshot(value,retainedQuotes.snapshot))?retainedQuotes.snapshot:value;
  }).catch(error=>{
   // A normal observation can settle from a newer response this document
   // already accepted. Exact trade and publication checks keep their result.
   if(!trade&&!publication&&!controller.signal.aborted&&epoch!==quoteEpoch&&retainedQuotes&&retainedQuotes!==acceptedBefore)return retainedQuotes.snapshot;
   throw error;
  }).finally(()=>{if(quoteReads.get(key)?.epoch===epoch)quoteReads.delete(key);});
  read={controller,epoch,pending,consumers:new Set()};quoteReads.set(key,read);
 }
 const shared=read,consumer=Symbol();shared.consumers.add(consumer);
 return new Promise((resolve,reject)=>{
  let settled=false;const finish=(callback:()=>void)=>{if(settled)return;settled=true;signal?.removeEventListener('abort',abort);shared.consumers.delete(consumer);callback();};
  const abort=()=>finish(()=>{if(!shared.consumers.size)shared.controller.abort();reject(new DOMException('The operation was aborted.','AbortError'));});
  signal?.addEventListener('abort',abort,{once:true});shared.pending.then(value=>finish(()=>resolve(value)),cause=>finish(()=>reject(cause)));
 });
}
/** A fresh already-held Market read needs no second Ledger request. */
export function preparePublicQuotes(signal?:AbortSignal):Promise<unknown>{
 const age=retainedQuotes?Date.now()-retainedQuotes.receivedAt:Infinity;
 if(!pendingTrade&&!pendingPublication&&retainedQuotes&&age>=0&&age<60_000)return signal?.aborted?Promise.reject(new DOMException('The operation was aborted.','AbortError')):Promise.resolve(retainedQuotes.snapshot);
 return fetchPublicQuotes(signal);
}
let priceFormat:Intl.NumberFormat|undefined;
export function formatPublicPrice(value: number | null): string {
 return value===null?'Value unavailable':(priceFormat??=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2})).format(value);
}
