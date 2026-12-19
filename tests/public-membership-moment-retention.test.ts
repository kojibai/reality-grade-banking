// @vitest-environment happy-dom
import {afterEach,expect,it,vi} from 'vitest';
const verifyPath='/v/20261020_1200/ABCD1234/12345678?a=12345678&ms=1791828092396';
const profile={media:null,code:'ABCD1234',pulse:'12345678',verifyPath,claimHashHex:'a'.repeat(64),pbiReceiptHash:'b'.repeat(64),hasPbiSignature:true,proof:{circuit:'Groth16',groth16Id:'original-proof',poseidon:'123456789'}};
const input=(recordCardMediaSha256Hex?:string,pbiReceiptHash=profile.pbiReceiptHash)=>({ok:true,transport:{publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:1,revision:'same-public-source'},publicOriginals:[{id:'profile:artist:moment',receizId:'moment',ownerUsername:'artist',title:'Moment',pulse:'12345678',verifyHref:verifyPath,profileOriginal:{...profile,pbiReceiptHash,...(recordCardMediaSha256Hex?{recordCardMediaSha256Hex}:{})}}]}});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();localStorage.clear();});
it.each([false,true])('carries only a strictly matching accepted Moment-card descriptor into its existing raw field (changedPBI=%s)',async changed=>{
 vi.resetModules();history.replaceState(null,'','/');const saved=new Map<string,Response>();vi.stubGlobal('caches',{open:vi.fn(async()=>({match:vi.fn(async(key:string)=>saved.get(key)?.clone()),put:vi.fn(async(key:string,response:Response)=>{saved.set(key,response.clone());}),delete:vi.fn(async(key:string)=>saved.delete(key))}))});vi.stubGlobal('localStorage',{getItem:()=>null,setItem(){throw Error('QUOTA');}});const raw=input();vi.stubGlobal('fetch',vi.fn(async()=>Response.json(raw)));const mod=await import('../src/receiz/public-market'),{retainPublicMomentManifest}=await import('../src/receiz/public-asset-manifest');const thin=await mod.fetchPublicMarket(),rich=mod.parsePublicMarket(input('c'.repeat(64),changed?'d'.repeat(64):profile.pbiReceiptHash));const selected=changed?rich:{...rich,items:[retainPublicMomentManifest(thin.items[0],rich.items[0])]};mod.reusePublicMarketResponse(thin,selected);mod.retainPublicMarket(selected);await vi.waitFor(()=>expect(saved.size).toBe(1));const wire=await saved.values().next().value!.clone().json(),cold=mod.parsePublicMarket(wire,wire.snapshot);
 expect(cold.items[0].proofManifestSource?.recordCardMediaSha256Hex).toBe(changed?null:'C'.repeat(64));expect(wire.transport.publicOriginals[0].profileOriginal.proof).toEqual(profile.proof);expect(wire.transport.publicOriginals[0].profileOriginal.pbiReceiptHash).toBe(profile.pbiReceiptHash);expect(cold.items[0].authority).toBe('projection-only');expect(cold.items[0].canTrade).toBe(false);
});

it('retains an unchanged item selection without indexing the entire collection again',async()=>{
 vi.resetModules();
 const {parsePublicMarket,rememberPublicMarketResponse,retainPublicMarket}=await import('../src/receiz/public-market');
 const wire=input('C'.repeat(64)),catalog=parsePublicMarket(wire);
 expect(catalog.complete).toBe(true);
 rememberPublicMarketResponse(catalog,wire);
 const index=vi.spyOn(catalog.items,'map');
 retainPublicMarket(catalog,undefined,{...catalog});
 expect(index).not.toHaveBeenCalled();
 expect(JSON.parse(localStorage.getItem('receiz-bank-public-discovery-v2')!).transport.publicOriginals).toEqual(JSON.parse(JSON.stringify(wire.transport.publicOriginals)));
});
