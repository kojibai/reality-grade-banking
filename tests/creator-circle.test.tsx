// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {CreatorCircle} from '../src/features/account/CreatorCircle';
import type {OpenIdentity} from '../src/receiz/native-identity';
import {creatorReport} from '../src/receiz/creator-report';
import {selectInvite,selectedInvite,forgetInvite} from '../src/receiz/creator-invite';
import {requestTwinUpgrade} from '../src/receiz/twin-upgrade';
import {parseRoute,routeHash} from '../src/core/routes';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const uid='11111111-1111-4111-8111-111111111111',code='CREATOR1';
const profile={referralCode:code,status:'active',payoutEmail:'private@example.com'};
const row={plan:'business',commissionCents:3725,status:'pending'};
const summary={profile,mode:'live',snapshot:{clicks30d:8,paid30d:1},recentConversions:[{...row,userId:'hidden'}]};
afterEach(()=>{sessionStorage.clear();vi.unstubAllGlobals();});

it('projects only live activity and never interprets a demonstration as a payment',()=>{
 expect(creatorReport(summary)).toEqual({code,status:'active',clicks:8,paidSignups:1,activity:[row]});
 const demo={...summary,mode:'simulated'};
 expect(()=>creatorReport(demo)).toThrow();
 expect(()=>creatorReport(demo,'OTHER')).toThrow();
 expect(creatorReport(demo,code)).toEqual({code,status:'active',clicks:null,paidSignups:null,activity:null});
 expect(()=>creatorReport({...summary,recentConversions:[{...row,status:'unknown'}]})).toThrow();
});
it('round trips only exact Creator Circle destinations',()=>{
 for(const hash of ['#account/profile/creators','#account/profile/invite/'+code]){
  const {panel,sheet}=parseRoute(hash);
  expect(routeHash(panel,sheet)).toBe(hash);
 }
 for(const value of ['bad','AA/BB','%43REATOR1',code+'/more',code+'?x']){
  expect(parseRoute('#account/profile/invite/'+value).sheet).not.toHaveProperty('invite');
 }
});
it('isolates a selected invite by account and limits attribution to plan checkout',async()=>{
 const bodies:Record<string,unknown>[]=[];
 vi.stubGlobal('fetch',async(_:string,init:RequestInit)=>{
  const body=JSON.parse(String(init.body));bodies.push(body);
  return Response.json({ok:true,twinAccess:false,accountUid:body.accountUid});
 });
 selectInvite(uid,code);
 forgetInvite('other');
 await requestTwinUpgrade(uid,{}, {action:'checkout',interval:'month'});
 await requestTwinUpgrade('other',{}, {action:'checkout',interval:'month'});
 await requestTwinUpgrade(uid,{}, {action:'credits-balance'});
 await requestTwinUpgrade(uid,{}, {action:'status'});
 forgetInvite(uid);
 await requestTwinUpgrade(uid,{}, {action:'checkout',interval:'year'});
 expect(bodies.map(x=>x.ref)).toEqual([code,undefined,undefined,undefined,undefined]);
});
async function mount(invite?:string){
 const host=document.createElement('div'),root=createRoot(host);
 const upgradeTwin=vi.fn(async()=>({accountUid:uid,twinAccess:false,creator:creatorReport(summary),invite}));
 const identity={upgradeTwin,knownProfile:()=>({username:'studio'}),walletReceivingAddress:()=>uid} as unknown as OpenIdentity;
 await act(async()=>root.render(<CreatorCircle identity={identity} onRefresh={vi.fn()} invite={invite} onClose={()=>{}}/>));
 function button(label:string){
  const found=[...host.querySelectorAll('button')].find(el=>el.textContent===label);
  if(!found)throw Error('Missing button '+label+' in '+host.textContent);
  return found;
 }
 return {host,button,upgradeTwin,close:()=>act(()=>root.unmount())};
}
it('loads the profile link, disclosure and QR automatically on dashboard entry',async()=>{
 const ui=await mount();
 try{
  expect(ui.host.textContent).not.toContain('Get my free link');
  expect(ui.upgradeTwin).toHaveBeenCalledTimes(1);
  expect(ui.upgradeTwin).toHaveBeenCalledWith({action:'creator-report'});
  expect(ui.host.querySelector('.creator-code a')?.getAttribute('href')).toEqual('https://bankeiz.com/studio/?via='+code);
  expect(ui.host.querySelector('svg[role="img"] path')).toBeTruthy();
  expect(ui.host.textContent).toContain('Ad · I earn a commission');
  expect(ui.host.textContent).toContain('$37.25');
  expect(ui.host.textContent).toContain('Pending');
  expect(selectedInvite(uid)).toBeUndefined();
 }finally{await ui.close();}
});
it('requires explicit acceptance and keeps removal effective on returning from plan review',async()=>{
 const ui=await mount(code);
 try{
  expect(ui.upgradeTwin).not.toHaveBeenCalled();
  await act(async()=>ui.button('Use invite & see plans').click());
  expect(ui.upgradeTwin).toHaveBeenCalledExactlyOnceWith({action:'creator-invite',ref:code});
  expect(selectedInvite(uid)).toBe(code);
  await act(async()=>ui.button('Remove').click());
  await act(async()=>ui.button('Back to invite').click());
  expect(selectedInvite(uid)).toBeUndefined();
  expect(ui.button('Use invite & see plans')).toBeTruthy();
 }finally{await ui.close();}
});

