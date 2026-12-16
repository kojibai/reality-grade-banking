import {expect,it,vi} from 'vitest';
import {createBackedAssetPublication} from '../src/receiz/backed-asset-publication';
function fixture(){let state:unknown=null,committed=false,sourceCount=0,funds=0,packages=0,delivered=0;const source={digest:'a'.repeat(64),filename:'authored.receiz',mimeType:'application/vnd.receiz.bundle+json',reference:{artifactSha256:'a'.repeat(64)}};const intent={definition:{name:'Work'},amountUsdCents:'100',content:{title:'Work'}};const review={request:{requestId:'original-operation'}};const result={status:'committed',assetId:'b'.repeat(64),headSourceSha256:'c'.repeat(64)};
 const dependencies={ownerReceizId:'artist.receiz.id',assertOpen(){},lock:async<T>(run:()=>Promise<T>)=>run(),read:async()=>state,write:async(next:unknown,previous:unknown)=>{expect(state).toEqual(previous);state=structuredClone(next);},prepareSource:vi.fn(async()=>{sourceCount++;return source;}),prepareFunding:vi.fn(async()=>structuredClone(review)),executeFunding:vi.fn(async()=>{funds++;committed=true;return result;}),recoverFunding:vi.fn(async()=>committed?result:null),makePackage:vi.fn(async()=>{packages++;return{digest:'d'.repeat(64),filename:'public.receiz',mimeType:source.mimeType};}),publish:vi.fn(async()=>{delivered++;return{status:'published',artifactDigest:'e'.repeat(64),operationCount:1,visibleChildCount:1};})};return{dependencies,intent,review,result,source,api:()=>createBackedAssetPublication(dependencies as never),counts:()=>({sourceCount,funds,packages,delivered}),state:()=>state};}
