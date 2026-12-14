import { readFile,writeFile } from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createServer} from 'vite';
// Application TS imports use the same build host as the existing seed tools;
// plain Node must not try to resolve their emitted .js specifiers as source.
async function seedRuntime(run){
 const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
 try{const runtime=Object.assign({},...await Promise.all(['/server/public-market-preparation.ts','/server/public-market.ts','/src/receiz/public-market.ts','/src/receiz/public-asset-manifest.ts'].map(path=>server.ssrLoadModule(path))));return await run(runtime);}
 finally{await server.close();}
}

async function previousSeed(){try{return JSON.parse(await readFile(new URL('../public/receiz-public-market.json',import.meta.url),'utf8'));}catch{return undefined;}}
async function seedMembershipOnly(args,{buildMembershipOnlyPublicMarketSeed,buildMembershipOnlyPublicMarketState,readReceizPublicMarketSource,parsePublicMarket,validatePublicQuotes}){
 const selected=args.includes('--selected'),publish=selected&&args.includes('--with-history');
 const local=name=>args.find(arg=>arg.startsWith('--'+name+'-file='))?.slice(name.length+8);
 const read=(kind,file,heldRevision)=>file?readFile(file,'utf8').then(JSON.parse):readReceizPublicMarketSource(kind,undefined,{fresh:true,...(heldRevision?{heldRevision}:{}),...(selected&&kind==='membership'?{withSelectedSnapshot:true}:{})});
 const held=name=>readFile(new URL('../public/receiz-public-'+name+'.json',import.meta.url),'utf8').then(JSON.parse);
 const previous=await previousSeed();
 if(!previous)throw Error('PUBLIC_MARKET_HISTORY_PREFIX_REQUIRED');
 const heldMembership=previous.transport?.publicMembership;
 const generation=selected&&previous.snapshot&&heldMembership?.isComplete===true
   &&heldMembership.itemCount===previous.transport.publicOriginals?.length
   &&/^[a-f0-9]{64}$/.test(heldMembership.revision)?heldMembership.revision:undefined;
 const membershipWork=read('membership',local('membership'),generation);
 const [membership,snapshot]=await Promise.all([membershipWork,selected?membershipWork.then(input=>input?.snapshot):read('quotes',local('quotes'))]);
 if(membership===null&&generation&&!local('membership')){
  console.log('Receiz confirmed the held public selection '+generation+'.');
  return;
 }
 // The live selection is independent of statistics. Only an explicit
 // offline release packages the two retained histories with this selection.
 let state;
 if(selected&&!publish){
  state={source:buildMembershipOnlyPublicMarketSeed({membership,snapshot,previous})};
 }else{
  let observation=snapshot;
  if(publish){
   const seed=buildMembershipOnlyPublicMarketSeed({membership:structuredClone(membership),snapshot,previous});
   const missing=new Map(parsePublicMarket(seed,seed.snapshot).items
    .filter(item=>item.category==='proof'&&!item.nativeAsset&&!item.shareInventory)
    .map(item=>[item.id,item.assetId]));
   if(missing.size){
    // The quote transport cannot select members or replace held prices.
    const quotes=validatePublicQuotes(await read('quotes',local('quotes')));
    const rows=quotes.data.liveMarkets.filter(row=>row.visibility==='public'&&missing.has(row.itemId)&&missing.get(row.itemId)===row.assetId);
    if(rows.length!==missing.size||new Set(rows.map(row=>row.itemId)).size!==missing.size)throw Error('Expected one public quote per missing Original.');
    observation={...snapshot,data:{...snapshot.data,liveMarkets:[...snapshot.data.liveMarkets.filter(row=>!missing.has(row.itemId)),...rows]}};
   }
  }
  const [sports,capitalization,history,shareHistory]=await Promise.all(['sports','capitalization','chart-history','share-chart-history'].map(held));
  state=await buildMembershipOnlyPublicMarketState({membership,snapshot:observation,previous,sports,capitalization,history,shareHistory});
 }
 const {source}=state,bytes=JSON.stringify(source),catalog=parsePublicMarket(source,source.snapshot);
 const files=[['market',bytes]];
 if(publish&&catalog.items.some(item=>item.category==='proof'&&!item.nativeAsset&&!item.shareInventory?.releaseCapitalization))
  throw Error('Incomplete share inventory. Existing files retained.');
 if(!selected||publish)files.push(['chart-history',JSON.stringify(state.history)],['share-chart-history',JSON.stringify(state.shareHistory)]);
 if(files.some(([,body])=>Buffer.byteLength(body)>32*1024*1024))throw Error('PUBLIC_MARKET_RENDER_CAPACITY');
 for(const [name,body] of files)await writeFile(new URL('../public/receiz-public-'+name+'.json',import.meta.url),body);
 await (await import('./build-asset-title-index.mjs')).writeAssetTitleIndex();
 console.log(JSON.stringify({source:'https://receiz.com/api/market/public-membership',mode:'membership-only',count:catalog.items.length,observedAt:catalog.observedAt,bytes:Buffer.byteLength(bytes),authority:'projection-only'}));
}
async function seedFullPublicMarket({publicMarketSeedQuotes,readReceizPublicMarketSource,parsePublicMarket,retainPublicMomentManifest}){
const [membership, snapshot, sports, capitalization] = await Promise.all([
  readReceizPublicMarketSource('membership'),
  readReceizPublicMarketSource('quotes'),
  readReceizPublicMarketSource('sports'),
  readReceizPublicMarketSource('capitalization'),
]);
const catalog = parsePublicMarket(membership, snapshot);
if (!catalog.complete) throw new Error('The public source did not return its complete collection; seed not replaced.');
const wanted = new Set(catalog.items.map(item => item.id));
const quotes = publicMarketSeedQuotes(snapshot,wanted);
// A thinner membership response must not discard an already-carried receipt
// basis. Reuse the same exact binding checks as the live catalog.
let previous=null;try{const held=JSON.parse(await readFile(new URL('../public/receiz-public-market.json',import.meta.url),'utf8'));previous=new Map(parsePublicMarket(held,held.snapshot).items.map(item=>[item.id,item]));}catch{/* First capture has no retained public inputs. */}
if(previous){const rows=new Map(membership.transport.publicOriginals.map(row=>[row.id,row]));for(const item of catalog.items){const retained=retainPublicMomentManifest(item,previous.get(item.id));if(retained!==item)rows.get(item.id).profileOriginal.recordCardMediaSha256Hex=retained.proofManifestSource.recordCardMediaSha256Hex;}}
const source = { ...membership, snapshot: quotes };
const bytes = JSON.stringify(source);
await writeFile(new URL('../public/receiz-public-market.json', import.meta.url), bytes);
await (await import('./build-asset-title-index.mjs')).writeAssetTitleIndex();
console.log(JSON.stringify({ source: 'https://receiz.com/api/market/public-membership', count: catalog.items.length, observedAt: catalog.observedAt, bytes: Buffer.byteLength(bytes), authority: 'projection-only' }));

await writeFile(new URL('../public/receiz-public-sports.json', import.meta.url), JSON.stringify(sports));
await writeFile(new URL('../public/receiz-public-capitalization.json', import.meta.url), JSON.stringify(capitalization));

}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const args=process.argv.slice(2);
 if((args.includes('--with-history')&&!args.includes('--selected'))||args.some(arg=>arg!=='--with-history'&&arg!=='--membership-only'&&arg!=='--selected'&&!/^--(?:membership|quotes)-file=.+/.test(arg))||args.length&&!args.includes('--membership-only'))throw Error('Use --membership-only [--selected [--with-history]] with optional --membership-file= and --quotes-file= inputs.');
 const membershipOnly=args.includes('--membership-only');
 try{
  await seedRuntime(runtime=>membershipOnly?seedMembershipOnly(args,runtime):seedFullPublicMarket(runtime));
  if(!membershipOnly)await import('./seed-market-history.mjs');
 }catch(error){
  if(error?.code!=='PUBLIC_MARKET_SOURCE_UNAVAILABLE'||error.transient!==true)throw error;
  console.error(error.message);process.exitCode=75;
 }
}
