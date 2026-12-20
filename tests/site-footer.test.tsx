// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it} from 'vitest';
import packageMetadata from '../package.json';
import {footerGroups,footerNotices} from '../branding/site-footer.mjs';
import {siteFooterHtml} from '../scripts/site-footer.mjs';
import {SiteFooter} from '../src/components/SiteFooter';
import {canonicalPublicPath,publicRouteAliases} from '../src/content/public-routes.mjs';
const parse=(html:string)=>new DOMParser().parseFromString(html,'text/html');

it('adds the theme button and the matching GitHub version link only when the page enables them',()=>{
 const defaultFooter=parse(siteFooterHtml('/verify/'));
 expect(defaultFooter.querySelector('button,[href*="/releases/tag/"]')).toBeNull();
 expect(defaultFooter.querySelector('.site-footer-base a[href="https://github.com/kojibai/reality-grade-banking"]')?.textContent).toBe('Open source');
 const learnFooter=parse(siteFooterHtml('/learn/',{learningControls:true}));
 expect(learnFooter.querySelectorAll('button[data-bank-theme-toggle]')).toHaveLength(1);
 const project=learnFooter.querySelector('.site-footer-project')!;
 const [source,release]=project.querySelectorAll('a');
 expect(source.textContent).toBe('Open source');
 expect(release.textContent).toBe('v'+packageMetadata.version);
 expect(release.getAttribute('href')).toBe(source.getAttribute('href')+'/releases/tag/v'+packageMetadata.version);
});

it('lists Creator Circle once alongside Get paid in the Banking footer',()=>{
 const footer=parse(siteFooterHtml('/learn/'));
 const invites=footer.querySelectorAll('a[href="/creators"]');
 expect(invites).toHaveLength(1);
 expect(invites[0].textContent).toBe('Creator Circle');
 const banking=[...footer.querySelectorAll('nav[aria-label="Banking footer links"] a')];
 const paid=banking.findIndex(link=>link.getAttribute('href')==='/get-paid/');
 expect(paid).toBeGreaterThanOrEqual(0);
 expect(banking[paid+1]).toBe(invites[0]);
});

it('keeps existing asset destinations plus personal origination and Digital Matter',()=>{
 const doc=parse(siteFooterHtml('/protect/')),footer=doc.querySelector('.site-footer')!;
 expect(footer.querySelector('a[href="/business/"]')).toBeNull();
 expect(footer.textContent).not.toContain('$149');
 expect([...footer.querySelectorAll('a')].filter(a=>a.textContent==='Businesses')).toHaveLength(1);
 expect(footer.querySelector('a[href="/for/businesses/"]')?.textContent).toBe('Businesses');
 const analytics=footer.querySelector('nav[aria-label="History footer links"] a');
 expect(analytics?.getAttribute('href')).toBe('/analytics/');expect(analytics?.textContent).toBe('Analytics');
 const assets=footer.querySelector('nav[aria-label="Assets footer links"]')!;
 expect(assets.querySelectorAll('a')).toHaveLength(19);expect(assets.querySelector('a[href="/matter/"]')).not.toBeNull();expect(footer.querySelector('a[href="/book/"]')).not.toBeNull();expect(assets.querySelector('a[href="/moments/"]')).not.toBeNull();expect(assets.querySelector('a[href="/proof/"]')).not.toBeNull();
 expect(assets.querySelector('a[href="/explore/collectibles/"]')).toBeNull();
 for(const href of ['/crypto/','/nfts/','/explore/music/','/explore/images/','/explore/videos/','/explore/books/','/explore/essays/','/explore/moments/','/explore/documents/'])expect(assets.querySelector(`a[href="${href}"]`)).not.toBeNull();
});

it('omits every current footer destination, including marketing aliases, query strings and index documents',()=>{
 const paths=[...footerGroups.flatMap(g=>g.links.map(([,path])=>path)),...footerNotices.map(([,path])=>path),...Object.keys(publicRouteAliases),'/explorer/'];
 for(const current of paths.filter(path=>path.startsWith('/'))){
  const canonical=current==='/explorer/'?'/explore/':canonicalPublicPath(current);
  const footer=parse(siteFooterHtml(current+'index.html?from=footer#main')).querySelector('.site-footer')!;
  expect([...footer.querySelectorAll('a')].some(a=>canonicalPublicPath(a.getAttribute('href')!)===canonical),current).toBe(false);
 }
 expect(parse(siteFooterHtml('/for/businesses/')).querySelector('a[href="/for/businesses/"]')).toBeNull();
 expect(parse(siteFooterHtml('/business/')).querySelector('a[href="/for/businesses/"]')).not.toBeNull();
});

it('updates the same mounted React footer on retained navigation and browser history',async()=>{
 history.replaceState({},'', '/learn/protect-your-value/');
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<SiteFooter/>));const footer=host.querySelector('footer');
  expect(footer?.querySelector('a[href="/protect/"]')).toBeNull();
  expect(footer?.querySelector('a[href="/vaults/"]')).not.toBeNull();
  await act(async()=>{history.pushState({},'','/vaults/');window.dispatchEvent(new Event('receiz-bank:surface'));});
  expect(host.querySelector('footer')).toBe(footer);
  expect(footer?.querySelector('a[href="/vaults/"]')).toBeNull();expect(footer?.querySelector('a[href="/protect/"]')).not.toBeNull();
  await act(async()=>{history.replaceState({},'','/for/businesses/');window.dispatchEvent(new PopStateEvent('popstate'));});
  expect(host.querySelector('footer')).toBe(footer);expect(footer?.querySelector('a[href="/for/businesses/"]')).toBeNull();expect(footer?.querySelector('a[href="/vaults/"]')).not.toBeNull();
 }finally{await act(async()=>root.unmount());host.remove();history.replaceState({},'','/');}
});