it('retains the source before review and recovers response loss before publishing one existing asset',async()=>{
 const f=fixture(),api=f.api();const review=await api.prepare(f.intent);expect(f.counts().sourceCount).toBe(1); f.dependencies.executeFunding.mockImplementationOnce(async()=>{throw Error('response lost');});
 await expect(api.execute(review,'approval')).rejects.toThrow();expect(f.state()).toMatchObject({stage:'funding-pending',operationId:'original-operation'});
 f.dependencies.recoverFunding.mockResolvedValueOnce(f.result);const resumed=await f.api().resume();expect(resumed).toMatchObject({stage:'published',assetId:'b'.repeat(64),package:{digest:'d'.repeat(64)}});expect(f.dependencies.executeFunding).toHaveBeenCalledOnce();expect(f.counts().packages).toBe(1);
 await f.api().resume();expect(f.dependencies.executeFunding).toHaveBeenCalledOnce();expect(f.counts().delivered).toBe(1);
});
it('retains one package after a lost publication response and never funds again on delivery retry',async()=>{const f=fixture();f.dependencies.publish.mockRejectedValueOnce(Error('delivery lost'));const review=await f.api().prepare(f.intent);const api=f.api();const current=await api.prepare(f.intent);await expect(api.execute(current,'approval')).rejects.toThrow();expect(f.state()).toMatchObject({stage:'publication-pending'});await f.api().resume();expect(f.counts()).toEqual({sourceCount:1,funds:1,packages:1,delivered:1});expect(review).toBeDefined();});
it('rejects changed work while funding or delivery is pending, allows cancellation only before funding starts',async()=>{const f=fixture(),api=f.api();await api.prepare(f.intent);await expect(api.prepare({...f.intent,amountUsdCents:'101'})).rejects.toThrow(/PENDING/);await api.cancel();expect(f.state()).toBeNull();const review=await api.prepare(f.intent);f.dependencies.executeFunding.mockRejectedValueOnce(Error('lost'));await expect(api.execute(review,'approval')).rejects.toThrow();await expect(api.cancel()).rejects.toThrow(/PENDING/);expect(f.dependencies.publish).not.toHaveBeenCalled();});
it('does not publish rejected or unresolved funding and preserves the source for recovery',async()=>{const f=fixture(),api=f.api(),review=await api.prepare(f.intent);f.dependencies.executeFunding.mockResolvedValueOnce({status:'unknown'} as never);await api.execute(review,'approval');f.dependencies.recoverFunding.mockResolvedValueOnce({status:'unknown'} as never);await api.resume();expect(f.dependencies.makePackage).not.toHaveBeenCalled();expect(f.state()).toMatchObject({stage:'funding-pending',source:f.source});});
it('a verified zero-write returns to review without publication and cancellation invalidates old reviews',async()=>{const f=fixture(),api=f.api(),old=await api.prepare(f.intent);await api.cancel();await api.prepare(f.intent);await expect(api.execute(old,'approval')).rejects.toThrow(/REVIEW/);const review=await api.prepare(f.intent);f.dependencies.executeFunding.mockResolvedValueOnce({status:'zero-write'} as never);expect(await api.execute(review,'approval')).toMatchObject({stage:'source-held'});expect(f.dependencies.makePackage).not.toHaveBeenCalled();await api.cancel();});
it('returns to the retained source when native custody confirms submission never started',async()=>{const f=fixture(),api=f.api(),review=await api.prepare(f.intent);f.dependencies.executeFunding.mockRejectedValueOnce(Error('BANK_OPERATION_EXPIRED'));await expect(api.execute(review,'approval')).rejects.toThrow('EXPIRED');f.dependencies.recoverFunding.mockResolvedValueOnce({status:'not-started'} as never);expect(await api.resume()).toMatchObject({stage:'source-held',source:f.source});await api.cancel();expect(f.state()).toBeNull();expect(f.dependencies.publish).not.toHaveBeenCalled();});
it('can replace a source-held draft after discarding review but never reuses that approval',async()=>{const f=fixture(),api=f.api(),old=await api.prepare(f.intent);api.discard(old);const revised={...f.intent,amountUsdCents:'101'};const next=await api.prepare(revised);expect(f.state()).toMatchObject({stage:'source-held',intent:revised});await expect(api.execute(old,'approval')).rejects.toThrow(/REVIEW/);await api.execute(next,'approval');expect(f.counts().funds).toBe(1);});

it('confirms only after durable funding, ahead of a stalled public delivery, and resumes without reissuing',async()=>{
 const f=fixture(),api=f.api(),review=await api.prepare(f.intent);
 let release!:()=>void;
 const pending=new Promise<void>(resolve=>{release=resolve;});
 f.dependencies.makePackage.mockImplementationOnce(async()=>{await pending;throw Error('delivery unavailable');});
 const saved=vi.fn(()=>expect(f.state()).toMatchObject({stage:'funded',assetId:f.result.assetId,operationId:'original-operation'}));
 const result=api.execute(review,'approval',saved);
 await vi.waitFor(()=>expect(f.dependencies.makePackage).toHaveBeenCalledOnce());
 expect(saved).toHaveBeenCalledOnce();
 release();
 await expect(result).rejects.toThrow('delivery unavailable');
 await expect(f.api().resume()).resolves.toMatchObject({stage:'published',assetId:f.result.assetId});
 expect(f.dependencies.executeFunding).toHaveBeenCalledOnce();
 expect(f.dependencies.recoverFunding).not.toHaveBeenCalled();
});
it('never announces a pending operation as issued',async()=>{
 const f=fixture(),api=f.api(),review=await api.prepare(f.intent),saved=vi.fn();
 f.dependencies.executeFunding.mockRejectedValueOnce(Error('unconfirmed'));
 await expect(api.execute(review,'approval',saved)).rejects.toThrow('unconfirmed');
 expect(saved).not.toHaveBeenCalled();
 expect(f.state()).toMatchObject({stage:'funding-pending'});
});
