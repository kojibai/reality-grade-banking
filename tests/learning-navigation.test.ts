import {expect,it} from 'vitest';
import {Window} from 'happy-dom';
const window=new Window();
import {learningPages,learningPath} from '../src/content/learning-pages.mjs';
import {publicPages} from '../scripts/public-page-metadata.mjs';
// @ts-expect-error Public build template is standalone ESM.
import {learnHome,learnArticle,learningDirectoryPage} from '../scripts/learn-template.mjs';
import {guideContent} from '../scripts/user-guide-page.mjs';
import {guideArticleUrl} from '../src/content/user-guide.mjs';
import {acceptMoneyContent} from '../scripts/accept-money-page.mjs';
import {independentBankContent} from '../scripts/independent-bank-page.mjs';
import {bookingGuideContent} from '../scripts/booking-guide.mjs';
// @ts-expect-error Public build template is standalone ESM.
import {agenticFinanceContent} from '../scripts/agentic-finance-page.mjs';
import {outcomeContent} from '../scripts/outcome-page.mjs';

const main=(html:string)=>(new window.DOMParser().parseFromString(html,'text/html') as unknown as Document).querySelector('main')!;
const destinations=(html:string)=>[...main(html).querySelectorAll<HTMLAnchorElement>('a[href]')].map(a=>a.getAttribute('href'));

it('gives agentic finance one Learn destination and links it directly with the Agent page',()=>{
 const path='/learn/agentic-finance/';
 const metadata=publicPages.filter((page:{path:string})=>page.path===path);
 expect(metadata).toHaveLength(1);
 expect(metadata[0]).toMatchObject({id:'agentic-finance',title:expect.stringMatching(/^Agentic finance/i)});
 const finance=agenticFinanceContent(()=>'');
 expect(destinations(learnHome())).toContain(path);
 const foundation=main(learnHome()).querySelector(`#guides a[href="${path}"]`);
 expect(foundation?.querySelector('.guide-number')?.textContent).toBe('09');
 expect(foundation?.querySelector('h3')?.textContent).toBe('Agentic finance');
 expect(destinations(learningDirectoryPage()).filter(href=>href===path)).toHaveLength(1);
 expect(destinations(outcomeContent())).toContain(path);
 expect(destinations(finance)).toContain('/agent/');
 expect(main(finance).querySelectorAll('input[name="finance-step"]')).toHaveLength(4);
 expect(main(finance).querySelector('[data-coop-twin] [data-twin-composer]')).not.toBeNull();
 expect(main(finance).querySelectorAll('[data-product-walkthrough] [data-product-choice]')).toHaveLength(3);
 expect(main(finance).querySelector('a[href="/#account/messages/twin"]')).not.toBeNull();
 expect(main(finance).querySelector('.product-example-note')?.textContent).toContain('scripted');
 expect(main(finance).querySelector('h1')?.textContent).toBe('Agentic finance.Your money. Your call.');
 expect(main(finance).querySelector('.af-hero-copy p')?.textContent).toContain('what you owe, what you’re owed, and what fits your budget');
 expect(main(finance).querySelector('[data-bank-theme-toggle]')).toBeNull();
 expect(finance).not.toContain('Touch the glass');
 expect(finance).toMatch(/<footer class="site-footer">[\s\S]*?data-bank-theme-toggle=""/);
});

it('renders the already-authored standard guides and the three useful product introductions exactly once',()=>{
 const directory=main(learningDirectoryPage());
 const cards=[...directory.querySelectorAll<HTMLAnchorElement>('.learning-group>div>a')];
 const paths=cards.map(a=>a.getAttribute('href'));
 for(const path of ['/accept/','/trust/','/money/','/deposit/','/fees/','/help/','/about/','/in-practice/','/accept-payments/','/start/','/privacy/','/terms/','/pay/','/matter/','/build/'])expect(paths.filter(value=>value===path),path).toHaveLength(1);
 expect(new Set(paths).size).toBe(paths.length);
 const routes=new Set(publicPages.map((p:{path:string})=>p.path));
 for(const path of paths)expect(routes.has(path!),path!).toBe(true);
 for(const page of learningPages)expect(paths).toContain(learningPath(page));
 expect(directory.querySelector('#guides-standards')?.textContent).toContain('Accept the money');
});

it('provides relevant main-content steps across learning, receiving and building without relying on global menus',()=>{
 expect(destinations(learnHome())).toContain('/learn/guides/');
 expect(destinations(guideContent())).toContain('/learn/guides/');
 const article=(slug:string)=>learnArticle(learningPages.find(p=>p.slug===slug)!,learningPages,(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;'));
 expect(destinations(article('get-paid'))).toContain('/pay/');
 expect(destinations(article('proof-objects'))).toContain('/matter/');
 expect(destinations(acceptMoneyContent())).toContain('/build/');
 expect(main(acceptMoneyContent()).querySelector('#keep-moving .am-actions a[href="https://receiz.com/developers"]')?.textContent).toContain('Explore the Receiz SDK');
 expect(destinations(independentBankContent())).toContain('/accept/');
 // Ordinary reading links explain receiving; they do not stage or consume invitations.
 expect(destinations(learningDirectoryPage())).not.toContain('/receive/');
});

it('links both Book calls to the actual sourced calendar chapter rather than an absent local fragment',()=>{
 const preview={screens:new Proxy({} as Record<string,string>,{get:()=>'<div>Example</div>'}),css:''};
 const links=[...main(bookingGuideContent(preview)).querySelectorAll<HTMLAnchorElement>('a')].filter(a=>/Follow the step-by-step guide|Show me the steps/.test(a.textContent??''));
 expect(links).toHaveLength(2);
 for(const link of links)expect(link.getAttribute('href')).toBe(guideArticleUrl('calendar-booking'));
 expect(bookingGuideContent(preview)).not.toContain('/guide/#calendar-booking');
});
