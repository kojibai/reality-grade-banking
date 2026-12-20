import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {campaigns,disclosure} from '../src/content/creator-playbook.mjs';
import {originalStyles} from './film-originals.mjs';
import postcss from 'postcss';
import {docsArticles} from '../docs-app/content.mjs';
import {docsDocument} from '../docs-app/renderer.mjs';
import {learnHeader} from './learn-template.mjs';
import {renderToStaticMarkup} from 'react-dom/server';
import {footerThemeControl} from '../branding/site-footer.mjs';
import {siteFooterHtml} from './site-footer.mjs';

// Only the film entrances consume these additional reading views. Keep them
// outside the startup catalog and let the normal public router own history.
function scope(css,selector){
 const sheet=postcss.parse(css);
 sheet.walkRules(rule=>{
  if(/keyframes$/.test(rule.parent?.name??''))return;
  rule.selectors=rule.selectors.map(s=>/^(?:html|:root|body)\b/.test(s)?
    s.replace(/^(?:html|:root|body)\b/,selector):selector+' '+s);
 });
 return sheet.toString();
}
function documentParts(html){
 const head=html.match(/<head>([\s\S]*?)<\/head>/)[1];
 return {
  head:head.replace(/<style\b[^>]*>[\s\S]*?<\/style>|<script(?! type="application\/ld\+json")[^>]*>[\s\S]*?<\/script>|<link rel="stylesheet"[^>]*>/g,''),
  body:html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1]
 };
}
function creatorStudio(){
 const scripts=campaigns.map(({format,title,hook,shots,script,remix,lesson,learn})=>
  `<details class="circle-brief"><summary><span>${format}</span>${title}</summary>
  <p>${shots}</p><blockquote>${disclosure}\n\n${hook} ${script}</blockquote>
  <div><button class="under" data-copy-script>Copy script</button><a href="/learn/#tour=${lesson}">${learn} ↗</a></div>
  <p class="minor">Make it yours · ${remix}</p></details>`).join('');
 return `<section class="shell studio" id="studio"><div class="label"><i></i> Creator studio</div>
 <h2>One idea.<br><em>Six ways to tell it.</em></h2>
 <p>Create an asset on Bankeiz first. Check the public Original, then show it in your post. Say and show the disclosure up front and include your profile invite.</p>
 <div class="briefs">${scripts}</div>
 <details><summary>Your first week</summary>
 <p><strong>Day 1</strong> · Seal one piece you want public. Open your profile in a private window. Check the Original, price, contact path and invite. Pick one question your audience already asks.</p>
 <p><strong>Days 2–3</strong> · Record a short answer. Put the result first. Add captions, the disclosure and one invitation. Share it where people asked.</p>
 <p><strong>Days 4–5</strong> · Turn a reply into a walkthrough. Show how to choose the invite before upgrading. Use your QR in person or a link sticker online.</p>
 <p><strong>Days 6–7</strong> · Check clicks and paid signups. Few clicks? Change the opening shot. Clicks without signups? Show who the plan fits and what it costs. Keep the rest the same to see what helps.</p></details>
 <details><summary>Answer the follow-up</summary>
 <p>“Is it free?” Joining Creator Circle is free. Qualifying new paid plans earn the referral commission.</p>
 <p>“What do I tap?” Open my profile link, choose the invite and review the plans. Stay in that tab for checkout. Your price stays the same.</p>
 <p>“When do you earn?” Receiz records a pending commission on an eligible purchase. Only a Paid entry confirms a payout.</p></details>
 <div class="tools"><a href="/#account/profile/creators">Personalize a script ↗</a><a href="/guide/">All films and guides ↗</a><a href="/learn/#tour=creator-circle">Creator lesson ↗</a></div>
 </section>`;
}
export async function creatorPage(){
 const [css,html]=await Promise.all(['circle.css','index.html'].map(file=>readFile('public/creator-circle/'+file,'utf8')));
 const {head,body}=documentParts(html);
 return {title:'Creator Circle | Bankeiz',head:head+'<link rel="modulepreload" href="/learn/film-feed.js"><link rel="modulepreload" href="/creator-circle/circle.js"><link rel="preload" as="image" href="/creator-circle/poster.webp"><style data-public-page-style="film-circle">html.learn-surface #public-learn-root:has(>.film-circle){padding-top:0}html.learn-surface:has(.film-circle){scroll-padding-top:20px}'+scope(originalStyles()+css,'div.film-circle')+'</style>',
  content:'<div class="film-circle" data-public-script="../creator-circle/circle">'+body.replace('<!-- creator-studio -->',creatorStudio()).replace('<!-- circle-theme -->',renderToStaticMarkup(footerThemeControl()))+'</div>'};
}

export async function writeFilmRoutes(outdir,filmPaths){
 const [docsCss,handover,films]=await Promise.all([
  readFile('docs-app/styles.css','utf8'),
  readFile(join(outdir,'learn/resources/project-handover/index.html'),'utf8'),
  Promise.all(filmPaths.map(path=>readFile(join(outdir,path,'index.html'),'utf8')))
 ]);
 const styles={
  manual:scope(docsCss,'.film-manual')+'.film-manual .docs-layout{display:block;max-width:1050px;margin:auto}.film-manual section{scroll-margin-top:140px}.film-manual .film-reference{display:inline-block;margin-bottom:22px}',
  handover:scope(handover.match(/<style data-client-work-library>([\s\S]*?)<\/style>/)[1],'.film-handover'),
  watch:scope(films[0].match(/<style>([\s\S]*?)<\/style>/)[1],'.film-watch')
 };
 const entries={};
 // Use the complete authored article. The independent manual retains its
 // own search and navigation, and remains directly reachable from the reader.
 for(const article of docsArticles){
  const {head,body}=documentParts(docsDocument(article,{base:'/docs/'}));
  const main=body.match(/<main id="main">[\s\S]*?<\/main>/)[0];
  const canonical=head.match(/<link rel="canonical" href="([^"]+)"/)[1];
  entries['/docs/'+article.slug+'/']=['manual',head,'<div class="docs-layout">'+main.replace('<main id="main">','<main id="main"><a class="film-reference" href="'+canonical+'">Open in documentation →</a>')+'</div>'];
 }
 const project=documentParts(handover);
 entries['/learn/resources/project-handover/']=['handover',project.head,project.body];
 films.forEach((html,index)=>{
  const {head,body}=documentParts(html);
  entries[filmPaths[index]]=['watch',head,body];
 });
 const code=`const entries=${JSON.stringify(entries)}, styles=${JSON.stringify(styles)};
const header=${JSON.stringify(learnHeader())},footer=${JSON.stringify(siteFooterHtml('/learn/'))};
export function init(){
 const pages=document.getElementById('receiz-navigation')?.pages;
 if(!pages)return;
 for(const [path,[kind,meta,body]] of Object.entries(entries)){
  if(pages[path])continue;
  const manual=kind==='manual';
  pages[path]={
   get head(){return meta+'<style data-public-page-style="film-'+kind+'">'+styles[kind]+'</style>';},
   get content(){return (manual?header:'')+'<div class="film-'+kind+(kind==='handover'?' client-library':'')+'">'+body+'</div>'+(manual?footer:'');}
  };
 }

}`;
 await writeFile(join(outdir,'learn/film-routes.js'),code);
}
