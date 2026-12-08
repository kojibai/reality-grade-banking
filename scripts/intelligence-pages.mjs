import {chargedArtworkFeedback} from './charged-artwork.mjs';
import {agenticFinancePage} from '../src/content/agentic-finance.mjs';
import {intelligenceGuides,personalTwin,twinExperience} from '../src/content/intelligence-guides.mjs';
import {siteFooterHtml} from './site-footer.mjs';

const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const arrow='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';
const pillars=[
  ...intelligenceGuides,
  {path:agenticFinancePage.path,title:'Agentic Finance',statement:'Intelligence that puts your economic life to work.'},
];

function twinActions(){
  return `<div class="ti-actions"><a class="learn-button button-cobalt" href="${twinExperience}" data-intelligence-twin>Meet your Twin ${arrow}</a><a class="ti-link" href="${personalTwin}">Open your Twin ${arrow}</a></div>`;
}

export function intelligencePillars(currentPath){
  return `<nav class="learn-shell ti-pillars" aria-labelledby="twin-pillars-title">
    <div class="ti-pillar-intro">
      <h2 id="twin-pillars-title">${currentPath?'Explore Twin intelligence':'Intelligence that knows you.'}</h2>
      ${currentPath?'':'<p>Understands your relationships. Works toward your goals.</p>'}
    </div>
    <ul class="ti-pillar-list" role="list">${pillars.map(pillar=>{
      const content=`<div><strong>${esc(pillar.title)}</strong><span>${esc(pillar.statement)}</span></div>`;
      return pillar.path===currentPath
        ? `<li><div class="ti-pillar" aria-current="page">${content}</div></li>`
        : `<li><a class="ti-pillar" href="${pillar.path}">${content}${arrow}</a></li>`;
    }).join('')}</ul>
  </nav>`;
}

function continuityExample(page){
  const {example,slug}=page;
  const options=example.moments.map(moment=>({ ...moment, control:slug+'-'+moment.id }));
  return `<section class="ti-example-band" id="example"><div class="learn-shell ti-example-layout">
    <div class="ti-example-intro">
      <h2>${esc(example.heading)}</h2>
      <p>${esc(example.description)}</p>
      <p class="ti-example-note">Illustrative example with fictional people and records.</p>
    </div>
    <fieldset class="ti-example">
      <legend>${esc(example.legend)}</legend>
      <div class="ti-experience">
        ${options.map(({control},index)=>`<input class="ti-choice" type="radio" id="${control}" name="${slug}-example"${index===0?' checked':''}>`).join('')}
        <div class="ti-options">${options.map(({control,label})=>`<label for="${control}">${esc(label)}</label>`).join('')}</div>
        <div class="ti-panels">
          ${options.map(moment=>`<article class="ti-panel" aria-labelledby="${moment.control}-speaker">
            <header><span class="ti-avatar" aria-hidden="true">MC</span><div><strong>Maya’s Twin</strong><span>Alder Studio</span></div></header>
            <div class="ti-conversation">
              <div class="ti-question"><h3 id="${moment.control}-speaker">${esc(moment.speaker)}</h3><p>${esc(moment.question)}</p></div>
              <p class="ti-reply">${esc(moment.reply)}</p>
            </div>
            <dl><div><dt>Context available</dt><dd>${esc(moment.context)}</dd></div>
            <div><dt>What happens next</dt><dd>${esc(moment.outcome)}</dd></div></dl>
          </article>`).join('')}
        </div>
      </div>
    </fieldset>
  </div></section>`;
}

export function intelligenceArtwork({scene,src,alt,width=720,height=378,channelSpark=false},hero=false){
  const responsive=hero
    ? ` srcset="${src.replace('.webp','-600.webp')} 600w, ${src} 1024w" sizes="(max-width:780px) 92vw, 53vw" width="1024" height="683" fetchpriority="high"`
    : ` width="${width}" height="${height}" loading="lazy"`;
  return `<figure class="ti-art motion-region${hero?'':' ti-art--feature'}" data-af-scene="${scene}" aria-label="${esc(alt)}">
    <button class="af-glass" type="button" data-af-charge${channelSpark?' data-af-channel-spark':''} aria-label="${hero?'Pulse the glass sculpture':'Pulse this crystal'}">
      <span class="af-glass-frame">
        <img class="af-crystal-image" src="${src}"${responsive} alt="" decoding="async">
        ${chargedArtworkFeedback(scene)}
      </span>
    </button>
  </figure>`;
}

export function intelligenceContent(page,learnHeader){
  const {slug,title,headline,subtitle,introduction,artwork,artAlt,featureArt,sections,closing}=page;
  return `${learnHeader()}<main id="main" class="ti-page" data-intelligence-guide="${slug}">
    <section class="learn-shell ti-hero" aria-labelledby="twin-guide-title">
      <div class="ti-hero-copy">
        <p class="ti-topic">${esc(title)}</p>
        <h1 id="twin-guide-title">${esc(headline)}</h1>
        <p class="ti-subtitle">${esc(subtitle)}</p>
        ${twinActions()}
      </div>
      ${intelligenceArtwork({scene:slug,src:artwork,alt:artAlt},true)}
    </section>
    <div class="learn-shell ti-opening">${introduction.map(paragraph=>`<p>${esc(paragraph)}</p>`).join('')}</div>
    ${continuityExample(page)}
    <div class="learn-shell ti-stories">
      ${sections.map(section=>`<section><h2>${esc(section.title)}</h2><p>${esc(section.body)}</p><a class="ti-link" href="${section.link[0]}">${esc(section.link[1])} ${arrow}</a></section>`).join('')}
    </div>
    ${intelligencePillars(page.path)}
    <section class="ti-close"><div class="learn-shell ti-illustrated">
      <div><h2>${esc(closing)}</h2>${twinActions()}</div>
      ${intelligenceArtwork(featureArt)}
    </div></section>
  </main>${siteFooterHtml(page.path,{themeControl:true})}`;
}
