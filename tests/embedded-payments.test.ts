// @vitest-environment happy-dom
import {expect,it,vi} from 'vitest';
import {embeddedCheckoutOptions, readBankeizCheckout, mountBankeizCheckout} from '../integrations/payments/src/embedded';

const origin='https://game.example';
const sessionId='cs_test_example123';
const session={sessionId,clientSecret:sessionId+'_secret_synthetic',amountUsdCents:'125',
 embedUrl:'https://receiz.com/payments/embed/checkout?client_id=game&parent_origin='+encodeURIComponent(origin)};
it('binds the session, origin and client without admitting another frame or app',()=>{
 expect(embeddedCheckoutOptions(origin)).toEqual({uiMode:'embedded',embedOrigin:origin});
 expect(readBankeizCheckout(session,origin)).toEqual(session);
 for(const embedUrl of [session.embedUrl.replace('receiz.com','receiz.com.other.test'),session.embedUrl+'&client_id=second',session.embedUrl+'#fragment',session.embedUrl.replace('checkout','other')]){
  expect(()=>readBankeizCheckout({...session,embedUrl},origin)).toThrow();
 }
 expect(()=>readBankeizCheckout({...session,clientSecret:'cs_test_other_secret_synthetic'},origin)).toThrow();
 expect(()=>readBankeizCheckout(session,'https://different.example')).toThrow();
 expect(()=>embeddedCheckoutOptions('http://game.example')).toThrow();
});
it('checks the exact frame once, ignores unrelated senders, and removes the frame on close',()=>{
 const host=document.createElement('div'),onCheck=vi.fn(),onError=vi.fn();
 const app=window.location;
 Object.defineProperty(window,'location',{configurable:true,value:new URL(origin)});
 try {
  const close=mountBankeizCheckout(host,session,{onCheck,onError});
  const frame=host.querySelector('iframe')!;
  expect(frame.src.split('#')[0]).toBe(session.embedUrl);
  expect(frame.referrerPolicy).toBe('no-referrer');
  const source={} as Window;
  Object.defineProperty(frame,'contentWindow',{value:source,configurable:true});
  const send=(sender:Window,id=sessionId,url='https://receiz.com')=>window.dispatchEvent(new MessageEvent('message',{source:sender,origin:url,data:{source:'receiz-pay-embed',sessionId:id,type:'checkout-complete'}}));
  send(window);send(source,'wrong');send(source,sessionId,origin);
  expect(onCheck).not.toHaveBeenCalled();
  send(source);send(source);close();send(source);
  expect(onCheck).toHaveBeenCalledExactlyOnceWith(sessionId);
  expect(host.children.length).toBe(0);
 } finally {Object.defineProperty(window,'location',{configurable:true,value:app});}
});
