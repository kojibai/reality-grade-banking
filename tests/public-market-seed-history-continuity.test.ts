import {afterEach,expect,it,vi} from 'vitest';
import {buildMembershipOnlyPublicMarketState} from '../server/public-market-preparation';
import {parsePublicMarket} from '../src/receiz/public-market';
import {buildMarketHistory} from '../src/receiz/market-projection/build-history';
import {parseMarketHistory} from '../src/receiz/market-projection/history';
import type {MarketPulseSeed} from '../src/receiz/market-projection/source';
import {fixture,pulse} from './helpers/market-history-original-addition-fixture';

async function input(){
 const f=fixture(),old=f.before.items[0],row={id:old.id,receizId:old.assetId,title:old.title,pulse:old.pulse,livePulseSeed:old.livePulseSeed,profileOriginal:{hasPbiSignature:true}},added={...row,id:'profile:someone:new',receizId:'new-asset',title:'Another Original',pulse:String(pulse+1),livePulseSeed:{...old.livePulseSeed!,claimPulse:pulse+1}},inventory={...old.shareInventory!,marketItemId:added.id,assetId:added.receizId,observedAtKaiUPulse:String(BigInt(pulse+2)*1000000n+123n),outstandingShareQuantityMicro:'0',positionsMicro:'0',releaseCapitalization:{...old.shareInventory!.releaseCapitalization!,kaiUPulse:String(BigInt(pulse+1)*1000000n)}};
 const membership=(rows:unknown[])=>({ok:true,transport:{generatedAt:f.before.observedAt,publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:rows.length,revision:String(rows.length)},publicOriginals:rows}}),snapshot=(rows:unknown[])=>({ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:rows}});
 const previous={...membership([row]),snapshot:snapshot([{itemId:old.id,visibility:'public',priceUsd:100,shareInventory:old.shareInventory}])},catalog=parsePublicMarket(previous,previous.snapshot),history=(await buildMarketHistory(f.source,null,undefined,undefined,{catalog,pulse}))!,shareHistory=(await buildMarketHistory(f.source,null,undefined,undefined,{catalog,pulse,capitalization:true}))!;
 return{previous,membership:membership([added,row]),snapshot:snapshot([{itemId:added.id,visibility:'public',priceUsd:100,shareInventory:inventory}]),capitalization:{ok:true,marketCapProjection:f.source},history,shareHistory};
}
afterEach(()=>vi.unstubAllGlobals());

it('advances both saved histories from one membership transition using only supplied held operands',async()=>{
 const values=await input(),saved=JSON.stringify(values),fetch=vi.fn(()=>{throw Error('Unexpected Source read');});vi.stubGlobal('fetch',fetch);
 const result=await buildMembershipOnlyPublicMarketState(values),catalog=parsePublicMarket(result.source,result.source.snapshot),history=parseMarketHistory(result.history),shares=parseMarketHistory(result.shareHistory);
 expect(catalog.items).toHaveLength(2);expect(history.summary.serverPulse).toBe(pulse+3);expect(shares.summary.serverPulse).toBe(pulse+3);expect(history.summary.marketAssetsPriced).toBe(2);expect(shares.summary.shareCapitalization).toMatchObject({listed:2,covered:2});
 for(const [before,after] of [[values.history,history],[values.shareHistory,shares]]){const old=new Map(Object.values(before.series).flat().map(point=>[point.pulse,point.usdCents]));for(const points of Object.values(after.series))for(const point of points)if(old.has(point.pulse))expect(point.usdCents).toBe(old.get(point.pulse));for(const range of Object.values(after.series))expect(range.at(-1)?.pulse).toBe(pulse+3);}
 expect(JSON.stringify(values)).toBe(saved);expect(fetch).not.toHaveBeenCalled();
});

it.each(['history','shareHistory'] as const)('refuses a mismatched prior %s instead of rebuilding its saved samples',async key=>{
 const values=await input();values[key]={...values[key],basisSha256:'f'.repeat(64)};
 await expect(buildMembershipOnlyPublicMarketState(values)).rejects.toThrow('PUBLIC_MARKET_HISTORY_PREFIX_REQUIRED');
});

