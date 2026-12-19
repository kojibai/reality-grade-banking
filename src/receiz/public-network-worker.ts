import {loadPublicNetworkCache,loadPublicNetworkSeed,savePublicNetworkCache} from './public-network-cache';
import {receiveSnapshot,sendSnapshot,type LedgerMessage} from './public-network-transfer';

const send=(message:LedgerMessage)=>self.postMessage(message);
const failed=()=>send({kind:'failed'});
let advance:(()=>void)|undefined;
const receive=receiveSnapshot(()=>send({kind:'next'}),value=>{
  void savePublicNetworkCache(value).then(ok=>send({kind:'saved',ok})).catch(failed);
});

self.onmessageerror=failed;
self.onmessage=async({data}:MessageEvent<LedgerMessage>)=>{
  try{
    if(data.kind==='cache'||data.kind==='seed'){
      const value=await (data.kind==='cache'?loadPublicNetworkCache():loadPublicNetworkSeed(undefined,true));
      if(value)advance=sendSnapshot(value,send);
      else send({kind:'empty'});
    }else if(data.kind==='next'&&advance)advance();
    else receive(data);
  }catch{failed();}
};
