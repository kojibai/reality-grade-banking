import {filmFallbackPattern} from './learn-template.mjs';
import {browserPdfWorker} from './browser-pdf-worker.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer as createHttpServer} from 'node:http';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'vite';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {receivingContent} from './receiving-page.mjs';
import {readReceivingInvitationObject} from '../src/adoption/invitation.ts';

// Actual Send and receiving sheet. Only private draft storage is an in-memory
// browser fixture and the public invitation POST is intercepted locally;
// payment preparation/execution throws if accidentally used.
const output=process.env.BANK_RECEIVING_BROWSER_OUTPUT??'/private/tmp/bankeiz-adoption-browser/send';
const poster='/films/bankeiz-receive-directly.webp';
const directory=await mkdtemp(join(tmpdir(),'bank-receiving-send-'));
let server,browser;
try{
 const source=`import React,{useEffect,useState} from 'react';import{flushSync}from'react-dom';import{createRoot}from'react-dom/client';import{LiveSend}from'./src/features/account/LivePayments';import{Sheet}from'./src/components/Sheet';
 import './src/styles/tokens.css';import './src/styles/app.css';import './src/styles/features.css';
 const counts={status:0,prepare:0,execute:0,connect:0,draftLoads:0,draftWrites:0};window.counts=counts;window.heldBankRoot=document.getElementById('root');
 const identity={binding:{artifactSha256:'a'.repeat(64)},username:'restaurant',accountUsername:()=> 'restaurant',knownProfile:()=>({displayName:'Restaurant'}),knownOrganizerDisplay:()=>null,walletSend:async()=>{counts.connect++;return{status:async()=>{counts.status++;return null;},prepare:async()=>{counts.prepare++;throw Error('No financial operation in presentation fixture');},execute:async()=>{counts.execute++;throw Error('No financial operation in presentation fixture');},discard:()=>{}};}};
 Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});
 Object.defineProperty(navigator,'share',{value:async data=>{window.shared=structuredClone(data);}});
 function Fixture(){const[active,setActive]=useState(location.pathname==='/');useEffect(()=>{const changed=()=>flushSync(()=>setActive(location.pathname==='/'));addEventListener('receiz-bank:surface',changed);return()=>removeEventListener('receiz-bank:surface',changed);},[]);return <div className="console"><Sheet title="Send" active={active} onClose={()=>{}}><LiveSend active={active} identity={identity} wallet={null} initialRequest={{recipient:'supplier@example.com',amount:'250.00'}} onClose={()=>{}}/></Sheet></div>;}
 createRoot(document.getElementById('root')).render(<Fixture/>);`;
 // Reuse the real build-provenance plugin outputs without starting the app.
 const compiler=await createServer({server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'}),virtuals=new Map();
 try{for(const name of ['virtual:receiz-receiver-build','virtual:receiz-conformance-suite-build']){const id=await compiler.pluginContainer.resolveId(name),module=await compiler.pluginContainer.load(id.id);virtuals.set(name,typeof module==='string'?module:module.code);}}finally{await compiler.close();}
 await build({stdin:{contents:source,resolveDir:process.cwd(),sourcefile:'receiving-send-fixture.tsx',loader:'tsx'},bundle:true,format:'esm',platform:'browser',target:'es2022',outdir:directory,entryNames:'fixture',external:['/notes/*'],loader:{'.ttf':'dataurl'},logLevel:'silent',plugins:[browserPdfWorker,{name:'receiving-browser-inputs',setup(builder){builder.onResolve({filter:/^virtual:/},args=>({path:args.path,namespace:'actual-provenance'}));builder.onLoad({filter:/.*/,namespace:'actual-provenance'},args=>({contents:virtuals.get(args.path),loader:'js'}));builder.onLoad({filter:/[/\\]src[/\\]adoption[/\\]workspace\.ts$/},async args=>{
  const actual=await readFile(args.path,'utf8'),opening='export async function openReceivingWork(';assert.ok(actual.includes(opening));
  return{loader:'ts',contents:actual.slice(0,actual.indexOf(opening))+`let fixtureState:unknown=null;export async function openReceivingWork(binding:{artifactSha256:string}){return createReceivingWork(binding,{load:async()=>{window.counts.draftLoads++;return structuredClone(fixtureState);},save:async(next,expected)=>{if(JSON.stringify(fixtureState)!==JSON.stringify(expected))throw Error('BANK_NOTE_INTENT_CHANGED');window.counts.draftWrites++;fixtureState=structuredClone(next);}});}`};
 });}}]});
 const navigationSource='// All public guides'+(await readFile('public/learn/learn.js','utf8')).split('// All public guides')[1];
 const publicCss=(await readFile('public/learn/learn.css','utf8'))+'\n'+await readFile('public/learn/receiving.css','utf8');
 const head='<title>Receiving guide | Bankeiz fixture</title><meta name="viewport" content="width=device-width,initial-scale=1"><style data-public-page-style="receiving-fixture">'+publicCss+'\n.receiving-fixture-return{position:fixed;right:20px;bottom:20px;z-index:10000;padding:14px 20px;background:#142d50;color:white;border-radius:12px}body{min-height:2400px}</style>';
 const navigation={pages:{'/receiving/':{title:'Receiving guide | Bankeiz fixture',head,content:receivingContent().replace(filmFallbackPattern,'$1')+'<a class="receiving-fixture-return" href="/">Return to Send</a>'}},bank:{styles:['/fixture.css'],css:{'/fixture.css':await readFile(join(directory,'fixture.css'),'utf8')},head:'<title>Send | Bankeiz fixture</title><meta name="viewport" content="width=device-width,initial-scale=1">',entry:'/must-not-reimport-bank.js'}};
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Send | Bankeiz fixture</title><link rel="stylesheet" href="/fixture.css"></head><body data-bank-surface="bank"><div id="root"></div><script id="receiz-navigation" type="application/json">'+JSON.stringify(navigation).replaceAll('<','\\u003c')+'</script><script src="/navigation.js"></script><script type="module" src="/fixture.js"></script></body></html>';
 server=createHttpServer((request,response)=>{const path=new URL(request.url,'http://localhost').pathname;if(path==='/'){response.writeHead(200,{'Content-Type':'text/html'}).end(html);return;}if(path===poster){void readFile('public'+poster).then(bytes=>response.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'public, max-age=31536000, immutable'}).end(bytes));return;}if(path==='/icon.svg'){void readFile('public/icon.svg').then(bytes=>response.writeHead(200,{'Content-Type':'image/svg+xml','Cache-Control':'public, max-age=31536000, immutable'}).end(bytes));return;}if(path==='/navigation.js'){response.writeHead(200,{'Content-Type':'application/javascript'}).end(navigationSource);return;}if(path==='/fixture.js'||path==='/fixture.css'){void readFile(join(directory,path.slice(1))).then(bytes=>response.writeHead(200,{'Content-Type':path.endsWith('.css')?'text/css':'application/javascript'}).end(bytes));return;}response.writeHead(404).end();});
 await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes);});const origin=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({headless:true,...(process.env.BANK_BROWSER_EXECUTABLE?{executablePath:process.env.BANK_BROWSER_EXECUTABLE}:{})});await mkdir(output,{recursive:true});const results=[];
 for(const [width,height]of[[390,844],[1440,1000]]){
  const context=await browser.newContext({viewport:{width,height}}),page=await context.newPage(),requests=[],errors=[],network=[],publications=[];let publicationPreflights=0;
  page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>network.push({path:new URL(request.url()).pathname,type:request.resourceType()}));
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(request.url()===origin+poster&&request.resourceType()==='image'&&request.method()==='GET')return route.continue();
   if(url.origin===origin&&['/','/fixture.js','/fixture.css','/navigation.js','/icon.svg'].includes(url.pathname))return route.continue();
   const digest=url.origin==='https://receiz.com'&&!url.search&&url.pathname.match(/^\/api\/public\/display-snapshots\/([a-f0-9]{64})$/)?.[1];
   if(digest){
    const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST','access-control-allow-headers':'content-type','content-type':'application/json'};
    if(request.method()==='OPTIONS'){publicationPreflights++;return route.fulfill({status:204,headers});}
    assert.equal(request.method(),'POST','Invitation preparation must only publish its reviewed public display');const body=request.postData();assert.ok(body);assert.equal(createHash('sha256').update(body).digest('hex'),digest,'Published path must bind the actual reviewed bytes');
    const payload=readReceivingInvitationObject(JSON.parse(body));assert.equal(JSON.stringify(payload),body,'The actual publication must use its strict canonical field projection');assert.equal(request.headers().authorization,undefined);assert.equal(request.headers().cookie,undefined);publications.push({digest,payload});return route.fulfill({status:200,headers,body:JSON.stringify({ok:true,sha256:digest})});
   }
   requests.push(url.origin+url.pathname);return route.abort();
  });
  await page.goto(origin+'/#account/send');await page.getByRole('button',{name:'Review payment',exact:true}).waitFor();await page.getByRole('heading',{name:'Move money. Send it anywhere.',exact:true}).waitFor();await page.screenshot({path:join(output,`${width}-send.png`),fullPage:true});
  assert.equal(await page.getByRole('button',{name:'Help someone receive',exact:true}).isVisible(),false);await page.locator('summary').filter({hasText:'More receiving options'}).click();await page.screenshot({path:join(output,`${width}-receiving-disclosure.png`),fullPage:true});await page.getByRole('button',{name:'Help someone receive',exact:true}).click();await page.getByRole('heading',{name:'Keep your money moving.',exact:true}).waitFor();await page.screenshot({path:join(output,`${width}-options.png`),fullPage:true});
  assert.deepEqual(await page.evaluate(()=>window.counts),{status:1,connect:1,prepare:0,execute:0,draftLoads:0,draftWrites:0});
  assert.equal(publications.length,0,'Opening receiving options must not publish anything');
  const retainedMessage='Keep this receiving path through the guide and back.',recipientName='Produce Team';
  await page.getByRole('button',{name:/Prepare a receiving invitation/}).click();await page.getByPlaceholder('Recipient name or team',{exact:true}).fill(recipientName);await page.locator('.receiving-help textarea[maxlength="4000"]').fill(retainedMessage);await page.screenshot({path:join(output,`${width}-editor.png`),fullPage:true});assert.equal(publications.length,0,'Editing before preparation remains private');await page.getByRole('button',{name:'Prepare invitation',exact:true}).click();await page.getByRole('heading',{name:'Ready to share.',exact:true}).waitFor();assert.equal(publications.length,1,'Prepare publishes exactly once');assert.deepEqual(publications[0].payload,{schema:'bankeiz.receiving-invitation.v1',message:retainedMessage,senderName:'Restaurant',senderUsername:'restaurant',recipientName});assert.ok((await page.locator('.receiving-invitation-preview').textContent()).includes('To '+recipientName));await page.screenshot({path:join(output,`${width}-invitation.png`),fullPage:true});
  await page.getByRole('button',{name:'Copy invitation',exact:true}).click();await page.getByRole('status').filter({hasText:'Invitation link copied.'}).waitFor();const copied=await page.evaluate(()=>window.copied);assert.ok(copied.includes(retainedMessage));assert.ok(!copied.includes('supplier@example.com'));
  const copiedUrl=copied.match(/https:\/\/bankeiz\.com\/invitation\/[a-f0-9]{64}\//)?.[0];assert.ok(copiedUrl,'Reviewed copy must carry the prepared short invitation link');assert.equal(copiedUrl,'https://bankeiz.com/invitation/'+publications[0].digest+'/');assert.equal(publications.length,1,'Copy invitation reuses the prepared link');
  const copiedCounts=await page.evaluate(()=>window.counts);await page.locator('summary').filter({hasText:/^Invitation link$/}).click();await page.getByRole('button',{name:'Copy link',exact:true}).click();await page.waitForFunction(expected=>window.copied===expected,copiedUrl);await page.waitForFunction(()=>document.querySelector('.receiving-help')?.getAttribute('aria-busy')==='false');assert.equal(await page.evaluate(()=>window.copied),copiedUrl);assert.deepEqual(await page.evaluate(()=>window.counts),copiedCounts,'Copying the same link-copied state must not resave the draft');await page.getByRole('button',{name:'Link copied',exact:true}).locator('.lucide-check').waitFor();await page.screenshot({path:join(output,`${width}-copy-link.png`),fullPage:true});await page.getByRole('button',{name:'Copy link',exact:true}).locator('.lucide-copy').waitFor();assert.deepEqual(await page.evaluate(()=>window.counts),copiedCounts,'Resetting copy feedback must do no extra work');
  await page.getByRole('button',{name:'Share invitation',exact:true}).click();await page.getByRole('status').filter({hasText:'Sharing initiated.'}).waitFor();assert.deepEqual(await page.evaluate(()=>window.shared),{title:'Receiving money',text:retainedMessage,url:copiedUrl});
  assert.equal(publications.length,1,'URL copy, full copy and native share must not republish');
  await page.locator('.receiving-back').click();const beforeCold=network.length,expectedCounts=await page.evaluate(()=>window.counts);
  const inspectPublic=async(returnKind)=>{
   await page.getByRole('link',{name:'Explore receiving options',exact:false}).click();await page.waitForURL(origin+'/receiving/');await page.getByRole('heading',{name:'Receive directly. Keep the proof.',exact:true}).waitFor();
   assert.equal(await page.locator('dialog[open]').count(),0);assert.deepEqual(await page.evaluate(()=>({bodyFixed:document.body.style.position==='fixed',htmlHidden:document.documentElement.style.overflow==='hidden'})),{bodyFixed:false,htmlHidden:false});
   assert.equal(await page.evaluate(()=>document.getElementById('root')===window.heldBankRoot),true);assert.equal(await page.locator('#public-learn-root').textContent().then(value=>value.includes(retainedMessage)||value.includes('supplier@example.com')),false);
   await page.mouse.move(width/2,Math.min(400,height/2));await page.mouse.wheel(0,900);await page.waitForFunction(()=>scrollY>120);const scrolled=await page.evaluate(()=>scrollY);assert.ok(scrolled>120);await page.screenshot({path:join(output,`${width}-public-scroll-${returnKind}.png`)});
   assert.deepEqual(await page.evaluate(()=>window.counts),expectedCounts);
   if(returnKind==='back')await page.goBack();else await page.getByRole('link',{name:'Return to Send',exact:true}).click();
   await page.waitForURL(origin+'/#account/send');await page.getByRole('heading',{name:'Keep your money moving.',exact:true}).waitFor();assert.equal(await page.locator('dialog[open]').count(),2);assert.equal(await page.evaluate(()=>document.getElementById('root')===window.heldBankRoot),true);await page.screenshot({path:join(output,`${width}-returned-${returnKind}.png`)});
   await page.getByRole('button',{name:/Prepare a receiving invitation/}).click({timeout:5000});assert.equal(await page.locator('.receiving-help textarea[maxlength="4000"]').inputValue(),retainedMessage);assert.equal(await page.getByPlaceholder('Recipient name or team',{exact:true}).inputValue(),recipientName);await page.locator('.receiving-back').click();assert.deepEqual(await page.evaluate(()=>window.counts),expectedCounts);return scrolled;
  };
  // The cold guide has one actual static film poster (receiving-public.test).
  // Every subsequent return must use the held artwork without another read.
  await inspectPublic('back');
  const cold=network.slice(beforeCold);
  assert.deepEqual(cold.filter(r=>r.path!=='/icon.svg'||r.type!=='image'),[{path:poster,type:'image'}]);
  const beforeNavigation=network.length;
  const browserBackScroll=await inspectPublic('back'),nativeReturnScroll=await inspectPublic('bank-return');
  const navigationRequests=network.slice(beforeNavigation);assert.deepEqual(navigationRequests.filter(request=>request.type!=='image'),[],'Held public navigation must make no document, source, module or API request');assert.ok(navigationRequests.filter(request=>request.type==='image').every(request=>request.path==='/icon.svg'),'Only the existing static footer logo may enter on scroll');
  await page.locator('.receiving-help-sheet [aria-label="Close"]').click();await page.waitForFunction(()=>document.activeElement?.textContent==='Help someone receive');await page.keyboard.press('Enter');await page.getByRole('button',{name:'Continue to payment',exact:true}).click();await page.waitForFunction(()=>document.activeElement?.textContent==='Help someone receive');assert.equal(await page.getByRole('combobox').inputValue(),'supplier@example.com');
  assert.deepEqual(await page.evaluate(()=>window.counts),expectedCounts);assert.equal(publications.length,1,'Returning and reopening must retain the same publication');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  results.push({width,height,noExtraPaymentReads:true,paymentActions:0,privateRecipientExcluded:true,reviewedPersonalization:true,invitationRoute:'/invitation/<sha256>/',publicDisplayPublications:publications.length,publicationPreflights,publishedFields:Object.keys(publications[0].payload),copyAndNativeShare:true,urlOnlyCopyIcon:true,copyCheckmarkAndReset:true,copyIconExtraWrites:0,copyShareReturnExtraPublications:0,keyboardAndClose:true,focusAfterClose:true,nestedSheetsSuspended:true,publicWheelScroll:{browserBack:browserBackScroll,nativeBankReturn:nativeReturnScroll},heldRootAndDraftRestored:true,navigationRequests:0,counts:expectedCounts,noOverflow:true,accountOrProfileApiReads:0,unexpectedExternalRequests:0});await context.close();
 }
 await writeFile(join(output,'report.json'),JSON.stringify({passed:true,scope:'Actual nested Send/Receiving sheets, canonical invitation publication and held public router; real draft controller with controlled storage and locally intercepted exact public display POST; no production write or financial execution',results},null,2)+'\n');console.log(JSON.stringify({passed:true,results}));
}catch(error){await mkdir(output,{recursive:true});await writeFile(join(output,'report.json'),JSON.stringify({passed:false,scope:'Actual nested Send/Receiving sheets and held public router',error:error instanceof Error?error.message:String(error)},null,2)+'\n');throw error;}
finally{await browser?.close();if(server){server.closeAllConnections();await new Promise(yes=>server.close(yes));}await rm(directory,{recursive:true,force:true});}
