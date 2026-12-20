import {filmLinks,originalStyles} from './film-originals.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const entities={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const escape=value=>String(value).replace(/[&<>"']/g,character=>entities[character]);

export function filmWatchPath(file){
 return '/guide/films/'+file.replace(/^bankeiz-/,'')+'/';
}

function captionParagraphs(vtt){
 return vtt.trim().split(/\r?\n[\t ]*\r?\n/).flatMap(block=>{
  const lines=block.split(/\r?\n/),timing=lines.findIndex(line=>line.includes(' --> '));
  if(timing<0)return [];
  const text=lines.slice(timing+1).join(' ').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
  return text?[text]:[];
 });
}

export async function writeFilmWatchPages({outdir,origin,films}){
 const metadata=JSON.parse(await readFile(new URL('./film-watch-metadata.json',import.meta.url),'utf8'));
 const paths=[],entries=[],search={};
 for(const {file,title,options} of films){
  if(!/^[a-z0-9-]+$/.test(file)||!title||paths.includes(filmWatchPath(file)))throw Error('INVALID_FILM_WATCH_ENTRY');
  const {published,durationSeconds}=metadata[file]??{};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(published??'')||!Number.isInteger(durationSeconds)||durationSeconds<1)throw Error('FILM_WATCH_METADATA_MISSING: '+file);
  const media=options?.media??'/films/'+file,poster=options?.poster??media+'.webp';
  const paragraphs=captionParagraphs(await readFile('public'+media+'.en.vtt','utf8'));
  if(!paragraphs.length)throw Error('FILM_WATCH_TRANSCRIPT_MISSING: '+file);
  const description=paragraphs.slice(0,3).join(' ');
  search[file]=paragraphs.join(' ');
  const path=filmWatchPath(file),canonical=origin+path,video=origin+media+'.mp4',thumbnail=origin+poster;
  const data={'@context':'https://schema.org','@type':'VideoObject',name:title,description,thumbnailUrl:[thumbnail],uploadDate:published,duration:'PT'+durationSeconds+'S',contentUrl:video,inLanguage:'en',url:canonical};
  const schema=JSON.stringify(data).replaceAll('<','\\u003c');
  const text=escape(title),summary=escape(description);
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
   '<meta name="color-scheme" content="light dark"><title>'+text+' | Bankeiz</title><meta name="description" content="'+summary+'">'+
   '<link rel="canonical" href="'+canonical+'"><meta property="og:type" content="video.other"><meta property="og:title" content="'+text+'">'+
   '<meta property="og:description" content="'+summary+'"><meta property="og:url" content="'+canonical+'"><meta property="og:image" content="'+thumbnail+'">'+
   '<script type="application/ld+json">'+schema+'</script><style>'+
   ':root{color-scheme:light dark;font-family:system-ui,sans-serif;background:#f7f9fd;color:#172e4b}body{margin:0}a{color:#284dbd;text-underline-offset:.2em}main{max-width:60rem;margin:auto;padding:clamp(1rem,4vw,3rem);box-sizing:border-box}h1{font-size:clamp(2rem,6vw,3.5rem);line-height:1.08;letter-spacing:-.035em;margin:1.3rem 0}video{display:block;width:100%;aspect-ratio:16/9;border-radius:1rem;background:#081527}article{max-width:44rem;margin:2rem 0;line-height:1.65}h2{font-size:1.15rem}@media(prefers-color-scheme:dark){:root{background:#081527;color:#eef4ff}a{color:#aabaff}}'+
   originalStyles()+'</style></head><body><main><nav aria-label="Film navigation"><a href="/guide/#guide-films">Films and walkthroughs</a></nav><h1>'+text+'</h1>'+
   '<video aria-label="'+text+'" width="1280" height="720" controls playsinline preload="none" poster="'+poster+'"><source src="'+media+'.mp4" type="video/mp4">'+
   '<track kind="captions" src="'+media+'.en.vtt" srclang="en" label="English" default></video>'+filmLinks(media)+'<article><h2>Transcript</h2>'+
   paragraphs.map(paragraph=>'<p>'+escape(paragraph)+'</p>').join('')+'</article></main><script type="module" src="/learn/film-feed.js"></script></body></html>';
  await mkdir(join(outdir,path),{recursive:true});
  await writeFile(join(outdir,path,'index.html'),html);
  paths.push(path);
  entries.push('<url><loc>'+canonical+'</loc><video:video><video:thumbnail_loc>'+thumbnail+'</video:thumbnail_loc><video:title>'+text+'</video:title><video:description>'+summary+'</video:description><video:content_loc>'+video+'</video:content_loc><video:duration>'+durationSeconds+'</video:duration><video:publication_date>'+published+'</video:publication_date></video:video></url>');
 }
 await writeFile(join(outdir,'guide/films/search.json'),JSON.stringify(search)+'\n');
 await writeFile(join(outdir,'video-sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">'+entries.join('')+'</urlset>');
 return paths;
}
