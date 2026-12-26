// @vitest-environment happy-dom
import {afterEach,expect,it,vi} from 'vitest';
import {observeCurrencyDelivery} from '../src/receiz/currency-delivery';
import {readCurrencyDisplay} from '../src/receiz/currency-display';

afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();});

it('coalesces bursts, repairs reconnects and tears down every reader on hide and identity close',async()=>{
 vi.useFakeTimers();
 vi.spyOn(document,'hidden','get').mockReturnValue(false);
 const lifetime=new AbortController();
 let send!:(id:string)=>void,release!:()=>void;
 const cancel=vi.fn(),fallback=vi.fn(async()=>{});
 const open=vi.fn(async()=>new Response(new ReadableStream<Uint8Array>({
   start(controller){
     const emit=(data:string)=>controller.enqueue(new TextEncoder().encode(data));
     emit('data: {"type":"ready"}\r\n\r\n');
     send=id=>{emit('data: '+JSON.stringify({type:'changed',revision:id})+'\r');emit('\n\r\n');};
   },cancel,
 }),{headers:{'content-type':'text/event-stream'}}));
 const reconcile=vi.fn(async()=>{}).mockImplementationOnce(()=>new Promise<void>(resolve=>{release=resolve;}));
 const stop=observeCurrencyDelivery({open,lifetime:lifetime.signal,reconcile,fallback});
 const tick=()=>vi.advanceTimersByTimeAsync(0);
 try{
   await tick();
   send('invalid');await tick();expect(reconcile).not.toHaveBeenCalled();
   send('a'.repeat(64));await tick();
   for(let i=0;i<100;i++)send(i.toString(16).padStart(64,'0'));
   await tick();expect(reconcile).toHaveBeenCalledTimes(1);
   release();await tick();expect(reconcile).toHaveBeenCalledTimes(2);
   dispatchEvent(new Event('pagehide'));await tick();
   expect(cancel).toHaveBeenCalledTimes(1);
   await vi.advanceTimersByTimeAsync(120000);
   expect(open).toHaveBeenCalledTimes(1);
   dispatchEvent(new Event('pageshow'));await tick();
   send('63'.padStart(64,'0'));await tick();expect(reconcile).toHaveBeenCalledTimes(2);
   send('f'.repeat(64));await tick();expect(reconcile).toHaveBeenCalledTimes(3);
   lifetime.abort();await tick();expect(cancel).toHaveBeenCalledTimes(2);
   await vi.advanceTimersByTimeAsync(120000);expect(open).toHaveBeenCalledTimes(2);
   expect(fallback).not.toHaveBeenCalled();
 }finally{stop();}
});

it('projects only the bounded display for this account and rejects malformed or duplicate positions',()=>{
 const row={id:'a'.repeat(64),title:'Field',symbol:'FIELD',quantity:'1000000',kai:'120',price:'5',basis:'2'};
 const display={ownerUid:'owner',walletUnits:'1',basis:null,rows:[row]};
 expect(readCurrencyDisplay({...display,rows:[{...row,executionDigest:'never'}]},'owner')).toEqual(display);
 expect(readCurrencyDisplay(display,'other')).toBeUndefined();
 const mixed={...display,basis:null,walletUnits:'2',partial:{quantity:'1000000',cost:'83'}};
 expect(readCurrencyDisplay(mixed,'owner')?.partial).toEqual(mixed.partial);
 for(const quantity of ['0','-1','2000000','9999999','1.5']){
   expect(readCurrencyDisplay({...mixed,partial:{quantity,cost:'83'}},'owner')?.partial).toBeUndefined();
 }
 expect(readCurrencyDisplay({...display,rows:[row,row]},'owner')).toBeUndefined();
 expect(readCurrencyDisplay({...display,rows:[{...row,quantity:'-10'}]},'owner')).toBeUndefined();
});
