import {guideFilmEntries} from './user-guide-page.mjs';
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
   await page.goto(url+'creators/',{waitUntil:'domcontentloaded'});
   await page.waitForSelector('[data-open-circle-film]');
   await page.waitForFunction(()=>document.querySelector('.film-circle [data-film-feed]'));
   assert.equal(await page.locator('.film-circle').evaluate(el=>el.getBoundingClientRect().top),0);
   assert.equal(await page.locator('.circle-footer [data-bank-theme-toggle]').count(),1);
   assert.equal(await page.locator('.circle-brief').count(),6);
   await fit('body');
   assert.equal(movies.length,0);
   await page.locator('#count').evaluate(n=>{n.value=5;n.dispatchEvent(new Event('input'));});
   assert.equal(await page.locator('#total').textContent(),'$193.70');
   await page.locator('[data-period="year"]').click();
   assert.equal(await page.locator('#total').textContent(),'$1,948.70');
   for(const tab of await page.locator('[data-idea]').all()){
    await tab.click();assert.match(await page.locator('#caption').textContent(),/^Ad · I earn/);
   }
   await page.locator('#watch').tap();
   const circle=page.locator('.bank-film-reel');
   await circle.waitFor();
   assert.equal(await circle.locator('video').count(),1);
   assert.equal(await circle.locator('h2').textContent(),'Creator Circle');
   await page.waitForFunction(()=>document.querySelector('.bank-film-reel video').currentTime>0);
   assert.equal(await circle.locator('a[data-original]').getAttribute('href'),chapters.find(r=>r.id==='watch-intro').original);
   assert.equal(await circle.locator('[download]').getAttribute('href'),'/creator-circle/intro.mp4');
   await circle.getByRole('button',{name:'Close film feed'}).click();
   await circle.waitFor({state:'detached'});
   const nav=[];
   page.on('request',req=>{if(req.isNavigationRequest()&&req.frame()===page.mainFrame())nav.push(req.url());});
   await page.locator('.circle-footer [data-bank-theme-toggle]').click();
   assert.equal(await page.locator('html').getAttribute('data-bank-appearance'),'dark');
   await page.locator('.circle-footer a[href="/learn/"]').click();
   await page.waitForURL(url+'learn/');
   await page.locator('a[href="/creators"]').first().click();
   await page.waitForSelector('.film-circle');
   await page.locator('.circle-footer [data-bank-theme-toggle]').click();
   assert.equal(await page.locator('html').getAttribute('data-bank-appearance'),'light');
   await page.locator('.film-circle a[href="/learn/#tour=economy"]').click();
   await page.waitForURL(url+'learn/#tour=economy');
   assert.deepEqual(nav,[]);
   const title=page.locator('[data-day-title]'),video=page.locator('[data-bank-tour] video');
   await page.locator('.day-results button[aria-current]').waitFor();
   assert.equal(await page.locator('.day-results button').count(),chapters.length);
   assert.equal(await title.innerText(),chapters.find(r=>r.id==='economy').title);
   await fit('.bank-tour');
   assert.ok(!movies.some(x=>x.endsWith('/day.mp4')));
   await page.setViewportSize({width:375,height:812});
   // Every chapter resolves in the same held router, including direct film
   // pages. No extra document navigation while opening a guide or coming back.
   await page.waitForFunction(()=>document.getElementById('receiz-navigation')?.pages?.['/docs/backup/']);
   const missing=await page.evaluate(paths=>{
    const pages=document.getElementById('receiz-navigation').pages;
    return paths.filter(path=>!pages[path]?.content);
   },[...destinations]);
   assert.deepEqual(missing,[]);
   const originals=JSON.parse(await readFile('scripts/film-originals.json','utf8'));
   const assertOriginal=async (player,media)=>{
    const links=player.locator('.film-origin');
    assert.equal(await links.locator('[data-original]').getAttribute('href'),originals[media].path);
    assert.equal(await links.locator('[download]').getAttribute('href'),media+'.mp4');
    assert.equal(await links.locator('[target]').count(),0);
   };
   await assertOriginal(page.locator('.day-proof'),'/bankeiz-tour/day');
   const docs=[];
   page.on('request',request=>{if(request.isNavigationRequest())docs.push(request.url());});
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
   await video.evaluate(v=>v.pause());
   const time=await video.evaluate(v=>v.currentTime);
   await action.click();
   await page.locator('.film-manual h1').waitFor();
   assert.equal(page.context().pages().length,1);
   await page.goBack();
   await page.waitForFunction(t=>document.querySelector('[data-day-title]')?.textContent===t,backup.title);
   assert.equal(await search.inputValue(),'lost phone');
   await page.locator('[data-day-start]').click();
   await page.waitForFunction(t=>{const v=document.querySelector('[data-bank-tour] video');return !v.paused&&Math.abs(v.currentTime-t)<4;},time);
   assert.deepEqual(docs,[]);
   const next=chapters.find(r=>r.id==='records');
   await video.evaluate((v,t)=>{v.currentTime=t;},next.start+.2);
   await page.waitForFunction(t=>document.querySelector('[data-day-title]').textContent===t,next.title);
   assert.equal(await action.getAttribute('href'),next.href);
   await search.fill('');
   const item=page.locator('.day-questions details').filter({hasText:'screenshot'});
   await item.locator('summary').click();
   await item.locator('button').click();
   assert.equal(await title.textContent(),chapters.find(r=>r.id==='watch-check-received-payment').title);
   const short=chapters.find(r=>r.id==='watch-check-received-payment');
   const clip=page.locator('[data-day-clip]');
   assert.ok(await clip.isVisible());
   assert.equal(await clip.getAttribute('href'),short.original);
   assert.equal(short.original,originals['/films/bankeiz-check-received-payment'].path);
   await page.locator('[data-day-reset]').click();
   await page.waitForFunction(()=>document.querySelector('[data-bank-tour] video').currentTime<4);
   assert.equal(await title.textContent(),chapters[0].title);
   assert.ok(await clip.isHidden());
   const feedButton=page.locator('.day-proof [data-film-feed]');
   await feedButton.click();
   const feed=page.locator('.bank-film-reel');
   await feed.waitFor();
   assert.equal(await feed.locator('.reel-track>div').count(),Object.keys(originals).length);
   assert.equal(await feed.locator('a').getAttribute('href'),originals['/bankeiz-tour/day'].path);
   await feed.locator('.reel-track').evaluate(n=>n.scrollBy(0,n.clientHeight));
   await page.waitForFunction(path=>document.querySelector('.bank-film-reel a')?.pathname===path,originals['/films/bankeiz-learn'].path);
   await page.waitForFunction(()=>document.querySelector('.bank-film-reel video').currentTime>0);
   assert.equal(await feed.locator('video').count(),1);
   const feedTime=await feed.locator('video').evaluate(v=>{v.pause();v.currentTime=5;return v.currentTime;});
   const decoder=await feed.locator('video').elementHandle();
   await feed.locator('[data-original]').click();
   await page.waitForURL(url.slice(0,-1)+originals['/films/bankeiz-learn'].path);
   assert.equal(await page.evaluate(()=>history.state.assetFilm),'Feed');
   const assetVideo=page.locator('.public-asset-page .proof-streaming-video video');
   await assetVideo.waitFor();
   assert.ok(await assetVideo.evaluate((v,previous)=>v===previous&&v.currentTime>=4&&v.readyState>0&&v.controls,decoder));
   const assetTime=await assetVideo.evaluate(v=>{v.currentTime=9;return v.currentTime;});
   await page.goBack();
   await feed.waitFor();
   await page.waitForFunction(t=>{const v=document.querySelector('.bank-film-reel video');return v&&v.currentTime>=t&&v.currentTime<t+4;},assetTime);
   assert.ok(await feed.locator('video').evaluate((v,previous)=>v===previous&&v.querySelectorAll('track').length===1,decoder));
   assert.ok(assetTime>feedTime);
   await decoder.dispose();
   assert.equal(await feed.locator('a').getAttribute('href'),originals['/films/bankeiz-learn'].path);
   // The asset's own return control must preserve the entry that opened it.
   const assetBack=page.locator('.public-asset-top a').first();
   await feed.locator('[data-original]').click();
   await assetBack.waitFor();
   assert.equal((await assetBack.innerText()).trim(),'Film feed');
   await assetBack.click();
   await feed.waitFor();
   assert.equal(await feed.locator('a').getAttribute('href'),originals['/films/bankeiz-learn'].path);
   await feed.locator('button[aria-label="Close film feed"]').click();
   assert.equal(await page.locator('.bank-film-reel').count(),0);
   assert.deepEqual(docs,[]);
   const tourDecoder=await video.elementHandle();
   await page.locator('.day-proof [data-original]').click();
   await assetVideo.waitFor();
   assert.ok(await assetVideo.evaluate((v,previous)=>v===previous&&v.readyState>0,tourDecoder));
   await page.waitForURL(url.slice(0,-1)+originals['/bankeiz-tour/day'].path);
   await assetBack.waitFor();
   assert.equal((await assetBack.innerText()).trim(),'Walkthrough');
   await assetBack.click();
   await feedButton.waitFor();
   assert.ok(await video.evaluate((v,previous)=>v===previous&&v.readyState>0,tourDecoder));
   await tourDecoder.dispose();
   assert.equal(await page.locator('.bank-film-reel').count(),0);
   assert.deepEqual(docs,[]);
   await page.goto(url+'guide/',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.getElementById('receiz-navigation')?.pages?.['/guide/films/participant/']);
   const cards=page.locator('[data-film-key]');
   assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(card=>card.dataset.filmKey)),
     guideFilmEntries.map(film=>film.file),'Every guide film appears once in the published order');
   const links=await cards.evaluateAll(nodes=>nodes.map(n=>[
    n.querySelector('template').content.querySelector('video').dataset.filmSrc,
    n.querySelector('[data-original]').getAttribute('href'),
    n.querySelector('[download]').getAttribute('href')
   ]));
   for(const [media,path,file] of links){
    assert.equal(path,originals[media].path);assert.equal(file,media+'.mp4');
   }
   const card=page.locator('[data-film-key="participant"]');
   docs.length=0;
   await card.locator('.guide-film-page a').click();
   await page.locator('.film-watch article').waitFor();
   await assertOriginal(page.locator('.film-watch'),'/participant-media/participant');
   await page.goBack();
   await card.waitFor();assert.deepEqual(docs,[]);
   assert.equal(page.context().pages().length,1);
   assert.deepEqual(errors,[]);
   console.log(engine.name(),chapters.length,'chapters,',destinations.size,'destinations, 4 widths, film playback, seek, guide, questions, calculator and kit passed.');
  }finally{await browser.close();}
 }
}finally{await server.close();}
