import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {market,selected} from './regression-fixtures.mjs';

const membershipPath='/api/bank/public-market/membership';
const quotesPath='/api/bank/public-market/quotes';
const owner='market-launch-fixture';
const path='/asset/'+encodeURIComponent(selected.id)+'/';
const receipt={status:'published',artifactDigest:'c'.repeat(64),operationCount:1,visibleChildCount:1};
const unsigned={...market.transport.publicOriginals[0],ownerUserId:owner,ownerCreatedAt:'2026-11-30T12:00:00Z',
 profileOriginal:{...market.transport.publicOriginals[0].profileOriginal,hasPbiSignature:false}};
const exactLocal={...selected,hasPbiSignature:false,admittedOwnerUserId:owner};
const membership=rows=>({ok:true,transport:{publicMembership:{version:1,scope:'whole-market-visible-showcase',
 source:'canonical-complete',isComplete:true,itemCount:rows.length,revision:rows.length?'approved-launch':'empty'},publicOriginals:rows}});
const deferred=()=>{
 let resolve;
 const result=new Promise(done=>{resolve=done;});
 return {result,resolve};
};

async function compiledPublisherPath(directory){
 const manifest=JSON.parse(await readFile(resolve(directory,'.vite/manifest.json'),'utf8'));
 for(const entry of Object.values(manifest)){
  if(!entry.file.endsWith('.js'))continue;
  const bytes=await readFile(resolve(directory,entry.file),'utf8');
  if(bytes.includes('createLocal:')&&bytes.includes('BANK_ASSET_PUBLICATION_SOURCE_INTENT_MISMATCH'))return '/'+entry.file;
 }
 throw Error('The built Original publication controller was not found');
}

async function checkLaunch({browser,origin,directory,assetPreviewHtml}){
 const launch=deferred(),quotes=deferred();
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await context.newPage(),errors=[],marketReads=[];
 page.on('pageerror',error=>errors.push(error.message));
 const template=await readFile(resolve(directory,'explore/index.html'),'utf8');
 const admission={owner:{accountUid:owner,identityDigest:'d'.repeat(64)},username:selected.ownerUsername,
  sourceDigest:selected.originalDigest,showcaseDigest:null,row:unsigned};
 try{
  await context.addInitScript(row=>localStorage.setItem('bankeiz-admitted-public-assets-v1',JSON.stringify([row])),admission);
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname===path)return route.fulfill({contentType:'text/html',body:assetPreviewHtml(template,selected.id,exactLocal)});
   if(url.pathname===membershipPath){
    if(route.request().headers()['if-none-match'])return route.fulfill({status:304});
    marketReads.push(url.pathname);
    await launch.result;
    return route.fulfill({headers:{etag:'"approved-launch"'},json:membership([unsigned])});
   }
   if(url.pathname===quotesPath){
    marketReads.push(url.pathname);
    await quotes.result;
    return route.fulfill({status:503});
   }
   if(url.pathname==='/receiz-public-market.json')return route.fulfill({json:membership([])});
   return route.continue();
  });
  await page.goto(origin+path,{waitUntil:'domcontentloaded'});
  const buy=page.getByRole('button',{name:'Buy ownership',exact:true});
  const preparing=page.getByRole('button',{name:'Shares are preparing',exact:true});
  await buy.waitFor();
  assert.equal(await buy.isEnabled(),true,'Reopening an Original alone must leave Buy available');
  await page.evaluate(async({modulePath,sourceDigest,receipt})=>{
   const module=await import(modulePath);
   const createPublisher=Object.values(module).flatMap(value=>[value,value?.createAssetPublication])
    .find(value=>typeof value==='function'&&String(value).includes('BANK_ASSET_PUBLICATION_SOURCE_INTENT_MISMATCH')&&String(value).includes('createLocal'));
   if(!createPublisher)throw Error('The compiled Original publisher export was not found');
   let state=null;
   const file=new File(['synthetic held Original'],'market-fixture.receizbundle');
   const intent={title:'Market launch fixture'};
   const publish=()=>new Promise(resolve=>{window.finishMarketFixture=()=>resolve(receipt);});
   const publisher=createPublisher({ownerReceizId:'market-fixture.receiz.id',assertOpen(){},lock:async run=>run(),
    read:async()=>state,write:async next=>{state=next;},seal:async()=>file,retain:async()=>sourceDigest,
    restore:async()=>file,readIntent:async()=>intent,publish});
   await publisher.createLocal(intent);
  },{modulePath:await compiledPublisherPath(directory),sourceDigest:selected.originalDigest,receipt});
  await preparing.waitFor();
  assert.equal(await preparing.isDisabled(),true);
  assert.equal(await page.getByRole('button',{name:'Take cash',exact:true}).isEnabled(),true);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await preparing.locator('.inline-opening i').first().evaluate(node=>getComputedStyle(node).animationName),'none');
  const initialReads=[...marketReads];
  assert.deepEqual(new Set(initialReads),new Set([membershipPath,quotesPath]));
  launch.resolve();
  await buy.waitFor();
  assert.equal(await buy.isEnabled(),true,'Accepted publication must enable Buy while quotes are stalled');
  assert.deepEqual(marketReads,initialReads,'The readiness transition must reuse the existing requests');
  await page.evaluate(()=>window.finishMarketFixture());
  assert.equal(await buy.isEnabled(),true);
  assert.deepEqual(errors,[]);
  return {gate:'new-original-shares',acceptedPublicationEnablesBuy:true,reopensWithBuy:true,addedMarketReads:0,reducedMotion:true};
 }finally{
  launch.resolve();quotes.resolve();
  await context.close();
 }
}

