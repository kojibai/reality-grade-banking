(()=>{
 let theme;
 try{theme=localStorage.getItem('bankeiz.app.appearance')}catch{}
 document.documentElement.dataset.bankAppearance=theme==='dark'||(theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';
 const [ticket,id]=location.hash.slice(1).split('.');
 history.replaceState(null,'',location.pathname);
 const ok=/^[a-zA-Z0-9_-]{43}$/.test(ticket);
 document.getElementById('status').textContent=ok?'Return to Bankeiz to finish. If needed, enter this one-time code in the window you started from. Never share it.':'Connection cancelled. Return to Bankeiz.';
 if(ok)document.querySelector('code').textContent=ticket;
 if(typeof BroadcastChannel!=='undefined'){
  const paired=/^[a-f0-9-]{36}$/.test(id??'');
  const channel=new BroadcastChannel('bankeiz-connections'+(paired?'-'+id:''));
  channel.onmessage=event=>{
   if(event.data!=='connected')return;
   document.querySelector('code').textContent='';
   document.getElementById('status').textContent='Connected. Return to Bankeiz.';
   channel.close();
   window.close();
  };
  channel.postMessage(ok?ticket:'cancelled');
  if(!paired||!ok)channel.close();
  else window.addEventListener('pagehide',()=>channel.close(),{once:true});
 }
})();