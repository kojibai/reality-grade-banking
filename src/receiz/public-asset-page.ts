import {withApprovedReadingPages} from './public-market.js';
import {afterPublicNavigationReady} from '../core/public-document-entry.js';
import type {PublicMarketItem} from './public-market';
import {compatibleShareInventory,mergeShareInventory} from './market-share-inventory.js';
import {publicAssetEmbed,publicAssetMediaMetadata} from './public-asset-embed.js';
const held=new Map<string,{item:PublicMarketItem}>();
export const publicAssetUnavailable = {
 title: 'This asset is not in the available public collection yet.',
 body: 'Its original source remains authoritative.',
 link: 'Explore public Originals',
};
export function assetPagePath(id:string){return `/asset/${encodeURIComponent(id)}/`;}
export function assetPageId(path:string):string|null{
 const match=/^\/asset\/([^/]+)\/?$/.exec(path);if(!match)return null;
 try{const id=decodeURIComponent(match[1]);return id.length>0&&id.length<=256&&!/[\x00-\x1f\x7f]/.test(id)?id:null;}catch{return null;}
}
/** Public display only. Retaining a selected row opens no reader or account. */
export function retainPublicAsset(item:PublicMarketItem){
 const entry={item:carryAssetInventory(item,retainedPublicAsset(item.id),item)};
 held.delete(item.id);held.set(item.id,entry);if(held.size>48)held.delete(held.keys().next().value!);if(typeof dispatchEvent==='function')afterPublicNavigationReady(()=>{if(held.get(item.id)===entry)dispatchEvent(new CustomEvent('bankeiz:asset-metadata',{detail:{id:item.id,title:item.title,description:(item.summary||'Inspect this asset, its media, ownership, valuation and original evidence.').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,300),media:publicAssetMediaMetadata(publicAssetEmbed(item)),oembed:'https://bankeiz.com/oembed?url='+encodeURIComponent('https://bankeiz.com'+assetPagePath(item.id))}}));});}
export function retainedPublicAsset(id:string){return held.get(id)?.item??null;}
/** Quantity updates reuse the retained asset without republishing page metadata. */
export function retainPublicAssetShares(item:PublicMarketItem){
 const entry=held.get(item.id);
 if(entry)entry.item=carryAssetInventory(entry.item,entry.item,item);
}
export function retainedPublicCurrencyAsset(assetId:string){
 for(const {item} of held.values())if(item.nativeAsset?.id===assetId&&item.nativeAsset.currency)return item;
 return null;
}
/** Keep the carried asset visible while a selected catalog supplies a signed
 * projection of the same exact Original. Quote freshness is independent. */
export function selectPublicAsset(previous:PublicMarketItem|null|undefined,observed:PublicMarketItem|null|undefined,live:boolean):PublicMarketItem|null{
 const selected=selectPublicAssetPresentation(previous,observed,live);
 return selected?carryAssetInventory(selected,previous,observed):null;
}
function carryAssetInventory(selected:PublicMarketItem,previous:PublicMarketItem|null|undefined,observed:PublicMarketItem|null|undefined){
 if(!previous||!observed||previous.id!==observed.id||previous.assetId!==observed.assetId||previous.originalDigest!==observed.originalDigest||previous.shareInventory===observed.shareInventory)return selected;
 const shareInventory=mergeShareInventory(compatibleShareInventory(selected,previous.shareInventory),compatibleShareInventory(selected,observed.shareInventory)??null);
 return shareInventory===selected.shareInventory?selected:{...selected,shareInventory};
}
function selectPublicAssetPresentation(previous:PublicMarketItem|null|undefined,observed:PublicMarketItem|null|undefined,live:boolean):PublicMarketItem|null{
 if(previous&&observed&&previous.category==='proof'&&observed.category==='proof'
  &&previous.id===observed.id&&previous.assetId===observed.assetId&&previous.originalDigest&&previous.originalDigest===observed.originalDigest
  &&previous.ownerUsername&&previous.ownerUsername===observed.ownerUsername){
  const owner=previous.ownerIdentity?.userId??previous.admittedOwnerUserId;
  if(owner&&owner===(observed.ownerIdentity?.userId??observed.admittedOwnerUserId)){
   const signed=(item:PublicMarketItem)=>item.hasPbiSignature===true&&/^[a-f0-9]{64}$/.test(item.pbiReceiptHash??'');
   if(signed(previous)!==signed(observed))return signed(observed)?observed:previous;
  }
 }
 return (live?observed??previous:previous??observed)??null;
}

/** Retain an already-carried portrait across a lighter quote projection, only
 * for the same artifact and owner presentation. An explicit clear still wins. */
export function retainAssetOwnerPortrait(current:PublicMarketItem,previous:PublicMarketItem|null):PublicMarketItem{
 return current.ownerAvatarUrl===undefined&&previous?.ownerAvatarUrl&&current.id===previous.id&&current.assetId===previous.assetId&&current.originalDigest===previous.originalDigest&&current.ownerUsername===previous.ownerUsername&&current.ownerDisplayName===previous.ownerDisplayName&&current.ownerProfileUrl===previous.ownerProfileUrl?{...current,ownerAvatarUrl:previous.ownerAvatarUrl}:current;
}
export function assetPageSeed(id:string):PublicMarketItem|null{
 const previous=retainedPublicAsset(id);if(previous)return withApprovedReadingPages(previous);
 try{const value=JSON.parse(document.getElementById('public-asset-seed')?.textContent??'null');if(value?.id!==id||value.authority!=='projection-only'||value.canTrade!==false||typeof value.assetId!=='string'||typeof value.title!=='string'||!Array.isArray(value.chart))return null;const item=withApprovedReadingPages(value);retainPublicAsset(item);return item;}catch{return null;}
}

// Public artwork and terms only. Ownership comes from a verified currency source.
export const neuronAssetId = 'e4bd9f4110890d1817a876a10ca6ccc59d7c60787dbc34ab44ee2775fb2466ac';

export const neuronListing='profile:bjklock:imported-92c44c2edf37e3c100180036a4db8632ab43eb34288e04bc5955b141d35c22a5';
export const neuronCharterId='b361f9c11bb0a4561cb978b19c82ca60635ae7bc4cd3119deba3b14b0ccaafbb';

export const spotlightGovernance = Object.freeze({
  assetId: 'c43488ba7629fd6c2343598325dcb0ccd9c0e0919ced9d4c554c8c1e3db43649',
  charter: '6be22d1ac5253f8137725d0e003c5c469df27be7e36dd65bdb07b8b805d03897',
  listing: 'profile:bjklock:imported-801fc61c88d88ff936f96a94d543a2b2d91eba11b780331a6532342e1b56331e',
});

export function currencyGovernancePath(assetId:string){
  if(assetId===neuronAssetId)return '/vote/charters/'+neuronCharterId+'/';
  return assetId===spotlightGovernance.assetId ? '/vote/charters/'+spotlightGovernance.charter+'/'
    : '/vote/?currency='+encodeURIComponent(assetId);
}