async function checkShareRetention({browser,origin,directory,assetPreviewHtml}){
 const inventory={schema:'receiz.market.share-inventory.v1',marketItemId:selected.id,assetId:selected.assetId,
  family:'generic',quantityScope:'canonical-asset',observedAtKaiUPulse:'15418818000000',
  outstandingShareQuantityMicro:'268994109',availableShareQuantityMicro:'980200',positionsMicro:'268994109',
  certificatesMicro:'0',reservedBuyMicro:'0',availability:'quote-capacity'};
 const olderZero={...inventory,observedAtKaiUPulse:'15418817000000',outstandingShareQuantityMicro:'0',positionsMicro:'0'};
 const latestZero={...olderZero,observedAtKaiUPulse:'15418819000000'};
 const snapshot=shareInventory=>({ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[
  {itemId:selected.id,visibility:'public',priceUsd:12,quoteUsdPerPhi:1,chart:[{value:12}],...(shareInventory?{shareInventory}:{})}]}});
 const template=await readFile(resolve(directory,'explore/index.html'),'utf8');
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const initialQuote=deferred();
 let response=olderZero,quoteReads=0;
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await context.addInitScript(value=>localStorage.setItem('receiz-bank-public-discovery-v2',JSON.stringify(value)),{...market,snapshot:snapshot(olderZero)});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname===path)return route.fulfill({contentType:'text/html',body:assetPreviewHtml(template,selected.id,{...selected,shareInventory:inventory})});
   if(url.pathname===quotesPath){
    quoteReads++;
    await initialQuote.result;
    return route.fulfill({json:snapshot(response)});
   }
   return route.continue();
  });
  await page.goto(origin+path,{waitUntil:'domcontentloaded'});
  const dropdown=page.locator('.share-inventory');
  await dropdown.locator('summary').click();
  const held=dropdown.locator('.share-inventory-stats > div:nth-child(2) strong');
  await held.waitFor();
  assert.equal(await held.innerText(),'268.994109','A stalled quote cannot erase the held count');
  initialQuote.resolve();
  for(const [index,[observation,expected]] of [[olderZero,'268.994109'],[undefined,'268.994109'],[latestZero,'0'],[undefined,'0']].entries()){
   response=observation;
   const before=quoteReads,clientNonce='43c419ce-caf4-4097-bb57-b381d3647f7'+(index+1);
   const refreshed=page.waitForResponse(value=>value.url().includes('afterTrade='+clientNonce));
   await page.evaluate(clientNonce=>dispatchEvent(new CustomEvent('bankeiz:market-shares-changed',{detail:{clientNonce}})),clientNonce);
   assert.equal((await refreshed).status(),200);
   await page.waitForFunction(want=>document.querySelector('.share-inventory-stats > div:nth-child(2) strong')?.textContent===want,expected);
   assert.equal(quoteReads,before+1,'A refresh must use just its existing quote request');
  }
  assert.deepEqual(errors,[]);
  return {gate:'held-share-inventory',retainsOlderOrMissingResponses:true,acceptsNewerZero:true,quoteReadsPerRefresh:1};
 }finally{
  initialQuote.resolve();
  await context.close();
 }
}

export async function checkMarketSharePresentation(input){
 return [await checkLaunch(input),await checkShareRetention(input)];
}
