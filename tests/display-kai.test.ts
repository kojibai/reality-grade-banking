// @vitest-environment happy-dom
import {afterEach,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readKaiExecutionBound,receizKaiNow} from '../node_modules/@receiz/sdk/dist/v124Kai.js';
import {microPulsesFromElapsedUsV124} from '../node_modules/@receiz/sdk/dist/v124KaiBridge.generated.js';
import {displayCoordinate,displayPulse,executionPulse,observedKaiMicro,prepareDisplayKai,restoreDisplayKai} from '../src/receiz/display-kai';
import {marketDisplayPulse} from '../src/receiz/market-projection/market-display-pulse';

// Public SDK challenge sampled with a process monotonic counter. This new
// reader has neither that counter nor the private challenge key.
const receipt=JSON.parse(readFileSync('tests/fixtures/kai-sampled-receipt.json','utf8'));
const key='receiz.kai.resumption.v1';
const rollback='receiz.kai.invalid-interval.v1:'+createHash('sha256').update(receipt.response.sig).digest('hex');
afterEach(()=>{localStorage.removeItem(key);localStorage.removeItem(rollback);vi.restoreAllMocks();vi.useRealTimers();});

it('rejects an altered receipt and a recorded counter regression before admitting local display',async()=>{
 localStorage.setItem(key,JSON.stringify({...receipt,tick:String(BigInt(receipt.tick)+1n)}));
 await restoreDisplayKai();
 expect(observedKaiMicro()).toBeUndefined();
 expect(displayPulse(123)).toBe(123);
 localStorage.setItem(key,JSON.stringify(receipt));
 localStorage.setItem(rollback,'regressed');
 await restoreDisplayKai();
 expect(observedKaiMicro()).toBeUndefined();
 expect(()=>receizKaiNow()).toThrow('KAI_RECONNECT_REQUIRED');
});

it('reopens a sampled receipt once, projects only this session and never grants execution',async()=>{
 let elapsed=0;
 vi.spyOn(performance,'now').mockImplementation(()=>elapsed);
 const fetcher=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('offline'));
 const verify=vi.spyOn(crypto.subtle,'verify');
 localStorage.setItem(key,JSON.stringify(receipt));
 const signed=BigInt(receipt.response.kaiUpulse);
 await Promise.all([restoreDisplayKai(),prepareDisplayKai(),restoreDisplayKai()]);
 expect(observedKaiMicro()).toBe(signed);
 expect(receizKaiNow({scope:'local'}).unobserved).toBe(true);
 expect(verify).toHaveBeenCalledTimes(2);
 vi.spyOn(Date,'now').mockReturnValue(0);
 for(let i=0;i<20;i++){
  await prepareDisplayKai();
  expect(displayCoordinate().uPulse).toBe(signed);
  expect(marketDisplayPulse()).toBe(Number(signed/1_000_000n));
 }
 elapsed=12000;
 const next=signed+microPulsesFromElapsedUsV124(12000000n);
 expect(displayCoordinate().uPulse).toBe(next);
 expect(displayPulse(0)).toBe(Number(next/1_000_000n));
 expect(marketDisplayPulse(99999999)).toBe(99999999);
 expect(executionPulse(123)).toBe(123);
 expect(()=>readKaiExecutionBound('head')).toThrow('KAI_RECONNECT_REQUIRED');
 expect(()=>receizKaiNow()).toThrow('KAI_RECONNECT_REQUIRED');
 expect(verify).toHaveBeenCalledTimes(2);
 expect(fetcher).not.toHaveBeenCalled();
});
