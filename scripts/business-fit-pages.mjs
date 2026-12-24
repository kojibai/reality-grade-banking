import {dailyMoneyStories} from '../src/content/daily-money-stories.mjs';
import {productMoment} from './product-walkthrough.mjs';
import {clientWorkDemo} from './client-work-demo.mjs';
import {learnHeader} from './learn-template.mjs';
import {siteFooterHtml} from './site-footer.mjs';
import {businessFits,fitGroups,fitGoals,businessFitStart} from '../src/content/business-fits.mjs';
import {businessScene} from './business-scene.mjs';
import {fitOutcomeScene} from './business-fit-art.mjs';
import {openPersonalTwin,businessPriceCard,businessIncluded,businessBanking,businessFaq} from './business-page.mjs';
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const arrow='<span aria-hidden="true">↗</span>';
const twinExample={
 clients:'What was my last payment to Sam?',create:'What was the last payment I received?',expertise:'What is on my calendar?',
 operate:'What is on my calendar?',build:'I have 30 minutes. I need to call Sam (10 min), review a quote (20 min) and write a report (40 min).',personal:'What was the last payment I received?',
};
const fitPath=fit=>`/business/for/${fit.slug}/`;
const clientWorkFits={agencies:'marketing-agency',consultants:'consulting',freelancers:'web-design',designers:'brand-design',filmmakers:'video-production',developers:'software-development',coaches:'business-coaching',accountants:'bookkeeping',photographers:'photography',copywriters:'copywriting','virtual-assistants':'virtual-assistant'};
export function directoryContent(){return `${learnHeader()}<main id="main" class="business-page fit-directory" data-fit-directory data-public-script="business-fit">
 <section class="learn-shell fit-directory-hero"><h1>Make the money side<br>of your work easier.</h1><div><p>You know the payment questions and admin that keep following you home. Start there.</p><p>Find your kind of business and see how to get clearer about cash flow, make getting paid less work and reduce repeat financial admin.</p><a class="business-text-link" href="/business/">Explore the optional Business plan ${arrow}</a></div></section>
 <div class="learn-shell">${businessScene('context',['Your payments & commitments','The picture comes together','Your next money move'],{eager:true})}</div>
 <section class="learn-shell fit-directory-results" aria-labelledby="fit-directory-title"><h2 id="fit-directory-title">What would make the biggest difference?</h2><p class="fit-directory-note">Start with a result, or explore all ${businessFits.length} ways to put it to work.</p>
 <div class="fit-goals" role="group" aria-label="Choose a result"><button type="button" data-fit-goal="" aria-pressed="true">All results</button>${fitGoals.map(goal=>`<button type="button" data-fit-goal="${goal.id}" aria-pressed="false">${esc(goal.label)}</button>`).join('')}</div>
 <form class="fit-search" role="search"><label><span>Find your work or goal</span><input type="search" name="q" placeholder="Try agency, royalties, client payments…" aria-label="Find your work or goal" autocomplete="off"></label><label><span>Area of work</span><select name="group" aria-label="Area of work"><option value="">All areas</option>${fitGroups.map(group=>`<option value="${group.id}">${esc(group.label)}</option>`).join('')}</select></label><button type="reset">Clear filters</button></form>
 <p class="fit-count" role="status" aria-live="polite" data-fit-count>${businessFits.length} ways to put it to work</p>
 <div class="fit-list">${fitGroups.map(group=>`<section class="fit-group" data-fit-group><h3>${esc(group.label)}</h3><div>${businessFits.filter(fit=>fit.group===group.id).map(fit=>`<a data-fit data-group="${fit.group}" data-goal="${fit.story}" data-search="${esc([fit.label,fit.headline,fit.description,fit.pain].join(' ').toLowerCase())}" href="${fitPath(fit)}"><span class="fit-label">${esc(fit.label)}</span><h4>${esc(fit.headline)}</h4><p>${esc(fit.benefits[0][1])}</p>${arrow}</a>`).join('')}</div></section>`).join('')}</div>
 <p class="fit-empty" hidden data-fit-empty>No exact match yet. Try a broader word or clear the filters to explore the full directory.</p>
 </section>${businessBanking()}<section class="learn-shell business-close"><h2>Start with one question.</h2><p>Ask your Twin about a recent payment or what’s on your calendar.</p>${openPersonalTwin()}</section>
 </main>${siteFooterHtml('/fit/')}`;}
