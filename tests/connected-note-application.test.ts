import {expect,it,vi,afterEach} from 'vitest';
import {createHash} from 'node:crypto';
import {createConnectedNoteApplication,type ConnectedNoteModule} from '../src/receiz/connected-note-application';
import type {ReceizKeyFile} from '@receiz/sdk';
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
const recipient='33333333-3333-4333-8333-333333333333';
function fixture(quoteOverrides:Record<string,string>={},loadModule?:()=>Promise<void>){
 vi.stubGlobal('navigator',{onLine:true});vi.stubGlobal('location',{origin:'https://bankeiz.com'});
 const uid='11111111-1111-4111-8111-111111111111',keyId='a'.repeat(64),noteId='22222222-2222-4222-8222-222222222222',op='b'.repeat(64),key={keyId}as ReceizKeyFile;
 let state:unknown=null,authorization:any;const blobs=new Map<string,Uint8Array>(),source=new Uint8Array([1,2]),opening=new Uint8Array([3]);
 const quoteTime=Date.now();
 const request=vi.fn(async(_path:string,options:{method:'GET'|'POST';body?:Record<string,unknown>}):Promise<unknown>=>_path.endsWith('intent=quote')?{ok:true,quote:{quotePulse:'20',issuedAtMs:quoteTime,expiresAtMs:quoteTime+300000,usdPerPhiMicrocents:'100000000',reserveUsdCents:'600',balancePhiMicro:'6000000',settlementPhiMicro:'0',...quoteOverrides}}:options.method==='GET'?{ok:true,found:false}:{ok:true,source:Buffer.from(source).toString('base64url'),privateAccountOpening:Buffer.from(opening).toString('base64url')});
 const wallet=vi.fn(async()=>({ok:true,wallet:{userId:uid,balanceUsd:'6.00',balancePhiMicro:'6000000',valueStates:{settledBalanceUsdCents:'600',ecosystemBalanceUsdCents:'0'},sync:{},rollup:{},quote:{usdPerPhiMicrocents:'100000000'}}}));
 const sealImage=vi.fn(async(image:Uint8Array)=>image);
 const createKey=vi.fn(async()=>({keyFile:{keyId:'c'.repeat(64)}as ReceizKeyFile}));
 const module={createBankConnectedNoteIssue:vi.fn(async(input:any)=>authorization={...input,noteAuthority:{keyId:'c'.repeat(64)},noteId,operationId:op,amountPhiMicro:input.amountPhiMicro??null}),verifyBankConnectedNoteFunding:vi.fn(async()=>({kind:'funding',rail:authorization.rail,noteId,amountUsdCents:authorization.amountUsdCents,amountPhiMicro:authorization.amountPhiMicro??'1000000',fundingParts:authorization.fundingParts,funding:{...authorization,issuer:{keyId},accountUserId:uid},accountAfter:{}})),readBankConnectedNoteSource:vi.fn(async()=>({rail:authorization.rail,noteId,amountUsdCents:authorization.amountUsdCents,amountPhiMicro:authorization.amountPhiMicro??'1000000',fundingParts:authorization.fundingParts})),exportBankConnectedNoteImage:vi.fn(async()=>new Uint8Array([4]))}as unknown as ConnectedNoteModule;
 (module as any).readBankConnectedNoteImage=vi.fn(async()=>({noteId,terminalSourceBytes:source.slice()}));
 const runtime=createConnectedNoteApplication({uid,keyId,assertOpen(){},read:async()=>structuredClone(state),write:async(next,previous)=>{expect(previous).toEqual(state);state=structuredClone(next);},retain:async b=>{const ref=createHash('sha256').update(b).digest('hex');blobs.set(ref,b.slice());return ref;},restore:async ref=>blobs.get(ref)!.slice(),module:async()=>{await loadModule?.();return module;},context:async()=>({uid,identity:key,passphrase:'retained',request,wallet}),sealImage,sdk:{createReceizIdentityKeyFile:createKey,serializeReceizIdentityArtifact:k=>JSON.stringify(k),parseReceizIdentityArtifactText:JSON.parse,receizBase64UrlEncode:b=>Buffer.from(b).toString('base64url'),receizBase64UrlDecode:s=>new Uint8Array(Buffer.from(s,'base64url')),receizKaiNow:()=>({pulse:20})},artwork:async()=>new Uint8Array([5])});
 return{runtime,request,wallet,createKey,module,sealImage};
}
it('seals the exported PNG before retaining it, so image failure resumes the funded Note without another debit',async()=>{
 const f=fixture(),seal=f.sealImage.mockRejectedValueOnce(Error('local seal interrupted')).mockResolvedValue(new Uint8Array([8,9]));
 await expect(f.runtime.create('200',undefined,recipient)).rejects.toThrow('local seal interrupted');
 const resumed=await f.runtime.create('200',undefined,recipient);expect([...resumed.image]).toEqual([8,9]);
 expect(f.request.mock.calls.map(c=>c[1].method)).toEqual(['GET','POST']);expect(f.createKey).toHaveBeenCalledOnce();expect(seal).toHaveBeenCalledTimes(2);
});
it.each([
 [{reserveUsdCents:'0',balancePhiMicro:'10000000',settlementPhiMicro:'10000000'},'settlement'],
 [{reserveUsdCents:'100',balancePhiMicro:'10000000',settlementPhiMicro:'9000000'},'composite'],
] as const)('reviews and issues automatic %s funding with the same one quote and no early debit',async(overrides,rail)=>{
 const f=fixture(overrides);
 const review=await f.runtime.review('200');expect(review.rail).toBe(rail);expect(await f.runtime.pending()).toBeNull();expect(f.createKey).not.toHaveBeenCalled();
 const note=await f.runtime.create('200',undefined,recipient);expect(note.rail).toBe(rail);expect(f.request.mock.calls.map(c=>c[1].method)).toEqual(['GET','POST']);
 if(rail==='composite')expect(note.fundingParts).toEqual({reserve:{amountUsdCents:'100',amountPhiMicro:'1000000'},settlement:{amountUsdCents:'100',amountPhiMicro:'1000000'}});
});
it('creates a connected Reserve Note with one account read and one write without device attestation, preserving original Reserve backing',async()=>{
 const f=fixture(),note=await f.runtime.create('200',undefined,recipient);expect(note.amountUsdCents).toBe('200');expect(f.wallet).not.toHaveBeenCalled();expect(f.request).toHaveBeenCalledTimes(2);expect(f.request.mock.calls[1][1].body).toMatchObject({action:'issue'});expect(JSON.stringify(f.request.mock.calls)).not.toContain('privateKey');expect(f.createKey).toHaveBeenCalledOnce();
});
it('issues an Open Note over the existing connected path without a recipient or a second quote',async()=>{
 const f=fixture();
 await f.runtime.review('200');
 const note=await f.runtime.create('200','reserve');
 expect(note).toMatchObject({amountUsdCents:'200',rail:'reserve'});
 expect(f.module.createBankConnectedNoteIssue).toHaveBeenCalledExactlyOnceWith(expect.not.objectContaining({recipientUserId:expect.anything()}));
 expect(f.request.mock.calls.map(call=>call[1].method)).toEqual(['GET','POST']);
});
it('recovers the original issue before retrying after a lost response and never requotes or regenerates the Note key',async()=>{
 const f=fixture();const original=f.request.getMockImplementation()!;f.request.mockImplementationOnce(original).mockRejectedValueOnce(Error('lost'));
 await expect(f.runtime.create('200',undefined,recipient)).rejects.toThrow('lost');await f.runtime.create('200',undefined,recipient);
 expect(f.wallet).not.toHaveBeenCalled();expect(f.createKey).toHaveBeenCalledOnce();expect(f.request.mock.calls.map(c=>c[1].method)).toEqual(['GET','POST','GET','POST']);expect(f.request.mock.calls[3][1].body).toEqual(f.request.mock.calls[1][1].body);
});
it('refuses a changed signed funding response and retains the exact pending authorization',async()=>{
 const f=fixture();vi.mocked(f.module.verifyBankConnectedNoteFunding).mockResolvedValueOnce({kind:'funding',noteId:'foreign',rail:'reserve',amountUsdCents:'200',amountPhiMicro:'1',funding:{}}as any);
 await expect(f.runtime.create('200',undefined,recipient)).rejects.toThrow('BANK_NOTE_EXACT_RESUME_REQUIRED');expect(await f.runtime.pending()).not.toBeNull();expect(f.module.exportBankConnectedNoteImage).not.toHaveBeenCalled();
});
it('does not enter account transport or prepare a key for offline creation without prepared custody',async()=>{
 const f=fixture();vi.stubGlobal('navigator',{onLine:false});await expect(f.runtime.create('200',undefined,recipient)).rejects.toThrow('BANK_NOTE_OFFLINE_CREATION_REQUIRES_CONNECTION');expect(f.wallet).not.toHaveBeenCalled();expect(f.createKey).not.toHaveBeenCalled();expect(f.request).not.toHaveBeenCalled();
});
it('opens the exact raw connected handover retained by the receiving queue, as well as its PNG',async()=>{
 const {openConnectedAccountNote}=await import('../src/receiz/connected-note-application');
 const raw=new Uint8Array([1]),png=new Uint8Array([137,80,78,71]);
 const held={kind:'handover',rail:'reserve',noteId:'note',amountPhiMicro:'2',amountUsdCents:'1',receiverUserId:'receiver',receiverKeyId:'key',redemptionDigest:'digest',terminalSourceBytes:raw,terminalArtifactSha256:'source'};
 const module={isBankConnectedNoteImage:vi.fn(async b=>b[0]===137),readBankConnectedNoteImage:vi.fn(async b=>{if(b[0]!==137)throw Error('PNG_REQUIRED');return held;}),readBankConnectedNoteSource:vi.fn(async b=>{expect(b).toEqual(raw);return held;})}as unknown as ConnectedNoteModule;
 expect(await openConnectedAccountNote(module,png,{receiverUserId:'receiver',receiverKeyId:'key'})).toMatchObject({noteId:'note'});
 expect(await openConnectedAccountNote(module,raw,{receiverUserId:'receiver',receiverKeyId:'key'})).toMatchObject({noteId:'note'});
});

