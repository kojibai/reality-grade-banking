// One player per mounted Learn page. No viewer identity or affiliate state.
let current,metadata;
const stamp=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const storageKey='bankeiz.guide.day.v1';
function readPosition(){
 try{return Number(sessionStorage.getItem(storageKey))||0;}catch{return 0;}
}
function savePosition(seconds){
 try{if(seconds>0)sessionStorage.setItem(storageKey,String(seconds));else sessionStorage.removeItem(storageKey);}catch{/* A blocked session store leaves manual chapter navigation available. */}
}
function mount(root,signal){
 const find=s=>root.querySelector(s);
 const video=find('video'),play=find('[data-day-start]'),title=find('[data-day-title]'),count=find('[data-day-count]'),action=find('[data-day-action]');
 const results=find('.day-results'),search=find('input'),status=find('.day-status'),share=find('[data-day-share]'),reset=find('[data-day-reset]');
 const clip=find('[data-day-clip]');
 const buttons=new Map(),questions=new Map();
 for(const item of root.querySelectorAll('[data-day-question]')){
  const question=item.closest('details').querySelector('summary').textContent;
  questions.set(item.dataset.dayQuestion,(questions.get(item.dataset.dayQuestion)??'')+' '+question);
 }
 let chapters=[],selected,start=0,playing=false,seek=null,previous=-1;
 function show(row,index){
  if(!row||selected===row)return;
  if(selected)buttons.get(selected.id)?.removeAttribute('aria-current');
  selected=row;
  if(clip){
   clip.hidden=!row.original;
   if(row.original)clip.href=row.original;
   else clip.removeAttribute('href');
  }
  title.textContent=row.title;
  count.textContent=String(index+1).padStart(2,'0')+' / '+chapters.length+' · '+stamp(row.start);
  action.textContent=row.action+' →';action.href=row.href;
  share.textContent='Copy link';
  const button=buttons.get(row.id);
  button?.setAttribute('aria-current','time');
  if(button&&!search.value&&!results.contains(document.activeElement))results.scrollTop+=button.getBoundingClientRect().top-results.getBoundingClientRect().top-42;
 }
 function at(time){
  const i=chapters.findLastIndex(ch=>ch.start<=time+.001);
  show(chapters[i],i);
 }
 function choose(row){
  start=row.start;video.dataset.position=start;show(row,chapters.indexOf(row));
  play.textContent='▶ Watch from '+stamp(start);
  if(!playing)reset.hidden=start===0;
 }
 function jump(time){
  playing=true;start=time;seek=time;play.hidden=true;video.controls=true;reset.hidden=false;
  status.textContent='';
  if(!video.hasAttribute('src')||video.error){
   video.querySelector('track').src='/bankeiz-tour/day.en.vtt';
   video.src='/bankeiz-tour/day.mp4';
  }
  if(video.readyState>=1){video.currentTime=time;seek=null;}
  at(time);
  // Keep play in the original gesture for WebKit, even before metadata arrives.
  void video.play().catch(error=>{
   if(error.name!=='AbortError'&&video.paused)status.textContent='Use the player controls to continue, or save the film to watch offline.';
  });
 }
 function intoView(){
  const rect=video.getBoundingClientRect();
  if(rect.top<65||rect.bottom>innerHeight)video.scrollIntoView({block:'center'});
 }
 function pick(row){
  history.replaceState({...history.state,tourReturn:null},'','#tour='+row.id);
  choose(row);jump(row.start);intoView();
 }
 function fromLink(){
  if(!chapters.length||history.state?.tourReturn?.hash===location.hash)return;
  const target=chapters.find(x=>location.hash==='#tour='+x.id);
  if(!target)return;
  choose(target);
  if(playing){if(video.readyState>=1){video.currentTime=target.start;seek=null;}else seek=target.start;}
  root.scrollIntoView({block:'start'});
 }
 function filter(){
  const terms=search.value.trim().toLowerCase().split(/\s+/);
  let group='',n=0;const fragment=document.createDocumentFragment();
  const synonyms={'backup':'lost phone stolen broke change device restore access','calendar-booking':'bookings schedule appointment','creator-circle':'commission affiliate earn influencer signup','payments':'scam impersonation transfer QR','verification':'forgery copied edited fake','records':'receipt money received paid','credits':'plans allowance subscription','restart':'offline internet wifi phone','publication':'signing photo copyright protection'};
  for(const row of chapters){
   const haystack=(row.group+' '+row.id+' '+row.action+' '+row.title+(questions.get(row.id)??'')+' '+(synonyms[row.id]??'')).toLowerCase();
   if(!terms.every(term=>haystack.includes(term)))continue;
   if(group!==row.group){
    group=row.group;const heading=document.createElement('strong');heading.textContent=group;fragment.append(heading);
   }
   n++;fragment.append(buttons.get(row.id));
  }
  results.replaceChildren(fragment);results.scrollTop=0;
  if(!n)results.textContent='No match. Try “send”, “profile” or “backup”.';
 }
 const listen=(target,name,fn)=>target.addEventListener(name,fn,{signal});
 listen(play,'click',()=>jump(start));
 listen(reset,'click',()=>{history.replaceState({...history.state,tourReturn:null},'','#tour');savePosition(0);previous=-1;jump(0);});
 listen(video,'loadedmetadata',()=>{if(seek!==null){video.currentTime=seek;seek=null;}});
 listen(video,'timeupdate',()=>{
  if(seek!==null||!playing)return;
  at(video.currentTime);
  const bucket=Math.floor(video.currentTime/15);
  if(bucket!==previous&&bucket>0){previous=bucket;savePosition(video.currentTime);}
 });
 const pause=()=>{if(seek===null&&playing&&!video.ended&&video.currentTime>0)savePosition(video.currentTime);};
 listen(video,'pause',pause);listen(window,'pagehide',pause);
 listen(video,'ended',()=>savePosition(0));
 listen(video,'error',()=>{status.textContent='The film stopped loading. Try again or save the film.';play.textContent='Retry';start=video.currentTime||start;play.hidden=false;});
 // The retained router copies this state into the entry being left.
 // Preserve an exact paused position even after playback crossed chapters.
 listen(root,'click',event=>{
  const link=event.target.closest('a[href]');
  if(!link||link.hasAttribute('download')||link.pathname===location.pathname||event.defaultPrevented||
    event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const time=seek??(playing?video.currentTime:start);
  video.pause();
  history.replaceState({...history.state,tourReturn:{time,hash:location.hash,search:search.value,question:link.closest('details')?.querySelector('[data-day-question]')?.dataset.dayQuestion}},'');
 });
 listen(window,'receiz-bank:surface',()=>{
  if(root.closest('[hidden]'))video.pause();
 });
 listen(search,'input',filter);
 listen(window,'hashchange',fromLink);
 listen(share,'click',async()=>{
  if(!selected)return;
  const url=new URL('/learn/#tour='+selected.id,location.origin).href;
  try{await navigator.clipboard.writeText(url);share.textContent='Copied';}catch{status.textContent=url;}
 });
 listen(root,'click',e=>{
  const item=e.target.closest('button[data-day-question]');
  if(!item)return;
  const row=chapters.find(x=>x.id===item.dataset.dayQuestion);
  if(row)pick(row);else status.textContent='Chapter index unavailable. Try the linked guide.';
 });
 metadata??=fetch('/bankeiz-tour/chapters.json',{credentials:'omit'}).then(r=>{
  if(!r.ok)throw Error('guide');return r.json();
 }).catch(err=>{metadata=undefined;throw err;});
 metadata.then(data=>{
  if(signal.aborted)return;
  chapters=data.chapters;
  for(const row of chapters){
   const b=document.createElement('button'),t=document.createElement('span');
   t.textContent=stamp(row.start);b.type='button';b.append(t,row.title);
   b.onclick=()=>pick(row);buttons.set(row.id,b);
  }
  filter();
  if(playing){at(seek??video.currentTime);return;}
  const back=history.state?.tourReturn;
  const returning=back&&back.hash===location.hash;
  const saved=returning?back.time:readPosition();
  start=saved>0&&saved<data.duration-1?saved:0;
  if(returning){
   search.value=back.search??'';
   if(search.value)filter();
   for(const item of root.querySelectorAll('[data-day-question]')){
    if(item.dataset.dayQuestion===back.question)item.closest('details').open=true;
   }
  }
  video.dataset.position=start;
  if(start){play.textContent='▶ Resume · '+stamp(start);reset.hidden=false;}
  at(start);if(!returning)fromLink();
 }).catch(()=>{results.textContent='Index unavailable. Watch the film or use the links below.';});
 return ()=>{pause();video.pause();};
}
export function init(){
 const node=document.querySelector('[data-bank-tour]');
 if(current?.node===node)return;
 if(current){current.stop();current.events.abort();current=null;}
 if(!node)return;
 const events=new AbortController();
 current={node,events,stop:mount(node,events.signal)};
}
addEventListener('receiz-learn:page',init);
