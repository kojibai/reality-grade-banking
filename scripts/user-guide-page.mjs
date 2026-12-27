import {guidePage,guideGroups,guideTasks,guideArticleUrl,guideManualPaths} from '../src/content/user-guide.mjs';
import {learnFilm,learnHeader} from './learn-template.mjs';
import {siteFooterHtml} from './site-footer.mjs';
import {filmWatchPath} from './film-watch-pages.mjs';
export {guidePage};
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const walkthroughs = [
  { id:'profile-walkthrough', file:'bankeiz-public-profile', title:'Explore a public profile', description:'Find work someone has made public, browse their store, book time, or open their payment link.' },
  { id:'original-walkthrough', file:'bankeiz-public-original', title:'Read an Original’s proof and shares', description:'Open the source proof, see the share information, and follow the Original’s history.' },
  { id:'receipt-walkthrough', file:'bankeiz-receipt-record', title:'Follow a receipt to its record', description:'Find the full reference and open the exact entry the receipt carries into the Ledger.' },
  { id:'account-walkthrough', file:'bankeiz-check-received-payment', title:'Check a received payment', description:'Open your Ledger, choose Received, and inspect the payment without leaving your account.' },
  { id:'add-store-product', file:'bankeiz-add-a-store-product', title:'Add a new product to your Store', description:'Create a product with a name, price, category and photo, then save it to Products.' },
  { id:'store-walkthrough', file:'bankeiz-publish-a-store-product', title:'Put a product in your Store', description:'Share a buy link for a saved product, copy the public Store link, and see the offering your customers can open.' },
];

const filmTopics = [
  { id:'film-payments', title:'Money and payments', films:[
    ['bankeiz-learn','Put your money to work'],
    ['bankeiz-receive-directly','Make it easy to pay you.'],
    ['bankeiz-payment-record','See where your money came from'],
    ['bankeiz-payment-review','Send with confidence. Get paid for real.'],
    ['bankeiz-review-before-sending','Know exactly what you’re sending'],
    ['bankeiz-payment-confidence','Know before you approve'],
    ['bankeiz-get-paid','Get paid. Keep moving.'],
    ['bankeiz-share-a-checkout-link','Give customers one link to pay'],
    ['bankeiz-follow-the-next-payment','Follow the next payment'],
    ['bankeiz-offline-banking','The market can keep moving'],
    ['bankeiz-check-held-note','Check a held Note offline'],
  ]},
  { id:'film-work', title:'Work and customers', films:[
    ['bankeiz-drive','Share a folder with one link',{standalone:true}],
    ['participant','One Object. Unlimited Experiences.',{media:'/participant-media/participant',poster:'/participant-media/participant-poster.webp'}],
    ['bankeiz-business-studio','Room for the next project'],
    ['bankeiz-client-workspace','Draft a proposal from a conversation'],
    ['bankeiz-agent-story','Pick up where the work left off'],
    ['bankeiz-agent-walkthrough','Review an example before you approve'],
    ['bankeiz-set-up-your-twin','Set up your Twin'],
    ['bankeiz-ask-your-twin','Ask your Twin a question'],
    ['bankeiz-book','Make time for the conversation'],
    ['bankeiz-choose-a-time','Choose an available time'],
    ['bankeiz-set-booking-hours','Set your hours and share a booking link'],
    ['bankeiz-keep-meeting-record','Keep the meeting record'],
  ]},
  { id:'film-originals', title:'Originals and proof', films:[
    ['bankeiz-earn-from-originals','Make what comes next'],
    ['bankeiz-create-an-original','Create an Original'],
    ['bankeiz-sign-and-inspect-an-original','Sign and inspect an Original'],
    ['bankeiz-how-value-works','A value you can check'],
    ['bankeiz-replay-a-calculation','Verify and replay a calculation'],
    ['bankeiz-open-the-proof','Why open the Original?'],
    ['bankeiz-inspect-a-public-original','How to inspect a public Original'],
    ['bankeiz-spot-a-changed-copy','Spot a changed copy'],
  ]},
  { id:'film-identity', title:'Identity and Vaults', films:[
    ['bankeiz-identity-in-hand','New device. Same way to get paid'],
    ['bankeiz-recovery-story','Bring yourself with you'],
    ['bankeiz-recovery-walkthrough','Begin recovery with your saved Identity Record'],
    ['bankeiz-vault-story','Take what’s yours with you'],
    ['bankeiz-vault-walkthrough','Save and reopen a private Vault'],
    ['bankeiz-protect-a-vault','Protect a Vault and keep a recovery file'],
  ]},
];

