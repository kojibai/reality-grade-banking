// Exercise emitted, unbundled ESM in plain Node. Vite must not mask import
// resolution errors in production function graphs. No upstream requests run.
import ts from 'typescript';
import {constants} from 'node:fs';
import {mkdtemp,readFile,writeFile,mkdir,symlink,rm,stat,cp,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {resolve,dirname,relative,join,extname} from 'node:path';import {pathToFileURL} from 'node:url';import {spawnSync} from 'node:child_process';
const config=JSON.parse(await readFile('vercel.json','utf8'));
// Vercel validates these deployment-only glob strings before starting a build.
for(const [name,entry]of Object.entries(config.functions??{}))for(const key of ['includeFiles','excludeFiles'])if(entry[key]!==undefined&&(typeof entry[key]!=='string'||entry[key].length>256))throw Error('VERCEL_FUNCTION_GLOB_INVALID:'+name+':'+key);
const root=process.cwd(),stage=await mkdtemp(join(tmpdir(),'bank-node-entry-')),seen=new Set();
async function exists(p){try{return(await stat(p)).isFile()}catch{return false}}
async function emit(source){
 if(seen.has(source))return;seen.add(source);const rel=relative(root,source);if(rel.startsWith('..'))throw Error('SOURCE_OUTSIDE_REPO');
 const ext=extname(source),output=resolve(stage,rel.replace(/\.tsx?$/,'.js'));await mkdir(dirname(output),{recursive:true});
 const bytes=await readFile(source);if(!['.ts','.tsx','.js','.mjs'].includes(ext)){await writeFile(output,bytes);return;}
 const text=/\.tsx?$/.test(ext)?ts.transpileModule(bytes.toString(),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,verbatimModuleSyntax:true},fileName:source}).outputText:bytes.toString();await writeFile(output,text);
 const parsed=ts.createSourceFile(output,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),imports=[];
 for(const node of parsed.statements)if((ts.isImportDeclaration(node)||ts.isExportDeclaration(node))&&node.moduleSpecifier&&ts.isStringLiteral(node.moduleSpecifier))imports.push(node.moduleSpecifier.text);
 for(const specifier of imports){if(!specifier.startsWith('.'))continue;const target=resolve(dirname(source),specifier),candidates=[target,...(target.endsWith('.js')?[target.slice(0,-3)+'.ts',target.slice(0,-3)+'.tsx']:[]),target+'.ts',target+'.tsx',target+'.js'];let found;for(const p of candidates)if(await exists(p)){found=p;break;}if(!found)throw Error('DEPENDENCY_MISSING:'+specifier+' from '+rel);await emit(found);}
}
try{
 await writeFile(join(stage,'package.json'),'{"type":"module"}');await symlink(resolve(root,'node_modules'),join(stage,'node_modules'),'dir');
 for(const name of ['index','profile','asset','receipt','invitation','book','cooperatives','read','explore','governance'])await emit(resolve(root,'api/'+name+'.ts'));
 await emit(resolve(root,'tests/fixtures/public-profile.ts'));
 await emit(resolve(root,'tests/browser/first-frame-receipt.mjs'));
 // Copy the exact runtime files with copy-on-write where available. Node
 // falls back to regular copies on filesystems without cloning.
 const copyOptions={recursive:true,mode:constants.COPYFILE_FICLONE};
 await cp(resolve(root,'server/profile-runtime'),resolve(stage,'server/profile-runtime'),copyOptions);
 await cp(resolve(root,'server/asset-runtime/pages'),resolve(stage,'server/asset-runtime/pages'),copyOptions);
 await cp(resolve(root,'server/receipt-runtime'),resolve(stage,'server/receipt-runtime'),copyOptions);
 const profileFiles=config.functions?.['api/profile.ts']?.includeFiles??'';
 for(const path of ['scripts/social/fonts','public/conformance/renderer.wasm','public/conformance/fonts/NotoSerif-Regular.ttf','public/conformance/fonts/Inter-Regular.ttf']){
  if(!profileFiles.includes(path))throw Error('PROFILE_IMAGE_DEPLOYED_RESOURCE_MISSING:'+path);
  await mkdir(dirname(resolve(stage,path)),{recursive:true});await cp(resolve(root,path),resolve(stage,path),{recursive:true});
 }
 await mkdir(resolve(stage,'dist/explore'),{recursive:true});await copyFile(resolve(root,'dist/explore/index.html'),resolve(stage,'dist/explore/index.html'));
 await mkdir(resolve(stage,'dist/ledger'),{recursive:true});await copyFile(resolve(root,'dist/ledger/index.html'),resolve(stage,'dist/ledger/index.html'));
 await mkdir(resolve(stage,'dist/receipt'),{recursive:true});await copyFile(resolve(root,'dist/receipt/index.html'),resolve(stage,'dist/receipt/index.html'));
 for(const path of ['dist/vote/index.html','dist/vote/record.html','public/conformance/fonts/NotoSerif-Regular.ttf','scripts/social/fonts/Inter-Regular.ttf','scripts/social/fonts/Inter-SemiBold.ttf']){
   await mkdir(dirname(resolve(stage,path)),{recursive:true});
   await copyFile(resolve(root,path),resolve(stage,path));
 }
 const included=config.functions?.['api/index.ts']?.includeFiles??'';
 for(const name of ['market','sports'])if(!included.includes(`public/receiz-public-${name}.json`))throw Error('CERTIFICATE_DEPLOYED_PUBLIC_SOURCE_MISSING:'+name);
 await mkdir(resolve(stage,'public'),{recursive:true});for(const name of ['market','sports','share-chart-history'])await copyFile(resolve(root,`public/receiz-public-${name}.json`),resolve(stage,`public/receiz-public-${name}.json`));
 for(const name of ['receiz-public-capitalization.json','receiz-public-ledger.json.gz.bin'])await copyFile(resolve(root,'public',name),resolve(stage,'public',name));
 const program=`
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';import {gzipSync,gunzipSync} from 'node:zlib';import {readFile} from 'node:fs/promises';
const {profileFixture}=await import('./tests/fixtures/public-profile.js');
const hasExploreRows=html=>/<[a-z][^>]*\\bclass="[^"]*\\basset-row\\b/i.test(html);
const noExploreCatalog=(html,label)=>{assert.ok(!hasExploreRows(html),label+' must replace Explore rows.');assert.ok(!html.includes('id="public-market-seed"'),label+' must not carry the Explore seed.');assert.ok(!html.includes('bank.public-market.document.v1'),label+' must not carry the Explore catalog packet.');};
const catalogScripts=html=>[...html.matchAll(/<script id="public-market-seed" type="application\\/json">[\\s\\S]*?<\\/script>/g)].map(match=>match[0]);
const exploreTemplate=await readFile('dist/explore/index.html','utf8');
assert.ok(hasExploreRows(exploreTemplate),'Preview smoke must use actual compiled Explore rows.');
const exploreSeeds=catalogScripts(exploreTemplate);assert.equal(exploreSeeds.length,1,'Preview smoke must use exactly one actual compiled catalog seed.');
const assetShell=await readFile('server/asset-runtime/pages/shell.html','utf8');
assert.equal(assetShell===exploreTemplate.replace(/<script id="public-market-seed" type="application\\/json">[\\s\\S]*?<\\/script>\\s*/g,''),true,'The packaged asset template must match Explore with only the catalog removed.');
let calls=0,certificateCalls=0,materialCalls=0,profileStatus=200,manifestCalls=0,coverCalls=0,manifestStatus=200,foreignManifest=false;
const membership={ok:true,transport:{publicMembership:{version:1,source:'canonical-complete',scope:'whole-market-visible-showcase',isComplete:true,itemCount:0,revision:'plain-node-display'},publicOriginals:[]}};
// Exercise the current prepared packet's no-decode path. Legacy packets
// require a real gzip body for their one-time graph date upgrade.
const ledgerDiagnostics={graphDisplayDates:2,recordCount:0,counts:{actions:0,wallet:0,graph:0},pages:{},added:{},withdrawnGraphRows:0,historicalRowsRemoved:0,capturedAt:null};
const ledgerHeads={actions:{count:'0',lastSeq:'0'},wallet:{count:'0',lastKaiUpulse:null}},heldMaterial=JSON.stringify({publicDisplayPolicy:'bank.public-market.curated-display.v3',membership,preparedLedger:{schema:'bank.public-ledger.preparation.v1',financialOnly:true,ledgerCacheGzipB64u:'unchanged-display-packet-not-decoded',heads:ledgerHeads,diagnostics:ledgerDiagnostics}}),materialGeneration=createHash('sha256').update(heldMaterial).digest('hex');
globalThis.fetch=async(url,init)=>{
 if(String(url)==='https://receiz.com/api/profile/alexmorgan/manifest'){
  manifestCalls++;assert.equal(init.credentials,'omit');const head=profileFixture().profile;if(foreignManifest)head.profile.username='foreign';
  return manifestStatus===200?Response.json({ok:true,head}):Response.json({error:'private upstream diagnostic'},{status:manifestStatus});
 }
 if(String(url).startsWith('https://receiz.com/api/media/image?')){coverCalls++;return new Response(null,{status:404});}

 if(String(url)==='https://receiz.com/api/market/prepared-material?generation='+materialGeneration+'&packed=1'){materialCalls++;return new Response(gzipSync(Buffer.from(heldMaterial)),{headers:{'content-type':'application/gzip'}});}
 if(String(url)==='https://receiz.com/api/market/share-certificates/share_deployed_certificate_test'){certificateCalls++;return Response.json({ok:true,state:{note:{noteToken:'share_deployed_certificate_test',remainingShareQuantityMicro:'2500000'},item:{id:'profile:bjklock:d1d5a3f4-5db9-444e-88f5-95443fb70598',assetId:'d1d5a3f4-5db9-444e-88f5-95443fb70598',livePulseSeed:null}}});}
 assert.equal(String(url),'https://receiz.com/api/profile/alexmorgan?surface=public-route&representation=collection-v2');
 assert.equal(init.credentials,'omit');calls++;return profileStatus===200?Response.json(profileFixture()):Response.json({error:'upstream private diagnostic'},{status:profileStatus});
};
for(const name of ['index','profile','asset','receipt','invitation','book','cooperatives','read','explore','governance']){
 const {default:api}=await import('./api/'+name+'.js');
 assert.equal(typeof api.fetch,'function',name+' must boot in plain Node');console.log('BOOT',name);
}
assert.equal(calls,0,'Function imports must not request upstream data.');
const {default:governance}=await import('./api/governance.js');
const exampleId='4369e31e3779af0b5b2620490a6006de371fdc01cbfd157e412f002022bb1ca8';
const direct=await governance.fetch(new Request('https://bankeiz.com/api/governance?example=harbor-tool-library&digest='+exampleId));
assert.equal(direct.status,200);
const examplePage=await direct.text();
assert.ok(examplePage.includes('property="og:title" content="Harbor Tool Library"'));
assert.ok(examplePage.includes('name="twitter:card" content="summary_large_image"'));
const poster=await governance.fetch(new Request('https://bankeiz.com/vote/example-images/'+exampleId+'.png'));
assert.equal(poster.headers.get('content-type'),'image/png');
const governancePng=Buffer.from(await poster.arrayBuffer());assert.equal(governancePng.readUInt32BE(16),1200);assert.equal(governancePng.readUInt32BE(20),630);
const heldPage=await governance.fetch(new Request('https://bankeiz.com/vote/charters/'+exampleId+'/'));
assert.equal(heldPage.status,200);assert.equal(calls,0);
const {default:explore}=await import('./api/explore.js');
assert.equal((await explore.fetch(new Request('https://bankeiz.com/api/explore?prepare=1',{method:'HEAD'}))).status,204);
const preparedResponse=await explore.fetch(new Request('https://bankeiz.com/api/explore?prepare=input',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({selectionKey:'a'.repeat(64),previousGeneration:materialGeneration,currentLedgerHeads:ledgerHeads})}));
assert.equal(preparedResponse.status,200,'Default dynamic preparation graph must run in plain Node.');const prepared=await preparedResponse.json();assert.equal(prepared.schema,'bank.public-market.render-material.v1');assert.equal(JSON.parse(prepared.material).preparedLedger.ledgerCacheGzipB64u,'unchanged-display-packet-not-decoded');assert.equal(materialCalls,1);assert.equal(calls,0);
const {preparePublicMarketState}=await import('./server/profile-runtime/public-page-preparation.mjs');const marketState=await preparePublicMarketState({membership,snapshot:{ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[]}}});assert.ok(Number.isSafeInteger(marketState.asOfPulse));assert.equal(calls,0);
const heldResponse=await explore.fetch(new Request('https://bankeiz.com/api/explore?prepare=input',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({selectionKey:'a'.repeat(64),projectHeldOperand:'membership'})}));
assert.equal(heldResponse.status,200,'Default held-family preparation must run from the emitted function, not a test injection.');const heldPacket=await heldResponse.json();assert.equal(heldPacket.schema,'bank.public-market.operand.v1');assert.equal(heldPacket.heldFamily.proofCount,heldPacket.body.transport.publicMembership.itemCount);assert.ok(heldPacket.heldFamily.proofCount>0);assert.equal(calls,0);assert.equal(materialCalls,1,'Held bootstrap must not rediscover public Source.');
const {default:profile}=await import('./api/profile.js');
const profileShell=await readFile('server/profile-runtime/profile-pages/shell.txt','utf8');
const {buildProfileShell}=await import('./server/profile-preview.js');
assert.equal(catalogScripts(profileShell).length,0,'The profile template must not duplicate the shared catalog.');
assert.ok(profileShell===buildProfileShell(exploreTemplate),'Profile navigation must match the deployed Explore template byte for byte.');
assert.equal((await profile.fetch(new Request('https://bankeiz.com/api/profile?username=alexmorgan',{method:'HEAD'}))).status,200);
assert.equal(calls,0,'HEAD must not request a profile.');
assert.equal((await profile.fetch(new Request('https://bankeiz.com/alexmorgan/og.png',{method:'HEAD'}))).status,200);
assert.equal(manifestCalls,0,'Image HEAD must not read its public header.');assert.equal(coverCalls,0,'Image HEAD must not prepare artwork.');
const image=await profile.fetch(new Request('https://bankeiz.com/alexmorgan/og.png'));
assert.equal(image.status,200,'Default unbundled profile image must reach its packaged renderer.');
const png=Buffer.from(await image.arrayBuffer());assert.equal(image.headers.get('content-type'),'image/png');assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),1730);assert.equal(png.readUInt32BE(20),909);assert.equal(manifestCalls,1);
for(const status of [403,404]){manifestStatus=status;const before=coverCalls,refusal=await profile.fetch(new Request('https://bankeiz.com/alexmorgan/og.png'));assert.equal(refusal.status,status);assert.equal((await refusal.arrayBuffer()).byteLength,0);assert.equal(coverCalls,before,'Refused owners never enter image preparation.');}
manifestStatus=200;foreignManifest=true;const beforeForeign=coverCalls;assert.equal((await profile.fetch(new Request('https://bankeiz.com/alexmorgan/og.png'))).status,503);assert.equal(coverCalls,beforeForeign);foreignManifest=false;
console.log('PASS default unbundled profile PNG1730x909, zero-read HEAD, packaged font/render closure and public owner/privacy refusals.');

const {default:reading}=await import('./api/read.js');
assert.equal((await reading.fetch(new Request('https://bankeiz.com/read/profiles/alexmorgan/',{method:'HEAD'}))).status,200);
assert.equal(calls,0,'Reading HEAD must not request any source.');
const readable=await reading.fetch(new Request('https://bankeiz.com/read/profiles/alexmorgan/',{headers:{accept:'text/plain',authorization:'Bearer unused',cookie:'unused'}}));
assert.equal(readable.status,200);assert.equal(readable.headers.get('content-type'),'text/plain; charset=utf-8');
const readableText=await readable.text();assert.ok(readableText.includes('Alex Morgan'));assert.ok(!readableText.includes('private@example.com'));assert.equal(calls,1);
calls=0;
const response=await profile.fetch(new Request('https://bankeiz.com/api/profile?username=alexmorgan',{headers:{accept:'text/html','user-agent':'Browser smoke check'}}));
assert.equal(response.status,200);const html=await response.text();
assert.ok(html.trimEnd().endsWith('</html>'),'Browser receives a complete static document without Source settlement.');
assert.ok(html.includes('id="public-explore-root"'));assert.ok(html.includes('id="receiz-navigation"'));
// Browser profiles reuse the selected complete family. Remove Explore's
// visible rows, but keep its exact data so opening a profile needs no reread.
// Crawler profiles and asset previews below still carry only their own seed.
assert.ok(html.includes('class="public-profile-page"'),'Browser profile entry must show actual profile page chrome.');assert.ok(!html.includes('profile-opening'),'Browser entry must not carry a seal or splash.');assert.ok(!html.includes('<h1>@alexmorgan</h1>'));
assert.ok(!hasExploreRows(html),'Browser profile entry must replace Explore rows.');
assert.ok(html.includes('data-public-profile-entry="alexmorgan"'),'Browser runtime must open the requested profile directly.');
assert.deepEqual(catalogScripts(html),exploreSeeds,'Browser profile must carry exactly the unchanged selected complete catalog seed.');
assert.ok(html.includes('href="https://bankeiz.com/alexmorgan/"'));
assert.ok(html.includes('id="public-profile-seed"'),'A genuinely missing profile must carry its exact public response.');assert.ok(html.includes('class="profile-hero"'),'The first response must contain the real profile.');assert.ok(!html.includes('id="public-profile-error"'));
assert.ok(!html.includes('private@example.com'));assert.equal(calls,1,'A genuinely absent profile uses its existing exact reader once.');calls=0;
const ownResponse=await profile.fetch(new Request('https://bankeiz.com/api/profile?username=bjklock',{headers:{accept:'text/html','user-agent':'Browser smoke check'}})),ownHtml=await ownResponse.text();
assert.equal(ownResponse.status,200);assert.ok(ownHtml.includes('data-public-profile-rendered="true"'),'Compiled bjklock profile must be served before its runtime starts.');const ownInput=JSON.parse(await readFile('public/receiz-public-market.json','utf8')),ownCount=ownInput.transport.publicOriginals.filter(row=>row.ownerUsername==='bjklock').length;assert.ok(ownHtml.includes(ownCount+'<!-- --> displayed <!-- -->originals')||ownHtml.includes(ownCount+' displayed originals'));assert.ok(ownHtml.includes('class="profile-asset"'));assert.ok(!ownHtml.includes('profile-opening'));assert.equal(calls,0);
const fullDefault='mxbzkeil5wvisanfxz',namedEntry=await profile.fetch(new Request('https://bankeiz.com/api/profile?username=receiz_'+fullDefault.slice(0,17),{headers:{accept:'text/html','user-agent':'Browser smoke check'}})),namedHtml=await namedEntry.text();
assert.equal(namedEntry.status,200);assert.ok(namedHtml.includes('data-public-profile-rendered="true"'));assert.ok(namedHtml.includes('@'+fullDefault));assert.ok(namedHtml.includes('https://bankeiz.com/'+fullDefault+'/'));assert.equal(calls,0,'The actual compiled profile carries the full default name without Source or directory lookup.');
const crawler=await profile.fetch(new Request('https://bankeiz.com/api/profile?username=alexmorgan',{headers:{accept:'text/html','user-agent':'Twitterbot'}}));
assert.equal(crawler.status,200);const crawlerHtml=await crawler.text();
assert.ok(crawlerHtml.includes('Alex Morgan | Bankeiz'));assert.ok(crawlerHtml.includes('id="public-profile-seed"'));assert.ok(crawlerHtml.includes('class="profile-hero"'));noExploreCatalog(crawlerHtml,'Crawler profile entry');
assert.ok(!crawlerHtml.includes('id="public-profile-error"'));assert.ok(!crawlerHtml.includes('private@example.com'));assert.equal(calls,1);
for(const status of [403,404]){profileStatus=status;const refusal=await profile.fetch(new Request('https://bankeiz.com/api/profile?username=alexmorgan',{headers:{accept:'text/html','user-agent':'Twitterbot'}}));assert.equal(refusal.status,status);const refusalHtml=await refusal.text();assert.ok(refusalHtml.includes(status===403?'PROFILE_PRIVATE':'PROFILE_NOT_FOUND'));assert.ok(!refusalHtml.includes('id="public-profile-seed"'));assert.ok(!refusalHtml.includes('upstream private diagnostic'));}
profileStatus=200;assert.equal(calls,3);
const {default:asset}=await import('./api/asset.js'),market=JSON.parse(await readFile('public/receiz-public-market.json','utf8')),assetId=market.transport.publicOriginals[0].id;
assert.equal(typeof assetId,'string');
const assetResponse=await asset.fetch(new Request('https://bankeiz.com/api/asset?asset='+encodeURIComponent(assetId),{headers:{accept:'text/html','user-agent':'Browser smoke check'}}));
assert.equal(assetResponse.status,200);const assetHtml=await assetResponse.text(),assetSeeds=[...assetHtml.matchAll(/<script id="public-asset-seed" type="application\\/json">([\\s\\S]*?)<\\/script>/g)];
assert.equal(assetSeeds.length,1,'Asset preview carries exactly its own selected asset seed.');const selectedAsset=JSON.parse(assetSeeds[0][1]);assert.equal(selectedAsset.id,assetId);assert.ok(assetHtml.includes('data-public-asset-rendered'));assert.ok(assetHtml.includes('class="public-asset-page"'));assert.ok(!assetHtml.includes('<main class="public-entry-placeholder">'));
// The cold renderer used across builds must match the independently shipped frame.
const frameFor=async id=>{
 const key=createHash('sha256').update(id).digest('hex');
 const frame=JSON.parse(gunzipSync(await readFile('server/asset-runtime/pages/'+key+'.json.gz')).toString());
 assert.equal(frame.schema,'bank.public-asset.first-frame.v1');
 assert.equal(frame.item?.id,id);
 assert.ok(frame.content,'Missing Original markup for '+id);
 return frame;
};
const originals=market.transport.publicOriginals;
for(let i=0;i<originals.length;i+=16)await Promise.all(originals.slice(i,i+16).map(row=>frameFor(row.id)));
console.log('Verified directly addressable saved frames for all '+originals.length+' published Originals.');
const shipped=await frameFor(assetId);
const {renderAcceptedAssetFrame}=await import('./server/profile-runtime/prepared-asset-document.mjs');
assert.equal(renderAcceptedAssetFrame(selectedAsset,shipped.frame).content===shipped.content,true,'Reopening an Original must render the exact shipped markup.');
const escape=value=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
assert.ok(assetHtml.replaceAll('&#x27;','&#39;').includes('<h1>'+escape(selectedAsset.title)+'</h1>'),'Asset preview renders its selected title.');assert.ok(assetHtml.includes('aria-label="Asset navigation"'));assert.ok(!assetHtml.includes('id="public-profile-seed"'));noExploreCatalog(assetHtml,'Asset preview');assert.equal(calls,3,'A shipped asset preview must not request a profile or catalog.');
const {firstFrameReceiptPath}=await import('./tests/browser/first-frame-receipt.mjs'),{default:receiptApi}=await import('./api/receipt.js');
const receiptResponse=await receiptApi.fetch(new Request('https://bankeiz.com'+firstFrameReceiptPath)),receiptHtml=await receiptResponse.text();assert.equal(receiptResponse.status,200);assert.ok(receiptHtml.includes('data-public-receipt-rendered'));assert.ok(receiptHtml.includes('class="transaction-receipt"'));assert.ok(receiptHtml.includes('$125.00'));assert.equal(calls,3,'Carried receipt HTML must not reread a Source or account.');
const {default:bank}=await import('./api/index.js');
const certificateResponse=await bank.fetch(new Request('https://bankeiz.com/api/bank/native/api/market/share-certificates/share_deployed_certificate_test'));
assert.equal(certificateResponse.status,200);const certificate=await certificateResponse.json();
assert.equal(certificate.state.item.livePulseSeed?.kind,'sigil','The deployed public certificate reader reuses its shipped Original pricing source.');
assert.equal(certificate.state.note.remainingShareQuantityMicro,'2500000');assert.equal(certificateCalls,1);assert.equal(calls,3);
console.log('PASS deployed certificate source with one public read and no quote/session work.');
console.log('PASS plain Node API imports, actual compiled seeded-template profile/asset previews, profile HEAD, zero-read held profile entry and exact missing-profile first response with its unchanged complete catalog, and exact crawler SSR/status refusals; no identity or financial operations.');`;

 const result=spawnSync(process.execPath,['--input-type=module','-e',program],{cwd:stage,encoding:'utf8',timeout:30000});process.stdout.write(result.stdout??'');process.stderr.write(result.stderr??'');if(result.error)throw result.error;process.exitCode=result.status??1;
}finally{await rm(stage,{recursive:true,force:true});}
