// @vitest-environment happy-dom
import * as cues from '../src/core/interaction-feedback';
import {act,StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {HostedCheckout} from '../src/checkout/HostedCheckout';
import type {OpenIdentity} from '../src/receiz/native-identity';
import {hostedFixture} from './fixtures/hosted-checkout';
import {parsePublicProfile,retainPublicProfile,forgetPublicProfile} from '../src/receiz/public-profile';
import {profileFixture} from './fixtures/public-profile';
import {createFixedSale} from '../src/receiz/fixed-checkout';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
beforeEach(()=>{sessionStorage.clear();vi.stubGlobal('fetch',vi.fn(async()=>new Response(null,{status:404})));});
afterEach(()=>{forgetPublicProfile('alexmorgan');vi.unstubAllGlobals();});
const settle=async(host:HTMLElement,text:string)=>{for(let i=0;i<40&&!host.textContent?.includes(text);i++)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,5));});expect(host.textContent).toContain(text);};
const click=(host:HTMLElement,text:string)=>{const button=[...host.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===text||b.textContent?.trim()===text||b.textContent?.trim().endsWith(text));expect(button,text).toBeTruthy();if(button!.type==='submit'&&button!.form)button!.form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));else button!.click();};
it('paints the recipient and amount while device entry is pending without financial actions',async()=>{
 const open=vi.fn(()=>new Promise<OpenIdentity>(()=>{})),session={open,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant',amount:'12.30'}} identitySession={session}/>));expect(host.textContent).toContain('@merchant');expect(host.querySelector<HTMLInputElement>('[aria-label="Payment amount"]')?.value).toBe('12.30');expect(host.textContent).not.toContain('Create account');expect(host.textContent).not.toContain('Enter bank');expect(host.querySelector('iframe')).toBeNull();}finally{await act(async()=>root.unmount());}
});
it.each([false,true])('recovers an accepted Counter payment on a closed public link without creating an account or approving twice (tap during lookup: %s)',async overlap=>{
 const f=hostedFixture(1000),controller=f.newController();await controller.ready;const fixedSale=await createFixedSale({schema:'bank.fixed-checkout.v1',saleId:'20000000-0000-4000-8000-000000000099',recipientUserId:'10000000-0000-4000-8000-000000000002',username:'merchant',currency:'usd',amountUsdCents:'1000'});const {digest:_,...fields}=fixedSale;const approval=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'balance',fixedSale:fields});f.loseResponse(true);f.loseLookup(true);await controller.approve(approval.digest);expect(controller.snapshot().phase).toBe('confirming');
 // The real controller publishes its pending snapshot before the initial
 // inspection returns. Force the tap between those two events.
 let finishInspection!:()=>void,finishTap!:()=>void;
 const inspection=new Promise<void>(resolve=>{finishInspection=resolve;});
 const tap=new Promise<void>(resolve=>{finishTap=resolve;});
 const api:typeof controller=overlap?{
  ...controller,
  async inspectFixedSale(sale){const result=await controller.inspectFixedSale(sale);await inspection;return result;},
  async check(id){await tap;return controller.check(id);},
 }:controller;
 const identity={hostedCheckout:async()=>api}as unknown as OpenIdentity,session={open:vi.fn(),restore:vi.fn(async()=>identity),import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);vi.mocked(fetch).mockImplementation(async input=>String(input).includes('merchant-counter')?Response.json({ok:true,schema:'receiz.merchant-counter.v1',found:true,status:'paid',saleDigest:fixedSale.digest,recipientUserId:fixedSale.recipientUserId,amountUsdCents:'1000'}):new Response(null,{status:404}));
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant',amount:'10.00',fixedSale:fields,counter:true}} identitySession={session}/>));await settle(host,'Check my saved payment');expect(session.open).not.toHaveBeenCalled();f.loseLookup(false);await act(async()=>click(host,'Check my saved payment'));await act(async()=>finishInspection());await act(async()=>finishTap());await settle(host,'Payment complete');expect(f.transfer).toHaveBeenCalledOnce();expect(f.begin).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
});
it('paints a retained recipient portrait without another profile request or waiting for device entry',async()=>{
 const profile=profileFixture();profile.profile.profile.avatarUrl='https://receiz.com/retained-portrait.png';retainPublicProfile(parsePublicProfile(profile,'alexmorgan'));
 const session={open:()=>new Promise<OpenIdentity>(()=>{}),import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'alexmorgan',amount:'12.30'}} identitySession={session}/>));expect(host.querySelector<HTMLImageElement>('.checkout-recipient img')?.src).toBe('https://receiz.com/retained-portrait.png');expect(fetch).not.toHaveBeenCalled();expect(host.querySelector<HTMLInputElement>('[aria-label="Payment amount"]')?.value).toBe('12.30');}finally{await act(async()=>root.unmount());}
});
it('loads only the small portrait independently while the form is already painted on a fresh link',async()=>{
 let finish!:(value:Response)=>void;vi.mocked(fetch).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 const session={open:()=>new Promise<OpenIdentity>(()=>{}),import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant',amount:'12.30'}} identitySession={session}/>));expect(host.textContent).toContain('@merchant');expect(host.querySelector<HTMLInputElement>('[aria-label="Payment amount"]')?.value).toBe('12.30');expect(host.querySelector('iframe')).toBeNull();expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/bank/public-profile/merchant?view=portrait',expect.objectContaining({credentials:'omit'}));await act(async()=>finish(Response.json({username:'merchant',avatarUrl:'https://receiz.com/portrait.png'})));expect(host.querySelector<HTMLImageElement>('.checkout-recipient img')?.src).toBe('https://receiz.com/portrait.png');expect(host.querySelector<HTMLImageElement>('.checkout-recipient img')?.loading).toBe('lazy');}finally{await act(async()=>root.unmount());}
});
it('reviews then pays through the real controller and presents a sanitized receipt',async()=>{
 const confirm=vi.fn(),approval=vi.spyOn(cues,'beginFeedback').mockReturnValue(confirm);
 const f=hostedFixture(1000),controller=f.newController();await controller.ready;
 const identity={hostedCheckout:async()=>controller,knownWallet:()=>({wallet:{totalUsdCents:'1000'}}),backup:()=>({bytes:new Uint8Array([1]),filename:'identity_record.png',phrase:''})}as unknown as OpenIdentity;
 const session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant',amount:'10.00'}} identitySession={session}/>));await act(async()=>click(host,'Card or balance'));await act(async()=>click(host,'Continue'));await settle(host,'Review payment');expect(f.transfer).not.toHaveBeenCalled();expect(approval).not.toHaveBeenCalled();expect(host.textContent).toContain('Review payment');await act(async()=>click(host,'Pay $10.00'));await settle(host,'Payment complete');expect(host.textContent).toContain('Payment complete');expect(host.textContent).toContain('$10.00');expect(host.textContent).toContain('Save Identity Record');expect(host.textContent).not.toContain('private-fixture');expect(f.transfer).toHaveBeenCalledTimes(1);expect(approval).toHaveBeenCalledWith('approve','settled');expect(confirm).toHaveBeenCalledOnce();}finally{approval.mockRestore();await act(async()=>root.unmount());}
});
it('shows a restore error without creating or paying and keeps import accessible',async()=>{
 const session={open:vi.fn(async()=>{throw Error('Saved identity unavailable');}),import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant'}} identitySession={session}/>));expect(host.textContent).toContain('could not');expect(host.textContent).toContain('Use existing Identity Record');expect(host.querySelector('iframe')).toBeNull();}finally{await act(async()=>root.unmount());}
});
it('does not display or act on another saved checkout when a card-return session mismatches',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;const a=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});await controller.approve(a.digest);
 const identity={hostedCheckout:async()=>controller,backup:()=>({bytes:new Uint8Array([1]),filename:'identity_record.png',phrase:''})}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>{root.render(<HostedCheckout request={{username:'merchant'}} returnContext={{username:'merchant',checkoutId:a.checkoutId,sessionId:'cs_test_wrongoriginal'}} identitySession={session}/>);});await settle(host,'does not match');expect(host.querySelector('iframe')).toBeNull();expect(f.transfer).not.toHaveBeenCalled();expect(f.begin).toHaveBeenCalledTimes(1);}finally{await act(async()=>root.unmount());}
});
it('cancels an unpaid card payment on Back and unlocks account controls',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;
 const identity={hostedCheckout:async()=>controller,backup:()=>({bytes:new Uint8Array([1]),filename:'identity_record.png',phrase:''})}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant',amount:'10.00'}} identitySession={session}/>));await act(async()=>click(host,'Continue'));await settle(host,'Review payment');expect(host.querySelector('iframe')).toBeNull();await act(async()=>click(host,'Pay $10.00'));await settle(host,'Complete your payment.');await settle(host,'Check payment status');expect(host.querySelector('iframe')?.title).toBe('Secure payment');await act(async()=>click(host,'Back'));expect(host.querySelector('iframe')).toBeNull();await settle(host,'Continue');expect(host.textContent).not.toContain('Resume payment');expect(host.querySelector<HTMLButtonElement>('.checkout-identity button')?.disabled).toBe(false);await act(async()=>click(host,'Continue'));await settle(host,'Review payment');expect(f.begin).toHaveBeenCalledTimes(1);expect(f.transfer).toHaveBeenCalledOnce();expect(controller.snapshot().phase).toBe('reviewed');}finally{await act(async()=>root.unmount());}
});
it('lets a payer add another Note instead of approving a new card shortfall',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;await controller.inspectNote({}as File);const a=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'note'});await controller.approve(a.digest);f.confirmNote();f.setBalance(500);await controller.check();expect(controller.snapshot().phase).toBe('reviewed');
 const identity={hostedCheckout:async()=>controller,backup:()=>({bytes:new Uint8Array([1]),filename:'identity_record.png',phrase:''})}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant'}} identitySession={session}/>));expect(host.textContent).toContain('Add another Note');const old=controller.snapshot().approval!.digest,entry=controller.snapshot().notes[0],noteId='10000000-0000-4000-8000-000000000009';f.deps.notes.inspect.mockResolvedValueOnce({...entry,noteId,inspection:{...entry.inspection,noteId},status:'inspected',sourceDigest:'d'.repeat(64),sourceRef:'d'.repeat(64)});
 await act(async()=>{host.querySelector<HTMLDetailsElement>('.checkout-add-note')!.open=true;});for(let attempt=0;attempt<40&&!host.querySelector('[aria-label="Choose Note file"]');attempt++)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,5));});const picker=host.querySelector<HTMLInputElement>('[aria-label="Choose Note file"]')!;expect(picker,'loaded Note picker').toBeTruthy();Object.defineProperty(picker,'files',{value:[new File(['synthetic'],'second.png')]});await act(async()=>picker.dispatchEvent(new Event('change',{bubbles:true})));for(let i=0;i<20&&controller.snapshot().notes.length<2;i++)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,5));});expect(controller.snapshot().notes).toHaveLength(2);expect(controller.snapshot().approval!.digest).not.toBe(old);expect(f.begin).not.toHaveBeenCalled();expect(f.deposit).toHaveBeenCalledTimes(1);
 }finally{await act(async()=>root.unmount());}
});
it('discloses the card minimum remainder alongside the selected Note contribution',async()=>{
 const f=hostedFixture(970),controller=f.newController();await controller.ready;f.deps.notes.inspect.mockResolvedValueOnce({...f.deps.note,inspection:{...f.deps.note.inspection,amountUsdCents:'20',amountPhiMicro:'200000'}});await controller.inspectNote({}as File);
 const identity={hostedCheckout:async()=>controller,backup:()=>({bytes:new Uint8Array([1]),filename:'identity_record.png',phrase:''})}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant',amount:'10.00'}} identitySession={session}/>));await act(async()=>click(host,'Note'));await act(async()=>click(host,'Continue'));await settle(host,'Review payment');expect(host.textContent).toContain('Selected Notes');expect(host.textContent).toContain('$0.20');expect(host.textContent).toContain('$0.40 stays in your balance.');expect(f.deposit).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
});
it('shows the earlier unpaid checkout without exposing the newer payment form',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;const one=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});await controller.approve(one.digest);f.expireCard();await controller.check();await controller.back();const two=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});
 const identity={hostedCheckout:async()=>controller,backup:()=>({bytes:new Uint8Array([1]),filename:'identity_record.png',phrase:''})}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant'}} returnContext={{username:'merchant',checkoutId:one.checkoutId,sessionId:'cs_test_hostedoriginal'}} identitySession={session}/>));await settle(host,'This payment was not sent.');expect(host.querySelector('iframe,form')).toBeNull();expect(controller.snapshot().approval!.checkoutId).toBe(two.checkoutId);}finally{await act(async()=>root.unmount());}
});
it('recognizes a cancelled card return from its archived payment after Back cleared the current checkout',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;const original=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});await controller.approve(original.digest);await controller.back();
 const identity={hostedCheckout:async()=>controller}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant'}} returnContext={{username:'merchant',checkoutId:original.checkoutId,sessionId:'cs_test_hostedoriginal'}} identitySession={session}/>));await settle(host,'This payment was not sent.');expect(host.querySelector('iframe,form')).toBeNull();expect(f.transfer).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
});
it('shows an unfinished payment to this recipient on entry and resumes the exact saved card session',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;const a=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});await controller.approve(a.digest);
 const identity={hostedCheckout:async()=>controller,cancelCardDeposit:async()=>({status:'expired'})}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant'}} identitySession={session}/>));expect(host.textContent).toContain('Unfinished payments');expect(host.querySelector('iframe')).toBeNull();await act(async()=>click(host,'Resume secure checkout'));await settle(host,'Complete your payment.');await settle(host,'Check payment status');expect(host.querySelector('iframe')?.getAttribute('src')).toContain('cs_test_hostedoriginal');expect(f.begin).toHaveBeenCalledOnce();expect(f.transfer).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
});
it('cancels the selected unpaid recipient checkout from its unfinished row and releases its approval',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;const a=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});await controller.approve(a.digest);const cancel=vi.fn(async()=>({status:'expired'}));
 const identity={hostedCheckout:async()=>controller,cancelCardDeposit:cancel}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant'}} identitySession={session}/>));const remove=host.querySelector<HTMLButtonElement>('[aria-label="Cancel $10.00 checkout"]');expect(remove).not.toBeNull();await act(async()=>remove!.click());await settle(host,'Continue');expect(cancel).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({sessionId:'cs_test_hostedoriginal'}));expect(host.textContent).not.toContain('Unfinished payments');expect(controller.snapshot().phase).toBe('editing');expect(f.transfer).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
});
it('does not list or resume another recipient’s unfinished checkout',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;const a=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});await controller.approve(a.digest);
 const identity={hostedCheckout:async()=>controller,cancelCardDeposit:vi.fn()}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'another'}} identitySession={session}/>));expect(host.querySelector('iframe')).toBeNull();expect(host.textContent).not.toContain('Unfinished payments');expect(host.querySelector('[aria-label="Cancel $10.00 checkout"]')).toBeNull();expect(host.querySelector<HTMLHeadingElement>('h1')?.textContent).toBe('@another');expect(f.transfer).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
});
it('does not continue a different recipient’s hidden payment when a Note history event arrives',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;await controller.inspectNote({}as File);const saved=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'note'});await controller.approve(saved.digest);f.confirmNote();const check=vi.spyOn(controller,'check');
 const identity={hostedCheckout:async()=>controller}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'someoneelse'}} identitySession={session}/>));await act(async()=>dispatchEvent(new Event('bankeiz:note-history-recorded')));expect(check).not.toHaveBeenCalled();expect(f.transfer).not.toHaveBeenCalled();expect(controller.snapshot().phase).toBe('funding');expect(host.querySelector('iframe')).toBeNull();}finally{await act(async()=>root.unmount());}
});
it('a processing observation belongs only to its original session and cannot suppress a later card form',async()=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;const saved=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});await controller.approve(saved.digest);
 const identity={hostedCheckout:async()=>controller,cancelCardDeposit:async()=>({status:'settling'})}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant'}} identitySession={session}/>));await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Cancel $10.00 checkout"]')!.click());await act(async()=>click(host,'Resume secure checkout'));expect(host.querySelector('iframe')).toBeNull();f.creditCard();await act(async()=>click(host,'Check payment status'));await settle(host,'Payment complete.');await act(async()=>click(host,'Make another payment'));await settle(host,'Continue');f.begin.mockResolvedValueOnce({sessionId:'cs_test_nextoriginal',clientSecret:'private-next',amountUsdCents:'1000'});await act(async()=>click(host,'Continue'));await settle(host,'Review payment');await act(async()=>click(host,'Pay $10.00'));await settle(host,'Complete your payment.');await settle(host,'Check payment status');expect(host.querySelector('iframe')?.getAttribute('src')).toContain('cs_test_nextoriginal');}finally{await act(async()=>root.unmount());}
});
it.each(['Check payment status','Back'])('keeps a replacement for another recipient out of the page when stale %s is pressed',async button=>{
 const f=hostedFixture(0),controller=f.newController();await controller.ready;const saved=await controller.prepare({recipient:'merchant',amountUsdCents:'1000',method:'card'});await controller.approve(saved.digest);
 const identity={hostedCheckout:async()=>controller}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<HostedCheckout request={{username:'merchant'}} identitySession={session}/>));await act(async()=>click(host,'Resume secure checkout'));await settle(host,'Check payment status');const other=f.newController();await other.ready;await other.back();const original=f.request.getMockImplementation()!;f.request.mockImplementation(async path=>path.startsWith('/api/chat/users/search')?{ok:true,users:[{kind:'user',username:'someoneelse',userId:'10000000-0000-4000-8000-000000000002'}]}:original(path));const next=await other.prepare({recipient:'someoneelse',amountUsdCents:'1000',method:'card'});await other.approve(next.digest);await act(async()=>click(host,button));await settle(host,'An earlier payment needs attention.');expect(f.state?.current.approval?.checkoutId).toBe(next.checkoutId);expect(f.state?.current.phase).toBe('funding');expect(host.querySelector('h1')?.textContent).toBe('@merchant');expect(host.querySelector('iframe')).toBeNull();expect(f.transfer).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}
});

