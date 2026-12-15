// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {TwinUpgradePanel} from '../src/features/messages/TwinUpgradePanel';
import type {OpenIdentity} from '../src/receiz/native-identity';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
it('opens only on request, keeps secure checkout in Bankeiz and confirms actual entitlement before enabling Twin',async()=>{
 const upgrade=vi.fn().mockResolvedValueOnce({accountUid:'owner',twinAccess:false,checkout:{sessionId:'cs_test_upgrade123',clientSecret:'cs_test_upgrade123_secret_fixture',interval:'year'}}).mockResolvedValueOnce({accountUid:'owner',twinAccess:false}).mockResolvedValueOnce({accountUid:'owner',twinAccess:true});
 const identity={upgradeTwin:upgrade} as unknown as OpenIdentity,onUpgraded=vi.fn(),host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const click=async(text:string)=>{const button=[...host.querySelectorAll('button')].find(node=>node.textContent===text)!;expect(button).toBeTruthy();await act(async()=>button.click());};
 try{
  await act(async()=>root.render(<TwinUpgradePanel identity={identity} onUpgraded={onUpgraded}/>));expect(upgrade).not.toHaveBeenCalled();expect(host.querySelector('iframe')).toBeNull();
  await click('Explore Business');expect(upgrade).not.toHaveBeenCalled();await click('Yearly');await click('Continue to secure payment');expect(upgrade).toHaveBeenCalledWith({action:'checkout',interval:'year'});
  const frame=host.querySelector('iframe')!;expect(frame.title).toBe('Secure account upgrade');expect(frame.getAttribute('src')).toContain('https://receiz.com/payments/embed/checkout#client_secret=');expect(frame.getAttribute('src')).not.toContain('amount_usd_cents');
  await click('Check upgrade status');expect(onUpgraded).not.toHaveBeenCalled();await click('Check upgrade status');expect(onUpgraded).toHaveBeenCalledOnce();expect(upgrade).toHaveBeenLastCalledWith({action:'status',sessionId:'cs_test_upgrade123'});
 }finally{await act(async()=>root.unmount());host.remove();}
});
it('resumes the same embedded checkout after unmounting and reopening the Twin view',async()=>{
 let finish!:(value:unknown)=>void;const upgrade=vi.fn(()=>new Promise(done=>{finish=done;}));
 const identity={upgradeTwin:upgrade} as unknown as OpenIdentity,host=document.createElement('div');document.body.append(host);let root=createRoot(host);
 const render=()=>root.render(<TwinUpgradePanel identity={identity} onUpgraded={()=>{}}/>);
 const click=async(text:string)=>{await act(async()=>[...host.querySelectorAll('button')].find(node=>node.textContent===text)!.click());};
 try{
  await act(async()=>render());await click('Explore Business');await click('Continue to secure payment');
  await act(async()=>root.unmount());
  finish({accountUid:'owner',twinAccess:false,checkout:{sessionId:'cs_test_retained123',clientSecret:'cs_test_retained123_secret_fixture',interval:'month'}});
  root=createRoot(host);await act(async()=>render());
  expect(host.querySelector('iframe')?.getAttribute('src')).toContain('session_id=cs_test_retained123');expect(upgrade).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount());host.remove();}
});

it('opens Enterprise messaging for BJ without an upgrade or speculative Twin',async()=>{
 const {readProfileAccountAction,consumeProfileAccountAction}=await import('../src/receiz/profile-actions');
 const upgradeTwin=vi.fn(),host=document.createElement('div');
 document.body.append(host);
 const root=createRoot(host);
 try{
  await act(async()=>root.render(<TwinUpgradePanel initialReview identity={{upgradeTwin} as unknown as OpenIdentity} onUpgraded={vi.fn()}/>));
  expect(host.querySelector('iframe')).toBeNull();
  const click=async(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(node=>node.textContent===label)!.click());
  const phone=host.querySelector<HTMLButtonElement>('[aria-label="Call BJ Klock’s Twin"]')!;
  expect(phone.textContent).toBe('');
  await act(async()=>phone.click());
  const frame=document.querySelector('.bank-bj-dialog iframe')!;
  expect(frame.getAttribute('src')).toBe('https://receiz.com/world/embed/bjklock?world-intent=conversation#twin-call');
  const control=async(label:string)=>act(async()=>document.querySelector<HTMLButtonElement>('[aria-label="'+label+'"]')!.click());
  await control('Minimize Twin');
  await act(async()=>root.render(<div>Next page</div>));
  await control('Restore BJ Klock’s Twin');
  expect(document.querySelector('.bank-bj-dialog iframe')).toBe(frame);
  await control('Close Twin');
  expect(document.querySelector('.bank-bj-dialog')).toBeNull();
  await act(async()=>root.render(<TwinUpgradePanel initialReview identity={{upgradeTwin} as unknown as OpenIdentity} onUpgraded={vi.fn()}/>));
  await click('Message BJ Klock');
  expect(readProfileAccountAction()).toMatchObject({kind:'messages',profile:{username:'bjklock',userId:'eecb99a0-9c6a-4e89-813b-f76331ea9c41'}});
  expect(upgradeTwin).not.toHaveBeenCalled();
 }finally{
  const pending=readProfileAccountAction();
  if(pending)consumeProfileAccountAction(pending.id);
  await act(async()=>root.unmount());
  host.remove();
 }
});

