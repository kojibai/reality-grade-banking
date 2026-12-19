import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {preview} from 'vite';

const {chapters}=JSON.parse(await readFile('dist/bankeiz-tour/chapters.json','utf8'));
const destinations=new Set(chapters.map(r=>r.href.split('#')[0]));
await Promise.all([...destinations].map(path=>access('dist'+path+'index.html')));
const server=await preview({configFile:false,appType:'mpa',preview:{host:'127.0.0.1',port:0}});
const url=server.resolvedUrls.local[0];
const output=process.env.CREATOR_PREVIEW;
try{
 for(const engine of process.env.TEST_WEBKIT?[chromium,webkit]:[chromium]){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.BANK_BROWSER_EXECUTABLE}:{});
  try{
   const page=await browser.newPage({viewport:{width:375,height:812},serviceWorkers:'block',hasTouch:true});
   page.setDefaultTimeout(12000);
   await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
   const movies=[],errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{if(r.url().endsWith('.mp4'))movies.push(r.url());});
   const fit=async selector=>{
    for(const width of [320,375,390,1360]){
     await page.setViewportSize({width,height:width===1360?940:812});
     await page.emulateMedia({colorScheme:width===390?'dark':'light',reducedMotion:'reduce'});
     await page.evaluate(()=>document.fonts.ready);
     const over=await page.locator(selector).evaluate(node=>node.scrollWidth-node.clientWidth);
     assert.ok(over<=1,selector+' at '+width+' overflows by '+over);
     if(output&&engine===chromium&&(width===375||width===1360)){
      await page.locator(selector).evaluate(node=>window.scrollTo({top:node.getBoundingClientRect().top+scrollY-(node.tagName==='BODY'?0:130),behavior:'instant'}));
      await page.screenshot({path:output+'/'+(selector==='body'?'circle':'tour')+'-'+width+'.png',animations:'disabled'});
     }
    }
   };
   await page.goto(url+'creator-circle/',{waitUntil:'domcontentloaded'});
   await fit('body');
   assert.equal(movies.length,0);
   await page.locator('#count').evaluate(n=>{n.value=5;n.dispatchEvent(new Event('input'));});
   assert.equal(await page.locator('#total').textContent(),'$193.70');
   await page.locator('[data-period="year"]').click();
   assert.equal(await page.locator('#total').textContent(),'$1,948.70');
   for(const tab of await page.locator('[data-idea]').all()){
    await tab.click();assert.match(await page.locator('#caption').textContent(),/^Ad · I earn/);
   }
   await page.locator('#watch').click();
   await page.waitForFunction(()=>document.querySelector('dialog video').currentTime>0);
   await page.locator('#close').click();
   await page.waitForFunction(()=>document.querySelector('dialog video').paused);
   await page.goto(url+'learn/#tour=economy',{waitUntil:'domcontentloaded'});
   const title=page.locator('[data-day-title]'),video=page.locator('[data-bank-tour] video');
   await page.locator('.day-results button[aria-current]').waitFor();
   assert.equal(await page.locator('.day-results button').count(),chapters.length);
   assert.equal(await title.innerText(),chapters.find(r=>r.id==='economy').title);
   await fit('.bank-tour');
   assert.ok(!movies.some(x=>x.endsWith('/day.mp4')));
   await page.setViewportSize({width:375,height:812});
   const search=page.locator('#day-search');
   for(const term of ['bookings','lost phone']){
    await search.fill(term);
    assert.ok(await page.locator('.day-results button').count()>0,term);
   }
   await page.locator('.day-results button').first().click();
   const backup=chapters.find(r=>r.id==='backup');
   await page.waitForFunction(t=>{const v=document.querySelector('[data-bank-tour] video');return v.currentTime>t&&v.currentTime<t+6&&!v.paused;},backup.start);
   assert.equal(await title.textContent(),backup.title);
   const action=page.locator('[data-day-action]');
   assert.equal(await action.getAttribute('href'),backup.href);
   const next=chapters.find(r=>r.id==='records');
   await video.evaluate((v,t)=>{v.currentTime=t;},next.start+.2);
   await page.waitForFunction(t=>document.querySelector('[data-day-title]').textContent===t,next.title);
   assert.equal(await action.getAttribute('href'),next.href);
   await search.fill('');
   const item=page.locator('.day-questions details').filter({hasText:'screenshot'});
   await item.locator('summary').click();
   await item.locator('button').click();
   assert.equal(await title.textContent(),chapters.find(r=>r.id==='watch-check-received-payment').title);
   await page.locator('[data-day-reset]').click();
   await page.waitForFunction(()=>document.querySelector('[data-bank-tour] video').currentTime<4);
   assert.equal(await title.textContent(),chapters[0].title);
   assert.deepEqual(errors,[]);
   console.log(engine.name(),chapters.length,'chapters,',destinations.size,'destinations, 4 widths, film playback, seek, guide, questions, calculator and kit passed.');
  }finally{await browser.close();}
 }
}finally{await server.close();}
