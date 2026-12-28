import {publicProfileUsername} from '../src/receiz/account-name.js';
import {bankMarkSvg} from '../branding/bank-mark.mjs';
import {creatorCode} from '../src/receiz/creator-report.js';
import {isShareTrackingKey} from './share-tracking.js';
import {publicProfileSocialImage,profilePagePath,profilePageUsername,profileUsername,type PublicProfile} from '../src/receiz/public-profile.js';
import {readPublicProfile,readPublicProfileHeader,PublicProfileError} from './public-profile.js';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {publicReadingLinks} from './public-reading-links.js';
import {profileNavigationHtml} from './profile-navigation.js';
import {legacyReceivingUsername} from '../native/receiz/app/lib/profile/receivingUsername.js';
import {fullReceivingProfileName,fullReceivingProfilePath,readPublicProfileAlias} from './profile-alias.js';
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function profilePageTemplate(html:string){
 const template=profileNavigationHtml(html).replace(/<title>[\s\S]*?<\/title>/gi,'').replace(/<meta\b[^>]*(?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/gi,'').replace(/<link\b[^>]*(?:rel="canonical"|data-public-reading="(?:html|text)")[^>]*>/gi,'').replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi,'');
 const entry=template.match(/<script\b(?=[^>]*\btype="module")(?=[^>]*\bsrc="(\/assets\/explore-[\w.-]+\.js|\/src\/public-explorer\/main\.tsx)")[^>]*><\/script>/i);
 if(!entry)return template;
 // Start the same module alongside the carried HTML without making its
 // dependency graph a prerequisite for the document's load event.
 const start=`<script type="module" async data-public-runtime-entry="explore">void import(${JSON.stringify(entry[1])});</script>`;
 const style=/<style\b[^>]*\bdata-public-page-style="explore"/i;
 return style.test(template)?template.replace(entry[0],'').replace(style,match=>start+match):template.replace(entry[0],start);
}
function prepareProfileShell(html:string,built?:string){
 let family='';
 const withoutSeed=html.replace(/(<script id="public-market-seed" type="application\/json">[\s\S]*?<\/script>)\s*/g,(_,script)=>{
  if(!family)family=script;
  return '';
 });
 const generation=family.match(/<script id="public-market-seed" type="application\/json">([^<]{1,512})/)?.[1].match(/"generation":"([a-f0-9]{64})"/)?.[1];
 // The navigation depends only on the template, never on the owner or catalog.
 const digest=createHash('sha256').update(withoutSeed).digest('hex');
 const prepared=built?.startsWith(digest+'\n')?built.slice(digest.length+1):profilePageTemplate(withoutSeed);
 return {prepared,family,generation,navigationSeed:html.includes('<script id="receiz-navigation"'),digest};
}
export function buildProfileShell(html:string){
 const {digest,prepared}=prepareProfileShell(html);
 return digest+'\n'+prepared;
}
type ProfileShell=ReturnType<typeof prepareProfileShell>;

// Only the immutable deployment template is shared. Select the owner,
// compiled fragment and any later public delivery on every request.
let bundledShell:Promise<ProfileShell>|undefined;
function readProfileShell(){
 return bundledShell??=import('node:fs/promises')
  .then(({readFile})=>Promise.all([
   readFile('dist/explore/index.html','utf8'),
   readFile('server/profile-runtime/profile-pages/shell.txt','utf8').catch(()=>undefined),
  ]))
  .then(([html,built])=>prepareProfileShell(html,built))
  .catch(error=>{bundledShell=undefined;throw error;});
}

