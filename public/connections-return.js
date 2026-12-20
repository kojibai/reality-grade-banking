(()=>{
 let theme;
 try{theme=localStorage.getItem('bankeiz.app.appearance')}catch{}
 document.documentElement.dataset.bankAppearance=theme==='dark'||(theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';
 const [ticket,id,extra]=location.hash.slice(1).split('.');
 history.replaceState(null,'',location.pathname);
 const paired=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id??'')&&extra===undefined;
 const ok=/^[a-zA-Z0-9_-]{43}$/.test(ticket)&&(paired||id===undefined);
 const failure=ticket==='cancelled'?'Connection cancelled. Return to Bankeiz.':
  ticket==='expired'?'This link expired or was already used. Check Connections in Bankeiz.':
  'The connection couldn’t be completed. Return to Bankeiz and try again.';
 document.getElementById('status').textContent=ok?'Return to Bankeiz to finish. If needed, enter this one-time code in the window you started from. Never share it.':failure;
 if(ok)document.querySelector('code').textContent=ticket;
 if(paired&&typeof BroadcastChannel!=='undefined'){
  const channel=new BroadcastChannel('bankeiz-connections-'+id);
  channel.onmessage=event=>{
   if(event.data!=='connected')return;
   document.querySelector('code').textContent='';
   document.getElementById('status').textContent='Connected. Return to Bankeiz.';
   channel.close();
   window.close();
  };
  channel.postMessage(ok?ticket:ticket==='cancelled'?'cancelled':'failed');
  if(!ok)channel.close();
  else window.addEventListener('pagehide',()=>channel.close(),{once:true});
 }
})();