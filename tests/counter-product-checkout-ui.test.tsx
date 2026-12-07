// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {ProductCheckout} from '../src/checkout/ProductCheckout';
import type {CheckoutIdentitySession} from '../src/checkout/checkout-identity';
import {createFixedSale} from '../src/receiz/fixed-checkout';
import type {OpenIdentity} from '../src/receiz/native-identity';
import type {CounterProductOrder} from '../src/receiz/counter/product-checkout';
import {checkoutRecipient,hostedFixture} from './fixtures/hosted-checkout';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
afterEach(()=>{vi.unstubAllGlobals();localStorage.clear();sessionStorage.clear();});
const linkId='20000000-0000-4000-8000-000000000001';
const publicPath='/pay/product/'+linkId+'/';
const terms={name:'House Coffee',variantName:'Large',seller:'Local Coffee',username:'merchant',description:'Roasted here.'};

async function waitFor(host:HTMLElement,value:string){
 for(let tick=0;tick<60&&!host.textContent?.includes(value);tick++)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,5));});
 expect(host.textContent).toContain(value);
}
async function click(host:HTMLElement,value:string){
 const button=[...host.querySelectorAll('button')].find(element=>element.textContent?.trim()===value);
 expect(button?.disabled,value).toBe(false);
 await act(async()=>{
  if(button?.type==='submit'&&button.form)button.form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  else button?.click();
 });
}
function createBuyer(){
 const fixture=hostedFixture(1000);
 function session():CheckoutIdentitySession{
  const controller=fixture.newController();
  const identity={hostedCheckout:async()=>controller,knownWallet:()=>({wallet:{totalUsdCents:'1000'}})}as unknown as OpenIdentity;
  return {open:async()=>identity,restore:async()=>identity,import:async()=>identity,close:()=>controller.dispose()};
 }
 return {fixture,session};
}

it('opens two separate checkout references and restores each buyer’s verified receipt with product reads stalled',async()=>{
 const orders=new Map<string,CounterProductOrder>();
 let externalAvailable=true,productReads=0;
 const fetchProduct=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(String(input),'http://localhost');
  if(url.pathname.endsWith('merchant-counter')){
   const sale=[...orders.values()].find(order=>order.request.digest===url.searchParams.get('saleDigest'))?.request;
   if(sale)return Response.json({ok:true,schema:'receiz.merchant-counter.v1',found:true,saleDigest:sale.digest,
    recipientUserId:sale.recipientUserId,amountUsdCents:sale.amountUsdCents,status:'open'});
  }
  if(!url.pathname.endsWith('merchant-counter/product'))return new Response(null,{status:404});
  if(!externalAvailable)return new Promise<Response>(()=>{});
  productReads++;
  if(init?.method==='POST'){
   const {attemptId}=JSON.parse(String(init.body));
   let order=orders.get(attemptId);
   if(!order){
    const request=await createFixedSale({schema:'bank.fixed-checkout.v1',saleId:crypto.randomUUID(),recipientUserId:checkoutRecipient,username:'merchant',currency:'usd',amountUsdCents:'1000'});
    order={kind:'order',linkId,attemptId,request,terms:{...terms,amountUsdCents:'1000',options:[]},status:'open'};
    orders.set(attemptId,order);
   }
   return Response.json({ok:true,...order});
  }
  return Response.json({ok:true,kind:'product',linkId,...terms,basis:'a'.repeat(64),available:true,
   amountUsdCents:'1000',unitPriceUsdCents:'1000',taxable:true,taxRateBps:'0',taxIncluded:false,modifiers:[]});
 });
 vi.stubGlobal('fetch',fetchProduct);

 async function mount(session:CheckoutIdentitySession,href:string){
  history.replaceState(null,'',href);
  const host=document.createElement('div'),root=createRoot(host);
  const attemptId=new URL(href,location.origin).searchParams.get('order')??undefined;
  await act(async()=>root.render(<ProductCheckout linkId={linkId} attemptId={attemptId} identitySession={session}/>));
  return {host,close:()=>act(async()=>root.unmount())};
 }
 const buyers=[createBuyer(),createBuyer()],receipts:{href:string;saleId:string;nonce:string}[]=[];
 for(const buyer of buyers){
  const {host,close}=await mount(buyer.session(),publicPath);
  try{
   await waitFor(host,'House Coffee');
   expect(host.textContent).toContain('Local Coffee');
   expect(host.textContent).toContain('Large');
   expect(buyer.fixture.transfer).not.toHaveBeenCalled();
   await click(host,'Start checkout');
   await waitFor(host,'Continue');
   const href=location.pathname+location.search,attemptId=new URLSearchParams(location.search).get('order')!;
   const sale=orders.get(attemptId)!.request;
   expect(host.textContent).toContain(sale.saleId);
   // The buyer may refresh after the request is saved and before approving.
   await close();
   const reopened=await mount(buyer.session(),href);
   try{
    await waitFor(reopened.host,sale.saleId);
    expect(reopened.host.querySelector<HTMLInputElement>('[aria-label="Payment amount"]')?.value).toBe('10.00');
    await click(reopened.host,'Continue');
    await waitFor(reopened.host,'Review payment');
    await click(reopened.host,'Pay $10.00');
    await waitFor(reopened.host,'Payment complete');
    expect(reopened.host.textContent).toContain(sale.saleId);
    const nonce=buyer.fixture.state!.current.receipt!.clientNonce;
    expect(reopened.host.textContent).toContain(nonce);
    receipts.push({href,saleId:sale.saleId,nonce});
   }finally{await reopened.close();}
  }finally{await close();}
 }
 expect(orders.size).toBe(2);
 expect(receipts[0].saleId).not.toBe(receipts[1].saleId);
 expect(receipts[0].nonce).not.toBe(receipts[1].nonce);
 externalAvailable=false;
 fetchProduct.mockClear();
 for(const [index,buyer] of buyers.entries()){
  const receipt=receipts[index];
  const {host,close}=await mount(buyer.session(),receipt.href);
  try{
   await waitFor(host,'Payment complete');
   expect(host.textContent).toContain(receipt.saleId);
   expect(host.textContent).toContain(receipt.nonce);
   expect(buyer.fixture.transfer).toHaveBeenCalledTimes(1);
  }finally{await close();}
 }
 expect(productReads).toBe(4);
 expect(fetchProduct.mock.calls.every(([url])=>!String(url).startsWith('/api/bank/native/api/connect/merchant-counter'))).toBe(true);
});
