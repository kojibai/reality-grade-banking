import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {originalStyles} from './film-originals.mjs';
import postcss from 'postcss';
import {docsArticles} from '../docs-app/content.mjs';
import {docsDocument} from '../docs-app/renderer.mjs';
import {learnHeader} from './learn-template.mjs';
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
export async function writeFilmRoutes(outdir,filmPaths){
 const [docsCss,circleCss,circle,handover,films]=await Promise.all([
  readFile('docs-app/styles.css','utf8'),readFile('public/creator-circle/circle.css','utf8'),
  readFile('public/creator-circle/index.html','utf8'),
  readFile(join(outdir,'learn/resources/project-handover/index.html'),'utf8'),
  Promise.all(filmPaths.map(path=>readFile(join(outdir,path,'index.html'),'utf8')))
 ]);
 const styles={
  manual:scope(docsCss,'.film-manual')+'.film-manual .docs-layout{display:block;max-width:1050px;margin:auto}.film-manual section{scroll-margin-top:140px}.film-manual .film-reference{display:inline-block;margin-bottom:22px}',
  circle:scope(originalStyles()+circleCss,'.film-circle'),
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
 const creator=documentParts(circle),project=documentParts(handover);
 entries['/creator-circle/']=['circle',creator.head,creator.body.replaceAll('="./','="/creator-circle/')];
 entries['/learn/resources/project-handover/']=['handover',project.head,project.body];
 films.forEach((html,index)=>{
  const {head,body}=documentParts(html);
  entries[filmPaths[index]]=['watch',head,body];
 });
 const code=`import {initCircle} from '/creator-circle/circle.js';
const entries=${JSON.stringify(entries)}, styles=${JSON.stringify(styles)};
const header=${JSON.stringify(learnHeader())},footer=${JSON.stringify(siteFooterHtml('/learn/'))};
function activate(){
 const circle=document.querySelector('.film-circle');
 if(circle)initCircle(circle);
}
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
 window.addEventListener('receiz-learn:page',activate);
}`;
 await writeFile(join(outdir,'learn/film-routes.js'),code);
}
