import {afterEach,expect,it,vi} from 'vitest';
import {batchSize,receiveSnapshot,sendSnapshot,type LedgerMessage} from '../src/receiz/public-network-transfer';
import {loadPublicNetworkSeed} from '../src/receiz/public-network-tasks';
import type {PublicNetworkCache} from '../src/receiz/public-network-cache';

const local=vi.hoisted(()=>vi.fn());
vi.mock('../src/receiz/public-network-cache',()=>({loadPublicNetworkSeed:local}));
afterEach(()=>{vi.unstubAllGlobals();local.mockReset();});

it('transfers one batch at a time and publishes coverage only with the complete ordered history',()=>{
  const value:PublicNetworkCache={
    capturedAt:null,inspectionVersion:5,
    coverage:[{source:'actions',complete:true,anchorIds:['actions:0']}],
    records:Array.from({length:batchSize*2+1},(_,i)=>({id:'actions:'+i})) as PublicNetworkCache['records']
  };
  const pending:LedgerMessage[]=[],complete=vi.fn();
  const advance=sendSnapshot(value,message=>pending.push(structuredClone(message)));
  const receive=receiveSnapshot(advance,complete);
  for(const kind of ['start','rows','rows','rows']){
    expect(complete).not.toHaveBeenCalled();
    expect(pending).toHaveLength(1);
    const message=pending.shift()!;
    expect(message.kind).toBe(kind);
    if(message.kind==='rows')expect(message.rows.length).toBeLessThanOrEqual(batchSize);
    receive(message);
  }
  expect(pending).toHaveLength(0);
  expect(complete).toHaveBeenCalledExactlyOnceWith(value);
});

function worker(){
  const terminate=vi.fn(),postMessage=vi.fn();
  let instance:Worker;
  vi.stubGlobal('Worker',class {
    constructor(){instance=this as unknown as Worker;}
    terminate=terminate;
    postMessage=postMessage;
  });
  return {terminate,postMessage,emit:(data:LedgerMessage)=>instance.onmessage!(new MessageEvent('message',{data}))};
}

it('terminates an interrupted read without starting a second seed request',async()=>{
  const w=worker(),controller=new AbortController();
  const result=loadPublicNetworkSeed(controller.signal);
  w.emit({kind:'start',header:{capturedAt:null,coverage:[]},count:3});
  expect(w.postMessage).toHaveBeenLastCalledWith({kind:'next'});
  controller.abort();
  expect(await result).toBeNull();
  expect(w.terminate).toHaveBeenCalledOnce();
  expect(local).not.toHaveBeenCalled();
});
it('releases a worker on an unavailable source and never retries an empty result',async()=>{
  const w=worker(),result=loadPublicNetworkSeed();
  w.emit({kind:'empty'});
  expect(await result).toBeNull();
  expect(w.terminate).toHaveBeenCalledOnce();
  expect(local).not.toHaveBeenCalled();
});
it('uses the same bounded reader when workers are unavailable',async()=>{
  vi.stubGlobal('Worker',class {constructor(){throw Error('blocked');}});
  const value={capturedAt:null,records:[],coverage:[]};
  local.mockResolvedValue(value);
  expect(await loadPublicNetworkSeed()).toBe(value);
  expect(local).toHaveBeenCalledOnce();
});
