import {productMoment,agentWorkflowMoment,dailyMoneyWalkthrough} from './product-walkthrough.mjs';
import {outcomePages} from '../src/content/outcome-pages.mjs';
import {intelligenceArtwork} from './intelligence-pages.mjs';
import {agenticFinancePage} from '../src/content/agentic-finance.mjs';
import {learnFilm,learnHeader} from './learn-template.mjs';
import {siteFooterHtml} from './site-footer.mjs';
import {businessCheckout,businessPriceCard} from './business-page.mjs';
import {cooperativeConversation} from './twin-conversation.mjs';
export {outcomePages};
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const arrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
const link=(href,label,primary=false)=>`<a class="${primary?'learn-button button-cobalt':'op-text-link'}" href="${href}">${esc(label)}${arrow}</a>`;
const heading=lines=>lines.map(esc).join('<br>');
const agentBrain=intelligenceArtwork({
 scene:'finance-brain',
 src:'/learn/twin-intelligence/finance-brain.webp',
 alt:'A crystal brain sends light into an engraved Bankeiz proof tile.',
},true);
const outcomeCrystalCopy={
 fraud:'An inspection prism distinguishes a clouded receipt from the clear Bankeiz Original.',
 recover:'A glass key connects to the support holding the same engraved identity crystal.',
 'get-paid':'A crystal payment request, approval and receipt are joined on one rail.',
 proof:'A glass lens above a Bankeiz proof connects the original layers to its carried history.',
};

function outcomeCrystal(scene,alt,portrait=false){
 return intelligenceArtwork({scene,src:`/learn/twin-intelligence/${scene}.webp`,alt,width:portrait?640:900,height:portrait?960:600,channelSpark:true});
}

function illustratedStages(labels){
 return `<ul class="op-crystal-labels" aria-label="Illustrated stages">${labels.map(label=>`<li><strong>${esc(label)}</strong></li>`).join('')}</ul>`;
}

