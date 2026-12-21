// A film-only view of the same published editions. The build supplies the
// ordered titles, media paths and admitted asset links. No discovery fetch.
export function installFilmFeed(editions,styles){
 const icon=(d,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
 const openIcon=icon('M6 2h12M6 22h12M4 6h16v12H4zM10 9.5l4 2.5-4 2.5z');
 const byPath=new Map(editions.map((e,i)=>[e.path,i]));
 const circle='/creator-circle/intro',playback='/creator-circle/watch.mp4';
 let returningReel;
 // Only the clicked edition lends its native player. The destination still
 // admits playback itself. Neither a URL nor a history flag grants access.
 function offerFilm(link,video,reel=false){
  const film=editions[byPath.get(link.pathname)];
  const router=document.getElementById('receiz-navigation');
  if(!film||!video||video.error||!router?.pages)return false;
  const src=video.getAttribute('src');
  if(src!==film.media+'.mp4'&&!(film.media===circle&&src===playback))return false;
  router.filmPlayer?.discard();
  const life=new AbortController(),options={signal:life.signal};
  const detach=()=>{life.abort();delete router.filmPlayer;};
  const discard=()=>{
   detach();
   if(reel){video.removeAttribute('src');video.load();}
  };
  router.filmPlayer={path:film.path,digest:film.sourceDigest,discard,take(){
   if(video.error||video.getAttribute('src')!==src){discard();return;}
   detach();
   const marker=reel?null:document.createComment('film');
   const controls=video.controls;
   if(reel)returningReel={film,video};
   if(marker)video.replaceWith(marker);
   return {video,release(){
    if(reel){
     // Back can restore the reel before this surface finishes unmounting.
     if(returningReel?.video!==video)return;
     const entry=history.state?.filmReturn;
     if(entry?.feed&&entry.from===location.pathname&&entry.asset===film.path)return;
     returningReel=undefined;
     video.removeAttribute('src');video.load();
    }else if(marker?.isConnected){video.pause();video.controls=controls;marker.replaceWith(video);}
   }};
  }};
  window.addEventListener('receiz-bank:surface',()=>{if(location.pathname!==film.path)discard();},options);
  window.addEventListener('pagehide',discard,options);
  return true;
 }
 let prepared;
 function release(){
  if(!prepared)return;
  prepared.removeAttribute('src');prepared.load();prepared=undefined;
 }
 function prepare(e){
  if(!e.target.closest?.('[data-open-circle-film],[data-creator-explainer]')||prepared||navigator.connection?.saveData||document.querySelector('.bank-film-reel'))return;
  prepared=document.createElement('video');
  prepared.playsInline=true;prepared.preload='metadata';prepared.poster='/creator-circle/poster.webp';
  prepared.src=playback;
 }
 for(const event of ['pointerdown','focusin','pointerover'])document.addEventListener(event,prepare,{passive:true});
 window.addEventListener('pagehide',release);
 window.addEventListener('receiz-learn:page',release);
 function enhance(){
  for(const bar of document.querySelectorAll('.film-origin')){
   if(bar.querySelector('[data-film-feed]')||!byPath.has(bar.querySelector('[data-original]')?.getAttribute('href')))continue;
   const button=document.createElement('button');
   button.type='button';button.dataset.filmFeed='';button.title='Open film feed';
   button.setAttribute('aria-label',button.title);button.setAttribute('aria-haspopup','dialog');
   button.innerHTML=openIcon;
   bar.querySelector('[download]').before(button);
  }
 }
 function open(button,resume){
  if(document.querySelector('.bank-film-reel'))return;
  const dashboard=button.matches('[data-creator-explainer]');
  const bar=dashboard?button:button.closest('.film-origin');
  const source=dashboard?null:bar.closest('.day-stage,.film-edition,dialog,.film-watch,main');
  const origin=dashboard?editions.find(film=>film.media===circle)?.path:bar.querySelector('[data-original]').getAttribute('href');
  const first=byPath.get(resume?.asset??origin);if(first===undefined)return;
  const original=resume&&resume.asset!==origin?null:source?.querySelector('video');
  let position=resume?.time??(original?.currentTime||Number(original?.dataset.position)||0);
  original?.pause();
  const dialog=document.createElement('dialog');
  dialog.className='bank-film-reel';dialog.setAttribute('aria-label','Bankeiz film feed');
  dialog.innerHTML=`<style>${styles}</style>
   <div class="reel-head"><strong>Bankeiz films</strong><output></output><button aria-label="Close film feed" autofocus>${icon('M6 6l12 12M18 6 6 18')}</button></div>
   <div class="reel-track" tabindex="0" aria-label="Swipe through films"></div>
   <div class="reel-info"><div><small>@bankeiz</small><h2 aria-live="polite"></h2><a data-original>View Original ${icon('M5 19 19 5M6 5h13v13',16)}</a></div>
    <div class="reel-steps"><button aria-label="Previous film">${icon('M5 15l7-7 7 7')}</button><button aria-label="Next film">${icon('M5 9l7 7 7-7')}</button></div></div>`;
  const track=dialog.querySelector('.reel-track'),link=dialog.querySelector('a');
  const [close,prev,next]=dialog.querySelectorAll('button');
  const slots=editions.map(()=>track.appendChild(document.createElement('div')));
  const save=document.createElement('a');
  save.textContent='Save';save.download='intro.mp4';save.href=circle+'.mp4';
  save.setAttribute('aria-label','Save Original');save.className='reel-save';
  const retry=document.createElement('button');
  retry.type='button';retry.textContent='Play film';retry.className='reel-retry';retry.hidden=true;
  track.after(retry);
  const returned=resume&&returningReel?.film===editions[first]&&!returningReel.video.error?returningReel.video:null;
  if(returned){position=returned.currentTime;returningReel=undefined;}
  else if(returningReel){
   const stale=returningReel.video;
   returningReel=undefined;
   stale.removeAttribute('src');stale.load();
  }
  const video=returned??(editions[first].media===circle&&prepared&&!prepared.error?prepared:document.createElement('video'));
  if(video===prepared)prepared=undefined;else release();
  video.controls=true;video.playsInline=true;video.preload='auto';
  const captions=video.querySelector('track')??document.createElement('track');
  if(!captions.parentNode){captions.kind='captions';captions.srclang='en';captions.label='English';video.append(captions);}
  const life=new AbortController(),options={signal:life.signal};
  let current=-1;
  const rememberPosition=()=>{
   if(current===first&&original?.readyState&&video.readyState)original.currentTime=video.currentTime;
  };
  let playTicket=0;
  function play(){
   const ticket=++playTicket;
   retry.hidden=true;
   void video.play().catch(error=>{
    if(ticket===playTicket&&!life.signal.aborted&&error.name!=='AbortError'&&video.paused)retry.hidden=false;
   });
  }
  retry.onclick=()=>{if(video.error)video.load();play();};
  video.addEventListener('playing',()=>{retry.hidden=true;},options);
  video.addEventListener('error',()=>{
   if(video.getAttribute('src')===playback){video.src=circle+'.mp4';play();}
   else{retry.textContent='Retry film';retry.hidden=false;}
  },options);
  function select(i){
   if(i===current||!editions[i])return;
   const film=editions[i];
   if(current>=0){
    video.pause();
    if(current===first&&video.readyState)position=video.currentTime;
    rememberPosition();
    for(const n of [current-1,current,current+1])if(slots[n])slots[n].style.backgroundImage='';
   }
   const resuming=current<0&&!!returned;
   current=i;
   for(const n of [i-1,i+1])if(slots[n])slots[n].style.backgroundImage='url("'+editions[n].poster+'")';
   dialog.querySelector('output').textContent=(i+1)+' / '+slots.length;
   dialog.querySelector('h2').textContent=film.title;
   link.href=film.path;prev.disabled=i===0;next.disabled=i===slots.length-1;
   slots[i].append(video);
   video.setAttribute('aria-label',film.title);
   if(!resuming){video.poster=film.poster;captions.src=film.media+'.en.vtt';}
   if(film.media===circle)link.after(save);else save.remove();
   retry.textContent='Play film';
   const src=film.media===circle?playback:film.media+'.mp4';
   if(!resuming&&video.getAttribute('src')!==src)video.src=src;
   if(!resuming&&i===first&&position)video.currentTime=position;
   // Keep play in the initiating gesture and leave native playback available
   // when the browser declines autoplay on a later swipe.
   play();
  }
  function jump(i){
   if(!slots[i])return;
   track.scrollTo({top:slots[i].offsetTop,behavior:'instant'});select(i);
  }
  function finish(transfer=false){
   if(life.signal.aborted)return;
   life.abort();video.pause();
   rememberPosition();
   if(transfer!==true){video.removeAttribute('src');captions.removeAttribute('src');video.load();}
   dialog.close();dialog.remove();
  }
  dialog.addEventListener('close',finish,options);
  close.onclick=finish;prev.onclick=()=>jump(current-1);next.onclick=()=>jump(current+1);
  track.onscroll=()=>{if(track.clientHeight)select(Math.round(track.scrollTop/track.clientHeight));};
  dialog.onkeydown=e=>{
   if(e.target===video||e.altKey||e.ctrlKey||e.metaKey)return;
   if(['ArrowDown','PageDown','PageUp','ArrowUp'].includes(e.key)){
    e.preventDefault();jump(current+(e.key.endsWith('Down')?1:-1));
   }
  };
  link.onclick=e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
   remember(link,{origin,feed:true,dashboard,time:video.currentTime});
   finish(offerFilm(link,video,true));
  };
  for(const event of ['receiz-bank:surface','pagehide','popstate'])window.addEventListener(event,finish,options);
  bar.after(dialog);dialog.showModal();jump(first);
 }
 function remember(link,extra){
  const entry={asset:link.pathname,from:location.pathname,...extra};
  history.replaceState({...history.state,filmReturn:entry},'');
  // Standalone watch pages use a native document navigation. The player
  // position stays on this history entry. Only the return label crosses over.
  if(!document.getElementById('receiz-navigation')?.pages){
   try{sessionStorage.setItem('bankeiz.film.origin',JSON.stringify({asset:entry.asset,from:entry.from,feed:entry.feed}));}catch{}
  }
 }
 document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  const link=e.target.closest?.('.film-origin [data-original],[data-day-clip]');
  if(link){
   remember(link,{feed:false});
   const video=link.closest('.film-edition,.film-watch,.day-stage,dialog,main')?.querySelector('video');
   video?.pause();offerFilm(link,video);
  }
  const hero=e.target.closest?.('[data-open-circle-film]');
  const button=hero?hero.closest('.stage')?.querySelector('.film-origin [data-film-feed]'):e.target.closest?.('[data-film-feed]');
  if(button)open(button);
 },true);
 function restore(){
  const entry=history.state?.filmReturn;
  if(!entry||entry.from!==location.pathname)return;
  const bar=entry.dashboard?document.querySelector('[data-creator-explainer]'):[...document.querySelectorAll('.film-origin')].find(b=>b.querySelector('[data-original]')?.pathname===entry.origin);
  if(entry.feed&&(!bar||bar.closest('[hidden]')))return;
  const {filmReturn,...state}=history.state;
  history.replaceState(state,'');
  if(entry.feed)open(entry.dashboard?bar:bar.querySelector('[data-film-feed]'),entry);
 }
 enhance();restore();
 window.addEventListener('receiz-learn:page',enhance);
 for(const event of ['pageshow','popstate','receiz-bank:surface'])window.addEventListener(event,()=>queueMicrotask(restore));
 return button=>open(button);
}
