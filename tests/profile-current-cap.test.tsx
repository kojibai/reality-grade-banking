// @vitest-environment happy-dom
import{readFileSync}from'node:fs';import{act}from'react';import{createRoot,type Root}from'react-dom/client';import{afterEach,expect,it,vi}from'vitest';
import{ProfileGrowthPeek}from'../src/public-explorer/ProfileGrowthPeek';import{profileCollectionCapitalization as currentCap}from'../src/public-explorer/profile-prices';import{parsePublicMarket,type PublicMarketItem}from'../src/receiz/public-market';import type{ProfileGrowthHistory}from'../src/receiz/market-projection/profile-growth';import{CHART_PERIODS}from'../src/core/chart-history';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const generic=(id='a',priceUsd:number|null=2):PublicMarketItem=>({id,assetId:id,category:'proof',priceUsd,shareInventory:{schema:'receiz.market.share-inventory.v1',marketItemId:id,assetId:id,family:'generic',quantityScope:'canonical-asset',observedAtKaiUPulse:'15000000000000',outstandingShareQuantityMicro:'3000000',availableShareQuantityMicro:'4000000',positionsMicro:'3000000',certificatesMicro:'0',reservedBuyMicro:'0',availability:'quote-capacity'},authority:'projection-only',canTrade:false}as PublicMarketItem);
let root:Root|undefined,host:HTMLDivElement|undefined;afterEach(async()=>{if(root)await act(()=>root!.unmount());root=undefined;host?.remove();vi.restoreAllMocks();});
async function render(history:ProfileGrowthHistory|null,currentCapitalizationUsdCents:string|null='1400'){host=document.createElement('div');document.body.append(host);root=createRoot(host);await act(()=>root!.render(<ProfileGrowthPeek name="Held profile" total={null} currentValue={9} currentCapitalizationUsdCents={currentCapitalizationUsdCents} history={history} unavailable={false} onClose={()=>{}} active/>));await act(()=>[...host!.querySelectorAll<HTMLButtonElement>('button')].find(x=>x.textContent==='Market cap')!.click());}
const saved=(cap:string|null)=>({basis:'held',pulse:15000000,series:Object.fromEntries(CHART_PERIODS.map(period=>[period,[{pulse:14999999,at:'2026-11-01T00:00:00Z',percent:0,usd:5,assets:1,capitalizationUsdCents:cap},{pulse:15000000,at:'2026-11-02T00:00:00Z',percent:0,usd:9,assets:1,capitalizationUsdCents:cap}]]))}as ProfileGrowthHistory);
it('shows the held current cap while its first local curve is pending without fabricating points or a period change',async()=>{const fetcher=vi.spyOn(globalThis,'fetch');await render(null);expect(host!.querySelector('.profile-history-amount')?.textContent).toBe('$14.00');expect(host!.querySelector('.value-chart')).toBeNull();expect(host!.querySelector('.profile-history-change')).toBeNull();expect(host!.querySelector('.profile-history-empty')?.textContent).toBe('Preparing the collection history…');expect(fetcher).not.toHaveBeenCalled();});
it('keeps accepted numeric historical cap preferred over a supplied current fallback',async()=>{await render(saved('99900'));expect(host!.querySelector('.profile-history-amount')?.textContent).toBe('$999.00');expect(host!.querySelector('.value-chart')).not.toBeNull();});
it('shows a supported current cap without claiming absent past share history exists',async()=>{await render(saved(null));expect(host!.querySelector('.profile-history-amount')?.textContent).toBe('$14.00');expect(host!.querySelector('.value-chart')).toBeNull();expect(host!.querySelector('.profile-history-empty')?.textContent).toBe('Share history is not included in this saved view.');});
it('keeps the amount unknown if neither history nor a complete supported current cap is present',async()=>{await render(null,null);expect(host!.querySelector('.profile-history-amount')?.textContent).toBe('—');expect(host!.querySelector('.value-chart')).toBeNull();});
it('uses canonical generic capacity and preserves a real zero amount',()=>{expect(currentCap([generic()])).toBe('1400');const zero=generic();zero.shareInventory={...zero.shareInventory!,outstandingShareQuantityMicro:'0',positionsMicro:'0',availableShareQuantityMicro:'0'};expect(currentCap([zero])).toBe('0');expect(zero.canTrade).toBe(false);});
it('counts issued native supply once while preserving exact native issuance binding',()=>{const item=generic(),binding={id:'a'.repeat(64),issuanceSourceSha256:'b'.repeat(64),headSourceSha256:'c'.repeat(64),publicCertificateSha256:'d'.repeat(64)};item.nativeAsset=binding;item.shareInventory={schema:'receiz.market.share-inventory.v1',marketItemId:item.id,assetId:item.assetId,family:'native',observedAtKaiUPulse:'15000000000000',outstandingShareQuantityMicro:'10000000',availableShareQuantityMicro:'4000000',availability:'open-offers',nativeAssetId:binding.id,issuanceSourceSha256:binding.issuanceSourceSha256,sourceHeadSha256:binding.headSourceSha256};expect(currentCap([item])).toBe('2000');expect(currentCap([{...item,nativeAsset:{...binding,issuanceSourceSha256:'e'.repeat(64)}}])).toBeNull();});
it.each(['missing','different-asset','unknown-availability','invalid-price','conflict'])('refuses a partial or conflicting current total (%s)',kind=>{const first=generic(),second=generic('b');if(kind==='missing')second.shareInventory=undefined;if(kind==='different-asset')second.shareInventory={...second.shareInventory!,assetId:'foreign'};if(kind==='unknown-availability')second.shareInventory={...second.shareInventory!,availableShareQuantityMicro:null};if(kind==='invalid-price')second.priceUsd=null;const items=kind==='conflict'?[first,{...first,id:'alias',shareInventory:{...first.shareInventory!,marketItemId:'alias',outstandingShareQuantityMicro:'1000000',positionsMicro:'1000000'}}]:[first,second];expect(currentCap(items)).toBeNull();});
it.skipIf(!process.env.BANKEIZ_PUBLIC_MEMBERSHIP_FIXTURE||!process.env.BANKEIZ_PUBLIC_QUOTES_FIXTURE)('returns the exact complete current cap for all612 actual held BJ Klock rows, and refuses one missing newest inventory',()=>{const membershipPath=process.env.BANKEIZ_PUBLIC_MEMBERSHIP_FIXTURE,quotePath=process.env.BANKEIZ_PUBLIC_QUOTES_FIXTURE;expect(membershipPath).toBeTruthy();expect(quotePath).toBeTruthy();const catalog=parsePublicMarket(JSON.parse(readFileSync(membershipPath!,'utf8')),JSON.parse(readFileSync(quotePath!,'utf8'))),items=catalog.items.filter(x=>x.ownerUsername==='bjklock');expect(items).toHaveLength(612);expect(items.every(x=>x.shareInventory)).toBe(true);const expected=items.reduce((sum,item)=>sum+(BigInt(Math.round(item.priceUsd!*100))*(BigInt(item.shareInventory!.outstandingShareQuantityMicro)+BigInt(item.shareInventory!.availableShareQuantityMicro!))+500000n)/1000000n,0n).toString();expect(currentCap(items)).toBe(expected);expect(currentCap(items.map((x,i)=>i?x:{...x,shareInventory:undefined}))).toBeNull();expect(items.every(x=>x.authority==='projection-only'&&!x.canTrade)).toBe(true);});
it('plots recorded shares with explicit coverage when a new Original has no inventory',async()=>{
 const history=saved(null);
 for(const series of Object.values(history.series)){
  series[0].capitalizationUsdCents='900';
  series[1].assets=2;
  series[1].coveredCapitalization={usdCents:'1100',assets:1};
 }
 const request=vi.spyOn(globalThis,'fetch');
 await render(history,null);
 expect(host!.querySelector('.value-chart')).not.toBeNull();
 expect(host!.querySelector('.profile-history-caption')?.textContent).toContain('1 of 2 Originals');
 expect(host!.querySelector('.profile-history-amount')?.textContent).toBe('$11.00');
 expect(host!.querySelector('.profile-history-change')).toBeNull();
 expect(host!.textContent).not.toContain('Current Market cap');
 expect(request).not.toHaveBeenCalled();
});