export function profilePreviewHtml(html:string|ProfileShell,username:string,profile:PublicProfile|null,error?:string,content?:string,carryFamily=false,compiledPublicName?:string,carryProfile=false){
 const publicUsername=publicProfileUsername(username,profile?.receivingUsername??compiledPublicName);
 const name=profile?.displayName?.trim()||'Profile',title=name+' | Bankeiz',description=profile?.bio??`Explore @${publicUsername}'s public assets and activity.`,canonical='https://bankeiz.com'+profilePagePath(publicUsername);
 const socialImage=profile||content?publicProfileSocialImage({username,receivingUsername:profile?.receivingUsername??compiledPublicName}):null;
 const imageAlt=profile?`${profile.displayName} (@${publicUsername}) on Bankeiz`:`@${publicUsername} on Bankeiz`;
 const tags=`<title>${escape(title)}</title><meta name="description" content="${escape(description)}"><meta name="robots" content="${profile?'index,follow,max-image-preview:large':'noindex,follow'}"><link rel="canonical" href="${canonical}"><meta property="og:type" content="profile"><meta property="og:site_name" content="Bankeiz"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${canonical}">${socialImage?`<meta property="og:image" content="${escape(socialImage)}"><meta property="og:image:secure_url" content="${escape(socialImage)}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1730"><meta property="og:image:height" content="909"><meta property="og:image:alt" content="${escape(imageAlt)}"><meta name="twitter:image" content="${escape(socialImage)}"><meta name="twitter:image:alt" content="${escape(imageAlt)}">`:''}<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escape(title)}"><meta name="twitter:description" content="${escape(description)}">`;
 const frameMarker=content?.match(/^<!-- bank\.profile\.frame ([A-Za-z0-9_-]{1,1024}) -->/);
 const frame=frameMarker?Buffer.from(frameMarker[1],'base64url').toString('utf8'):null;if(frameMarker)content=content!.slice(frameMarker[0].length);
 const opening=content?.match(/^<script id="public-profile-frame" type="application\/json">[\s\S]*?<\/script>/)?.[0];
 if(opening)content=content!.slice(opening.length);
 const seed=profile&&(!carryFamily||carryProfile)?`<script id="public-profile-seed" type="application/json">${JSON.stringify(profile).replaceAll('<','\\u003c')}</script>`:error?`<script id="public-profile-error" type="application/json">${JSON.stringify({username,code:error,at:Date.now()})}</script>`:'';
 const images=[...new Set([profile?.bannerUrl,profile?.avatarUrl,...(profile?.items.slice(0,2).map(item=>item.artworkUrl)??[])].filter((value):value is string=>!!value&&!value.startsWith('data:')))];
 const hints=images.map((src,index)=>`<link rel="preload" as="image" href="${escape(src)}" referrerpolicy="no-referrer"${src.includes('/api/proof-material/packages/')?' crossorigin="anonymous"':''}${index<2?' fetchpriority="high"':''}>`).join('');
 const shell=typeof html==='string'?prepareProfileShell(html):html;
 const {navigationSeed,prepared}=shell;
 // Only genuinely missing compiled profiles use the existing page chrome;
 // known profiles arrive as their actual HTML, without a transition screen.
 const initial=content??`<div class="console public-explorer is-profile"><header class="app-header"><a class="bank-home-mark" href="/" aria-label="Bankeiz home">${bankMarkSvg}</a><div class="header-tools"><a href="/discover/" class="icon-button" aria-label="Discover people and their work" title="Discover"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-search" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg></a><a class="avatar explorer-account" href="/" aria-label="Open your account"><span class="profile-avatar" aria-hidden="true"><span>ID</span></span></a></div></header><main class="main-panel" id="explorer-main"><section class="public-profile-page" aria-label="Public profile"></section></main></div>`;
 const family=carryFamily?shell.family:'';
 const charset=/<meta\s+charset\s*=\s*["'][^"']+["']\s*\/?>/i;
 const tagged=charset.test(prepared)?prepared.replace(charset,match=>match+tags):prepared.replace(/<head\b[^>]*>/i,match=>match+tags);
 return tagged
 .replace('</head>',()=>hints+(profile?publicReadingLinks('profile',username):'')+'</head>').replace(/(<div id="public-explore-root"[^>]*>)[\s\S]*?(<\/div>\s*(?:<noscript>[\s\S]*?<\/noscript>\s*)?(?=<script (?:data-bank-style-tail|id="receiz-navigation")))/,(_whole,start,end)=>(family||profile&&content?start.replace('>',` data-public-profile-entry="${username}"${content?' data-public-profile-rendered="true"':''}${profile&&(!carryFamily||carryProfile)?' data-public-profile-source="true"':''}${frame?' data-public-first-frame="'+escape(frame)+'"':''}>`):start)+initial+end).replace(navigationSeed?'<script id="receiz-navigation"':'</body>',()=>(opening??'')+family+seed+(navigationSeed?'<script id="receiz-navigation"':'</body>'));
}
export async function prepareProfileDocument(){const path=pathToFileURL(resolve('server/profile-runtime/profile-document.mjs')).href;return import(/* @vite-ignore */ path);}
export async function renderProfileDocument(profile:PublicProfile):Promise<string>{return(await prepareProfileDocument()).renderPublicProfile(profile);}
type Dependencies={header?:typeof readPublicProfileHeader;image?:(profile:Awaited<ReturnType<typeof readPublicProfileHeader>>)=>Promise<Uint8Array>;profile:typeof readPublicProfile;page():Promise<string|ProfileShell>;render?:(profile:PublicProfile)=>Promise<string>;prepareRender?:()=>Promise<unknown>;profileContent?:(username:string)=>Promise<string|null>;alias?:(username:string)=>Promise<string|null>;missingDocument?:(username:string)=>Promise<Response>};
export async function handleProfilePreview(request:Request,deps?:Dependencies){
 const url=new URL(request.url),imagePath=url.pathname.endsWith('/og.png')?url.pathname.slice(0,-6):null,image=imagePath!==null||url.searchParams.get('image')==='1',username=url.pathname.replace(/\/$/,'')==='/api/profile'?profileUsername(url.searchParams.get('username'))??fullReceivingProfileName(url.searchParams.get('username')):profilePageUsername(imagePath??url.pathname)??fullReceivingProfilePath(imagePath??url.pathname),headers={'Cache-Control':'no-store, no-transform','Content-Type':image?'image/png':'text/html; charset=utf-8','Content-Disposition':'inline','X-Content-Type-Options':'nosniff'};
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
 // The invite belongs to the visitor's URL, never the profile lookup or its canonical metadata.
 const via=url.searchParams.getAll('via');
 const profileTracking=(key:string)=>isShareTrackingKey(key)||
  (key==='via'&&!image&&via.length===1&&creatorCode(via[0]));
 if(!username||url.hash||[...url.searchParams.keys()].some(key=>!profileTracking(key)&&(!['username',...(image?['image']:['legacyAlias'])].includes(key)||url.searchParams.getAll(key).length!==1))||url.searchParams.has('username')&&url.searchParams.get('username')!==username||url.searchParams.has('image')&&url.searchParams.get('image')!=='1'||url.searchParams.has('legacyAlias')&&url.searchParams.get('legacyAlias')!=='1')return new Response('Profile not found.',{status:404,headers});
 if(!image&&(url.pathname.startsWith('/u/')||url.searchParams.get('legacyAlias')==='1')&&profileUsername(username)){
  const path=profilePagePath(username);
  if(!path.startsWith('/u/')){
   const tracking=new URLSearchParams([...url.searchParams].filter(([key])=>profileTracking(key))).toString();
   return new Response(null,{status:308,headers:{...headers,Location:path+(tracking?'?'+tracking:'')}});
  }
 }
 // Social image work has its own request. It never joins HTML or Source first paint.
 if(image){
  if(request.method==='HEAD')return new Response(null,{headers});
  try{
   let selected=username;
   if(fullReceivingProfileName(username)){const alias=await(deps?.alias??readPublicProfileAlias)(username);if(!alias)throw new PublicProfileError('PROFILE_NOT_FOUND',404);selected=alias;}
   const profile=await(deps?.header??readPublicProfileHeader)(selected);
   if(profile.username!==selected||publicProfileUsername(profile.username,profile.receivingUsername)!==publicProfileUsername(username,profile.receivingUsername))throw new PublicProfileError('PROFILE_IDENTITY_MISMATCH',503);
   const png=await(deps?.image??(async profile=>{const path=pathToFileURL(resolve('server/profile-runtime/profile-share-art.mjs')).href;return(await import(/* @vite-ignore */ path)).renderProfileImage(profile);}))(profile);
   return new Response(png as Uint8Array<ArrayBuffer>,{headers:{...headers,'Cache-Control':'public, max-age=60, s-maxage=300'}});
  }catch(error){const status=error instanceof PublicProfileError?error.status:503;return new Response(null,{status,headers:{...headers,'Cache-Control':'no-store'}});}
 }
 const resolveAlias=async()=>{
  try{const canonical=await(deps?.alias??readPublicProfileAlias)(username);if(!canonical)return new Response('Profile not found.',{status:404,headers});
   if(canonical!==username){if(!profileUsername(canonical))throw Error('PROFILE_ALIAS_UNAVAILABLE');const tracking=new URLSearchParams([...url.searchParams].filter(([key])=>profileTracking(key))),suffix=tracking.size?'?'+tracking:'';return new Response(null,{status:307,headers:{...headers,Location:profilePagePath(canonical)+suffix}});}
   return null;
  }catch{return new Response('This profile could not be opened. Please try again.',{status:503,headers});}
 };
 if(request.method==='HEAD'){if(username.length===25)return await resolveAlias()??new Response(null,{status:404,headers});return new Response(null,{headers});}
 // Browser entry uses the complete existing document. Its public reader can
 // show local state immediately and resolve only missing metadata afterward.
 const browser=request.headers.get('accept')?.includes('text/html')&&!/bot|crawler|spider|slurp|facebookexternalhit|whatsapp|telegram|discord|slack/i.test(request.headers.get('user-agent')??'');
 const dependencies:Dependencies=deps??{profile:readPublicProfile,
  // The held complete family opens synchronously with the static interface.
  // A visit does not check another server document before displaying it.
  page:readProfileShell,
  profileContent:async name=>{try{return await(await import('node:fs/promises')).readFile('server/profile-runtime/profile-pages/'+name+'.html','utf8');}catch{return null;}},
  render:renderProfileDocument,prepareRender:prepareProfileDocument,
  missingDocument:async name=>{const target=new URL('/api/explore',url.origin);target.searchParams.set('path','profile/'+name);return(await import('./prepared-public-market.js')).handlePreparedPublicMarket(new Request(target,{signal:request.signal,headers:{accept:'text/html'}}));}};
 const compiled=browser?dependencies.profileContent?.(username).catch(()=>null):undefined;
 if(!browser&&fullReceivingProfileName(username)){const redirect=await resolveAlias();if(redirect)return redirect;}
 const renderer=browser?undefined:dependencies.prepareRender?.();void renderer?.catch(()=>{});
 const source=browser?null:dependencies.profile(username).then(async profile=>{await renderer;return {profile,content:await dependencies.render?.(profile),error:null};}).catch(error=>({profile:null,content:undefined,error}));
 let html:ProfileShell;
 try{
  const page=await dependencies.page();
  html=typeof page==='string'?prepareProfileShell(page):page;
 }catch{return new Response('This profile could not be opened. Please try again.',{status:503,headers});}
 if(!source){
  let routeName=username,content=await compiled,match=content?.match(/^<!-- bank\.profile\.document\.v1 ([a-f0-9]{64}) ([a-z0-9_]{3,24})(?: ([a-z0-9]{18}))? -->/);
  const {generation}=html;
  let selected=match&&match[1]===generation&&match[2]===routeName?content!.slice(match[0].length):undefined;
  const fullName=fullReceivingProfileName(username)?.replace(/^receiz_/,'');
  const readSaved=async (name:string)=>{
   if(!dependencies.missingDocument)return null;
   try{
    const saved=await dependencies.missingDocument(name);
    if(saved.ok||saved.status===403||saved.headers.get('x-receiz-public-html-withdrawn')==='1')return saved;
    await saved.body?.cancel();
   }catch{if(request.signal.aborted)throw request.signal.reason;}
   return null;
  };
  let savedPublicName=false;
  if(!selected&&fullName){
   // Try the already compiled alias fragment by its exact carried full
   // name. The derived short key is only a local file locator.
   const legacy=legacyReceivingUsername(fullName);
   if(legacy){
    content=await dependencies.profileContent?.(legacy).catch(()=>null);
    match=content?.match(/^<!-- bank\.profile\.document\.v1 ([a-f0-9]{64}) ([a-z0-9_]{3,24})(?: ([a-z0-9]{18}))? -->/);
    if(match&&match[1]===generation&&match[2]===legacy&&match[3]===fullName){routeName=legacy;selected=content!.slice(match[0].length);}
   }
   // New profiles are served by their complete name in the existing saved
   // delivery. This keeps a separate Receiz alias HEAD off the ready path.
   if(!selected&&username===fullName&&dependencies.missingDocument){
    savedPublicName=true;
    const saved=await readSaved(fullName);if(saved)return saved;
   }
   if(!selected&&dependencies.render&&dependencies.missingDocument){
    // Unknown aliases use the same owner-bound public response as crawlers.
    // Do not resolve a name with HEAD and then read an unbound name separately.
    try{
     const profile=await dependencies.profile(username),content=await dependencies.render(profile);
     return new Response(profilePreviewHtml(html,profile.username,profile,undefined,content,true,undefined,true),{headers});
    }catch(error){
     const status=error instanceof PublicProfileError?error.status:503;
     return new Response(profilePreviewHtml(html,username,null,status===403?'PROFILE_PRIVATE':status===404?'PROFILE_NOT_FOUND':'PROFILE_UNAVAILABLE'),{status,headers});
    }
   }
   if(!selected){
    const resolved=await resolveAlias();
    if(resolved?.status===307){
     routeName=profilePageUsername(new URL(resolved.headers.get('location')!,url).pathname)??username;
    }else if(resolved)return resolved;
   }
  }
  // An uncompiled profile consumes the producer-saved document itself.
  if(!selected&&(!savedPublicName||routeName!==username)){
   const saved=await readSaved(routeName);if(saved)return saved;
  }
  if(!selected&&dependencies.missingDocument&&dependencies.render){
   // Only an absent saved view reaches the existing exact public reader.
   // Return its actual profile in the first response, never successive shells.
   try{
    const profile=await dependencies.profile(routeName),content=await dependencies.render(profile);
    return new Response(profilePreviewHtml(html,profile.username,profile,undefined,content,true,undefined,true),{headers});
   }catch(error){
    const status=error instanceof PublicProfileError?error.status:503;
    return new Response(profilePreviewHtml(html,routeName,null,status===403?'PROFILE_PRIVATE':status===404?'PROFILE_NOT_FOUND':'PROFILE_UNAVAILABLE'),{status,headers});
   }
  }
  return new Response(profilePreviewHtml(html,routeName,null,undefined,selected,true,fullName??(selected?match?.[3]:undefined)),{headers});
 }
 // Crawlers keep one exact public profile, its rendered body and refusal status.
 const result=await source,status=result.error instanceof PublicProfileError?result.error.status:result.error?503:200,code=status===403?'PROFILE_PRIVATE':status===404?'PROFILE_NOT_FOUND':'PROFILE_UNAVAILABLE';
 return new Response(profilePreviewHtml(html,username,result.profile,result.error?code:undefined,result.content),{status,headers});
}