it.each(['before','during'] as const)('refuses an expired review %s prerequisites without creating a key or pending issuance',async when=>{
 let now=100;vi.spyOn(performance,'now').mockImplementation(()=>now);
 const f=fixture({},when==='during'?async()=>{now+=300001;}:undefined);
 await f.runtime.review('200');if(when==='before')now+=300001;
 await expect(f.runtime.create('200',undefined,recipient)).rejects.toThrow('BANK_NOTE_ALLOCATION_QUOTE_MISMATCH');
 expect(f.createKey).not.toHaveBeenCalled();expect(await f.runtime.pending()).toBeNull();expect(f.request).toHaveBeenCalledOnce();
});

it('refuses offline review before transport or custody work, without treating connectivity as device qualification',async()=>{
 const f=fixture();vi.stubGlobal('navigator',{onLine:false});
 await expect(f.runtime.review('200')).rejects.toThrow('BANK_NOTE_OFFLINE_CREATION_REQUIRES_CONNECTION');
 expect(f.request).not.toHaveBeenCalled();expect(f.createKey).not.toHaveBeenCalled();
 expect(await f.runtime.pending()).toBeNull();
});
it('the self-deposit producer admits actual handover receiver binding and never invokes PNG/sealing',async()=>{
 const f=fixture();await f.runtime.create('200',undefined,'11111111-1111-4111-8111-111111111111');const raw=new Uint8Array([7,8]);
 (f.module as any).createBankConnectedNoteHandover=vi.fn(async()=>raw);
 vi.mocked(f.module.readBankConnectedNoteSource).mockResolvedValue({kind:'handover',noteId:'22222222-2222-4222-8222-222222222222',rail:'reserve',amountUsdCents:'200',amountPhiMicro:'1000000',receiverUserId:'11111111-1111-4111-8111-111111111111',receiverKeyId:'a'.repeat(64),redemptionDigest:'c'.repeat(64),terminalArtifactSha256:createHash('sha256').update(raw).digest('hex'),terminalSourceBytes:raw} as any);
 const result=await f.runtime.prepareSelfDeposit('22222222-2222-4222-8222-222222222222',new Uint8Array([4]));expect(result.sourceBytes).toEqual(raw);expect(f.module.exportBankConnectedNoteImage).toHaveBeenCalledOnce();expect(f.sealImage).toHaveBeenCalledOnce();
});

