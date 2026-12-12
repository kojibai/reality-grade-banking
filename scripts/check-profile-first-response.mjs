import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createServer} from 'node:http';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

// Post-admission public display inputs exercise the actual compiled entrance
// and production browser module. Identity admission is qualified separately
// by check-fresh-owner-profile; no proof or custody guard is replaced here.
const output=resolve('test-results/profile-first-response');await mkdir(output,{recursive:true});
await build({stdin:{contents:"export{handleProfilePreview,renderProfileDocument}from'./server/profile-preview';export{parsePublicProfile}from'./src/receiz/public-profile';export{legacyReceivingUsername}from'./native/receiz/app/lib/profile/receivingUsername';export{profileFixture}from'./tests/fixtures/public-profile';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',packages:'external',outfile:resolve(output,'entrance.mjs'),logLevel:'warning'});
const {handleProfilePreview,renderProfileDocument,parsePublicProfile,legacyReceivingUsername,profileFixture}=await import(pathToFileURL(resolve(output,'entrance.mjs')).href);
const input=profileFixture();input.profile.profile.avatarUrl=null;input.profile.profile.bannerUrl=null;
const template=await readFile('dist/explore/index.html','utf8'),directory=resolve('dist'),reads=[];
// Receiving names enter the published catalog over time. Exercise a real held
// alias and a missing name that shares its short locator but not its binding.
const pages=new Set(await readdir('server/profile-runtime/profile-pages'));
const {publicProfileHeads}=JSON.parse(await readFile(resolve(directory,'receiz-public-market.json'),'utf8')).transport;
const profiles=publicProfileHeads.map(head=>head.profile);
const held=profiles.find(p=>p.receivingUsername&&p.displayName&&p.username===legacyReceivingUsername(p.receivingUsername)&&pages.has(p.username+'.html'));
assert.ok(held,'Expected a compiled profile bound to a full receiving name');
const occupied=new Set(profiles.flatMap(p=>[p.username,p.receivingUsername]));
const unbound=name=>!occupied.has(name)&&!pages.has(name+'.html');
let missing=input.profile.profile.username;
for(let n=1;!unbound(missing);n++)missing='alexmorgan'+n;
input.profile.profile.username=missing;
const profile=parsePublicProfile(input,missing);
const fullName=[...'abcdefghijklmnopqrstuvwxyz0123456789'].map(end=>held.receivingUsername.slice(0,-1)+end)
 .find(unbound);
assert.ok(fullName,'Expected an unbound receiving name');
const names=[missing,fullName,held.receivingUsername,'bjklock'];
const remote=globalThis.fetch;globalThis.fetch=async()=>{throw Error('PROFILE_FIRST_RESPONSE_REMOTE_READ_FORBIDDEN');};
let releaseCatalog;
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  // Stall API responses even when the browser sends the request to this server.
  if(url.pathname.startsWith('/api/'))return;
  const name=url.pathname.replaceAll('/','');
  if(names.includes(name)){
   const response=await handleProfilePreview(new Request(url,{headers:{accept:'text/html','user-agent':'Browser qualification'}}),{
    page:async()=>template,
    profile:async requested=>{assert.ok(requested===missing||requested===fullName,'A complete held profile must never open the Source reader');reads.push(requested);return requested===fullName?{...profile,resolvedReceivingUsername:fullName}:profile;},
    profileContent:async requested=>{try{return await readFile('server/profile-runtime/profile-pages/'+requested+'.html','utf8');}catch{return null;}},
    missingDocument:async()=>new Response(null,{status:503}),render:renderProfileDocument,
   });
   const bytes=Buffer.from(await response.arrayBuffer());
   res.writeHead(response.status,Object.fromEntries(response.headers));
   if(name==='bjklock'){
    const frame=bytes.indexOf(Buffer.from('<script id="public-profile-frame"'));
    const catalog=bytes.indexOf(Buffer.from('<script id="public-market-seed"'));
    assert.ok(frame>=0&&catalog>frame,'The exact rendered owner display precedes the shared catalog');
    const opening=bytes.indexOf(62,catalog)+1;
    res.write(bytes.subarray(0,opening+32));releaseCatalog=()=>res.end(bytes.subarray(opening+32));
   }else res.end(bytes);
   return;
  }
  const file=resolve(directory,'.'+(url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname));if(!file.startsWith(directory+'/'))throw Error('path');
  const bytes=await readFile(file);
  res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm'}[extname(file)]??'application/octet-stream'}).end(bytes);
 }catch(error){
  if(error.code==='ENOENT'){res.writeHead(404).end();return;}
  console.error(error);
  res.writeHead(500).end();
 }
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));const origin='http://127.0.0.1:'+server.address().port,results=[];let browser,passed=false;
try{
 browser=await chromium.launch({headless:true,...(process.env.BANK_BROWSER_EXECUTABLE?{executablePath:process.env.BANK_BROWSER_EXECUTABLE}:{})});
 for(const name of names){
  const context=await browser.newContext({viewport:{width:390,height:844},locale:'de-DE',timezoneId:'Pacific/Honolulu',serviceWorkers:'block'}),page=await context.newPage(),errors=[],pending=[];let entryReady;const entryRequested=new Promise(done=>{entryReady=done;});
  try{
   const votingRequests=[];
   page.on('request',req=>{if(/\/assets\/(?:VotingBoard|Governance|governance-)|\/api\/[^?]*governance/i.test(new URL(req.url()).pathname))votingRequests.push(req.url());});
   page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&/hydrat|didn't match|server rendered|react.dev\/errors\/(?:418|423|425)/i.test(message.text()))errors.push(message.text());});
   await page.route('**/api/**',route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue();
    return new Promise(()=>{});
   });
   await page.route(/\/assets\/explore-[^/]+\.js(?:\?|$)/,route=>new Promise(done=>{pending.push({route,done});entryReady();}));
   const response=await page.goto(origin+'/'+name+'/',{waitUntil:'commit'});assert.equal(response.status(),200);await page.locator('.profile-hero h1').waitFor();
   assert.equal(await page.locator('.profile-unavailable,[data-profile-opening],.public-entry-placeholder').count(),0);
   assert.equal(await page.locator('#public-market-seed').count(),1,'Retain the exact complete held family');
   if(name!=='bjklock')assert.equal(await page.locator('.profile-hero h1').textContent(),name===held.receivingUsername?held.displayName:'Alex Morgan');
   await page.evaluate(()=>{window.firstProfileNode=document.querySelector('.profile-hero');});
   let timer;try{await Promise.race([entryRequested,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Profile browser entry not requested')),15000);})]);}finally{clearTimeout(timer);}
   if(name!=='bjklock')await page.screenshot({path:resolve(output,name+'-first-response.png')});
   await page.unroute(/\/assets\/explore-[^/]+\.js(?:\?|$)/);for(const held of pending){await held.route.continue();held.done();}
   await page.waitForFunction(()=>{const node=document.querySelector('.profile-hero');return !!node&&Object.keys(node).some(key=>key.startsWith('__reactFiber$'));},{timeout:20000});
   assert.equal(await page.evaluate(()=>window.firstProfileNode===document.querySelector('.profile-hero')),true,'Hydrate the existing real profile DOM');
   assert.equal(await page.locator('.profile-unavailable,[data-profile-opening],.public-entry-placeholder').count(),0);assert.deepEqual(errors,[],name+' hydration');
   if(name==='bjklock'){
    assert.equal(await page.locator('#receiz-navigation').count(),0,'Controls attach while the shared catalog is still streaming');
    const activity=page.getByRole('button',{name:'Public Activity',exact:true});
    await activity.click();await page.locator('.profile-activity').waitFor();
    releaseCatalog();
    await page.waitForFunction(()=>document.getElementById('receiz-navigation')?.publicMarketCatalog?.()?.complete);
    assert.equal(await activity.getAttribute('aria-selected'),'true','Catalog adoption preserves the selected section');
    assert.equal(await page.evaluate(()=>window.firstProfileNode===document.querySelector('.profile-hero')),true);
    await page.getByRole('button',{name:'Assets',exact:true}).click();
    await page.screenshot({path:resolve(output,name+'-first-response.png')});
    assert.deepEqual(votingRequests,[],'The profile opens without any voting JS, CSS or API requests');
    const before=await page.locator('.profile-asset').count();
    await page.getByRole('button',{name:'More assets',exact:true}).click();
    await page.waitForFunction(count=>document.querySelectorAll('.profile-asset').length>count,before);
    assert.deepEqual(errors,[],name+' interactive expansion');
    await page.getByRole('button',{name:'View public voting record'}).click();
    const dialog=page.getByRole('dialog',{name:'Public voting record'});
    await dialog.getByRole('navigation',{name:'Public voting data'}).waitFor();
    assert.ok(votingRequests.some(url=>url.includes('/VotingBoard-')),'Only tapping voting loads its dashboard');
    await dialog.getByRole('button',{name:'Go back'}).click();await dialog.waitFor({state:'hidden'});
    assert.equal(page.url(),origin+'/'+name+'/');
    // Exercise real nested targets from a cold profile, with all APIs stalled.
    const initial=await page.evaluate(()=>performance.timeOrigin);
    const assetLink=page.locator('.profile-asset a[href^="/asset/"]').first();
    const assetPath=await assetLink.getAttribute('href');
    await assetLink.click();
    await page.waitForFunction(path=>location.pathname===path,assetPath,{timeout:5000});
    const guides=page.locator('.public-asset-guide-links');
    for(const target of ['/learn/how-value-works/','/guide/#original-walkthrough','/learn/ownership/','/learn/asset-rights-and-backing/']){
     await guides.locator('a[href="'+target+'"] span').click();
     await page.waitForFunction(path=>location.pathname+location.hash===path||!!document.querySelector('#public-navigation-status'),target,{timeout:8000});
     assert.equal(await page.locator('#public-navigation-status').count(),0,target+' must open from a cold profile');
     assert.equal(page.url(),origin+target);
     await page.locator('#public-learn-root h1').first().waitFor({state:'visible',timeout:5000});
     await page.goBack({waitUntil:'commit'});
     await guides.waitFor({state:'visible',timeout:5000});
     assert.equal(page.url(),origin+assetPath);
     assert.equal(await page.evaluate(()=>performance.timeOrigin),initial,'Retain the original browser document');
    }
    assert.deepEqual(errors,[],name+' asset guides');
   }
   results.push({name,realFirstHTML:true,APIResponsesStalled:true,sameDOM:true,sourceReads:reads.filter(value=>value===name).length});
  }catch(error){await writeFile(resolve(output,name+'-failed.html'),await page.content());console.error(JSON.stringify({name,heroes:await page.locator('.profile-hero').count(),url:page.url(),body:(await page.locator('body').innerText()).slice(0,1000)}));throw error;}finally{await context.close();}
 }
 assert.deepEqual(reads,[missing,fullName]);passed=true;console.log('PASS real first profile HTML and same-DOM hydration for held, missing and renamed-default entrances; one exact missing-profile read, zero held-profile reads, APIs stalled.');
}finally{await writeFile(resolve(output,'results.json'),JSON.stringify({passed,results},null,2));await browser?.close();server.closeAllConnections();await new Promise(done=>server.close(done));globalThis.fetch=remote;}
