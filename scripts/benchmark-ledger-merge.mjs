// Local CPU benchmark for Ledger merge. No network, account or financial operations.
// Run from the repository root with node scripts/benchmark-ledger-merge.mjs
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {relative} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const revision='c81d44273cb531f22c2747e363c5b1815c488a8e';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const seed=readFileSync('public/receiz-public-ledger.json.gz.bin');
async function reader(prior){
 const bundle=await build({
  stdin:{contents:"export {mergePublicRecords} from './src/receiz/public-network';export {parsePublicNetworkCache} from './src/receiz/public-network-cache';",resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'esm',logLevel:'error',
  plugins:prior?[{name:'previous-merge',setup(builder){
   builder.onLoad({filter:/\/(public-network|ledger-share-certificate)\.ts$/},({path})=>({
    contents:execFileSync('git',['show',revision+':'+relative(process.cwd(),path)],{encoding:'utf8'}),loader:'ts'
   }));
  }}]:[]
 });
 return import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
}
const [previous,current]=await Promise.all([reader(true),reader(false)]);
const rows=current.parsePublicNetworkCache(JSON.parse(gunzipSync(seed))).records;
const action=rows.find(row=>row.source==='actions');
const above=BigInt(rows[0].kaiUpulse??BigInt(rows[0].pulse)*1000000n)+1n;
const add=(id,coordinate)=>({...action,id:'actions:'+id,sourceId:id,kind:'record',evidence:{},details:{},valueOperands:undefined,kaiUpulse:String(coordinate),pulse:String(coordinate/1000000n)});
const digest=records=>{
 const h=createHash('sha256');
 for(const row of records)h.update(JSON.stringify(row)+'\n');
 return h.digest('hex');
};
const report={revision,seedSha256:sha(seed),node:process.version,rows:rows.length,scenarios:[]};
for(const [name,delta] of [
 ['repeat',rows.slice(0,4)],['one',[add('new',above)]],
 ['batch',Array.from({length:32},(_,i)=>add('new'+i,above+BigInt(i)))],
 ['interleaved',[add('earlier',1n),add('later',above)]]
]){
 const baseline=previous.mergePublicRecords(rows,delta),next=current.mergePublicRecords(rows,delta);
 const outputSha256=digest(next);
 assert.equal(outputSha256,digest(baseline));
 if(name==='repeat')assert.equal(next,rows);
 const results=[[],[]],variants=[previous,current];
 for(let round=0;round<27;round++){
  for(const i of round%2?[1,0]:[0,1]){
   const start=performance.now(),out=variants[i].mergePublicRecords(rows,delta);
   const ms=performance.now()-start;
   assert.equal(out.length,next.length);
   if(round>=3)results[i].push(ms);
  }
 }
 const [before,after]=results.map(values=>{
  values.sort((a,b)=>a-b);
  return {medianMs:+((values[11]+values[12])/2).toFixed(2),p95Ms:+values[22].toFixed(2)};
 });
 report.scenarios.push({name,outputSha256,before,after});
}
console.log(JSON.stringify(report,null,2));
