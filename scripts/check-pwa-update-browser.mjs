import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {chromium} from 'playwright';

// Compile the real header and worker client, then deliver two independently
// integrity-checked shells through the production worker template.
const bundle = await build({
  stdin: {
    contents: `import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {ConsoleShell} from './src/components/ConsoleShell';
      import {registerBankWorker} from './src/pwa/updates';
      import './src/styles/tokens.css';
      import './src/styles/appearance.css';
      import './src/styles/app.css';
      import './src/pwa/update-button.css';
      const no = () => {};
      createRoot(document.querySelector('#root')).render(
        <ConsoleShell panel="account" onNavigate={no} onDeposit={no} onProfile={no} onMessages={no} appChrome={{updateAllowed:true}}>
          <div className="account-layout"><section className="account-primary">
            <button className="balance-display"><span className="balance-label">Balance</span><strong className="balance-amount">$12,680.50</strong></button>
            <div className="money-actions"><button>Send</button><button>Receive</button></div>
          </section></div>
        </ConsoleShell>);
      registerBankWorker(navigator.serviceWorker);`,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  format: 'esm',
  outfile: 'bank-update-fixture.js',
  define: {'process.env.NODE_ENV': '"production"'},
});
const entry = bundle.outputFiles.find(file => file.path.endsWith('.js')).contents;
const style = bundle.outputFiles.find(file => file.path.endsWith('.css')).contents;
const template = await readFile(new URL('../src/pwa/sw.template.js',import.meta.url),'utf8');
const oldDrawer = '/assets/drawer-A1234567.js';

function release(version) {
  const files = {
    '/index.html': `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bank ${version}</title><link rel="stylesheet" href="/fixture.css"><div id="root"></div><div id="viewport-probe" aria-hidden="true" style="position:fixed;inset:0 auto auto 0;width:100vw;height:0;visibility:hidden;pointer-events:none"></div><script type="module" src="/fixture.js"></script></html>`,
    '/fixture.css': style,
    '/fixture.js': entry,
    '/discover/index.html': '<!doctype html><title>Discover</title><h1>Discover</h1>',
    ...(version === 'A' ? {[oldDrawer]: 'export default "held executable";'} : {}),
  };
  const resources = Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, {
    sha256: createHash('sha256').update(bytes).digest('hex'),
    bytes: Buffer.from(bytes).byteLength,
  }]));
  const worker = template.replaceAll('__CACHE_VERSION__',version)
    .replace('__SHELL_ASSETS__',JSON.stringify(Object.keys(files)))
    .replace('__RESOURCE_HASHES__',JSON.stringify(resources))
    .replace('__PAGE_ROUTES__',JSON.stringify({'/':'/index.html','/discover/':'/discover/index.html'}));
  // Hold the real waiting worker during the click so progress can be inspected.
  const observedWorker = version === 'B' ? worker.replace('await self.skipWaiting();', 'await observedActivation; await self.skipWaiting();') + `
    const observedActivation = new Promise(resolve => {
      self.addEventListener('message', event => {
        if (event.data?.type === 'TEST_FINISH_ACTIVATION') resolve();
      });
    });
  ` : worker;
  return {...files,'/sw.js':observedWorker};
}

