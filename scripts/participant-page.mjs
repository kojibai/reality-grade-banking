import { learnHeader } from './learn-template.mjs';
import { siteFooterHtml } from './site-footer.mjs';
import { PUBLIC_PROFILE_GROWTH_START } from '../src/observatory/profile-growth-window.mjs';
import directory from '../src/observatory/public-directory.json' with { type: 'json' };

export { participantPage } from "../src/content/participant-page.mjs";

const workflows = [
  { id: 'get-paid', name: 'Get paid', title: 'Put the payment to work.', state: 'Customer identity · Verifiable payment record', detail: 'Use the identity the customer already carries. They receive a payment record they can keep and verify themselves.', href: '/pay/', link: 'Explore Bankeiz Pay' },
  { id: 'keep', name: 'Keep the Original', title: 'Hold the complete record.', state: 'Your saved record · Verified history', detail: 'Keep the complete sealed payment record, with its proof still inside. You can carry the file anywhere and verify it directly from the Original.', href: '/proof/', link: 'Open the proof' },
  { id: 'verify', name: 'Verify elsewhere', title: 'Use the payment evidence in the next workflow.', state: 'Same Original · Independent verification', detail: 'Share the Original with someone you choose. A conforming reader checks the evidence from the file under the published Receiz proof rules. They can use it to make their own decision.', href: '/verify/', link: 'Explore independent verification' },
];

const comparison = [
  ['Onboarding', 'Open another account, provide the same details, and start a new history.', 'Recognize their Receiz ID and use the proof they choose to share.'],
  ['Payment records', 'Find and export records from the service where the payment happened.', 'Keep the original payment record and verify it straight from the file.'],
  ['Retention', 'Every switch puts some accumulated work at risk.', 'People return for useful services and keep the records they can carry.'],
  ['Acquisition', 'Each product builds its own separate audience.', 'Each business can reach people already using other products built on Receiz.'],
  ['Operations', 'Each app maintains its own authoritative account and record stores.', 'Reuse identity and proof primitives. Keep operating work focused on the product.'],
];

function publicNetwork() {
  const days = new Map();
  const profiles = new Map(directory.cards.map(card => [card.userId, card]));
  for (const profile of profiles.values()) {
    const month = profile.createdAt?.slice(0, 7);
    if (month && month >= PUBLIC_PROFILE_GROWTH_START.slice(0, 7)) days.set(month, (days.get(month) ?? 0) + 1);
  }
  const months = [...days].sort(([a], [b]) => a.localeCompare(b));
  const at = month => Date.parse(month + '-01');
  const start = at(months[0][0]);
  const end = at(months.at(-1)[0]);
  let total = 0;
  const points = months.map(([month, added]) => ({ month, count: total += added }));
  const line = points.map(({ month, count }, index) => {
    const x = 10 + 580 * (at(month) - start) / (end - start);
    const y = 112 - 100 * count / total;
    return index === 0 ? `M${x},${y}` : `H${x}V${y}`;
  }).join('');
  const date = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  const last = points.at(-1);
  const month = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' });
  return `<participant-network-reading role="complementary" class="pt-network" data-participant-network="https://receiz.com/api/profile/public-directory/count" data-network-stream="/api/bank/public-profile-directory/stream" aria-label="Observed public Receiz profiles">
    <div><p class="pt-eyebrow">Public network</p><p class="pt-total"><strong data-network-count aria-live="polite">${profiles.size.toLocaleString('en-US')}</strong> public profiles</p>
    <p><span data-network-status>Directory snapshot</span> · <time data-network-observed-at datetime="${directory.observedAt}">${date.format(Date.parse(directory.observedAt))}</time></p></div>
    <div><svg viewBox="0 0 600 125" preserveAspectRatio="none" role="img" aria-label="Cumulative public profiles with recorded dates since February 2026" data-network-chart='${JSON.stringify(points)}' data-chart-margin="10" data-chart-baseline="112"><path class="pt-gridline" d="M10 30H590M10 71H590M10 112H590"/><path class="pt-area" d="${line}V125H10Z"/><path class="pt-line" d="${line}"/><line data-network-chart-marker x1="590" x2="590" y1="8" y2="112"/><circle data-network-chart-dot cx="590" cy="12" r="4"/></svg>
    <div class="pt-chart-scrub"><input data-network-chart-slider type="range" min="0" max="${points.length-1}" value="${points.length-1}" aria-label="Inspect public profiles by month" aria-valuetext="${last.count.toLocaleString('en-US')} public profiles through ${month.format(end)}"/>
    <output data-network-chart-reading><time datetime="${last.month}">${month.format(end)}</time> · <b>${last.count.toLocaleString('en-US')}</b> public profiles</output></div>
    <p>Public profiles dated ${month.format(start)}–${month.format(end)}</p><a href="/analytics/#obs-growth">Explore network growth in Analytics</a></div>
    <small>These are the public profiles in the Receiz network. People choose where to use their identity and what to share.</small>
  </participant-network-reading>`;
}

