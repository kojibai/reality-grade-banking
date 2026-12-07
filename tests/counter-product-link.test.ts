import {describe,expect,it} from 'vitest';
import {checkoutEntry} from '../src/checkout/entry';
import {permittedNativePath} from '../src/receiz/native-transport';
import {checkoutEntryPath} from '../server/checkout-preview-plugin';

const origin='https://bankeiz.com';
const linkId='10000000-0000-4000-8000-000000000001';
const attemptId='10000000-0000-4000-8000-000000000002';
const path=`/pay/product/${linkId}/`;
const endpoint='/api/connect/merchant-counter/product';

describe('Counter product links',()=>{
 it('routes a reusable product and its buyer retry to the compiled checkout',()=>{
  const href=`${origin}${path}?order=${attemptId}`;
  expect(checkoutEntry(href,origin)).toEqual({kind:'product',linkId,attemptId});
  expect(checkoutEntryPath(href.slice(origin.length))).toBe('/pay/checkout.html');
  expect(()=>checkoutEntry(`${origin}${path}?order=${attemptId}&amount=0.01`,origin)).toThrow();
 });

 it('admits only the exact product transport operations through the native relay',()=>{
  expect(permittedNativePath(`${endpoint}?link=${linkId}&order=${attemptId}`,'GET')).toBe(true);
  expect(permittedNativePath(endpoint,'POST')).toBe(true);
  expect(permittedNativePath(`${endpoint}?link=${linkId}&price=1`,'GET')).toBe(false);
  expect(permittedNativePath(`${endpoint}?link=${linkId}&link=${linkId}`,'GET')).toBe(false);
 });
});
