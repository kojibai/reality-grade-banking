// Opt-in release check. Only the public device challenge leaves the browser
// by default. BANK_ENTRY_KAI=live also permits the SDK's public Kai challenge.
// Never persist, print or publish an Identity Record.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {preview} from 'vite';
import {projectReceizIdentityAccount,readReceizIdentityArtifact} from '@receiz/sdk';
import {verifyReceizOfflineSealedFile} from '@receiz/sdk/offline';

let disconnected=false;
const server=await preview({configFile:false,plugins:[{
 name:'account-entry-network-outage',
 configurePreviewServer(vite){
  vite.middlewares.use((req,_res,next)=>disconnected?req.socket.destroy():next());
 }
}],preview:{host:'127.0.0.1',port:0}});
const origin='http://127.0.0.1:'+server.httpServer.address().port;
const enroll='/api/signer/v4/receiz/enroll';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const errors=[];
async function device(browser,install=false){
 const enrollments=new Set();
 const readings=[];
 const context=await browser.newContext({viewport:{width:440,height:882},isMobile:true,hasTouch:true,
  serviceWorkers:install?'allow':'block',acceptDownloads:true});
 context.setDefaultTimeout(45000);
 context.on('page',page=>page.on('pageerror',error=>errors.push(error.name)));
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin&&url.pathname==='/api/bank/native'+enroll&&request.method()==='POST'){
   const data=request.postDataJSON();
   assert.deepEqual(Object.keys(data).sort(),['challengeB64u','challengeSigB64u','publicKeyRawB64u']);
   // Keep the request filter active until the outstanding relay completes.
   // Closing a restored tab earlier cancels its Playwright route mid-response.
   const relay=(async()=>{
    const response=await context.request.post('https://receiz.com'+enroll,{data,maxRedirects:0});
    assert.equal(response.status(),200,'Enrollment service failed');
    const {enrollmentKai}=await response.json();
    assert.ok(enrollmentKai?.kaiUpulse,'Expected signed enrollment Kai');
    readings.push(BigInt(enrollmentKai.kaiUpulse));
    await route.fulfill({response});
   })();
   enrollments.add(relay);
   try{await relay;}finally{enrollments.delete(relay);}
   return;
  }
  if(url.origin==='https://receiz.com'&&url.pathname==='/api/kai/head'){
   if(process.env.BANK_ENTRY_KAI==='live')return route.continue();
   // Same refusal seen from the edge, without a CORS response header.
   return route.fulfill({status:403,headers:{'retry-after':'30'},body:''});
  }
  if(url.origin===origin&&!url.pathname.startsWith('/api/')&&request.method()==='GET')return route.continue();
  return route.fulfill({status:503,body:'{}'});
 });
 return {context,readings,async finishEnrollment(){while(enrollments.size)await Promise.all(enrollments);}};
}
async function visit(context,skew=false){
 const page=await context.newPage();
 if(skew)await page.clock.install({time:new Date(Date.now()-30000)});
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 return page;
}
async function account(page){
 const settings=button(page,'Account settings');
 const failure=page.getByText(/Your ID could not be created/);
 await settings.or(failure).first().waitFor();
 if(await failure.isVisible())throw Error(await failure.innerText());
 await settings.click();
 const owner=await page.locator('.profile-public-id').innerText();
 assert.ok(owner.trim(),'Missing Receiz ID');
 return owner;
}
async function check(engine){
 const browser=await engine.launch(engine===chromium&&process.env.BANK_BROWSER_EXECUTABLE?
  {executablePath:process.env.BANK_BROWSER_EXECUTABLE}:{});
 try{
  const {context:first,readings}=await device(browser,true);
  const page=await visit(first,true);
  const start=performance.now();
  await button(page,'Enter').click();
  const owner=await account(page);
  console.log(engine.name(),'opened account settings in',Math.round(performance.now()-start),'ms');
  console.log(engine.name(),'opened with the device clock 30 seconds behind');
  const [download]=await Promise.all([page.waitForEvent('download'),button(page,'Back up my Identity Record').click()]);
  const buffer=await readFile(await download.path());
  assert.ok(buffer.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),'Expected a PNG backup');
  await download.delete();
  assert.equal(readings.length,1,'Fresh entry must enroll exactly once');
  const [sealed,projection]=await Promise.all([
   verifyReceizOfflineSealedFile({bytes:new Uint8Array(buffer),filename:'identity.png',mimeType:'image/png'}),
   readReceizIdentityArtifact(new Uint8Array(buffer)).then(key=>projectReceizIdentityAccount(key)),
  ]);
  assert.ok(sealed.ok&&projection.portableStateVerified,'Expected verified outer seal and signed wallet');
  const genesis=BigInt(projection.verifiedState.bankGenesis.kaiUPulse);
  assert.ok(genesis>=readings[0],'Genesis predates the admitted enrollment');
  assert.ok(String(genesis/1000000n)===sealed.bundle.kaiPulseEternal,'Genesis and PNG seal differ');
  console.log(engine.name(),'verified genesis and PNG with one enrollment',process.env.BANK_ENTRY_KAI==='live'?'(live reader)':'(global reader blocked)');
  const {context:second,finishEnrollment}=await device(browser);
  const login=await visit(second);
  const [chooser]=await Promise.all([login.waitForEvent('filechooser'),button(login,'Use existing account').click()]);
  await chooser.setFiles({name:'identity.png',mimeType:'image/png',buffer});
  assert.ok(await account(login)===owner,'Imported account changed owner');
  await finishEnrollment();
  await login.close();
  assert.ok(await account(await visit(second))===owner,'Cold reopen changed owner');
  // Restoring on a second device may still have a signer request in flight.
  await second.unrouteAll({behavior:'wait'});
  await second.close();
  console.log(engine.name(),'restored the same account from the PNG and reopened with Bank APIs unavailable');
  // A first installation controls the next navigation. It deliberately
  // leaves the already-open document alone.
  // An async predicate can yield a truthy Promise before it resolves to
  // false. Observe the actual worker state before simulating a cold outage.
  const deadline=performance.now()+120000;
  while(!await page.evaluate(async()=> (await navigator.serviceWorker.getRegistration())?.active?.state==='activated')){
   assert.ok(performance.now()<deadline,'The offline worker did not activate');
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  assert.ok(await page.evaluate(async()=>!!await caches.match('/index.html',{ignoreVary:true})),'Missing installed Bank entry');
  await first.unrouteAll({behavior:'wait'});
  await first.route(url=>url.origin!==origin,route=>route.abort('internetdisconnected'));
  await page.close();
  // WebKit's emulated offline mode can reject navigation before dispatch
  // to the worker. Cut off the origin and all network routes on both engines.
  disconnected=true;
  if(engine===chromium)await first.setOffline(true);
  const offline=await visit(first);
  assert.ok(await offline.evaluate(()=>!!navigator.serviceWorker.controller),'Expected a controlled document');
  if(engine===chromium)assert.ok(await offline.evaluate(()=>!navigator.onLine));
  assert.ok(await account(offline)===owner,'Offline reopen changed owner');
  console.log(engine.name(),'reopened the installed account offline');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();disconnected=false;}
}
try{
 for(const engine of [webkit,chromium])await check(engine);
}finally{await server.close();}
