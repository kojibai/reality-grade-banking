import {checkRestartValuation} from '../tests/browser/restart-valuation.mjs';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {Resvg} from '@resvg/resvg-js';
import {togetherPages} from '../src/content/together.mjs';
import {twinSalesPages} from '../src/content/twin-pages.mjs';
import {intelligenceGuides} from '../src/content/intelligence-guides.mjs';
import {selected,market,profile} from '../tests/browser/regression-fixtures.mjs';
import {checkMarketSharePresentation} from '../tests/browser/market-share-presentation.mjs';

// Exercise delivered production files with synthetic public responses only.
// This gate adds no code, requests, timers or instrumentation to the app.
const directory=resolve(process.env.BANK_REGRESSION_DIST??'dist'),output=resolve('test-results/browser-regressions');
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
const {assetPreviewHtml}=await import(pathToFileURL(resolve('server/asset-runtime/asset-preview.mjs')).href);
const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm','.ttf':'font/ttf'};
const pixels=Buffer.from(new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#244DCB"/><path d="m32 80 32 32 64-64" fill="none" stroke="white" stroke-width="8"/></svg>').render().asPng());
let servingOfflineBuild=false;
const server=createServer(async(request,response)=>{
 try{
  if(request.method!=='GET'){response.writeHead(405).end();return;}
  const url=new URL(request.url,'http://127.0.0.1');
  const json=value=>{response.setHeader('Content-Type','application/json');response.end(JSON.stringify(value));};
  if((!servingOfflineBuild&&url.pathname==='/receiz-public-market.json')||url.pathname==='/api/bank/public-market/membership'){json(market);return;}
  if(url.pathname==='/api/bank/public-market/quotes'){json({ok:true,data:{schema:'receiz.market.public-snapshot.v1',generatedAt:new Date().toISOString(),liveMarkets:[]}});return;}
  if(url.pathname==='/api/bank/public-profile/fixtureowner'){json(profile);return;}
  if(url.pathname.startsWith('/api/')||!servingOfflineBuild&&['/receiz-public-sports.json','/receiz-public-capitalization.json'].includes(url.pathname)){response.writeHead(503).end();return;}
  const asset=url.pathname.startsWith('/asset/'),file=resolve(directory,asset?'explore/index.html':'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(directory+'/')){response.writeHead(403).end();return;}
  let bytes=await readFile(file);if(asset)bytes=Buffer.from(assetPreviewHtml(bytes.toString(),selected.id,selected));
  response.setHeader('Content-Type',mime[extname(file)]??'application/octet-stream');response.end(bytes);
 }catch{
  if(request.headers['sec-fetch-dest']==='document'){
   try{
    const missing=await readFile(resolve(directory,'404.html'));
    response.writeHead(404,{'Content-Type':'text/html; charset=utf-8'}).end(missing);
    return;
   }catch{}
  }
  response.writeHead(404).end();
 }
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.off('error',reject);resolve();});});
const origin=`http://127.0.0.1:${server.address().port}`,results=[];
async function verifyFilaments(art){
 await art.scrollIntoViewIfNeeded();
 await art.locator('.af-filaments').waitFor();
 await art.evaluate(button=>new Promise((resolve,reject)=>{
  const canvas=button.querySelector('canvas');
  const deadline=performance.now()+2500;
  function sample(){
   if(button.hasAttribute('data-af-live')){
    const before=canvas.toDataURL();
    setTimeout(()=>canvas.toDataURL()!==before?resolve():reject(Error('No change in the glass current')),150);
   }else if(performance.now()<deadline) requestAnimationFrame(sample);
   else reject(Error('The in-view glass current did not start'));
  }
  sample();
 }));
}
async function assertPanelContrast(surface, text){
 const ratio=await surface.evaluate((panel,selector)=>{
  const rgb=value=>value.match(/[\d.]+/g).map(Number).slice(0,3);
  const luminance=color=>color.map(channel=>(channel/=255)<=.04045?channel/12.92:((channel+.055)/1.055)**2.4)
   .reduce((sum,channel,index)=>sum+channel*[.2126,.7152,.0722][index],0);
  const background=luminance(rgb(getComputedStyle(panel).backgroundColor));
  const colors=[...panel.querySelectorAll(selector)].filter(node=>node.getClientRects().length);
  return Math.min(...colors.map(node=>{
   const foreground=luminance(rgb(getComputedStyle(node).color));
   return (Math.max(background,foreground)+.05)/(Math.min(background,foreground)+.05);
  }));
 },text);
 assert.ok(Number.isFinite(ratio)&&ratio>=4.5,`Panel text contrast for ${text}: ${ratio.toFixed(2)}`);
}
let browser,passed=false;
try{
 browser=await chromium.launch({headless:true,...(process.env.BANK_BROWSER_EXECUTABLE?{executablePath:process.env.BANK_BROWSER_EXECUTABLE}:{})});
 await checkRestartValuation(browser,origin);
 {
  const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark',javaScriptEnabled:false,serviceWorkers:'block'});
  const page=await context.newPage();
  try{
   const response=await page.goto(origin+'/learn/unlisted-page-for-verification/');
   assert.equal(response.status(),404);
   assert.equal(await page.getByRole('heading',{name:'We couldn’t find that page.'}).isVisible(),true);
   assert.equal(await page.getByRole('link',{name:'Back to Bankeiz'}).getAttribute('href'),'/');
   assert.equal(await page.getByRole('link',{name:'Browse guides'}).getAttribute('href'),'/learn/guides/');
   assert.equal(await page.locator('.not-found-glass img').getAttribute('src'),'/learn/not-found-crystal.webp');
   const lightning=page.locator('.not-found-glass .af-energy path[pathLength]').first();
   const readOffset=()=>lightning.evaluate(node=>getComputedStyle(node).strokeDashoffset);
   const initialOffset=await readOffset();
   let offset=initialOffset;
   for(let sample=0;sample<20&&offset===initialOffset;sample++){
    await delay(25);
    offset=await readOffset();
   }
   assert.notEqual(offset,initialOffset,'Electricity moves even with JavaScript disabled');
   assert.equal(await page.locator('.not-found-glass').evaluate(node=>getComputedStyle(node).transform),'none');
   await page.screenshot({path:resolve(output,'not-found-dark-mobile.png')});
   results.push({gate:'branded-not-found-without-javascript',status:404});
  }finally{await context.close();}
 }
 for(const colorScheme of ['light','dark']){
  const context=await browser.newContext({viewport:{width:440,height:900},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();
  try{
   await page.goto(origin+'/email/');
   const sample=page.locator('.email-demo [data-email-example]');
   for(const step of ['Conversation','Incoming email','Your reply','Original']){
    await page.getByRole('button',{name:step,exact:true}).click();
    await assertPanelContrast(sample,'.bank-messaging-nav>button');
    if(step==='Original')await assertPanelContrast(sample,'.email-example-original :is(h3,dt,dd,pre)');
    else await assertPanelContrast(sample,'.email-example-thread :is(strong,small), .bank-thread-messages time');
   }
   for(const selector of ['.email-flow-product','.email-everyday-preview']){
    await assertPanelContrast(page.locator(`${selector} [data-email-example]`),'.bank-messaging-nav>button, .bank-thread-messages time');
   }
   await page.goto(origin+'/matter/');
   const badge=page.locator('.matter-floating-source');
   await assertPanelContrast(badge,'strong,small');
   assert.equal(await page.locator('[data-af-scene="digital-matter-scan"] img').count(),2);
   const art=page.locator('#the-object [data-af-scene="digital-matter-scan"]');
   await page.emulateMedia({reducedMotion:'no-preference'});
   await verifyFilaments(art);
   await page.locator('[data-matter-stage="history"]').click();
   assert.equal(await page.locator('[data-matter-panel="history"]').isVisible(),true);
   await page.goto(origin+'/learn/source-of-funds/');
   const diagram=page.locator('svg[data-scene="source-of-funds"]');
   assert.equal(await diagram.locator('.scene-current').count(),1,'Only the selected source carries the payment');
   const linked=await diagram.locator('path[stroke-dasharray="3 4"]').getAttribute('d');
   assert.equal((linked.match(/405 200/g)??[]).length,2,'Available sources meet the selected route');
   results.push({gate:'illustrative-demo-theme-and-motion',colorScheme});
  }finally{await context.close();}
 }
 for(const [width,colorScheme] of [[390,'light'],[440,'dark'],[1440,'light']]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme,reducedMotion:'no-preference',hasTouch:width<600,serviceWorkers:'block'});
  const page=await context.newPage(),requests=[];
  await context.route('**/api/**',route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin)requests.push(url.pathname);
   return route.abort();
  });
  try{
   await page.goto(origin+'/learn/agentic-finance/');
   const originalDocument=await page.evaluate(()=>performance.timeOrigin);
   assert.equal((await page.locator('.learn-brand').textContent()).trim(),'','The header uses the Bankeiz logo without a wordmark');
   assert.equal(await page.locator('.learn-brand svg').count(),1);
   const appearance=page.locator('footer [data-bank-theme-toggle]');
   await appearance.waitFor();
   assert.equal(await page.locator('main [data-bank-theme-toggle]').count(),0,'Appearance lives in the shared footer');
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),colorScheme);
   assert.equal(await page.locator('.learn-header .header-enter').evaluate(node=>getComputedStyle(node).backgroundColor),colorScheme==='dark'?'rgb(30, 45, 65)':'rgb(20, 40, 63)');
   await page.screenshot({path:resolve(output,`agentic-finance-${colorScheme}-${width}.png`)});
   const art=page.locator('[data-af-scene="finance-orbit"] [data-af-charge]:visible');
   const glass=art.locator('.af-glass-frame');
   await verifyFilaments(art);
   if(width<600)await art.tap();else await art.click();
   await page.waitForFunction(()=>[...document.querySelectorAll('[data-af-scene="finance-orbit"] .af-spark')].some(spark=>spark.getAnimations().some(animation=>animation.playState==='running')));
   assert.equal(await art.evaluate(node=>getComputedStyle(node).touchAction),'manipulation');
   assert.equal(await glass.evaluate(node=>getComputedStyle(node).maskImage),'none');
   assert.equal(await glass.evaluate(node=>getComputedStyle(node).backgroundImage),'none');
   const orbit=glass.locator('img');
   const orbitSource=await orbit.evaluate(async image=>{
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;
    canvas.height=image.naturalHeight;
    const context=canvas.getContext('2d');
    context.drawImage(image,0,0);
    const alpha=(x,y)=>context.getImageData(Math.floor(x*(canvas.width-1)),Math.floor(y*(canvas.height-1)),1,1).data[3];
    return {source:image.currentSrc,edge:[[0,0],[1,0],[0,1],[1,1],[0,.5],[1,.5]].map(([x,y])=>alpha(x,y)),center:alpha(.5,.45)};
   });
   assert.match(orbitSource.source,/agentic-finance-orbit(?:-600)?\.webp$/);
   assert.ok(orbitSource.edge.every(value=>value===0)&&orbitSource.center>200,'The original crystal geometry has transparent edges and a solid engraved center');
   assert.equal(await page.locator('#live-twin [data-af-scene="finance-showcase"] img').getAttribute('src'),'/learn/twin-intelligence/finance-feature.webp');
   if(width===1440){
    const box=await art.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+52,y-31,{steps:5});
    assert.deepEqual(await art.boundingBox(),box,'The interactive hit area stays stationary');
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.af-orbit .af-glass-frame')).transform!=='none');
    await page.mouse.up();
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.af-orbit .af-glass-frame')).transform==='none');
   }else{
    const touch=await context.newCDPSession(page);
    const box=await art.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    const before=await page.evaluate(()=>scrollY);
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await page.waitForFunction(()=>document.querySelector('.af-orbit').hasAttribute('data-af-contact'));
    for(let step=1;step<=6;step++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-step*24}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(before=>scrollY>before+50,before);
    await touch.detach();
   }
   await page.locator('label[for="finance-review"]').click();
   assert.equal(await page.locator('#finance-review-detail').isVisible(),true);
   assert.equal(await page.locator('#finance-ask-detail').isVisible(),false);
   await page.locator('#finance-review').focus();
   await page.keyboard.press('ArrowRight');
   assert.equal(await page.locator('#finance-approve-detail').isVisible(),true);
   await page.locator('#demo [data-product-choice="daily-collect"]').click();
   const example=page.locator('#demo [data-product-panel="daily-collect"]');
   assert.equal(await example.isVisible(),true);
   await example.locator('[data-workflow-step="2"]').click();
   assert.equal(await example.locator('[data-daily-money]').getAttribute('data-workflow-phase'),'2');
   await example.locator('[data-workflow-step="4"]').click();
   assert.equal(await example.locator('[data-daily-money]').getAttribute('data-workflow-phase'),'4');
   assert.match(await example.locator('[data-workflow-turn]').last().textContent(),/Mira/);
   const opposite=colorScheme==='dark'?'light':'dark';
   await appearance.click();
   assert.equal(await orbit.evaluate(image=>image.currentSrc),orbitSource.source,'Both themes use the same transparent crystal');
   if(width===1440){
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.screenshot({path:resolve(output,'agentic-finance-dark-1440.png')});
   }
   await page.getByRole('link',{name:'Explore the agent',exact:true}).click();
   await page.waitForURL('**/agent/');
   assert.equal((await page.locator('.learn-brand').textContent()).trim(),'','Agent keeps the shared logo-only header');
   const agentArt=page.locator('.op-hero [data-af-scene="finance-brain"] [data-af-charge]');
   assert.equal(await agentArt.locator('img').getAttribute('src'),'/learn/twin-intelligence/finance-brain.webp');
   if(width<600)await agentArt.tap();else await agentArt.click();
   await page.waitForFunction(()=>document.querySelector('.op-hero [data-af-scene="finance-brain"] .af-spark')?.getAnimations().some(animation=>animation.playState==='running'));
   assert.equal(await agentArt.locator('.af-glass-frame').evaluate(node=>getComputedStyle(node).transform),'none');
   const roles=page.locator('#your-agents .op-crystal-labels li');
   assert.equal(await roles.count(),3);
   const rowPositions=await roles.evaluateAll(items=>items.map(item=>item.getBoundingClientRect().top));
   assert.ok(rowPositions[0]<rowPositions[1]&&rowPositions[1]<rowPositions[2],'The agent role labels follow the vertical glass rail.');
   assert.ok(await page.locator('#your-agents .op-crystal-anchor').isVisible());
   await appearance.waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.bankAppearance),opposite);
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),opposite);
   const demo=await page.locator('.op-agent-demo .product-story h2').boundingBox();
   const frame=await page.locator('.op-agent-demo [data-product-panel]:not([hidden]) .product-screen').boundingBox();
   for(const bounds of [demo,frame])assert.ok(bounds&&bounds.x>=20&&bounds.x+bounds.width<=width-20,`Agent demo needs page gutters at ${width}px`);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Agent page must fit the viewport');
   if(width===440){
    await appearance.click();
    await page.locator('.op-agent-demo .product-story h2').scrollIntoViewIfNeeded();
    await page.screenshot({path:resolve(output,'agent-demo-mobile.png')});
   }
   await page.getByRole('link',{name:'Explore agentic finance',exact:true}).click();
   await page.waitForURL('**/learn/agentic-finance/');
   assert.equal(await page.evaluate(()=>performance.timeOrigin),originalDocument,'The Agent round trip keeps the same document.');
   if(width===1440){
    const header=page.locator('.learn-header');
    await header.getByRole('link',{name:'How it works',exact:true}).click();
    await page.waitForURL('**/learn/#how-it-works');
    await header.getByRole('link',{name:'The standard',exact:true}).click();
    await page.waitForURL('**/standards/');
    await header.getByRole('link',{name:'Guides',exact:true}).click();
    await page.waitForURL('**/learn/#guides');
    await page.locator('.ti-pillars').getByRole('link',{name:/^Agentic Finance/}).click();
    await page.waitForURL('**/learn/agentic-finance/');
    assert.equal(await page.evaluate(()=>performance.timeOrigin),originalDocument,'The header and intelligence pillars use the retained Learn router.');
    await page.getByRole('link',{name:'Read a payment receipt',exact:true}).click();
    const illustration=page.getByRole('button',{name:'Pulse the illustration'});
    await illustration.press('Enter');
    await page.waitForFunction(()=>document.querySelector('[data-public-imagery] .af-spark')?.getAnimations().some(animation=>animation.playState==='running'));
    assert.ok(await illustration.evaluate(button=>{
     const path=button.querySelector('.af-energy path');
     const view=path.ownerSVGElement.viewBox.baseVal;
     const point=path.getPointAtLength(path.getTotalLength()/2);
     const {width,height}=button.getBoundingClientRect();
     const scale=Math.min(width/view.width,height/view.height);
     const x=parseFloat(button.style.getPropertyValue('--af-touch-x'))*width/100;
     const y=parseFloat(button.style.getPropertyValue('--af-touch-y'))*height/100;
     return Math.hypot(x-width/2-(point.x-view.width/2)*scale,y-height/2-(point.y-view.height/2)*scale)<1;
    }),'Artwork feedback stays on the glass channel.');
   }
   assert.deepEqual(requests,[],'Reading and using the sample demo should not call Bankeiz APIs');
   results.push({gate:'agentic-finance-and-agent',width,colorScheme});
  }finally{await context.close();}
 }
 console.log('Verified the Agent and Agentic Finance pages at 390, 440 and 1440 px, including artwork input, payment stages, theme handoff and mobile gutters.');
 for(const [width,colorScheme,javaScriptEnabled] of [[390,'dark',false],[1280,'light',true]]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme,javaScriptEnabled,serviceWorkers:'block'});
  const page=await context.newPage();
  try{
   await page.goto(origin+'/personalized-intelligence/');
   assert.equal(await page.locator('h1').textContent(),'Intelligence that knows you.');
   assert.equal(await page.locator('#receiz-navigation').count(),0,'A fresh guide needs only its own document.');
   const sculpture=page.getByRole('button',{name:'Pulse the glass sculpture'});
   const current=sculpture.locator('.af-energy path').first();
   await sculpture.scrollIntoViewIfNeeded();
   assert.equal(await current.evaluate(path=>getComputedStyle(path).animationName),'af-current');
   if(javaScriptEnabled){
    await verifyFilaments(sculpture);
    await sculpture.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.ti-hero .af-spark')?.getAnimations().some(animation=>animation.playState==='running'));
   }
   const frame=sculpture.locator('.af-glass-frame');
   assert.equal(await frame.evaluate(node=>getComputedStyle(node).transform),'none');
   assert.equal(await frame.evaluate(node=>getComputedStyle(node).maskImage),'none','The sculpture uses its own transparent edges.');
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.equal(await current.evaluate(path=>getComputedStyle(path).animationName),'none');
   await page.locator('.ti-options').getByText('Bankeiz account',{exact:true}).click();
   const selected=page.locator('.ti-panel:visible');
   assert.equal(await selected.count(),1);
   assert.match(await selected.textContent(),/1,200 deposit/);
   assert.ok(await sculpture.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0),'The selected crystal loads.');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.getByRole('link',{name:/Relationship-Aware Intelligence/}).click();
   await page.waitForURL('**/relationship-aware-intelligence/');
   assert.equal(await page.locator('h1').textContent(),'Intelligence that understands the relationship.');
   await page.locator('.ti-options').getByText('Returning client',{exact:true}).click();
   assert.equal(await selected.count(),1);
   assert.match(await selected.textContent(),/Sam · returning client/);
   assert.doesNotMatch(await selected.textContent(),/1,200|1,800/);
   assert.equal(await page.locator('.ti-hero [data-intelligence-twin]').getAttribute('href'),'/your-twin/#conversation');
   const finance=page.locator('.ti-pillars').getByRole('link',{name:/Agentic Finance/});
   await finance.click();
   await page.waitForURL('**/learn/agentic-finance/');
   await page.locator('[data-intelligence-twin]').click();
   await page.waitForURL('**/learn/agentic-finance/#live-twin');
   assert.ok(await page.locator('#live-twin [data-twin-composer]').count(),'The Twin link opens the existing live conversation.');
   const orbit=page.locator('#live-twin .ti-art--feature img');
   assert.equal(await orbit.getAttribute('loading'),'lazy');
   await orbit.scrollIntoViewIfNeeded();
   await orbit.evaluate(img=>img.decode());
   await page.locator('.ti-pillars').getByRole('link',{name:/Personalized Intelligence/}).click();
   await page.waitForURL('**/personalized-intelligence/');
   results.push({gate:'intelligence-pillars-and-twin',width,colorScheme,javaScriptEnabled});
  }finally{await context.close();}
 }
 for(const [width,colorScheme] of [[320,'dark'],[440,'dark'],[1280,'light']]){
  const context=await browser.newContext({viewport:{width,height:895},colorScheme,hasTouch:width<500,serviceWorkers:'block'});
  const page=await context.newPage();
  try{
   await page.goto(origin+'/learn/');
   const pillars=page.locator('.ti-pillars');
   assert.equal(await pillars.getByRole('link').count(),3);
   const header=await pillars.locator('.ti-pillar-intro').boundingBox(),rows=await pillars.locator('.ti-pillar-list').boundingBox();
   if(width<500)assert.ok(rows.y>=header.y+header.height+20,'The pillar heading has room above its links.');
   else assert.ok(rows.x>=header.x+header.width+24,'Desktop gives the pillar heading its own column.');
   const paths=['/business/client-management/','/business/invoices/','/proposals/','/client-communication/','/ai-documents/','/sign-agreements/'];
   for(const path of paths){
    const response=await page.goto(origin+path);
    assert.equal(response.status(),200);
    assert.equal(await page.locator('style[data-public-page-style="client-work-hero"]').count(),1,'One shared hero stylesheet for '+path);
    const hero=page.locator('.proposal-page-hero');
    const gaps=await hero.evaluate(section=>{
     const title=section.querySelector('h1'),lead=section.querySelector('h1+p'),actions=section.querySelector('.proposal-page-actions');
     const note=section.querySelector('small');
     return {top:parseFloat(getComputedStyle(section).paddingTop),lead:lead.getBoundingClientRect().top-title.getBoundingClientRect().bottom,actions:actions.getBoundingClientRect().top-lead.getBoundingClientRect().bottom,buttons:parseFloat(getComputedStyle(actions).columnGap),note:note?note.getBoundingClientRect().top-actions.getBoundingClientRect().bottom:20};
    });
    assert.ok(gaps.top>=34&&gaps.lead>=12&&gaps.actions>=20&&gaps.buttons>=16&&gaps.note>=14,path+' has distinct heading, lead, action and note spacing: '+JSON.stringify(gaps));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' fits '+width+' px');
    const cards=page.locator('.proposal-page-cards');
    const spacing=await cards.evaluateAll(sections=>sections.map(section=>{
     const articles=[...section.querySelectorAll('article')];
     return {gap:parseFloat(getComputedStyle(section).gap),separators:articles.every(article=>parseFloat(getComputedStyle(article).borderTopWidth)>0)};
    }));
    for(const group of spacing)assert.ok(group.gap>=20&&group.separators,path+' keeps the workflow sections visually separate.');
    if(path.includes('client-management')){
     const art=page.locator('[data-af-scene="client-management"] [data-af-charge]');
     await verifyFilaments(art);
     assert.equal(await art.locator('.af-glass-frame').evaluate(frame=>getComputedStyle(frame).transform),'none');
     await page.getByRole('link',{name:'Try a client example'}).click();
     await page.waitForURL('**/#client-workflow');
     assert.equal(await page.locator('#client-workflow [data-client-work-root]').count(),1);
     const timeOrigin=await page.evaluate(()=>performance.timeOrigin);
     const packets=[];
     const guide=page.locator('.site-footer a[href="/guide/"]');
     const packet=/\/learn\/footer-navigation-[a-f0-9]+\/guide\.json$/;
     page.on('request',request=>{if(packet.test(request.url()))packets.push(request.url());});
     const preparation=page.waitForResponse(response=>packet.test(response.url())&&response.ok());
     await guide.scrollIntoViewIfNeeded();
     await guide.focus();
     await (await preparation).finished();
     await page.waitForFunction(()=>Boolean(document.getElementById('receiz-navigation')));
     const navigation=await guide.evaluate(link=>{
      link.click();
      return {path:location.pathname,heading:document.querySelector('main h1')?.textContent};
     });
     assert.equal(navigation.path,'/guide/','The prepared footer tap changes route synchronously.');
     assert.ok(navigation.heading,'The exact destination heading is visible on tap.');
     assert.equal(await page.evaluate(()=>performance.timeOrigin),timeOrigin,'A footer link keeps the current browser document.');
     assert.ok(await page.locator('main h1').isVisible());
     assert.equal(packets.length,1,'Footer navigation prepares each immutable payload once.');
     await page.goBack();
     await page.waitForURL('**/business/client-management/#client-workflow');
     assert.equal(await page.evaluate(()=>performance.timeOrigin),timeOrigin);
     if(width===440){
      // A slow background request must never hold the original link action.
      await page.route(packet,()=>{});
      await page.goto(origin+path);
      const coldOrigin=await page.evaluate(()=>performance.timeOrigin);
      const pending=page.waitForRequest(request=>packet.test(request.url()));
      await guide.scrollIntoViewIfNeeded();
      await guide.focus();
      await pending;
      const opening=page.waitForRequest(request=>request.isNavigationRequest()&&request.url()===origin+'/guide/');
      await guide.tap();
      await opening;
      await page.waitForURL('**/guide/');
      assert.notEqual(await page.evaluate(()=>performance.timeOrigin),coldOrigin,'A cold footer tap starts the original document navigation while preparation is pending.');
      await page.unroute(packet);
     }
    }
   }
   results.push({gate:'shared-client-work-and-pillar-spacing',width,colorScheme,pages:paths.length});
  }finally{await context.close();}
 }
 for(const colorScheme of ['dark','light']){
  const context=await browser.newContext({viewport:{width:440,height:852},colorScheme,javaScriptEnabled:false,serviceWorkers:'block'});
  const page=await context.newPage();
  try{
   await page.goto(origin+'/learn/earn-from-originals/');
   const scene=page.locator('.originals-time-scene');
   const timeline=await scene.evaluate(panel=>{
    const thread=panel.querySelector('.originals-time-thread').getBoundingClientRect();
    const labels=[...panel.querySelectorAll('.originals-time-label')];
    const colors=['var(--bank-surface,#fbfcfe)','var(--bank-surface-raised,#f3f6fd)'];
    const expectedColors=colors.map(colorToken=>{
     const probe=document.createElement('span');
     probe.style.color=colorToken;
     panel.append(probe);
     const color=getComputedStyle(probe).color;
     probe.remove();
     return color;
    });
    const gradient=getComputedStyle(panel).backgroundImage;
    return {
     labelsAreUnfilled:labels.every(label=>getComputedStyle(label).backgroundColor==='rgba(0, 0, 0, 0)'),
     threadClearsLabels:labels[0].getBoundingClientRect().bottom<thread.top&&thread.bottom<labels[1].getBoundingClientRect().top,
     hasThemeGradient:expectedColors.every(color=>gradient.includes(color))
    };
   });
   assert.deepEqual(timeline,{labelsAreUnfilled:true,threadClearsLabels:true,hasThemeGradient:true},'The mobile timeline must paint with theme colors, clear labels, and a connector confined to the gap.');
   const chain=page.locator('.originals-value-chain');
   assert.deepEqual(await chain.locator('strong').allTextContents(),['Seal','Accrue','Sign','Unlock']);
   const steps=await chain.locator('div > span').evaluateAll(badges=>badges.map(badge=>{
    const {color,backgroundColor}=getComputedStyle(badge);
    return {number:badge.textContent,color,backgroundColor};
   }));
   const colors=colorScheme==='dark'
    ?{color:'rgb(170, 186, 255)',backgroundColor:'rgb(38, 58, 88)'}
    :{color:'rgb(40, 80, 216)',backgroundColor:'rgb(255, 255, 255)'};
   assert.deepEqual(steps,['01','02','03','04'].map(number=>({number,...colors})));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'The value steps fit the viewport.');
   results.push({gate:'originals-value-step-theme',colorScheme,width:440});
  }finally{await context.close();}
 }
 // The subscription bar and embedded product examples paint before scripts run.
 for(const colorScheme of ['dark','light']){
  const context=await browser.newContext({viewport:{width:440,height:830},colorScheme,javaScriptEnabled:false,serviceWorkers:'block'});
  const page=await context.newPage();
  try{
   for(const path of ['/your-twin/','/action/','/in-action/','/business/','/fit/','/business/for/developers/']){
    await page.goto(origin+path);
    const bar=page.locator('.business-mobile-action');
    if(path!=='/business/'){
     assert.equal(await bar.count(),0,path+' leaves the content unobstructed');
     assert.ok(await page.locator('main a[href="/#account/messages/twin"]:not([data-business-checkout])').count()>0,path+' offers the free Twin');
    }else{
     await bar.waitFor();
     const actual=await bar.evaluate(node=>[
      getComputedStyle(node).backgroundColor,
      getComputedStyle(node.querySelector('strong')).color,
      getComputedStyle(node.querySelector('small')).color,
     ]);
     assert.deepEqual(actual,colorScheme==='dark'
      ?['rgb(16, 32, 57)','rgb(238, 244, 255)','rgb(200, 215, 238)']
      :['rgba(251, 252, 254, 0.96)','rgb(23, 43, 69)','rgb(102, 115, 134)'],path+' mobile subscription contrast');
    }
    if(path==='/your-twin/'&&colorScheme==='dark'){
     const examples=await page.locator('.agent-workflow-done,.agent-workflow-client>div,.agent-workflow-steps button[aria-pressed=true]').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundColor));
     assert.ok(examples.length>0&&examples.every(color=>['rgb(16, 32, 57)','rgb(21, 40, 67)','rgb(38, 58, 88)'].includes(color)),'Twin examples follow the dark palette');
    }
   }
   if(colorScheme==='dark'){
    for(const [path,selector,expected] of [
     ['/creator-circle/','.topics [aria-pressed=true]','rgb(54, 91, 209)'],
     ['/schemas/','.schema-content pre','rgb(21, 40, 67)'],
     ['/vote/constitution-zero/','main','rgb(16, 32, 57)'],
     ['/connections-return.html','body','rgb(8, 21, 39)'],
    ]){
     await page.goto(origin+path);
     const background=await page.locator(selector).first().evaluate(node=>getComputedStyle(node).backgroundColor);
     assert.equal(background,expected,path+' dark surface');
    }
   }
   results.push({gate:'business-mobile-appearance',colorScheme,width:440});
  }finally{await context.close();}
 }
 // A complete Together story and its Twin must fit without lateral scroll.
 for(const width of [320,390,768,900,1200]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage();
  try{for(const entry of [...togetherPages,...twinSalesPages]){
   await page.goto(origin+entry.path);
   assert.equal(await page.locator('[data-coop-twin]').count(),1,entry.path+' retains its inline Twin');
   assert.equal(await page.locator('[data-process-step]').count(),4,entry.path+' carries its complete story');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),entry.path+' must fit at '+width);
   if(entry.key==='your-twin'){
    const sculpture=page.locator('[data-af-scene="twin-brain"]');
    const art=sculpture.locator('img');
    await art.evaluate(img=>img.decode());
    assert.match(await art.evaluate(img=>img.currentSrc),/twin-brain(?:-600)?\.webp$/);
    assert.equal(await sculpture.locator('.af-glass-frame').evaluate(frame=>getComputedStyle(frame).maskImage),'none');
    const current=sculpture.locator('.af-energy path').first();
    assert.equal(await current.evaluate(path=>getComputedStyle(path).animationName),'none');
    if(width===390){
     await page.emulateMedia({reducedMotion:'no-preference'});
     const button=sculpture.getByRole('button');
     await verifyFilaments(button);
     await button.press('Enter');
     await page.waitForFunction(()=>document.querySelector('[data-af-scene="twin-brain"] .af-spark').getAnimations().some(animation=>animation.playState==='running'));
     assert.equal(await button.evaluate(node=>getComputedStyle(node).touchAction),'manipulation');
     assert.equal(await sculpture.locator('.af-glass-frame').evaluate(frame=>getComputedStyle(frame).transform),'none');
     await page.emulateMedia({reducedMotion:'reduce'});
    }
   }
   const invitation=page.locator(entry.twinSales?'.twin-local-nav a[href="#conversation"]':'.together-hero .button-cobalt');
   await invitation.click();
   const bounds=await page.evaluate(()=>({top:document.querySelector('#conversation').getBoundingClientRect().top,header:document.querySelector('.learn-header').getBoundingClientRect().bottom}));
   assert.ok(bounds.top>=bounds.header-1&&bounds.top<=bounds.header+35,entry.path+' lands directly at the Twin below the header at '+width);
   if(entry.twinSales){
    assert.equal(await page.locator('.twin-hero a[href="/#account/messages/twin"]').count(),1,'Open the free Twin from the introduction');
    assert.equal(await page.locator('.business-mobile-action').count(),0);
    assert.equal(await page.locator('[data-business-checkout]').count(),1,'Only the optional Business card opens payment review');
    assert.equal(await page.locator('[data-business-checkout]:not([href="/#account/messages/business"])').count(),0,'Get Business must use the existing reviewed payment destination');
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await invitation.click();
    const repeat=await page.evaluate(()=>({top:document.querySelector('#conversation').getBoundingClientRect().top,header:document.querySelector('.learn-header').getBoundingClientRect().bottom}));
    assert.ok(repeat.top>=repeat.header-1&&repeat.top<=repeat.header+35,entry.path+' repeats the conversation jump at '+width);
    if(entry.key==='in-action'){
     await page.locator('[data-process-choice="2"]').click();await page.waitForFunction(()=>document.querySelector('[data-process]').dataset.stage==='2');
     assert.equal(await page.locator('.twin-phase-3').evaluate(node=>getComputedStyle(node).opacity),'1','The confirmed appointment must be visible at its own story step');
    }
   }
   results.push({gate:entry.twinSales?'twin-sales-story-and-payment':'together-story-and-twin',path:entry.path,width,...bounds});
  }}finally{await context.close();}
 }
 // The full final sprite must remain above the next section at every phone
 // width. A fixed stage height used to crop the book on /fit/ at 440px.
 for(const width of [320,390,440,480]){
  const context=await browser.newContext({viewport:{width,height:956},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage();
  try{
   for(const path of ['/fit/','/business/']){
    await page.goto(origin+path);
    await page.locator('.business-scene-layer-2 img').waitFor();
    const geometry=await page.evaluate(()=>{
     const stage=document.querySelector('.business-scene-stage').getBoundingClientRect(),image=document.querySelector('.business-scene-layer-2 img').getBoundingClientRect();
     const heading=document.querySelector('#fit-directory-title,#how-it-works h2').getBoundingClientRect();
     return {stageBottom:stage.bottom,imageBottom:image.bottom,headingTop:heading.top};
    });
    assert.ok(geometry.imageBottom<=geometry.stageBottom+1,`${path} at ${width}px clips the final artwork: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.headingTop>=geometry.imageBottom+16,`${path} at ${width}px puts the next heading inside the artwork: ${JSON.stringify(geometry)}`);
    results.push({businessArtworkComplete:true,path,width,...geometry});
   }
  }finally{await context.close();}
 }
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']}),page=await context.newPage();
  const images=[],errors=[],documents=[],profiles=[],forbidden=[];
  await context.addInitScript(input=>{localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(input.market));window.__regressionAssetReady=false;window.__regressionProfiles=0;addEventListener('bankeiz:asset-metadata',event=>{if(event.detail?.id===input.assetId)window.__regressionAssetReady=true;});addEventListener('bankeiz:profile-metadata',event=>{if(event.detail?.username==='fixtureowner')window.__regressionProfiles++;});},{market,assetId:selected.id});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin)return route.continue();
   if(url.origin==='https://receiz.com'&&/^\/artwork\/regression-(?:cover-\d+|avatar)\.png$/.test(url.pathname)){
    images.push(url.href);return route.fulfill({contentType:'image/png',body:pixels});
   }
   forbidden.push(url.href);return route.abort();
  });
  page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{if(request.isNavigationRequest())documents.push(request.url());if(request.url().includes('/api/bank/public-profile/'))profiles.push(request.url());});
  try{
   await page.goto(origin+`/asset/${encodeURIComponent(selected.id)}/`,{waitUntil:'commit'});
   await page.locator('.public-asset-top').waitFor({timeout:2500});
   await page.waitForFunction(()=>{const cover=document.querySelector('.proof-image-view img'),owner=document.querySelector('.asset-profile-byline img');return cover?.complete&&cover.naturalWidth>0&&owner?.complete&&owner.naturalWidth>0;});
   await page.waitForLoadState('load');
   // Observe the selected asset's real runtime adoption, not just its static
   // HTML. Its carried portrait must not start work for an unopened profile.
   await page.waitForFunction(()=>window.__regressionAssetReady,{},{timeout:5000});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const checkUnopenedProfile=async()=>{assert.equal(profiles.length,0,'An unopened profile was fetched');assert.equal(await page.evaluate(()=>window.__regressionProfiles),0,'An unopened profile was adopted');};
   await checkUnopenedProfile();
   assert.equal(await page.locator('.proof-image-view img').getAttribute('loading'),'eager','Carried artwork lost eager loading');
   assert.equal(await page.locator('.proof-image-view img').getAttribute('fetchpriority'),'high','Carried artwork lost its loading priority');
   assert.equal(await page.locator('.asset-profile-byline img').getAttribute('loading'),'eager','Carried portrait lost eager loading');
   const checkColdImages=()=>{assert.deepEqual(new Set(images),new Set([selected.artworkUrl,selected.ownerAvatarUrl]),'Cold asset requested an unused image');assert.equal(images.length,2,'Carried images were fetched more than once');};
   checkColdImages();const imageRequests=[...images];
   assert.equal(await page.locator('.market-rows').count(),0,'Cold asset mounted an unseen collection');
   assert.equal(await page.locator('link[data-profile-preload]').count(),0,'Asset preloaded linked profile images');
   await page.screenshot({path:resolve(output,`asset-${width}.png`)});
   const copy=page.getByRole('button',{name:'Copy asset link',exact:true});
   // Settle the same actionability/scroll position before measuring. The trial
   // performs no copy; it keeps entry animation and driver scrolling out of
   // the comparison of the actual Copy and confirmation control.
   await copy.click({trial:true});const box=await copy.boundingBox();await copy.click();const copied=page.getByRole('button',{name:'Asset link copied',exact:true});await copied.waitFor();
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),`${origin}/asset/${encodeURIComponent(selected.id)}/`);
   const confirmedBox=await copied.boundingBox();assert.ok(box&&confirmedBox,'Copy control must remain visible');
   // Chromium reports fractional CSS pixels. Reject movement beyond 0.1px,
   // while allowing its observed 1/16px layout rounding at the same position.
   for(const field of ['x','y','width','height'])assert.ok(Math.abs(confirmedBox[field]-box[field])<=0.1,`Copy confirmation changed ${field}: ${box[field]} → ${confirmedBox[field]}`);
   await copy.waitFor({timeout:2500});
   checkColdImages();await checkUnopenedProfile();assert.equal(await page.locator('link[data-profile-preload]').count(),0,'An unopened profile preloaded unused images');
   await page.getByRole('link',{name:'Explore',exact:true}).first().click();const search=page.getByRole('textbox',{name:'Search proof objects'});await search.waitFor({timeout:2500});
   const unsigned=market.transport.publicOriginals.find(item=>item.profileOriginal.hasPbiSignature===false);await search.fill(unsigned.title);await page.locator('.market-rows .asset-row').filter({hasText:unsigned.title}).first().waitFor({timeout:2500});
   await search.fill('Selected regression specimen');
   await page.evaluate(()=>{window.__retainedSearch=document.querySelector('input[aria-label="Search proof objects"]');});
   await page.locator('.market-rows .asset-row').first().scrollIntoViewIfNeeded();const savedScroll=await page.evaluate(()=>scrollY);
   await page.locator('.market-rows .asset-row').first().click();await page.getByRole('link',{name:'Asset page',exact:true}).click();await page.locator('.public-asset-top').waitFor();await page.locator('.public-asset-top a').first().click();
   await search.waitFor({timeout:2500});assert.equal(await search.inputValue(),'Selected regression specimen');assert.equal(await page.evaluate(()=>window.__retainedSearch===document.querySelector('input[aria-label="Search proof objects"]')),true,'Return replaced the retained search');
   await page.waitForFunction(expected=>Math.abs(scrollY-expected)<=1,savedScroll,{timeout:2500});
   await page.getByRole('link',{name:'Learn',exact:true}).first().click();await page.waitForFunction(()=>location.pathname==='/learn/');
   await page.evaluate(()=>{window.__returnFrames=[];window.__recordReturn=true;const sample=()=>{if(location.pathname==='/explore/'){const main=document.querySelector('#explorer-main');window.__returnFrames.push(main?{opacity:getComputedStyle(main).opacity,transform:getComputedStyle(main).transform}:null);}if(window.__recordReturn)requestAnimationFrame(sample);};requestAnimationFrame(sample);const link=document.createElement('a');link.href='/explore/';link.id='regression-return';link.textContent='Return to retained collection';document.querySelector('#public-learn-root main').append(link);});
   await page.locator('#regression-return').click();await search.waitFor({timeout:2500});await page.waitForTimeout(300);
   const frames=await page.evaluate(()=>{window.__recordReturn=false;return window.__returnFrames;});assert.ok(frames.length>0,'No return frames sampled');assert.ok(frames.every(frame=>frame?.opacity==='1'&&frame.transform==='none'),'Retained page replayed its entrance animation');
   assert.equal(await search.inputValue(),'Selected regression specimen');assert.equal(documents.length,1,'Navigation loaded a replacement document');
   await checkUnopenedProfile();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Page overflowed horizontally');assert.deepEqual(errors,[]);assert.deepEqual(forbidden,[],'The test attempted a live service call');
   await page.screenshot({path:resolve(output,`retained-return-${width}.png`)});results.push({width,coldAssetImageRequests:imageRequests.length,unusedImageRequests:0,retainedReturnFrames:frames.length,documentLoads:documents.length,copyFeedback:true,errors});
  }catch(error){await page.screenshot({path:resolve(output,`failure-${width}.png`)}).catch(()=>{});throw error;}
  finally{await context.close();}
 }
 results.push(...await checkMarketSharePresentation({browser,origin,directory,assetPreviewHtml}));
 // A separate clean browser installs the actual complete PWA distribution.
 // This proves shell availability, not offline spending authority.
 servingOfflineBuild=true;
 const context=await browser.newContext({serviceWorkers:'allow'}),page=await context.newPage();
 await context.route('https://**/*',route=>route.abort());await page.goto(origin+'/');
 await page.locator('.identity-entrance').waitFor({timeout:5000});
 await page.evaluate(async()=>{const ready=(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;})();let timer;try{await Promise.race([ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Complete offline shell did not install within 60 seconds')),60000);})]);}finally{clearTimeout(timer);}});
 await context.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});await page.locator('.identity-entrance').waitFor({timeout:5000});
 for(const guide of intelligenceGuides){
  await page.goto(origin+guide.path,{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:guide.headline,exact:true}).waitFor({timeout:5000});
  await page.locator('.ti-hero .af-crystal-image').evaluate(img=>img.decode());
 }
 await page.goto(origin+'/your-twin/',{waitUntil:'domcontentloaded'});
 await page.locator('[data-af-scene="twin-brain"] img').evaluate(img=>img.decode());
 results.push({installedOfflineShell:true,offlineTwinBrain:true,offlineIntelligenceGuides:intelligenceGuides.map(guide=>guide.path)});await context.close();
 passed=true;console.log(JSON.stringify({passed,syntheticPublicFixtures:true,results},null,2));
}finally{
 await writeFile(resolve(output,'results.json'),JSON.stringify({passed,syntheticPublicFixtures:true,results},null,2));await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
