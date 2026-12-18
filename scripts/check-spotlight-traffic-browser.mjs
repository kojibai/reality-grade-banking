import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, resolve} from 'node:path';
import {chromium} from 'playwright';

const directory = resolve('dist');
const report = 'https://receiz.com/api/profile/analytics/track';
const sample = request => request.url() === report && request.postDataJSON()?.meta?.spotlightVenueInView === true;
let redundant = 0;
const received = [];
const mimeTypes = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png'};
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = resolve(directory, '.' + (url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname));
    if (!path.startsWith(directory + '/')) return response.writeHead(404).end();
    const bytes = await readFile(path);
    response.writeHead(200, {'content-type': mimeTypes[extname(path)] ?? 'application/octet-stream'}).end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const entry = JSON.parse(await readFile(resolve(directory, '.vite/manifest.json'), 'utf8'))['discover/index.html'].file;
let browser;
try {
  browser = await chromium.launch({headless: true, ...(process.env.BANK_BROWSER_EXECUTABLE
    ? {executablePath: process.env.BANK_BROWSER_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  const page = await context.newPage();
  await page.route('**/*', route => {
    const {origin: site, pathname} = new URL(route.request().url());
    // The venue bit rides on an existing Original impression. Capture it
    // locally, and fail if the removed standalone request returns.
    if (pathname === '/api/bank/spotlight/in-view') redundant++;
    if (route.request().url() === report) {
      received.push(route.request());
      return route.fulfill({status: 204});
    }
    if (site !== origin || pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
  let releaseEntry;
  const gate = new Promise(resolve => { releaseEntry = resolve; });
  await page.route('**/' + entry, async route => { await gate; await route.continue(); });
  await page.goto(origin + '/discover/', {waitUntil: 'commit'});
  await page.locator('.discover-gallery .discover-work').first().waitFor({state: 'visible'});
  assert.equal(received.length, 0, 'held Discover must paint with the runtime and APIs blocked');
  await page.evaluate(() => { window.heldSpotlightCard = document.querySelector('.discover-gallery .discover-work'); });
  const firstImpression = page.waitForRequest(request => request.url() === report);
  const seen = page.waitForRequest(sample);
  const acknowledged = page.waitForResponse(response => sample(response.request()));
  releaseEntry();
  await firstImpression;
  // Move beyond the initial group. Held cards can have already recorded
  // an ordinary impression during hydration and cannot be counted twice.
  await page.locator('.discover-gallery .discover-work').nth(5).evaluate(el => el.scrollIntoView({block:'center'}));
  const [request, response] = await Promise.all([seen, acknowledged]);
  assert.equal(request.method(), 'POST');
  assert.equal(response.status(), 204);
  const payload = request.postDataJSON();
  assert.equal(payload.event, 'original_impression');
  assert.equal(payload.source, 'bankeiz_discover');
  assert.ok(payload.receizId);
  const headers = await request.allHeaders();
  assert.equal(headers.cookie, undefined);
  assert.equal(headers.authorization, undefined);
  assert.equal(headers.referer, origin + '/');
  assert.equal(await page.evaluate(() => window.heldSpotlightCard === document.querySelector('.discover-gallery .discover-work')), true);
  await page.locator('.discover-gallery .discover-work').nth(9).scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_150);
  assert.equal(redundant, 0, 'no separate Spotlight request');
  assert.equal(received.filter(r => r.postDataJSON().receizId === payload.receizId && r.postDataJSON().event === payload.event).length, 1);
  assert.equal(received.filter(sample).length, 1, 'one audience sample per document even as more eligible cards enter view');
  await context.close();
  console.log('Verified compiled Discover first paint and one post-paint, credentialless Spotlight sample on the existing impression.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