it('personalizes each campaign without dropping disclosure, tracking code or plan status',async()=>{
 const ui=await mount();
 try{
  expect(ui.upgradeTwin).toHaveBeenCalledOnce();
  const select=ui.host.querySelector('select')!;
  expect(select.options.length).toBe(6);
  const copy=vi.fn(async(_value:string)=>{});
  vi.stubGlobal('navigator',{clipboard:{writeText:copy}});
  const seen=new Set<string>();
  for(let n=0;n<select.options.length;n++){
   await act(async()=>{select.value=String(n);select.dispatchEvent(new Event('change',{bubbles:true}));});
   await act(async()=>ui.button('Copy caption and link').click());
   const text=copy.mock.calls[n][0];
   expect(text.startsWith('Ad · I earn a commission')).toBe(true);
   expect(text.endsWith('https://bankeiz.com/studio/?via='+code)).toBe(true);
   seen.add(text);
  }
  expect(seen.size).toBe(6);
  expect(ui.host.querySelector('.creator-totals')?.textContent).toBe('Pending$37.25');
  expect(ui.upgradeTwin).toHaveBeenCalledOnce();
 }finally{await ui.close();}
});

it('shares an in-flight report with the dashboard, restores it on reopen and keeps separate accounts isolated',async()=>{
 const {prepareCreatorReport}=await import('../src/features/account/creator-session');
 const upgradeTwin=vi.fn(async()=>({accountUid:uid,twinAccess:false,creator:creatorReport(summary)}));
 const identity={upgradeTwin,knownProfile:()=>({username:'studio'}),walletReceivingAddress:()=>uid} as unknown as OpenIdentity;
 const host=document.createElement('div'),root=createRoot(host);
 const show=(id:OpenIdentity)=>act(async()=>root.render(<CreatorCircle identity={id} onRefresh={vi.fn()} onClose={()=>{}}/>));
 try{
   const pending=prepareCreatorReport(identity);
   expect(prepareCreatorReport(identity)).toBe(pending);
   await show(identity);
   for(let n=0;n<12;n++){await act(async()=>root.render(null));await show(identity);}
   expect(upgradeTwin).toHaveBeenCalledOnce();
   expect(host.textContent).toContain('Copy link');
   await act(async()=>host.querySelector<HTMLButtonElement>('.creator-panel > .secondary-button')!.click());
   expect(upgradeTwin).toHaveBeenCalledTimes(2);
   await show({...identity,walletReceivingAddress:()=>'someone-else'});
   expect(host.querySelector('.creator-code')).toBeNull();
   expect(host.textContent).not.toContain('$37.25');
 }finally{act(()=>root.unmount());}
});

it('reuses one encrypted display and QR across long pauses, cold opens and unavailable delivery',async()=>{
 const vault=await import('../src/receiz/identity-vault');
 const {creatorState,restoreCreatorDisplay}=await import('../src/features/account/creator-session');
 let saved:unknown=null;
 const load=vi.spyOn(vault,'loadCreatorDisplay').mockImplementation(async()=>saved);
 const save=vi.spyOn(vault,'saveCreatorDisplay').mockImplementation(async(_,next)=>{saved=next});
 const upgradeTwin=vi.fn(async()=>({accountUid:uid,creator:creatorReport(summary)}));
 const identity={binding:{artifactSha256:'a'.repeat(64)},upgradeTwin,walletReceivingAddress:()=>uid,knownProfile:()=>({username:'studio'})} as unknown as OpenIdentity;
 const host=document.createElement('div'),root=createRoot(host);
 const show=(owner:OpenIdentity)=>root.render(<CreatorCircle identity={owner} onRefresh={vi.fn()} onClose={()=>{}}/>);
 const clock=vi.spyOn(performance,'now').mockReturnValue(0);
 try{
  await restoreCreatorDisplay(identity);
  expect(upgradeTwin).not.toHaveBeenCalled();
  await act(async()=>show(identity));
  await creatorState(identity).writing;
  const symbol=creatorState(identity).symbol;
  expect(symbol?.link).toContain('?via='+code);
  expect(save).toHaveBeenCalledOnce();
  clock.mockReturnValue(3600000);
  act(()=>root.render(null));
  act(()=>show(identity));
  expect(host.textContent).toContain('Copy link');
  expect(creatorState(identity).symbol).toBe(symbol);
  expect(upgradeTwin).toHaveBeenCalledOnce();
  expect(load).toHaveBeenCalledOnce();
  await act(async()=>host.querySelector<HTMLButtonElement>('.creator-panel > .secondary-button')!.click());
  await creatorState(identity).writing;
  expect(save).toHaveBeenCalledOnce();
  upgradeTwin.mockResolvedValueOnce({accountUid:uid,creator:{...creatorReport(summary),clicks:21}});
  await act(async()=>host.querySelector<HTMLButtonElement>('.creator-panel > .secondary-button')!.click());
  await creatorState(identity).writing;
  expect(save).toHaveBeenCalledTimes(2);
  expect(creatorState(identity).symbol).toBe(symbol);
  act(()=>root.render(null));
  const offline=vi.fn().mockRejectedValue(Error('offline'));
  const cold={...identity,upgradeTwin:offline};
  await restoreCreatorDisplay(cold);
  act(()=>show(cold));
  expect(host.textContent).toContain('Copy link');
  expect(host.querySelector('.creator-metrics dd')?.textContent).toBe('21');
  expect(offline).not.toHaveBeenCalled();
  await act(async()=>host.querySelector<HTMLButtonElement>('.creator-panel > .secondary-button')!.click());
  expect(offline).toHaveBeenCalledOnce();
  expect(host.textContent).toContain('$37.25');
  expect(load).toHaveBeenCalledTimes(2);
  const other={...cold,walletReceivingAddress:()=>'other'};
  await act(async()=>show(other));
  expect(host.querySelector('.creator-code')).toBeNull();
  expect(host.textContent).not.toContain('$37.25');
 }finally{act(()=>root.unmount());clock.mockRestore();load.mockRestore();save.mockRestore();}
});
