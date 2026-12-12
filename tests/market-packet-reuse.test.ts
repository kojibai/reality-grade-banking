import {gzipSync} from 'node:zlib';
import {expect,it} from 'vitest';
import {preparePublicMarketSeedText,preparePublicMarketDocumentSeed} from '../src/receiz/public-market-document-seed';

function packet(id:string){
 const raw=Buffer.from(JSON.stringify({complete:true,items:[{id,authority:'projection-only',canTrade:false}]}));
 return {gzipB64u:gzipSync(raw).toString('base64url'),bytes:raw.length};
}
function seed(path:string,catalogGzip=packet('a'),visibleCount=1){
 return JSON.stringify({schema:'bank.public-market.document.v1',path,generation:'a'.repeat(64),
  visibleCount,asOfPulse:1,format:{locale:'en-US',timeZone:'UTC'},catalogGzip});
}
it('shares only a simultaneous identical catalog decode across routes, preserving per-document guards',async()=>{
 const element={textContent:seed('explore')} as Element;
 const [a,b,invalid,other]=await Promise.all([
  preparePublicMarketDocumentSeed({getElementById:()=>element as HTMLElement}),
  preparePublicMarketSeedText(seed('profile/alice')),
  preparePublicMarketSeedText(seed('feed',packet('a'),2)),
  preparePublicMarketSeedText(seed('explore',packet('b'))),
 ]);
 expect(a?.path).toBe('explore');expect(b?.path).toBe('profile/alice');
 expect(a?.catalog).toBe(b?.catalog);expect(invalid).toBeNull();
 expect(other?.catalog.items[0].id).toBe('b');
 expect((await preparePublicMarketSeedText(seed('explore')))?.catalog).not.toBe(a?.catalog);
});
it('does not reuse a conflicting size, a failed decode or a replaced document',async()=>{
 const wrong=packet('a');wrong.bytes++;
 const element={textContent:seed('explore')} as Element;
 const a=preparePublicMarketDocumentSeed({getElementById:()=>element as HTMLElement});
 element.textContent=seed('explore',packet('b'));
 const b=preparePublicMarketSeedText(seed('feed',wrong));
 expect(await a).toBeNull();expect(await b).toBeNull();
 expect((await preparePublicMarketSeedText(seed('feed')))?.catalog.items[0].id).toBe('a');
});
