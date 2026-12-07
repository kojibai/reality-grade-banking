import {usePublicObjectArtwork} from '../features/media/usePublicObjectArtwork';
import {useEffect,useRef,useState} from 'react';
import {publicAssetEmbed} from '../receiz/public-asset-embed';
import {mountPublicPlayback} from '../receiz/held-public-playback';
import {safeReceizArtworkUrl,type PublicMarketItem} from '../receiz/public-market';
/** A paused first frame from the existing public playback role. No receipt is
 * substituted, no autoplay runs in the gallery, and hidden media is released. */
export function DiscoveryVideo({item,active}:{item:PublicMarketItem;active:boolean}){
 const stream=publicAssetEmbed(item),ref=useRef<HTMLVideoElement>(null),[failed,setFailed]=useState(false),knownPoster=safeReceizArtworkUrl(item.videoPosterUrl),poster=usePublicObjectArtwork(knownPoster,item);
 const url=stream?.stream.url,mime=stream?.stream.mimeType??null;
 useEffect(()=>{
  const video=ref.current;if(!video||!active||!url)return;
  const release=mountPublicPlayback({url,mimeType:mime},'video',item.originalDigest,source=>{video.preload='metadata';video.src=source;},()=>setFailed(true));
  return()=>{video.pause();video.removeAttribute('src');video.load();release();};
 },[active,url,mime,item.originalDigest]);
 if(!stream||failed)return knownPoster?<img src={poster??undefined} alt=""/>:<span className="discover-cover-title">{item.title}</span>;
 return <video className="discover-video" ref={ref} poster={poster??undefined} muted playsInline preload="none" aria-label={item.title} onLoadedMetadata={event=>{try{event.currentTarget.currentTime=.001;}catch{/* Keep the decoded initial frame when seeking is unavailable. */}}} onError={()=>setFailed(true)}/>;
}
