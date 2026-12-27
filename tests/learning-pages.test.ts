import {expect,it} from 'vitest';
import {learningPages,learningPath,assetCategories} from '../src/content/learning-pages.mjs';
import {publicPages} from '../scripts/public-page-metadata.mjs';
// @ts-expect-error Public build templates are ESM.
import {learnArticle} from '../scripts/learn-template.mjs';
import {readFileSync} from 'node:fs';

it('publishes distinct complete guides with resolving related destinations',()=>{
 const routes=new Set(publicPages.map((page:{path:string})=>page.path));
 expect(new Set(learningPages.map(learningPath)).size).toBe(learningPages.length);
 for(const page of learningPages){
  expect(routes.has(learningPath(page)),page.title).toBe(true);
  expect(page.sections.length,page.title).toBeGreaterThanOrEqual(5);
  expect(page.sections.map(section=>section[1]).join(' ').split(/\s+/).length,page.title).toBeGreaterThanOrEqual(170);
  for(const related of page.related)expect(routes.has(related.split('#')[0]),`${page.title}: ${related}`).toBe(true);
  const html=learnArticle(page,learningPages,(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;'));
  expect(html).toContain('<h1>');expect(html).toContain('Method, sources and assessment');
 }
 expect(assetCategories.map(category=>category.label)).not.toContain('Collectibles');
 expect(assetCategories.map(category=>category.label)).not.toContain('Proofs');
});

it('explains connected creation and offline receipt without implying device qualification or unconfirmed spendability',()=>{
 const notes=learningPages.find(page=>page.slug==='notes')!;
 const copy=notes.sections.flat().join(' ');
 expect(copy).toContain('does not require a custody conformance Face ID prompt');
 expect(copy).toContain('verified, received and passed on while everyone stays offline');
 expect(copy).toContain('only the final holder needs to connect');
 expect(copy).toContain('Until the deposit is confirmed, its value appears in Received Notes.');
 expect(copy).toContain('conforming protected');
 expect(copy).toContain('Settlement Note');
 expect(copy).toContain('exact Reserve and Settlement funding composition');
});

it('keeps public guide interactions free of account transport and financial execution',()=>{
 const js=readFileSync('public/learn/economy.js','utf8').split('// Guide enhancements')[1];
 expect(js).toContain('data-learning-step');expect(js).toContain('data-example-input');
 expect(js).not.toMatch(/fetch\(|navigator\.credentials|\.request\(/);
});

it('publishes a payment setup guide with an implementation reference and the current Note boundary',()=>{
 const page=learningPages.find(page=>page.slug==='get-paid')!;
 const html=learnArticle(page,learningPages,(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'));
 expect(html).toContain('data-scene="get-paid"');
 expect(html).toContain('institution/accept-payments.md');
 expect(html).toContain('legacy Wallet Note');
 expect(html).toContain('does not inherit the optional amount');
 expect(html).not.toContain('<iframe');
 const developers=learningPages.find(page=>page.slug==='developers')!;
 const developerHtml=learnArticle(developers,learningPages,(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'));
 expect(developerHtml).toContain('institution/examples/merchant-checkout.ts');
 expect(developerHtml).toContain('Accept a payment');
 expect(developerHtml).toContain('Go beyond checkout');
});

it('explains Drive sharing boundaries and opens the existing workspace',()=>{
 const page=learningPages.find(p=>p.slug==='drive')!;
 expect(learningPath(page)).toBe('/learn/drive/');
 const html=learnArticle(page,learningPages,(s:string)=>s);
 for (const term of ['Keep private in this folder','Specific Receiz IDs','Can edit','Restore from image','original PNG','href="/drive"','data-scene="drive"','data-film-src="/films/bankeiz-drive"','href="/guide/films/drive/"','href="/asset/profile%3Abankeiz%3Aimported-d0cc5223974f8b0f02398fb224620e8a4119f9472a3c358431cb609bff8b7128/"']) expect(html).toContain(term);
});
