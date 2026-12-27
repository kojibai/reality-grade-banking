import {filmLinks} from './film-originals.mjs';
import {bankTour} from './bank-tour.mjs';
import {governanceGuide} from '../src/content/governance-guide.mjs';
import {governanceGuideContent} from './governance-guide.mjs';
import {emailGuidePage} from '../src/content/email-guide.mjs';
import {bookingGuidePage} from '../src/content/booking-guide.mjs';
import {institutionScorecardPage} from '../src/content/institution-scorecard-page.mjs';
import {productWalkthrough,agentWorkflowMoment,productMoment,dailyMoneyWalkthrough} from './product-walkthrough.mjs';
import {momentsPage} from '../src/content/personal-moments.mjs';
import {meetingPage} from '../src/content/meeting-page.mjs';
import {bankingPage} from '../src/content/banking-walkthrough.mjs';
import {portabilityPages} from '../src/content/portability-pages.mjs';
import {standardPages} from '../src/content/standard-pages.mjs';
import {outcomePages} from '../src/content/outcome-pages.mjs';
import {bankMarkSvg} from '../branding/bank-mark.mjs';
// Public, static learning surfaces. No account state or application runtime is loaded here.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Fingerprint, Search } from 'lucide-react';
import { branding } from '../branding/profile.mjs';
import {siteFooterHtml} from './site-footer.mjs';
import {learningPages,learningGroups,learningPath,assetCategories} from '../src/content/learning-pages.mjs';
import {learningVisual} from './learning-visuals.mjs';
import {businessFitPages,directoryPage} from '../src/content/business-fits.mjs';
import {twinSalesPages} from '../src/content/twin-pages.mjs';
import {togetherPages} from '../src/content/together.mjs';
import {cooperativePages} from '../src/content/cooperatives.mjs';
import {paymentGuidePage} from '../src/content/payment-guide.mjs';
import {matterPage} from '../src/content/digital-matter.mjs';
import {proposalPages} from '../src/content/proposal-pages.mjs';
import {agreementPages} from '../src/content/agreement-pages.mjs';
import {clientWorkProductPages} from '../src/content/client-work-product-pages.mjs';
import {agenticFinancePage} from '../src/content/agentic-finance.mjs';
import {intelligenceGuides} from '../src/content/intelligence-guides.mjs';
import {intelligencePillars} from './intelligence-pages.mjs';
// Public discovery only. Existing routes and native authorities are unchanged.
const solutionGuides=[
 ...intelligenceGuides,
 {...agenticFinancePage,title:'Agentic finance'},
 governanceGuide,
 ...[...proposalPages,...agreementPages,...clientWorkProductPages].map(page=>({...page,group:'Banking'})),
 {...emailGuidePage,group:'Banking'},
 {...bookingGuidePage,group:'Banking'},
 {...institutionScorecardPage},
 {slug:'accept-the-money',path:'/accept/',group:'Standards',title:'Accept the money',description:'Compare how a payment arrives and how you can verify it. Follow value into its next payment.'},
 {slug:'build-independent-bank',path:'/build/',group:'Standards',title:'Build your own bank',description:'Build an independent bank, wallet or merchant receiver. Follow the proof, receiving requirements and existing SDK.'},
 {...paymentGuidePage,group:'Banking',title:'The payment experience'},
 {...matterPage,group:'Assets'},
 {...momentsPage,group:'Assets',title:'Your moments, your value'},
 ...portabilityPages.map(page=>({...page,group:'Assets',title:page.key==='crypto'?'Crypto holdings':'NFTs & collections'})),
 ...standardPages.map(page=>({...page,group:page.key.startsWith('market')?'Markets':'Standards'})),
 ...outcomePages.map(page=>({...page,group:page.key==='proof'?'Assets':'Banking',title:({agent:'Your agent',fraud:'Payment fraud',recover:'Recover your identity','get-paid':'Get paid. Keep the story.',proof:'Open the proof'})[page.key]})),
 {slug:'identity-continuity',path:'/id/',group:'Banking',title:'Identity continuity',description:'Open Bankeiz with the Receiz identity you already hold. Authentication, recovery and supported history stay connected.'},
 {...meetingPage,group:'Banking',title:'Meetings, connected'},
 {...bankingPage,group:'Banking',title:'See banking in action'},
 ...twinSalesPages.map(page=>({...page,group:'Banking',title:page.key==='your-twin'?'Your Twin':'Business in action',description:page.key==='your-twin'?page.lead:page.description})),
 {slug:'vaults',path:'/vaults/',group:'Banking',title:'Your Vaults',description:'Hold money and originals separately, add optional passkey protection and share their proof.'},
 {slug:'protect-your-value',path:'/protect/',group:'Banking',title:'Protect your value',description:'See how separate Vault authority, optional passkey encryption and public proof protect access.'},
 {slug:'business',path:'/business/',group:'Banking',title:'Business',description:'Run client relationships from one conversation: your Twin, proposals, invoices, agreements, appointments and delivery.'},
 {...directoryPage,group:'Banking'},
 ...businessFitPages.map(page=>({...page,group:'Business by your work',title:page.fit.label,description:[page.fit.headline,...page.fit.benefits.slice(0,2).map(([title])=>title)].join(' ')})),
 ...cooperativePages.map(page=>({...page,group:'Cooperatives'})),
 ...togetherPages.map(page=>({...page,group:'Together'}))
];
const relatedSolutions={
 'deposits':['/deposit/','/money/','/fees/','/crypto/'],
 'markets':['/market/','/market/buy/','/market/sell/'],
 'fractional-ownership':['/market/ownership/'],
 'price-history':['/market/value/'],
 'security':['/fraud/','/proof/','/protect/','/vaults/','/id/'],
 'receiz-id':['/recover/','/vaults/','/protect/','/id/'],
 'proof-objects':['/proof/','/vaults/','/crypto/','/nfts/','/matter/'],'ownership':['/proof/','/vaults/','/nfts/'],
 'get-paid':['/get-paid/','/pay/'],'payment-requests':['/get-paid/','/fraud/'],'payments':['/learn/agentic-finance/'],'receipts':['/proof/','/get-paid/','/learn/agentic-finance/'],
 'physical-assets':['/coops/'],'asset-rights-and-backing':['/cooperatives/infrastructure/'],
 'proof-native-economy':['/coops/','/together/'],'institutions':['/cooperatives/infrastructure/'],
 'messages':['/personalized-intelligence/','/relationship-aware-intelligence/','/learn/agentic-finance/','/agent/','/business/','/fit/','/your-twin/','/action/'],
 'for-businesses':['/business/','/fit/','/your-twin/','/action/'],'for-independent-work':['/fit/'],
 'for-creators':['/fit/','/together/creators/'],'for-communities':['/coops/','/together/communities/'],
 'for-institutions':['/cooperatives/infrastructure/'],'for-public-finance':['/coops/']
};
const brandText = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>';
const down = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v16m-6-6 6 6 6-6"/></svg>';
const fingerprint = renderToStaticMarkup(createElement(Fingerprint, { strokeWidth: 1.1, 'aria-hidden': true }));
const cube = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 9 5v8l-9 5-9-5V8l9-5ZM3 8l9 5 9-5M12 13v8M7.5 5.5l9 5"/></svg>';
const document = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H5v18h14V8l-5-5ZM14 3v5h5M8 12h8M8 16h8"/></svg>';
const money = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15 8.5h-4.5a2 2 0 0 0 0 4H13a2 2 0 0 1 0 4H9M12 6.5v12"/></svg>';
const reserve = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8 9-5 9 5H3ZM3 21h18M5 18V11M10 18V11M14 18V11M19 18V11"/></svg>';
const layers = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>';

