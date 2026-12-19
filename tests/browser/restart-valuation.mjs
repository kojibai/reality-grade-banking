import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function checkRestartValuation(browser,origin) {
 const receipt=JSON.parse(await readFile(new URL('../fixtures/kai-sampled-receipt.json',import.meta.url),'utf8'));
 const context=await browser.newContext({viewport:{width:375,height:812},serviceWorkers:'block'});
 const requests=[];
 try {
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/api/kai/head')requests.push(url.href);
   return url.origin===origin&&!url.pathname.startsWith('/api/')?route.continue():route.abort();
  });
  await context.addInitScript(receipt=>{
   const key='receiz.kai.resumption.v1';
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(receipt));
   // New process without the browser counter that sampled the receipt.
   Object.defineProperty(navigator,'gpu',{value:undefined});
  },receipt);
  for(let visit=0;visit<2;visit++){
   const page=await context.newPage();
   await page.goto(origin+'/learn/how-value-works/');
   await page.waitForFunction(()=>Number(document.querySelector('[data-phi-usd-coordinate]')?.value)>0);
   const sample=()=>page.locator('[data-phi-usd-coordinate]').inputValue().then(Number);
   const first=await sample();
   assert.ok(first>=Number(receipt.response.kaiUpulse));
   await page.selectOption('[data-phi-usd-source]','manual');
   await page.fill('[data-phi-usd-amount]','2');
   assert.match(await page.locator('[data-phi-usd-result]').textContent(),/\$[\d,]+\.\d\d/);
   await page.waitForFunction(before=>Number(document.querySelector('[data-phi-usd-coordinate]').value)>before,first);
   await page.close();
  }
  assert.deepEqual(requests,[],'A signed local valuation must not request a global head');
 } finally { await context.close(); }
}
