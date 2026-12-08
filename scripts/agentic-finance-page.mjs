import { agenticFinancePage, agenticFinanceQuestions, agenticFinanceSteps } from '../src/content/agentic-finance.mjs';
import { dailyMoneyWalkthrough } from './product-walkthrough.mjs';
import { siteFooterHtml } from './site-footer.mjs';
import { cooperativeConversation } from './twin-conversation.mjs';

const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const arrow = icon('M7 17 17 7M7 7h10v10');
const down = icon('M12 4v16m-6-6 6 6 6-6');
const flowIcons = [
  icon('M21 11.5a9 9 0 0 1-9 9c-1.4 0-2.7-.3-3.9-.9L3 21l1.4-4.6a9 9 0 1 1 16.6-4.9ZM8 12h.01m4 0h.01m4 0h.01'),
  icon('M8 7h8M8 11h8m-8 4h5M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z'),
  icon('M8 12l3 3 5-6m5 3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'),
  icon('M8 8h8m-8 4h8m-8 4h4M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-3.5-2.5L12 21l-3.5-2.5L5 21Z'),
];

const lightOrbits = ['M500 0v667','M217 277C240 222 715 205 780 279C825 352 234 361 217 277Z','M205 491C175 392 535 24 753 49C931 68 652 408 401 500C305 543 228 546 205 491Z','M222 119C266 53 642 208 649 315C652 349 468 302 325 228C232 180 201 151 222 119Z'];
const darkOrbits = ['M503 0v667','M242 172C303 103 723 265 788 335C877 480 419 397 268 275C225 240 215 208 242 172Z','M314 528C225 445 338 197 460 78C567 -16 675 52 660 183C647 292 519 502 407 552C363 570 329 553 314 528Z'];
const energyPaths = paths => paths.map(path => `<path d="${path}" pathLength="100"/>`).join('');

export function agenticArtwork() {
  return `<figure class="af-art motion-region"><button class="af-glass" type="button" data-af-charge aria-label="Pulse the glass sculpture"><span class="af-glass-frame"><svg viewBox="0 0 1000 667" fill="none" aria-hidden="true" class="af-energy">
    <g class="af-light-rays">${energyPaths(lightOrbits)}</g><g class="af-dark-rays">${energyPaths(darkOrbits)}</g>
    <g class="af-branches">
      <path d="M501 334l-48-34-16 9-27-27-24 2-18-28-33-7-27-23m129 83-31-4-21 16-42-5-23 14"/>
      <path d="M504 331l42-26 16 7 45-24 16 8 31-17 26 3 28-16 25 5m-80 8 8-22 38-10 19-26"/>
      <path d="M504 335l19 34-14 14 29 28-5 18 33 33 6 32m-34-83 33 7 15 23 36 12"/>
    </g><path class="af-grab-bolt" stroke-linecap="round" stroke-linejoin="round"/>
  </svg><span class="af-spark"></span></span></button></figure>`;
}

function paymentFlow() {
  const controls = agenticFinanceSteps.map(([key, label, short], index) => `
    <input class="af-visually-hidden" type="radio" name="finance-step" id="finance-${key}" aria-controls="finance-${key}-detail"${index===0?' checked':''}>
    <label for="finance-${key}"><span class="af-node">${flowIcons[index]}</span><strong>${label}</strong><span>${short}</span></label>`).join('');
  const traces = [145, 385, 625].map(start => `
    <path d="M${start} 40h190" vector-effect="non-scaling-stroke"/>
    <path class="af-trace-pulse" d="M${start} 40h190" pathLength="100" vector-effect="non-scaling-stroke"/>`).join('');
  const details = agenticFinanceSteps.map(([key, label,, detail], index) => `
    <section id="finance-${key}-detail" class="af-flow-detail"><span class="af-node">${flowIcons[index]}</span>
    <div><h3>${label}</h3><p>${detail}</p></div></section>`).join('');
  return `<section class="learn-shell af-section" id="payment-flow">
    <h2>From request to receipt.</h2>
    <p class="af-lead">Agentic finance puts AI to work on money tasks. It can check whether an invoice was paid or work out what’s left after upcoming bills. When it prepares a payment, you see the details before you authorize it and get a receipt when it goes through.</p>
    <fieldset class="af-flow"><legend class="af-visually-hidden">Explore the payment flow</legend>${controls}
      <svg viewBox="0 0 960 80" preserveAspectRatio="none" class="af-trace" fill="none" aria-hidden="true">${traces}</svg>
      <div class="af-flow-details">${details}</div>
    </fieldset></section>`;
}