it.each([
 {balance:2000,charge:0,left:1000,label:'Balance'},
 {balance:0,charge:1000,left:0,label:'Card'},
 {balance:300,charge:700,left:0,label:'Balance + card'},
 {balance:990,charge:50,left:40,label:'Balance + card'},
 {balance:999,charge:50,left:49,label:'Balance + card'},
 {balance:0,charge:50,left:40,label:'Card',payment:10},
])('uses one balance-first choice for a $balance-cent balance and funds only $charge cents, retaining $left cents',async({balance,charge,left,label,payment=1000})=>{
 const f=hostedFixture(balance,payment),controller=f.newController();await controller.ready;
 const identity={hostedCheckout:async()=>controller,knownWallet:()=>({wallet:{totalUsdCents:String(balance)}})}as unknown as OpenIdentity,session={open:async()=>identity,import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<HostedCheckout request={{username:'merchant',amount:(payment/100).toFixed(2)}} identitySession={session}/>));
  const choices=[...host.querySelectorAll('.checkout-methods button')];expect(choices.map(button=>button.getAttribute('aria-label'))).toEqual(['Card or balance','Note']);expect(choices.every(button=>button.textContent==='')).toBe(true);expect(choices[1].querySelector('svg.lucide-banknote')).not.toBeNull();expect(choices[0].getAttribute('aria-pressed')).toBe('true');expect(f.begin).not.toHaveBeenCalled();expect(f.transfer).not.toHaveBeenCalled();
  await act(async()=>click(host,'Continue'));await settle(host,'Review payment');expect(controller.snapshot().approval).toMatchObject({method:'balance',cardAmountUsdCents:String(charge),balanceContributionUsdCents:String(Math.min(balance,payment))});expect([...host.querySelectorAll('dl>div')].find(row=>row.querySelector('dt')?.textContent==='Pay with')?.querySelector('dd')?.textContent).toBe(label);
  if(left>0&&charge>0)expect(host.textContent).toContain(`$0.${String(left).padStart(2,'0')} stays in your balance.`);
  await act(async()=>click(host,'Pay $'+(payment/100).toFixed(2)));
  if(charge){await settle(host,'Complete your payment.');await settle(host,'Check payment status');expect(f.begin).toHaveBeenCalledExactlyOnceWith((charge/100).toFixed(2),controller.snapshot().approval!.clientNonce,{checkoutId:controller.snapshot().approval!.checkoutId,username:'merchant'});expect(controller.snapshot().walletOutcome).toMatchObject({status:'funding',cardAmountUsdCents:String(charge),shortfallUsdCents:String(payment-balance)});f.creditCard();await act(async()=>click(host,'Check payment status'));}
  await settle(host,'Payment complete.');expect((await f.deps.readWallet()).totalUsdCents).toBe(String(left));expect(f.transfer).toHaveBeenCalledTimes(charge?2:1);await act(async()=>controller.check());expect(f.transfer).toHaveBeenCalledTimes(charge?2:1);expect(f.begin).toHaveBeenCalledTimes(charge?1:0);
 }finally{await act(async()=>root.unmount());}
});

