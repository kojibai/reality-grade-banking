/** Private wakeups carry no balance. Only the normal authenticated holding
 * reader admits an incoming position. Keep at most one trailing revision. */
export function observeCurrencyDelivery(input:{
  lifetime:AbortSignal;
  open(signal:AbortSignal):Promise<Response>;
  reconcile(revision:string):Promise<void>;
  fallback():Promise<void>;
}){
  let closed=false,away=false,attempt=0,resume=false,controller:AbortController|undefined;
  let retry:ReturnType<typeof setTimeout>|undefined;
  let seen='',pending='',reading='';
  const visible=()=>!closed&&!away&&!input.lifetime.aborted&&!document.hidden&&navigator.onLine!==false;
  const disconnect=()=>{clearTimeout(retry);controller?.abort();};
  async function drain(){
    if(reading)return;
    while(visible()&&pending){
      reading=pending;pending='';
      try{await input.reconcile(reading);seen=reading;}
      catch{controller?.abort();return;}
      finally{reading='';}
    }
  }
  async function connect(){
    if(!visible()||controller)return;
    const current=controller=new AbortController();
    const {signal}=current;
    let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
    let rotate=false,ready=false;
    const cancel=()=>{void reader?.cancel().catch(()=>{});};
    try{
      const response=await input.open(signal);
      if(response.status===400||response.status===403||response.status===404)attempt=5;
      if(signal.aborted||!response.ok||!response.headers.get('content-type')?.startsWith('text/event-stream')||!response.body){
        await response.body?.cancel();return;
      }
      reader=response.body.getReader();
      signal.addEventListener('abort',cancel,{once:true});
      const decoder=new TextDecoder();
      let buffer='';
      while(visible()&&!signal.aborted){
        const chunk=await reader.read();
        if(chunk.done||signal.aborted)break;
        buffer=(buffer+decoder.decode(chunk.value,{stream:true})).replace(/\r\n/g,'\n');
        if(buffer.length>65536)throw Error('CURRENCY_DELIVERY_CAPACITY');
        let end;
        while((end=buffer.indexOf('\n\n'))>=0){
          const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);
          if(!frame.startsWith('data:'))continue;
          const event=JSON.parse(frame.slice(5));
          if(event?.type==='ready'){ready=true;continue;}
          if(event?.type==='reconnect'){rotate=ready;return;}
          if(event?.type==='unavailable')return;
          const revision=event?.revision;
          if(event?.type==='changed'&&typeof revision==='string'&&/^[a-f0-9]{64}$/.test(revision)
            &&revision!==seen&&revision!==reading&&revision!==pending){
            pending=revision;void drain();
          }
        }
      }
    }catch{/* Delivery never clears held positions. */}
    finally{
      signal.removeEventListener('abort',cancel);
      cancel();reader?.releaseLock();controller=undefined;
      if(visible()){
        if(rotate)attempt=0;
        else if(!signal.aborted&&!ready&&(attempt===0||attempt>=5))void input.fallback().catch(()=>{});
        const delay=rotate||resume?0:Math.min(60000,2000*2**Math.min(attempt++,5));
        resume=false;
        retry=setTimeout(connect,delay);
      }
    }
  }
  function hide(){away=true;disconnect();}
  function wake(){
    away=false;
    if(!visible()){disconnect();return;}
    clearTimeout(retry);
    if(controller?.signal.aborted)resume=true;
    else if(!controller)void connect();
  }
  function stop(){
    if(closed)return;
    closed=true;disconnect();
    input.lifetime.removeEventListener('abort',stop);
    document.removeEventListener('visibilitychange',wake);
    removeEventListener('offline',disconnect);removeEventListener('online',wake);
    removeEventListener('pagehide',hide);removeEventListener('pageshow',wake);
  }
  if(!input.lifetime.aborted){
    input.lifetime.addEventListener('abort',stop,{once:true});
    document.addEventListener('visibilitychange',wake);
    addEventListener('offline',disconnect);addEventListener('online',wake);
    addEventListener('pagehide',hide);addEventListener('pageshow',wake);
    void connect();
  }
  return stop;
}
