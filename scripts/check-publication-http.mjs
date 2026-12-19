// Local full-size membership test. Run with node scripts/check-publication-http.mjs.
// Exercise separate sockets, out-of-order completions, a refusal and recovery.
// The client and server share a process so timings include local client work.
import {build} from 'esbuild';
import {createServer,get} from 'node:http';
import {readFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {performance,monitorEventLoopDelay} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
await build({stdin:{contents:"export {publicMarketMiddleware} from './server/public-market';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',packages:'external',outfile:'test-results/publication-http/server.mjs'});
const {publicMarketMiddleware}=await import('../test-results/publication-http/server.mjs');
const sample=JSON.parse(await readFile('public/receiz-public-market.json','utf8')),t=sample.transport;
const variants=[2,1,0].map(n=>{
 const rows=t.publicOriginals.slice(0,t.publicOriginals.length-n),revision=createHash('sha256').update(JSON.stringify(rows.map(x=>x.id))).digest('hex');
 return {revision,count:rows.length,body:Buffer.from(JSON.stringify({ok:true,transport:{...t,publicOriginals:rows,publicMembership:{...t.publicMembership,itemCount:rows.length,revision}}}))};
});
let calls=0,current=0,outage=false,total=0,seq=0;
const starts=[],results=[];
global.fetch=async (url,opts)=>{
 assert.equal(url.href,'https://receiz.com/api/market/public-membership');
 const n=current,item=variants[n],fail=outage;
 calls++;starts.push([n,Math.round(performance.now()-start),fail]);
 await sleep(fail?12:[300,120,55][n]);
 if(fail)return new Response(null,{status:503});
 return new Response(item.body,{headers:{'content-type':'application/json',etag:'"'+item.revision+'"','x-receiz-public-material-revision':item.revision}});
};
const app=createServer((req,res)=>{void publicMarketMiddleware(req,res,()=>res.end())});
await new Promise(ok=>app.listen(0,'127.0.0.1',ok));
const {port}=app.address(),monitor=monitorEventLoopDelay({resolution:10});monitor.enable();
const start=performance.now();
const client=async (n,fail=false,verify=false)=>{
 const at=performance.now(),id=String(++seq).padStart(64,'0');
 return new Promise((ok,no)=>{
  get({host:'127.0.0.1',port,path:'/api/bank/public-market/membership?afterPublication='+id},res=>{
   const first=performance.now(),chunks=[];
   res.on('data',b=>{total+=b.length;if(verify)chunks.push(b)});
   res.on('end',()=>{
    try{
     assert.equal(res.statusCode,fail?503:200);
     if(!fail){
      const got=variants.findIndex(item=>'"'+item.revision+'"'===res.headers.etag);
      assert(got>=n);
      if(verify){
       const rows=JSON.parse(Buffer.concat(chunks).toString()).transport.publicOriginals;
       assert.equal(rows.length,variants[got].count);
       assert.equal(rows.at(-1).id,t.publicOriginals[rows.length-1].id);
      }
      results.push([n,got,Math.round(first-at),Math.round(performance.now()-at)]);
     }ok();
    }catch(e){no(e)}
   });res.on('error',no);
  }).on('error',no);
 });
};
try{
 const batch=4;
 await Promise.all([0,1,2].map(async(n)=>{
  await sleep([0,30,90][n]);current=n;
  await Promise.all(Array.from({length:batch},(_,i)=>client(n,false,i===0)));
 }));
 assert.equal(results.length,3*batch);
 const burstMs=Math.round(performance.now()-start),burstReads=calls;
 outage=true;await Promise.all([client(2,true),client(2,true),client(2,true)]);
 outage=false;await client(2,false,true);
 assert.equal(results.length,3*batch+1);
 console.log({sizes:variants.map(v=>v.body.length),burstReads,burstMs,starts,results,total,maxEventLoopMs:Math.round(monitor.max/1e6),peakRSSMiB:Math.round(process.resourceUsage().maxRSS/1024)});
}finally{app.close();monitor.disable()}
