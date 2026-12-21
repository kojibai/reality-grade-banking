import {assetPagePath} from '../../receiz/public-asset-page';

type Player={video:HTMLVideoElement;release:()=>void};
type Pending=Player&{path:string;digest:string;url:string};
let pending:Pending|undefined;
let feed:(Player&{id:string;digest:string;url:string;taken:boolean})|undefined;

// Feed and Explore are separate React roots. Either root can commit first.
// Register the one active player without retaining a library of visited videos.
export function registerFeedVideo(id:string,digest:string|null,url:string,video:HTMLVideoElement,release:()=>void){
 if(!digest)return release;
 const entry={id,digest,url,video,release,taken:false};
 feed=entry;
 return ()=>{
  if(feed===entry)feed=undefined;
  if(!entry.taken&&!passVideo(id,digest,url,video,release))release();
 };
}
function activeFeed(id:string,digest:string,url:string){
 return feed&&feed.id===id&&feed.digest===digest&&feed.url===url&&!feed.video.error&&feed.video.getAttribute('src')?feed:undefined;
}

export function videoDestination(id:string){
 const path=assetPagePath(id);
 if(location.pathname===path)return path;
 // Explore and Market also open the selected asset inside their existing sheet.
 if(history.state?.publicObjectId===id){
  const encoded=encodeURIComponent(id);
  if(location.hash==='#object/'+encoded||location.hash==='#market/public/'+encoded)return location.pathname+location.hash;
 }
 return null;
}

// One native player, only while the exact asset route is opening. Its existing
// playback owner keeps any mounted SDK material alive until the new view exits.
function clear(){
 if(!pending)return;
 const previous=pending;
 pending=undefined;
 window.removeEventListener('receiz-bank:surface',leave);
 window.removeEventListener('popstate',leave);
 window.removeEventListener('pagehide',discard);
 return previous;
}
function discard(){clear()?.release();}
function leave(){if(pending&&pending.path!==location.pathname&&pending.path!==location.pathname+location.hash)discard();}
export function passVideo(id:string|undefined,digest:string|null,url:string,video:HTMLVideoElement,release:()=>void){
 if(!id||!digest||video.error||!video.getAttribute('src'))return false;
 const path=videoDestination(id);
 if(!path)return false;
 clear()?.release();
 pending={path,digest,url,video,release};
 window.addEventListener('receiz-bank:surface',leave);
 window.addEventListener('popstate',leave);
 window.addEventListener('pagehide',discard);
 return true;
}
export function takeVideo(id:string|undefined,digest:string,url:string):Player|undefined{
 if(!id)return;
 const path=videoDestination(id);
 if(!path)return;
 const current=activeFeed(id,digest,url);
 if(current){
  discard();
  current.taken=true;
  feed=undefined;
  current.video.pause();
  return current;
 }
 const carried=clear();
 if(carried){
  if(carried.path===path&&carried.digest===digest&&carried.url===url&&!carried.video.error)return carried;
  carried.release();
 }
 return filmPlayer(id,digest)?.take();
}

// The static Learn player and the asset runtime share the existing document
// router. This is a transient presentation lease, never persisted in history.
type FilmPlayer={path:string;digest:string;take:()=>Player|undefined};
function filmPlayer(id:string,digest:string){
 const router=document.getElementById('receiz-navigation') as (HTMLElement&{filmPlayer?:FilmPlayer})|null;
 const film=router?.filmPlayer;
 return film&&film.path===assetPagePath(id)&&film.digest===digest?film:undefined;
}
export function hasVideoHandoff(id:string|undefined,digest:string,url:string){
 if(!id||typeof document==='undefined')return false;
 const path=videoDestination(id);
 return !!path&&(!!activeFeed(id,digest,url)||!!filmPlayer(id,digest)||!!pending&&pending.path===path&&pending.url===url&&pending.digest===digest);
}
