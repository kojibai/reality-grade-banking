// @vitest-environment happy-dom
import {act} from 'react';import {createRoot} from 'react-dom/client';import {afterEach,expect,it,vi} from 'vitest';
import CounterRegister from '../src/features/account/counter/CounterRegister';
import {createCounterRegister,type CounterRegisterState,type CounterCatalogTransport} from '../src/receiz/counter/controller';
import {createMerchantCounter} from '../src/receiz/merchant-counter';import {emptyCart,freezeLine,type CounterOffering} from '../src/receiz/counter/domain';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});const uid='10000000-0000-4000-8000-000000000002',owner='a'.repeat(64),item:CounterOffering={id:'demo-item',name:'Synthetic item',category:'General',unit:'each',kind:'item',favorite:false,archived:false,variants:[{id:'demo-variant',name:'Standard',priceUsdCents:'500',sku:'',barcode:'',stockMicros:null,lowStockMicros:'0'}],modifiers:[]};
function deferred<T=void>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return{promise,resolve};}const cleanups:Array<()=>Promise<void>>=[];afterEach(async()=>{for(const c of cleanups.splice(0).reverse())await c();vi.restoreAllMocks();});
async function settle(check:()=>boolean){for(let i=0;i<100&&!check();i++)await act(async()=>{await new Promise(r=>setTimeout(r,2));});expect(check()).toBe(true);}
function fixture(o:{readGate?:{promise:Promise<void>};writeGate?:{promise:Promise<void>};failWrite?:()=>boolean;openGate?:{promise:Promise<void>};cart?:CounterRegisterState['cart']}={}){
 let stored:CounterRegisterState={schema:'bank.counter-register.v1',identityDigest:owner,accountUid:uid,revision:1,catalogRevision:1,items:[structuredClone(item)],reserved:{},cart:o.cart??emptyCart(),drafts:[],sales:[]},merchant:unknown=null,current=true;const writes:CounterRegisterState[]=[],checkout=vi.fn(async()=>{}),read=vi.fn(async()=>{await o.readGate?.promise;return{revision:1,items:[structuredClone(item)],reserved:{}};});
 const remote:CounterCatalogTransport={read,save:vi.fn(async v=>({revision:2,items:v.items,reserved:{}})),open:vi.fn(async()=>{await o.openGate?.promise;return{revision:2,items:[],reserved:{},status:'open' as const};}),cancel:vi.fn(async()=>({revision:2,items:[],reserved:{},status:'cancelled' as const}))},assertCurrent=()=>{if(!current)throw Error('Owner closed');},store={read:async()=>structuredClone(stored),write:async(next:CounterRegisterState,expected:unknown)=>{await o.writeGate?.promise;if(o.failWrite?.())throw Error('Synthetic local save failed');expect(stored).toEqual(expected);stored=structuredClone(next);writes.push(structuredClone(next));}};
 const api=createCounterRegister({identityDigest:owner,accountUid:uid,username:'synthetic',assertCurrent,remote,store,checkout}),counter=createMerchantCounter({identityDigest:owner,accountUid:uid,username:'synthetic',assertCurrent,receive:{check:async()=>[],unresolved:()=>false,remember(){}},store:{read:async()=>merchant,write:async next=>{merchant=next;}},lock:work=>work(),createRegister:async()=>api});cleanups.push(async()=>{counter.dispose();api.dispose();});return{api,counter,remote,read,writes,checkout,store,get stored(){return structuredClone(stored);},close(){current=false;}};
}
async function render(f:ReturnType<typeof fixture>){const host=document.createElement('div'),root=createRoot(host),onBack=vi.fn(),onCheckout=vi.fn();document.body.append(host);cleanups.push(async()=>{await act(async()=>root.unmount());host.remove();});await act(async()=>root.render(<CounterRegister counter={f.counter} onBack={onBack} onCheckout={onCheckout}/>));return{host,root,onBack,onCheckout};}
async function click(host:HTMLElement,label:string){const b=[...host.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent?.trim()===label);expect(b,label).toBeTruthy();await act(async()=>b!.click());}async function loaded(ui:{host:HTMLElement}){await settle(()=>!!ui.host.querySelector('[aria-label="Back to Counter"]'));}function canExit(api:ReturnType<typeof createCounterRegister>){return(api as typeof api&{canExit?:()=>boolean}).canExit?.();}
it('returns immediately from a pristine retained register while its one first read remains pending, also on warm reopen',async()=>{const gate=deferred(),f=fixture({readGate:gate}),ui=await render(f);await loaded(ui);const h=history.length;await click(ui.host,'Back to Counter');expect(ui.onBack).toHaveBeenCalledOnce();expect(f.read).toHaveBeenCalledOnce();expect(f.writes).toHaveLength(0);expect(f.remote.save).not.toHaveBeenCalled();expect(f.remote.open).not.toHaveBeenCalled();expect(f.checkout).not.toHaveBeenCalled();expect(history.length).toBe(h);await act(async()=>ui.root.render(<CounterRegister counter={f.counter} onBack={ui.onBack} onCheckout={ui.onCheckout} visible={false}/>));await act(async()=>ui.root.render(<CounterRegister counter={f.counter} onBack={ui.onBack} onCheckout={ui.onCheckout}/>));await click(ui.host,'Back to Counter');expect(ui.onBack).toHaveBeenCalledTimes(2);expect(f.read).toHaveBeenCalledOnce();await act(async()=>{gate.resolve();await f.api.sync();});expect(f.writes).toHaveLength(1);});
it('waits for dirty cart and quantity bytes to be durable, then reopens the exact draft',async()=>{const gate=deferred(),f=fixture({writeGate:gate}),ui=await render(f);await loaded(ui);const cart={...emptyCart(),customer:'Synthetic customer',note:'Complete draft',lines:[freezeLine(item,'demo-variant','2000000',[],'line')]};await act(async()=>{f.api.updateCart(cart);void f.api.quantity('line','3000000');});await click(ui.host,'Back to Counter');expect(ui.onBack).not.toHaveBeenCalled();expect(canExit(f.api)).toBe(false);await act(async()=>{gate.resolve();await f.api.flush();});await settle(()=>ui.onBack.mock.calls.length===1);expect(f.stored.cart).toEqual({...cart,lines:[{...cart.lines[0],quantityMicros:'3000000'}]});const reopened=createCounterRegister({identityDigest:owner,accountUid:uid,username:'synthetic',assertCurrent(){},remote:f.remote,checkout:f.checkout,store:f.store});await reopened.ready;expect(reopened.snapshot().cart).toEqual(f.stored.cart);reopened.dispose();});
it('keeps a failed local save actionable and refuses exit until the same draft saves on retry',async()=>{let fail=false;const f=fixture({failWrite:()=>fail}),ui=await render(f);await loaded(ui);await act(async()=>{await f.api.sync();});fail=true;const cart={...f.api.snapshot().cart,customer:'Retry customer',note:'Never lose this draft'};await act(async()=>f.api.updateCart(cart));await click(ui.host,'Back to Counter');expect(ui.onBack).not.toHaveBeenCalled();expect(ui.host.querySelector('[role=status]')?.textContent).toContain('Synthetic local save failed');expect(f.api.snapshot().cart).toEqual(cart);expect(canExit(f.api)).toBe(false);fail=false;await click(ui.host,'Back to Counter');await settle(()=>ui.onBack.mock.calls.length===1);expect(f.stored.cart).toEqual(cart);});
it('preserves flush ordering behind the remote read while distinguishing pristine exit readiness',async()=>{const gate=deferred(),f=fixture({readGate:gate});await f.api.ready;const sync=f.api.sync();expect(canExit(f.api)).toBe(true);let done=false;const flush=f.api.flush().then(()=>{done=true;});await Promise.resolve();expect(done).toBe(false);expect(canExit(f.api)).toBe(false);gate.resolve();await sync;await flush;expect(done).toBe(true);expect(canExit(f.api)).toBe(true);});
it('does not bypass an accepted queued item mutation or a durably pending checkout',async()=>{const readGate=deferred(),openGate=deferred(),f=fixture({readGate,openGate,cart:{...emptyCart(),lines:[freezeLine(item,'demo-variant','1000000',[],'line')]}}),ui=await render(f);await loaded(ui);const save=f.api.saveItem({...item,name:'Accepted offering'});expect(canExit(f.api)).toBe(false);await click(ui.host,'Back to Counter');expect(ui.onBack).not.toHaveBeenCalled();readGate.resolve();await act(async()=>{await save;await f.api.flush();});await settle(()=>ui.onBack.mock.calls.length===1);expect(f.remote.save).toHaveBeenCalledOnce();const checkout=f.api.checkout();expect(canExit(f.api)).toBe(false);await settle(()=>!!f.stored.pendingCheckout);await click(ui.host,'Back to Counter');expect(ui.onBack).toHaveBeenCalledOnce();expect(f.checkout).not.toHaveBeenCalled();openGate.resolve();await act(async()=>{await checkout;await f.api.flush();});await settle(()=>ui.onBack.mock.calls.length===2);expect(f.remote.open).toHaveBeenCalledOnce();expect(f.checkout).toHaveBeenCalledOnce();expect(f.stored.pendingCheckout).toBeUndefined();expect(f.stored.sales).toHaveLength(1);});
it('keeps loading and subpage Back local and uses flush when readiness is unknown',async()=>{const f=fixture(),ui=await render(f);await loaded(ui);await click(ui.host,'Custom item');await click(ui.host,'Back to register');expect(ui.onBack).not.toHaveBeenCalled();const gate=deferred(),flush=vi.spyOn(f.api,'flush').mockImplementation(()=>gate.promise);Object.defineProperty(f.api,'canExit',{value:undefined,configurable:true});await click(ui.host,'Back to Counter');expect(flush).toHaveBeenCalledOnce();expect(ui.onBack).not.toHaveBeenCalled();await act(async()=>gate.resolve());expect(ui.onBack).toHaveBeenCalledOnce();const pending=deferred<ReturnType<typeof createCounterRegister>>(),loading={...f.counter,register:()=>pending.promise};await act(async()=>ui.root.render(<CounterRegister key="loading" counter={loading} onBack={ui.onBack} onCheckout={ui.onCheckout}/>));await click(ui.host,'Counter');expect(ui.onBack).toHaveBeenCalledTimes(2);await act(async()=>pending.resolve(f.api));});
it('suppresses a prior owner Back completion and refuses closed-owner readiness',async()=>{const gate=deferred(),f=fixture({readGate:gate,failWrite:()=>true}),next=fixture(),ui=await render(f);await loaded(ui);await act(async()=>f.api.updateCart({...emptyCart(),note:'Prior owner draft'}));await click(ui.host,'Back to Counter');expect(ui.onBack).not.toHaveBeenCalled();const nextBack=vi.fn();await act(async()=>ui.root.render(<CounterRegister counter={next.counter} onBack={nextBack} onCheckout={ui.onCheckout}/>));await loaded(ui);await act(async()=>{gate.resolve();await f.api.flush().catch(()=>{});});expect(ui.onBack).not.toHaveBeenCalled();expect(nextBack).not.toHaveBeenCalled();expect(ui.host.querySelector('[role=status]')?.textContent??'').not.toContain('Synthetic local save failed');f.close();expect(()=>canExit(f.api)).toThrow('Owner closed');});

