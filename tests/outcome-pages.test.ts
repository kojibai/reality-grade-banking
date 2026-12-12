// @vitest-environment happy-dom
import {expect,it,vi} from 'vitest';
import {publicPage,publicPages} from '../scripts/public-page-metadata.mjs';
import {siteFooterHtml} from '../scripts/site-footer.mjs';
import {shareCardSvg} from '../scripts/social/share-card-art.mjs';
import {outcomePages} from '../src/content/outcome-pages.mjs';
import {outcomeContent} from '../scripts/outcome-page.mjs';
const parse=(html:string)=>new DOMParser().parseFromString(html,'text/html');
it('adds five distinct canonical outcome pages without redirecting or replacing the existing explanations',()=>{
 expect(outcomePages.map(p=>p.path)).toEqual(['/agent/','/fraud/','/recover/','/get-paid/','/proof/']);
 for(const p of outcomePages){expect(publicPage(p.path)?.id).toBe('solution-'+p.key);expect(publicPage(p.path.slice(0,-1))).toBe(publicPage(p.path));expect(parse(outcomeContent(p)).querySelector('h1')?.textContent?.trim()).toBeTruthy();}
 expect(publicPages.filter(page=>outcomePages.some(outcome=>outcome.path===page.path)).map(page=>page.path)).toEqual(outcomePages.map(page=>page.path));for(const path of ['/guide/','/id/','/protect/','/vaults/','/your-twin/','/in-action/','/learn/get-paid/','/learn/proof-objects/'])expect(publicPage(path)).toBeDefined();
});
const outcomeFilms = {
 agent: ['bankeiz-agent-story','bankeiz-agent-walkthrough'],
 fraud: ['bankeiz-payment-confidence','bankeiz-spot-a-changed-copy'],
 recover: ['bankeiz-recovery-story','bankeiz-recovery-walkthrough'],
 'get-paid': ['bankeiz-get-paid','bankeiz-share-a-checkout-link'],
 proof: ['bankeiz-open-the-proof','bankeiz-inspect-a-public-original'],
} as const;
it.each(Object.keys(outcomeFilms) as (keyof typeof outcomeFilms)[])('keeps %s useful, inspectable and discoverable with unique price-free art',key=>{
 const p=outcomePages.find(p=>p.key===key)!;expect(p.visualLabels).toHaveLength(3);expect(p).not.toHaveProperty('visual');const doc=parse(outcomeContent(p));expect(doc.querySelectorAll('main section').length).toBeGreaterThanOrEqual(6);const heroScene=key==='agent'?'finance-brain':'outcome-'+key;expect(doc.querySelector('.op-hero [data-af-scene="'+heroScene+'"] img')).not.toBeNull();expect(doc.querySelector('[data-outcome-art]')).toBeNull();
 if(key!=='agent')expect([...doc.querySelectorAll('.op-crystal-labels strong')].map(label=>label.textContent)).toEqual(p.visualLabels);
 expect(doc.querySelector('canvas,iframe')).toBeNull();
 const films=[...doc.querySelectorAll<HTMLDetailsElement>('details[data-learn-film]')];
 const expectedFilms=outcomeFilms[key];
 expect(films).toHaveLength(expectedFilms.length);
 expect([...doc.querySelectorAll('video')].filter(video=>!video.closest('noscript'))).toHaveLength(0);
 for(const [index,film] of films.entries()){
  const media='/films/'+expectedFilms[index];
  expect(film.open).toBe(false);
  const template=film.querySelector('template');
  const player=template?.content.querySelector('video');
  expect(player?.getAttribute('data-film-src')).toBe(media);
  expect(player?.hasAttribute('src')).toBe(false);
  expect(player?.getAttribute('preload')).toBe('none');
  expect(player?.querySelector('track')?.hasAttribute('src')).toBe(false);
  const fallback=film.querySelector('noscript > video');
  expect(fallback?.getAttribute('src')).toBe(media+'.mp4');
  expect(fallback?.querySelector('track[default]')?.getAttribute('src')).toBe(media+'.en.vtt');
 }
 expect(doc.querySelector('main')?.textContent).toContain('Illustrative');expect(doc.querySelectorAll('main details').length).toBeGreaterThanOrEqual(3);
 expect(doc.querySelector('footer a[href="'+p.path+'"]')).toBeNull();expect(parse(siteFooterHtml('/learn/')).querySelector('a[href="'+p.path+'"]')).not.toBeNull();
 const svg=new DOMParser().parseFromString(shareCardSvg(publicPage(p.path)!),'image/svg+xml');expect(svg.querySelector('parsererror')).toBeNull();expect(svg.querySelector('[data-outcome-art="'+key+'"]')).not.toBeNull();expect(svg.documentElement.textContent).not.toMatch(/\$|149|\/month/i);
});
it('agent sells continuity and reuses the exact reviewed Business and native conversation paths',()=>{
 const doc=parse(outcomeContent(outcomePages[0]));expect(doc.querySelectorAll('[data-business-checkout]').length).toBeGreaterThanOrEqual(2);for(const a of doc.querySelectorAll('[data-business-checkout]'))expect(a.getAttribute('href')).toBe('/#account/messages/business');
 expect(doc.querySelector('main[data-coop]')).not.toBeNull();expect(doc.querySelector('[data-coop-twin]')).not.toBeNull();expect(doc.querySelector('[data-twin-composer]')).not.toBeNull();expect(doc.querySelector('[data-twin-book-form]')).toBeNull();expect(doc.querySelector('main')?.textContent).toContain('apps that follow the standard');expect(doc.querySelector('main')?.textContent).toContain('authorized');
 const identityDiagram=doc.querySelector('#your-agents .op-agent-identity-art')!;
 expect(identityDiagram.querySelector('[data-af-scene="agent-identities"] svg')?.getAttribute('viewBox')).toBe('0 0 1000 1500');
 expect([...identityDiagram.querySelectorAll('li strong')].map(label=>label.textContent)).toEqual(['Clients','Creative','Operations']);
 expect(identityDiagram.nextElementSibling?.textContent).toContain('Connected through Bankeiz');
 expect(doc.querySelector('.op-agent-workflow [data-af-scene="agent-workflow"]')).not.toBeNull();
});
it('keeps proof, fraud and recovery promises bound to existing original authority',()=>{
 const fraud=parse(outcomeContent(outcomePages[1])),recover=parse(outcomeContent(outcomePages[2])),proof=parse(outcomeContent(outcomePages[4]));
 expect(fraud.querySelector('main')?.textContent).not.toMatch(/cannot be hacked|impossible to steal|eliminates all fraud|fraud.?proof/i);expect(fraud.querySelector('a[href="/protect/"]')).not.toBeNull();
 expect(recover.querySelector('main')?.textContent).toContain('original');expect(recover.querySelector('main')?.textContent).toContain('offline Note');
 expect(proof.querySelector('a[href="https://receiz.com/verify"]')).not.toBeNull();expect(proof.querySelector('main')?.textContent).toContain('what the proof establishes');
});

