import { expect, test, vi } from 'vitest';
import { createDeferredWalletSend, type DeferredWalletSendEntry } from '../src/receiz/wallet-send-deferred';

const sender = '10000000-0000-4000-8000-000000000001';
const first = '10000000-0000-4000-8000-000000000002';
const second = '10000000-0000-4000-8000-000000000003';

test('approves multiple distant sends offline and resumes each exact reference after a reopen', async () => {
 let saved: readonly DeferredWalletSendEntry[] | null = null, online = false;
 let firstNonce = '';
 const deliver = vi.fn(async (entry: DeferredWalletSendEntry): Promise<'unknown' | 'recorded'> => {
   if (entry.clientNonce === firstNonce && deliver.mock.calls.length === 1) return 'unknown';
   return 'recorded';
 });
 const open = () => createDeferredWalletSend({
   account: () => ({ accountUid: sender, availableUsdCents: '10000' }),
   online: () => online,
   lock: async work => work(),
   store: {
     read: async () => saved,
     write: async (next, previous) => { expect(previous).toEqual(saved); saved = structuredClone(next); },
   },
   deliver,
 });
 const wallet = open();
 const a = await wallet.prepare({ recipient: first, amountUsdCents: '3000' });
 const b = await wallet.prepare({ recipient: second, amountUsdCents: '7000' });
 await expect(wallet.approve(a, b.confirmationDigest)).rejects.toThrow('BANK_WALLET_EXACT_CONFIRMATION_REQUIRED');
 firstNonce = (await wallet.approve(a, a.confirmationDigest)).clientNonce;
 await wallet.approve(b, b.confirmationDigest);
 const excess = await wallet.prepare({ recipient: first, amountUsdCents: '1' });
 await expect(wallet.approve(excess, excess.confirmationDigest)).rejects.toThrow('BANK_WALLET_QUEUE_AMOUNT_UNAVAILABLE');
 expect(deliver).not.toHaveBeenCalled();

 online = true;
 const reopened = open();
 await reopened.resume();
 expect(deliver.mock.calls.map(([entry]) => entry.recipientUserId)).toEqual([first, second]);
 expect((await reopened.list()).map(entry => entry.status)).toEqual(['pending', 'recorded']);
 await reopened.resume();
 expect(deliver.mock.calls.map(([entry]) => entry.clientNonce)).toEqual([firstNonce, b.clientNonce, firstNonce]);
 expect((await reopened.list()).map(entry => entry.status)).toEqual(['recorded', 'recorded']);
});

test('a stalled connection recovers in place with one timer, one delivery per attempt and no idle polling',async()=>{
 const {paymentRetry,markTransportFailure}=await import('../src/receiz/payment-recovery');
 vi.useFakeTimers();
 vi.stubGlobal('navigator',{onLine:true});
 vi.stubGlobal('document',{visibilityState:'visible'});
 const owner=new AbortController();
 try{
  let entries:readonly DeferredWalletSendEntry[]|null=null;
  const deliver=vi.fn(async(_entry:DeferredWalletSendEntry)=>{
   if(deliver.mock.calls.length<3)markTransportFailure(new TypeError('network'));
   return 'recorded' as const;
  });
  let wake:Promise<void>|undefined;
  const queue:ReturnType<typeof createDeferredWalletSend>=createDeferredWalletSend({
   account:()=>({accountUid:sender,availableUsdCents:'1000'}),online:()=>true,lock:async f=>f(),
   store:{read:async()=>entries,write:async rows=>{entries=rows;}},deliver,
   retry:paymentRetry(owner.signal,()=>wake=queue.resume(true)),
  });
  const review=await queue.prepare({recipient:first,amountUsdCents:'100'});
  await queue.approve(review,review.confirmationDigest);
  await Promise.all([queue.resume(),queue.resume()]);
  expect(deliver).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(4999);
  expect(deliver).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  await wake;
  expect(deliver).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(10000);
  await wake;
  expect((await queue.list())[0].status).toBe('recorded');
  await vi.advanceTimersByTimeAsync(3600000);
  expect(deliver.mock.calls.map(([entry])=>entry.clientNonce)).toEqual(Array(3).fill(review.clientNonce));
  expect(vi.getTimerCount()).toBe(0);
 }finally{owner.abort();vi.useRealTimers();vi.unstubAllGlobals();}
});
test('logout cancels recovery, and application, storage and proof errors never signal an outage',async()=>{
 const {paymentRetry,interruptedPayment}=await import('../src/receiz/payment-recovery');
 const {ReceizHttpError}=await import('@receiz/sdk');
 for(const code of [408,425,429,500,502,503,504])expect(interruptedPayment(new ReceizHttpError(code,{}))).toBe(true);
 for(const code of [400,401,403,404,409,422])expect(interruptedPayment(new ReceizHttpError(code,{}))).toBe(false);
 expect(interruptedPayment(new TypeError('proof'))).toBe(false);
 vi.useFakeTimers();vi.stubGlobal('navigator',{onLine:true});vi.stubGlobal('document',{visibilityState:'visible'});
 try{
  const owner=new AbortController(),resume=vi.fn(async()=>{});
  const retry=paymentRetry(owner.signal,resume);
  retry(true);retry(true);expect(vi.getTimerCount()).toBe(1);
  owner.abort();await vi.advanceTimersByTimeAsync(3600000);
  expect(resume).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
 }finally{vi.useRealTimers();vi.unstubAllGlobals();}
});

test('timed recovery leaves unrelated pending handoffs alone',async()=>{
 let entries:readonly DeferredWalletSendEntry[]|null=null;
 const deliver=vi.fn(async (entry:DeferredWalletSendEntry)=>entry.recipientUserId===first?'interrupted' as const:'unknown' as const);
 const queue=createDeferredWalletSend({account:()=>({accountUid:sender,availableUsdCents:'500'}),online:()=>true,
  lock:async f=>f(),store:{read:async()=>entries,write:async rows=>{entries=rows;}},deliver});
 for(const recipient of [first,second]){
  const review=await queue.prepare({recipient,amountUsdCents:'100'});
  await queue.approve(review,review.confirmationDigest);
 }
 await queue.resume();await queue.resume(true);
 expect(deliver.mock.calls.map(([row])=>row.recipientUserId)).toEqual([first,second,first]);
});
