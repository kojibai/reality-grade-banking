import {useCallback,useMemo,useState} from 'react';
import type {PublicMarketItem} from '../../receiz/public-market';
import {publicDocumentReaderUrl} from '../../receiz/public-document';
import {usePublicObjectArtwork} from './usePublicObjectArtwork';
import {ProofPdfPreview} from './ProofPdfPreview';
import {importedCard} from '../../receiz/imported-card';
import previews from './card-previews.generated.json' with {type:'json'};

const cards:Readonly<Record<string,(typeof previews)[keyof typeof previews]>>=previews;

// A rendition belongs to one public display role. Never supply it as artwork
// to the catalog, the opened reader, the exporter or the verifier.
export function cardPreview(item:PublicMarketItem|undefined,source?:string|null){
 if(!item?.originalDigest||!source)return null;
 const custom=item.mediaKind==='pdf'&&source!==item.documentUrl;
 const entry=cards[custom?item.originalDigest+'-art':item.originalDigest];
 if(!entry)return importedCard(item,source);
 if(entry.id!==item.id||entry.asset!==item.assetId||entry.kind!==item.mediaKind||entry.source!==source)return null;
 return '/card-previews/'+entry.file+'.webp';
}

export function useCardArtwork(source:PublicMarketItem['artworkUrl'],item?:PublicMarketItem,thumbnail=true){
 const artwork=usePublicObjectArtwork(source,item);
 const [failure,setFailure]=useState<{preview:string|null;source?:string|null}>();
 // Valuation pulses replace item objects without changing the media binding.
 // Client-only cards defer remote hints to the existing local material lookup.
 const eligible=thumbnail&&!!source&&artwork===source&&source===item?.artworkUrl;
 const preview=useMemo(()=>eligible?cardPreview(item,source):null,
  [eligible,source,item?.id,item?.assetId,item?.ownerUsername,item?.originalDigest,item?.mediaKind,item?.originalUrl,item?.documentUrl]);
 // A locally held projection always wins. An unavailable rendition falls
 // through once to the existing reader, including on a stale installation.
 const usePreview=preview&&preview!==failure?.preview;
 const image=usePreview?preview:artwork&&failure?.source===artwork?null:artwork;
 const check=useCallback((node:HTMLImageElement|null)=>{
  if(preview&&node?.complete&&!node.naturalWidth)setFailure({preview});
 },[preview]);
 return {image,check:usePreview?check:undefined,onError:()=>setFailure(usePreview?{preview}:{preview,source:artwork})};
}

export function DocumentCard({item,src,eager}:{item:PublicMarketItem;src:string;eager:boolean}){
 const url=item.documentUrl&&publicDocumentReaderUrl(item.documentUrl,item.assetId);
 return url?<div className="feed-document"><ProofPdfPreview url={url} title={item.title} prepared={src} eager={eager}/></div>:null;
}
