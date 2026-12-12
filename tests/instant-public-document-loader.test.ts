// @vitest-environment happy-dom
import{createHash}from'node:crypto';
import{readFileSync}from'node:fs';
import{expect,it,vi}from'vitest';
const script=readFileSync('public/learn/discover.js','utf8').replace('export function init','function init');
const generation='a'.repeat(64),build='b'.repeat(64),coordinate='c'.repeat(64);
const html=(runtime:string,path:string)=>`<!doctype html><html><head><title>${runtime}</title><script type="module" src="/assets/${runtime}-held.js"></script></head><body><div data-public-runtime="${runtime}"><main>${runtime} held current content</main></div><script id="${runtime==='ledger'?'public-ledger-document-seed':'public-market-seed'}" type="application/json">${JSON.stringify({schema:runtime==='ledger'?'bank.public-ledger.document.v1':'bank.public-market.document.v1',generation,path})}</script></body></html>`;
const headers=(body:string,overrides:Record<string,string>={})=>({'content-type':'text/html','x-receiz-public-html-state':'current','x-receiz-public-state-coordinate':coordinate,'x-receiz-public-material-revision':generation,'x-receiz-public-render-build':build,'x-receiz-public-html-sha256':createHash('sha256').update(body).digest('hex'),...overrides});
function install(fetcher:typeof fetch,pages:Record<string,any>,loader=script){const navigate=vi.fn(),assign=vi.fn(),location={href:'https://bankeiz.com/explore/',origin:'https://bankeiz.com',assign};const init=new Function('document','location','fetch','URL','DOMParser','dispatchEvent','CustomEvent',loader+';return init;')(document,location,fetcher,URL,DOMParser,dispatchEvent,CustomEvent);return{open:init(pages,navigate),navigate,assign};}
it('fetches the first missing Ledger body once from its existing saved HTML and carries its exact seed into the retained workspace',async()=>{
 const body=html('ledger','ledger'),fetcher=vi.fn(async(_input:RequestInfo|URL,_init?:RequestInit)=>new Response(body,{headers:headers(body)})),pages:Record<string,any>={'/explore/':{runtime:'explore',preparedBuild:build,content:'held'},'/ledger/':{runtime:'ledger',entry:'/assets/ledger-held.js',content:''}};
 const {open,navigate}=install(fetcher,pages);await open(new URL('https://bankeiz.com/ledger/'));expect(fetcher).toHaveBeenCalledTimes(1);expect(fetcher.mock.calls[0][0]).toBe('/api/explore?path=ledger');expect(navigate).toHaveBeenCalledWith('/ledger/');expect(pages['/ledger/']).toMatchObject({runtime:'ledger',entry:'/assets/ledger-held.js',preparedRevision:generation,preparedBuild:build});expect(pages['/ledger/'].content).toContain('public-ledger-document-seed');expect(pages['/ledger/'].content).toContain('held current content');
});
it('opens a current guide from an older prepared profile in one request and rejects changed bytes before decoding',async()=>{
 const path='/learn/how-value-works/',base='/learn/footer-navigation-a123456789abcdef/';
 const page={head:'<title>Current guide</title>',content:'<main>Current guide with its examples</main>'};
 const packet=JSON.stringify({pages:{[path]:page}}),digest=createHash('sha256').update(packet).digest('hex');
 const loader=script.replace('/* guideIndex */null',JSON.stringify({base,digests:{[path]:digest}}));
 const pages:Record<string,any>={[path]:{content:'',head:'',headSha256:build,contentSha256:generation}};
 const response=(s:string)=>new Response(s,{headers:{'content-type':'application/json'}});
 const fetcher=vi.fn().mockResolvedValueOnce(response(packet.replace('Current','Changed'))).mockResolvedValueOnce(response(packet));
 const decodeNavigationEnvelope=vi.fn((s:string)=>({navigation:JSON.parse(s)}));
 vi.stubGlobal('__bankNavigationEnvelope',{decodeNavigationEnvelope});
 try{
  const {open,navigate,assign}=install(fetcher,pages,loader),url=new URL('https://bankeiz.com'+path);
  await open(url);expect(navigate).not.toHaveBeenCalled();expect(decodeNavigationEnvelope).not.toHaveBeenCalled();
  await open(url);expect(navigate).toHaveBeenCalledExactlyOnceWith(path);expect(assign).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledTimes(2);expect(fetcher.mock.calls[1][0]).toBe(base+'learn~how-value-works.json');
  expect(pages[path]).toEqual(page);
 }finally{vi.unstubAllGlobals();}
});
it('refuses a changed standalone guide packet and retries the exact page in place',async()=>{
 const path='/learn/how-value-works/',prefix='/learn/footer-navigation-1234567890abcdef/';
 const page={head:'<title>Guide</title>',content:'<main>Retained guide</main>'};
 const packet=JSON.stringify({pages:{[path]:page}}),sha=(s:string)=>createHash('sha256').update(s).digest('hex');
 const pages:Record<string,any>={[path]:{head:'',content:'',headSha256:sha(page.head),guidePacket:prefix+sha(packet)}};
 const response=(s:string)=>new Response(s,{headers:{'content-type':'application/json'}});
 const fetcher=vi.fn().mockResolvedValueOnce(response(packet+' ')).mockResolvedValueOnce(response(packet));
 const decodeNavigationEnvelope=vi.fn((s:string)=>({navigation:JSON.parse(s)}));
 vi.stubGlobal('__bankNavigationEnvelope',{decodeNavigationEnvelope});
 try{
  const {open,navigate,assign}=install(fetcher,pages),url=new URL('https://bankeiz.com'+path+'#detail');
  await open(url);expect(navigate).not.toHaveBeenCalled();expect(decodeNavigationEnvelope).not.toHaveBeenCalled();
  await open(url);expect(navigate).toHaveBeenCalledExactlyOnceWith(path+'#detail');
  expect(pages[path]).toEqual(page);expect(assign).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher).toHaveBeenCalledWith(prefix+'learn~how-value-works.json',expect.objectContaining({credentials:'omit',redirect:'error'}));
 }finally{vi.unstubAllGlobals();}
});
it('loads only a known missing static guide through the same router without a document navigation',async()=>{
 const body='<html><head><title>Guide</title></head><body><div id="public-learn-root"><main>Exact existing guide</main></div><script id="receiz-navigation" type="application/json">{}</script></body></html>',fetcher=vi.fn(async(_input:RequestInfo|URL,_init?:RequestInit)=>new Response(body,{headers:{'content-type':'text/html'}})),pages:Record<string,any>={'/learn/guide/':{content:'',head:'<title>Held Guide</title>',contentSha256:createHash('sha256').update('<main>Exact existing guide</main>').digest('hex')}};
 const {open,navigate,assign}=install(fetcher,pages);await open(new URL('https://bankeiz.com/learn/guide/#next'));expect(fetcher).toHaveBeenCalledTimes(1);expect(navigate).toHaveBeenCalledWith('/learn/guide/#next');expect(pages['/learn/guide/'].content).toBe('<main>Exact existing guide</main>');expect(pages['/learn/guide/'].head).toBe('<title>Held Guide</title>');await open(new URL('https://bankeiz.com/unknown/'));expect(fetcher).toHaveBeenCalledTimes(1);expect(assign).not.toHaveBeenCalled();
});
it.each(['build','digest','withdrawal','seed'])('keeps the current surface when first saved HTML fails its %s guard',async failure=>{
 let body=html('ledger','ledger'),responseHeaders=headers(body);if(failure==='build')responseHeaders['x-receiz-public-render-build']='d'.repeat(64);if(failure==='digest')body+='tampered';if(failure==='seed'){body=body.replace(generation,'e'.repeat(64));responseHeaders=headers(body);}
 const fetcher=vi.fn(async(_input:RequestInfo|URL,_init?:RequestInit)=>new Response(failure==='withdrawal'?null:body,{status:failure==='withdrawal'?503:200,headers:responseHeaders})),pages:Record<string,any>={'/ledger/':{runtime:'ledger',entry:'/assets/ledger-held.js',preparedBuild:build,content:''}},before=pages['/ledger/'],{open,navigate,assign}=install(fetcher,pages);
 await open(new URL('https://bankeiz.com/ledger/'));expect(navigate).not.toHaveBeenCalled();expect(pages['/ledger/']).toBe(before);expect(assign).not.toHaveBeenCalled();expect(document.getElementById('public-navigation-status')?.textContent).toContain('Try again');
});

