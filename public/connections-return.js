(()=>{
 let theme;
 try{theme=localStorage.getItem('bankeiz.app.appearance')}catch{}
 document.documentElement.dataset.bankAppearance=theme==='dark'||(theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';
 const [ticket,id,extra]=location.hash.slice(1).split('.');
 history.replaceState(null,'',location.pathname);
 const paired=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id??'')&&extra===undefined;
 const status=document.getElementById('status'),back=document.querySelector('button');
 const valid=/^[a-zA-Z0-9_-]{43}$/.test(ticket);
 const failure=ticket==='cancelled'?'Connection cancelled. Return to Bankeiz.':
  ticket==='expired'?'This link expired or was already used. Check Connections in Bankeiz.':
  'The connection couldn’t be completed. Return to Bankeiz and try again.';
 if(!paired){status.textContent=failure;return}
 const name='bankeiz-connections-'+id,result=valid?ticket:ticket==='cancelled'?'cancelled':'failed';
 const origin=location.origin;
 let bus,done=false;
 function leave(){
  done=true;
  bus?.close();
  status.textContent=valid?'Return to Bankeiz to see your connection.':failure;
  window.close();
 }
 function wake(){
  if(done)return;
  // Wake an isolated or resumed tab. Never write a code or token to storage.
  try{localStorage.setItem(name,'ready');localStorage.removeItem(name)}catch{}
 }
 window.addEventListener('message',event=>{
  if(event.origin===origin&&event.data===name&&event.source)event.source.postMessage({name,result},origin);
 });
 window.addEventListener('pagehide',()=>bus?.close(),{once:true});
 status.textContent=valid?'Returning to Bankeiz…':failure;
 back.hidden=false;
 back.onclick=()=>{
  if(done)return window.close();
  wake();
  bus?.postMessage(result);
 };
 try{
  bus=new BroadcastChannel(name);
  bus.onmessage=event=>{if(event.data==='received'||event.data==='connected')leave()};
  bus.postMessage(result);
  // Only signal if a suspended tab missed the first delivery.
  requestAnimationFrame(()=>requestAnimationFrame(wake));
 }catch{wake()}
})();