it('adopts new Originals and newly received quote observations through their existing separate history transitions',async()=>{
 const values=await input(),old=parsePublicMarket(values.previous,values.previous.snapshot).items[0],inventory=old.shareInventory!;
 const at=(value:number)=>String(BigInt(value)*1000000n),capture={kaiUPulse:at(pulse-2),unitPriceUsdCents:'100',outstandingShareQuantityMicro:'1000000',availableShareQuantityMicro:'1000000'};
 const heldInventory={...inventory,observedAtKaiUPulse:capture.kaiUPulse,outstandingShareQuantityMicro:capture.outstandingShareQuantityMicro,availableShareQuantityMicro:capture.availableShareQuantityMicro,capitalizationHistory:[capture]};
 values.previous.snapshot.data.liveMarkets=[{itemId:old.id,visibility:'public',priceUsd:100,shareInventory:heldInventory}];
 const prior=parsePublicMarket(values.previous,values.previous.snapshot),source=values.capitalization.marketCapProjection;
 values.history=(await buildMarketHistory(source,null,undefined,undefined,{catalog:prior,pulse}))!;
 values.shareHistory=(await buildMarketHistory(source,null,undefined,undefined,{catalog:prior,pulse,capitalization:true}))!;
 const arrived={...heldInventory,observedAtKaiUPulse:at(pulse+2),availableShareQuantityMicro:'2000000',capitalizationHistory:[capture,{...capture,kaiUPulse:at(pulse-1),unitPriceUsdCents:'115',availableShareQuantityMicro:'2000000'},{...capture,kaiUPulse:at(pulse+2),unitPriceUsdCents:'130',availableShareQuantityMicro:'2000000'}]};
 values.snapshot.data.liveMarkets.push({itemId:old.id,visibility:'public',priceUsd:130,shareInventory:arrived});
 const fetch=vi.fn(()=>{throw Error('Unexpected Source read');});vi.stubGlobal('fetch',fetch);
 const result=await buildMembershipOnlyPublicMarketState(values),catalog=parsePublicMarket(result.source,result.source.snapshot),shares=parseMarketHistory(result.shareHistory);
 const full=(await buildMarketHistory(source,null,undefined,undefined,{catalog,pulse:shares.summary.serverPulse,capitalization:true}))!;
 const {globalMarketCapitalizationInputs,prepareGlobalShareCapitalization}=await import('../src/receiz/market-projection/global-share-capitalization'),{currentMarketDisplayModel}=await import('../src/receiz/market-projection/catalog-source');
 const scoped=globalMarketCapitalizationInputs(source,catalog),exact=prepareGlobalShareCapitalization(currentMarketDisplayModel(scoped.source,scoped.catalog,shares.summary.serverPulse),catalog);
 expect(catalog.items).toHaveLength(2);expect(shares.summary).toEqual(full.summary);
 for(const points of Object.values(shares.series))for(const point of points)expect(point.usdCents).toBe(exact.at(point.pulse));
 const added=catalog.items.find(item=>item.id!==old.id)!,nextPulse=shares.summary.serverPulse+1;
 const nextRow={id:'profile:someone:next',receizId:'next-asset',title:'Next Original',pulse:String(nextPulse),livePulseSeed:{...added.livePulseSeed!,claimPulse:nextPulse},profileOriginal:{hasPbiSignature:true}};
 const nextInventory={...added.shareInventory!,marketItemId:nextRow.id,assetId:nextRow.receizId,observedAtKaiUPulse:at(nextPulse+1),releaseCapitalization:{...added.shareInventory!.releaseCapitalization!,kaiUPulse:at(nextPulse)},history:undefined,capitalizationHistory:undefined};
 const nextMembership={...values.membership,transport:{...values.membership.transport,publicMembership:{...values.membership.transport.publicMembership,itemCount:3,revision:'3'},publicOriginals:[nextRow,...values.membership.transport.publicOriginals]}};
 const reopened=await buildMembershipOnlyPublicMarketState({...values,previous:JSON.parse(JSON.stringify(result.source)),history:JSON.parse(JSON.stringify(result.history)),shareHistory:JSON.parse(JSON.stringify(result.shareHistory)),membership:nextMembership,snapshot:{ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[...result.source.snapshot.data.liveMarkets,{itemId:nextRow.id,visibility:'public',priceUsd:100,shareInventory:nextInventory}]}}});
 expect(parsePublicMarket(reopened.source,reopened.source.snapshot).items).toHaveLength(3);
 const retained=new Map(Object.values(shares.series).flat().map(point=>[point.pulse,point.usdCents]));for(const points of Object.values(parseMarketHistory(reopened.shareHistory).series))for(const point of points)if(retained.has(point.pulse))expect(point.usdCents).toBe(retained.get(point.pulse));
 expect(fetch).not.toHaveBeenCalled();
});