it('refuses a newer static body or changed shared examples beneath the held guide controller',async()=>{
 const old='<main>Held guide<template data-example-views>{"screen":0}</template></main>',shared='<template data-shared-example-views>["Held view"]</template>',sha=(text:string)=>createHash('sha256').update(text).digest('hex');
 for(const [body,table]of [[old.replace('Held guide','New guide'),shared],[old,shared.replace('Held view','New view')]]){const text='<html><head><title>Guide C</title></head><body><div id="public-learn-root">'+body+'</div><script id="receiz-navigation" type="application/json">{}</script>'+table+'</body></html>',pages:Record<string,any>={'/learn/guide/':{content:'',head:'Held B head',contentSha256:sha(old),sharedExampleSha256:sha(shared)}},before=pages['/learn/guide/'],fetcher=vi.fn(async()=>new Response(text,{headers:{'content-type':'text/html'}})),{open,navigate}=install(fetcher,pages);await open(new URL('https://bankeiz.com/learn/guide/'));expect(navigate).not.toHaveBeenCalled();expect(pages['/learn/guide/']).toBe(before);}
 const text='<html><head><title>Guide</title></head><body><div id="public-learn-root">'+old+'</div><script id="receiz-navigation" type="application/json">{}</script>'+shared+'</body></html>',pages:Record<string,any>={'/learn/guide/':{content:'',head:'Held B head',contentSha256:sha(old),sharedExampleSha256:sha(shared)}},{open,navigate}=install(vi.fn(async()=>new Response(text,{headers:{'content-type':'text/html'}})),pages);await open(new URL('https://bankeiz.com/learn/guide/'));expect(navigate).toHaveBeenCalledWith('/learn/guide/');expect(pages['/learn/guide/'].content).toContain(shared);
});
it.each(['fetch','body'])('settles an ignoring %s at the deadline and permits the next explicit retry',async kind=>{
 const body=html('ledger','ledger'),controller=new AbortController(),timeout=vi.spyOn(AbortSignal,'timeout').mockReturnValue(controller.signal);let cancelled=false;
 const stalled=kind==='fetch'?new Promise<Response>(()=>{}):Promise.resolve(new Response(new ReadableStream({cancel(){cancelled=true;return new Promise(()=>{});}}),{headers:headers(body)})),fetcher=vi.fn().mockReturnValueOnce(stalled).mockResolvedValue(new Response(body,{headers:headers(body)})),pages:Record<string,any>={'/ledger/':{runtime:'ledger',entry:'/assets/ledger-held.js',preparedBuild:build,content:''}},{open,navigate}=install(fetcher,pages);
 const first=open(new URL('https://bankeiz.com/ledger/'));setTimeout(()=>controller.abort(Error('test deadline')),10);await Promise.race([first,new Promise((_resolve,reject)=>setTimeout(()=>reject(Error('DEADLINE_DID_NOT_SETTLE')),200))]);expect(navigate).not.toHaveBeenCalled();if(kind==='body')expect(cancelled).toBe(true);timeout.mockRestore();await open(new URL('https://bankeiz.com/ledger/'));expect(fetcher).toHaveBeenCalledTimes(2);expect(navigate).toHaveBeenCalledOnce();
});

