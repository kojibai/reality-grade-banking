// node --expose-gc scripts/check-publication-bursts.mjs
// Local load test of the browser notification path and server middleware.
// Synthetic public projections only. No writes, real creators or upstream traffic.
import {build} from 'esbuild';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const out=resolve('test-results/publication-bursts');
await mkdir(out,{recursive:true});
await build({stdin:{contents:"export {publicMarketMiddleware} from './server/public-market';export {createPublicProfileDirectoryStream} from './src/receiz/public-profile-directory-stream'; export {createPublicProfileDirectoryObserver} from './src/receiz/public-profile-directory';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',packages:'external',outfile:resolve(out,'harness.mjs')});
const {publicMarketMiddleware,createPublicProfileDirectoryStream,createPublicProfileDirectoryObserver}=await import(pathToFileURL(resolve(out,'harness.mjs')));
assert(global.gc,'Run with node --expose-gc');
const heap=()=>Math.round(process.memoryUsage().heapUsed/1024);
const gcHeap=()=>{global.gc();return heap()};
const wait=()=>new Promise(ok=>setImmediate(ok));
const rev=n=>n.toString(16).padStart(64,'0');
const max=Number(process.env.BANK_BURST_COUNT||2000000),wave=2048;
assert(Number.isSafeInteger(max)&&max>1);
let sent=0,reads=0,ends=0,high=0;
// Both endpoints return small fixtures to isolate fan-out costs.
global.fetch=async(url,init)=>{
 const quote=url.pathname==='/api/market/public-snapshot';
 if(!quote&&url.pathname!=='/api/market/public-membership')throw Error('unexpected');
 assert.equal(init.cache,'no-store');
 reads++;
 const revision=rev(sent);
 return Response.json(quote?{ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[]}}:{ok:true,transport:{publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:1,revision},publicOriginals:[{id:'work-'+sent,receizId:'work-'+sent,title:'New work'}]}},{headers:{'x-receiz-public-material-revision':revision,etag:'"'+revision+'"'}});
};
const res={setHeader(){},writeHead(status){assert.equal(status,200)},end(bytes){assert(bytes.length>0);ends++}};
const initial=gcHeap(),started=performance.now();
while(sent<max){
 const group=[];
 for(let i=0;i<wave&&sent<max;i++){
  const id=rev(++sent);
  for(const kind of ['membership','quotes'])group.push(publicMarketMiddleware({method:'GET',url:'/api/bank/public-market/'+kind+'?afterPublication='+id,headers:{}},res,()=>{throw Error('missed')}));
 }
 high=Math.max(high,heap());await Promise.all(group);await wait();
}
assert.equal(ends,max*2);
assert.equal(reads,Math.ceil(max/wave)*4-(max%wave===1?2:0));
console.log('Publication requests',{sent,wave,reads,ends,ms:Math.round(performance.now()-started),initialKiB:initial,sampledHighKiB:high,finalKiB:gcHeap()});
{
 const count=max;
 const notice='data: {"type":"refresh","scope":"inventory"}\r\n\r\n';
 let held={complete:true,items:[],revision:rev(0),sourceCount:0,observedAt:''},calls=0,delivered=0,reads=0,release,dispatch=0,total=0;
 const stalled=new Promise(ok=>release=ok);
 const observer=createPublicProfileDirectoryObserver({selected:()=>held,fetch:async()=>new Response(null,{status:503}),publish:next=>{held=next;delivered++},membership:async()=>{const n=total;if(n===0)return null;reads++;if(reads===1)await stalled;return {...held,revision:rev(n)}}});
 const stop=observer.subscribe();await wait();
 const initial=gcHeap(),start=performance.now();
 const encoder=new TextEncoder();
 for(let n=0;n<count;){
  // Rotate before the existing 16 MiB connection limit. Keep the same
  // membership read pending across reconnects and all incoming packets.
  const size=Math.min(250000,count-n),per=Number(process.env.BANK_NOTICES_PER_PACKET||1);
  assert(Number.isSafeInteger(per)&&per>0&&per<=4096&&per<count);
  const chunk=encoder.encode(notice.repeat(per));
  let done;const drained=new Promise(ok=>done=ok);
  let remaining=size;
  const body=new ReadableStream({pull(controller){
    if(!remaining){done();return;}
    const take=Math.min(per,remaining);remaining-=take;total+=take;
    controller.enqueue(take===per?chunk:encoder.encode(notice.repeat(take)));
  }});
  const stream=createPublicProfileDirectoryStream({fetch:async()=>new Response(body,{headers:{'content-type':'text/event-stream'}}),refresh:(...args)=>{calls++;return observer.refresh(...args)},receive:async()=>{throw Error('unexpected')}});
  await drained;await wait();stream.close();n+=size;
  dispatch+=Math.ceil(size/per);
 }
 assert.equal(calls,dispatch);
 const retained=gcHeap();
 release();await wait();await wait();stop();
 assert.equal(held.revision,rev(count));assert.equal(reads,dispatch===1?1:2);
 console.log('Inventory notices',{total,calls,reads,delivered,ms:Math.round(performance.now()-start),initialKiB:initial,stalledKiB:retained,finalKiB:gcHeap()});
}
