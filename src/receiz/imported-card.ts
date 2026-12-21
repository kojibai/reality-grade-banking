import {safeImportedSourceUrl} from './imported-source-url.js';
import {publicProfileAssetCoordinate} from './public-asset-coordinate.js';
import {publicAssetImagePreviewUrl,type PublicMarketItem} from './public-market.js';

// A rendition of an existing public role, never a download or a new admission.
export function importedCard(item:PublicMarketItem,source:string){
 if(!source.includes('/api/profile/showcase/imported-source?')||!item.originalDigest||
    !/^imported-[a-f0-9]{64}$/.test(item.assetId))return null;
 const owner=publicProfileAssetCoordinate(item.id);
 if(!owner||owner.originalId!==item.assetId||owner.username!==item.ownerUsername)return null;
 const pdf=item.mediaKind==='pdf'&&source===item.documentUrl;
 if(!pdf&&(source!==item.artworkUrl||item.mediaKind==='image'&&publicAssetImagePreviewUrl(item)!==source))return null;
 const media=safeImportedSourceUrl(source,'media');
 if(!media||media!==source)return null;
 const query=new URL(media).searchParams,reference=JSON.parse(query.get('reference')!);
 // Keep small images on the direct path and oversized files in their reader.
 if(reference.artifactSha256!==item.originalDigest||reference.byteLength>32*1024*1024||
    !pdf&&reference.byteLength<=256*1024)return null;
 return '/api/asset?card=1&'+query.toString();
}

const warmed=new WeakSet<PublicMarketItem>();
export function warmPublishedCard(item:PublicMarketItem){
 if(typeof Image==='undefined'||typeof navigator!=='undefined'&&navigator.onLine===false)return;
 if(warmed.has(item))return;
 warmed.add(item);
 for(const source of new Set([item.documentUrl,item.artworkUrl])){
  if(!source)continue;
  const url=importedCard(item,source);
  if(!url)continue;
  const image=new Image();
  image.fetchPriority='low';
  image.decoding='async';
  image.src=url;
 }
}