export function fitContent(fit){
 const related=businessFits.filter(other=>other.slug!==fit.slug&&other.group===fit.group).slice(0,3);
 return `${learnHeader()}<main id="main" class="business-page fit-page" data-coop data-business-start="${esc(JSON.stringify(businessFitStart(fit)))}">
 <section class="learn-shell business-hero fit-hero"><div class="business-intro"><a class="fit-back" href="/fit/">All ways to use Business ${arrow}</a><span class="fit-label">${esc(fit.label)}</span><h1>${esc(fit.headline)}</h1><p>${esc(fit.pain)}</p><a class="business-text-link" href="#your-work">See it in your work ${arrow}</a></div><div class="fit-question"><p>Ask your Twin</p><blockquote>“${twinExample[fit.group]}”</blockquote><span>Continue the conversation in Messages.</span>${openPersonalTwin()}</div></section>
 <section class="learn-shell fit-visual" aria-label="Business for ${esc(fit.label)}">${fitOutcomeScene(fit)}</section>
 <section id="your-work" class="learn-shell fit-story"><div><h2>${clientWorkFits[fit.slug]?'Start with the work.<br>Make the next step clear.':'Start with a real<br>money question.'}</h2><p>${esc(fit.scenario)}</p></div><div class="fit-question"><p>One useful place to begin</p><blockquote>“${esc(fit.question)}”</blockquote><span>Bring the context. Work through the answer. Keep the final say.</span></div></section>
 ${dailyMoneyStories[fit.slug]?productMoment({id:'fit-money-ui',example:fit.slug,title:esc(fit.headline),body:esc(dailyMoneyStories[fit.slug].outcomeLabel)+' Follow the original work, your instruction and the finished result in the same conversation.'}):''}
 ${clientWorkFits[fit.slug]?`<section class="learn-shell">${clientWorkDemo({id:'fit-'+fit.slug+'-client-work',scenarioId:clientWorkFits[fit.slug],intent:'proposal',title:'Try the brief.<br>Edit the actual draft.',body:'Open Workspace, move between Twin, Work and Context, then edit, preview and download the example file. This fictional conversation stays local; your own client work opens in Messages.'})}<nav class="business-core-links" aria-label="Explore client work"><a class="business-text-link" href="/proposals/">Prepare a client proposal ${arrow}</a><a class="business-text-link" href="/business/invoices/">Review a client invoice ${arrow}</a><a class="business-text-link" href="/business/client-management/">Keep the client relationship together ${arrow}</a><a class="business-text-link" href="/learn/resources/">Use a complete client-work template ${arrow}</a></nav></section>`:''}
 <section class="learn-shell fit-outcomes"><h2>What gets easier around your money.</h2><div>${fit.benefits.map(([title,copy],index)=>`<article><span>0${index+1}</span><h3>${esc(title)}</h3><p>${esc(copy)}</p></article>`).join('')}</div></section>
 <section class="learn-shell business-workflow"><h2>Your first useful session.</h2><ol>${fit.steps.map((step,index)=>`<li><span aria-hidden="true">0${index+1}</span><p>${esc(step)}</p></li>`).join('')}</ol><p class="business-context-note">Work from the information and permissions you provide. Review generated material and consequential proposals before using their supported actions.</p></section>
 ${businessIncluded(fit.description)}${businessBanking()}${businessFaq()}
 <section class="learn-shell fit-related"><h2>More of your work?</h2><nav>${related.map(other=>`<a href="${fitPath(other)}">${esc(other.label)} ${arrow}</a>`).join('')}<a href="/fit/">Explore every fit ${arrow}</a><a href="/business/">The complete offer ${arrow}</a></nav></section>
 <section class="learn-shell business-hero fit-close"><div class="business-intro"><span class="fit-label">Optional Business plan</span><h2>${esc(fit.benefits[0][0])}</h2><p>${esc(fit.benefits[0][1])}</p></div>${businessPriceCard(fit.benefits.map(([outcome])=>outcome))}</section>
 </main>${siteFooterHtml(fitPath(fit))}`;
}