it('calls the owner or the identified Twin only, using the existing portable conversation', async()=>{
 const {TwinCallButton}=await import('../src/features/messages/TwinCallButton');
 const host=document.createElement('div');document.body.append(host);
 const root=createRoot(host);
 try{
  await act(async()=>root.render(<TwinCallButton username="owner" name="Owner" own/>));
  expect(document.querySelector('.bank-bj-dialog')).toBeNull();
  await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Call your Twin"]')!.click());
  const frame=document.querySelector<HTMLIFrameElement>('.bank-bj-dialog iframe')!;
  expect(frame.src).toBe('https://receiz.com/world/embed/owner?world-intent=conversation#twin-call');
  expect(frame.dataset.presented).toBe('false');
  const post=vi.fn();
  Object.defineProperty(frame,'contentWindow',{value:{postMessage:post}});
  const emit=(username:string,origin='https://receiz.com',source:Window|null=frame.contentWindow,canCall=true)=>
   act(async()=>{window.dispatchEvent(new MessageEvent('message',{source,origin,data:{type:'receiz:twin-stage',username,open:true,canCall}}));});
  await emit('other');await emit('owner','https://example.org');await emit('owner','https://receiz.com',window);
  await emit('owner','https://receiz.com',frame.contentWindow,false);
  expect(post).not.toHaveBeenCalled();
  expect(frame.dataset.presented).toBe('false');
  const opening={type:'receiz:twin-stage',username:'owner',open:true,opening:true,canCall:false};
  const paint=(source:Window|null)=>act(async()=>{window.dispatchEvent(new MessageEvent('message',{source,origin:'https://receiz.com',data:opening}));});
  await paint(window);
  expect(frame.dataset.presented).toBe('false');
  await paint(frame.contentWindow);
  expect(frame.dataset.presented).toBe('true');
  expect(post).not.toHaveBeenCalled();
  const dialog=frame.closest('dialog')!;
  await act(async()=>dialog.querySelector<HTMLButtonElement>('[aria-label="Minimize Twin"]')!.click());
  await emit('owner');
  expect(post).not.toHaveBeenCalled();
  await act(async()=>document.querySelector<HTMLButtonElement>('[aria-label="Restore Your Twin"]')!.click());
  await act(async()=>{dialog.dispatchEvent(new Event('toggle'));});
  expect(post).toHaveBeenCalledExactlyOnceWith({type:'receiz:twin-call',username:'owner'},'https://receiz.com');
  await emit('owner');await emit('owner');
  expect(post).toHaveBeenCalledExactlyOnceWith({type:'receiz:twin-call',username:'owner'},'https://receiz.com');
  expect(dialog.querySelector('header')).toBeNull();
  await act(async()=>{window.dispatchEvent(new MessageEvent('message',{source:frame.contentWindow,origin:'https://receiz.com',
   data:{...opening,opening:false,call:true}}));});
  expect(dialog.querySelector('[aria-label="Minimize Twin"]')).toBeTruthy();
  expect(dialog.querySelector('[aria-label="Close Twin"],[aria-label="End Twin call"]')).toBeNull();
  await act(async()=>dialog.querySelector<HTMLButtonElement>('[aria-label="Minimize Twin"]')!.click());
  await act(async()=>document.querySelector<HTMLButtonElement>('[aria-label="End Twin call"]')!.click());
  expect(frame.isConnected).toBe(false);
 }finally{await act(async()=>root.unmount());host.remove();}
});
