import {androidDownloadPath} from '../src/content/android-download.mjs';
import {standaloneMarketingEntryPaths} from './direct-marketing-entry.mjs';
import {decodeNavigationEnvelope} from './navigation-envelope.mjs';
import {bookingGuidePage} from '../src/content/booking-guide.mjs';
import {emailGuidePage} from '../src/content/email-guide.mjs';
import {matterPage} from '../src/content/digital-matter.mjs';
import {publicIllustrations} from '../src/content/public-imagery.mjs';
import {momentsPage} from '../src/content/personal-moments.mjs';
import {meetingPage} from '../src/content/meeting-page.mjs';
import {bankingPage} from '../src/content/banking-walkthrough.mjs';
import {portabilityPages} from '../src/content/portability-pages.mjs';
import {economyPages} from '../src/content/existing-economy.mjs';
import {standardPages} from '../src/content/standard-pages.mjs';
import {outcomePages} from '../src/content/outcome-pages.mjs';
import institutionLogos from '../src/content/institution-logos.json' with {type:'json'};
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {publicRouteAliases,canonicalPublicPath} from '../src/content/public-routes.mjs';
import {governanceGuide} from '../src/content/governance-guide.mjs';
import {agenticFinancePage} from '../src/content/agentic-finance.mjs';
import {intelligenceGuides} from '../src/content/intelligence-guides.mjs';
import {learningPages,learningPath,assetCategories} from '../src/content/learning-pages.mjs';
import {togetherPages} from '../src/content/together.mjs';
import {twinSalesPages} from '../src/content/twin-pages.mjs';
import {cooperativePages} from '../src/content/cooperatives.mjs';
import {businessFitPages,directoryPage} from '../src/content/business-fits.mjs';
import {proposalPages} from '../src/content/proposal-pages.mjs';
import {agreementPages} from '../src/content/agreement-pages.mjs';
import {clientWorkProductPages} from '../src/content/client-work-product-pages.mjs';
import {generatedRuntimeAssets} from './generated-runtime-assets.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fixedResources = [
  ...publicIllustrations.flatMap(image=>[image.src,...[384,640].map(width=>image.src.replace('.webp',`-${width}.webp`))]),
  '/native/invoice-source.v129.mjs', '/native/invoice-source.v129.manifest.json',
  '/neuron.png', '/native/asset-publication.v129.mjs',
  '/native/vault.v1.mjs', '/native/vault.v1.manifest.json',
  '/snarkjs.min.js',
  '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png',
  '/zk/document-seal.wasm', '/zk/document-seal.zkey', '/zk/kai-sigil.wasm', '/zk/kai-sigil.zkey',
  '/native/offline-notes.v129.mjs', '/native/receiver-verifier.v129.mjs',
  '/native/offline-notes.v129.manifest.json', '/native/receiver-verifier.v129.manifest.json',
  '/native/identity-artwork.v129.mjs', '/native/identity-artwork.v129.manifest.json',
  '/creator-circle/creator-tools.webp', '/notes/banknote-engraving.webp', '/notes/denomination-engraving.png',
  '/notes/reserve-note-masthead.png', '/notes/settlement-note-masthead.png', '/notes/settlement-reserve-note-masthead.png', '/notes/fonts/Cinzel.ttf',
  '/art/meeting-maya.webp', '/learn/meet.js',
  '/art/create-original-frame.webp', '/art/create-original-frame-320.webp', '/art/create-sound-trace.webp',
  '/learn/proof-glass.webp', '/learn/reserve-note.webp', '/learn/settlement-note.webp',
  '/art/ledger-memory-crystal-v3.png',
  '/discover/navigation.json', '/receiz-public-market.json', '/receiz-public-capitalization.json', '/receiz-public-sports.json', '/receiz-public-chart-history.json', '/receiz-public-ledger.json.gz.bin',
];