it('refuses an invalid recipient before quoting, generating a key or retaining a new connected Note',async()=>{
 const f=fixture();
 await expect(f.runtime.create('200',undefined,'invalid-recipient')).rejects.toThrow('BANK_NOTE_RECIPIENT_REQUIRED');
 expect(f.request).not.toHaveBeenCalled();expect(f.createKey).not.toHaveBeenCalled();
 expect(await f.runtime.pending()).toBeNull();
});
it('carries the chosen stable recipient in the existing signed issue and refuses a different recovered target',async()=>{
 const f=fixture(),recipient='33333333-3333-4333-8333-333333333333';
 const reviewed=await f.runtime.review('200',recipient);expect(reviewed.recipientUserId).toBe(recipient);
 await f.runtime.create('200',undefined,recipient);
 expect(vi.mocked(f.module.createBankConnectedNoteIssue).mock.calls[0][0]).toMatchObject({recipientUserId:recipient});
 expect(f.request.mock.calls.map(c=>c[1].method)).toEqual(['GET','POST']);
 const g=fixture(),verify=g.module.verifyBankConnectedNoteFunding;
 const original=vi.mocked(verify).getMockImplementation()!;
 vi.mocked(verify).mockImplementation(async(...args)=>{const result=await original(...args);return{...result,funding:{...result.funding,recipientUserId:'44444444-4444-4444-8444-444444444444'}};});
 await expect(g.runtime.create('200',undefined,recipient)).rejects.toThrow('BANK_NOTE_EXACT_RESUME_REQUIRED');
 expect(await g.runtime.pending()).toMatchObject({recipientUserId:recipient});
 await expect(g.runtime.create('200')).rejects.toThrow('BANK_NOTE_EXACT_RESUME_REQUIRED');
});

