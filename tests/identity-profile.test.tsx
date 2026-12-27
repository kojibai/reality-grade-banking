// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { LiveActions } from '../src/features/account/LiveActions';
import type { OpenIdentity } from '../src/receiz/native-identity';
import {publishAccountAppearance,readAccountAppearance} from '../src/receiz/account-appearance';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

it.each([
  { username: 'receiz_public_name', current: 'confirmed_profile', expected: 'confirmed_profile' },
  { username: 'receiz_public_name', current: null, expected: 'receiz_public_name' },
  { username: null, current: null, expected: 'receiz_device_original_owner' },
])('shows the assigned public identity without rewriting its signed ownership coordinate: $expected', ({ username, current, expected }) => {
  const host = document.createElement('div'), root = createRoot(host);
  const identity = {
    username, accountUsername: () => current,
    binding: { identityOwnerReceizId: 'receiz_device_original_owner' },
    needsPhrase: false,
  } as unknown as OpenIdentity;
  try {
    act(() => root.render(<LiveActions action={{ kind: 'profile' }} identity={identity} wallet={null} active={false} onClose={() => {}} onForget={async () => {}} onRefresh={() => {}} />));
    expect(host.querySelector('code')?.textContent).toBe(expected);
    expect(host.textContent).toContain('receiz_device_original_owner');
    expect(identity.binding.identityOwnerReceizId).toBe('receiz_device_original_owner');
  } finally { act(() => root.unmount()); }
});

function profileHarness(identity:OpenIdentity){
 const host=document.createElement('div'),root=createRoot(host);
 const render=(value:OpenIdentity)=>act(()=>root.render(<LiveActions action={{kind:'profile'}} identity={value} wallet={null} active={false} onClose={()=>{}} onForget={async()=>{}} onRefresh={()=>{}}/>));
 render(identity);return {host,render,close:()=>act(()=>root.unmount())};
}
const unresolvedIdentity=(prepareReceivingUsername:()=>Promise<string>)=>({username:null,accountUsername:()=>null,binding:{identityOwnerReceizId:'receiz_device_'+('a'.repeat(64))},needsPhrase:false,prepareReceivingUsername}) as unknown as OpenIdentity;
it.each([null,'receiz_device_'+('b'.repeat(64))])('shows the profile entry on the first frame without connecting and resolves the existing public name only on tap (%s)',async username=>{
 let resolve!:(value:string)=>void;const prepare=vi.fn(()=>new Promise<string>(done=>{resolve=done;})),h=profileHarness({...unresolvedIdentity(prepare),username}),navigate=vi.fn();
 addEventListener('bankeiz:navigate-public',navigate);
 try{
  const entry=h.host.querySelector<HTMLButtonElement>('.identity-public-profile-link');expect(entry).toBeTruthy();expect(entry?.textContent).toContain('Your public profile');expect(prepare).not.toHaveBeenCalled();
  await act(async()=>{entry!.click();entry!.click();});expect(prepare).toHaveBeenCalledTimes(1);
  await act(async()=>{resolve('confirmed_owner');});
  expect(navigate).toHaveBeenCalledTimes(1);expect((navigate.mock.calls[0][0] as CustomEvent).detail).toEqual({path:'/confirmed_owner/'});
  expect(h.host.querySelector<HTMLAnchorElement>('.identity-public-profile-link')?.getAttribute('href')).toBe('/confirmed_owner/');
 }finally{removeEventListener('bankeiz:navigate-public',navigate);h.close();}
});
it('never opens a previous identity profile after the account changes during name preparation',async()=>{
 let resolve!:(value:string)=>void;const first=unresolvedIdentity(()=>new Promise<string>(done=>{resolve=done;})),h=profileHarness(first),navigate=vi.fn();addEventListener('bankeiz:navigate-public',navigate);
 try{await act(async()=>{h.host.querySelector<HTMLButtonElement>('.identity-public-profile-link')!.click();});h.render(unresolvedIdentity(async()=>'new_owner'));await act(async()=>{resolve('previous_owner');});expect(navigate).not.toHaveBeenCalled();expect(h.host.textContent).not.toContain('previous_owner');}
 finally{removeEventListener('bankeiz:navigate-public',navigate);h.close();}
});
it('keeps an unresolved profile entry usable after a failed name read without making up a link',async()=>{
 const prepare=vi.fn().mockRejectedValueOnce(Error('source_unavailable')).mockResolvedValueOnce('confirmed_owner'),h=profileHarness(unresolvedIdentity(prepare)),navigate=vi.fn();addEventListener('bankeiz:navigate-public',navigate);
 try{await act(async()=>{h.host.querySelector<HTMLButtonElement>('.identity-public-profile-link')!.click();});expect(navigate).not.toHaveBeenCalled();expect(h.host.querySelector('.identity-public-profile-link')?.getAttribute('href')).toBeNull();expect(h.host.querySelector<HTMLButtonElement>('.identity-public-profile-link')?.disabled).toBe(false);await act(async()=>{h.host.querySelector<HTMLButtonElement>('.identity-public-profile-link')!.click();});expect(navigate).toHaveBeenCalledTimes(1);}
 finally{removeEventListener('bankeiz:navigate-public',navigate);h.close();}
});
it('uses a known public name immediately without preparing another connection',()=>{
 const prepare=vi.fn(async()=>'unneeded'),identity={...unresolvedIdentity(prepare),accountUsername:()=> 'known_owner'},h=profileHarness(identity);
 try{expect(h.host.querySelector<HTMLAnchorElement>('.identity-public-profile-link')?.getAttribute('href')).toBe('/known_owner/');expect(prepare).not.toHaveBeenCalled();}finally{h.close();}
});