const featuredFilm={file:'bankeiz-let-the-work-open-doors',title:'Your business, in one link.'};
export const guideFilmEntries=[
  featuredFilm,
  ...walkthroughs,
  ...filmTopics.flatMap(({films})=>films.map(([file,title,options])=>({file,title,options}))),
];

function filmCard(file,title,options){
  return `${learnFilm(file,esc(title),options)}<p class="guide-film-page"><a href="${filmWatchPath(file)}" aria-label="${esc(title)} film page and transcript">Film page and transcript <span aria-hidden="true">↗</span></a></p>`;
}

function filmSearch() {
  return `<form class="guide-film-search" data-film-search role="search" aria-label="Film library" inert>
    <label for="guide-film-search">Search the library</label>
    <div class="guide-film-search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
      <input id="guide-film-search" type="search" placeholder="Try ‘set booking hours’" autocomplete="off" maxlength="160">
      <button type="reset" hidden>Clear</button>
    </div><p role="status" aria-live="polite"></p>
  </form>`;
}

function guideFilms() {
  return `<section id="guide-films" class="guide-section" aria-labelledby="guide-films-title">
    <h2 id="guide-films-title">Films and walkthroughs</h2>
    ${filmSearch()}
    <nav class="guide-tours guide-film-categories" aria-label="Film topics"><a href="#guide-films" data-film-category="">All films</a><a href="#guide-walkthroughs" data-film-category="guide-walkthroughs">Use the product</a>${filmTopics.map(({id,title})=>`<a href="#${id}" data-film-category="${id}">${title}</a>`).join('')}</nav>
    <div data-film-group="Featured stories">
    <h3>See what one link can do.</h3>
    <p>Let customers discover your work, shop, book time and pay from the profile you share. The Originals you show carry their own history.</p>
    <div class="learn-films guide-story" data-film-key="${featuredFilm.file}" data-film-title="${esc(featuredFilm.title)}">${filmCard(featuredFilm.file,featuredFilm.title)}</div></div>
  </section>
  <section id="guide-walkthroughs" class="guide-section" data-film-group="Use the product" aria-labelledby="walkthroughs-title">
    <h2 id="walkthroughs-title">Follow the actual screens.</h2>
    <div class="guide-task-grid guide-walkthroughs">${walkthroughs.map(({id,file,title,description})=>`<article id="${id}" class="learn-films" data-film-key="${file}" data-film-title="${esc(title)}" data-film-keywords="${esc(description)}"><p>${esc(description)}</p>${filmCard(file,title)}</article>`).join('')}</div>
  </section>${filmTopics.map(({id,title,films})=>`<section id="${id}" class="guide-section" data-film-group="${esc(title)}" aria-labelledby="${id}-title"><h2 id="${id}-title">${title}</h2><div class="guide-task-grid guide-walkthroughs">${films.map(([file,filmTitle,options])=>`<article data-film-key="${file}" data-film-title="${esc(filmTitle)}">${filmCard(file,filmTitle,options)}</article>`).join('')}</div></section>`).join('')}`;
}

