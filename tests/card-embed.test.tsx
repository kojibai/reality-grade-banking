// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ReceizCardCheckout } from '../src/features/deposit/ReceizCardCheckout';
(window as unknown as { happyDOM: { settings: { disableIframePageLoading: boolean } } }).happyDOM.settings.disableIframePageLoading = true;
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
it('supplies Safari-compatible Receiz bootstrap only in the iframe fragment and visibly reports a stalled frame', async () => {
  vi.useFakeTimers();
  const host = document.createElement('div'), root = createRoot(host), onCheck = vi.fn();
  try {
    act(() => root.render(<ReceizCardCheckout checkout={{ sessionId: 'cs_test_fixture_1234', clientSecret: 'test-secret', amountUsdCents: '25000' }} onCheck={onCheck} />));
    const url = new URL(host.querySelector('iframe')!.src);
    expect(url.search).toBe(''); expect(new URLSearchParams(url.hash.slice(1)).get('client_secret')).toBe('test-secret');
    expect(host.textContent).toContain('Loading secure');
    await act(async () => vi.advanceTimersByTime(20_000));
    expect(host.textContent).toContain('did not load'); expect(onCheck).not.toHaveBeenCalled();
  } finally { act(() => root.unmount()); vi.useRealTimers(); }
});
it('resizes only the matching Receiz fields frame and coalesces duplicate completion events',()=>{
  const host=document.createElement('div'),root=createRoot(host),onCheck=vi.fn(async()=>{});

  const checkout={sessionId:'cs_test_fields_1234',clientSecret:'private-test',amountUsdCents:'5000',cardFields:true as const};
  try{
    act(()=>root.render(<ReceizCardCheckout checkout={checkout} onCheck={onCheck}/>));
    const frame=host.querySelector('iframe')!;
    const source=window;
    Object.defineProperty(frame,'contentWindow',{value:source,configurable:true});
    const url=new URL(frame.src);
    expect(url.search).toBe('');expect(new URLSearchParams(url.hash.slice(1)).get('card_fields')).toBe('1');
    expect(JSON.parse(frame.name).cardFields).toBe(true);
    const send=(type:string,origin=url.origin,sessionId=checkout.sessionId)=>act(()=>{window.dispatchEvent(new MessageEvent('message',{origin,source,data:{type,source:'receiz-pay-embed',sessionId,height:376}}));});
    send('checkout-resize','https://example.com');send('checkout-resize',url.origin,'cs_test_other');
    expect(frame.style.height).toBe('440px');
    send('checkout-resize');expect(frame.style.height).toBe('376px');
    send('checkout-complete');send('checkout-complete');expect(onCheck).toHaveBeenCalledTimes(1);
  }finally{act(()=>root.unmount());host.remove();}
});
