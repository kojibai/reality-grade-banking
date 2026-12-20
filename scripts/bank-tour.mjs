import {filmLinks} from './film-originals.mjs';
import {readFileSync} from 'node:fs';
import {scopeLearnCss} from './scope-learn-css.mjs';
const questions=[
 [
  "What can I spend before payday?",
  "Open Account and check your available balance before you commit to a bill. Investments, quoted values and pending commissions have separate records. Review the total including fees.",
  "banking",
  "Check my balance",
  "/#account"
 ],
 [
  "A buyer sent a screenshot. Did I get paid?",
  "Open Ledger yourself. Choose Received and match the sender, amount and reference. Wait for confirmed payment before handing over the item. An image in a message leaves that question open.",
  "watch-check-received-payment",
  "Find the payment",
  "/#ledger"
 ],
 [
  "A familiar voice is asking for money. Is it really them?",
  "Pause. Call back on a number you already trust. Confirm the request independently, then compare the recipient and amount in Review payment. A signature alone tells you nothing about pressure or deception.",
  "payments",
  "Check the recipient",
  "/docs/payments/"
 ],
 [
  "I lost my phone. Where is my work?",
  "Use your saved Identity Record on a trusted device. Restore your latest private Vault and proof files separately. A backup carries what you saved. If someone else has your keys, restoring a copy alone leaves their access unresolved.",
  "backup",
  "Follow recovery steps",
  "/docs/backup/"
 ],
 [
  "Could someone change what we agreed to?",
  "Open the complete signed version. Check the signer and the exact contents. Try changing a public sample and see the altered copy fail. A signature identifies a version. Read the terms before you rely on it.",
  "watch-spot-a-changed-copy",
  "Try changing a signed file",
  "/learn/earn-from-originals/#inspect-an-original"
 ],
 [
  "Someone copied my work. What do I have?",
  "Save the Original and inspect its sealed starting point, your signature and the ownership history. Keep the rights agreement with it. The record helps show which version you hold. It doesn’t prevent copying or decide a copyright dispute.",
  "publication",
  "Inspect an Original",
  "/learn/earn-from-originals/"
 ],
 [
  "The connection dropped. Do I pay again?",
  "Find the original request and check its status. If it’s unresolved, use the same saved attempt. With a completed eligible Note, inspect the file offline and check the handoff rules before passing it on.",
  "recovery",
  "Recover a payment",
  "/docs/recovery/"
 ],
 [
  "How do I keep private details out of a public post?",
  "Preview the public file and its included details first. Send a specific receipt or public proof. Keep private Vault files, account backups and signing keys private. People keep copies they already received.",
  "disclosure",
  "Choose what to share",
  "/docs/disclosure/"
 ],
 [
  "What if a site takes my page down?",
  "Save the work itself and the complete offline verification kit. Test them with the network off. That preserves evidence you hold. Hosting, discovery and new payments still depend on available services.",
  "infrastructure",
  "Check an offline file",
  "/docs/verification/"
 ],
 [
  "What if an assistant acts without me?",
  "Review the permissions in your Twin settings. Inspect the sources behind an answer and the result in Work. Keep consequential actions under your review. Stop when the recipient or amount differs from what you asked for.",
  "twin-workspace",
  "Review Twin controls",
  "/docs/twin-workspace/"
 ],
 [
  "Is the value on a chart money I’ll receive?",
  "Compare the current calculation with an actual offer, available quantity and fees. A buyer still has to complete the purchase. Check the trade receipt before counting proceeds.",
  "market-value",
  "Read a quote",
  "/market/value/"
 ],
 [
  "We paid the deposit. Is our date booked?",
  "Check the confirmed appointment, the time zone and the agreed price. Then match the deposit to its receipt. Send the other person both details so you each have the date and the payment in writing.",
  "calendar-booking",
  "Check a booking",
  "/docs/calendar-booking/"
 ],
 [
  "A client wants another round of changes. What did we agree on?",
  "Open the signed version from the conversation. Find the deliverables, price and revision terms. Put any extra work in a new agreement and keep both versions together.",
  "agreement",
  "Review the agreement",
  "/sign-agreements/"
 ],
 [
  "I’m buying something secondhand. What am I getting?",
  "Compare the item with the photos, description and identifying marks. Check the ownership history, who has the item and how you’ll take delivery. Inspect the item itself before paying.",
  "physical",
  "Check a physical item",
  "/learn/physical-assets/"
 ],
 [
  "We pooled money. Where did it go?",
  "Start with the group’s decision. Match the approved purpose, recipient and amount to a completed payment. Ask for the receipt if all you see is a vote.",
  "vote",
  "Follow the decision",
  "/learn/governance/"
 ],
 [
  "I received two order notifications. Do I ship twice?",
  "Compare the order references. Match each order to its confirmed payment and delivery history. If the same order already went out, use the saved delivery record.",
  "order-payments",
  "Match orders to payments",
  "/docs/order-payments/"
 ],
 [
  "How do I earn without chasing views?",
  "Start with work you own. Check its signed history, offer a paid booking or sell from your profile. A qualifying referral earns separately. No view count guarantees a sale or payout.",
  "creator-circle",
  "Explore Creator Circle",
  "/creator-circle/"
 ]
];
export function bankTour(){
 // Only Learn renders the tour. Shared server entrypoints import the header alone.
 const styles=scopeLearnCss(readFileSync('scripts/bank-tour.css','utf8'));
 const tour=JSON.parse(readFileSync('public/bankeiz-tour/chapters.json','utf8'));
 for(const row of questions)if(!tour.chapters.some(c=>c.id===row[2]))throw Error('MISSING_ANSWER_CHAPTER:'+row[2]);
 const seconds=Math.round(tour.duration);
 return `<section class="learn-shell bank-tour" id="tour" data-bank-tour aria-labelledby="day-title"><style>${styles}</style>
 <p class="day-index">Full walkthrough · ${tour.chapters.length} chapters</p>
 <h2 id="day-title">A day with Bankeiz.</h2>
 <p class="day-intro">A lost phone. A client who says they paid. A decision you made together. See what to keep, where to look and what to do next.</p>
 <a class="day-help" href="#questions">Find a question you’re facing ↓</a>
 <div class="day-grid">
 <div class="day-stage">
 <div class="day-cinema">
 <video playsinline preload="none" data-guide-film-player aria-label="A day with Bankeiz" poster="/films/bankeiz-learn.webp"><track kind="captions" label="English" srclang="en"></video>
 <button type="button" data-day-start><span aria-hidden="true">▶</span> Watch the film · ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}</button>
 </div>
 <div class="day-controls"><div><small data-day-count>01 / ${tour.chapters.length}</small><h3 data-day-title>Where did the day go?</h3></div><a data-day-action href="/docs/getting-started/">Find your way around →</a></div>
 <div class="day-proof">${filmLinks('/bankeiz-tour/day')}</div>
 <div class="day-extra"><a data-day-clip hidden>Clip Original ↗</a><button type="button" data-day-share aria-label="Copy chapter link">Copy link</button><button type="button" data-day-reset hidden>Start over</button></div>
 <p class="day-status" role="status"></p></div>
 <aside><label for="day-search">Jump to a chapter</label><input type="search" id="day-search" autocomplete="off" placeholder="Try “bookings” or “lost phone”">
 <div class="day-results" role="group" aria-label="Film chapters"></div></aside></div>
 <noscript><a href="/bankeiz-tour/day.mp4">Open the film</a></noscript>
 <div class="day-questions" id="questions"><h2>What’s on your mind?</h2><p class="day-intro">Choose a question. Check the answer for yourself.</p>
 ${questions.map(([question,answer,id,action,href])=>`<details><summary>${question}</summary><p>${answer}</p><div><button type="button" data-day-question="${id}">Watch this part ▶</button><a href="${href}">${action} →</a></div></details>`).join('')}
 </div></section>`;
}