it('includes a one-unit currency once in current cap and every supported period without waiting for a read',async()=>{
 const {buildProfileGrowth,profileGrowthRows}=await import('../src/receiz/market-projection/profile-growth');
 const {retainCurrencyPriceHistory}=await import('../src/receiz/currency-ledger-view');
 const request=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('offline'));
 const nativeAsset={id:'a'.repeat(64),issuanceSourceSha256:'b'.repeat(64),headSourceSha256:'b'.repeat(64),publicCertificateSha256:'c'.repeat(64),
  currency:{symbol:'SPT',priceUsdCentsPerUnit:'3',supplyMicro:'1000000'}};
 const seed={kind:'sigil',claimPulse:15000000,beat:2,stepIndex:3,creatorVerified:true};
 const item={...parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'spt',receizId:'spt',title:'Spotlight Credit',pulse:'15000000',livePulseSeed:seed,valueUsd:6747.40}]}}).items[0],nativeAsset};
 const collection=[generic(),item];
 expect(currentCap(collection)).toBe('1403');
 expect(currentCap([...collection,{...item,id:'alias'}])).toBe('1403');
 expect(currentCap([item,{...item,nativeAsset:{...nativeAsset,issuanceSourceSha256:'e'.repeat(64)}}])).toBeNull();
 const opening=profileGrowthRows([item],null)!;
 const first=(await buildProfileGrowth(opening,15000100))!;
 expect(first.series.ALL.every(p=>p.capitalizationUsdCents==='3')).toBe(true);
 retainCurrencyPriceHistory({id:'profile-cap',history:['issue','quote'],artifact:'quote'},new Map([[nativeAsset.id+':SPT',[{at:'2026-11-01T00:00:00Z',usdCents:'6',kaiUPulse:'15000050000000'}]]]));
 const rows=profileGrowthRows([item],null)!;
 const updated=(await buildProfileGrowth(rows,15000100,first))!;
 expect(updated.basis).not.toBe(first.basis);
 expect(currentCap([item])).toBe('6');
 for(const period of CHART_PERIODS){
  const series=updated.series[period];
  expect(series[0].capitalizationUsdCents).toBe('3');
  expect(series.at(-1)?.capitalizationUsdCents).toBe('6');
  for(const point of series)expect(point.capitalizationUsdCents).toBe(point.pulse<15000050?'3':'6');
 }
 await render(updated,null);
 expect(host!.querySelector('.profile-history-amount')?.textContent).toBe('$0.06');
 expect(host!.querySelector('.profile-history-change')?.textContent).toContain('+100%');
 expect(request).not.toHaveBeenCalled();
});