export function learnHeader() {
  const base = '/learn/';
  const enter = `<a class="learn-button button-ink header-enter" href="/">Enter bank ${arrow}</a>`;
  return `<a class="skip-link" href="#main">Skip to content</a><header class="learn-header"><div class="learn-shell header-inner"><a class="learn-brand" href="/learn/" aria-label="${brandText(branding.applicationName)} Learn">${bankMarkSvg}</a><nav class="header-nav" aria-label="Learn navigation"><a href="${base}#how-it-works">How it works</a><a href="/standards/">The standard</a><a href="${base}#guides">Guides</a></nav>${enter}</div><div class="reading-progress" aria-hidden="true"></div></header>`;
}

const flowPaths = [
  'M190 72H205C228 72 224 154 284 154',
  'M190 182H284',
  'M190 292H205C228 292 224 210 284 210',
  'M394 154C444 154 438 48 502 48H536',
  'M394 174C448 174 452 130 502 130H536',
  'M394 194C448 194 452 224 502 224H536',
  'M394 212C444 212 438 306 502 306H536'
];
const flow = `<div class="proof-flow" role="img" aria-label="Money, physical assets, and proof objects connect to an inspectable proof. Its admitted ownership can be held, sent, divided, or inspected."><svg class="flow-wires" viewBox="0 0 640 360" aria-hidden="true">${flowPaths.map((d, i) => `<path class="wire" d="${d}"/><circle class="flow-particle particle-${i}" r="2.5" style="offset-path:path('${d}');animation-delay:-${i * 1.7}s"/>`).join('')}<g fill="var(--paper)" stroke="var(--cobalt)" stroke-width="1.5"><circle cx="536" cy="48" r="4"/><circle cx="536" cy="130" r="4"/><circle cx="536" cy="224" r="4"/><circle cx="536" cy="306" r="4"/></g></svg><div class="flow-source source-money"><span>${money}</span>Money</div><div class="flow-source source-physical"><span>${cube}</span>Physical assets</div><div class="flow-source source-proof"><span>${document}</span>Proof objects</div><div class="flow-seal">${fingerprint}<span>Proof</span></div><span class="flow-action action-hold">Hold</span><span class="flow-action action-send">Send</span><span class="flow-action action-divide">Divide</span><span class="flow-action action-redeem">Inspect</span></div>`;