it('links a generated profile by its full public name without another account read',()=>{
 const full='pbahqdfouqyxgsifcy',prepare=vi.fn(async()=>{throw Error('UNNEEDED_READ');});
 const identity={...unresolvedIdentity(prepare),username:'receiz_'+full,accountUsername:()=> 'receiz_'+full.slice(0,-1)};
 const h=profileHarness(identity);
 try{
  expect(h.host.querySelector('.identity-public-profile-link')?.getAttribute('href')).toBe('/'+full+'/');
  expect(h.host.querySelector('code')?.textContent).toBe(full);
  expect(prepare).not.toHaveBeenCalled();
 }finally{h.close();}
});

it('prepares the optional PNG only on backup click, coalesces taps and keeps exact original download after failure',async()=>{
 let finish!:(value:{bytes:Uint8Array;filename:string;phrase:string})=>void;
 const exported=vi.fn(()=>new Promise<{bytes:Uint8Array;filename:string;phrase:string}>(done=>{finish=done;})),backup=vi.fn(()=>({bytes:new Uint8Array([1,2]),filename:'original.receizkey',phrase:''}));
 const identity={...unresolvedIdentity(async()=>'maya'),backup,exportIdentityRecord:exported},h=profileHarness(identity),downloads:string[]=[];
 const url=vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:synthetic-backup'),click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){downloads.push(this.download);});
 try{
  expect(exported).not.toHaveBeenCalled();expect(backup).not.toHaveBeenCalled();
  const button=h.host.querySelector<HTMLButtonElement>('.primary-button')!;await act(async()=>{button.click();button.click();});expect(exported).toHaveBeenCalledTimes(1);expect(downloads).toEqual([]);expect(button.disabled).toBe(true);
  await act(async()=>finish({bytes:new Uint8Array([137,80,78,71]),filename:'identity_record_maya.png',phrase:''}));expect(downloads).toEqual(['identity_record_maya.png']);expect(backup).not.toHaveBeenCalled();
  exported.mockRejectedValueOnce(Error('IDENTITY_RECORD_PRESENTATION_REQUIRED'));await act(async()=>button.click());expect(h.host.textContent).toContain('PNG');expect(downloads).toHaveLength(1);
  const original=[...h.host.querySelectorAll('button')].find(node=>node.textContent?.includes('Download original Identity Record'));expect(original).toBeTruthy();await act(async()=>original!.click());expect(backup).toHaveBeenCalledTimes(1);expect(downloads.at(-1)).toBe('original.receizkey');
 }finally{h.close();url.mockRestore();click.mockRestore();}
});

