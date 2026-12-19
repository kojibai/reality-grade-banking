import type {PublicNetworkCache} from './public-network-cache';

// Only one bounded structured clone in flight. The recipient gets a complete
// projection or nothing, never a prefix with full-history coverage.
export const batchSize = 512;
export type LedgerMessage =
  | {kind:'cache'|'seed'|'next'|'failed'}
  | {kind:'saved'; ok:boolean}
  | {kind:'empty'}
  | {kind:'start'; header:Omit<PublicNetworkCache,'records'>; count:number}
  | {kind:'rows'; rows:PublicNetworkCache['records']};

export function sendSnapshot(value:PublicNetworkCache, send:(message:LedgerMessage)=>void) {
  const {records,...header}=value;
  let offset=0;
  send({kind:'start',header,count:records.length});
  return ()=>{
    const rows=records.slice(offset,offset+batchSize);
    offset+=rows.length;
    send({kind:'rows',rows});
  };
}

export function receiveSnapshot(next:()=>void, complete:(value:PublicNetworkCache)=>void) {
  let snapshot:PublicNetworkCache|undefined, remaining=0;
  return (message:LedgerMessage)=>{
    if(message.kind==='start'&&!snapshot){
      snapshot={...message.header,records:[]};
      remaining=message.count;
    }else if(message.kind==='rows'&&snapshot&&message.rows.length&&message.rows.length<=Math.min(remaining,batchSize)){
      snapshot.records.push(...message.rows);
      remaining-=message.rows.length;
    }else throw Error('Invalid Ledger transfer');
    if(remaining===0)complete(snapshot);
    else next();
  };
}