export const guideStyles=`
.user-guide{--guide-blue:#2851cf;color:var(--bank-text,#172e4b)}.guide-hero{padding-top:85px;padding-bottom:45px}.guide-kicker{color:var(--bank-text-secondary,#526e90);font-size:11px;text-transform:uppercase;letter-spacing:.15em}.guide-hero h1{max-width:850px;font-size:clamp(42px,6.3vw,78px);font-weight:580;letter-spacing:-.055em;line-height:1.04;margin:24px 0}.guide-hero>p:not(.guide-kicker){max-width:680px;font-size:20px;line-height:1.65;color:var(--bank-text-secondary,#607a98)}.guide-tours{display:flex;gap:18px 28px;flex-wrap:wrap;margin-top:28px}.guide-tours a{font-size:13px;color:var(--guide-blue);text-decoration:none}.guide-jumps{display:flex;flex-wrap:wrap;gap:8px;margin:34px 0 0}.guide-jumps a{font-size:12px;line-height:1.5;text-decoration:none;border:1px solid var(--bank-line,#d5e0ef);padding:10px 15px;border-radius:22px;color:var(--bank-text-secondary,#456383)}.guide-jumps a:hover,.guide-jumps a:focus-visible{border-color:#2851cf;color:var(--bank-link,#2851cf);background:var(--bank-surface-raised,#eef3ff)}.guide-method{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));list-style:none;padding:24px 0;margin:0;border-top:1px solid var(--bank-line,#dce5ef);border-bottom:1px solid var(--bank-line,#dce5ef);gap:24px}.guide-method li{display:flex;gap:14px;font-size:13px;line-height:1.6;color:var(--bank-text-secondary,#597493)}.guide-method span{font-size:11px;color:var(--bank-link,#2851cf);padding-top:2px}.guide-method strong{display:block;color:var(--bank-text,#172e4b);font-weight:550}.guide-section{padding-top:58px;scroll-margin-top:90px}.guide-section>h2,.guide-manual>h2{font-size:clamp(29px,3.6vw,43px);font-weight:550;letter-spacing:-.035em;line-height:1.15;margin:0 0 13px}.guide-section>p,.guide-manual>p{font-size:16px;line-height:1.7;color:var(--bank-text-secondary,#607a98);margin:0 0 26px}.guide-task-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}.guide-task{border:1px solid var(--bank-line,#d8e3ef);border-radius:18px;padding:28px;background:linear-gradient(140deg,var(--bank-surface,#fff),var(--bank-surface,#f4f7fc));min-width:0}.guide-task-number{font-size:10px;letter-spacing:.12em;color:var(--bank-text-secondary,#6a85a5)}.guide-task h3{font-size:25px;letter-spacing:-.025em;font-weight:550;line-height:1.2;margin:12px 0}.guide-task>p{font-size:14px;line-height:1.65;color:var(--bank-text-secondary,#607a98);margin:0 0 22px}.guide-task dl{margin:0}.guide-task dt{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--bank-link,#2851cf);margin-top:17px}.guide-task dd{font-size:13px;line-height:1.75;color:var(--bank-text-secondary,#486582);margin:6px 0 0;overflow-wrap:anywhere}.guide-task>a{display:inline-flex;gap:12px;margin-top:23px;text-decoration:none;font-size:13px;color:var(--bank-link,#2851cf)}.guide-task a:focus-visible,.guide-tours a:focus-visible,.guide-chapters a:focus-visible{outline:2px solid #2851cf;outline-offset:5px}.guide-recovery{padding:28px;border-left:2px solid #2851cf;margin:45px 0 0;background:var(--bank-surface-raised,#edf3fc)}.guide-recovery h2{font-size:22px;font-weight:550;letter-spacing:-.02em;margin:0 0 12px}.guide-recovery p{font-size:14px;line-height:1.8;color:var(--bank-text-secondary,#526e90);max-width:900px;margin:0 0 15px}.guide-recovery a{font-size:13px;color:var(--bank-link,#2851cf);text-decoration:none}.guide-manual{padding-top:70px;padding-bottom:70px;scroll-margin-top:90px}.guide-manual-path{border-top:1px solid var(--bank-line,#d8e3ef)}.guide-manual-path:last-of-type{border-bottom:1px solid var(--bank-line,#d8e3ef)}.guide-manual-path>summary{cursor:pointer;list-style:none;padding:23px 34px 23px 0;position:relative;font-size:20px;line-height:1.4;letter-spacing:-.015em}.guide-manual-path>summary::-webkit-details-marker{display:none}.guide-manual-path>summary:after{content:'+';position:absolute;right:5px;top:24px;color:var(--bank-link,#2851cf)}.guide-manual-path[open]>summary:after{content:'−'}.guide-manual-path>p{font-size:14px;color:var(--bank-text-secondary,#607a98);line-height:1.7;margin:0 0 17px}.guide-chapters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 35px;list-style:none;margin:0;padding:0 0 25px}.guide-chapters li{min-width:0}.guide-chapters a{display:flex;justify-content:space-between;gap:16px;border-top:1px solid var(--bank-line,#e4ebf4);color:var(--bank-text,#36587f);font-size:14px;line-height:1.6;text-decoration:none;padding:15px 0}.guide-chapters span{color:var(--bank-link,#2851cf)}.guide-manual-note{font-size:13px!important;margin:25px 0 0!important}.guide-manual-note a{color:var(--bank-link,#2851cf);text-underline-offset:3px}@media(max-width:700px){.guide-hero{padding-top:45px;padding-bottom:30px}.guide-hero>p:not(.guide-kicker){font-size:18px}.guide-jumps{gap:7px}.guide-jumps a{font-size:11px;padding:9px 12px}.guide-method{grid-template-columns:1fr;gap:17px}.guide-task-grid,.guide-chapters{grid-template-columns:1fr}.guide-section{padding-top:43px}.guide-task{padding:24px}.guide-task h3{font-size:24px}.guide-task dd{font-size:14px}.guide-recovery{padding:22px}.guide-manual{padding-top:48px;padding-bottom:45px}.guide-manual-path>summary{font-size:18px}.guide-tours{gap:17px 22px}}@media print{.guide-jumps,.guide-tours{display:none}.guide-task{break-inside:avoid;background:var(--bank-surface,#fff)}.guide-task-grid{display:block}.guide-task{margin-bottom:20px}.guide-manual-path>summary:after{display:none}}
.guide-story{max-width:740px}.guide-walkthroughs article{min-width:0;scroll-margin-top:100px}.guide-walkthroughs p{margin:0 0 14px;color:var(--bank-text-secondary);line-height:1.65}.guide-walkthroughs .guide-film-page,.guide-film-page{margin:8px 0 0;font-size:13px}.guide-film-page a{color:var(--bank-link);text-underline-offset:.2em}
.guide-film-search{margin:20px 0 14px;max-width:640px}
@media (scripting:none){.guide-film-search{display:none}}
.guide-film-search label{display:block;margin-bottom:7px;font-size:13px;font-weight:600;color:var(--bank-text)}
.guide-film-search-field{display:flex;align-items:center;gap:10px;min-height:46px;padding:0 12px;border:1px solid var(--bank-line);border-radius:12px;background:var(--bank-surface);color:var(--bank-text-secondary)}
.guide-film-search-field:focus-within{border-color:var(--bank-link)}
.guide-film-search-field svg{flex:0 0 19px;width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round}
.guide-film-search-field input{width:100%;min-width:0;min-height:44px;padding:0;border:0;background:transparent;color:var(--bank-text);font:inherit;outline:none}
.guide-film-search-field input::-webkit-search-cancel-button{display:none}
.guide-film-search-field input::placeholder{color:var(--bank-text-secondary)}
.guide-film-search-field button{min-height:44px;padding:0 5px;border:0;background:none;color:var(--bank-link);font:inherit;cursor:pointer}
.guide-film-search-field button:focus-visible{outline:2px solid var(--bank-link);outline-offset:-2px}
.guide-film-search [role=status]:not(:empty){margin:8px 0 0;color:var(--bank-text-secondary);font-size:13px}
.guide-film-categories{margin:0 0 24px;gap:6px}
.guide-film-categories a{display:inline-flex;align-items:center;min-height:40px;padding:0 11px;border:1px solid transparent;border-radius:9px;color:var(--bank-text-secondary)}
.guide-film-categories [aria-current]{border-color:var(--bank-line);background:var(--bank-surface-raised);color:var(--bank-link)}
.user-guide [data-film-group][hidden],.user-guide [data-film-key][hidden]{display:none!important}

`;
export function guideContent(){return `${learnHeader()}<main id="main" class="user-guide" data-public-script="film-library" data-film-library data-film-index="/guide/films/search.json"><section class="learn-shell guide-hero"><p class="guide-kicker">Your Bankeiz user guide</p><h1>What would you <br>like to do?</h1><p>Send money. Get paid. Make an Original. Meet someone. Start with your task, follow the actual controls, then inspect the result.</p><nav class="guide-tours" aria-label="Ways to learn"><a href="/banking/">See the screens in action ↗</a><a href="/learn/">Explore how it works ↗</a><a href="/learn/guides/">Browse all guides ↗</a><a href="#guide-films">Watch films and walkthroughs ↓</a><a href="#guide-manual">Open the complete manual ↓</a></nav><nav class="guide-jumps" aria-label="Choose your task">${guideGroups.map(group=>`<a href="#guide-${group.id}">${esc(group.title)}</a>`).join('')}</nav></section><div class="learn-shell"><ol class="guide-method" aria-label="From task to evidence"><li><span>01</span><div><strong>Choose your task.</strong>Start with the outcome you need.</div></li><li><span>02</span><div><strong>Follow the controls.</strong>Know what to click and enter.</div></li><li><span>03</span><div><strong>Inspect the result.</strong>Keep the source and its evidence.</div></li></ol>${guideFilms()}${guideGroups.map(group=>`<section id="guide-${group.id}" class="guide-section"><h2>${esc(group.title)}</h2><p>${esc(group.summary)}</p><div class="guide-task-grid">${guideTasks.filter(task=>task.group===group.id).map(task=>`<article class="guide-task" data-guide-task="${task.id}"><span class="guide-task-number">${String(guideTasks.indexOf(task)+1).padStart(2,'0')} · YOUR NEXT STEP</span><h3>${esc(task.title)}</h3><p>${esc(task.why)}</p><dl><dt>Next click</dt><dd>${esc(task.click)}</dd><dt>Result</dt><dd>${esc(task.result)}</dd><dt>Inspect</dt><dd>${esc(task.evidence)}</dd></dl><a href="${guideArticleUrl(task.slug)}">Follow the complete steps <span aria-hidden="true">↗</span></a></article>`).join('')}</div></section>`).join('')}<aside class="guide-recovery"><h2>Keep the same attempt.</h2><p>If an outcome is not confirmed, use its saved check or recovery action before starting another. Your original payment, funding, transfer or publication retains its own reference and result.</p><a href="${guideArticleUrl('recovery')}">Find the matching recovery control ↗</a></aside><section id="guide-manual" class="guide-manual"><p class="guide-kicker">45 sourced operating chapters</p><h2>Every step.<br>The evidence behind it.</h2><p>The complete manual teaches the controls, inputs, result, inspection and recovery. Choose a subject for the practical steps or follow its source, math and receiving requirements in depth.</p>${guideManualPaths.map((path,index)=>`<details class="guide-manual-path"${index===0?' open':''}><summary>${esc(path.title)}</summary><p>${esc(path.summary)}</p><ul class="guide-chapters">${path.articles.map(article=>`<li><a data-guide-article="${article.slug}" href="${article.url}">${esc(article.title)}<span aria-hidden="true">↗</span></a></li>`).join('')}</ul></details>`).join('')}<p class="guide-manual-note">One canonical manual at <a href="https://docs.bankeiz.com/">docs.bankeiz.com</a>. Reading this guide opens no account and performs no financial operation.</p></section></div></main>${siteFooterHtml('/guide/')}`;}
