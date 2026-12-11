import {safeReceizPublicUrl, type PublicMarketCatalog, type PublicMarketItem} from '../receiz/public-market';
import type {MarketCapSource} from '../receiz/market-projection/source';
import archivedClaims from './archived-issuance-claims.json';
import archivedOriginals from './archived-original-seals.json';
import {marketPulseTime,marketUPulseTime} from '../receiz/market-projection/coordinates';
import {accountCreationPresentation} from '../receiz/account-presentation';
import {publicProfileDirectoryBindings} from '../receiz/public-profile-directory-contract';
import {PUBLIC_PROFILE_GROWTH_START} from './profile-growth-window.mjs';

export type HistoryPoint={at:number;value:number;observedAt?:number};
export type CollectibleSealCoordinate=readonly [collectibleId:string, issuedAtMs:number];
type Seal={collectibleId:string;claimHash:string;sealedAt:string};
type PricingSeals=Pick<MarketCapSource,'valueRows'|'unpricedSealedBirths'>;
const publishedArchive=new Map<string,number>(archivedClaims.map(([key,at])=>[String(key).split(':',1)[0],Number(at)]));

function observedCollectibleSeals(catalog:PublicMarketCatalog,source?:PricingSeals|null):Map<string,number>{
 const seals=new Map<string,number>();
 function include(copy:Seal){
  const key=copy.collectibleId.toLowerCase(),at=Date.parse(copy.sealedAt);
  if(!Number.isFinite(at))return;
  const prior=seals.get(key);
  seals.set(key,prior===undefined||prior===at?at:NaN);
 }
 for(const row of source?.valueRows??[]){
  for(const copy of row.sealedBirths??[])include(copy);
  for(const copy of row.sealedCopies??[])include(copy);
 }
 for(const copy of source?.unpricedSealedBirths??[])include(copy);
 for(const item of catalog.items)if(item.category==='sports'){
  for(const copy of item.sealedBirths??item.sportsValuation?.sealedBirths??[])include(copy);
  for(const copy of item.sealedCopies??item.sportsValuation?.sealedCopies??[])include(copy);
 }
 return seals;
}

/** Serialize only the coordinates carried by this selection. The archive is
 * already available to the reader and does not need to cross this boundary. */
export function projectCollectibleSealCoordinates(catalog:PublicMarketCatalog):CollectibleSealCoordinate[]{
 return [...observedCollectibleSeals(catalog)].filter(([id,at])=>!publishedArchive.has(id)&&Number.isFinite(at));
}

function mergeCollectibleSealCoordinates(observed:Map<string,number>,archive:ReadonlyMap<string,number>,carried:readonly CollectibleSealCoordinate[]){
 const sealed=new Map(archive);
 for(const [id,at] of carried)if(!sealed.has(id))sealed.set(id,at);
 for(const [id,at] of observed)if(Number.isFinite(at)&&!sealed.has(id))sealed.set(id,at);
 return [...sealed.values()];
}

const originalSealTimes=new WeakMap<PublicMarketItem,number>();
const retainedOriginalSeals=new Map(archivedOriginals.map(([assetId,path,at])=>[assetId,{path,at:Number(at)}]));

export function publicOriginalCarriedMillisecond(item:PublicMarketItem):number|null{
 const url=safeReceizPublicUrl(item.verifyUrl,'proof');
 if(!url)return null;
 const coordinate=new URL(url);
 const [, , , , routePulse]=coordinate.pathname.split('/');
 const pulse=item.livePulseSeed?.claimPulse??(item.pulse?Number(item.pulse):undefined);
 if(pulse===undefined||!Number.isSafeInteger(pulse)||pulse<0||pulse>1e10||Number(routePulse)!==pulse)return null;
 const receipt=coordinate.searchParams.get('ms')??'';
 const anchor=coordinate.searchParams.get('a')??'';
 if(/^\d{10,17}$/.test(receipt)&&/^[a-f0-9]{8,64}$/i.test(anchor)){
  const exact=Number(receipt);
  // The UTC bridge rounds milliseconds. A carried receipt can land on the rounded closing edge.
  if(Number.isSafeInteger(exact)&&exact>=marketPulseTime(pulse)&&exact<=marketPulseTime(pulse+1))return exact;
 }
 const retained=retainedOriginalSeals.get(item.assetId);
 return retained?.path===coordinate.pathname?retained.at:null;
}
/** An already-selected public receipt may carry finer resolution than its
 * whole Kai pulse. A pathname, anchor, and millisecond must agree. */
