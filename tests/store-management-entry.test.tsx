// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {LiveActions} from '../src/features/account/LiveActions';
import {createMerchantCounter} from '../src/receiz/merchant-counter';
import {createCounterRegister} from '../src/receiz/counter/controller';
import type {OpenIdentity} from '../src/receiz/native-identity';
import {defaultStorefrontSettings,type StorefrontSettings} from '../src/receiz/counter/storefront-settings';
import {fixedSalePaymentNote} from '../src/receiz/fixed-checkout';
import {inspectMerchantPayment} from '../src/receiz/merchant-receive';
import type {FulfillmentUpdate} from '../src/receiz/counter/fulfillment';
import {syntheticWalletRecord} from './fixtures/wallet-send';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});

it('opens existing products and order activity only for the admitted storefront owner',async()=>{
 const ownerUid='10000000-0000-4000-8000-000000000002';
 const another='10000000-0000-4000-8000-000000000003';
 const identityDigest='a'.repeat(64),username='merchant';
 const source={identityDigest,accountUid:ownerUid,username,assertCurrent(){}};
 const retainedStore=()=>{
  let value:unknown=null;
  return {read:async()=>value,write:async(next:unknown)=>{value=structuredClone(next);}};
 };
 const saveStorefront=vi.fn(async(settings:StorefrontSettings,expectedRevision:number)=>({settings,revision:expectedRevision+1}));
 const saveFulfillment=vi.fn(async(_digest:string,revision:number,update:FulfillmentUpdate)=>({...update,revision:revision+1,updatedAt:new Date().toISOString()}));
 const receive=vi.fn(async()=>[] as {saleId:string;evidence:Awaited<ReturnType<typeof inspectMerchantPayment>>}[]);
 const counter=createMerchantCounter({...source,receive:{check:receive,unresolved:()=>false,remember(){}},store:retainedStore(),
  lock:work=>work(),createRegister:async checkout=>createCounterRegister({...source,store:retainedStore(),checkout,
   remote:{read:async()=>({revision:0,items:[],reserved:{}}),save:vi.fn(),open:vi.fn(),cancel:vi.fn(),
    readStorefront:async()=>({revision:3,settings:defaultStorefrontSettings}),saveStorefront,
    readFulfillment:async()=>({revision:0,status:'pending',note:'',updatedAt:null}),saveFulfillment}})});
 await counter.ready;
 await counter.create('1000');
 const sale=counter.snapshot().active!.request,nonce='20000000-0000-4000-8000-000000000001';
 const wallet=syntheticWalletRecord({conversationId:'10000000-0000-4000-8000-000000000005',recipientUserId:ownerUid,unit:'usd',amountUsd:'10.00',
  clientNonce:nonce,note:fixedSalePaymentNote(sale,nonce),noteVisibility:'public'},another);
 receive.mockResolvedValueOnce([{saleId:sale.saleId,evidence:await inspectMerchantPayment(wallet,sale,ownerUid)}]);
 await counter.check(new AbortController().signal);
 const merchantCounter=vi.fn(async()=>counter);
 const identity={walletReceivingAddress:()=>ownerUid,confirmedAccountUsername:()=>username,
  binding:{artifactSha256:identityDigest},merchantCounter} as unknown as OpenIdentity;
 const host=document.createElement('div');
 document.body.append(host);
 const root=createRoot(host),noop=()=>{};
 const render=async(uid:string)=>{await act(async()=>root.render(<LiveActions action={{kind:'store',ownerUid:uid}}
  identity={identity} wallet={null} onClose={noop} onForget={async()=>{}} onRefresh={noop}/>));};
 try{
  await render(another);
  expect(host.textContent).toContain('Open the Receiz ID that owns this store');
  expect(host.querySelector('[aria-label="Store management"]')).toBeNull();
  expect(merchantCounter).not.toHaveBeenCalled();

  merchantCounter.mockRejectedValueOnce(Error('{}'));
  await render(ownerUid);
  await vi.waitFor(()=>expect(host.textContent).toContain('Your saved products could not be opened.'));
  expect(merchantCounter).toHaveBeenCalledOnce();
  const retry=[...host.querySelectorAll('button')].find(button=>button.textContent==='Try again')!;
  await act(async()=>retry.click());
  expect(merchantCounter).toHaveBeenCalledTimes(2);
  expect(host.textContent).not.toContain('Your saved products could not be opened.');
  const nav=host.querySelector('[aria-label="Store management"]')!;
  const orders=Array.from(nav.querySelectorAll('button')).find(button=>button.textContent==='Orders')!;
  await act(async()=>{orders.click();await vi.dynamicImportSettled();});
  await vi.waitFor(()=>expect(host.querySelector('[aria-label="Counter register"]')).toBeTruthy());
  expect(orders.getAttribute('aria-pressed')).toBe('true');
  expect(host.textContent).toContain('Recent saved checkouts and payment originals.');

  await act(async()=>host.querySelector<HTMLButtonElement>('.register-sales button')!.click());
  await vi.waitFor(()=>expect(host.querySelector('[aria-label="Order fulfillment"]')).toBeTruthy());
  const fulfillment=host.querySelector<HTMLFormElement>('[aria-label="Order fulfillment"]')!;
  await act(async()=>{
   const select=fulfillment.querySelector('select')!;
   select.value='ready';select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await act(async()=>fulfillment.querySelector<HTMLButtonElement>('button[type=submit]')!.click());
  expect(saveFulfillment).toHaveBeenCalledExactlyOnceWith(sale.digest,0,{status:'ready',note:''});
  expect(counter.snapshot().active?.receipts).toHaveLength(1);

  const branding=Array.from(nav.querySelectorAll('button')).find(button=>button.textContent==='Storefront')!;
  await act(async()=>branding.click());
  expect(host.querySelector('.store-branding a')?.getAttribute('href')).toBe('https://bankeiz.com/shop/merchant/');
  const form=host.querySelector<HTMLFormElement>('[aria-label="Storefront settings"]')!;
  const options=Array.from(form.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
  await act(async()=>options[1].click());
  await act(async()=>form.querySelector<HTMLButtonElement>('button[type=submit]')!.click());
  expect(saveStorefront).toHaveBeenCalledExactlyOnceWith({...defaultStorefrontSettings,bookings:true},3);
  expect((await counter.register()).snapshot().storefront).toEqual({revision:4,settings:{...defaultStorefrontSettings,bookings:true}});
  await render(another);
  expect(host.querySelector('[aria-label="Store management"]')).toBeNull();
 }finally{await act(async()=>root.unmount());host.remove();counter.dispose();}
});