export function participantContent() {
  return `${learnHeader()}<main id="main" class="bank-participant" data-agentic-surface data-public-script="participant">
  <section class="pt-hero"><div class="learn-shell">
    <div class="pt-hero-grid">
      <div><p class="pt-eyebrow">One Object. Unlimited Experiences.</p><h1>A new experience.<br><em>The same customer.</em></h1>
      <p class="pt-intro">People can arrive with their identity, money, assets, and verified history. Build the next financial experience around what they already carry.</p>
      <div class="pt-actions"><a class="learn-button button-cobalt" href="#workflow">See how it works</a><a href="#watch" data-watch-guide-film>Watch the narrated explainer</a></div></div>
      <figure class="pt-hero-figure" aria-label="Separate service accounts and databases compared with independent experiences around one participant-held Original">
        <div class="pt-visual-isolated"><h2>App-owned records</h2><div><span>Account</span><span>History</span><span>Database</span></div><p>Repeat at every new service.</p></div>
        <div class="pt-visual-native"><h2>Records customers can keep</h2><div><span>Bankeiz Pay</span><span>Your Vault</span><span>Verifier</span></div>
        <p class="pt-source">Receiz ID · Payment record · Verified history</p></div>
      </figure>
    </div>
    ${publicNetwork()}
  </div></section>

  <section class="learn-shell pt-section" id="watch">
    <div class="pt-film">
      <div><p class="pt-eyebrow">From one app to an ecosystem</p><h2>Build around people who already exist.</h2><p>See how carrying identity, ownership, and work changes the beginning of every new product.</p></div>
      <video data-guide-film-player data-film-src="/participant-media/participant" src="/participant-media/participant.mp4" controls playsinline preload="none" width="1280" height="720" poster="/participant-media/participant-poster.webp" aria-label="One Object. Unlimited Experiences. A narrated Bankeiz explainer">
        <track kind="captions" srclang="en" label="English" src="/participant-media/participant.en.vtt" default>
      </video>
    </div>
  </section>

  <section class="pt-band" id="workflow"><div class="learn-shell pt-section">
    <header><p class="pt-eyebrow">One participant · three workflows</p><h2>The experience changes. The Original carries forward.</h2><p>Follow a payment from the moment it’s made to an independent review. Its Original is the record the person keeps and can verify elsewhere.</p></header>
    <fieldset class="pt-workflow">
      <legend>Choose a workflow</legend>
      ${workflows.map((workflow, index) => `<label class="pt-choice"><input type="radio" name="bank-participant-workflow" value="${workflow.id}"${index === 0 ? ' checked' : ''}>${workflow.name}</label>`).join('')}
      <div class="pt-workflow-body">
        <div class="pt-id"><span class="pt-glyph" aria-hidden="true">◎</span><strong>Receiz participant</strong><small>Same identity throughout</small><a href="/learn/signing-key/">How signing keys work</a></div>
        ${workflows.map(workflow => `<article class="pt-workflow-card" data-workflow="${workflow.id}"><h3>${workflow.title}</h3><p>${workflow.detail}</p><p class="pt-workflow-state">${workflow.state}</p><a href="${workflow.href}">${workflow.link}</a></article>`).join('')}
      </div>
    </fieldset>
    <p class="pt-note">Illustrative workflow. A signing key proves control of Receiz ID. People choose what private information to share and authorize financial actions separately. <a href="/conformance/">See the conformance checks.</a></p>
  </div></section>

  <section class="learn-shell pt-section" id="compare">
    <header><p class="pt-eyebrow">The cost of a silo</p><h2>Every new app can carry years of extra work.</h2><p>An isolated app can recognize a returning account. The business still needs recovery, access controls, record retention, and a database it can keep running. As the business grows, so do those obligations.</p></header>
    <div class="pt-table-frame"><table><thead><tr><th scope="col">Business decision</th><th scope="col">Isolated app</th><th scope="col">Receiz-native app</th></tr></thead>
    <tbody>${comparison.map(([label, old, next]) => `<tr><th scope="row">${label}</th><td>${old}</td><td>${next}</td></tr>`).join('')}</tbody></table></div>
  </section>

  <section class="pt-band" id="growth"><div class="learn-shell pt-section">
    <header><p class="pt-eyebrow">Collective growth. Individual ownership.</p><h2>Businesses can grow together and stay independent.</h2><p>A merchant, a wallet, a marketplace, and a financial tool can each attract their own audiences. Customers can use the identity and proof they already carry across products built on Receiz. A payments business can launch a focused new service without folding it into an already complex product.</p></header>
    <div class="pt-growth">
      <div><strong>15,000,000</strong><h3>Separate app-account relationships</h3><p>Five isolated products each serve the same three million people.</p></div>
      <div><strong>3,000,000</strong><h3>Portable participants</h3><p>Five products built on Receiz give the same people more ways to use what they already hold.</p></div>
    </div>
    <p class="pt-note">Illustrative scale model. Each product serves the same three million people. Compare this projection with the observed public network above.</p>
    <div class="pt-action-band"><div><h3>Put a price on duplicated acquisition and infrastructure.</h3><p>Model how the economics change as more businesses enter the ecosystem.</p></div><a class="learn-button button-cobalt" href="https://receiz.com/participant#costs">Try the calculators</a></div>
  </div></section>

  <section class="learn-shell pt-section" id="migrate">
    <header><p class="pt-eyebrow">For existing products</p><h2>Make today’s customer history useful in the next product.</h2>
    <p>Every app-only account and payment record makes a future transition harder. Start with one workflow while you can choose the scope, prove continuity, and give customers a reason to bring their state to your next experience.</p></header>
    <div class="pt-action-band pt-migration"><div><h3>Bring one workflow to the call.</h3>
    <p>We’ll help connect your existing records to Receiz so customers can bring the history they choose to share into your next app.</p>
    <ol><li>Identify the first cross-platform workflow.</li><li>Map the authorized legacy records and verify the held proof.</li><li>Test participant continuity before expanding the rollout.</li></ol></div>
    <div class="pt-actions"><a class="learn-button button-cobalt" href="/book/bjklock/">Schedule a migration session</a><a href="https://kojib.com/technology/identity/#delivery">See Kojib integration pricing</a></div></div>
  </section>

  <section class="pt-close"><div class="learn-shell"><p class="pt-eyebrow">Collective growth. Individual ownership.</p><h2>Make participation worth coming back for.</h2><p>Businesses keep their brands and customer relationships. People keep their Originals and verified history. Every new experience gives them one more reason to bring what they own.</p>
  <div class="pt-actions"><a class="learn-button button-cobalt" href="/build/">Build your own bank</a><a class="learn-button button-ink" href="/developers/">Explore developer resources</a><a href="https://receiz.com/participant">Build with Receiz ID and portable Originals</a></div>
  </div></section>
  </main>${siteFooterHtml('/participant/')}`;
}