it('appends an intervening share quantity observation with the new membership', async () => {
 const values = await input();
 const old = parsePublicMarket(values.previous,values.previous.snapshot).items[0];
 const inventory = old.shareInventory!;
 const observedAtKaiUPulse = String(BigInt(pulse+1)*1000000n+123n);
 const held = {...inventory,availableShareQuantityMicro:'0'};
 values.previous.snapshot.data.liveMarkets = [{
  itemId:old.id,visibility:'public',priceUsd:100,shareInventory:held,
 }];
 const prior = parsePublicMarket(values.previous,values.previous.snapshot);
 const source = values.capitalization.marketCapProjection;
 values.shareHistory = (await buildMarketHistory(source,null,undefined,undefined,{catalog:prior,pulse,capitalization:true}))!;
 values.snapshot.data.liveMarkets.push({
  itemId:old.id,visibility:'public',priceUsd:100,
  shareInventory:{...held,observedAtKaiUPulse,availableShareQuantityMicro:'2000000'},
 });

 const result = await buildMembershipOnlyPublicMarketState(values);
 const catalog = parsePublicMarket(result.source,result.source.snapshot);
 const shares = parseMarketHistory(result.shareHistory);
 const expected = (await buildMarketHistory(source,null,undefined,undefined,{
  catalog,pulse:shares.summary.serverPulse,capitalization:true,
 }))!;

 expect(catalog.items.find(item=>item.id===old.id)?.shareInventory).toMatchObject({
  observedAtKaiUPulse,availableShareQuantityMicro:'2000000',
 });
 expect(shares.summary).toEqual(expected.summary);
 expect(shares.summary.serverPulse).toBe(pulse+3);
 const heldPoints = new Map(Object.values(values.shareHistory.series).flat().map(point=>[point.pulse,point.usdCents]));
 for (const points of Object.values(shares.series)) {
  for (const point of points) {
   if (heldPoints.has(point.pulse)) expect(point.usdCents).toBe(heldPoints.get(point.pulse));
  }
 }
});

it('keeps the prior chart samples and adopts the verified valuation when an exact public Original is signed',async()=>{
 const values=await input(),digest='a'.repeat(64),receipt='b'.repeat(64);
 const priorRow=values.previous.transport.publicOriginals[0] as Record<string,unknown>&{livePulseSeed:MarketPulseSeed};
 const owner={ownerUserId:'artist-account',ownerUsername:'artist',ownerCreatedAt:'2026-11-21T15:06:34Z'};
 const unsigned={...priorRow,...owner,livePulseSeed:{...priorRow.livePulseSeed!,creatorVerified:false},
  profileOriginal:{hasPbiSignature:false,media:{originalDownloadSha256Hex:digest}}};
 const signed={...unsigned,livePulseSeed:{...unsigned.livePulseSeed,creatorVerified:true},
  profileOriginal:{...unsigned.profileOriginal,hasPbiSignature:true,pbiReceiptHash:receipt}};
 const previous={...values.previous,transport:{...values.previous.transport,publicOriginals:[unsigned]}};
 const membership={...previous,transport:{...previous.transport,publicOriginals:[signed]}};
 const before=parsePublicMarket(previous,previous.snapshot),source=values.capitalization.marketCapProjection;
 const history=(await buildMarketHistory(source,null,undefined,undefined,{catalog:before,pulse}))!;
 const shareHistory=(await buildMarketHistory(source,null,undefined,undefined,{catalog:before,pulse,capitalization:true}))!;
 const request={...values,previous,membership,snapshot:previous.snapshot,history,shareHistory};
 const result=await buildMembershipOnlyPublicMarketState(request);
 const catalog=parsePublicMarket(result.source,result.source.snapshot);
 expect(catalog.items[0]).toMatchObject({originalDigest:digest,hasPbiSignature:true,pbiReceiptHash:receipt});
 for(const [held,raw,capitalization] of [[history,result.history,false],[shareHistory,result.shareHistory,true]] as const){
  const next=parseMarketHistory(raw);
  const current=(await buildMarketHistory(source,null,undefined,undefined,{catalog,pulse:next.summary.serverPulse,capitalization}))!;
  expect(next.basisSha256).not.toBe(held.basisSha256);
  expect(next.series.ALL.at(-1)).toEqual(current.series.ALL.at(-1));
  for(const key of Object.keys(held.series) as Array<keyof typeof held.series>){
   for(const point of held.series[key].slice(0,-1))expect(next.series[key]).toContainEqual(point);
  }
 }
 await expect(buildMembershipOnlyPublicMarketState({...request,membership:{...membership,transport:{...membership.transport,
  publicOriginals:[{...signed,profileOriginal:{...signed.profileOriginal,pbiReceiptHash:undefined}}]}}})).rejects.toThrow('PUBLIC_MARKET_HISTORY_PREFIX_REQUIRED');
});

