// Standalone authoring tool. Screens are the published read-only examples.
import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {guideFilmEntries} from './user-guide-page.mjs';
import {docsArticles} from '../src/content/banking-docs.mjs';
const work=process.env.CREATOR_AUDIO;
if(!work)throw Error('Set CREATOR_AUDIO to the empty movie workspace.');
const read=path=>readFile(path,'utf8');
const [source,css,lines]=await Promise.all([read('src/content/product-ui.generated.json'),read('public/learn/product-walkthrough.css'),read('scripts/bankeiz-tour.txt')]);
const topics=lines.split('\n').filter(line=>line.includes('|')).map(line=>line.split('|'));
const required=new Set(topics.map(([slug])=>slug));
for(const {slug} of docsArticles)if(!required.has(slug))throw Error('Uncovered chapter '+slug);
const {screens,css:rules}=JSON.parse(source);
const dir=pathToFileURL(resolve('public')+'/').href;
const fonts=['Regular','SemiBold'].map((style,i)=>'@font-face{font-family:Inter;font-weight:'+(i?600:400)+';src:url('+pathToFileURL(resolve('scripts/social/fonts/Inter-'+style+'.ttf')).href+')}').join('');
const file=work+'/screen.html';
const browser=await chromium.launch({executablePath:process.env.BANK_BROWSER_EXECUTABLE});
try{
 const page=await browser.newPage({viewport:{width:400,height:740},deviceScaleFactor:1.5});
 await page.route('**/*',route=>route.request().url().startsWith('file:')?route.continue():route.abort());
 for (const key of new Set(topics.flatMap(row=>row[3].split(',')))){
  if(!screens[key])continue;
  const html=screens[key].replaceAll('"/art/','"'+dir+'art/').replaceAll('"/films/','"'+dir+'films/');
  await writeFile(file,'<!doctype html><meta charset="utf-8"><style>body{margin:0}*{box-sizing:border-box}'+fonts+css+rules+' *{animation:none!important;transition:none!important}</style>'+html);
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('.product-screen').first().screenshot({path:work+'/screen-'+key+'.png',animations:'disabled',omitBackground:true});
 }
}finally{await browser.close();}
await writeFile(work+'/films.json',JSON.stringify(guideFilmEntries));
