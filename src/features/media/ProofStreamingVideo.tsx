import {passVideo,takeVideo,videoDestination} from './video-handoff';
import {useLayoutEffect,useRef,useState} from 'react';
import {Maximize2,RotateCcw} from 'lucide-react';
import {usePassiveMediaPreload} from './usePassiveMediaPreload';
/** Native range playback over the public Receiz presentation role. It neither
 * downloads a complete sealed Original nor labels a stream as verified. */
export function ProofStreamingVideo({itemId,digest,url,title,poster,playOnOpen=false}:{itemId?:string;digest:string;url:string;title:string;poster?:string|null;playOnOpen?:boolean}){
 const host=useRef<HTMLDivElement>(null),video=useRef<HTMLVideoElement|null>(null),[failed,setFailed]=useState(false),preload=usePassiveMediaPreload();
 // The destination owns the container. Keep the actual decoder, buffered
 // ranges and playhead when the same public edition is already open.
 useLayoutEffect(()=>{
  const parent=host.current!;
  const destination=itemId&&videoDestination(itemId);
  const carried=takeVideo(itemId,digest,url);
  const element=video.current=carried?.video??document.createElement('video');
  const fail=()=>setFailed(true);
  element.addEventListener('error',fail);
  if(carried){
   if(element.classList.contains('feed-video')){
    element.classList.remove('feed-video');
    element.loop=false;
    element.muted=false;
   }
  }else{
   element.preload=playOnOpen?'auto':'none';
   element.autoplay=playOnOpen;
   element.src=url;
  }
  element.controls=true;
  element.setAttribute('playsinline','');
  parent.append(element);
  return()=>{
   video.current=null;
   element.removeEventListener('error',fail);
   if(element.parentNode===parent){element.pause();element.remove();}
   if(carried){carried.release();return;}
   const release=()=>element.removeAttribute('src');
   if(destination||!passVideo(itemId,digest,url,element,release))release();
  };
 },[itemId,digest,url,playOnOpen]);
 useLayoutEffect(()=>{
  const element=video.current!;
  element.setAttribute('aria-label',title);
  if(!element.readyState&&poster&&!element.hasAttribute('poster'))element.poster=poster;
  if(element.getAttribute('src')===url)element.preload=playOnOpen?'auto':preload;
 },[title,poster,playOnOpen,preload,url,itemId,digest]);
 const fullscreen=()=>{const element=video.current as HTMLVideoElement&{webkitEnterFullscreen?:()=>void};if(!element)return;if(element.requestFullscreen)void element.requestFullscreen().catch(()=>element.webkitEnterFullscreen?.());else element.webkitEnterFullscreen?.();};
 return <div className="proof-streaming-video"><div className="proof-video-view" ref={host}/><div className="proof-streaming-controls"><span>Video</span><button aria-label="Open full video" title="Full screen" onClick={fullscreen}><Maximize2 size={16}/></button></div>{failed&&<div className="proof-media-error" role="status"><p>This video could not start. Try again or open its public source.</p><button onClick={()=>{setFailed(false);video.current?.load();void video.current?.play().catch(()=>{});}}><RotateCcw size={13}/>Try again</button></div>}</div>;
}
