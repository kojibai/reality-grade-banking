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
 const formats=campaigns.map(({format},i)=>
  `<button type="button" data-idea="${i}" aria-controls="brief-${i}" aria-pressed="${i===0}">${format}</button>`).join('');
 const scripts=campaigns.map(({format,title,hook,shots,script,remix,lesson,learn},i)=>
  `<article class="circle-brief" id="brief-${i}" aria-label="${format}">
    <div class="shot-list">
     <div class="label">0${i+1} / ${title}</div>
     <h3>“${hook}”</h3>
     <ol>${shots.map(shot=>`<li>${shot}</li>`).join('')}</ol>
     <a class="studio-film" href="/learn/#tour=${lesson}">
      <img loading="lazy" width="96" height="54" alt="" src="/films/bankeiz-${lesson.slice(6)}.webp">
      <span>Watch the walkthrough<strong>${learn} ↗</strong></span>
     </a>
    </div>
    <div class="post">
     <div class="label">Your script</div>
     <blockquote${i===0?' id="caption"':''}>${disclosure}\n\n${hook} ${script}</blockquote>
     <div class="post-actions"><button type="button" class="button" data-copy-script>Copy script</button>
     <a class="under" href="/#account/profile/creators">Get my invite ↗</a></div>
     <p class="minor">Make it yours · ${remix}</p>
    </div>
   </article>`).join('');
 return `<section class="shell studio" id="studio">
 <div id="kit">
  <div class="studio-intro">
   <div>
    <div class="label"><i></i> Bankeiz Creator Circle</div>
    <h2>Keep the creator<br><em>in the story.</em></h2>
    <p>Imagine someone finds your work on its hundredth repost. Can they find you? Can they see where it started? Can they buy the print, book the session or commission the next piece?</p>
    <p>That’s the economy we’re building together. Every time you share a signed Original, you give the next person a way to check its history. Your Bankeiz profile gives them a way to support you directly.</p>
    <div class="studio-links"><a class="button" href="/creator-circle/creator-kit.pdf" download="Bankeiz-Creator-Kit.pdf">Download kit <span>↓</span></a><a class="under" href="/#account/profile/creators">Open my studio ↗</a></div>
   </div>
   <div class="studio-invite">
    <img loading="lazy" width="1280" height="720" alt="A brush laying down the first strokes of a painting" src="/films/bankeiz-earn-from-originals.webp">
    <div class="label">Your first assignment</div>
    <h3>Show the part nobody saw.</h3>
    <p>Find the voice memo, pencil line or frame that started it. Cut to the finished piece. Open its Original. Ask a fan what they noticed, then make their answer the start of your next post.</p>
   </div>
  </div>
  <div class="studio-guide studio-prep">
   <details><summary>Before you hit record</summary>
    <p><strong>Choose one audience.</strong> A fan wants the story behind a piece. A buyer wants the price and what arrives. A fellow creator wants to see the steps. Give each post one clear job.</p>
    <p><strong>Prepare the Original.</strong> Choose Create an asset in Creator Circle. Use work you can share publicly. Seal it, sign the specific Original and check the public view before filming. Credit collaborators and get permission to feature them.</p>
    <p><strong>Frame the shot.</strong> Shoot vertical video at 9:16. Keep captions clear of the app controls. Start with the work already in frame. Pause on the result long enough to read it with the sound off.</p>
    <p><strong>Use your own voice.</strong> Tell the story in your words. Use audio you have permission to share. Keep private messages, Identity Records, recovery details and balances out of the recording.</p>
   </details>
   <details><summary>How to share your invite</summary>
    <p><strong>Get the right link.</strong> Open Your Receiz ID → Creator Circle → Copy link. Use that exact link in a sticker, bio or pinned reply. For a live audience, choose Save QR. Test it on another phone.</p>
    <p><strong>Be clear from the start.</strong> Put “${disclosure}” first. Say it out loud in videos and show it on screen. Repeat it when you share the invite live. Use the platform’s paid partnership tools where applicable.</p>
    <p><strong>Give fans a choice.</strong> “Curious how I set this up? Open my Bankeiz profile and choose my invite to see the plans. You can stay on the free plan.” If they upgrade, they should check the invite code in the same tab before paying.</p>
    <p><strong>Keep the numbers straight.</strong> A sale of your work and a referral are separate. Only qualifying new paid plans earn a commission. Receiz applies a 45-day hold. Only Paid confirms a payout. Never promise income or describe an Original’s calculated value as available cash.</p>
   </details>
  </div>
  <div class="label">The creator kit</div>
  <h3 class="studio-title">Give fans <em>the first move.</em></h3>
  <p>Choose a format. Give people a vote, a puzzle or something they can try for themselves.</p>
  <div class="topics" role="group" aria-label="Choose a post format">${formats}</div>
  <p class="minor">Show the disclosure from the first frame and say it up front on video. Keep it first in the caption. Share only public work and leave private details off screen.</p>
 </div>
 <div class="briefs">${scripts}</div>
 <div class="studio-guide">
 <details><summary>Your first week</summary>
 <p><strong>Day 1 · Prepare the reveal.</strong> Seal a piece you want public. Open your profile invite in a private window. Check the Original, the offer and the invite before you record.</p>
 <p><strong>Day 2 · Let fans choose.</strong> Post the cover vote. Start with both options in frame. Caption the reveal and put your profile link where viewers can tap it.</p>
 <p><strong>Days 3–4 · Film the answer.</strong> Take one question from the replies and show the exact tap that answers it. Ask permission before featuring anyone’s comment.</p>
 <p><strong>Days 5–6 · Try it live.</strong> Rehearse on a second device, then let viewers choose the Original you check. End on your QR. Put the disclosure beside the link.</p>
 <p><strong>Day 7 · Review the week.</strong> Refresh activity in Creator Circle. Compare clicks and paid signups with the questions people asked. Try a different opening shot next time and keep the offer the same.</p>
 <p><strong>Pass it on.</strong> Invite another creator to show their first version. Link to their Original with permission and tell your audience what you noticed about their process.</p></details>
 <details><summary>What to say when fans ask</summary>
 <p>“Where’s the Original?” Start on my Bankeiz profile. Open the piece and look for its history. You can check the signature yourself.</p>
 <p>“Can I try it?” Joining Creator Circle is free. If a plan fits, open my Bankeiz profile link, choose the invite and review the plan in the same tab. Your price stays the same.</p>
 <p>“Do you get paid?” I earn a commission on qualifying plan upgrades through my link. A click or a free account doesn’t earn me a commission.</p></details>
 </div>
 <div class="tools"><a href="/#account/profile/creators">Get my profile QR ↗</a><a href="/learn/#tour=economy">Full walkthrough ↗</a><a href="/guide/">All films and guides ↗</a><a href="/learn/#tour=creator-circle">Creator lesson ↗</a></div>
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
