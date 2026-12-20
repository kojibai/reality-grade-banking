import {profilePageUsername} from '../receiz/public-profile';
/** Navigation context stays in this tab's history; shared asset URLs stay canonical. */
export function assetReturnDestination(state:unknown,fallback='/explore/'){
 const value=state&&typeof state==='object'?(state as {assetReturnPath?:unknown}).assetReturnPath:null;
 const valid=(path:unknown):path is string=>typeof path==='string'&&path.length<256&&(/^\/#(?:market|assets|ledger|account)$/.test(path)||/^\/explore(?:\/[a-z]+)?\/$/.test(path)||/^\/feed\/?$/.test(path)||path==='/market-cap/'||!!profilePageUsername(path));
 const path=valid(value)?value:valid(fallback)?fallback:'/explore/',username=profilePageUsername(path);
 return{path,label:path.startsWith('/#')?({market:'Market',assets:'Assets',ledger:'History',account:'Account'}[path.slice(2)]??'Market'):username?'@'+username:/^\/feed\/?$/.test(path)?'Feed':path==='/market-cap/'?'Global Market Cap':'Explore'};
}

// Only an actual film jump supplies this flag. Ordinary assets, profiles
// and Market navigation retain their existing destinations.
export function filmReturnDestination(state:unknown){
 const {assetReturnPath:path,assetFilm:mode}=(state??{}) as {assetReturnPath?:unknown;assetFilm?:unknown};
 if((mode!=='Feed'&&mode!=='Film')||typeof path!=='string'||path.length>256||!/^\/(?:[a-z0-9-]+\/)+$/.test(path))return null;
 return {path,label:mode==='Feed'?'Film feed':path==='/learn/'?'Walkthrough':'Film'};
}

export function standaloneFilmReturn(){
 try{
  const raw=sessionStorage.getItem('bankeiz.film.origin');
  if(!raw||!document.referrer)return null;
  const ref=new URL(document.referrer),entry=JSON.parse(raw);
  if(ref.origin!==location.origin||entry.asset!==location.pathname||entry.from!==ref.pathname)return null;
  const value={assetReturnPath:entry.from,assetFilm:entry.feed?'Feed':'Film'};
  if(!filmReturnDestination(value))return null;
  sessionStorage.removeItem('bankeiz.film.origin');
  history.replaceState({...history.state,...value},'');
  return filmReturnDestination(value);
 }catch{return null;}
}