it.each(['valid','appearance','mismatch','invalid-length'])('recovers only the exact held static head from lightweight metadata: %s',async mode=>{
 const theme='<meta name="theme-color" content="#fbfcfe">',appearance='<style id="bankeiz-appearance">:root{color-scheme:light dark}</style><script>installAppearance()</script>';
 const held='<meta charset="utf-8">'+theme+'<title>Held guide · Φ</title><style data-public-page-style="guide">.guide{color:navy}</style>';
 const decorated=held.replace(theme,theme+appearance),received=mode==='valid'?held:mode==='mismatch'?decorated.replace('navy','red'):decorated;
 const body='<main>Same held guide body</main>',text='<html><head>'+received+'<link rel="alternate" href="/reading/guide/"></head><body><div id="public-learn-root">'+body+'</div><script id="receiz-navigation" type="application/json">{}</script></body></html>',sha=(value:string)=>createHash('sha256').update(value).digest('hex'),pages:Record<string,any>={'/learn/guide/':{head:'',headSha256:sha(held),headLength:mode==='invalid-length'?-1:held.length,content:'',contentSha256:sha(body)}},before=pages['/learn/guide/'],fetcher=vi.fn(async()=>new Response(text,{headers:{'content-type':'text/html'}})),{open,navigate}=install(fetcher,pages);
 await open(new URL('https://bankeiz.com/learn/guide/'));expect(fetcher).toHaveBeenCalledTimes(1);if(mode==='valid'||mode==='appearance'){expect(navigate).toHaveBeenCalledWith('/learn/guide/');expect(pages['/learn/guide/'].head).toBe(held);expect(pages['/learn/guide/'].head).not.toContain('/reading/');}else{expect(navigate).not.toHaveBeenCalled();expect(pages['/learn/guide/']).toBe(before);}
});

