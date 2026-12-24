// @vitest-environment happy-dom
import {expect,it} from 'vitest';
import {publicPage} from '../scripts/public-page-metadata.mjs';
import {siteFooterHtml} from '../scripts/site-footer.mjs';
import {shareCardSvg} from '../scripts/social/share-card-art.mjs';
import {readFileSync} from 'node:fs';
// @ts-expect-error Static guide template is plain ESM.
import {learningDirectoryPage} from '../scripts/learn-template.mjs';
import {businessContent} from '../scripts/business-page.mjs';
import {exampleAssets} from '../src/content/product-example-assets.mjs';

it.each(['/your-twin/','/action/'])('publishes %s with both sides, native conversation and the existing reviewed Business payment destination',async path=>{
 expect(publicPage(path)?.path).toBe(path);if(path==='/action/')expect(publicPage('/in-action/')).toBe(publicPage(path));
 const {twinSalesPages,twinPageContent}=await import('../scripts/twin-page.mjs');
 const page=twinSalesPages.find(p=>p.path===path)!;
 const doc=new DOMParser().parseFromString(twinPageContent(page),'text/html');
 expect(doc.querySelector('h1')?.textContent?.length).toBeGreaterThan(15);
 expect(doc.querySelectorAll('[data-process-step]')).toHaveLength(4);
 expect(doc.querySelector('.twin-process svg[data-twin-art]')).not.toBeNull();
 const crystal=doc.querySelector('.twin-hero [data-af-scene="twin-brain"]');
 const brain=crystal?.querySelector('img');
 if(path==='/your-twin/'){
  expect(brain?.getAttribute('src')).toBe('/learn/twin-intelligence/twin-brain.webp');
  expect(brain?.getAttribute('srcset')).toBe('/learn/twin-intelligence/twin-brain-600.webp 600w, /learn/twin-intelligence/twin-brain.webp 1024w');
  expect(crystal?.querySelector('[data-af-charge] .af-energy path')).not.toBeNull();
 }else expect(crystal).toBeNull();
 expect(doc.querySelector('iframe,canvas')).toBeNull();
 const filmFiles=path==='/your-twin/'?['bankeiz-set-up-your-twin','bankeiz-ask-your-twin']:[];
 const fallbackPlayers=[...doc.querySelectorAll('[data-learn-film] noscript video')];
 expect([...doc.querySelectorAll('video')]).toEqual(fallbackPlayers);
 expect(fallbackPlayers.map(player=>player.getAttribute('src'))).toEqual(filmFiles.map(file=>'/films/'+file+'.mp4'));
 expect(fallbackPlayers.every(player=>player.getAttribute('preload')==='none')).toBe(true);
 const filmPosters=[...doc.querySelectorAll('[data-learn-film] img.learn-film-poster')];
 expect(filmPosters.map(poster=>poster.getAttribute('src'))).toEqual(filmFiles.map(file=>'/films/'+file+'.webp'));
 const filmPlayers=[...doc.querySelectorAll<HTMLTemplateElement>('[data-learn-film] template')].map(template=>template.content.querySelector('video'));
 expect(filmPlayers).toHaveLength(filmFiles.length);
 expect(filmPlayers.every(player=>player?.getAttribute('preload')==='none'&&!player.hasAttribute('src'))).toBe(true);
 // The actual product walkthrough includes populated, local example artwork.
 const portrait=doc.querySelector('[data-coop-twin] [data-twin-portrait]');
 expect(portrait?.getAttribute('src')).toContain('https://receiz.com/api/storage/object?bucket=receiz-world-media&path=world%2Feecb99a0-9c6a-4e89-813b-f76331ea9c41%2Favatar%2F');
 expect(doc.querySelectorAll('[data-twin-portrait]')).toHaveLength(1);
 for(const image of doc.querySelectorAll('main img:not([data-twin-portrait])')){
  if(image===brain||filmPosters.includes(image))continue;
  expect(image.closest('.product-screen')).not.toBeNull();
  expect(exampleAssets.map(asset=>asset.image)).toContain(image.getAttribute('src'));
 }
 expect(doc.querySelector('[data-product-example=messages]')).not.toBeNull();
 const purchase=[...doc.querySelectorAll('a[data-business-checkout]')];
 expect(doc.querySelector('.business-mobile-action')).toBeNull();
 expect(doc.querySelector('.twin-hero')?.textContent).not.toMatch(/\bfree\b|subscribe/i);
 expect(doc.querySelector('.twin-faq')?.textContent).toContain('No. Your Twin is included in Messages.');
 for(const section of ['.twin-hero','.twin-close']){
  expect(doc.querySelector(section+' a[href="/#account/messages/twin"]')?.textContent).toContain('Open your Twin');
  expect(doc.querySelector(section)?.textContent).not.toContain('$149');
 }
 expect(purchase).toEqual([doc.querySelector('#business .business-offer [data-business-checkout]')]);
 expect(doc.querySelector('#business .business-terms')?.textContent).toContain('Renews monthly until cancelled');
 for(const button of purchase)expect(button.getAttribute('href')).toBe('/#account/messages/business');
 expect(doc.querySelectorAll('[data-coop-twin]')).toHaveLength(1);
 expect(doc.querySelector('.coop-twin-top p')?.textContent).toContain('Twin Intelligence');
 expect(doc.querySelector('#conversation [data-twin-composer]')).not.toBeNull();
 expect(doc.querySelector('#conversation [data-twin-book-form]')).toBeNull();expect(doc.querySelector('#conversation [data-twin-composer]')?.textContent).toContain('Sending shares this conversation');
 expect(doc.querySelector('[data-twin-composer] input[name=consent]')).toBeNull();expect(doc.querySelector('[data-twin-composer]')?.textContent).toContain('Sending shares this conversation');
 expect(doc.querySelectorAll('.site-footer a[href="'+path+'"]')).toHaveLength(0);
 expect(siteFooterHtml('/business/')).toContain('href="'+path+'"');
 expect(doc.body.textContent).toContain('contact');expect(doc.body.textContent).toContain('calendar');expect(doc.body.textContent).toContain('context');
 expect(doc.querySelector('.twin-process-note')?.textContent).toContain('Illustrative');
});

it('keeps the new sales routes discoverable, distinct and source-bound in their public previews',()=>{
 const directory=new DOMParser().parseFromString(learningDirectoryPage(),'text/html'),business=new DOMParser().parseFromString(businessContent(),'text/html');
 const rewrites=JSON.parse(readFileSync('vercel.json','utf8')).rewrites as {source:string;destination:string}[];
 for(const path of ['/your-twin/','/action/']){
  expect(directory.querySelector('main a[href="'+path+'"]')).not.toBeNull();
  expect(business.querySelector('main a[href="'+path+'"]')).not.toBeNull();
  for(const source of [path,path.slice(0,-1)])expect(rewrites.find(route=>route.source===source)?.destination).toBe(path+'index.html');
  const art=new DOMParser().parseFromString(shareCardSvg(publicPage(path)!),'image/svg+xml');
  expect(art.querySelector(path==='/action/'?'[data-product-share]':'[data-twin-art]')).not.toBeNull();expect(art.querySelector('parsererror')).toBeNull();if(path==='/action/')expect(art.querySelector('image')?.getAttribute('href')).toMatch(/^data:image\/png;base64,/);
  expect(art.documentElement.textContent).not.toMatch(/\$149|month|7,500/);
  expect(art.documentElement.textContent).toContain(path==='/action/'?'See your agent inside your banking.':'Contacts, context and calendar.');
 }
 expect(publicPage('/your-twin/')?.title).not.toBe(publicPage('/action/')?.title);
});
