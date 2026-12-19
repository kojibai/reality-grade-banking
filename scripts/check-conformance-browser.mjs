import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {preview} from 'vite';
import {INSTITUTION_BROWSER_CHECK_IDS} from '../src/conformance/check-ids.ts';

const path='/native/receiver-verifier.v129.mjs';
const manifest=JSON.parse(await readFile('public/native/receiver-verifier.v129.manifest.json','utf8'));
const engine=process.env.BANK_CONFORMANCE_WEBKIT==='1'?webkit:chromium;
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0}});
const origin='http://127.0.0.1:'+server.httpServer.address().port;
let browser,installed;
try {
  const launch=engine===chromium?{executablePath:process.env.BANK_BROWSER_EXECUTABLE}:{};
  const mobile={viewport:{width:440,height:900},isMobile:true,hasTouch:true,colorScheme:'dark',serviceWorkers:'block'};
  browser=await engine.launch(launch);
  const context=await browser.newContext(mobile);
  let page=await context.newPage();
  let mode='normal';
  const requests=[];
  const intercept=route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin || url.pathname.startsWith('/api/') || request.method()!=='GET')return route.abort();
    if(url.pathname===path && url.searchParams.has('build')){
      requests.push(url.searchParams.get('build'));
      if(mode==='outage'||(mode==='interrupted'&&requests.length===1))return route.abort('failed');
      if(mode==='altered')return route.fulfill({contentType:'text/javascript',body:'globalThis.unverifiedModuleRan=true;'});
    }
    return route.continue();
  };
  await page.route('**/*',intercept);

  async function run(scenario,expectedRequests,error){
    mode=scenario;
    requests.length=0;
    await page.getByRole('button',{name:'Run verification',exact:true}).click();
    await page.locator('.conformance-actions .secondary:enabled').waitFor({state:'attached',timeout:75000});
    const results=await page.locator('.developer-diagnostics .reference-vector pre').evaluateAll(nodes=>nodes.map(node=>JSON.parse(node.textContent)));
    assert.deepEqual(results.map(result=>result.id),INSTITUTION_BROWSER_CHECK_IDS);
    const failures=results.filter(result=>!result.passed).map(({id,error})=>[id,error]);
    assert.deepEqual(failures,error?['integrity','source','custody','transport'].map(id=>[id,error]):[],scenario+' '+JSON.stringify(failures));
    assert.deepEqual(requests,Array(expectedRequests).fill(manifest.moduleSha256),scenario);
    const summary=await page.locator('.conformance-summary strong').allTextContents();
    assert.deepEqual(summary,[(error?8:12)+' / 12 passed','v'+manifest.version,'Public integration']);
    const guidance=page.locator('#panel-reference > [role="alert"]');
    if(error)assert.match(await guidance.innerText(),scenario==='outage'?/could not load/:/did not match/);
    else assert.equal(await guidance.count(),0);
    console.log(engine.name(),scenario,summary[0],requests.length,'verifier requests');
  }

  await page.goto(origin+'/conformance/#reference',{waitUntil:'domcontentloaded'});
  await run('normal',1);
  await run('warm',0);
  await page.reload({waitUntil:'domcontentloaded'});
  await run('outage',2,'VERIFIER_RESOURCE_UNAVAILABLE');
  await run('altered',1,'VERIFIER_BUILD_MISMATCH');
  assert.equal(await page.evaluate(()=>globalThis.unverifiedModuleRan),undefined);
  await run('interrupted',2);
  await browser.close();
  // Private storage may be discarded on reload. Exercise the installed-copy
  // case in a distinct persistent profile with the shipped public bytes.
  installed=await engine.launchPersistentContext('',{...launch,...mobile});
  page=await installed.newPage();
  await page.route('**/*',intercept);
  await page.goto(origin+'/conformance/#reference',{waitUntil:'domcontentloaded'});
  await page.evaluate(async path=>(await caches.open('installed')).add(path),path);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.evaluate(async path=>Boolean(await caches.match(path)),path),true);
  await run('outage',1);
} finally {
  await installed?.close();
  await browser?.close();
  await server.close();
}
