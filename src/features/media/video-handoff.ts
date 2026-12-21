import {assetPagePath} from '../../receiz/public-asset-page';

type Player={video:HTMLVideoElement;release:()=>void};
type FeedPlayer=Player&{id:string;digest:string;url:string;origin:string;resume:boolean};
type Pending=Player&{path:string;digest:string;url:string;fromFeed?:FeedPlayer;returning?:boolean};
let pending:Pending|undefined;
let feed:(FeedPlayer&{taken:boolean})|undefined;
let borrowed:(FeedPlayer&{returned?:boolean})|undefined;
const route=()=>location.pathname+location.hash;

// Feed and the asset can commit in either order, in both directions. Transfer
// the original release function, never a chain of previous owners or players.
export function registerFeedVideo(id:string,digest:string|null,url:string,video:HTMLVideoElement,release:()=>void){
 if(!digest)return ()=>{video.pause();release();};
 const entry={id,digest,url,video,release,origin:route(),resume:false,taken:false};
 feed=entry;
 return ()=>{
  if(entry.taken)return;
  if(feed===entry)feed=undefined;
  entry.resume=!video.paused;
  video.pause();
  if(!passVideo(id,digest,url,video,release,entry))release();
 };
}
function matches<T extends FeedPlayer>(player:T|undefined,id:string,digest:string|null,url:string){
 return player&&player.id===id&&player.digest===digest&&player.url===url&&!player.video.error&&player.video.getAttribute('src')?player:undefined;
}
function lend(entry:FeedPlayer&{returned?:boolean}):Player{
 borrowed=entry;
 return {video:entry.video,release(){
  if(entry.returned)return;
  if(borrowed!==entry){entry.release();return;}
  borrowed=undefined;
  if(route()!==entry.origin||entry.video.error){entry.release();return;}
  park({video:entry.video,release:entry.release,url:entry.url,digest:entry.digest,path:entry.origin,fromFeed:entry,returning:true});
 }};
}
export function resumeFeedVideo(id:string,digest:string|null,url:string){
 if(borrowed?.origin===route()){
  const player=borrowed;
  borrowed=undefined;
  if(!matches(player,id,digest,url))return;
  player.returned=true;
  return player;
 }
 if(!pending?.returning)return;
 const previous=clear()!;
 if(previous.path===route()&&matches(previous.fromFeed,id,digest,url))return previous.fromFeed;
 previous.release();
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

// Cover the gap between unmount and mount in either direction. Abandoning
// the target releases the existing material even if no new player mounts.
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
function park(player:Pending){
 discard();
 pending=player;
 window.addEventListener('receiz-bank:surface',leave);
 window.addEventListener('popstate',leave);
 window.addEventListener('pagehide',discard);
}
export function passVideo(id:string|undefined,digest:string|null,url:string,video:HTMLVideoElement,release:()=>void,fromFeed?:FeedPlayer){
 if(!id||!digest||video.error||!video.getAttribute('src'))return false;
 const path=videoDestination(id);
 if(!path)return false;
 park({path,digest,url,video,release,fromFeed});
 return true;
}
export function takeVideo(id:string|undefined,digest:string,url:string):Player|undefined{
 if(!id)return;
 const path=videoDestination(id);
 if(!path)return;
 const current=matches(feed,id,digest,url);
 if(current){
  discard();
  current.taken=true;
  current.resume=!current.video.paused;
  feed=undefined;
  current.video.pause();
  return lend(current);
 }
 const carried=clear();
 if(carried){
  if(!carried.returning&&carried.path===path&&carried.digest===digest&&carried.url===url&&!carried.video.error)return carried.fromFeed?lend(carried.fromFeed):carried;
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
 return !!path&&(!!matches(feed,id,digest,url)||!!filmPlayer(id,digest)||!!pending&&pending.path===path&&pending.url===url&&pending.digest===digest);
}
