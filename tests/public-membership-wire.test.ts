import {afterEach,expect,it,vi} from 'vitest';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {membershipCoding,expandMembership} from '../src/receiz/public-membership-wire';


const rev=(i:number)=>String(i).repeat(64);
const original=(id:string)=>({id,receizId:id,title:'Work '+id,ownerUsername:'alice',summary:'carried content '.repeat(70)});
const stable=Array.from({length:40},(_,i)=>original('stable-'+i));
function packet(n:number){
 const rows=n===1?[original('withdrawn'),original('changed'),...stable]:
  [...stable.slice().reverse(),{...original('changed'),ownerUsername:'bravo',profileOriginal:{pbiReceiptHash:rev(n)}},original('added-'+n)];
 return {ok:true,transport:{publicMembership:{version:1,source:'canonical-complete',scope:'whole-market-visible-showcase',isComplete:true,itemCount:rows.length,revision:rev(n)},publicOriginals:rows}};
}
afterEach(()=>vi.unstubAllGlobals());
it.each([false,true])('delivers only changes, including withdrawal and reordering, and repairs corruption once (edge weakens ETag=%s)',async edge=>{
 vi.resetModules();
 const {publicMarketMiddleware}=await import('../server/public-market');
 const {fetchPublicMarket,observePublicMarketMembership}=await import('../src/receiz/public-market');
 let n=1,corrupt=false;
 const responses:Array<{status:number;size:number;body:string}>=[];
 const upstream:RequestInit[]=[];
 vi.stubGlobal('fetch',async(url:URL|string,init:RequestInit={})=>{
  if(url instanceof URL){
   upstream.push(init);
   return Response.json(packet(n),{headers:{etag:'"'+rev(n)+'"'}});
  }
  const headers=new Headers(),requestHeaders=Object.fromEntries(new Headers(init.headers));
  let status=0,bytes=new Uint8Array();
  await publicMarketMiddleware({method:'GET',url,headers:requestHeaders} as IncomingMessage,{
   setHeader(name:string,value:string){headers.set(name,value);},writeHead(code:number){status=code;},
   end(data:Uint8Array){bytes=new Uint8Array(data);}
  } as unknown as ServerResponse,()=>{throw Error('Unmatched membership path');});
  const body=new TextDecoder().decode(bytes);
  responses.push({status,size:bytes.length,body});
  if(corrupt&&status===226)headers.set('X-Bankeiz-Content-SHA256',rev(0));
  if(edge)headers.set('etag','W/'+headers.get('etag'));
  return new Response(bytes,{status,headers});
 });
 const first=await fetchPublicMarket();
 expect(first.complete).toBe(true);expect(first.items[0].id).toBe('withdrawn');
 n=2;
 const next=await observePublicMarketMembership(first.revision);
 expect(responses.map(r=>r.status)).toEqual([200,226]);
 expect(responses[1].size).toBeLessThan(responses[0].size/4);
 expect(responses[1].body).not.toContain('withdrawn');
 expect(responses[1].body).not.toContain('stable-1');
 expect(next?.items.map(item=>item.id)).toEqual(packet(n).transport.publicOriginals.map(item=>item.id));
 expect(next?.items.at(-2)).toMatchObject({ownerUsername:'bravo',hasPbiSignature:true,pbiReceiptHash:rev(n)});
 n=3;
 const published=await fetchPublicMarket(undefined,rev(9));
 expect(responses.at(-1)?.status).toBe(226);
 expect(upstream.at(-1)).toMatchObject({cache:'no-store',headers:{}});
 expect(published.items.at(-2)?.pbiReceiptHash).toBe(rev(3));
 n=4;corrupt=true;
 const recovered=await observePublicMarketMembership(published.revision);
 expect(recovered?.items.at(-1)?.id).toBe('added-4');
 expect(responses.map(r=>r.status)).toEqual([200,226,226,226,200]);
});
it('refuses mismatched bases and duplicated or missing row references',async()=>{
 const base=packet(1).transport;
 for(const rows of [[0,0],[10000],[-1],[0.5]]){
  const response=Response.json({ok:true,transport:{publicOriginals:rows}},{status:226,headers:{im:membershipCoding,'delta-base':'"a"','x-bankeiz-content-sha256':rev(1)}});
  await expect(expandMembership(response,base,'"wrong"')).rejects.toThrow('base');
  await expect(expandMembership(response,base,'"a"')).rejects.toThrow('row');
 }
});
