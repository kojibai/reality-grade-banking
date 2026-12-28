import {expect,it} from 'vitest';
import {Window} from 'happy-dom';
import {readFileSync} from 'node:fs';
import {publicReadingLinks,stripPublicReadingLinks} from '../server/public-reading-links';
import {profilePagePath} from '../src/receiz/public-profile';
import {assetPreviewHtml} from '../server/asset-preview';
import {profilePreviewHtml} from '../server/profile-preview';
import {parsePublicMarket} from '../src/receiz/public-market';
import {parsePublicProfile} from '../src/receiz/public-profile';
import {profileFixture} from './fixtures/public-profile';

it('adds only inert alternate metadata and removes inherited reading destinations',()=>{
 const existing='<html><head><title>Existing</title></head><body><main>Same experience</main><script type="module" src="/app.js"></script></body></html>',links=publicReadingLinks('page','/guide/'),candidate=existing.replace('</head>',links+'</head>');
 expect(stripPublicReadingLinks(candidate)).toBe(existing);const window=new Window({settings:{disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true}});window.document.body.innerHTML=candidate;
 expect(window.document.querySelector('[rel="preload"],[rel="prefetch"],iframe')).toBeNull();expect(links).toContain('rel="alternate"');expect(links).toContain('/read/pages/guide/index.txt');
 const item=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'profile:artist:source',receizId:'source',title:'Public work'}]}}).items[0];
 const template='<html><head>'+links+'</head><body><div id="public-explore-root"></div><script id="receiz-navigation" type="application/json">{}</script></body></html>';
 const asset=assetPreviewHtml(template,item.id,item),profile=profilePreviewHtml(template,'alexmorgan',parsePublicProfile(profileFixture(),'alexmorgan'));
 expect(asset).not.toContain('/read/pages/guide/');expect(asset).toContain('/read/assets/profile%3Aartist%3Asource/');expect(profile).not.toContain('/read/pages/guide/');expect(profile).toContain('/read/profiles/alexmorgan/');
});

it('uses new subpaths without taking over a profile handle or another app route',()=>{
 const deployment=JSON.parse(readFileSync('vercel.json','utf8'));
 expect(profilePagePath('read')).toBe('/read/');expect(deployment.rewrites.some((route:{source:string})=>route.source==='/read/')).toBe(false);
 expect(deployment.rewrites.find((route:{source:string})=>route.source==='/read/assets/:asset/')?.destination).toBe('/api/read?kind=asset&id=:asset');
 const androidLaunch='/app/android-launch';
 expect(deployment.rewrites.find((route:{source:string})=>route.source===androidLaunch)?.destination).toBe('/__bank_static_entry/bank/index.html');
 expect(deployment.headers.find((rule:{source:string})=>rule.source===androidLaunch)?.headers).toEqual([
  {key:'Cache-Control',value:'no-store'},
  {key:'X-Robots-Tag',value:'noindex'},
 ]);
 const {security,reading}=deliveryRules();
 expect(security).toHaveLength(3);
 for(const rule of reading){
  expect(rule.source).toMatch(/^\/read\/(?:pages|public|catalog|ledger)\//);
 }
});

type Rule={source:string;headers:{key:string;value:string}[]};
function deliveryRules(){
 const rules:Rule[]=JSON.parse(readFileSync('vercel.json','utf8')).headers;
 const security=rules.filter(rule=>rule.source.startsWith('/('));
 const previews=rules.filter(rule=>rule.source==='/card-previews/:file');
 // Any unrecognized policy still fails the exact reading-route assertions.
 return {security,previews,reading:rules.filter(rule=>rule.source!=='/app/android-launch'&&!security.includes(rule)&&!previews.includes(rule))};
}

it('scopes immutable card caching to one preview file without changing document policy',()=>{
 expect(deliveryRules().previews).toEqual([{source:'/card-previews/:file',headers:[
  {key:'Cache-Control',value:'public, max-age=31536000, immutable'},
 ]}]);
});

it('keeps each delivery policy scoped to its own documents and preserves public embeds',()=>{
 const {security,reading}=deliveryRules();
 expect(reading.map(rule=>rule.source).sort()).toEqual(['catalog','ledger','pages','public'].map(name=>'/read/'+name+'/:path*'));
 for(const rule of reading)expect(rule.headers.find(h=>h.key==='Content-Security-Policy')?.value).toContain("frame-ancestors 'none'");
 // These sources are bare regexp groups, with no named Vercel parameters.
 const policies=(path:string)=>security.filter(rule=>new RegExp('^'+rule.source+'$').test(path));
 for(const path of ['/book/bjklock/','/book/alex','/embed/shop/alex/','/embed/product/12345678-1234-4234-8234-123456789abc',
  '/asset/profile%3Aartist%3Asource/player/','/asset/a/player','/api/bank/return','/api/asset','/read/assets/id/',
  '/read/profiles/alex/','/read/pages/index.html','/read/public/a','/read/catalog/a','/read/ledger/a']){
  expect(policies(path),path).toHaveLength(0);
 }
 // Only the script-only, opaque file runner gets a separate policy. The
 // Drive route itself must continue to enforce the Bank's script policy.
 const runner=policies('/drive-assets/preview.html');
 expect(runner).toEqual([{source:'/(drive-assets/preview[.]html)',headers:[
  {key:'X-Frame-Options',value:'SAMEORIGIN'},
  {key:'Content-Security-Policy',value:"frame-ancestors 'self'; sandbox allow-scripts; base-uri 'none'; object-src 'none'"},
 ]}]);
 const shell=readFileSync('public/drive-assets/preview.html','utf8');
 expect(shell).toContain("default-src 'none'");
 expect(shell).toContain("connect-src blob: data:");
 expect(shell).toContain("form-action 'none'");
 expect(shell).not.toContain("allow-same-origin");
 const bank=['/drive','/drive/','/drive/index.html','/','/index.html','/__bank_static_entry/bank/index.html','/app/android-launch','/auth/receiz/callback','/receive','/receive/','/vault/index.html','/pay/alex/','/meet/start/'];
 for(const path of [...bank,'/drive-assets/preview.html/other','/drive-assets/test.html','/api/explore','/read/','/book/','/shop/alex/','/pay/product/12345678-1234-4234-8234-123456789abc/','/asset/id/',
  '/asset/a/player/other','/book/alex/other','/embed/other','/alex/','/u/alex/','/ledger/','/feed/','/discover/','/explore/','/verify/']){
  const rules=policies(path);
  expect(rules,path).toHaveLength(1);
  const headers=rules[0].headers;
  expect(headers.map(h=>h.key).sort()).toEqual(['Content-Security-Policy','X-Frame-Options']);
  expect(headers.find(h=>h.key==='X-Frame-Options')?.value).toBe('SAMEORIGIN');
  const policy=headers.find(h=>h.key==='Content-Security-Policy')!.value;
  expect(policy.split('; ')).toEqual(expect.arrayContaining(["base-uri 'self'","object-src 'none'","frame-ancestors 'self'"]));
  expect(policy).not.toMatch(/'unsafe-inline'|'unsafe-eval'|(?:^|; )(?:default|frame|connect|media)-src /);
  if(bank.includes(path)){
   expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval'");
   expect(policy).toContain("worker-src 'self' blob:");
   expect(policy).toContain('https://cdn.jsdelivr.net/npm/livekit-client@2.15.4/dist/livekit-client.umd.min.js');
  }
 }
});