it('keeps completed observations when a Hide and a different Original arrive together',async()=>{
 const values=await input();
 const added=values.membership.transport.publicOriginals[0] as {id:string};
 const membership={...values.membership,transport:{...values.membership.transport,
  publicMembership:{...values.membership.transport.publicMembership,itemCount:1,revision:'changed'},publicOriginals:[added]}};
 const state=await buildMembershipOnlyPublicMarketState({...values,membership});
 const catalog=parsePublicMarket(state.source,state.source.snapshot);
 expect(catalog.items.map(item=>item.id)).toEqual([added.id]);
 expect(state.source.snapshot.data.liveMarkets.map(item=>item.itemId)).toEqual([added.id]);
 for(const [prior,packed,capitalization] of [[values.history,state.history,false],[values.shareHistory,state.shareHistory,true]] as const){
  const next=parseMarketHistory(packed);
  const closing=await buildMarketHistory(values.capitalization.marketCapProjection,null,undefined,undefined,
   {catalog,pulse:next.summary.serverPulse,capitalization});
  const held=new Map(Object.values(prior.series).flat().map(point=>[point.pulse,point.usdCents]));
  expect(next.basisSha256).toEqual(closing!.basisSha256);
  for(const range of Object.values(next.series)){
   expect(range.at(-1)).toEqual(closing!.series.ALL.at(-1));
   expect(range).toContainEqual(prior.series.ALL.at(-1));
   for(const point of range)if(held.has(point.pulse))expect(point.usdCents).toBe(held.get(point.pulse));
  }
 }
 await expect(buildMembershipOnlyPublicMarketState({...values,membership,history:{...values.history,basisSha256:'0'.repeat(64)}}))
  .rejects.toThrow('PUBLIC_MARKET_HISTORY_PREFIX_REQUIRED');
});

