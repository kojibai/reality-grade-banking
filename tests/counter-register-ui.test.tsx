// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import CounterRegister from '../src/features/account/counter/CounterRegister';
import {createCounterRegister,type CounterRegisterState,type CounterCatalogTransport} from '../src/receiz/counter/controller';
import {createMerchantCounter} from '../src/receiz/merchant-counter';
import type {CounterOffering} from '../src/receiz/counter/domain';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
it('saves a fully described product with custom categories and fields, sells its frozen variant and reopens without another catalog read',async()=>{
 const linkId='10000000-0000-4000-8000-000000000057',publishProduct=vi.fn(async()=>linkId);
 let registerState:CounterRegisterState|null=null,revision=0,items:CounterOffering[]=[],merchantState:unknown=null;const remote:CounterCatalogTransport={publishProduct,read:vi.fn(async()=>({revision,items,reserved:{}})),save:vi.fn(async input=>{revision++;for(const i of input.items){items=[...items.filter(x=>x.id!==i.id),i];}return{revision,items:input.items,reserved:{}};}),open:vi.fn(async()=>({revision:++revision,items:[],reserved:{},status:'open' as const})),cancel:vi.fn(async()=>({revision:++revision,items:[],reserved:{},status:'cancelled' as const}))};
 const counter=createMerchantCounter({identityDigest:'a'.repeat(64),accountUid:'10000000-0000-4000-8000-000000000002',username:'merchant',assertCurrent(){},receive:{check:async()=>[],unresolved:()=>false,remember(){}},store:{read:async()=>merchantState,write:async n=>{merchantState=n;}},lock:work=>work(),createRegister:async checkout=>createCounterRegister({identityDigest:'a'.repeat(64),accountUid:'10000000-0000-4000-8000-000000000002',username:'merchant',assertCurrent(){},remote,checkout,store:{read:async()=>registerState,write:async(next,expected)=>{expect(registerState).toEqual(expected);registerState=next;}}})});await counter.ready;
 const host=document.createElement('div'),root=createRoot(host),onCheckout=vi.fn(),onBack=vi.fn();document.body.append(host);
 const click=async(label:string)=>{const button=[...host.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent?.trim()===label);expect(button,`button ${label}`).toBeTruthy();await act(async()=>button!.click());};
 const type=async(label:string,value:string)=>{const element=[...host.querySelectorAll('label')].find(l=>l.childNodes[0]?.textContent?.trim()===label)?.querySelector('input,textarea') as HTMLInputElement;expect(element,`field ${label}`).toBeTruthy();await act(async()=>{const proto=element instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value')!.set!.call(element,value);element.dispatchEvent(new Event('input',{bubbles:true}));});};
 const summary=async(label:string)=>{const el=[...host.querySelectorAll('summary')].find(e=>e.textContent===label);expect(el,label).toBeTruthy();await act(async()=>el!.click());};
 try{await act(async()=>root.render(<CounterRegister counter={counter} onBack={onBack} onCheckout={onCheckout}/>));await click('Add offering');await type('Item or service name','Morning roast');await type('Choose or create category','Coffee / House');await type('Price (USD)','4.50');await summary('Description & images');await type('Description','Fresh roast, whole beans.');await summary('Categories, tags & brand');await type('Choose or create a category','Seasonal');await click('Create category');await summary('Custom fields · make it yours');await click('Add a custom field');await type('Field name','Origin');await type('Value','Colombia');await click('Save offering');expect(items).toHaveLength(1);expect(items[0]).toMatchObject({category:'Coffee / House',details:{description:'Fresh roast, whole beans.',categories:['Seasonal'],customFields:[{name:'Origin',value:'Colombia'}]}});
 const clipboard=vi.spyOn(navigator.clipboard,'writeText').mockResolvedValue(undefined);
 try{
  await click('Items');const saved=[...host.querySelectorAll('button')].find(button=>button.querySelector('strong')?.textContent==='Morning roast')!;
  await act(async()=>saved.click());await click('Share buy link');await click('Copy embed');
  const url='https://bankeiz.com/pay/product/'+linkId+'/';
  expect(publishProduct).toHaveBeenCalledExactlyOnceWith(items[0].id,items[0].variants[0].id);
  expect(clipboard.mock.calls[0]).toEqual([url]);
  expect(clipboard.mock.calls[1]?.[0]).toContain('<iframe src="https://bankeiz.com/embed/product/'+linkId+'/"');
  expect(clipboard.mock.calls[1]?.[0]).toContain('title="Morning roast"');
  await click('Back to register');await click('Sell');
 }finally{clipboard.mockRestore();}
 await click('Add Morning roast to sale');await click('Review current sale');await click('Create checkout · $4.50');for(let i=0;i<80&&!onCheckout.mock.calls.length;i++)await act(async()=>{await new Promise(r=>setTimeout(r,5));});expect(host.querySelector('[role=status]')?.textContent??'').toBe('');expect(onCheckout).toHaveBeenCalledOnce();expect(counter.snapshot().active?.request.amountUsdCents).toBe('450');await click('Back to Counter');expect(onBack).toHaveBeenCalledOnce();expect(remote.read).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount());host.remove();counter.dispose();}
});
