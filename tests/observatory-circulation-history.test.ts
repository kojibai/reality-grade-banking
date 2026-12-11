import {expect,it} from 'vitest';
import type {PublicMarketCatalog} from '../src/receiz/public-market';
import {marketPulseTime} from '../src/receiz/market-projection/coordinates';
import {issuanceTimeline,projectCollectibleSealCoordinates,projectDatedAssetInventory,publicOriginalSealTime,visibleHistory} from '../src/observatory/circulation-history';

it('counts each dated issuance once across holders and preserves distinct issuances at the same time',()=>{
 const first=marketPulseTime(10),next=marketPulseTime(11);
 const seal=(id:string,at:number)=>({collectibleId:id,claimHash:'a',sealedAt:new Date(at).toISOString()});
 const original=(assetId:string,claimPulse:number)=>({category:'proof',assetId,livePulseSeed:{claimPulse}});
 const catalog={items:[
  {category:'sports',sealedBirths:[seal('b',first),seal('c',first),seal('d',next)]},
  {category:'sports',sealedCopies:[seal('B',first),seal('d',first)]},
  original('p',10),original('p',10),original('q',11),original('later',20),
 ]} as PublicMarketCatalog;
 const seals=projectCollectibleSealCoordinates(catalog);
 expect(seals).toEqual([['b',first],['c',first]]);
 const inventory=projectDatedAssetInventory(catalog);
 const early={...inventory,collectibles:inventory.collectibles.filter(at=>at<=marketPulseTime(20))};
 expect(issuanceTimeline(early,next)).toEqual([{at:first,value:3},{at:next,value:4}]);
 expect(issuanceTimeline(early,marketPulseTime(20)).at(-1)).toEqual({at:marketPulseTime(20),value:5});
});

it('places archived claim dates and carried Original seals at their issue time across claim revisions',()=>{
 const t=marketPulseTime(51),later=marketPulseTime(52);
 const item = (assetId:string):PublicMarketCatalog['items'][number] => ({
  id:assetId, assetId, title:assetId, summary:'', category:'proof',
  sourceUrl:null, verifyUrl:null, originalUrl:null, originalDigest:null, pulse:null, sealedAt:null,
  ownerUsername:null, ownerDisplayName:null, ownerProfileUrl:null,
  priceUsd:null, changePct:null, chart:[], authority:'projection-only', canTrade:false,
 });
 const catalog:PublicMarketCatalog = {
  complete:true, revision:'issuance-history', observedAt:new Date(later).toISOString(), sourceCount:3,
  items:[
   {...item('card'),category:'sports',sealedBirths:[{collectibleId:'rsc_one',claimHash:'new',sealedAt:new Date(t).toISOString(),birthUsdValue:1}]},
   {...item('legacy'),pulse:'52'},
   {...item('dated'),sealedAt:new Date(t).toISOString()},
  ],
 };
 const retained=projectDatedAssetInventory(catalog,null,{collectibleSealCoordinates:[['rsc_one',t],['rsc_two',later]]});
 const early={...retained,collectibles:retained.collectibles.filter(at=>at<=later)};
 expect(early.collectibles).toEqual([t,later]);
 expect(issuanceTimeline(early,later)).toEqual([{at:t,value:2},{at:later,value:4}]);
 const stale=projectDatedAssetInventory({...catalog,items:catalog.items.slice(1)},null,{collectibleSealCoordinates:[['rsc_one',t],['rsc_two',later]]});
 expect(stale.collectibles).toEqual(retained.collectibles);
});

it('keeps the known opening value and observation time on both ends of a sparse window',()=>{
 const history=[{at:2,value:8},{at:7,value:6},{at:11,value:9}];
 expect(visibleHistory(history,8,10)).toEqual([{at:8,value:6,observedAt:7},{at:10,value:6,observedAt:7}]);
 expect(visibleHistory(history,1,7)).toEqual(history.slice(0,2));
 expect(visibleHistory(history,7,11)).toEqual(history.slice(1));
 expect(visibleHistory(history,0,1)).toEqual([]);
});

it('uses the carried receipt millisecond at the matching Kai coordinate',()=>{
 const pulse=1234, whole=marketPulseTime(pulse), exact=whole+701;
 const proof={category:'proof',assetId:'record-one',pulse:String(pulse),sealedAt:new Date(whole+24_000).toISOString(),verifyUrl:'https://receiz.com/v/20260202_2020/1ab2cd3e/'+pulse+'?a=1ab2cd3e&ms='+exact} as PublicMarketCatalog['items'][number];
 expect(publicOriginalSealTime(proof)).toBe(exact);
 expect(publicOriginalSealTime({...proof,verifyUrl:proof.verifyUrl!.replace(String(exact),String(whole-701))})).toBe(whole);
 expect(publicOriginalSealTime({...proof,verifyUrl:proof.verifyUrl!.replace('receiz.com','wrong.example')})).toBe(whole);
});


it('counts a public profile Original once at its recorded genesis, including when listed in both sources',()=>{
 const userId='10000000-0000-4000-aaaa-000000000001',createdAt='2026-04-03T12:45:18.191Z';
 const item={id:'published-profile',category:'proof',assetId:userId,sealedAt:'2026-04-04T00:00:00Z'} as PublicMarketCatalog['items'][number];
 const head={profile:{userId,username:'sample',createdAt,isPrivate:false},viewer:{canView:true},stats:{}} as NonNullable<PublicMarketCatalog['publicProfileHeads']>[number];
 const inventory=projectDatedAssetInventory({items:[item],publicProfileHeads:[head],revision:'profiles',observedAt:null,sourceCount:1,complete:true});
 expect(inventory.profiles).toEqual([Date.parse(createdAt)]);
 expect(inventory.originals).toEqual([]);
 expect(issuanceTimeline(inventory,Date.parse(createdAt)).find(point=>point.at===Date.parse(createdAt))).toBeDefined();
});
