// @vitest-environment happy-dom
import {act,StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {OriginalPurchase} from '../src/features/market/OriginalPurchase';
import type {OpenIdentity} from '../src/receiz/native-identity';
import type {PublicMarketItem} from '../src/receiz/public-market';
import type {FixedSaleFields} from '../src/receiz/fixed-checkout';
import {createHostedCheckout} from '../src/receiz/hosted-checkout';
import {hostedFixture} from './fixtures/hosted-checkout';

const {identitySession}=vi.hoisted(()=>({identitySession:vi.fn()}));
vi.mock('../src/checkout/checkout-identity',()=>({checkoutIdentitySession:identitySession}));
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
afterEach(()=>{identitySession.mockReset();vi.unstubAllGlobals();});

const assetId='imported-'+'a'.repeat(64);
const path='/pay/merchant/?original='+assetId;
const item={assetId,title:'Original to collect',sourceUrl:'https://receiz.com/merchant/verified/'+assetId} as PublicMarketItem;
const settle=async(predicate:()=>boolean)=>{
 const deadline=Date.now()+2_000;
 while(!predicate()&&Date.now()<deadline)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,5));});
 expect(predicate()).toBe(true);
};

it('opens the selected Original in place, carries its price on first paint, and approves only the existing quote',async()=>{
 const f=hostedFixture(1000,699),controller=f.newController();
 const inspectOriginal=vi.spyOn(controller,'inspectOriginal'),inspectFixedSale=vi.spyOn(controller,'inspectFixedSale');
 type Offer={paid:false;terms:FixedSaleFields};
 let completeOffer!:(value:Offer)=>void;
 const offer=new Promise<Offer>(resolve=>{completeOffer=resolve;});
 const quote=vi.fn(()=>offer),fetcher=vi.fn();
 vi.stubGlobal('fetch',fetcher);
 const identity={hostedCheckout:async()=>controller,originalPurchase:{quote}} as unknown as OpenIdentity;
 const session={open:vi.fn(async()=>identity),import:vi.fn(),close:vi.fn()};
 identitySession.mockResolvedValueOnce({...session,close:vi.fn()}).mockResolvedValue(session);
 const host=document.createElement('div');
 document.body.append(host);
 const root=createRoot(host);
 const findButton=(name:string)=>[...host.querySelectorAll('button')].find(button=>button.textContent?.trim()===name);
 try{
  await act(async()=>root.render(<StrictMode><OriginalPurchase item={item} checkout={path} price={599} locked={false}/></StrictMode>));
  const trigger=host.querySelector<HTMLButtonElement>('button.asset-original-checkout')!;
  expect(trigger).not.toBeNull();
  expect(host.querySelector('a[href^="/pay/"]')).toBeNull();
  expect(identitySession).not.toHaveBeenCalled();
  const location=window.location.href;
  await act(async()=>trigger.click());
  const sheet=host.querySelector('dialog')!;
  expect(window.location.href).toBe(location);
  expect(sheet.textContent).toContain(item.title);
  expect(sheet.textContent).toContain('$5.99');
  expect(sheet.textContent).not.toContain('$0.00');
  expect(sheet.querySelector('input')).toBeNull();
  expect(f.transfer).not.toHaveBeenCalled();
  await settle(()=>quote.mock.calls.length===1);
  expect(quote).toHaveBeenCalledExactlyOnceWith(assetId,'merchant');
  expect(session.close).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
  await act(async()=>completeOffer({paid:false,terms:{
   schema:'bank.fixed-checkout.v1',saleId:'20000000-0000-4000-8000-000000000001',
   recipientUserId:'10000000-0000-4000-8000-000000000002',username:'merchant',currency:'usd',
   amountUsdCents:'699',originalId:assetId,originalSha256:'a'.repeat(64),
  }}));
  await settle(()=>Boolean(findButton('Review purchase')&&!findButton('Review purchase')!.disabled));
  expect(sheet.textContent).toContain('$6.99');
  expect(inspectOriginal).toHaveBeenCalledExactlyOnceWith(assetId,'merchant');
  expect(inspectFixedSale).not.toHaveBeenCalled();
  await act(async()=>findButton('Review purchase')!.click());
  await settle(()=>Boolean(findButton('Pay $6.99')));
  expect(f.transfer).not.toHaveBeenCalled();
  expect(window.location.href).toBe(location);
  await act(async()=>host.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click());
  expect(host.querySelector('dialog')).toBeNull();
  expect(host.querySelector('.asset-original-checkout')).toBe(trigger);
 }finally{
  await act(async()=>root.unmount());
  host.remove();
 }
});