it('loads the shared Verify document for a digest alias while preserving the actual target and fragment',async()=>{
 const digest='e'.repeat(64),target='/verify/'+digest+'/',body='<html><head><title>Held verifier</title><script type="module" src="/assets/verify-held.js"></script></head><body><div data-public-runtime="verify"><main>Existing public verifier</main></div></body></html>',fetcher=vi.fn(async()=>new Response(body,{headers:{'content-type':'text/html'}})),pages:Record<string,any>={'/verify/':{runtime:'verify',entry:'/assets/verify-held.js',head:'',content:''}},{open,navigate,assign}=install(fetcher,pages);
 await open(new URL('https://bankeiz.com'+target+'#inspect'));expect(fetcher).toHaveBeenCalledExactlyOnceWith('/verify/',expect.objectContaining({credentials:'omit'}));expect(navigate).toHaveBeenCalledExactlyOnceWith(target+'#inspect');expect(pages['/verify/']).toMatchObject({runtime:'verify',entry:'/assets/verify-held.js',content:'<main>Existing public verifier</main>'});expect(pages[target]).toBeUndefined();expect(assign).not.toHaveBeenCalled();
});

it.each(['current','retained'])('carries only actual %s response state and the Bank identity captured before the public read',async state=>{
 const marker=document.createElement('script');marker.id='receiz-navigation';document.getElementById(marker.id)?.remove();document.body.append(marker);const originalIdentity=Object.freeze({local:'held-C'}),laterIdentity=Object.freeze({local:'later-D'});let identity:Readonly<{local:string}>=originalIdentity;const order:string[]=[];Object.assign(marker,{publicMarketIdentity:()=>{order.push('identity');return identity;}});
 const body=html('explore','explore'),values=headers(body,state==='retained'?{'x-receiz-public-html-state':'retained','x-receiz-public-pending-state-coordinate':'d'.repeat(64)}:{});let finish!:(value:Response)=>void;const waiting=new Promise<Response>(resolve=>{finish=resolve;}),fetcher=vi.fn(()=>{order.push('fetch');return waiting;}),pages:Record<string,any>={'/explore/':{runtime:'explore',entry:'/assets/explore-held.js',preparedBuild:build,content:''}},{open}=install(fetcher,pages);
 try{const request=open(new URL('https://bankeiz.com/explore/')),captured=[...order];identity=laterIdentity;finish(new Response(body,{headers:values}));await request;expect(captured).toEqual(['identity','fetch']);expect(pages['/explore/'].preparedState).toBe(state);expect(pages['/explore/'].preparedBankIdentity).toBe(originalIdentity);expect(pages['/explore/'].preparedBankIdentity).not.toBe(laterIdentity);}
 finally{marker.remove();}
});
it('refreshes same-body HEAD classification and intent identity without another body read',async()=>{
 const marker=document.createElement('script');marker.id='receiz-navigation';document.getElementById(marker.id)?.remove();document.body.append(marker);const identity=Object.freeze({local:'qualified-C'});Object.assign(marker,{publicMarketIdentity:()=>identity});const body=html('explore','explore'),fetcher=vi.fn(async()=>new Response(null,{headers:headers(body,{'x-receiz-public-html-state':'retained','x-receiz-public-pending-state-coordinate':'d'.repeat(64)})})),held={runtime:'explore',entry:'/assets/explore-held.js',head:'Held head',content:'Held whole body',preparedRevision:generation,preparedBuild:build,preparedHtmlSha256:createHash('sha256').update(body).digest('hex'),preparedState:'current',preparedBankIdentity:null},pages:Record<string,any>={'/explore/':held},{open}=install(fetcher,pages);
 try{await open(new URL('https://bankeiz.com/explore/'));expect(fetcher).toHaveBeenCalledExactlyOnceWith('/api/explore?path=explore',expect.objectContaining({method:'HEAD'}));expect(pages['/explore/']).toMatchObject({content:held.content,head:held.head,preparedState:'retained'});expect(pages['/explore/'].preparedBankIdentity).toBe(identity);}
 finally{marker.remove();}
});
