import {readFileSync,createReadStream} from 'node:fs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

// Build-time links from the accepted Showcase rows. A mobile rendition is
// playback only. Downloads always retain the published film with its proof.
let editions;
function originals(){
 return editions??=JSON.parse(readFileSync('scripts/film-originals.json','utf8'));
}
export function filmOriginal(media){
 const record=originals()[media];
 if(!record||!/^\/asset\/profile%3Abankeiz%3Aimported-[a-f0-9]{64}\/$/.test(record.path))throw Error('FILM_ORIGINAL_MISSING '+media);
 return record;
}

export const originalStyles=()=>readFileSync('public/learn/film-origin.css','utf8');
const icon=(size,path)=>`<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
const seal=icon(22,'M9 3.5a4.4 4.4 0 0 1 6 0 5 5 0 0 1 5.5 5.5 4.4 4.4 0 0 1 0 6 5 5 0 0 1-5.5 5.5 4.4 4.4 0 0 1-6 0A5 5 0 0 1 3.5 15a4.4 4.4 0 0 1 0-6A5 5 0 0 1 9 3.5Zm-1 8.6 2.6 2.6 5.5-5.5');
const arrow=icon(14,'M5 19 19 5M6 5h13v13');
const save=icon(16,'M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3');
export function filmLinks(media){
 const {path}=filmOriginal(media);
 const label=media==='/bankeiz-tour/day'?'Full film · @bankeiz':'Sealed by @bankeiz';
 return `<div class="film-origin"><a data-original href="${path}">${seal}<span>View Original${arrow}<small>${label}</small></span></a><a download="${media.split('/').pop()}.mp4" href="${media}.mp4" aria-label="Save Original">${save}Save</a></div>`;
}

// Keep the chapter shortcuts in the index already read by the player.
// No second catalog request, media prefetch or runtime proof lookup.
export async function bindFilmOriginals(outdir,films){
 const file=join(outdir,'bankeiz-tour/chapters.json');
 const index=JSON.parse(await readFile(file,'utf8'));
 const byChapter=new Map(films.map(({file,options})=>['watch-'+file.replace(/^bankeiz-/,''),options?.media??'/films/'+file]));
 byChapter.set('watch-intro','/creator-circle/intro');
 const media=['/bankeiz-tour/day'];
 for(const row of index.chapters){
  if(!row.id.startsWith('watch-'))continue;
  const key=byChapter.get(row.id);
  row.original=filmOriginal(key).path;
  media.push(key);
  byChapter.delete(row.id);
 }
 // New standalone releases have no timestamp in the sealed day film.
 // Validate their bindings and downloads alongside the original chapters.
 for(const {file,options} of films){
  if(!options?.standalone)continue;
  const id='watch-'+file.replace(/^bankeiz-/,'');
  if(!byChapter.has(id))throw Error('FILM_STANDALONE_CHAPTER_CONFLICT '+id);
  media.push(byChapter.get(id));
  byChapter.delete(id);
 }
 if(byChapter.size||media.length!==Object.keys(originals()).length)throw Error('FILM_ORIGINAL_COVERAGE');
 const paths=new Set(),sources=new Set();
 for(const key of media){
  const {path,sourceDigest,sha256}=filmOriginal(key);
  if(paths.has(path)||sources.has(sourceDigest)||!/^[a-f0-9]{64}$/.test(sourceDigest))throw Error('FILM_ORIGINAL_BINDING '+key);
  paths.add(path);sources.add(sourceDigest);
  const hash=createHash('sha256');
  for await(const part of createReadStream(join(outdir,key+'.mp4')))hash.update(part);
  if(hash.digest('hex')!==sha256)throw Error('FILM_ORIGINAL_CHANGED '+key);
 }
 const circle=await readFile(join(outdir,'creator-circle/index.html'),'utf8');
 if(!circle.includes(filmLinks('/creator-circle/intro')))throw Error('CREATOR_FILM_ORIGINAL_CHANGED');
 await writeFile(join(outdir,'learn/film-feed.js'),await filmFeedScript(films,media));
 await writeFile(file,JSON.stringify(index)+'\n');
 console.log('Matched '+media.length+' films to their sealed downloads and Showcase links.');
}

// Compile only the short public presentation list and controls. The full
// publisher inventory, proof resources and media stay out of player startup.
export async function filmFeedScript(films,media=Object.keys(originals())){
 const entries=new Map(films.map(f=>[f.options?.media??'/films/'+f.file,f]));
 const editions=media.map(key=>{
  const entry=entries.get(key);
  const title=entry?.title??(key==='/bankeiz-tour/day'?'A day with Bankeiz':'Creator Circle');
  const poster=entry?.options?.poster??(entry?key+'.webp':key==='/bankeiz-tour/day'?'/films/bankeiz-learn.webp':'/creator-circle/poster.webp');
  return {title,poster,media:key,path:filmOriginal(key).path,sourceDigest:filmOriginal(key).sourceDigest};
 });
 const [script,styles]=await Promise.all(['film-feed.mjs','film-feed.css'].map(name=>readFile(join('scripts',name),'utf8')));
 const code=script+'\nexport const showCreatorFilm=installFilmFeed('+JSON.stringify(editions)+','+JSON.stringify(styles)+');\nexport function init(){}\n';
 return code;
}