function financeConversation() {
  const copy = [
    ['Talk to BJ.', 'Ask BJ’s live AI.'],
    ['BJ’s AI Twin · His Receiz continuity · Your conversation', 'BJ Klock’s AI assistant · Live conversation'],
    ['Sending shares this conversation with BJ’s AI Twin.', 'Sending shares this conversation with BJ Klock’s AI assistant.'],
    ['Tell me what you create, what you need or who you want to bring together. We can work through how the proof-native economy fits your situation, then find a time with BJ if you would like.', 'Give me a hypothetical payment, an invoice with a partial deposit, or a spending decision. I can walk through the records to check, the approval to make, and the evidence to keep.'],
    ['I create things people value. How can I share that value directly?', 'A client owes $400 and has paid $150. Work through the amount still due, what a payment request should show, and what would confirm receipt. Use only this hypothetical example.'],
    ['I want to share what I create', 'Work out what’s still owed'],
    ['I bring people together. How could our community participate in the proof-native economy?', 'Walk me through a hypothetical supplier payment. Show how I would check the exact recipient and amount, approve it, and inspect the resulting receipt in Bankeiz.'],
    ['I want to connect my community', 'Walk through a supplier payment'],
    ['Can you walk me through one supported proof-native exchange, from the original to the next person?', 'Using sample figures, help me decide whether a purchase fits after upcoming bills and a cash buffer. Separate money already received from money still expected.'],
    ['Walk me through one real exchange', 'Check a purchase against a budget'],
    ['What would you like to make possible?', 'What financial scenario should we work through?'],
    ['I create… I want to… The part I’m trying to understand is…', 'Suppose a client has paid part of an invoice…'],
    ['Your context.<br>A conversation that carries it.', 'Bring a scenario.<br>Work through it.'],
    ['What you create, own or contribute', 'Which records to check'],
    ['Who you want to share or build with', 'Which parts of the action you review'],
    ['What you want to make easier', 'What you would need to approve'],
    ['The next step that matters to you', 'How to inspect the resulting receipt'],
    ['Ask questions, work through the fit and arrange a time here by replying when you are ready. The existing Receiz conversation, contact and calendar paths preserve the context under their native rules.', 'For your own financial actions, open your Bankeiz account and use its normal review and approval flow.'],
    ['Your information and continuity', 'How this conversation is handled'],
    ['BJ Klock’s public Twin (@bjklock) with its relationship memory', 'BJ Klock’s public AI assistant (@bjklock), which can remember your conversation'],
  ];
  return copy.reduce((html,[from,to])=>html.replaceAll(from,to),cooperativeConversation('together'));
}

export function agenticFinanceContent(learnHeader) {
  return `${learnHeader()}<main id="main" class="agentic-finance cooperative-suite" data-agentic-surface data-public-script="agentic-finance"><article>
  <section class="learn-shell af-hero"><div class="af-hero-copy"><h1>${agenticFinancePage.headline[0]}<br><span>${agenticFinancePage.headline[1]}</span></h1><p>${agenticFinancePage.intro}</p><div class="af-actions"><a class="learn-button button-cobalt" href="#demo">Try a money task ${arrow}</a><a class="text-action" href="#payment-flow">See how it works ${down}</a></div></div><div class="af-hero-media">${agenticArtwork()}</div></section>
  ${paymentFlow()}
  <section class="learn-shell af-section af-demo" id="demo">${dailyMoneyWalkthrough({id:'agentic-finance-demo',title:'Try a money decision.'})}</section>
  <section class="af-live" id="live-twin"><div class="learn-shell af-section"><h2>Bring your own scenario.</h2><p class="af-lead">Ask the live AI to work out what’s outstanding, walk through a supplier payment, or see if a purchase fits after upcoming bills.</p>${financeConversation()}<a class="text-action af-account-link" href="/#account/messages/twin">Try it with your own account ${arrow}</a></div></section>
  <section class="learn-shell af-section af-question-section" id="questions"><h2>Agentic finance, explained.</h2><div>${agenticFinanceQuestions.map(([question, answer]) => `<details><summary>${question}</summary><p>${answer}</p></details>`).join('')}</div></section>
  <section class="learn-shell af-section af-related"><div><h2>Pick up where you left off.</h2><p>Keep client conversations, agreements, and payments together so you can get on with the work.</p><a class="learn-button button-cobalt" href="/agent/">Explore the agent ${arrow}</a></div><nav aria-label="Related guides"><a href="/learn/payments/">How payments work ${arrow}</a><a href="/learn/receipts/">Read a payment receipt ${arrow}</a><a href="/ledger/">Explore the public Ledger ${arrow}</a></nav></section>
  </article></main>${siteFooterHtml(agenticFinancePage.path,{themeControl:true})}`;
}