it('requires the same carried claim and media when signing a non-downloadable Original',async()=>{
 const values=await input(),row=values.previous.transport.publicOriginals[0] as Record<string,unknown>&{livePulseSeed:MarketPulseSeed};
 const profile={hasPbiSignature:false,code:'C123',pulse:row.pulse,verifyPath:'/verify/C123',claimHashHex:'a'.repeat(64),media:{sha256Hex:'b'.repeat(64)}};
 const before={...row,ownerUserId:'artist',ownerUsername:'artist',ownerCreatedAt:'2026-11-21T15:06:34Z',
  livePulseSeed:{...row.livePulseSeed,creatorVerified:false},profileOriginal:profile};
 const signed={...before,livePulseSeed:{...before.livePulseSeed,creatorVerified:true},profileOriginal:{...profile,hasPbiSignature:true,pbiReceiptHash:'c'.repeat(64)}};
 const previous={...values.previous,transport:{...values.previous.transport,publicOriginals:[before]}};
 const catalog=parsePublicMarket(previous,previous.snapshot),source=values.capitalization.marketCapProjection;
 const history=(await buildMarketHistory(source,null,undefined,undefined,{catalog,pulse}))!;
 const shareHistory=(await buildMarketHistory(source,null,undefined,undefined,{catalog,pulse,capitalization:true}))!;
 const advance=(change:Record<string,unknown>)=>buildMembershipOnlyPublicMarketState({...values,previous,history,shareHistory,snapshot:previous.snapshot,
  membership:{...previous,transport:{...previous.transport,publicOriginals:[{...signed,profileOriginal:{...signed.profileOriginal,...change}}]}}});
 expect(parseMarketHistory((await advance({})).history).basisSha256).not.toBe(history.basisSha256);
 for(const change of [{claimHashHex:'f'.repeat(64)},{media:{sha256Hex:'f'.repeat(64)}},{media:null},{verifyPath:'/another'},{pbiReceiptHash:null}])
  await expect(advance(change)).rejects.toThrow('PUBLIC_MARKET_HISTORY_PREFIX_REQUIRED');
});

it('keeps the exact closing prefix when new Originals arrive with a change to creator account status',async()=>{
 const values=await input(),prior=values.previous.transport.publicOriginals[0] as Record<string,unknown>&{livePulseSeed:MarketPulseSeed};
 const selected=(n:number)=>({provider:'c'.repeat(64),sequence:String(n).padStart(20,'0')});
 const base={...prior,ownerUsername:'artist',ownerUserId:'artist-account',ownerCreatedAt:'2026-11-21T15:06:34Z',
   livePulseSeed:{...prior.livePulseSeed,creatorVerified:false},profileOriginal:{hasPbiSignature:false,media:{originalDownloadSha256Hex:'a'.repeat(64)}}};
 const previous={...values.previous,transport:{...values.previous.transport,publicMembership:{...values.previous.transport.publicMembership,selection:selected(1)},publicOriginals:[base]}};
 const before=parsePublicMarket(previous,previous.snapshot),source=values.capitalization.marketCapProjection;
 const history=(await buildMarketHistory(source,null,undefined,undefined,{catalog:before,pulse}))!;
 const shareHistory=(await buildMarketHistory(source,null,undefined,undefined,{catalog:before,pulse,capitalization:true}))!;
 const advance=(sequence:number,patch:Record<string,unknown>={})=>buildMembershipOnlyPublicMarketState({...values,previous,history,shareHistory,
   membership:{...values.membership,transport:{...values.membership.transport,publicMembership:{...values.membership.transport.publicMembership,selection:selected(sequence)},
    publicOriginals:[values.membership.transport.publicOriginals[0],{...base,livePulseSeed:{...base.livePulseSeed,creatorVerified:true},...patch}]}}});
 const next=await advance(2),catalog=parsePublicMarket(next.source,next.source.snapshot);
 expect(catalog.items).toHaveLength(2);
 expect(catalog.items.find(item=>item.id===prior.id)?.livePulseSeed?.creatorVerified).toBe(true);
 for(const [old,chart,capitalization] of [[history,next.history,false],[shareHistory,next.shareHistory,true]] as const){
   const parsed=parseMarketHistory(chart),full=(await buildMarketHistory(source,null,undefined,undefined,{catalog,capitalization,pulse:parsed.summary.serverPulse}))!;
   expect(parsed.summary.currentUsd).toEqual(full.summary.currentUsd);
   const held=new Map(Object.values(old.series).flat().map(p=>[p.pulse,p.usdCents]));
   for(const point of Object.values(parsed.series).flat())if(held.has(point.pulse))expect(point.usdCents).toBe(held.get(point.pulse));
 }
 for(const rejected of [()=>advance(1),()=>advance(2,{ownerUserId:'another'}),()=>advance(2,{profileOriginal:{hasPbiSignature:false,media:{originalDownloadSha256Hex:'b'.repeat(64)}}})])
   await expect(rejected()).rejects.toThrow('PUBLIC_MARKET_HISTORY_PREFIX_REQUIRED');
});