const noteShowcase = `<div class="article-notes motion-region"><div class="notes-gallery notes-gallery-single"><figure class="note-specimen reveal"><img src="/learn/settlement-note.webp" width="1620" height="972" style="width:100%;max-width:100%;height:auto" loading="lazy" decoding="async" alt="Unissued $100 Settlement Note specimen, carrying its funded amount and source composition"><figcaption><h3>Your money. In one Settlement Note.</h3><span>The money and its proof travel together.</span></figcaption></figure></div><p class="specimen-caption">Illustrative $100 design. Unissued specimen, with no spendable value. The original preserves its exact funded units and source history.</p><div class="note-benefits reveal"><div><span>01</span><h3>Ready to give.</h3><p>Start with a completed Note addressed to the recipient. Its Original carries the amount, source and accepted handover.</p></div><div><span>02</span><h3>Pass it directly.</h3><p>Deliver the complete Original person to person using an offline file transfer. Either person can carry it without opening a banking application.</p></div><div><span>03</span><h3>Keep the money and proof.</h3><p>The recipient keeps the addressed Note and its complete history. Banking applications provide convenient tools for verification, account deposits and managing what comes next.</p></div></div></div>`;

export const filmFallbackPattern = /(<template><video data-guide-film-player\b[\s\S]*?<\/template>)(<noscript data-guide-film-fallback>[\s\S]*?<\/noscript>)/g;
export function learnFilm(file, title, { media = `/films/${file}`, poster = `${media}.webp` } = {}) {
  const video = native => `<video data-guide-film-player controls playsinline preload="none" poster="${poster}" aria-label="${title}" ${native ? `src="${media}.mp4"` : `data-film-src="${media}"`}><track kind="captions" ${native ? `src="${media}.en.vtt"` : ''} srclang="en" label="English" default></video>`;
  return `<div class="film-edition"><details class="learn-film" data-learn-film>
    <summary><span class="learn-film-copy"><span class="learn-film-play" aria-hidden="true"></span><span class="learn-film-title"><span class="learn-film-watch">Watch the film</span><span class="learn-film-close">Close film</span><strong>${title}</strong></span></span><img class="learn-film-poster" src="${poster}" alt="" width="1280" height="720" loading="lazy" decoding="async"></summary>
    <div class="learn-film-player"><template>${video(false)}</template><noscript data-guide-film-fallback>${video(true)}</noscript></div>
  </details>${filmLinks(media)}</div>`;
}

