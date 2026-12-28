import {expect,it,vi} from 'vitest';
import {packPublicCatalogArtwork,unpackPublicCatalogArtwork} from '../src/receiz/public-catalog-artwork-wire';
import {parsePublicMarket} from '../src/receiz/public-market';
import {profileFixture} from './fixtures/public-profile';
it('carries a repeated exact portrait once and restores every row without changing the held catalog',()=>{
 const head=profileFixture().profile;head.profile.avatarUrl='data:image/png;base64,'+'a'.repeat(88000);
 const catalog=parsePublicMarket({ok:true,transport:{publicProfileHeads:[head],publicOriginals:Array.from({length:613},(_,n)=>({id:'work-'+n,receizId:'work-'+n,ownerUsername:head.profile.username,ownerUserId:head.profile.userId,ownerCreatedAt:'2026-01-01T00:00:00Z',ownerAvatarUrl:head.profile.avatarUrl,title:'Held Original'}))}});
 const before=JSON.stringify(catalog),packed=packPublicCatalogArtwork(catalog),wire=JSON.stringify(packed);
 expect(before.length).toBeGreaterThan(50*1024*1024);expect(wire.length).toBeLessThan(2*1024*1024);expect(JSON.stringify(catalog)).toBe(before);
 const restored=unpackPublicCatalogArtwork(JSON.parse(wire));expect(restored).toEqual(catalog);expect(restored.items).toHaveLength(613);
});
it('does not compact an unbound portrait or restore a mismatched owner reference',()=>{
 const head=profileFixture().profile,catalog=parsePublicMarket({ok:true,transport:{publicProfileHeads:[head],publicOriginals:[{id:'work',receizId:'work',title:'Held Original',ownerUsername:head.profile.username,ownerUserId:head.profile.userId,ownerCreatedAt:'2026-01-01T00:00:00Z',ownerAvatarUrl:'https://receiz.com/different.png'}]}});
 expect(packPublicCatalogArtwork(catalog).items[0]).toBe(catalog.items[0]);
 const wire=JSON.parse(JSON.stringify(catalog));delete wire.items[0].ownerAvatarUrl;wire.items[0].ownerAvatarFromProfile='different-owner';expect(()=>unpackPublicCatalogArtwork(wire)).toThrow('PUBLIC_CATALOG_ARTWORK_BINDING_INVALID');
});

it('opens 100,001 selected display rows offline in bounded segments and rejects a switched or lost part',async()=>{
 const {compressedCatalog}=await import('../server/public-market-document');
 const {preparePublicMarketSeedText,publicMarketDocumentSeedScript}=await import('../src/receiz/public-market-document-seed');
 const count=100_001;
 const catalog={complete:true,revision:'selected',sourceCount:count,observedAt:null,
  items:Array.from({length:count},(_,i)=>({id:'item-'+i,authority:'projection-only',canTrade:false}))} as unknown as ReturnType<typeof parsePublicMarket>;
 const seed={schema:'bank.public-market.document.v1' as const,path:'explore',generation:'a'.repeat(64),catalog,visibleCount:50,format:{locale:'en',timeZone:'UTC'},asOfPulse:12345};
 const {packet}=compressedCatalog(catalog);
 expect(compressedCatalog(catalog).packet).toBe(packet);
 expect(packet.itemCount).toBe(count);expect(packet.segments!.length).toBeGreaterThan(20);
 const text=publicMarketDocumentSeedScript(seed,packet).split('application/json">')[1].split('</script>')[0];
 const fetch=vi.fn(()=>{throw Error('offline');});vi.stubGlobal('fetch',fetch);
 try{
  const opened=await preparePublicMarketSeedText(text);
  expect(opened?.catalog.items.length).toBe(count);expect(opened?.asOfPulse).toBe(12345);
  expect(opened?.catalog.items.every((item,i)=>item.id===catalog.items[i].id)).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  const broken=JSON.parse(text);broken.catalogGzip.segments[0]=broken.catalogGzip.segments[1];
  expect(await preparePublicMarketSeedText(JSON.stringify(broken))).toBeNull();
  broken.catalogGzip.segments.length=1;
  expect(await preparePublicMarketSeedText(JSON.stringify(broken))).toBeNull();
  const duplicate={...catalog,items:catalog.items.slice(0,10001)};
  duplicate.items[10000]=duplicate.items[0];
  expect(await preparePublicMarketSeedText(JSON.stringify({...seed,catalog:duplicate}))).toBeNull();
 }finally{vi.unstubAllGlobals();}
},30000);