it('offers an in-place retry when the selected Original cannot be quoted',async()=>{
 const f=hostedFixture(1000,599),controller=f.newController();
 const quote=vi.fn().mockRejectedValueOnce(Error('Offer unavailable')).mockResolvedValue({
  paid:false,terms:{schema:'bank.fixed-checkout.v1',saleId:'20000000-0000-4000-8000-000000000001',
  recipientUserId:'10000000-0000-4000-8000-000000000002',username:'merchant',currency:'usd',
  amountUsdCents:'599',originalId:assetId,originalSha256:'a'.repeat(64)},
 });
 const identity={hostedCheckout:async()=>controller,originalPurchase:{quote}} as unknown as OpenIdentity;
 identitySession.mockResolvedValue({open:async()=>identity,import:vi.fn(),close:vi.fn()});
 const host=document.body.appendChild(document.createElement('div')),root=createRoot(host);
 const location=window.location.href;
 try{
  await act(async()=>root.render(<OriginalPurchase item={item} checkout={path} price={599} locked={false}/>));
  await act(async()=>host.querySelector<HTMLElement>('.asset-original-checkout')!.click());
  await settle(()=>Boolean(host.querySelector('[role="alert"]')?.textContent?.includes('unavailable for purchase')));
  const sheet=host.querySelector('dialog')!;
  expect(sheet.textContent).not.toMatch(/Opening Original|Opening secure checkout/);
  const retry=[...sheet.querySelectorAll('button')].find(button=>button.textContent==='Try again');
  expect(retry).toBeDefined();
  await act(async()=>retry!.click());
  await settle(()=>Boolean(sheet.textContent?.includes('Review purchase')));
  expect(quote).toHaveBeenCalledTimes(2);
  expect(window.location.href).toBe(location);
  expect(f.transfer).not.toHaveBeenCalled();
 }finally{
  await act(async()=>root.unmount());
  host.remove();
 }
});

it('opens the card form for a fresh buyer at the fixed price without reading a balance',async()=>{
 const f=hostedFixture(0,599),readWallet=vi.fn(f.deps.readWallet);
 const controller=createHostedCheckout({...f.deps,readWallet});
 const download=vi.fn(async()=>({bytes:new Blob(['exact Original']),filename:'Original.receized.png'}));
 const anchor=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 const identity={freshAccount:true,hostedCheckout:async()=>controller,originalPurchase:{download,quote:async()=>({
  paid:false,terms:{schema:'bank.fixed-checkout.v1',saleId:'20000000-0000-4000-8000-000000000001',
   recipientUserId:'10000000-0000-4000-8000-000000000002',username:'merchant',currency:'usd',
   amountUsdCents:'599',originalId:assetId,originalSha256:'a'.repeat(64)},
 })}} as unknown as OpenIdentity;
 identitySession.mockResolvedValue({open:async()=>identity,import:vi.fn(),close:vi.fn()});
 const host=document.body.appendChild(document.createElement('div')),root=createRoot(host);
 const button=(label:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent?.trim()===label);
 try{
  await act(async()=>root.render(<OriginalPurchase item={item} checkout={path} price={599} locked={false}/>));
  await act(async()=>host.querySelector<HTMLButtonElement>('button.asset-original-checkout')!.click());
  await settle(()=>!!button('Pay by card · $5.99'));
  expect(f.begin).not.toHaveBeenCalled();
  await act(async()=>button('Pay by card · $5.99')!.click());
  await settle(()=>!!host.querySelector('iframe[title="Secure payment"]')||Boolean(host.querySelector('[role="alert"]')));
  expect(host.querySelector('[role="alert"]')?.textContent).toBeUndefined();
  expect(host.querySelector('iframe[title="Secure payment"]')).not.toBeNull();
  expect(f.begin).toHaveBeenCalledTimes(1);
  expect(readWallet).not.toHaveBeenCalled();
  expect(f.transfer).not.toHaveBeenCalled();
  expect(f.state?.current.approval).toMatchObject({method:'card',amountUsdCents:'599',balanceContributionUsdCents:'0'});
  f.creditCard();
  await act(async()=>button('Check payment status')!.click());
  await settle(()=>download.mock.calls.length===1);
  expect(download).toHaveBeenCalledExactlyOnceWith(assetId,'a'.repeat(64));
  expect(f.transfer).toHaveBeenCalledTimes(1);
  expect(anchor).toHaveBeenCalledTimes(1);
 }finally{
  anchor.mockRestore();
  await act(async()=>root.unmount());
  host.remove();
 }
});
