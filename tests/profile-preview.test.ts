import {it,expect,vi} from 'vitest';
import {handleProfilePreview,profilePreviewHtml} from '../server/profile-preview';
import {parsePublicProfile} from '../src/receiz/public-profile';
import {profileFixture} from './fixtures/public-profile';
const html='<html><head><title>Explore</title><meta name="description" content="old"><link rel="canonical" href="https://bankeiz.com/explore/"></head><body><div id="public-explore-root"><main>Old collection</main></div><script id="receiz-navigation" type="application/json">{}</script></body></html>';
it('serves an escaped public profile seed as inline HTML',()=>{
 const profile=parsePublicProfile(profileFixture(),'alexmorgan');profile.bio='</script><script>alert(1)</script>';
 const result=profilePreviewHtml(html,'alexmorgan',profile);expect(result).toContain('public-profile-seed');expect(result).toContain('Alex Morgan | Bankeiz');expect(result).toContain('https://bankeiz.com/alexmorgan/');expect(result).not.toContain('</script><script>alert');
});
it('preloads the first displayed public Originals regardless of signing and keeps the complete public seed',()=>{
 const profile=parsePublicProfile(profileFixture(),'alexmorgan');profile.avatarUrl=null;profile.bannerUrl=null;
 const original=profile.items[0];profile.items=[
  {...original,id:'unsigned-cover',hasPbiSignature:false,artworkUrl:'https://receiz.com/artwork/unsigned.png'},
  {...original,id:'signed-cover-1',hasPbiSignature:true,artworkUrl:'https://receiz.com/artwork/signed-1.png'},
  {...original,id:'unknown-cover',hasPbiSignature:undefined,artworkUrl:'https://receiz.com/artwork/unknown.png'},
  {...original,id:'signed-cover-2',hasPbiSignature:true,artworkUrl:'https://receiz.com/artwork/signed-2.png'},
  {...original,id:'signed-cover-3',hasPbiSignature:true,artworkUrl:'https://receiz.com/artwork/signed-3.png'},
 ];
 const result=profilePreviewHtml(html,'alexmorgan',profile);
 expect([...result.matchAll(/<link rel="preload" as="image" href="([^"]+)"/g)].map(match=>match[1])).toEqual(['https://receiz.com/artwork/unsigned.png','https://receiz.com/artwork/signed-1.png']);
 expect(result).toContain('unsigned-cover');expect(profile.items).toHaveLength(5);
});
it('handles HEAD without fetching a profile or rendering a page',async()=>{
 const profile=vi.fn(),page=vi.fn();const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/',{method:'HEAD'}),{profile,page});expect(response.status).toBe(200);expect(await response.text()).toBe('');expect(profile).not.toHaveBeenCalled();expect(page).not.toHaveBeenCalled();
});
it('does not let a profile function claim reserved public routes',async()=>{
 const profile=vi.fn(),page=vi.fn();const response=await handleProfilePreview(new Request('https://bankeiz.com/explore/'),{profile,page});expect(response.status).toBe(404);expect(profile).not.toHaveBeenCalled();
});
it('keeps the public page shell on a source failure and carries only its safe retry state',async()=>{
 const {PublicProfileError}=await import('../server/public-profile');const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/'),{profile:async()=>{throw new PublicProfileError('upstream diagnostic not for public output',503);},page:async()=>html});const body=await response.text();expect(response.status).toBe(503);expect(body).toContain('public-profile-error');expect(body).toContain('PROFILE_UNAVAILABLE');expect(body).not.toContain('upstream diagnostic');expect(body).not.toContain('public-profile-seed');
});
it('completes browser profile entry before starting any remote profile or SSR work',async()=>{
 const profile=vi.fn(()=>new Promise<ReturnType<typeof parsePublicProfile>>(()=>{})),page=vi.fn(async()=>html),render=vi.fn(),prepareRender=vi.fn();
 const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/',{headers:{accept:'text/html','user-agent':'Profile browser'}}),{profile,page,render,prepareRender});
 const reader=response.body!.getReader();try{const first=new TextDecoder().decode((await reader.read()).value);
  expect(first).toContain('</html>');expect(first).toContain('id="public-explore-root"');expect(first).toContain('id="receiz-navigation"');expect(first).toContain('href="https://bankeiz.com/alexmorgan/"');
  expect(first).not.toContain('Old collection');expect(first).not.toContain('public-profile-seed');expect(first).not.toContain('public-profile-error');expect(first).toContain('content="noindex,follow"');
  expect(profile).not.toHaveBeenCalled();expect(render).not.toHaveBeenCalled();expect(prepareRender).not.toHaveBeenCalled();expect(page).toHaveBeenCalledOnce();expect((await reader.read()).done).toBe(true);
 }finally{await reader.cancel();}
});
it('does not read or preload a profile collection for the static browser entry',async()=>{
 const profile=vi.fn(()=>new Promise<ReturnType<typeof parsePublicProfile>>(()=>{}));
 const response=await handleProfilePreview(new Request('https://bankeiz.com/bjklock/',{headers:{accept:'text/html','user-agent':'Profile browser'}}),{profile,page:async()=>html});
 const reader=response.body!.getReader();try{const first=new TextDecoder().decode((await reader.read()).value);expect(first).toContain('</html>');expect(first).not.toContain('rel="preload" as="image"');expect(profile).not.toHaveBeenCalled();expect((await reader.read()).done).toBe(true);}finally{await reader.cancel();}
});
it('keeps crawler status and metadata exact instead of streaming a success before a missing profile',async()=>{
 const {PublicProfileError}=await import('../server/public-profile');const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/',{headers:{accept:'text/html','user-agent':'Twitterbot'}}),{profile:async()=>{throw new PublicProfileError('PROFILE_NOT_FOUND',404);},page:async()=>html});expect(response.status).toBe(404);expect(await response.text()).toContain('PROFILE_NOT_FOUND');
});
it('places the actual rendered profile in the first document rather than an entry placeholder',async()=>{
 const profile=parsePublicProfile(profileFixture(),'alexmorgan'),render=vi.fn(async()=>'<article class="public-profile-page"><h1>Alex Morgan</h1><div class="profile-collection-grid">Complete first view</div></article>');
 const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/'),{profile:async()=>profile,page:async()=>html,render});
 const body=await response.text();expect(render).toHaveBeenCalledWith(profile);expect(body).toContain('Complete first view');expect(body).not.toContain('Old collection');expect(body).not.toContain('public-entry-placeholder');
});

it.each(['fbclid=instagram-click','igsh=instagram-share','igshid=instagram-share','utm_source=ig&utm_medium=social&utm_campaign=profile','fbclid=click&igsh=share&utm_source=instagram','utm_source=first&utm_source=second'])('opens the same cold profile when a social link carries inert attribution: %s',async tracking=>{
 const value=parsePublicProfile(profileFixture(),'alexmorgan'),profile=vi.fn(async()=>value),page=vi.fn(async()=>html),render=vi.fn(async()=>'<article><h1>Alex Morgan</h1></article>'),deps={profile,page,render};
 const canonical=await(await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/'),deps)).text();profile.mockClear();page.mockClear();render.mockClear();
 const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/?'+tracking,{headers:{'user-agent':'Instagram','referer':'https://l.instagram.com/'}}),deps);
 expect(response.status).toBe(200);expect(response.headers.get('location')).toBeNull();expect(await response.text()).toBe(canonical);
 expect(profile).toHaveBeenCalledExactlyOnceWith('alexmorgan');expect(page).toHaveBeenCalledOnce();expect(render).toHaveBeenCalledExactlyOnceWith(value);
});
it.each(['/alexmorgan','/api/profile?username=alexmorgan','/api/profile/?username=alexmorgan'])('accepts tracked profile entry through its canonical and production rewrite paths: %s',async path=>{
 const profile=vi.fn(async()=>parsePublicProfile(profileFixture(),'alexmorgan')),page=vi.fn(async()=>html);
 const response=await handleProfilePreview(new Request('https://bankeiz.com'+path+(path.includes('?')?'&':'?')+'fbclid=click&igsh=share'),{profile,page});
 expect(response.status).toBe(200);expect(await response.text()).toContain('href="https://bankeiz.com/alexmorgan/"');expect(profile).toHaveBeenCalledExactlyOnceWith('alexmorgan');expect(page).toHaveBeenCalledOnce();
});

it.each(['/u/alexmorgan/','/api/profile?username=alexmorgan&legacyAlias=1'])('canonicalizes tracked legacy profile entry without reading the source: %s',async path=>{
 const profile=vi.fn(),page=vi.fn();
 const response=await handleProfilePreview(new Request('https://bankeiz.com'+path+(path.includes('?')?'&':'?')+'fbclid=click&igsh=share'),{profile,page});
 expect(response.status).toBe(308);
 expect(response.headers.get('location')).toBe('/alexmorgan/?fbclid=click&igsh=share');
 expect(await response.text()).toBe('');
 expect(profile).not.toHaveBeenCalled();
 expect(page).not.toHaveBeenCalled();
});
it.each(['/u/source/','/api/profile?username=source&legacyAlias=1'])('retains the owner-bound legacy URL for a reserved Bankeiz root: %s',async path=>{
 const value={...parsePublicProfile(profileFixture(),'alexmorgan'),username:'source'};
 const profile=vi.fn(async()=>value),page=vi.fn(async()=>html);
 const response=await handleProfilePreview(new Request('https://bankeiz.com'+path),{profile,page});
 expect(response.status).toBe(200);
 expect(response.headers.get('location')).toBeNull();
 expect(await response.text()).toContain('href="https://bankeiz.com/u/source/"');
 expect(profile).toHaveBeenCalledExactlyOnceWith('source');
});
it('answers tracked profile HEAD probes without reading or rendering the source',async()=>{
 const profile=vi.fn(),page=vi.fn(),render=vi.fn();
 const response=await handleProfilePreview(new Request('https://bankeiz.com/bjklock?fbclid=click&igsh=share',{method:'HEAD'}),{profile,page,render});
 expect(response.status).toBe(200);expect(response.headers.get('location')).toBeNull();expect(await response.text()).toBe('');expect(profile).not.toHaveBeenCalled();expect(page).not.toHaveBeenCalled();expect(render).not.toHaveBeenCalled();
});
it('keeps conflicting selectors and unknown controls invalid even beside attribution',async()=>{
 const profile=vi.fn(),page=vi.fn();
 for(const path of ['/alexmorgan?username=another','/alexmorgan?username=alexmorgan&username=alexmorgan','/alexmorgan?url=https://foreign.invalid','/alexmorgan?accountUid=foreign','/alexmorgan?manage=1','/api/profile?username=alexmorgan&username=another','/api/profile?username=alexmorgan&cursor=foreign']){
  const response=await handleProfilePreview(new Request('https://bankeiz.com'+path+'&fbclid=click&igsh=share'),{profile,page});expect(response.status).toBe(404);
 }
 expect(profile).not.toHaveBeenCalled();expect(page).not.toHaveBeenCalled();
});
it('completes tracked browser entry without a source read and preserves crawler refusals',async()=>{
 const profile=vi.fn(()=>new Promise<ReturnType<typeof parsePublicProfile>>(()=>{})),page=vi.fn(async()=>html);
 const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan?fbclid=click&igsh=share',{headers:{accept:'text/html','user-agent':'Instagram'}}),{profile,page});
 expect(response.status).toBe(200);const reader=response.body!.getReader();try{const first=new TextDecoder().decode((await reader.read()).value);expect(first).toContain('</html>');expect(profile).not.toHaveBeenCalled();expect((await reader.read()).done).toBe(true);}finally{await reader.cancel();}
 const {PublicProfileError}=await import('../server/public-profile');
 for(const status of [403,404]){
  const refusal=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan?fbclid=click',{headers:{accept:'text/html','user-agent':'facebookexternalhit/1.1'}}),{profile:async()=>{throw new PublicProfileError(status===403?'PROFILE_PRIVATE':'PROFILE_NOT_FOUND',status);},page});
  expect(refusal.status).toBe(status);expect(await refusal.text()).not.toContain('public-profile-seed');
 }
});

it('prepares the crawler renderer alongside its single authoritative profile read',async()=>{
 let sourceReady!:(value:ReturnType<typeof parsePublicProfile>)=>void,rendererReady!:()=>void;
 const source=new Promise<ReturnType<typeof parsePublicProfile>>(done=>{sourceReady=done;}),prepared=new Promise<void>(done=>{rendererReady=done;});
 const prepareRender=vi.fn(()=>prepared),profile=vi.fn(()=>source),render=vi.fn(async()=>'<article>Complete public profile</article>');
 const response=handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/',{headers:{accept:'text/html','user-agent':'Twitterbot'}}),{profile,page:async()=>html,render,prepareRender});
 await Promise.resolve();expect(prepareRender).toHaveBeenCalledOnce();expect(profile).toHaveBeenCalledOnce();expect(render).not.toHaveBeenCalled();
 rendererReady();sourceReady(parsePublicProfile(profileFixture(),'alexmorgan'));expect(await(await response).text()).toContain('Complete public profile');expect(render).toHaveBeenCalledOnce();
});
it('starts the same profile module ahead of inline CSS while preserving its complete carried source and navigation',()=>{
 const profile=parsePublicProfile(profileFixture(),'alexmorgan'),page=html.replace('</head>','<style data-public-page-style="explore">.profile-hero{color:inherit}</style><script type="module" crossorigin src="/assets/explore-test.js"></script></head>');
 const result=profilePreviewHtml(page,'alexmorgan',profile,undefined,'<article>Same public profile</article>');
 expect(result).toContain('<script type="module" async data-public-runtime-entry="explore">void import("/assets/explore-test.js");</script>');
 expect(result.indexOf('import("/assets/explore-test.js")')).toBeLessThan(result.indexOf('data-public-page-style'));
 expect(result.match(/\/assets\/explore-test\.js/g)).toHaveLength(1);
 expect(result.indexOf('public-profile-seed')).toBeLessThan(result.indexOf('receiz-navigation'));
 const payload=/<script id="public-profile-seed" type="application\/json">([\s\S]*?)<\/script>/.exec(result)![1];
 expect(JSON.parse(payload)).toEqual(profile);expect(result).toContain('<article>Same public profile</article>');
 expect(result).toContain('<script id="receiz-navigation" type="application/json">{}</script>');
});
it('keeps inline identity artwork out of preload and social-image tags',()=>{const profile=parsePublicProfile(profileFixture(),'alexmorgan');profile.avatarUrl='data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E';profile.bannerUrl=profile.avatarUrl;const result=profilePreviewHtml(html,'alexmorgan',profile),head=result.split('</head>')[0];expect(head).not.toMatch(/(?:href|content)="data:image/);expect(result).toContain('public-profile-seed');profile.avatarUrl='https://receiz.com/avatar.png';expect(profilePreviewHtml(html,'alexmorgan',profile)).toContain('<meta property="og:image" content="https://bankeiz.com/alexmorgan/og.png">');});

it('shows the existing page chrome without a seal when a compiled public profile is genuinely absent',async()=>{
 const profile=vi.fn(),render=vi.fn(),prepareRender=vi.fn(),profileContent=vi.fn(async()=>null);
 const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/',{headers:{accept:'text/html','user-agent':'Browser'}}),{profile,page:async()=>html,render,prepareRender,profileContent});
 const body=await response.text();expect(body).toContain('class="app-header"');expect(body).not.toContain('<h1>@alexmorgan</h1>');
 expect(body).not.toMatch(/profile-opening|data-profile-opening|public-entry-placeholder|animationend|setTimeout/);
 for(const work of [profile,render,prepareRender])expect(work).not.toHaveBeenCalled();expect(profileContent).toHaveBeenCalledExactlyOnceWith('alexmorgan');
});
it('serves the exact already-rendered profile with its unchanged catalog and no runtime profile lookup',async()=>{
 const generation='b'.repeat(64),pageHtml=html.replace('<script id="receiz-navigation"','<script id="public-market-seed" type="application/json">{"schema":"bank.public-market.document.v1","generation":"'+generation+'"}</script><script id="receiz-navigation"'),content='<article class="public-profile-page"><h1>Alex Morgan</h1><p>613 displayed originals</p></article>',profile=vi.fn(),render=vi.fn(),prepareRender=vi.fn();
 const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/',{headers:{accept:'text/html','user-agent':'Browser'}}),{profile,page:async()=>pageHtml,render,prepareRender,profileContent:async()=>`<!-- bank.profile.document.v1 ${generation} alexmorgan -->${content}`});
 const body=await response.text();expect(body).toContain(content);expect(body).toContain('data-public-profile-rendered="true"');expect(body).toContain('id="public-market-seed"');expect(body).not.toContain('profile-opening');for(const work of [profile,render,prepareRender])expect(work).not.toHaveBeenCalled();
});
it.each(['owner','generation'])('does not attach a compiled profile with a different %s to the carried family',async mismatch=>{
 const generation='b'.repeat(64),pageHtml=html.replace('<script id="receiz-navigation"','<script id="public-market-seed" type="application/json">{"schema":"bank.public-market.document.v1","generation":"'+generation+'"}</script><script id="receiz-navigation"');
 const response=await handleProfilePreview(new Request('https://bankeiz.com/alexmorgan/',{headers:{accept:'text/html','user-agent':'Browser'}}),{profile:vi.fn(),page:async()=>pageHtml,profileContent:async()=>`<!-- bank.profile.document.v1 ${mismatch==='generation'?'c'.repeat(64):generation} ${mismatch==='owner'?'another':'alexmorgan'} --><article>Wrong compiled profile</article>`});
 const body=await response.text();expect(body).not.toContain('Wrong compiled profile');expect(body).not.toContain('data-public-profile-rendered');expect(body).not.toContain('<h1>@alexmorgan</h1>');
});

it.each(['/bjklock/?via=RZF762488B','/bjklock?via=RZF762488B','/api/profile?username=bjklock&via=RZF762488B&igsh=shared'])('opens a Creator Circle invite without changing the profile source or canonical link: %s',async path=>{
 const profile=vi.fn(),page=vi.fn(async()=>html),profileContent=vi.fn(async()=>null);
 const response=await handleProfilePreview(new Request('https://bankeiz.com'+path,{headers:{accept:'text/html','user-agent':'Instagram'}}),{profile,page,profileContent});
 expect(response.status).toBe(200);
 const body=await response.text();
 expect(body).toContain('href="https://bankeiz.com/bjklock/"');
 expect(body).not.toContain('RZF762488B');
 expect(profileContent).toHaveBeenCalledExactlyOnceWith('bjklock');
 expect(profile).not.toHaveBeenCalled();
});
it('carries one valid invite through profile redirects and rejects ambiguous controls before reading',async()=>{
 const profile=vi.fn(),page=vi.fn();
 const open=(path:string)=>handleProfilePreview(new Request('https://bankeiz.com'+path),{profile,page});
 const redirect=await open('/u/bjklock/?via=RZF762488B&igsh=abc');
 expect(redirect.status).toBe(308);
 expect(redirect.headers.get('location')).toBe('/bjklock/?via=RZF762488B&igsh=abc');
 for(const query of ['via=','via=bad','via=RZF762488B&via=OTHER','via=RZF762488B&username=another','via=RZF762488B&image=1']){
  expect((await open('/bjklock/?'+query)).status).toBe(404);
 }
 expect(profile).not.toHaveBeenCalled();expect(page).not.toHaveBeenCalled();
});
