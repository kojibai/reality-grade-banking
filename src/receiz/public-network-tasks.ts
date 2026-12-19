import {loadPublicNetworkCache as readCache,loadPublicNetworkSeed as readSeed,savePublicNetworkCache as saveCache,type PublicNetworkCache} from './public-network-cache';
import {batchSize,receiveSnapshot,sendSnapshot,type LedgerMessage} from './public-network-transfer';

// Each worker owns one read or write and releases its parsed history immediately
// afterwards. Current rows and the coalescing write queue stay with the caller.
function run<T>(start:(send:(message:LedgerMessage)=>void, finish:(result:T)=>void)=>(message:LedgerMessage)=>void, signal?:AbortSignal):Promise<T>{
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./public-network-worker.ts',import.meta.url),{type:'module'});
    const close=()=>{
      signal?.removeEventListener('abort',fail);
      worker.terminate();
    };
    const fail=()=>{close();reject();};
    signal?.addEventListener('abort',fail,{once:true});
    worker.onerror=event=>{event.preventDefault();fail();};
    worker.onmessageerror=fail;
    try{
      const receive=start(message=>worker.postMessage(message),result=>{close();resolve(result);});
      worker.onmessage=({data}:MessageEvent<LedgerMessage>)=>{
        try{receive(data);}catch{fail();}
      };
    }catch{fail();}
  });
}

function read(kind:'cache'|'seed',signal?:AbortSignal){
  const local=()=>signal?.aborted?Promise.resolve(null):kind==='cache'?readCache():readSeed(signal);
  if(typeof Worker==='undefined'||signal?.aborted)return local();
  return run<PublicNetworkCache|null>((send,finish)=>{
    const receive=receiveSnapshot(()=>send({kind:'next'}),finish);
    send({kind});
    return message=>message.kind==='empty'?finish(null):receive(message);
  },signal).catch(local);
}

export const loadPublicNetworkCache=()=>read('cache');
export const loadPublicNetworkSeed=(signal?:AbortSignal)=>read('seed',signal);
export function savePublicNetworkCache(cache:PublicNetworkCache){
  if(typeof Worker==='undefined')return saveCache(cache);
  return saveCache(cache,(value,local)=>{
    if(value.records.length<=batchSize)return local();
    return run<boolean>((send,finish)=>{
      const advance=sendSnapshot(value,send);
      return message=>{
        if(message.kind==='next')advance();
        else if(message.kind==='saved')finish(message.ok);
        else throw Error('Ledger worker unavailable');
      };
    }).catch(local);
  });
}