it('mounts the real shared Twin composer on /agent without cold API work and carries its page context on explicit Send',async()=>{
 const before=location.pathname;history.replaceState(null,'','/agent/');document.body.innerHTML=outcomeContent(outcomePages[0]);const sent:any[]=[];let reads=0;
 vi.stubGlobal('fetch',async(_url:string,init:RequestInit)=>{if(!init?.body){reads++;return Response.json({ok:true,world:{username:'bjklock'}});}const payload=JSON.parse(String(init.body));sent.push(payload);return Response.json({ok:true,world:{username:'bjklock'},reply:{message:'Carried context',source:'upstream',memory:[]}});});
 try{
  // @ts-expect-error Existing standalone public interaction module.
  const {init}=await import('../public/learn/cooperatives.js');init();expect(reads).toBe(0);expect(sent).toHaveLength(0);
  const form=document.querySelector('[data-twin-composer]') as HTMLFormElement;(form.elements.namedItem('message') as HTMLTextAreaElement).value='Keep the context from my work';form.dispatchEvent(new Event('submit',{cancelable:true}));await vi.waitFor(()=>expect(document.querySelector('.coop-twin-reply p')?.textContent).toBe('Carried context'));expect(sent).toHaveLength(1);expect(sent[0]).toMatchObject({action:'message',consent:true,pagePath:'/agent/'});expect(reads).toBe(1);
 }finally{vi.unstubAllGlobals();document.body.innerHTML='';history.replaceState(null,'',before);}
});
