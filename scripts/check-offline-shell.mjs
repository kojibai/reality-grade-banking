import {androidDownloadPath,androidReleaseManifestPath} from '../src/content/android-download.mjs';
import {decodeNavigationEnvelope} from './navigation-envelope.mjs';
import {publicRouteAliases} from '../src/content/public-routes.mjs';
import assert from 'node:assert/strict';
import { readFile,readdir } from 'node:fs/promises';
import { createHash,webcrypto } from 'node:crypto';
import { runInNewContext } from 'node:vm';
const manifest = JSON.parse(await readFile('dist/offline-build.json', 'utf8'));
assert.equal(manifest.schema, 'bankeiz.offline-build.v1');
assert.match(manifest.version, /^[a-f0-9]{24}$/);
assert.match(manifest.publicRenderBuild, /^[a-f0-9]{64}$/);
const sw = await readFile('dist/sw.js', 'utf8');
assert.ok(sw.includes("const PUBLIC_RENDER_BUILD = '"+manifest.publicRenderBuild+"'"),'Worker and offline closure must bind the actual same renderer.');
assert.equal(manifest.publicRenderBuild,JSON.parse(await readFile('server/profile-runtime/public-market-render-build.json','utf8')).sha256);
const generated=await readdir('dist/assets');
assert.ok(Array.isArray(manifest.runtimeAssets),'The runtime archive needs the complete generated operand inventory.');
assert.deepEqual(manifest.runtimeAssets.map(entry=>entry.url).sort(),generated.map(name=>'/assets/'+name).sort(),'Runtime archival cannot omit a generated worker or lazy file.');
const rendererFiles=new Map(JSON.parse(await readFile('server/profile-runtime/public-market-render-build.json','utf8')).files.map(entry=>[entry.path,entry]));
for(const entry of manifest.runtimeAssets){
 const bytes=await readFile('dist'+entry.url);
 assert.equal(bytes.length,entry.bytes,entry.url);assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256,entry.url);
 const fingerprint=rendererFiles.get('dist'+entry.url);assert.equal(fingerprint?.sha256,entry.sha256,'Renderer fingerprint must bind '+entry.url);assert.equal(fingerprint?.bytes,entry.bytes,entry.url);
}
const shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1]);
assert.deepEqual(shell, manifest.resources.map(entry => entry.url));
assert.equal(new Set(shell).size, shell.length);
assert.ok(!/clients\.claim\s*\(|indexedDB|localStorage/.test(sw), 'The worker must preserve uncontrolled windows and private storage.');
assert.equal([...sw.matchAll(/skipWaiting\s*\(/g)].length,1,'Only the explicit update handler may request early activation.');

const checkOrigin = 'https://bankeiz.com';
const workerHandlers = new Map();
const cache = {match: async () => undefined, put: async () => {}};
const publicPaths = new Set(shell);
let earlyActivations = 0;
runInNewContext(sw, {
  URL, Request, Response, crypto: webcrypto,
  caches: {open: async () => cache, keys: async () => [], delete: async () => {}},
  fetch: async request => {
    const url = new URL(request.url);
    assert.equal(url.origin,checkOrigin);
    assert.ok(publicPaths.has(url.pathname+url.search),'Install may fetch only its exact public closure.');
    const file = 'dist'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
    return new Response(await readFile(file));
  },
  self: {
    location: {origin:checkOrigin},
    addEventListener: (name, action) => workerHandlers.set(name,action),
    skipWaiting: async () => { earlyActivations++; },
  },
});
async function workerEvent(name, fields = {}) {
  const work = [];
  workerHandlers.get(name)({...fields, waitUntil: result => work.push(result)});
  await Promise.all(work);
}
await workerEvent('install');
await workerEvent('activate');
for (const [url, data] of [
  [checkOrigin+'/', {type:'UNRELATED', version:1}],
  [checkOrigin+'/', {type:'BANK_APPLY_UPDATE', version:2}],
  [checkOrigin+'/discover/', {type:'BANK_APPLY_UPDATE', version:1}],
  ['https://unrelated.invalid/', {type:'BANK_APPLY_UPDATE', version:1}],
]) await workerEvent('message',{source:{url},data});
assert.equal(earlyActivations,0,'Setup, ordinary activation and unrelated events must preserve the current client lifetime.');
await workerEvent('message',{source:{url:checkOrigin+'/#account'},data:{type:'BANK_APPLY_UPDATE',version:1}});
assert.equal(earlyActivations,1,'A settled Bank window may request the already installed successor.');
assert.ok(!shell.some(url => url.startsWith('/api/') || /source\//.test(url) || /\.map$/.test(url)), 'Never precache private APIs, general source downloads or source-map URLs refused by the host.');
for (const url of ['/index.html', '/native/asset-publication.v129.mjs', '/native/offline-notes.v129.mjs', '/native/receiver-verifier.v129.mjs', '/creator-circle/creator-tools.webp', '/notes/banknote-engraving.webp', '/notes/denomination-engraving.png', '/notes/fonts/Cinzel.ttf', '/zk/document-seal.wasm', '/zk/document-seal.zkey', '/zk/kai-sigil.wasm', '/zk/kai-sigil.zkey', '/learn/', '/learn/receiz-id/', '/legal/']) assert.ok(shell.includes(url), `Required offline resource missing: ${url}`);
assert.ok(shell.some(url => url.includes('qr-decoder')), 'The lazy camera decoder must also be available offline.');
assert.ok(shell.includes('/snarkjs.min.js'),'The canonical proof browser verifier must be available at its SDK default URL offline.');
assert.ok(shell.includes('/verify/'), 'The public account-proof reader must be available offline after installation.');
assert.ok(shell.includes('/ledger/index.html'), 'Public Ledger has a complete retained physical offline read entry.');
assert.equal(manifest.pages['/ledger/'], '/ledger/index.html', 'Public Ledger links reopen their own immutable entry offline.');
assert.ok(shell.includes('/explore/index.html'),'Public explorer has a retained physical read-only entry.');
for(const path of ['/explore','/explore/','/explorer','/explorer/'])assert.equal(manifest.pages[path],'/explore/index.html','Explorer aliases reopen the same physical entry offline.');
for(const path of ['explore','ledger','feed','discover']){assert.ok(shell.includes('/'+path+'/index.html'));assert.ok(!shell.includes('/'+path+'/'),'Mutable canonical public documents cannot be immutable installer resources.');}
assert.ok(!shell.some(url=>url===androidReleaseManifestPath||/\.apk(?:\?|$)/i.test(url)),'The APK and its release manifest must stay outside the PWA install cache.');
assert.ok(shell.includes('/learn/guide-directory.js'),'All guides search is part of the retained public runtime.');
for(const [alias,path] of Object.entries(publicRouteAliases)){
 const retained=path==='/learn/reality-grade-banking/'?path:'/learn/';
 for(const route of [alias,alias.slice(0,-1),path,path.slice(0,-1)])assert.equal(manifest.pages[route],retained,'Public aliases reopen their established retained document offline');
}
for (const entry of manifest.resources) {
  const url = new URL(entry.url, 'https://bankeiz.com');
  assert.equal(url.origin, 'https://bankeiz.com');
  const bytes = await readFile('dist' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  assert.equal(bytes.length, entry.bytes, entry.url);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, entry.url);
}
const index = await readFile('dist/index.html', 'utf8');
for (const match of index.matchAll(/<link rel="apple-touch-startup-image" href="([^"]+)"/g)) assert.ok(shell.includes(match[1]), `Missing offline launch image ${match[1]}`);
const navigation = decodeNavigationEnvelope(index.match(/<script id="receiz-navigation" type="application\/json">([\s\S]*?)<\/script>/)[1]).navigation;
for (const path of Object.keys(navigation.pages)) {
  if(path==='/conformance/') {assert.ok(!shell.includes(path),'The on-demand conformance console stays outside the bank install cache');continue;}
  if(path===androidDownloadPath){
    assert.ok(!manifest.pages[path]&&!manifest.pages[path.slice(0,-1)]&&!shell.includes(path),'The Android download page stays available on demand');
    continue;
  }
  assert.ok(manifest.pages[path]&&shell.includes(manifest.pages[path]), `Missing retained offline public route ${path}`);
}
console.log(`Verified complete offline build ${manifest.version}: ${shell.length} exact public resources, final public routes, lazy decoder and safe waiting updates.`);

assert.equal(manifest.pages['/receipt/'], '/receipt/', 'Receipt links must reopen offline using their retained read-only entry.');

for(const [name,expected]of Object.entries(JSON.parse(await readFile('dist/proof-verifier/v129/build.json','utf8')).files)){
 const url='/proof-verifier/v129/'+name+(name==='verifier.js.map'?'.bin':'');
 const actual=manifest.resources.find(entry=>entry.url===url);
 assert.ok(actual,'Offline proof kit incomplete: '+name);
 assert.equal(actual.sha256,expected.sha256,'Offline proof source bytes changed: '+name);
 assert.equal(actual.bytes,expected.bytes,'Offline proof source size changed: '+name);
}

assert.ok(shell.includes('/pay/checkout.html'),'The static checkout document participates in exact build caching, without request parameters or payment responses.');
assert.equal(manifest.pages['/pay/checkout.html'],'/pay/checkout.html');

assert.equal(manifest.pages['/moments/'],'/learn/','Moments reuses the retained public shell offline.');
for(const path of ['/learn/moments.js','/learn/moments-model.mjs'])assert.ok(shell.includes(path),'The Moments presentation is available offline.');

assert.ok(shell.includes('/discover/index.html'),'Discovery has its own source-bound physical offline document.');for(const path of ['/discover','/discover/'])assert.equal(manifest.pages[path],'/discover/index.html');
