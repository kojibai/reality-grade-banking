// No opener access for external sites. Only the exact Bankeiz popup or its
// per-attempt channel returns a ticket. The server still requires the owner.
export function listenForConnection(popup:Window,id:string,receive:(result:string)=>void){
 const name='bankeiz-connections-'+id,origin=location.origin;
 let bus:BroadcastChannel|undefined,closed=false;
 function close(){
  if(closed)return;
  closed=true;
  bus?.close();
  window.removeEventListener('message',message);
  window.removeEventListener('storage',wake);
  window.removeEventListener('focus',resume);
 }
 function take(value:unknown){
  if(closed||typeof value!=='string'||!(/^[A-Za-z0-9_-]{43}$/.test(value)||value==='cancelled'||value==='failed'))return;
  try{bus?.postMessage('received')}catch{/* The window may already be closing. */}
  close();
  try{popup.close()}catch{/* A cross-origin navigation can sever the window handle. */}
  receive(value);
 }
 function message(event:MessageEvent){
  if(event.origin===origin&&event.source===popup&&event.data?.name===name)take(event.data.result);
 }
 function resume(){
  try{if(!closed&&!popup.closed)popup.postMessage(name,origin)}catch{/* A separated popup uses the channel. */}
 }
 function wake(event:StorageEvent){if(event.key===name&&event.newValue==='ready')resume()}
 try{
  bus=new BroadcastChannel(name);
  bus.onmessage=event=>take(event.data);
 }catch{/* The return page also supports origin-checked window messages. */}
 window.addEventListener('message',message);
 window.addEventListener('storage',wake);
 window.addEventListener('focus',resume);
 return {close};
}
