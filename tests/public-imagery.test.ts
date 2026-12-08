// @vitest-environment happy-dom
import {expect,it} from 'vitest';
import {publicIllustration,withPublicIllustration} from '../scripts/public-imagery.mjs';
import {learningPages} from '../src/content/learning-pages.mjs';
import {audiencePages} from '../src/content/audience-pages.mjs';
import {businessFitPages} from '../src/content/business-fits.mjs';
import {portabilityPages} from '../src/content/portability-pages.mjs';
import {economyPages} from '../src/content/existing-economy.mjs';
import {standardPages} from '../src/content/standard-pages.mjs';
it('uses the asset and outcome of each explainer without changing native/runtime entry surfaces',()=>{
 for(const page of [...learningPages,...businessFitPages,...portabilityPages,...economyPages,...standardPages])expect(publicIllustration(page),page.slug).toBeTruthy();
 expect(publicIllustration(portabilityPages[0])!.key).toBe('deposit-source');expect(publicIllustration(portabilityPages[1])!.key).toBe('proof-nft');
 for(const page of [{path:'/'},{path:'/verify/'},{path:'/ledger/'},{path:'/receipt/'},{path:'/vault/original/'},{kind:'account-notice'}])expect(publicIllustration(page)).toBeNull();
});
it('inserts a single transparent image after a complete nested hero, preserves all original bytes and retains native animations',()=>{
 const before='<header>Header</header><main><section class="hero"><h1>Source</h1><section><svg data-native-art></svg></section></section><section id="real-source">Native source</section></main>';
 const result=withPublicIllustration(before,{path:'/crypto/',portability:true,key:'crypto',slug:'crypto'});
 const doc=new DOMParser().parseFromString(result,'text/html'),figure=doc.querySelector('[data-public-imagery]')!;
 expect(figure.previousElementSibling?.className).toBe('hero');expect(figure.nextElementSibling?.id).toBe('real-source');
 expect(result.replace(/<figure class="public-imagery[\s\S]*?<\/figure>/,'')).toBe(before);expect(doc.querySelectorAll('[data-native-art]')).toHaveLength(1);
 const img=figure.querySelector('img')!;expect(img.getAttribute('width')).toBe('1024');expect(img.getAttribute('height')).toBe('896');expect(img.getAttribute('loading')).toBe('lazy');expect(img.getAttribute('alt')).toMatch(/illustration/i);
 expect(figure.querySelector('button[data-af-charge]')?.getAttribute('type')).toBe('button');
 expect(figure.querySelector('script,iframe,canvas')).toBeNull();
 expect(withPublicIllustration(result,{path:'/crypto/',portability:true,key:'crypto'})).toBe(result);
});
it('adds the scene after guide heading and before the existing article body',()=>{
 const before='<main class="article-main"><div class="article-heading"><div>Banking</div><h1>Payments</h1><p>Keep the source.</p></div><div class="article-layout">Exact original article</div></main>';
 const doc=new DOMParser().parseFromString(withPublicIllustration(before,learningPages.find(page=>page.slug==='payments')),'text/html');
 expect(doc.querySelector('[data-public-imagery]')?.previousElementSibling?.className).toBe('article-heading');
 expect(doc.querySelector('[data-public-imagery]')?.nextElementSibling?.className).toBe('article-layout');
});

it('gives each For you guide its own registered illustration and matching motion geometry',()=>{
 const scenes=audiencePages.map(page=>publicIllustration(page));
 expect(scenes.map(scene=>scene?.key)).toEqual(audiencePages.map(page=>page.visual));
 expect(new Set(scenes.map(scene=>scene?.src)).size).toBe(audiencePages.length);
 const hero='<main><div class="article-heading"><h1>Guide</h1></div></main>';
 for(const page of audiencePages)expect(withPublicIllustration(hero,page)).toContain('viewBox="0 0 1000 875"');
});

it('uses a distinct receiving sculpture and retires the repeated two-block illustration from the shared renderer',()=>{
 expect(publicIllustration({path:'/accept/',slug:'accept-the-money'})?.key).toBe('guide-accept-the-money');
 const formerlyShared=learningPages.filter(page=>['banking-outage','receiving','your-account','payments','get-paid','payment-requests','deposits','messages'].includes(page.slug));
 expect(formerlyShared).toHaveLength(8);
 expect(formerlyShared.map(page=>publicIllustration(page)?.key)).toEqual(formerlyShared.map(page=>'guide-'+page.slug));
 expect(publicIllustration({path:'/another-guide/',slug:'another-guide'})?.key).not.toBe('proof-transfer');
});