export function learnHome() {
  return `${learnHeader()}<main id="main" data-coop><section class="learn-hero learn-shell motion-region"><div class="hero-copy"><h1>Your money.<br><span>Your choice.</span></h1><p>Use your money the moment you’re paid. Its proof travels with it, so you can show where it came from, prove it’s yours and follow how it moved.</p><div class="hero-actions"><a class="learn-button button-cobalt" href="/">Enter bank ${arrow}</a><a class="text-action" href="#how-it-works">See how it works ${down}</a></div></div><div class="hero-art" aria-hidden="true"><div class="glass-shadow"></div><img class="proof-glass" src="/learn/proof-glass.webp" width="1000" height="1000" alt="" decoding="async" fetchpriority="high"></div><div class="hero-footnote"><span>Your value should carry its proof.</span><span>Hold it. Move it. Put it to work.</span></div></section>
  <nav class="learn-shell value-note" aria-label="Practical help" style="display:flex;flex-wrap:wrap;gap:10px 24px"><a href="#tour">Watch the complete walkthrough ↓</a><a href="/creators">Creator Circle ↗</a><a href="/guide/">Follow the user guide ↗</a><a href="/guide/#guide-films">Browse films and walkthroughs ↗</a></nav>
  <section id="how-it-works" class="learn-shell possibilities motion-region"><div class="possibility-copy reveal"><h2>Same familiar actions.<br><span>Entirely new possibilities.</span></h2><p>A proof object keeps the asset, its ownership, and its history connected.</p></div><div class="reveal flow-wrap">${flow}</div></section>
  <section class="learn-shell learn-films" aria-label="Put your money to work film">
    ${learnFilm('bankeiz-learn', 'Put your money to work')}
  </section>
  <div class="learn-shell">${productWalkthrough({id:'learn-banking',compact:true})}</div>
  <section class="learn-shell learn-films" aria-label="Payment proof film">
    ${learnFilm('bankeiz-payment-record', 'See where your money came from')}
  </section>
  <div class="learn-shell value-note reveal">Your money moves. Its proof stays with it.</div>
  <div class="learn-shell value-note reveal">Carry a completed Note directly, including person to person offline. Choose the banking experience that suits you. <a href="/learn/notes/#send-the-addressed-original">See how Notes travel ↗</a></div>
  <section id="your-identity" class="learn-shell identity-section motion-region"><div class="identity-copy reveal"><h2>Your identity.<br>In your hands.</h2><p>Your identity opens your account.<br>Your signing key stays on your device.</p><a class="underlined-action" href="/learn/receiz-id/">Understand your Identity Record ${arrow}</a></div><div class="identity-diagram reveal"><div class="identity-mark" aria-hidden="true">${fingerprint}</div><div class="identity-points"><div><h3>Device-held signing</h3><p>Your signing key stays on your device.</p></div><div><h3>Exact sealed sources</h3><p>Linked to verifiable originals.</p></div><div><h3>Inspectable continuity</h3><p>A clear, traceable history you can review.</p></div></div><svg viewBox="0 0 560 340" aria-hidden="true"><path d="M192 88 254 18h45M206 170l48-30h45M204 248l50 40h45"/><circle cx="192" cy="88" r="4"/><circle cx="206" cy="170" r="4"/><circle cx="204" cy="248" r="4"/></svg></div></section>
  <section id="guides" class="learn-shell guide-section"><div class="reveal"><p class="section-intro">Go a little deeper.</p><h2>The foundations.</h2></div><div class="guide-list">${[
    ['01','Your identity','Open your account and keep your value and history connected. Your signing key stays with you.','receiz-id'],
    ['02','Prove what you own','See how to verify what you own and follow its history, including for physical assets.','proof-objects'],
    ['03','Where your funds come from','One account. Complete source records. Money that carries its proof.','reserve-and-settlement'],
    ['04','Why an Original has value','See how a sealed origin carries intrinsic value, how its own PBI signature unlocks access, and how to reproduce the calculation.','how-value-works'],
    ['05','Your Vaults','Hold your money and records separately. Share proof without sharing access.','/vaults/'],
    ['06','Protect your value','See the protection behind separate Vault authority and optional passkey encryption.','/protect/'],
    ['07','The cooperative economy','Put what your members already produce to work through defined rights and connected proof.','/coops/'],
    ['08','Governance','Follow a real proposal from the founding charter to the public ballot.','governance'],
    ['09','Unlimited Experiences','Let customers bring their identity, money, assets, and history into your next app.','/participant/']
  ].map(([number,title,copy,slug])=>`<a class="guide-row reveal" href="${slug.startsWith('/')?slug:'/learn/'+slug+'/'}"><span class="guide-number">${number}</span><div><h3>${title}</h3><p>${copy}</p></div>${arrow}</a>`).join('')}</div><a class="underlined-action" href="/learn/guides/">Browse all guides ${arrow}</a></section>
  ${bankTour()}
  ${intelligencePillars()}
  <section class="learn-shell learn-business-offer"><div><h2>Less time managing money.<br>More time running your business.</h2><p>Know what came in, what went out and what needs attention. Prepare payment requests, follow-ups and the next money decision with the client, the work and the record together.</p></div><div><strong>Less chasing. Less financial admin.</strong><p>Ask your agent to work through the money question, prepare the next step and keep the useful context for later. Set up answers and payment routes so repeat client questions take less of your day.</p><small>Your account, originals and supported value stay available without Business. This optional addition supplies extra financial intelligence, automation and business tools.</small><a class="learn-button button-cobalt" href="/business/">See what Business takes off your plate ${arrow}</a></div></section>
  <section class="learn-finale motion-region"><div class="learn-shell"><div class="reveal"><h2>A familiar place.<br>A new kind of possibility.</h2><a class="learn-button button-paper" href="/">Enter bank ${arrow}</a></div></div></section></main>${siteFooterHtml('/learn/')}`;
}

