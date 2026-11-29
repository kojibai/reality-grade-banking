import {expect,it} from 'vitest';
import {activityCategory} from '../src/receiz/ledger-receipts';
import {ledgerValueForRecord} from '../src/receiz/ledger-value';
import {publicMarketRecord} from '../src/receiz/public-network';
import {parsePublicMarket} from '../src/receiz/public-market';
import {publicCatalogAtPulse} from '../src/receiz/market-projection/catalog-prices';
const catalog=(ids=['proof'])=>parsePublicMarket({ok:true,transport:{publicOriginals:ids.map(id=>({id,receizId:id,title:'Moment',pulse:'14000000',valueUsd:10,livePulseSeed:{kind:'sigil',claimPulse:14000000,beat:0,stepIndex:0,creatorVerified:true}}))}});
it('updates the displayed change alongside the live value using the already retained quote',()=>{
 const held=catalog(),current=publicCatalogAtPulse(held,null,14720000)!.items[0];
 expect(current.priceUsd).not.toBe(10);
 expect(current.changePct).toBe(Number(((current.priceUsd!/10-1)*100).toFixed(2)));
 expect(held.items[0].priceUsd).toBe(10);
 expect(publicCatalogAtPulse(held,null,14720001)!.items[0].changePct).not.toBe(current.changePct);
});
it('does not invent a percentage when the retained quote is missing or zero',()=>{
 for(const priceUsd of [null,0]){const held=catalog();held.items[0].priceUsd=priceUsd;expect(publicCatalogAtPulse(held,null,14720000)!.items[0].changePct).toBeNull();}
});
it('revalues only the selected asset and preserves every other retained row until the full collection is shown',()=>{
 const held=catalog(['proof','other-proof']);
 const full=publicCatalogAtPulse(held,null,14720000)!;
 const selected=publicCatalogAtPulse(held,null,14720000,'proof')!;
 expect(selected.items[0]).toEqual(full.items[0]);
 expect(selected.items[0].priceUsd).toBe(11773.11);
 expect(selected.items[1]).toBe(held.items[1]);
 expect(selected.items[1].priceUsd).toBe(10);
 expect(publicCatalogAtPulse(held,null,14720000,'absent')!.items).toEqual(held.items);
 expect(publicCatalogAtPulse(held,null,14720000,null)).toEqual(full);
});

it.each(['currency','service-credit','coupon','rewards'] as const)('uses %s market data even when the currency is carried as a proof', preset=>{
 const id='a'.repeat(64),marketItemId='currency-original';
 const held=parsePublicMarket({ok:true,transport:{publicOriginals:[{
  id:marketItemId,receizId:id,title:'Test currency',pulse:'14000000',valueUsd:725,
  livePulseSeed:{kind:'sigil',claimPulse:14000000,beat:0,stepIndex:0,creatorVerified:true},
  profileOriginal:{nativeAsset:{id,issuanceSourceSha256:'b'.repeat(64),headSourceSha256:'c'.repeat(64),publicCertificateSha256:'d'.repeat(64),
   currency:{symbol:'UNIT',supplyMicro:'2000000',priceUsdCentsPerUnit:'27',preset}}},
 }]}},{ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[{itemId:marketItemId,visibility:'public',priceUsd:999,quoteUsdPerPhi:5,chart:[{value:10}],changePct:5}]}});
 const item=publicCatalogAtPulse(held,null,14720000).items[0];
 const record=publicMarketRecord(item);
 expect(activityCategory(record)).toBe('currencies');
 expect(item).toMatchObject({priceUsd:0.27,changePct:null,chart:[]});
 expect(item.pulse).toBe('14000000');
 expect(ledgerValueForRecord(record)).toMatchObject({amountUsdCents:'27',basis:'source-value',pulse:null});
 expect(record.valueOperands?.proofValuation).toBeUndefined();
});
