import {IDBFactory} from 'fake-indexeddb';
import {afterEach,expect,it,vi} from 'vitest';
import {loadHeldReceivingName,retainHeldReceivingName,saveDeviceIdentity} from '../src/receiz/identity-vault';

afterEach(()=>vi.unstubAllGlobals());

it('retains the checked receiving name for the same exact saved identity and protects later changes',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory());
  const source=new Uint8Array([1,2,3]);
  const hash=await crypto.subtle.digest('SHA-256',source);
  const binding={keyId:'fixture',artifactSha256:Buffer.from(hash).toString('hex')};
  const original={accountUid:'10000000-0000-4000-8000-000000000001',username:'original_name'};
  const renamed={...original,username:'accepted_rename'};
  const offline=vi.fn(()=>{throw Error('Network unavailable');});
  vi.stubGlobal('fetch',offline);

  await saveDeviceIdentity(source,'fixture.bin','fixture',true);
  expect(await loadHeldReceivingName(binding)).toBeNull();
  expect(await retainHeldReceivingName(binding,original,null)).toBe(true);
  expect(await loadHeldReceivingName(binding)).toEqual(original);
  expect(await loadHeldReceivingName({...binding,keyId:'other'})).toBeNull();
  expect(await loadHeldReceivingName({...binding,artifactSha256:'a'.repeat(64)})).toBeNull();
  expect(await retainHeldReceivingName(binding,renamed,original)).toBe(true);
  expect(await retainHeldReceivingName(binding,original,original)).toBe(false);
  expect(await loadHeldReceivingName(binding)).toEqual(renamed);
  expect(offline).not.toHaveBeenCalled();
});