export const sectionId = heading => heading.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function learnArticle(page, pages, escape) {
  if(page.slug==='governance')return governanceGuideContent(page,learnHeader(),siteFooterHtml('/learn/governance/'),arrow,escape);
  const notice = page.kind === 'account-notice';
  const contents = `<nav aria-label="On this page"><span>On this page</span>${page.sections.map(([heading])=>`<a href="#${sectionId(heading)}">${escape(heading)}</a>`).join('')}</nav>`;
  const related = page.related?.map(path=>({path,title:pages.find(item=>learningPath(item)===path)?.title??({'/explore/':'Explore assets','/conformance/#note-continuity':'The Note continuity standard','/conformance/':'Conformance','/schemas/':'Schemas and reference','/verify/':'Verify a proof','/ledger/':'Public Ledger','/participant/':'Build on the identity and Originals people already carry'}[path]??path)}))??pages.filter(item => item.slug && item.slug !== page.slug && (!notice || item.kind === 'account-notice')).slice(0,3);
  for(const path of relatedSolutions[page.slug]??[]){
    if(related.some(item=>(item.path??learningPath(item))===path))continue;
    const solution=solutionGuides.find(item=>item.path===path);
    if(!solution)throw Error('PUBLIC_RELATED_SOLUTION_MISSING:'+path);
    related.push(solution);
  }
  return `${learnHeader()}<main id="main" class="learn-shell article-main"${['messages','get-paid','payments','your-account'].includes(page.slug)?' data-coop':''}>
    <a class="article-back text-action" href="${notice ? '/' : '/learn/guides/'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4m6-6-6 6 6 6"/></svg>${notice ? 'Back to bank' : 'All guides'}</a>
    <div class="article-heading">${notice ? `<div class="article-notice-meta">Account information · Updated ${escape(page.updated)}</div>` : `<div class="learning-eyebrow">${escape(page.group??'Learn')} · The complete picture</div>`}<h1>${escape(page.title)}</h1><p>${escape(page.intro)}</p></div>
    ${page.slug==='creating-an-asset'?`<section id="create-an-original" class="learn-films" aria-label="Create an Original walkthrough">${learnFilm('bankeiz-create-an-original','Create an Original')}</section>`:''}
    ${page.slug==='drive'?`<section id="share-a-folder" class="learn-films" aria-label="Drive walkthrough">${learnFilm('bankeiz-drive','Share a folder with one link')}<p><a href="/guide/films/drive/">Film page and transcript</a></p></section>`:''}
    ${page.slug==='receiz-id'?`<section class="learn-films" aria-label="Identity Record film">${learnFilm('bankeiz-identity-in-hand','New device. Same way to get paid')}</section>`:''}
    ${page.slug==='offline-banking'?`<section class="learn-films" aria-label="Offline banking films">${learnFilm('bankeiz-offline-banking','The market can keep moving')}${learnFilm('bankeiz-check-held-note','Check a held Note offline')}</section>`:''}
    ${page.visual?learningVisual(page,escape):''}
    ${page.slug==='messages'?dailyMoneyWalkthrough({id:'guide-agent-workflow',title:'Ask about your money.<br>See the result.'}):['get-paid','payments','your-account'].includes(page.slug)?productMoment({id:'guide-agent-workflow',example:page.slug==='get-paid'?'daily-collect':page.slug==='payments'?'daily-payroll':'daily-afford',title:page.slug==='get-paid'?'The follow-up.<br>The payment. Together.':page.slug==='payments'?'The team is paid.<br>The records stay together.':'Can I afford this?<br>With the whole picture.',body:'The optional Business tools help with the checks, the follow-through and the records around your money. Watch the complete example inside the same conversation.'}):''}
    <div class="article-layout"><aside class="article-toc">${notice ? `<details class="notice-contents"><summary>In this notice</summary>${contents}</details>` : contents}</aside>
      <article class="article-content">${page.sections.map(([heading,copy])=>`<section id="${sectionId(heading)}"><h2>${escape(heading)}</h2>${heading === 'How notes work' ? '<span id="value-you-can-carry" aria-hidden="true"></span>' : ''}<p>${escape(copy)}</p>${page.slug === 'reserve-and-settlement' && heading === 'How notes work' ? noteShowcase : ''}${page.slug === 'reserve-and-settlement' && heading === 'Using Notes offline' ? `<a class="underlined-action" href="/conformance/#note-continuity">Inspect the Note continuity standard ${arrow}</a>` : ''}${page.slug === 'reserve-and-settlement' && heading === 'Device integration and availability' ? `<a class="underlined-action" href="/conformance/#device-evidence">Check this device’s evidence ${arrow}</a>` : ''}${page.slug === 'reserve-and-settlement' && heading === 'Settlement and destination continuity' ? `<a class="underlined-action" href="/learn/how-value-works/">See how value is calculated ${arrow}</a>` : ''}${heading === 'History is carried evidence' || heading === 'The receiving standard' ? `<a class="underlined-action" href="/ledger/">Explore the public ledger ${arrow}</a>` : ''}</section>`).join('')}
        ${page.slug==='notes'?noteShowcase:''}
        ${page.resources?.length?`<nav class="article-next" aria-label="Implementation resources">${page.resources.map(([title,url])=>`<a class="related-guide" href="${escape(url)}">${escape(title)} ${arrow}</a>`).join('')}</nav>`:''}
        ${!notice?`<details class="learning-depth"><summary>Method, sources and assessment</summary><p>This explanation describes the supported implementation. Exact protocol requirements come from the pinned Receiz contracts and original sources. A reference result does not qualify a production deployment or a physical device.</p><nav aria-label="Technical reference"><a href="/schemas/">Original schemas and contracts</a><a href="/conformance/">Checks and assessment scope</a><a href="/releases/">Release and qualification status</a></nav></details>`:''}
        <div class="article-next"><h2>${notice ? 'Related information.' : 'Keep exploring.'}</h2><nav aria-label="Related guides">${related.map(item=>`<a class="related-guide" href="${escape(item.path??learningPath(item))}">${escape(item.title)} ${arrow}</a>`).join('')}</nav></div>
      </article>
    </div>
  </main>
  ${page.slug==='drive' ? `<section class="article-cta"><div class="learn-shell"><h2>Start your project.</h2><a class="learn-button button-cobalt" href="/drive">Open Drive ${arrow}</a></div></section>` : notice ? '' : `<section class="article-cta"><div class="learn-shell"><h2>Your value.<br>More possibilities.</h2><a class="learn-button button-cobalt" href="/">Enter bank ${arrow}</a></div></section>`}
  ${siteFooterHtml(learningPath(page))}`;
}

