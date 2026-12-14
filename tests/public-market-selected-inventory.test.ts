import {gzipSync} from 'node:zlib';
import {expect,it,vi} from 'vitest';
import {readReceizPublicMarketSource} from '../server/public-market';
import {prepareSelectedPublicReferenceCatalog} from '../server/public-reference-state';
import {fixture} from './fixtures/public-material-parts';

it('the actual selected Market reader carries the exact snapshot for Bankeiz rendering in one read',async()=>{
 const rows=['one','two'].map(id=>({id:'profile:alice:'+id,receizId:id,ownerUserId:'owner',ownerUsername:'alice',title:'Held '+id,profileOriginal:{claim:'Original '+id}}));
 const f=fixture(rows);
 const membership={version:1,source:'canonical-complete',scope:'whole-market-visible-showcase',isComplete:true,itemCount:rows.length,revision:f.generation};
 const packet={ok:true,transport:{publicMembership:membership,publicOriginals:rows,publicProfileHeads:[]},
  snapshot:{ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:f.quotes}}};
 const calls:string[]=[];
 const fetcher=vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{
  const url=new URL(String(input));
  if(url.pathname==='/api/market/prepared-material'){
   const generation=url.searchParams.get('generation')!;
   if(![f.root.membership.metadata,f.root.snapshot.metadata].includes(generation))throw Error('UNEXPECTED_PART');
   return new Response(new Uint8Array(gzipSync(f.objects.get(generation)!)),{headers:{'content-type':'application/gzip',etag:'"'+generation+'"'}});
  }
  expect(url.pathname).toBe('/api/market/public-membership');
  calls.push(url.searchParams.get('generation')??'');
  return Response.json(packet,{headers:{'x-receiz-public-material-revision':f.generation}});
 });
 try{
  const {catalog}=await prepareSelectedPublicReferenceCatalog({material:f.material,generation:f.generation},false);
  expect(catalog.items.map(item=>item.id).sort()).toEqual(rows.map(row=>row.id).sort());
  expect(calls).toEqual([f.generation]);
  // The scheduled seed asks for the currently selected successor, without
  // knowing its generation in advance. Both operands must come from one read.
  const successor=await readReceizPublicMarketSource('membership',undefined,{
   fresh:true,heldRevision:'a'.repeat(64),withSelectedSnapshot:true,
  });
  expect(successor).toMatchObject({snapshot:packet.snapshot,transport:{publicMembership:membership}});
  expect(calls).toEqual([f.generation,'']);
  const first=await readReceizPublicMarketSource('membership',undefined,{fresh:true,withSelectedSnapshot:true});
  expect(first).toMatchObject({snapshot:packet.snapshot});
  expect(calls).toEqual([f.generation,'','']);
  expect(await readReceizPublicMarketSource('membership',undefined,{fresh:true})).not.toHaveProperty('snapshot');
 }finally{fetcher.mockRestore();}
});
