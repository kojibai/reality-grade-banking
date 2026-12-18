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
it('keeps one empty document until the matching Receiz frame is bound and tracks the whole form both ways', () => {
  const host = document.createElement('div'), root = createRoot(host), onCheck = vi.fn(async () => {});
  const checkout = {sessionId:'cs_test_fields',clientSecret:'private',amountUsdCents:'1000',cardFields:true as const};
  const appearance = document.documentElement.dataset.bankAppearance;
  try {
    document.documentElement.dataset.bankAppearance = 'dark';
    act(() => root.render(<ReceizCardCheckout checkout={null} onCheck={onCheck}/>));
    const frame = host.querySelector('iframe')!;
    expect(frame.hidden).toBe(true);
    expect(frame.src).toBe('https://receiz.com/payments/embed/checkout#prepare');
    expect(frame.name).toBe('');
    Object.defineProperty(frame,'contentWindow',{value:window,configurable:true});
    const send = (type:string, height?:number) => act(() => {
      window.dispatchEvent(new MessageEvent('message', {origin:'https://receiz.com',source:window,
        data:{source:'receiz-pay-embed',type,sessionId:checkout.sessionId,height}}));
    });
    send('checkout-complete');
    send('checkout-prepared');
    act(() => root.render(<ReceizCardCheckout checkout={checkout} onCheck={onCheck}/>));
    expect(host.querySelector('iframe')).toBe(frame);
    expect(frame.hidden).toBe(false);
    expect(frame.src).toContain('theme=dark');
    expect(frame.style.colorScheme).toBe('dark');
    for (const height of [482, 692, 2242, 377]) {
      send('checkout-resize', height);
      expect(frame.style.height).toBe(height+'px');
    }
    send('checkout-resize', -1);
    expect(frame.style.height).toBe('377px');
    expect(onCheck).not.toHaveBeenCalled();
    act(() => root.render(<ReceizCardCheckout checkout={{...checkout, sessionId:'cs_another'}} onCheck={onCheck}/>));
    expect(host.querySelector('iframe')).not.toBe(frame);
  } finally {
    if (appearance === undefined) delete document.documentElement.dataset.bankAppearance;
    else document.documentElement.dataset.bankAppearance = appearance;
    act(() => root.unmount());
  }
});

it('starts directly if preparation is unavailable or the acknowledgement is from another origin', () => {
  const host = document.createElement('div'), root = createRoot(host), onCheck = vi.fn(async () => {});
  try {
    act(() => root.render(<ReceizCardCheckout checkout={null} onCheck={onCheck}/>));
    const frame = host.querySelector('iframe')!;
    Object.defineProperty(frame,'contentWindow',{value:window,configurable:true});
    act(() => {window.dispatchEvent(new MessageEvent('message',{origin:'https://example.org',source:window,
      data:{source:'receiz-pay-embed',type:'checkout-prepared'}}));});
    act(() => root.render(<ReceizCardCheckout checkout={{sessionId:'cs_fast',clientSecret:'fixture',cardFields:true,amountUsdCents:'500'}} onCheck={onCheck}/>));
    expect(host.querySelector('iframe')).not.toBe(frame);
    expect(host.querySelector('iframe')?.src).toContain('session_id=cs_fast');
    expect(onCheck).not.toHaveBeenCalled();
  } finally { act(() => root.unmount()); }
});