it('blocks stale sales until each draft is valid and reuses unchanged totals',async()=>{
 const cart={...emptyCart(),lines:[freezeLine(item,'demo-variant','4000000',[],'line')]};
 const f=fixture({cart}),ui=await render(f);
 await loaded(ui);
 await click(ui.host,'Review current sale');
 const quantity=vi.spyOn(f.api,'quantity'),adjust=vi.spyOn(f.api,'updateCart');
 const field=(selector:string)=>ui.host.querySelector<HTMLInputElement>(selector)!;
 const edit=async(selector:string,value:string)=>{
  const input=field(selector);
  await act(async()=>{
   input.focus();
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value);
   input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await act(async()=>input.blur());
 };
 const actions=(disabled:boolean)=>{
  const checkout=ui.host.querySelector<HTMLButtonElement>('.register-wide')!;
  const save=[...ui.host.querySelectorAll('button')].find(b=>b.textContent==='Save cart for later')!;
  expect(checkout.disabled).toBe(disabled);
  expect(save.disabled).toBe(disabled);
 };
 const qty='.register-cart-lines input',discount='.register-details label:first-child input',tax='.register-details label:nth-of-type(2) input',tip='.register-details label:nth-of-type(4) input';
 await edit(qty,'4.000000');
 await edit(discount,'0');
 expect(quantity).not.toHaveBeenCalled();
 expect(adjust).not.toHaveBeenCalled();
 await edit(discount,'5');
 expect(ui.host.querySelector('.register-total')?.textContent).toContain('$15.00');
 const kind=ui.host.querySelector<HTMLSelectElement>('.register-details select')!;
 await act(async()=>{kind.value='percent';kind.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(field(discount).value).toBe('5');
 expect(ui.host.querySelector('.register-total')?.textContent).toContain('$19.00');
 expect(adjust).toHaveBeenCalledTimes(2);
 await edit(qty,'1.0000001');actions(true);
 await edit(tax,'101');await edit(tip,'bad');
 await edit(qty,'4');actions(true);
 await edit(tax,'0');actions(true);
 await edit(tip,'0');actions(false);
 await edit(discount,'101');actions(true);
 await click(ui.host,'Create checkout · $19.00');
 expect(f.remote.open).not.toHaveBeenCalled();
 await edit(discount,'5');actions(false);
 const gate=deferred();
 quantity.mockImplementationOnce(async()=>{await gate.promise;throw Error('There is not enough available stock.');});
 await edit(qty,'8');actions(true);
 await act(async()=>gate.resolve());actions(true);
 expect(ui.host.textContent).toContain('not enough available stock');
 await edit(qty,'2');actions(false);
 expect(quantity).toHaveBeenCalledTimes(2);
 await click(ui.host,'Create checkout · $9.50');
 await settle(()=>ui.onCheckout.mock.calls.length===1);
 expect(f.remote.open).toHaveBeenCalledOnce();
 expect(f.read).toHaveBeenCalledOnce();
});