it('ignores an older entry rejection after a replayed checkout opened successfully',async()=>{const f=hostedFixture(1000),controller=f.newController();await controller.ready;const identity={hostedCheckout:async()=>controller,knownWallet:()=>({wallet:{totalUsdCents:'1000'}}),backup:()=>({bytes:new Uint8Array([1]),filename:'identity_record.png',phrase:''})}as unknown as OpenIdentity;let reject!:(cause:Error)=>void;const session={open:vi.fn().mockImplementationOnce(()=>new Promise((_resolve,no)=>{reject=no;})).mockResolvedValue(identity),import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);try{await act(async()=>root.render(<StrictMode><HostedCheckout request={{username:'merchant',amount:'10.00'}} identitySession={session}/></StrictMode>));await act(async()=>reject(Error('closed older entry')));expect(host.textContent).not.toContain('Your saved account could not be opened');expect(f.transfer).not.toHaveBeenCalled();expect(f.begin).not.toHaveBeenCalled();}finally{await act(async()=>root.unmount());}});

it.each([599,250])('buys the Original with %i cents in the Wallet and downloads the exact file after reopen',async balance=>{
 const originalId='imported-'+'a'.repeat(64),f=hostedFixture(balance,599);
 const terms={schema:'bank.fixed-checkout.v1',saleId:'20000000-0000-4000-8000-000000000001',recipientUserId:'10000000-0000-4000-8000-000000000002',username:'merchant',currency:'usd',amountUsdCents:'599',originalId,originalSha256:'4353a1de7e0dcc4e87350e22d5c9ee9f3e70e8ce9c31533ec991bee8870c4814'};
 const {createOriginalPurchaseClient,originalPurchasePath}=await import('../src/receiz/original-checkout');
 const png=Uint8Array.of(137,80,78,71,13,10,26,10,1,2,3,4);
 const read=vi.fn(async(path:string)=>{
  if(path===originalPurchasePath(originalId,'merchant'))return Response.json({ok:true,terms});
  if(path===originalPurchasePath(originalId)&&f.state?.current.receipt?.fixedSale?.originalId===originalId)return new Response(png,{headers:{'content-disposition':"attachment; filename*=UTF-8''Original.png",'content-type':'image/png'}});
  return Response.json({ok:false,error:'payment_required'},{status:402});
 });
 const account=createOriginalPurchaseClient(read),downloaded=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{}),save=vi.spyOn(URL,'createObjectURL');
 const host=document.createElement('div');let root=createRoot(host);
 let controller=f.newController();
 const identity={hostedCheckout:async()=>controller,originalPurchase:account}as unknown as OpenIdentity;
 const session={open:async()=>identity,import:vi.fn(),close:vi.fn()};
 const open=async()=>act(async()=>root.render(<HostedCheckout request={{username:'merchant',originalId}} identitySession={session}/>));
 try{
  await open();await settle(host,'Continue');
  expect(host.querySelector<HTMLInputElement>('[aria-label="Payment amount"]')?.value).toBe('5.99');
  expect(host.textContent).not.toContain('Download Original');
  expect(host.querySelector('[aria-label="Payment method"]')).toBeNull();
  await act(async()=>click(host,'Continue'));
  await settle(host,'Review payment');
  if(balance===250){
   expect(host.textContent).toContain('$2.50');
   expect(host.textContent).toContain('$3.49');
  }
  await act(async()=>click(host,'Pay $5.99'));
  if(balance===250){
   await settle(host,'Complete your payment.');
   expect(f.begin).toHaveBeenCalledExactlyOnceWith('3.49',controller.snapshot().approval!.clientNonce,{checkoutId:controller.snapshot().approval!.checkoutId,username:'merchant'});
   expect(host.textContent).not.toContain('Download Original');
   await act(async()=>root.unmount());
   root=createRoot(host);controller=f.newController();
   await open();await settle(host,'Resume secure checkout');
   await act(async()=>click(host,'Resume secure checkout'));await settle(host,'Check payment status');
   f.creditCard();
   await act(async()=>click(host,'Check payment status'));
  }else expect(f.begin).not.toHaveBeenCalled();
  await settle(host,'Original unlocked.');
  const paid=controller.snapshot().receipt!;
  expect(f.request.mock.calls.filter(([path])=>path==='/api/connect/transfers/original')).toHaveLength(balance===250?2:1);
  expect(paid).toMatchObject({fixedSale:{originalId},amountUsdCents:'599'});
  await act(async()=>root.unmount());
  root=createRoot(host);controller=f.newController();
  await open();await settle(host,'Download Original');
  await act(async()=>click(host,'Download Original'));
  await settle(host,'Download Original');
  expect(downloaded).toHaveBeenCalledOnce();
  expect((downloaded.mock.instances[0] as HTMLAnchorElement).download).toBe('Original.png');
  expect(new Uint8Array(await (save.mock.calls[0][0] as Blob).arrayBuffer())).toEqual(png);
  expect(read.mock.calls).toEqual([[originalPurchasePath(originalId,'merchant')],[originalPurchasePath(originalId)]]);
  expect(f.state?.current.receipt?.transferId).toBe(paid.transferId);
 }finally{await act(async()=>root.unmount());save.mockRestore();downloaded.mockRestore();}
});

