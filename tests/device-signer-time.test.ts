import {afterEach,expect,it,vi} from 'vitest';
import {certificateTimeSafeStore,certificateTimeSafeFetch,SIGNER_CERTIFICATE_MAX_WAIT_MS} from '../src/receiz/device-signer-time';
import * as sdk from '../node_modules/@receiz/sdk/dist/v124Kai.js';
import * as recovery from '../node_modules/@receiz/sdk/dist/kaiRecovery.js';
import {microPulsesSinceGenesisEpochMsV124} from '../node_modules/@receiz/sdk/dist/v124KaiBridge.generated.js';
import type {ReceizOfflineSealEnrollment} from '@receiz/sdk/offline';

vi.mock('../node_modules/@receiz/sdk/dist/v124Kai.js',async original=>({...await original<typeof sdk>()}));
vi.mock('../node_modules/@receiz/sdk/dist/kaiRecovery.js',async original=>({...await original<typeof recovery>()}));

// Public timing relationship observed on a certificate-only enrollment.
// Only the clock source is controlled. The SDK's conversion, certificate
// parser and original response are used unchanged. No fixture grants custody.
const issuedAtMs=1797609952448;
const cert={version:1,certType:'receiz.device.v1',alg:'Ed25519',issuedAtMs,expiresAtMs:issuedAtMs+60000,
 certId:'a'.repeat(32),issuerKid:'receiz.v4.test',sig:'A'.repeat(86),subjectPublicKeyRawB64u:'A'.repeat(43)} as const;
const state={privateKey:{type:'private',extractable:false},cert} as ReceizOfflineSealEnrollment;
const endpoint='https://receiz.com/api/signer/v4/receiz/enroll';
const reading=(offset:number)=>microPulsesSinceGenesisEpochMsV124(BigInt(issuedAtMs+offset));
function controlHead(offset:number,advance=true){
 vi.useFakeTimers({now:0});
 const start=performance.now();
 const prepare=vi.spyOn(sdk,'prepareReceizKai').mockResolvedValue(undefined);
 vi.spyOn(sdk,'readRecoveredExecutionKai').mockReturnValue(undefined);
 const read=vi.spyOn(sdk,'readKaiExecutionBound').mockImplementation(()=>reading(offset+(advance?Math.floor(performance.now()-start):0)));
 return {read,prepare};
}
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();});

it.each([665,2051,2082])('waits only for the verified %i ms gap, even with a fast or slow phone clock',async gap=>{
 const {read,prepare}=controlHead(-gap);
 vi.setSystemTime(issuedAtMs+30000);
 const response=Response.json({ok:true,cert}),network=vi.fn(async()=>response);
 let result:Response|undefined;
 const pending=certificateTimeSafeFetch(network)(endpoint,{method:'POST'}).then(value=>{result=value;});
 await vi.waitFor(()=>expect(read).toHaveBeenCalled(),{interval:1});
 expect(result).toBeUndefined();
 vi.setSystemTime(issuedAtMs-30000);
 await vi.advanceTimersByTimeAsync(gap);await pending;
 expect(result).toBe(response);expect(await response.json()).toEqual({ok:true,cert});
 expect(network).toHaveBeenCalledTimes(1);expect(prepare).toHaveBeenCalledTimes(1);
 expect(read.mock.calls.every(([edge])=>edge==='head')).toBe(true);
});
it.each([0,1,-SIGNER_CERTIFICATE_MAX_WAIT_MS-1])('adds no timer for current or out-of-budget readings (%i)',async offset=>{
 controlHead(offset);
 const response=Response.json({cert});
 expect(await certificateTimeSafeFetch(async()=>response)(endpoint,{method:'POST'})).toBe(response);
 expect(vi.getTimerCount()).toBe(0);
});
it('bounds a stalled verified reading without manufacturing a later time',async()=>{
 const {read}=controlHead(-50,false);
 const response=Response.json({cert});
 const pending=certificateTimeSafeFetch(async()=>response)(endpoint,{method:'POST'});
 await vi.waitFor(()=>expect(read).toHaveBeenCalled(),{interval:1});
 await vi.advanceTimersByTimeAsync(SIGNER_CERTIFICATE_MAX_WAIT_MS);
 expect(await pending).toBe(response);expect(read('head')).toBe(reading(-50));
 expect(vi.getTimerCount()).toBe(0);
});
it('recovers a stale SDK receipt only from its own verified predecessor',async()=>{
 const {read,prepare}=controlHead(-60000);
 const previous=reading(-60000);
 vi.mocked(sdk.readRecoveredExecutionKai).mockReturnValue(previous);
 const recover=vi.spyOn(recovery,'recoverKaiAfter').mockImplementation(async()=>{read.mockReturnValue(reading(0));return reading(0);});
 const response=Response.json({cert});
 expect(await certificateTimeSafeFetch(async()=>response)(endpoint,{method:'POST'})).toBe(response);
 expect(recover).toHaveBeenCalledExactlyOnceWith(previous);expect(prepare).not.toHaveBeenCalled();
});
it('does not parse or delay unrelated requests and failed enrollment responses',async()=>{
 const {prepare}=controlHead(-665);
 for(const [url,status] of [['https://receiz.com/api/connect/wallet/me',200],[endpoint,503]]as const){
  const response=Response.json({cert},{status}),network=vi.fn(async()=>response);
  expect(await certificateTimeSafeFetch(network)(url,{method:'POST'})).toBe(response);
  expect(response.bodyUsed).toBe(false);expect(vi.getTimerCount()).toBe(0);
 }
 expect(prepare).not.toHaveBeenCalled();
});
it('keeps the real SDK store and its private seal history together on enrollment and reopen',async()=>{
 const {createReceizMemorySealStore,createReceizIndexedDbSealStore}=await import('@receiz/sdk/offline');
 const memory=createReceizMemorySealStore();
 for(const store of [memory,createReceizIndexedDbSealStore('bankeiz-signer-contract')]){
  expect(certificateTimeSafeStore(store)).toBe(store);
 }
 await memory.save(state);
 const {prepare,read}=controlHead(-665);
 expect(await certificateTimeSafeStore(memory).load()).toBe(state);
 expect(prepare).not.toHaveBeenCalled();expect(read).not.toHaveBeenCalled();
});
it('hands signed enrollment directly to the SDK without another head read or wall-clock wait',async()=>{
 const {prepare,read}=controlHead(-665);
 const enrollmentKai={sig:'untrusted until verified by the SDK'};
 const response=Response.json({cert,enrollmentKai});
 expect(await certificateTimeSafeFetch(async()=>response)(endpoint,{method:'POST'})).toBe(response);
 expect(await response.json()).toEqual({cert,enrollmentKai});
 expect(prepare).not.toHaveBeenCalled();expect(read).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
});
