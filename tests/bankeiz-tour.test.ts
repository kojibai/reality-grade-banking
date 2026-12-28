import {readFileSync,statSync} from 'node:fs';
import {expect,it} from 'vitest';
import {guideFilmEntries} from '../scripts/user-guide-page.mjs';
import index from '../public/bankeiz-tour/chapters.json';
import {docsArticles} from '../src/content/banking-docs.mjs';

it('includes the operating manual and every film in a single searchable, captioned timeline',()=>{
 const {chapters,duration}=index;
 const ids=new Set(chapters.map(c=>c.id));
 expect(ids.size).toBe(chapters.length);
 for(const article of docsArticles)expect(ids.has(article.slug),article.slug).toBe(true);
 const topics=readFileSync('scripts/bankeiz-tour.txt','utf8').split('\n').filter(x=>x&&!x.startsWith('#'));
 expect(chapters.map(c=>c.id)).toEqual(topics.map(x=>x.startsWith('+')?'watch-'+x.slice(1):x.split('|')[0]));
 const cues=Array.from(readFileSync('public/bankeiz-tour/day.en.vtt','utf8').matchAll(/^(\d+):(\d+):([\d.]+) -->/gm),m=>+m[1]*3600 + +m[2]*60 + +m[3]);
 expect(chapters[0].start).toBe(0);
 for(const [i,row] of chapters.entries()){
  const end=chapters[i+1]?.start??duration;
  expect(cues.some(t=>t>=row.start&&t<end),row.id).toBe(true);
  expect(row.href).toMatch(/^\/[^/]/);
  expect(row.action.trim()).toBeTruthy();
 }
 expect(statSync('public/bankeiz-tour/day.mp4').size).toBeLessThan(99_000_000);
});
it('illustrates each signup at its own rate, including annual plans and the ceiling',async()=>{
 const url='data:text/javascript;base64,'+readFileSync('public/creator-circle/examples.js').toString('base64');
 const {illustration}=await import(/* @vite-ignore */url);
 expect(illustration('business','month',1).total).toBe(3725);
 expect(illustration('business','month',5).total).toBe(19370);
 expect(illustration('premium','year',1).total).toBe(1980);
 expect(illustration('pro','month',40).last).toBe(50);
 expect(()=>illustration('unknown','month',1)).toThrow();
});
it('keeps a distinct source, download and asset route for every film',()=>{
 const records=Object.values(JSON.parse(readFileSync('scripts/film-originals.json','utf8')) as Record<string,{path:string;sourceDigest:string;sha256:string}>);
 const standalone=guideFilmEntries.filter(f=>f.options?.standalone).map(f=>f.file);
 expect(standalone).toEqual(['bankeiz-drive']);
 expect(index.chapters.some(c=>c.id==='watch-drive')).toBe(false);
 expect(records.length).toBe(index.chapters.filter(c=>c.id.startsWith('watch-')).length+1+standalone.length);
 expect(records).toContainEqual({path:'/asset/profile%3Abankeiz%3Aimported-d0cc5223974f8b0f02398fb224620e8a4119f9472a3c358431cb609bff8b7128/',sourceDigest:'a322f8c2fc921d446e8056670221703c75071601f2049d35c9126e871be16df5',sha256:'ba1fea675403aa5c355d44e58db1481e2511d3b400b704657acc7c904ecfc123'});
 for(const key of ['path','sourceDigest','sha256'] as const)expect(new Set(records.map(row=>row[key])).size).toBe(records.length);
 const circle=readFileSync('public/creator-circle/index.html','utf8');
 expect(circle.match(/data-original href=/g)).toHaveLength(1);
 expect(circle).toContain('data-open-circle-film');
 expect(circle).not.toContain('<dialog id="player"');
 expect(circle).toContain('download="intro.mp4" href="/creator-circle/intro.mp4"');
});

it('pairs each Creator kit script with its real film and the same disclosed caption used in the app',async()=>{
 const {creatorPage}=await import('../scripts/film-routes.mjs');
 const {campaigns,disclosure}=await import('../src/content/creator-playbook.mjs');
 const {content}=await creatorPage();
 expect(content.match(/class="circle-brief"/g)).toHaveLength(6);
 expect(new Set(campaigns.map(c=>c.hook)).size).toBe(6);
 for(const campaign of campaigns){
  expect(campaign.shots).toHaveLength(3);
  expect(content).toContain(disclosure+'\n\n'+campaign.hook+' '+campaign.script);
  expect(content).toContain('/learn/#tour='+campaign.lesson);
  expect(index.chapters.some(chapter=>chapter.id===campaign.lesson)).toBe(true);
  expect(statSync('public/films/bankeiz-'+campaign.lesson.slice(6)+'.webp').size).toBeGreaterThan(0);
 }
});