it('overlaps an approved shortfall with a credential-free frame and issues only one checkout', async () => {
 const f=hostedFixture(0), controller=f.newController();
 await controller.ready;
 const identity={hostedCheckout:async()=>controller} as unknown as OpenIdentity;
 const session={open:async()=>identity,import:vi.fn(),close:vi.fn()};
 const host=document.createElement('div'),root=createRoot(host);
 let release!:()=>void;
 const waiting=new Promise<void>(resolve=>{release=resolve;});
 f.begin.mockImplementationOnce(async()=>{
  await waiting;
  return {sessionId:'cs_test_payment123',clientSecret:'fixture',amountUsdCents:'1000',cardFields:true as const};
 });
 try {
  await act(async()=>root.render(<HostedCheckout request={{username:'merchant',amount:'10.00'}} identitySession={session}/>));
  await act(async()=>click(host,'Continue'));
  await settle(host,'Review payment');
  expect(host.querySelector('iframe')).toBeNull();
  expect(f.begin).not.toHaveBeenCalled();
  await act(async()=>click(host,'Pay $10.00'));
  for(let i=0;i<40&&!host.querySelector('iframe');i++)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,5));});
  const frame=host.querySelector('iframe')!;
  expect(frame?.src).toBe('https://receiz.com/payments/embed/checkout#prepare');
  expect(frame.name).toBe('');
  expect(frame.hidden).toBe(true);
  Object.defineProperty(frame,'contentWindow',{value:window,configurable:true});
  act(()=>{window.dispatchEvent(new MessageEvent('message',{origin:'https://receiz.com',source:window,
   data:{source:'receiz-pay-embed',type:'checkout-prepared'}}));});
  await act(async()=>release());
  await settle(host,'Complete your payment.');
  expect(host.querySelector('iframe')).toBe(frame);
  expect(frame.src).toContain('cs_test_payment123');
  expect(f.begin).toHaveBeenCalledOnce();
 } finally { release();await act(async()=>root.unmount()); }
});