// Run after public/notice generation: their final HTML and embedded navigation
// payloads are part of the same executable build, rather than fetched later.
export async function buildOfflineShell(directory = 'dist', { fixed = fixedResources, renderBuildFile = new URL('../server/profile-runtime/public-market-render-build.json',import.meta.url) } = {}) {
  const root = resolve(directory), urls = new Set(['/index.html', ...fixed]);
  const renderBuild = JSON.parse(await readFile(renderBuildFile,'utf8'));
  if(renderBuild?.schema!=='bank.public-market.render-build.v1'||!/^[a-f0-9]{64}$/.test(renderBuild.sha256??''))throw Error('OFFLINE_PUBLIC_RENDER_BUILD_REQUIRED');
  const publicRenderBuild=renderBuild.sha256;
  // Immutable installation URLs stay physical when canonical public URLs
  // advance to accepted prepared material between deployments.
  const physical=path=>['/explore/','/ledger/','/feed/','/discover/'].includes(path)?path+'index.html':path;
  // This self-contained verifier, corresponding source and local entry points
  // also form the independently downloadable offline evidence kit.
  for(const name of await readdir(resolve(root,'proof-verifier/v129')))if(!name.endsWith('.map'))urls.add('/proof-verifier/v129/'+name);
  const manifest = JSON.parse(await readFile(resolve(root, '.vite/manifest.json'), 'utf8')), visited = new Set();
  function visit(key) {
    if (visited.has(key)) return; visited.add(key);
    const entry = manifest[key]; if (!entry) throw Error(`OFFLINE_ENTRY_MISSING:${key}`);
    for (const path of [entry.file, ...(entry.css ?? []), ...(entry.assets ?? [])]) urls.add('/' + path);
    for (const dependency of [...entry.imports ?? [], ...entry.dynamicImports ?? []]) visit(dependency);
  }
  visit('index.html');
  if(manifest['vote/index.html']){visit('vote/index.html');urls.add('/vote/index.html');}
  if(manifest['vote/record.html']){visit('vote/record.html');urls.add('/vote/record.html');}
  if(manifest['drive/index.html']){visit('drive/index.html');urls.add('/drive/index.html');urls.add('/drive-assets/preview.html');urls.add('/drive-assets/studio.webp');urls.add('/drive-assets/personal.webp');
    const native=await readFile(resolve(root,'drive-assets/native.mjs'));
    urls.add('/drive-assets/native.mjs?v='+hash(native).slice(0,16));}
  if(manifest['vault/index.html']){visit('vault/index.html');urls.add('/vault/index.html');}
  if(manifest['pay/checkout.html']){visit('pay/checkout.html');urls.add('/pay/checkout.html');}
  if(manifest['pay/shop.html']){visit('pay/shop.html');urls.add('/pay/shop.html');}
  if(manifest['invoice/view.html']){visit('invoice/view.html');urls.add('/invoice/view.html');}
  if (manifest['verify/index.html']) { visit('verify/index.html'); urls.add('/verify/'); }
  if (manifest['receipt/index.html']) {visit('receipt/index.html');urls.add('/receipt/');}
  if (manifest['ledger/index.html']) {visit('ledger/index.html');urls.add('/ledger/index.html');}
  if (manifest['explore/index.html']) {visit('explore/index.html');urls.add('/explore/index.html');}
  if (manifest['feed/index.html']) {visit('feed/index.html');urls.add('/feed/index.html');}
  if (manifest['discover/index.html']) {visit('discover/index.html');urls.add('/discover/index.html');}
  // Archive every generated operand without broadening the Bank installation.
  // These supported workers are emitted outside Vite's manifest graph.
  const runtimeAssets=await generatedRuntimeAssets(root);
  for(const row of runtimeAssets)if(/^\/assets\/(?:composite-wallet-|browser-wallet-archive-|public-network-)?worker-[\w-]+\.js$/.test(row.url))urls.add(row.url);
  // The public calculator is emitted separately from Vite's app manifest.
  // Retain every lazy module so its verifier/replay also opens offline.
  for (const name of await readdir(resolve(root, 'learn'))) if (/^value-explainer-(?:main|chunk)-[A-Za-z0-9]+\.js$/.test(name)) urls.add('/learn/' + name);
  // The public sample hydrates its carried HTML; retain its pure file exporters
  // too, so an installed guide never needs account or Source startup to edit.
  for (const name of await readdir(resolve(root, 'learn'))) if (/^client-work-(?:demo\.js|chunk-[A-Za-z0-9]+\.js|file-[A-Za-z0-9]+\.mjs)$/.test(name)) urls.add('/learn/' + name);
  const index = await readFile(resolve(root, 'index.html'), 'utf8');
  // Retain the exact launch artwork referenced by this document for cold PWA
  // opens after installation. These are public assets, never custody evidence.
  for (const match of index.matchAll(/<link rel="apple-touch-startup-image" href="(\/launch\/[\w-]+\.png)"/g)) urls.add(match[1]);
  const navigation = decodeNavigationEnvelope(index.match(/<script id="receiz-navigation" type="application\/json">([\s\S]*?)<\/script>/)?.[1] ?? 'null').navigation;
  if (!navigation?.pages) throw Error('OFFLINE_FINAL_NAVIGATION_REQUIRED');
  urls.add('/learn/contact.js');
  const pages = { '/': '/index.html', '/index.html': '/index.html', '/receipt/':'/index.html' };
  if(manifest['vote/index.html'])for(const path of ['/vote','/vote/','/vote/index.html'])pages[path]='/vote/index.html';
  if(manifest['vote/record.html'])pages['/vote/record.html']='/vote/record.html';
  if(manifest['drive/index.html'])for(const path of ['/drive','/drive/','/drive/index.html'])pages[path]='/drive/index.html';
  if(manifest['vault/index.html'])pages['/vault/index.html']='/vault/index.html';
  if(manifest['pay/checkout.html'])pages['/pay/checkout.html']='/pay/checkout.html';
  if(manifest['invoice/view.html'])for(const path of ['/invoice/view/','/invoice/view','/invoice/view.html'])pages[path]='/invoice/view.html';
  if (manifest['verify/index.html']) { pages['/verify/'] = '/verify/'; pages['/verify'] = '/verify/'; }
  if (manifest['receipt/index.html']) pages['/receipt/']='/receipt/';
  if (manifest['ledger/index.html']) {pages['/ledger/']='/ledger/index.html';pages['/ledger']='/ledger/index.html';}
  if (manifest['feed/index.html'])for(const path of ['/feed','/feed/'])pages[path]='/feed/index.html';
  if (manifest['discover/index.html'])for(const path of ['/discover','/discover/'])pages[path]='/discover/index.html';
  if (manifest['explore/index.html'])for(const path of ['/explore','/explore/','/explorer','/explorer/'])pages[path]='/explore/index.html';
  for (const path of Object.keys(navigation.pages)) {
    // Conformance remains an on-demand console, outside the bank installation
    // cache. Its retained online navigation does not add verifier work at boot.
    if (path === '/conformance/' || path === androidDownloadPath) continue;
    // Vote already owns its exact installed document and runtime above.
    if (path === '/vote/' && pages[path]) continue;
    const canonicalPath=canonicalPublicPath(path),cooperative=canonicalPath===bankingPage.path||canonicalPath==='/agent/'||[...portabilityPages,...economyPages,...cooperativePages,...togetherPages,...twinSalesPages].some(page=>page.path===canonicalPath);
    if(canonicalPath===agenticFinancePage.path||canonicalPath==='/agent/') {
      for(const asset of ['agentic-finance.js','charged-artwork.js','cooperatives.js','cooperative-twin.js','product-walkthrough.js'])urls.add('/learn/'+asset);
    }
    if(canonicalPath===agenticFinancePage.path)urls.add('/learn/agentic-finance-orbit-600.webp');
    if(canonicalPath==='/agent/')urls.add('/learn/twin-intelligence/finance-brain-600.webp');
    const relationshipGuide=[...proposalPages,...agreementPages,...clientWorkProductPages].some(page=>page.path===canonicalPath);
    if(relationshipGuide){urls.add('/learn/cooperatives.js');urls.add('/learn/cooperative-twin.js');}
    if(relationshipGuide&&canonicalPath!=='/sign-agreements/'){urls.add('/learn/product-walkthrough.js');urls.add('/learn/proposal-example.pdf');}
    if(cooperative){urls.add('/learn/cooperatives.js');urls.add('/learn/cooperative-twin.js');}
    if(cooperative||canonicalPath==='/business/'||businessFitPages.some(page=>page.path===canonicalPath)||canonicalPath==='/vaults/')urls.add('/learn/product-walkthrough.js');
    if(economyPages.some(page=>page.path===canonicalPath)||canonicalPath==='/coops/'){urls.add('/learn/economy.js');urls.add('/learn/economy-model.mjs');}
    if(canonicalPath===momentsPage.path){urls.add('/learn/moments.js');urls.add('/learn/moments-model.mjs');}
    if(canonicalPath===bookingGuidePage.path)urls.add('/learn/book.js');
    if(canonicalPath===emailGuidePage.path)urls.add('/learn/email.js');
    if(canonicalPath==='/pay/')urls.add('/learn/pay.js');
    if(canonicalPath==='/accept/'){urls.add('/learn/accept-money.js');urls.add('/learn/accept-money-model.js');}
    if(canonicalPath==='/build/'){urls.add('/learn/independent-bank.js');urls.add('/learn/independent-bank-model.js');urls.add('/learn/accept-money-model.js');}
    if(['/receiving/','/invitation/'].includes(canonicalPath))urls.add('/learn/receiving.js');
    if(path==='/learn/guides/')urls.add('/learn/guide-directory.js');
    if(canonicalPath==='/registry/'){
      urls.add('/learn/institution-scorecard.js');
      for(const {src} of Object.values(institutionLogos)){
        if(src!=='/icon.svg'&&!/^\/institution-logos\/[a-z0-9-]+\.png$/.test(src??''))throw Error('INSTITUTION_LOGO_PATH_INVALID');
        urls.add(src);
      }
    }
    if(canonicalPath===matterPage.path){urls.add('/learn/matter.js');urls.add('/learn/product-walkthrough.js');}
    const intelligenceGuide=intelligenceGuides.find(page=>page.path===canonicalPath);
    if(intelligenceGuide)urls.add(intelligenceGuide.artwork.replace('.webp','-600.webp'));
    if(canonicalPath==='/business/client-management/')urls.add('/learn/twin-intelligence/client-management-600.webp');
    if(canonicalPath==='/your-twin/')urls.add('/learn/twin-intelligence/twin-brain-600.webp');
    const knownGuide=!!intelligenceGuide||[agenticFinancePage.path,governanceGuide.path,'/invitation/','/registry/','/build/','/accept/','/pay/',bookingGuidePage.path,emailGuidePage.path,matterPage.path].includes(canonicalPath)||canonicalPath===momentsPage.path||canonicalPath===meetingPage.path||standardPages.some(page=>page.path===canonicalPath)||outcomePages.some(page=>page.path===canonicalPath)||['/merchant/','/protect/','/vaults/','/id/','/guide/','/creators/'].includes(canonicalPath)||cooperative||path==='/business/'||canonicalPath===directoryPage.path||businessFitPages.some(page=>page.path===path)||path==='/learn/guides/'||learningPages.some(page=>learningPath(page)===path),category=assetCategories.some(item=>item.path===path);
    if(canonicalPath===directoryPage.path)urls.add('/learn/business-fit.js');
    const standaloneGuide=standaloneMarketingEntryPaths.includes(canonicalPath);
    if (!standaloneGuide && !/^\/learn\/(?:[a-z0-9-]+\/)?$/.test(path) && !['/legal/','/schemas/','/discover/','/feed/','/explore/','/ledger/','/analytics/','/verify/','/receipt/'].includes(path)&&!knownGuide&&!relationshipGuide&&!category) throw Error('OFFLINE_PUBLIC_ROUTE_INVALID:'+path);
    // Each retained document already carries the complete public catalog.
    // New routes reuse an existing shell instead of installing dozens of
    // identical copies of that catalog and all its embedded workspace CSS.
    const originalGuide=['/learn/receiz-id/','/learn/proof-objects/','/learn/reserve-and-settlement/'].includes(path);
    const retained=physical((category||path==='/market-cap/')?'/explore/':(knownGuide||relationshipGuide)&&!originalGuide?'/learn/':path);
    urls.add(retained); pages[path] = retained; if (path !== '/') pages[path.slice(0, -1)] = retained;
  }
  if(pages['/creators/']){
    for(const path of ['/circle','/circle/','/creator-circle','/creator-circle/'])pages[path]=pages['/creators/'];
    urls.add('/films/bankeiz-earn-from-originals.webp');
  }
  for(const [alias,path] of Object.entries(publicRouteAliases)){
    const retained=pages[path];if(!retained)continue;pages[alias]=retained;pages[alias.slice(0,-1)]=retained;
  }
  for (const path of ['/index.html', ...Object.keys(navigation.pages)]) {
    if (path === androidDownloadPath) continue;
    const html = await readFile(resolve(root, path.slice(1) + (path.endsWith('/') ? 'index.html' : '')), 'utf8');
    if(html.includes('data-bank-tour')) {
      urls.add('/learn/bank-tour.js');
      urls.add('/learn/film-routes.js');
      urls.add('/learn/film-feed.js');
      urls.add('/creator-circle/circle.js');
      urls.add('/creator-circle/examples.js');
      urls.add('/creator-circle/poster.webp');
      urls.add('/creator-circle/creator-kit.pdf');
      urls.add('/bankeiz-tour/chapters.json');
      urls.add('/films/bankeiz-learn.webp');
    }
    if(html.includes('data-af-charge'))urls.add('/learn/charged-artwork.js');
    if(html.includes('data-footer-navigation'))urls.add('/learn/footer-navigation.js');
    for (const match of html.matchAll(/(?:href|src)="(\/(?:learn\/)[^"<>]+)"/g)) {
      const url = new URL(match[1], 'https://bankeiz.com');
      if (/\.(css|js|webp|png|svg)$/.test(url.pathname)) urls.add(url.pathname + url.search);
    }
  }
  if([...urls].some(url=>new URL(url,'https://bankeiz.com').pathname==='/learn/originals-qualification.js')){
    const name='/learn/originals-qualification.modules.json',modules=JSON.parse(await readFile(resolve(root,name.slice(1)),'utf8'));
    const modulePath=/^\/learn\/originals-qualification-(?:main|chunk)-[A-Za-z0-9]+\.js$/;
    if(modules?.version!==1||!/^\/learn\/originals-qualification-main-[A-Za-z0-9]+\.js$/.test(modules.entry??'')||!Array.isArray(modules.resources)||!modules.resources.length||modules.resources.length>256||new Set(modules.resources.map(row=>row.url)).size!==modules.resources.length||!modules.resources.some(row=>row.url===modules.entry))throw Error('OFFLINE_PUBLIC_MODULE_MISMATCH');
    for(const row of modules.resources){
      if(!modulePath.test(row.url??'')||!/^[a-f0-9]{64}$/.test(row.sha256??'')||!Number.isSafeInteger(row.bytes)||row.bytes<1)throw Error('OFFLINE_PUBLIC_MODULE_MISMATCH');
      const bytes=await readFile(resolve(root,row.url.slice(1)));if(bytes.length!==row.bytes||hash(bytes)!==row.sha256)throw Error('OFFLINE_PUBLIC_MODULE_MISMATCH');urls.add(row.url);
    }
    urls.add(name);
  }
  const resources = [];
  for (const url of [...urls].sort()) {
    const path = new URL(url, 'https://bankeiz.com').pathname;
    const bytes = await readFile(resolve(root, path.slice(1) + (path.endsWith('/') ? 'index.html' : '')));
    resources.push({ url, sha256: hash(bytes), bytes: bytes.length });
  }
  const template = await readFile(new URL('../src/pwa/sw.template.js', import.meta.url), 'utf8');
  const version = hash(JSON.stringify({ resources, pages, publicRenderBuild }) + template).slice(0, 24);
  const report = { schema: 'bankeiz.offline-build.v1', version, publicRenderBuild, resources, runtimeAssets, pages };
  const integrity = Object.fromEntries(resources.map(({ url, ...entry }) => [url, entry]));
  const worker = template.replaceAll('__CACHE_VERSION__', version).replace('__SHELL_ASSETS__', JSON.stringify(resources.map(entry => entry.url)))
    .replace('__RESOURCE_HASHES__', JSON.stringify(integrity)).replace('__PAGE_ROUTES__', JSON.stringify(pages)).replaceAll('__PUBLIC_RENDER_BUILD__',publicRenderBuild);
  await writeFile(resolve(root, 'sw.js'), worker); await writeFile(resolve(root, 'offline-build.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildOfflineShell(process.argv[2] ?? 'dist');
  console.log(`Built complete offline cache ${result.version}: ${result.resources.length} public resources, ${(result.resources.reduce((sum, entry) => sum + entry.bytes, 0) / 1024 / 1024).toFixed(1)} MiB. Account storage and APIs are excluded.`);
}