it('does not download a previous identity backup after account selection changes during export',async()=>{
 let finish!:(value:{bytes:Uint8Array;filename:string;phrase:string})=>void;const first={...unresolvedIdentity(async()=>'maya'),backup:vi.fn(),exportIdentityRecord:()=>new Promise<{bytes:Uint8Array;filename:string;phrase:string}>(done=>{finish=done;})},h=profileHarness(first),download=vi.spyOn(URL,'createObjectURL');
 try{await act(async()=>h.host.querySelector<HTMLButtonElement>('.primary-button')!.click());h.render(unresolvedIdentity(async()=>'new_owner'));await act(async()=>finish({bytes:new Uint8Array([1]),filename:'previous.png',phrase:''}));expect(download).not.toHaveBeenCalled();expect(h.host.textContent).not.toContain('original file');}finally{h.close();download.mockRestore();}
});


it('reopens the popover with the exact saved owner portrait and chosen username before a session read',()=>{
 const previous=readAccountAppearance(),keyId='c'.repeat(64),uid='retained-account',avatar='https://receiz.com/current-photo.webp';
 const prepare=vi.fn(async()=>{throw Error('UNNEEDED_READ');});
 const identity={...unresolvedIdentity(prepare),binding:{...unresolvedIdentity(prepare).binding,keyId},username:'older_name',
  knownWallet:()=>({wallet:{userId:uid}})} as OpenIdentity;
 publishAccountAppearance({name:'Current Name',username:'chosen_name',avatarUrl:avatar,accountUid:uid,identityKeyId:keyId});
 const h=profileHarness(identity);
 try{
  expect(h.host.querySelector('code')?.textContent).toBe('chosen_name');
  expect(h.host.querySelector('img')?.getAttribute('src')).toBe(avatar);
  expect(h.host.querySelector('.identity-public-profile-link')?.getAttribute('href')).toBe('/chosen_name/');
  expect(prepare).not.toHaveBeenCalled();
  h.render({...identity,confirmedAccountUsername:()=> 'renamed_owner'});
  expect(h.host.querySelector('code')?.textContent).toBe('renamed_owner');
  h.render({...identity,binding:{...identity.binding,keyId:'f'.repeat(64)}});
  expect(h.host.querySelector('code')?.textContent).toBe('older_name');
  expect(h.host.querySelector('img')).toBeNull();
 }finally{h.close();publishAccountAppearance(previous);}
});

it("opens Drive through the same account action without leaving the document",()=>{
 const identity={username:"drive_owner",binding:{identityOwnerReceizId:"drive_owner"},needsPhrase:false} as unknown as OpenIdentity;
 const panel=profileHarness(identity);
 const original=location.href;
 const change=vi.fn();
 addEventListener("receiz-bank:surface",change);
 try{
  const drive=Array.from(panel.host.querySelectorAll("button.identity-vault-entry")).find(row=>row.querySelector("strong")?.textContent==="Drive");
  expect(drive).toBeDefined();
  expect(panel.host.querySelector('a[href="/drive"]')).toBeNull();
  act(()=>{(drive as HTMLButtonElement).click();});
  expect(location.pathname).toBe("/drive");
  expect(change).toHaveBeenCalledTimes(1);
 }finally{removeEventListener("receiz-bank:surface",change);history.replaceState(null,"",original);panel.close();}
});