function outcomeHeroArt(page){
 return `<div class="op-crystal">${outcomeCrystal('outcome-'+page.key,outcomeCrystalCopy[page.key])}
  ${illustratedStages(page.visualLabels)}
  <p class="op-caption">Illustrative process · No account access, verification or financial action runs in this animation.</p></div>`;
}
function actions(page){if(page.key==='agent')return businessCheckout('Get Business')+link('#conversation','Talk to BJ');if(page.key==='proof')return link('/explore/','Inspect a proof object',true)+link('https://receiz.com/verify','Verify an original');if(page.key==='recover')return link('/','Open your existing account',true)+link('/learn/receiz-id/','Understand recovery');return link('/',page.key==='get-paid'?'Open your account':'Enter bank',true)+link(page.key==='get-paid'?'/learn/payment-requests/':'/proof/',page.key==='get-paid'?'How requests work':'What the proof establishes');}
function liveAgent(){let html=cooperativeConversation('together').replace('<div class="coop-conversation"','<div id="conversation" class="coop-conversation"');html=html.replace('Tell me what you create, what you need or who you want to bring together. We can work through how the proof-native economy fits your situation, then find a time with BJ if you would like.','Tell me what you’re working on and where you keep repeating yourself. We can work through what your own agent would need, then find a time with BJ if you would like.').replace('Your context.<br>A conversation that carries it.','Your work.<br>Your context.<br>A useful next step.').replace('What you create, own or contribute','The work you need to finish').replace('Who you want to share or build with','The people you want to help').replace('What you want to make easier','The context you want to keep').replace('The next step that matters to you','The next step you want ready');html=html.replace('BJ’s Twin Intelligence · His Receiz continuity · Your conversation','BJ’s Twin Intelligence · Connected here in Bankeiz').replace('The existing Receiz conversation, contact and calendar paths preserve the context under their native rules.','Your conversation, shared contact details and confirmed appointment stay connected under their native rules.').replace('BJ Klock’s Receiz calendar','BJ Klock’s connected calendar');html=html.replace('I want to share what I create','I want an agent with my context').replace('I create things people value. How can I share that value directly?','How would my own agent keep client conversations, work and payments connected across apps that follow the standard?').replace('I want to connect my community','Show me the continuity').replace('I bring people together. How could our community participate in the proof-native economy?','What can your real Twin remember from this conversation, and how can it arrange a meeting without asking me to fill in a form?').replace('Walk me through one real exchange','Help me find my next step').replace('Can you walk me through one supported proof-native exchange, from the original to the next person?','I want to understand where an agent would save me the most time. Can we work through my situation?');return `<section class="op-section op-live" id="try-it"><div class="learn-shell"><div class="op-section-heading"><p class="op-eyebrow">The actual experience. Right here.</p><h2>Don’t just read about it.<br>Talk to BJ.</h2><p>Meet BJ’s real Twin Intelligence here in Bankeiz, working from his own identity and configured context. Ask naturally. Share details when you choose. If you want to meet, work through the time and confirmation in the conversation.</p></div>${html}<p class="op-caption">You’re speaking with BJ’s Twin Intelligence. His private contact records and calendar are not displayed here. An appointment exists only after the native calendar confirms it.</p></div></section>`;}
function agentIdentities(){return `<section id="your-agents" class="op-section learn-shell op-agent-identities"><div class="op-section-heading"><p class="op-eyebrow">One for you. More for the work.</p><h2>Create unlimited agents.<br>Give each a real identity.</h2><p>Your clients. Your creative work. Your operations. Build an agent for each role, with its own identity, context and history.</p><ul class="op-identity-benefits"><li><strong>Know who you’re working with.</strong> Each agent has its own proof identity and owner binding.</li><li><strong>Keep what it learned.</strong> Supported history follows the same agent across apps that follow the standard.</li><li><strong>Give it the right job.</strong> Choose its context and authorized tools. Each agent keeps its own boundaries.</li></ul><p>Start with your agent in Bankeiz. Create additional agents through the existing developer tools.</p>${link('#conversation','Plan your agents with BJ')}</div><div class="op-agent-feature"><div class="op-agent-identity-art">${outcomeCrystal('agent-identities','Three distinct sapphire identities connect by glass channels to Bankeiz.',true)}<ul class="op-crystal-labels" aria-label="Example agents and their separate contexts"><li><strong>Clients</strong><span>Client context</span></li><li><strong>Creative</strong><span>Creative context</span></li><li><strong>Operations</strong><span>Operations context</span></li></ul></div><p class="op-crystal-anchor"><strong>Connected through Bankeiz</strong><span>Conforming apps and authorized tools</span></p><p class="op-caption">Illustrative agents and roles · Hosted Intelligence work and connected services follow their plan and usage terms.</p></div></section>`;}
function agentDailyDemo(){
 return `<section class="learn-shell op-agent-demo" id="money-demo">${dailyMoneyWalkthrough({id:'agent-daily-money',title:'Put your Twin to work.'})}<a class="op-text-link" href="${agenticFinancePage.path}#payment-flow">Follow the payment from request to receipt ${arrow}</a></section>`;
}
function agentWorkflow(){
 return `<section class="learn-shell op-agent-workflow"><div class="op-agent-feature">${outcomeCrystal('agent-workflow','A glass conversation record connects through an engraved Bankeiz seal to a receipt.')}${illustratedStages(outcomePages[0].visualLabels)}</div>${agentWorkflowMoment({id:'agent-money-ui',title:'Ask once.<br>See the whole result.',body:'New people found. Contacts saved with context. A call already in your calendar. The deposit received. Follow the same relationship from your first request to the payment record.'})}</section>`;
}
const filmsByOutcome={
 fraud:{label:'Payment safety films',films:[
  ['bankeiz-payment-confidence','Know before you approve'],
  ['bankeiz-spot-a-changed-copy','Spot a changed copy'],
 ],action:'/learn/earn-from-originals/#inspect-an-original'},
 recover:{label:'Recovery films',films:[
  ['bankeiz-recovery-story','Bring yourself with you'],
  ['bankeiz-recovery-walkthrough','Begin recovery with your saved Identity Record'],
 ]},
 agent:{label:'Agent films',films:[
  ['bankeiz-agent-story','Pick up where the work left off'],
  ['bankeiz-agent-walkthrough','Review an example before you approve'],
 ]},
 'get-paid':{label:'Get paid films',films:[
  ['bankeiz-get-paid','Get paid. Keep moving.'],
  ['bankeiz-share-a-checkout-link','Give customers one link to pay'],
 ]},
 proof:{label:'Proof inspection films',films:[
  ['bankeiz-open-the-proof','Why open the Original?'],
  ['bankeiz-inspect-a-public-original','How to inspect a public Original'],
 ]},
};
function outcomeFilms(key){
 const section=filmsByOutcome[key];
 if(!section)return '';
 return `<section class="learn-shell learn-films" aria-label="${section.label}">${section.films.map(([file,title])=>learnFilm(file,title)).join('')}${section.action?link(section.action,'Try the public proof check'):''}</section>`;
}
export function outcomeContent(page=outcomePages[0]){const agent=page.key==='agent';return `${learnHeader()}<main id="main" class="outcome-page ${agent?'business-page cooperative-suite':''}" data-outcome-page="${page.key}"${agent?' data-coop data-agentic-surface data-public-script="agentic-finance"':''}><section class="learn-shell op-hero"><div class="op-hero-copy">${agent?'':`<p class="op-eyebrow">${esc(page.eyebrow)}</p>`}<h1>${page.headline.map((line,i)=>`<span${i===page.headline.length-1?' class="op-accent"':''}>${esc(line)}</span>`).join('')}</h1><p class="op-lead">${esc(page.lead)}</p><div class="op-actions">${actions(page)}</div>${agent?'<p class="op-terms">Business · $149/month · Renews until cancelled.<br>Review your plan before paying.</p>':'<p class="op-terms">Reality-grade banking · Original proof. Deliberate authority.</p>'}</div>${agent?`<div class="af-hero-media">${agentBrain}</div>`:outcomeHeroArt(page)}</section><section class="op-promise learn-shell"><p>${esc(page.promise)}</p>${agent?link(agenticFinancePage.path,'Explore agentic finance')+link('/personalized-intelligence/','See how your Twin gets to know you'):''}</section>${outcomeFilms(page.key)}${agent?agentDailyDemo():''}<section id="how-it-works" class="op-section learn-shell"><div class="op-story"><div class="op-section-heading"><p class="op-eyebrow">See the difference.</p><h2>${heading(page.storyTitle)}</h2><p>${esc(page.storyLead)}</p></div><ol class="op-steps">${page.steps.map(([title,body],i)=>`<li><span>0${i+1}</span><div><h3>${esc(title)}</h3><p>${esc(body)}</p></div></li>`).join('')}</ol></div></section><section class="op-section op-tint"><div class="learn-shell"><div class="op-section-heading"><p class="op-eyebrow">What that changes for you.</p><h2>${agent?'Less to repeat.<br>More you can do.':page.key==='fraud'?'A source to inspect.<br>A decision you control.':page.key==='recover'?'Your original.<br>Your continuity.':page.key==='proof'?'A claim you can examine.<br>A history you can follow.':'A simpler next step.<br>A stronger record.'}</h2></div><div class="op-results">${page.results.map(([title,body],i)=>`<article><span class="op-result-mark" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><h3>${esc(title)}</h3><p>${esc(body)}</p></article>`).join('')}</div></div></section><section class="op-section learn-shell op-depth"><div><p class="op-eyebrow">Connected by reality-grade banking.</p><h2>${heading(page.detailTitle)}</h2></div><div><p class="op-lead">${esc(page.detail)}</p>${link(agent?'/id/':page.key==='proof'?'/learn/proof-objects/':page.key==='fraud'?'/protect/':page.key==='recover'?'/id/':'/learn/receipts/',agent?'See identity and agent continuity':page.key==='proof'?'Go deeper into proof objects':page.key==='fraud'?'See how your authority stays protected':page.key==='recover'?'Continue across apps':'Read the actual receipt')}</div></section>${agent?agentWorkflow()+agentIdentities()+liveAgent()+`<section class="op-section learn-shell op-offer"><div class="op-section-heading"><p class="op-eyebrow">The work. The relationships. One connected account.</p><h2>Put it to work<br>for your business.</h2><p>Understand your cash flow, prepare payment requests and follow-ups, and spend less time rebuilding the money story. Keep the client, work and payment context together, with your final say intact.</p>${link('/business/','See everything in Business')}${link('/fit/','Find your kind of work')}</div>${businessPriceCard(['Understand your money with the source in view','Prepare payment requests and follow-ups','Get repeat financial admin off your list']).replace('Opens your agent. Creates a Receiz ID if needed. Review before paying.','Opens your agent in Bankeiz. Review before paying.')}</section>`:''}<section class="op-section learn-shell op-faq"><div class="op-section-heading"><p class="op-eyebrow">A little clarity.</p><h2>The questions<br>that matter.</h2></div><div>${page.faq.map(([q,a])=>`<details><summary>${esc(q)}<span aria-hidden="true">+</span></summary><p>${esc(a)}</p></details>`).join('')}</div></section><section class="op-section learn-shell op-related"><div class="op-section-heading"><p class="op-eyebrow">The rest of the picture.</p><h2>Follow what matters<br>to you.</h2></div><nav aria-label="Related solutions">${page.related.map(([href,label])=>link(href,label)).join('')}</nav></section><section class="op-section op-close"><div class="learn-shell"><p class="op-eyebrow">Your identity. Your value. Connected.</p><h2>${agent?'Your next conversation.<br>Already a step ahead.':page.key==='fraud'?'Before you trust it.<br>Inspect it.':page.key==='recover'?'Keep your original.<br>Continue as yourself.':page.key==='proof'?'The original is there.<br>Open it.':'Make the next payment<br>easier to follow.'}</h2><div class="op-actions">${actions(page)}</div>${agent?'<p class="op-terms">$149/month · Renews until cancelled.</p>':''}</div></section></main>${siteFooterHtml(page.path,{themeControl:agent})}`;}
