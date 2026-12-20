import {expect,it} from 'vitest';
import {selectNativeAssetHoldings,openNativeAssetHolding} from '../src/receiz/native-asset-holding';
import type {HeldDeposit} from '../src/receiz/deposit-source';
const held=(digest:string,issuedAtKaiUPulse:string,quantityMicro='1',status:'active'|'redeemed'='active'):HeldDeposit=>({digest,executionDigest:digest,filename:'native-asset-holding.receizbundle',title:'Units',kind:'proof',status:'held-proof',bytes:new Uint8Array([1]),pulse:'1',nativeAsset:{assetId:'asset-one',quantityMicro,lockedQuantityMicro:'0',supplyMicro:'1',symbol:'UNIT',backingRail:'reserve',backingUsdCents:'100',backingPhiMicro:'1000',status,sourceKaiUPulse:issuedAtKaiUPulse,issuedAtKaiUPulse}});
it('keeps the latest verified position per asset and hides accepted zero-quantity successors',()=>{
 const old=held('a','1'),partial=held('b','2');expect(selectNativeAssetHoldings([old,partial])).toEqual([partial]);
 expect(selectNativeAssetHoldings([old,partial,held('c','3','0')])).toEqual([]);
 expect(selectNativeAssetHoldings([old,held('d','4','0','redeemed')])).toEqual([]);
 expect(()=>selectNativeAssetHoldings([old,held('b','1')])).toThrow(/CONFLICT/);
});
it('does not accept unsealed position metadata as a held native asset',async()=>{
 await expect(openNativeAssetHolding(new TextEncoder().encode(JSON.stringify({schema:'receiz.bank.native-asset-holding.v1',verified:true,quantityMicro:'1000000'})),'holding.receizbundle',{artifactOwnerReceizId:'owner.receiz.id',keyId:'a'.repeat(64)})).rejects.toThrow();
});

it('does not let a later-issued certificate for an older accepted source replace a newer position',()=>{const current=held('b','2');const delayed=held('a','3');delayed.nativeAsset!.sourceKaiUPulse='1';expect(selectNativeAssetHoldings([current,delayed])).toEqual([current]);});

it('retains a connected zero-position successor so an older purchase receipt cannot reopen it',()=>{
 const heldEarlier=held('a','1','1000000'),paidAway=held('b','2','0');
 paidAway.nativeAsset!.custody='connected-wallet';
 heldEarlier.nativeAsset!.custody='connected-wallet';
 expect(selectNativeAssetHoldings([paidAway,heldEarlier])).toEqual([paidAway]);
});

it('retains quantity steps across verified deliveries and unordered cold restore without retaining old bytes',async()=>{
 const {positionHistory}=await import('../src/receiz/currency-observations');
 function point(head:string,kai:string,units:string){
   const row=held(head,kai,units);
   Object.assign(row.nativeAsset!,{custody:'connected-wallet',currency:{policy:{kind:'fixed-reserve-pool'}}});
   return row;
 }
 const a=point('a','10','2'),b=point('b','20','3'),c=point('c','30','4');
 const first=selectNativeAssetHoldings([a,b]);
 const advanced=selectNativeAssetHoldings([...first,c])[0];
 const restored=selectNativeAssetHoldings([b,c,a,b])[0];
 expect(restored.currencyPositions).toEqual(advanced.currencyPositions);
 expect(positionHistory([{kai:'20',transactionId:'paid',quantity:3n,basis:85n}],restored)?.map(p=>[p.quantity,p.basis]))
   .toEqual([[2n,null],[3n,85n],[4n,null]]);
 expect(restored.bytes).toBe(c.bytes);
 expect(JSON.stringify(restored.currencyPositions)).not.toContain('bytes');
});