it('refuses an older or changed signer that drops a reviewed recipient before retaining or submitting it',async()=>{
 const f=fixture(),create=vi.mocked(f.module.createBankConnectedNoteIssue),original=create.getMockImplementation()!;
 create.mockImplementation(async(...args)=>{const result=await original(...args);delete result.recipientUserId;return result;});
 await expect(f.runtime.create('200',undefined,'33333333-3333-4333-8333-333333333333')).rejects.toThrow('BANK_NOTE_EXACT_RESUME_REQUIRED');
 expect(f.request.mock.calls.map(c=>c[1].method)).toEqual(['GET']);expect(await f.runtime.pending()).toBeNull();
});

it('uses the single fresh quote across phone clock jumps and rejects elapsed time during key creation',async()=>{
 let elapsed=200;vi.spyOn(performance,'now').mockImplementation(()=>elapsed);
 const f=fixture();await f.runtime.review('200');
 vi.spyOn(Date,'now').mockReturnValue(Date.UTC(2090,1));
 await f.runtime.create('200','reserve');
 expect(f.request.mock.calls.map(c=>c[1].method)).toEqual(['GET','POST']);
 const g=fixture();await g.runtime.review('200');
 vi.spyOn(Date,'now').mockReturnValue(0);
 g.createKey.mockImplementationOnce(async()=>{elapsed+=300000;return {keyFile:{keyId:'c'.repeat(64)} as ReceizKeyFile};});
 await expect(g.runtime.create('200','reserve')).rejects.toThrow('BANK_NOTE_ALLOCATION_QUOTE_MISMATCH');
 expect(g.request).toHaveBeenCalledOnce();expect(g.module.createBankConnectedNoteIssue).not.toHaveBeenCalled();
});
