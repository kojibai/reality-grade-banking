import {beforeEach,expect,it,vi} from 'vitest';
import {recoverAppIdentity} from '../src/receiz/app-identity-recovery';
import {hasPbiIdentityRecovery,retainPbiIdentity,restorePbiIdentity} from '../src/receiz/pbi-identity-recovery';
import type {OpenIdentity} from '../src/receiz/native-identity';

const ports=vi.hoisted(()=>({request:vi.fn(),passkey:vi.fn(),verify:vi.fn(),admit:vi.fn(),binding:vi.fn()}));
const keyId='a'.repeat(64);
const accountUid='ec7bc804-86f7-4258-87c8-934ae5d80484';
const ownerReceizId='receiz_original.receiz.id';
const credentialId='AQI';
const signed=vi.fn();
vi.mock('../src/receiz/pbi-account-inline',()=>({pbiAccountRequest:ports.request,recoverPbiAccountInline:ports.passkey}));
vi.mock('../src/receiz/client',()=>({loadReceiz:async()=>({
 verifyReceizArtifact:ports.verify,createReceizArtifactAdmissionEngine:()=>ports.admit,
 readReceizIdentityPublicBinding:ports.binding,
 sha256ReceizBytes:async (bytes:Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),byte=>byte.toString(16).padStart(2,'0')).join(''),
 readReceizIdentityArtifact:async()=>({keyId,owner:{uid:ownerReceizId}}),
 signReceizIdentityLoginProof:async(input:unknown)=>{signed(input);return {signatureB64Url:'c2lnbmF0dXJl'};}
})}));
const identity=(bytes:Uint8Array)=>({
 backup:()=>({bytes:bytes.slice(),filename:'original.receiz.png',phrase:'test phrase'}),
 binding:{keyId,identityOwnerReceizId:ownerReceizId},
 dispose:vi.fn(),
}) as unknown as OpenIdentity;
const passkey=()=>({accountUid,credentialId,recoverySecret:new Uint8Array(32).fill(7)});
beforeEach(()=>{
 const values=new Map<string,string>();
 vi.stubGlobal('localStorage',{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value),clear:()=>values.clear()});
 for(const mock of Object.values(ports))mock.mockReset();
 signed.mockClear();
});

it('opens the exact saved Original in an empty install and refuses a different PRF result',async()=>{
 const exact=new TextEncoder().encode('the exact sealed record');
 let stored:{manifest:unknown;bytes:string}|undefined;
 ports.request.mockImplementation(async(operation:string,body?:typeof stored)=>{
  if(operation.startsWith('credential?'))return {credential:{credIdB64Url:credentialId,pubKeyPem:'-----BEGIN PUBLIC KEY-----\nAQI=\n-----END PUBLIC KEY-----'}};
  if(body){stored=structuredClone(body);return {ok:true};}
  return stored?{recovery:stored.manifest,bytes:stored.bytes}:{recovery:null};
 });
 await retainPbiIdentity(identity(exact),passkey());
 expect(signed).toHaveBeenCalledOnce();
 expect(JSON.stringify(stored)).not.toContain('test phrase');
 expect(JSON.stringify(stored)).not.toContain('the exact sealed record');
 const prior=ports.request.mock.calls.length;
 await retainPbiIdentity(identity(exact),passkey());
 expect(ports.request).toHaveBeenCalledTimes(prior);
 localStorage.clear();
 const canonical=identity(exact);
 const admit=vi.fn(async()=>canonical);
 const opened=await restorePbiIdentity(passkey(),admit);
 expect(admit).toHaveBeenCalledExactlyOnceWith({bytes:exact,filename:'original.receiz.png',phrase:'test phrase'});
 expect(opened).toBe(canonical);
 admit.mockClear();
 await expect(restorePbiIdentity({...passkey(),recoverySecret:new Uint8Array(32).fill(8)},admit)).rejects.toThrow('VAULT_UNLOCK_FAILED');
 expect(admit).not.toHaveBeenCalled();
});

it('admits once per explicit app restore, rejects overlapping callers and leaves no Bankeiz receipt',async()=>{
 const exact=new TextEncoder().encode('private original');
 let stored:{manifest:unknown;bytes:string}|undefined;
 ports.request.mockImplementation(async(operation:string,body?:typeof stored)=>{
  if(operation.startsWith('credential?'))return {credential:{credIdB64Url:credentialId,pubKeyPem:'AQI='}};
  if(body){stored=structuredClone(body);return {ok:true};}
  return stored?{recovery:stored.manifest,bytes:stored.bytes}:{recovery:null};
 });
 await retainPbiIdentity(identity(exact),passkey());
 localStorage.clear();
 ports.request.mockClear();
 const first=passkey(), next=passkey();
 ports.passkey.mockResolvedValueOnce(first).mockResolvedValueOnce(next);
 ports.binding.mockResolvedValueOnce({keyId,identityOwnerReceizId:ownerReceizId,signatureVerified:true})
  .mockResolvedValueOnce({keyId,identityOwnerReceizId:'other',signatureVerified:true});
 const opening=recoverAppIdentity();
 await expect(recoverAppIdentity()).rejects.toThrow('PBI_RECOVERY_BUSY');
 const file=await opening;
 expect(new Uint8Array(await file.arrayBuffer())).toEqual(exact);
 expect(ports.passkey).toHaveBeenCalledExactlyOnceWith({existingOnly:true,withRecovery:true});
 expect(ports.request).toHaveBeenCalledTimes(1);
 expect(ports.verify).toHaveBeenCalledTimes(1);
 expect(ports.admit).toHaveBeenCalledTimes(1);
 expect(ports.verify.mock.calls[0][0].every((b:number)=>b===0)).toBe(true);
 expect(first.recoverySecret).toEqual(new Uint8Array(32));
 await expect(recoverAppIdentity()).rejects.toThrow('VAULT_OWNER_MISMATCH');
 expect(next.recoverySecret).toEqual(new Uint8Array(32));
 expect(ports.passkey).toHaveBeenCalledTimes(2);
 expect(ports.verify).toHaveBeenCalledTimes(2);
 expect(ports.request).toHaveBeenCalledTimes(2);
 expect(hasPbiIdentityRecovery(accountUid,keyId)).toBe(false);
});

it('leaves custody alone on cancellation, missing PRF, missing backup and unavailable delivery',async()=>{
 const missing=passkey(), offline=passkey();
 ports.passkey.mockRejectedValueOnce(Error('passkey_cancelled')).mockResolvedValueOnce({accountUid,credentialId})
  .mockResolvedValueOnce(missing).mockResolvedValueOnce(offline);
 ports.request.mockResolvedValueOnce({recovery:null}).mockRejectedValueOnce(Error('offline'));
 for(const code of ['passkey_cancelled','PBI_RECOVERY_PASSKEY_UNAVAILABLE','PBI_RECOVERY_UNAVAILABLE','offline']){
  await expect(recoverAppIdentity()).rejects.toThrow(code);
 }
 expect(ports.request).toHaveBeenCalledTimes(2);
 expect(ports.verify).not.toHaveBeenCalled();
 expect(missing.recoverySecret).toEqual(new Uint8Array(32));
 expect(offline.recoverySecret).toEqual(new Uint8Array(32));
 expect(hasPbiIdentityRecovery(accountUid,keyId)).toBe(false);
});