it('retains the owner Drive across repeat visits, reads locally once and does no delivery before the tap',async()=>{
 const {IDBFactory,IDBIndex}=await import('fake-indexeddb');
 vi.stubGlobal('indexedDB',new IDBFactory());
 const reads=vi.spyOn(IDBIndex.prototype,'getAll');
 const {BankDrive}=await import('../src/drive/BankDrive');
 const host=document.createElement('div'),root=createRoot(host);
 const request=vi.fn(async()=>Response.json({entries:[],incoming:[],grants:[]}));
 const make=(uid:string)=>({walletReceivingAddress:()=>uid,drive:vi.fn(async()=>({uid,brand:'Bankeiz',request}))}) as unknown as OpenIdentity;
 const a=make('owner-a'),b=make('owner-b');
 const show=async(identity:OpenIdentity,route:string|null)=>{
  await act(async()=>{root.render(<BankDrive identity={identity} route={route} onAccount={()=>{}}/>);});
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,12));});
 };
 try{
  await show(a,null);
  const sheet=host.querySelector('style[data-drive-styles]');
  expect(sheet?.textContent).toContain('.dv');
  const search=host.querySelector('input[type=search]');
  expect(search).not.toBeNull();
  expect(reads).toHaveBeenCalledTimes(1);
  expect(request).not.toHaveBeenCalled();
  await show(a,'');await show(a,null);await show(a,'');
  expect(host.querySelector('input[type=search]')).toBe(search);
  expect(host.querySelector('style[data-drive-styles]')).toBe(sheet);
  expect(host.querySelectorAll('style[data-drive-styles]')).toHaveLength(1);
  expect(a.drive).toHaveBeenCalledTimes(1);
  expect(reads).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(1);
  await show(b,'');
  expect(host.querySelector('input[type=search]')).not.toBe(search);
  expect(b.drive).toHaveBeenCalledTimes(1);
  expect(reads).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenCalledTimes(2);
 }finally{act(()=>root.unmount());reads.mockRestore();vi.unstubAllGlobals();}
});

it('keeps a My Drive shortcut when an older index returns and clears it on account change',async()=>{
 const {IDBFactory}=await import('fake-indexeddb');
 vi.stubGlobal('indexedDB',new IDBFactory());
 const {BankDrive}=await import('../src/drive/BankDrive');
 const host=document.createElement('div'),root=createRoot(host);
 const share={id:crypto.randomUUID(),title:'Shared studio',sender:'Creator',access:'public' as const,recipient:'',root:crypto.randomUUID(),items:[]};
 const calls:string[]=[];
 let finish!:()=>void;
 const pending=new Promise<void>(resolve=>{finish=resolve;});
 const make=(uid:string)=>({walletReceivingAddress:()=>uid,drive:async()=>({uid,brand:'Bankeiz',
  request:async(body:{op:string;uid:string;share:string})=>{
   calls.push(body.uid+'/'+body.op);
   if(body.op==='pin'){
    expect(body.share).toBe(share.id);
    return Response.json({own:false});
   }
   if(uid==='first')await pending;
   return Response.json({entries:[],incoming:[],grants:[]});
  }})}) as unknown as OpenIdentity;
 const owner=make('first');
 try{
  await act(async()=>{root.render(<BankDrive identity={owner} route="" arrival={share} onAccount={()=>{}}/>);});
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20));});
  expect(host.textContent).toContain(share.title);
  await act(async()=>{finish();await pending;});
  expect(host.textContent).toContain(share.title);
  expect(calls.filter(call=>call.endsWith('/pin'))).toEqual(['first/pin']);
  expect(host.querySelectorAll('a[href*="'+share.id+'"]')).toHaveLength(1);
  await act(async()=>{root.render(<BankDrive identity={make('second')} route="" onAccount={()=>{}}/>);});
  expect(host.textContent).not.toContain(share.title);
 }finally{finish();act(()=>root.unmount());vi.unstubAllGlobals();}
});