export function publicOriginalSealTime(item:PublicMarketItem):number{
 const known=originalSealTimes.get(item);
 if(known!==undefined)return known;
 const pulse=item.livePulseSeed?.claimPulse??(item.pulse&&/^\d{1,10}$/.test(item.pulse)?Number(item.pulse):undefined);
 const kai=pulse!==undefined&&Number.isSafeInteger(pulse)&&pulse>=0&&pulse<=1e10?marketPulseTime(pulse):NaN;
 const ms=publicOriginalCarriedMillisecond(item);
 const at=ms??(Number.isFinite(kai)?kai:Date.parse(item.sealedAt??''));
 originalSealTimes.set(item,at);
 return at;
}

function originalSeals(catalog:PublicMarketCatalog,profiles:ReadonlyMap<string,number>):number[]{
 const assets=new Map<string,number>();
 for(const item of catalog.items){
  if(item.category!=='proof'||profiles.has(item.assetId))continue;
  const at=publicOriginalSealTime(item);
  if(!Number.isFinite(at))continue;
  const prior=assets.get(item.assetId);
  assets.set(item.assetId,prior===undefined||prior===at?at:NaN);
 }
 return [...assets.values()].filter(Number.isFinite);
}

function profileSeals(catalog:PublicMarketCatalog):Map<string,number>{
 const profiles=new Map<string,number>();
 const bound=publicProfileDirectoryBindings(catalog);
 const refused=new Set(catalog.publicProfileHeadRefusals?.map(head=>head.profile.userId));
 const start=Date.parse(PUBLIC_PROFILE_GROWTH_START);
 for(const {profile} of catalog.publicProfileHeads??[]){
  if(!bound({userId:profile.userId,username:profile.username})||typeof profile.userId!=='string'||refused.has(profile.userId))continue;
  const creation=accountCreationPresentation(profile);
  const at=creation.creationKaiMicroPulse&&creation.creationKaiSource?marketUPulseTime(creation.creationKaiMicroPulse):Date.parse(creation.createdAt??'');
  if(Number.isFinite(at)&&at>=start)profiles.set(profile.userId,at);
 }
 return profiles;
}

export function projectDatedAssetInventory(catalog:PublicMarketCatalog,source?:PricingSeals|null,carried?:{collectibleSealCoordinates?:readonly CollectibleSealCoordinate[];collectibleSealTimes?:number[]}){
 const profiles=profileSeals(catalog);
 const observed=observedCollectibleSeals(catalog,source);
 const cards=mergeCollectibleSealCoordinates(observed,publishedArchive,carried?.collectibleSealCoordinates??[]);
 // Previous prepared documents have only anonymous times. Preserve their
 // coverage as a whole until the identity-bound operand arrives.
 const legacy=carried?.collectibleSealCoordinates?undefined:carried?.collectibleSealTimes;
 return {collectibles:legacy&&legacy.length>cards.length?legacy:cards, originals:originalSeals(catalog,profiles),profiles:[...profiles.values()]};
}

export function issuanceTimeline(inventory:{collectibles:readonly number[];originals:readonly number[];profiles?:readonly number[]},through=Infinity):HistoryPoint[]{
 const events=new Map<number,number>();
 for(const dates of [inventory.collectibles,inventory.originals,inventory.profiles??[]])for(const at of dates){
  if(at<=through)events.set(at,(events.get(at)??0)+1);
 }
 let value=0;
 return [...events].sort(([a],[b])=>a-b).map(([at,count])=>({at,value:value+=count}));
}

/** Hold the last actual observation across the left and right range edges.
 * Its timestamp stays available for inspection. Never backfill an unknown past. */
export function visibleHistory<T extends HistoryPoint>(points:readonly T[],start:number,end:number):(T & {observedAt?:number})[]{
 let first=0,upper=points.length;
 while(first<upper){
  const mid=Math.floor((first+upper)/2);
  if(points[mid].at<start)first=mid+1;
  else upper=mid;
 }
 const rows:(T & {observedAt?:number})[]=[];
 const prior=points[first-1];
 if(prior&&points[first]?.at!==start)rows.push({...prior,at:start,observedAt:prior.observedAt??prior.at});
 for(let i=first;i<points.length&&points[i].at<=end;i++)rows.push(points[i]);
 const last=rows.at(-1);
 if(last&&last.at<end)rows.push({...last,at:end,observedAt:last.observedAt??last.at});
 return rows;
}
