import {appAppearancePlugin} from './scripts/app-appearance.mjs';
import {governancePreviewPlugin} from './server/governance-preview-plugin';
import {bankMarkSvg} from './branding/bank-mark.mjs';
import {emailGuideDevPlugin} from './scripts/email-guide-dev.mjs';
import {registryPlugin} from './server/registry';
import {matterPageDevPlugin} from './scripts/matter-page-dev.mjs';
import {institutionScorecardDevPlugin} from './scripts/institution-scorecard-dev.mjs';
import {bookingGuideDevPlugin} from './scripts/booking-guide-dev.mjs';
import {paymentGuideDevPlugin} from './scripts/payment-guide-dev.mjs';
import {discoveryPageDevPlugin} from './scripts/discover-page.mjs';
import {feedPageDevPlugin} from './scripts/feed-page.mjs';
import {momentsPageDevPlugin} from './scripts/moments-page-dev.mjs';
import {userGuidePageDevPlugin} from './scripts/user-guide-page-dev.mjs';
import {meetingPageDevPlugin} from './scripts/meeting-page-dev.mjs';
import {acceptMoneyDevPlugin} from './scripts/accept-money-assets.mjs';
import {independentBankDevPlugin} from './scripts/independent-bank-assets.mjs';
import {originalsQualificationDevPlugin} from './scripts/originals-qualification-assets.mjs';
import {handleOriginalsQualification} from './server/originals-qualification';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import {cooperativeConversationPlugin} from './server/cooperative-conversation-plugin';
import {gunzipSync} from 'node:zlib';
import type {LedgerCurrencySource} from './src/receiz/currency-ledger-view';
import type {PublicRecord} from './src/receiz/public-network';
import {createHash} from 'node:crypto';
import { readFileSync,readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { publicMarketPlugin } from './server/public-market';
import { nativeAccountPlugin } from './server/native-account';
import { publicNetworkPlugin } from './server/public-network';
import {publicLedgerProofPlugin} from './server/public-ledger-proof';
import {valueExplainerDevPlugin} from './scripts/value-explainer-assets.mjs';
import { accountProofPublicPlugin } from './server/account-proof-public';
import { openingShellHtml } from './scripts/opening-shell.mjs';
import {publicMetadataPlugin} from './scripts/public-metadata-plugin.mjs';
import {receiptPreviewPlugin} from './server/receipt-preview-plugin';
import {invitationPreviewPlugin} from './server/invitation-preview-plugin';
import {assetPreviewPlugin} from './server/asset-preview-plugin';
import {profilePreviewPlugin} from './server/profile-preview-plugin';
import {bookingPreviewPlugin} from './server/booking-preview-plugin';
import {checkoutPreviewPlugin} from './server/checkout-preview-plugin';
import {publicReadingPlugin} from './server/public-reading-plugin';
import {publicRuntimeExportsPlugin} from './scripts/public-runtime-exports.mjs';

const ledgerSeed=readFileSync('public/receiz-public-ledger.json.gz.bin');
// Complete device caches from before the units repair skip the shipped seed.
// Carry only the matching public transfer fields through that release's last
// Action. Keep the migration bounded as new history arrives.
function legacyTransferTerms(){
  const {records}:{records:PublicRecord[]}=JSON.parse(gunzipSync(ledgerSeed,{maxOutputLength:64*1024*1024}).toString('utf8'));
  const terms:Record<string,LedgerCurrencySource>=Object.create(null);
  for(const row of records){
    if(row.source!=='actions'||row.kind!=='asset.send-ownership'||row.authority!=='public-source-projection'||
       typeof row.details?.seq!=='number'||row.details.seq>60109||!row.details.currency||!row.evidence.entryHash)continue;
    const {sourceId,source,kind,authority,kaiUpulse,pulse,amountUsdCents,evidence}=row;
    terms[row.id]={sourceId,source,kind,authority,kaiUpulse,pulse,amountUsdCents,evidence,details:{assetId:row.details.assetId,currency:row.details.currency}};
  }
  return terms;
}

export default defineConfig({
  define:{
    __BANK_LEDGER_SEED_ID__:JSON.stringify(createHash('sha256').update(ledgerSeed).digest('hex')),
    __BANK_LEGACY_TRANSFER_TERMS__:JSON.stringify(legacyTransferTerms()),
    __BANK_HISTORY_PULSE__:JSON.stringify(JSON.parse(readFileSync('public/receiz-public-share-chart-history.json','utf8')).summary.serverPulse)},
  // Real SDK proof and seal suites use the same bounded worker budget in CI and locally.
  test: { css:{include:[/drive[.]css/]}, maxWorkers:2, globalSetup:['./tests/setup/server-asset-runtime.mjs'], include: ['tests/**/*.test.{ts,tsx}'], environmentOptions: { happyDOM: { settings: { disableIframePageLoading: true } } } },
  plugins: [appAppearancePlugin(),{name:'bankeiz-drive',configureServer(server){server.middlewares.use((req,_res,next)=>{if(req.url?.split('?')[0]==='/drive')req.url=req.url.replace('/drive','/drive/index.html');next()})}},governancePreviewPlugin(),{name:'bankeiz-voting-mark',transformIndexHtml(html){return html.replace('<!-- voting-home-mark -->',bankMarkSvg);}},{name:'bankeiz-observatory-dev-entry',configureServer(server){
    server.middlewares.use((request,_response,next)=>{
      if(/^\/vote\/(?:charters|proposals|ballots|mandates|challenges|ratifications|candidates|closures)\/[a-f0-9]{64}\/?(?:\?|$)/.test(request.url??''))request.url='/vote/record.html';
      if(/^\/vote\/?(?:\?|$)/.test(request.url??''))request.url='/vote/index.html';
      if(/^\/observatory\/?(?:\?|$)/.test(request.url??''))request.url='/ledger/index.html';
      if(/^\/market-cap\/?(?:\?|$)/.test(request.url??''))request.url='/explore/index.html';
      next();
    });
  }},{name:'bankeiz-invoice-route',configureServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&/^\/invoice\/view\/?(?:\?|$)/.test(req.url))req.url='/invoice/view.html';next();});},configurePreviewServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&/^\/invoice\/view\/?(?:\?|$)/.test(req.url))req.url='/invoice/view.html';next();});}},registryPlugin(),institutionScorecardDevPlugin(),publicRuntimeExportsPlugin(),publicReadingPlugin(),discoveryPageDevPlugin(),feedPageDevPlugin(),{name:'bankeiz-meeting-route',configureServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&(/^\/meet\/start\/?(?:\?|$)/.test(req.url)||/^\/meet\/[a-f0-9-]{36}\/[A-Za-z0-9_-]{16,160}\/?(?:\?|$)/i.test(req.url)))req.url='/meet/room.html';next();});},configurePreviewServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&(/^\/meet\/start\/?(?:\?|$)/.test(req.url)||/^\/meet\/[a-f0-9-]{36}\/[A-Za-z0-9_-]{16,160}\/?(?:\?|$)/i.test(req.url)))req.url='/meet/room.html';next();});}},{name:'bankeiz-originals-progress',configureServer(server){server.middlewares.use((req,res,next)=>{if(!req.url?.startsWith('/api/bank/originals-qualification/'))return next();void handleOriginalsQualification(new Request(new URL(req.url,'http://localhost'),{method:req.method})).then(async response=>{res.statusCode=response.status;response.headers.forEach((value,key)=>res.setHeader(key,value));res.end(await response.text());}).catch(next);});}},{name:'bankeiz-share-certificate-route',configureServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&/^\/shares\/[A-Za-z0-9._:%-]{16,600}\/?(?:\?|$)/.test(req.url))req.url='/explore/index.html';next();});},configurePreviewServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&/^\/shares\/[A-Za-z0-9._:%-]{16,600}\/?(?:\?|$)/.test(req.url))req.url='/explore/index.html';next();});}},momentsPageDevPlugin(),userGuidePageDevPlugin(),meetingPageDevPlugin(),bookingGuideDevPlugin(),emailGuideDevPlugin(),paymentGuideDevPlugin(),matterPageDevPlugin(),bookingPreviewPlugin(),{name:'bankeiz-booking-route',configureServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&/^\/book\/[a-z0-9_]{3,24}\/?(?:\?|$)/.test(req.url))req.url='/booking/index.html';next();});},configurePreviewServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&/^\/book\/[a-z0-9_]{3,24}\/?(?:\?|$)/.test(req.url))req.url='/booking/index.html';next();});}},cooperativeConversationPlugin(),checkoutPreviewPlugin(),profilePreviewPlugin(),assetPreviewPlugin(),receiptPreviewPlugin(),invitationPreviewPlugin(),publicMetadataPlugin(),{name:'bankeiz-explorer-alias',configureServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&/^\/explorer\/?(?:\?|$)/.test(req.url))req.url=req.url.replace(/^\/explorer\/?/,'/explore/');next();});},configurePreviewServer(server){server.middlewares.use((req,_res,next)=>{if(req.url&&/^\/explorer\/?(?:\?|$)/.test(req.url))req.url=req.url.replace(/^\/explorer\/?/,'/explore/');next();});}},{name:'bankeiz-opening-shell', async transformIndexHtml(html, context) {
    if (!context.server || !['/', '/index.html'].includes(context.path)) return html;
    const { AccountOpening } = await context.server.ssrLoadModule('/src/features/identity/AccountOpening.tsx');
    return openingShellHtml(html, AccountOpening);
  }}, {name:'bankeiz-opaque-ledger-seed',configureServer(server){server.middlewares.use((req,_res,next)=>{if(req.url==='/receiz-public-ledger.json.gz')req.url='/receiz-public-ledger.json.gz.bin';next();});},configurePreviewServer(server){server.middlewares.use((req,_res,next)=>{if(req.url==='/receiz-public-ledger.json.gz')req.url='/receiz-public-ledger.json.gz.bin';next();});}},react(), acceptMoneyDevPlugin(), independentBankDevPlugin(), originalsQualificationDevPlugin(), valueExplainerDevPlugin(), publicLedgerProofPlugin(), publicMarketPlugin(), publicNetworkPlugin(), nativeAccountPlugin(), accountProofPublicPlugin(), {
    name: 'receiz-receiver-build-provenance',
    resolveId(id) { if (id === 'virtual:receiz-receiver-build') return '\0receiz-receiver-build'; },
    load(id) {
      if (id !== '\0receiz-receiver-build') return;
      const { version, moduleSha256, sourceCommit } = JSON.parse(readFileSync(new URL('./public/native/receiver-verifier.v129.manifest.json', import.meta.url), 'utf8'));
      return `export default ${JSON.stringify({ version, moduleSha256, sourceCommit })};`;
    },
  }, {
    name:'receiz-conformance-suite-identity',
    resolveId(id){if(id==='virtual:receiz-conformance-suite-build')return '\0receiz-conformance-suite-build';},
    load(id){
      if(id!=='\0receiz-conformance-suite-build')return;
      const paths=['src/receiz/note-funding.ts','src/receiz/native-asset-backing.ts','src/receiz/native-asset-components.ts','institution/receiver-profile.json','institution/conformance-protocol.json','institution/receiving-standard.md','docs/note-continuity-standard.md','docs/connected-notes-v129.md'];
      for(const dir of ['src/conformance/','docs/conformance/'])for(const entry of readdirSync(new URL(dir,import.meta.url),{withFileTypes:true}))if(entry.isFile()&&(dir.startsWith('src')?/\.(?:ts|tsx|css|json)$/:/\.md$/).test(entry.name))paths.push(dir+entry.name);
      const sha=(source:Buffer|string)=>createHash('sha256').update(source).digest('hex');
      const inputs=paths.sort().map(path=>{const url=new URL(path,import.meta.url);this.addWatchFile(url.pathname);return {path,sha256:sha(readFileSync(url))};});
      return `export default ${JSON.stringify({method:'sha256-path-content-v1',sourceTreeSha256:sha(JSON.stringify(inputs)),inputCount:inputs.length})};`;
    },
  }],
  server: { port: 5173, strictPort: true },
  build: { manifest: true, rollupOptions: { input: { drive:resolve('drive/index.html'), invoice:resolve('invoice/view.html'), discover:resolve('discover/index.html'), feed:resolve('feed/index.html'), vote:resolve('vote/index.html'),voteRecord:resolve('vote/record.html'), meeting:resolve('meet/room.html'),booking:resolve('booking/index.html'), vault:resolve('vault/index.html'), checkout: resolve('pay/checkout.html'), storefront:resolve('pay/shop.html'), bank: resolve('index.html'), conformance: resolve('conformance/index.html'), verify: resolve('verify/index.html'), receipt:resolve('receipt/index.html'), ledger:resolve('ledger/index.html'),explore:resolve('explore/index.html') }, output: { onlyExplicitManualChunks: true, manualChunks(id) { if (id.includes('/vendor/jsqr/')) return 'qr-decoder'; if(/\/src\/styles\/(?:bottom-nav|bank-dock)\.css$/.test(id))return 'bank-dock'; if (/\/src\/features\/assets\/(?:AssetCreationSheet\.tsx|(?:asset-creation-studio|asset-composer|asset-studio|moment-composer)\.css)$/.test(id)) return 'AssetCreationSheet'; } } }, target: 'es2022', chunkSizeWarningLimit: 1600 },
});