const first = release('A'), next = release('B');
let deployed = first;
const successorRequests = [];
const server = createServer((request,response) => {
  const path = new URL(request.url,'http://localhost').pathname;
  const resolved = path === '/' ? '/index.html' : path;
  if (deployed === next) successorRequests.push(resolved);
  const body = deployed[resolved];
  if (!body) { response.writeHead(404).end(); return; }
  const type = resolved.endsWith('.js') ? 'text/javascript' : resolved.endsWith('.css') ? 'text/css' : 'text/html';
  response.writeHead(200, {'content-type': type, 'cache-control': 'no-store'}).end(body);
});
await new Promise((resolve,reject) => {server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({headless:true,...(process.env.BANK_BROWSER_EXECUTABLE ? {executablePath:process.env.BANK_BROWSER_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const page = await context.newPage();
  await page.goto(origin+'/?entry=installed#account');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  assert.equal(await page.getByRole('button',{name:'Update app'}).count(),0,'first install does not offer an update');
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.evaluate(() => localStorage.setItem('held-test-record','retained'));
  const other = await context.newPage();
  await other.goto(origin+'/#account');
  await other.getByRole('button',{name:'Account settings'}).waitFor();

  await page.bringToFront();
  // Chromium can update the layout viewport one frame before vw units.
  // Wait for both independently of the Account controls we assert below.
  const resize = async (view,width) => {
    await view.setViewportSize({width,height:844});
    await view.waitForFunction(target => window.innerWidth === target &&
      document.getElementById('viewport-probe').getBoundingClientRect().width === target,
      width,{timeout:5000});
  };
  const measure = async view => {
    return view.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const bounds = selector => {
        const {x,y,width,height} = document.querySelector(selector).getBoundingClientRect();
        return {x,y,width,height};
      };
      const elements = ['.bank-home-mark','.kai-header-button','[aria-label="Discover"]','[aria-label="Open your agent and messages"]','.avatar','.balance-display','.bottom-nav','.money-actions button','.bottom-nav .nav-item'];
      return elements.map(bounds);
    });
  };
  const widths = [280,320,375,390,440,768];
  const initial = [];
  for (const width of widths) {
    await resize(page,width);
    await page.evaluate(() => document.documentElement.dataset.bankAppearance = 'light');
    const light = await measure(page);
    await page.evaluate(() => document.documentElement.dataset.bankAppearance = 'dark');
    assert.deepEqual(await measure(page),light,'Account geometry must match in both themes at '+width);
    const [,,,,,,dock,send,tab] = light;
    assert.ok(send.height >= 44 && tab.height >= 44 && tab.width >= 44,'Keep mobile actions tappable at '+width);
    if (width <= 440) {
      assert.ok(send.height <= Math.max(52,width * .16) + 1,'Scale actions with the phone at '+width);
      assert.ok(dock.height <= Math.max(59,width * .171) + 1,'Scale the dock with the phone at '+width);
    }
    if (width === 440) assert.deepEqual([send.height,dock.height],[70,75],'Keep the original full-size phone layout');
    initial.push(light);
  }
  assert.equal(await page.getByRole('link',{name:'Discover',exact:true}).getAttribute('href'),'/discover/');
  deployed = next;
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  const action = page.getByRole('button',{name:'Update app',exact:true});
  await action.waitFor();
  assert.ok(successorRequests.includes('/index.html'),'changed shell must be downloaded before offering the update');
  for (const retained of ['/fixture.css','/fixture.js','/discover/index.html']) {
    assert.ok(!successorRequests.includes(retained),'unchanged bytes are reused from the installed cache');
  }
  assert.equal(await page.title(),'Bank A','preparing a build leaves the current Bank visible');
  for (const [index,width] of widths.entries()) {
    await resize(page,width);
    const current = await measure(page);
    assert.deepEqual(current,initial[index],'ready update must leave the settled layout in place at '+width);
    const [,clock,discover,messages,avatar] = current;
    const button = await action.boundingBox();
    assert.ok(clock.x + clock.width <= discover.x && discover.x + discover.width <= messages.x,'Discover and Messages fit beside the clock at '+width);
    assert.ok(button.y >= avatar.y + avatar.height && Math.abs(button.x + button.width - avatar.x - avatar.width) < 1,'button belongs directly below the avatar at '+width);
  }
  await context.setOffline(true);
  await page.bringToFront();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await action.click();
  const applying = page.getByRole('button',{name:'Updating…',exact:true});
  await applying.waitFor();
  assert.equal(await applying.isDisabled(),true);
  const icon = applying.locator('svg');
  const motion = await icon.evaluate(node => ({name:getComputedStyle(node).animationName,transform:getComputedStyle(node).transform}));
  assert.equal(motion.name,'bank-app-update-spin');
  await page.waitForFunction(before => {
    const icon = document.querySelector('.bank-app-update[aria-busy="true"] svg');
    return icon && getComputedStyle(icon).transform !== before;
  },motion.transform,{timeout:4000});
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await applying.locator('svg').evaluate(icon=>getComputedStyle(icon).animationName),'none');
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting.postMessage({type:'TEST_FINISH_ACTIVATION'}));
  await page.waitForFunction(() => document.title === 'Bank B');
  await page.getByRole('button',{name:'Account settings'}).waitFor();
  assert.equal(page.url(),origin+'/?entry=installed#account');
  assert.equal(await page.evaluate(() => localStorage.getItem('held-test-record')),'retained');
  assert.equal(await page.getByRole('button',{name:'Update app',exact:true}).count(),0);
  await other.getByRole('button',{name:'Update app',exact:true}).waitFor();
  assert.equal(await other.title(),'Bank A','other open windows stay on their current document');
  assert.equal(await other.evaluate(path => import(path).then(module => module.default),oldDrawer),'held executable','previous lazy executable is still available to an open window');

  await page.getByRole('link',{name:'Discover',exact:true}).click();
  await page.getByRole('heading',{name:'Discover',exact:true}).waitFor();
  await page.close();
  await other.close();
  const reopened = await context.newPage();
  await reopened.goto(origin+'/#account');
  await reopened.getByRole('button',{name:'Account settings'}).waitFor();
  assert.equal(await reopened.title(),'Bank B','a cold offline reopen uses the activated shell');
  assert.equal(await reopened.evaluate(() => localStorage.getItem('held-test-record')),'retained');
  console.log('PWA update preserved layout, offline reopen, route, stored state, and the other open window.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