const guideIntents={
 '/learn/drive/':{terms:'drive files folders upload download project share link private collaboration restore backup png'},
 '/accept/':{terms:'send money email payment receive receiving',target:'/accept/#email-payments'},
 '/learn/earn-from-originals/':{terms:'sign signing fingerprint pbi original originals get paid earning earn'},
 '/learn/proof-objects/':{terms:'proof asset assets'},
 '/matter/':{terms:'proof asset assets physical'},
 '/build/':{terms:'build integrate integration independent bank developer receiving'},
 '/developers/':{terms:'integrate integration developer receiving'}
};
export function learningDirectoryPage(){
 const guides=[...learningPages,...solutionGuides];
 const groups=[...learningGroups.slice(0,2),'Business by your work','Cooperatives','Together',...learningGroups.slice(2)];
 const searchIcon=renderToStaticMarkup(createElement(Search,{size:20,strokeWidth:1.7,'aria-hidden':true}));
 const card=page=>{const path=learningPath(page),intent=guideIntents[path];return `<a data-guide-card data-search="${brandText([page.title,page.description,page.intro,page.group,path,intent?.terms].filter(Boolean).join(' '))}"${intent?.target?` data-guide-target="${intent.target}"`:''} href="${path}"><h3>${brandText(page.title)}</h3><p>${brandText(page.description)}</p>${arrow}</a>`;};
 return `${learnHeader()}<main id="main" data-guide-directory data-public-script="guide-directory"><section class="learn-shell learning-directory"><div class="directory-heading"><div><p class="section-intro">The complete picture.</p><h1>All guides.</h1></div><div class="directory-copy"><p class="directory-intro">Start with what you want to do. Go deeper when you need the evidence.</p><a class="directory-user-guide" href="/guide/">Bankeiz user guide ${arrow}</a></div></div><form class="guide-search" role="search" data-guide-search><div class="guide-search-label"><label for="guide-search">Find a guide</label><p data-guide-count role="status" aria-live="polite">${guides.length} guides</p></div><div class="guide-search-field">${searchIcon}<input id="guide-search" type="search" name="q" disabled placeholder="Search guides…" aria-label="Find a guide" aria-controls="guide-results" autocomplete="off"><button type="reset" aria-label="Clear search" disabled>Clear <span aria-hidden="true">×</span></button></div></form><nav class="learning-group-links" aria-label="Guide subjects">${groups.map(group=>`<a data-guide-subject="guides-${sectionId(group)}" href="#guides-${sectionId(group)}">${group}</a>`).join('')}</nav><div id="guide-results">${groups.map(group=>`<section id="guides-${sectionId(group)}" class="learning-group" data-guide-group><h2>${group}</h2><div>${guides.filter(page=>page.group===group).map(card).join('')}</div></section>`).join('')}</div><p class="guide-search-empty" data-guide-empty hidden>No guides match those words yet. Try a shorter phrase or clear the search to explore everything.</p><div class="learning-category-links"><h2>Explore by content</h2><nav aria-label="Public asset categories">${assetCategories.map(category=>`<a href="${category.path}">${category.label} ${arrow}</a>`).join('')}</nav></div></section></main>${siteFooterHtml('/learn/guides/')}`;}
