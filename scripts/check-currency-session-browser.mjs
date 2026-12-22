import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';

// Local stress fixture. The navigation chrome, sheet, price and Ledger
// components are real. Synthetic owner records never reach an external API.
// Half-hour jumps exercise resume behavior rather than every elapsed timer.
const app=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
 import React,{useState} from 'react';
 import {createRoot} from 'react-dom/client';
 import {ConsoleShell} from './src/components/ConsoleShell';
 import {CurrencySheet} from './src/features/assets/CurrencySheet';
 import {NeuronPreview} from './src/features/messages/NeuronPreview';
 import {Ledger} from './src/features/ledger/Ledger';
 import {createHeldSourceView} from './src/receiz/held-source-view';
 import {appendCurrencyObservation} from './src/receiz/currency-observations';
 import {neuronAssetId as id} from './src/receiz/public-asset-page';
 import {twinCreditsSession} from './src/receiz/twin-credits-session';
 import './src/styles/tokens.css';
 import './src/styles/app.css';
 import './src/styles/features.css';
 const noop=()=>{},empty=[],observations=new Map();
 const currency={policy:{kind:'fixed-reserve-pool',neuronSpreadBps:50,priceUsdCentsPerUnit:'1',issueOnPurchase:true}};
 const data={deposit:0,receipts:0,writes:0};
 import {openMessagingRetention} from './src/receiz/messaging-retention';
 const display=await openMessagingRetention({isOpen:()=>true,load:async()=>null,save:async()=>{data.writes++;}});
 let receipt;
 for(let i=1;i<=500;i++){
   receipt={transactionId:'transaction-'+i,kaiUPulse:String((15000000+i*100)*1e6),
    review:{request:{kind:'buy-currency',quantityMicro:'100000000'},terms:{debitUsdCents:'100',neuronQuote:{priceMicros:10000+i%17}}},
    assetAfter:{id,status:'active',currency,ownerQuantityMicro:String(i*100000000),supplyMicro:'500000000000'}};
   appendCurrencyObservation(observations,receipt);
 }
 const snapshots=Object.assign([receipt],{observations});
 const records=[{source:'actions',id:'actions:'+receipt.transactionId,sourceId:receipt.transactionId,kind:'asset.buy-currency',
  authority:'account-source-projection',time:'2026-11-01T00:00:00Z',actor:null,title:'Bought',detail:'',sourceUrl:null,evidence:{},amountUsdCents:'100',
  kaiUpulse:receipt.kaiUPulse,pulse:null,details:{currency:{symbol:'NEU',assetId:id,quantityMicro:'100000000',neuronEvent:'buy',tradeUsdCents:'100',priceUsdCentsPerUnit:'1'}}}];
 // Simulate a partial account head. The other 499 rows must come from
 // the same local observations as the chart; the overlap must appear once.
 const personalHistory={available:true,records,completeAtSealedHead:false};
 const deposits=createHeldSourceView({assertOpen:noop,read:async()=>{data.deposit++;return empty;}});
 const receipts=createHeldSourceView({assertOpen:noop,read:async()=>{data.receipts++;return snapshots;}});
 const identity={knownMessagingDisplay:display.known,retainTwinHistory:display.retainTwinHistory,operations:{},binding:{artifactSha256:'f'.repeat(64)},walletReceivingAddress:()=>'owner',knownDeposits:deposits.known,readHeldDeposits:deposits.read,connectedCurrencyReceipts:receipts};
 twinCreditsSession(identity).reflectBalance({personal:'3',purchased:'3',visitors:'0',totalRemaining:'3',grantRemaining:'0'});
 function App(){
   const [open,setOpen]=useState(false),[activity,setActivity]=useState(null),[panel,navigate]=useState('account');
   return <ConsoleShell panel={panel} onNavigate={navigate} onDeposit={noop} onProfile={noop}>
     <div hidden={panel!=='account'}><NeuronPreview active={panel==='account'&&!open} identity={identity} items={empty} onOpen={noop} onCurrencies={()=>setOpen(true)}/></div>
     <div hidden={panel!=='ledger'}><Ledger identity={identity} active={panel==='ledger'} initialTab="mine" currencyActivity={activity} personalHistory={personalHistory}/></div>
     {open&&<CurrencySheet identity={identity} items={empty} active onClose={()=>setOpen(false)} onRefresh={noop} activityRef={setActivity}/>}
   </ConsoleShell>;
 }
 createRoot(document.getElementById('root')).render(<App/>);
 window.counts=data;
 `},bundle:true,external:['/notes/*'],loader:{'.ttf':'dataurl'},write:false,outfile:'session.js',format:'esm',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'pdf-url',setup(b){
  b.onLoad({filter:/pdf\.worker\.min\.mjs$/},()=>({contents:"export default '/worker.mjs'"}));
}}]});
// Serve the packaged resources too. Repeated 404s fill Chrome's error
// log, disable the held valuation path and distort retained heap readings.
const worker=await build({entryPoints:['src/receiz/public-network-worker.ts'],bundle:true,write:false,format:'esm'});
const resources=new Map([
 ['/neuron.png',['image/png',await readFile('public/neuron.png')]],
 ['/receiz-public-capitalization.json',['application/json',await readFile('public/receiz-public-capitalization.json')]],
 ['/public-network-worker.ts',['text/javascript',worker.outputFiles[0].contents]]
]);
const reads=new Map(),missing=new Set();
const server=createServer((req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'");
 const resource=resources.get(req.url);
 if(resource){
   reads.set(req.url,(reads.get(req.url)??0)+1);
   return res.writeHead(200,{'Content-Type':resource[0],'Cache-Control':'public, max-age=3600'}).end(resource[1]);
 }
 const file=app.outputFiles.find(f=>f.path.endsWith(req.url));
 if(req.url==='/')res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/session.css"><div id="root"></div><script type="module" src="/session.js"></script>');
 else if(file)res.writeHead(200,{'Content-Type':req.url.endsWith('.js')?'text/javascript':'text/css'}).end(file.contents);
 else if(req.url==='/favicon.ico')res.writeHead(204).end();
 else {missing.add(req.url);res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
const useWebKit=process.env.BANK_BROWSER==='webkit';
browser=useWebKit?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.BANK_BROWSER_EXECUTABLE});
const c=await browser.newContext({viewport:{width:375,height:812},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
// Playwright routing disables HTTP caching. Enforce isolation with the
// local server's CSP and allow Chrome to use its real resource cache.
const page=await c.newPage();
const errors=[];
let documents=0;
page.on('framenavigated',frame=>{if(frame===page.mainFrame())documents++;});
page.on('pageerror',e=>{if(!errors.length)console.error(e.message.slice(0,200));errors.push(e.message);});
// Advance the simulation explicitly. The clock's real-time bridge otherwise
// leaves native timers behind on repeated jumps. Measure taps on the real clock.
await c.addInitScript(()=>{window.measureNow=performance.now.bind(performance);});
const startTime=Date.now();
await page.clock.install({time:startTime});
await page.clock.pauseAt(startTime+2000);
await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{get:()=>false}));
await page.goto(origin);
await page.locator('.account-currencies').waitFor({timeout:8000});
const cdp=useWebKit?null:await c.newCDPSession(page);
await cdp?.send('Performance.enable');
// Walk the actual Activity controls before measuring repeated navigation.
await page.evaluate(async()=>{
 const click=async selector=>{
  const button=document.querySelector(selector);
  if(!button)throw Error('Missing '+selector);
  button.click();await Promise.resolve();
 };
 await click('.account-currencies');
 await click('.currency-tabs button:nth-child(3)');
 for(let i=0;i<24;i++)await click('.currency-activity > .text-button');
 const rows=document.querySelectorAll('.currency-activity .currency-event');
 if(rows.length!==500||document.querySelector('.currency-activity > .text-button'))throw Error('Incomplete or duplicate Activity: '+rows.length);
 await click('.currency-sheet .sheet-header button');
});
const snapshots=[];
const times={};
let warmWrites;
const blocks=Number(process.env.BANK_BLOCKS??13);
assert.ok(Number.isSafeInteger(blocks)&&blocks>=13);
for(let block=0;block<blocks;block++){
 if(block)await page.clock.fastForward(1800000);
 const measurements=await page.evaluate(async rounds=>{
   const results={};
   const tap=async (selector,index=0)=>{
     const node=document.querySelectorAll(selector)[index];
     if(!node)throw Error('Missing '+selector+' #'+index+' '+document.body.innerText.slice(0,260));
     const label=node.textContent.slice(0,16)||node.ariaLabel;
     const start=window.measureNow();
     node.click();
     await Promise.resolve();
     void document.body.offsetHeight;
     (results[label]??=[]).push(window.measureNow()-start);
   };
   const yieldTask=()=>new Promise(resolve=>{const channel=new MessageChannel();channel.port1.onmessage=()=>{channel.port1.close();channel.port2.close();resolve();};channel.port2.postMessage(1);});
   for(let i=0;i<rounds;i++){
     await tap('.account-currencies');
     const endpoint=()=>document.querySelector('.neuron-holdings svg')?.getAttribute('aria-label');
     if(!endpoint()?.endsWith(' to 500.38'))throw Error('USD endpoint differs from the combined balance');
     await tap('.neuron-holdings button',0);
     if(!endpoint()?.endsWith(' to 50003'))throw Error('NEU endpoint differs from the combined balance');
     for(let j=0;j<6;j++)await tap('.neuron-holdings .periods button',j);
     await tap('.neuron-holdings button',1);
     await tap('.currency-tabs button',1);
     await tap('.currency-tabs button',2);
     await tap('.currency-event button',0);
     await tap('.currency-event button',0);
     await tap('.currency-tabs button',0);
     await tap('.currency-sheet .sheet-header button');
     for(const n of [1,3,4,0])await tap('.bottom-nav button',n);
     if(i%4===0)for(const name of ['online','offline','pageshow','focus','bankeiz:asset-sources','bankeiz:currency-receipts'])window.dispatchEvent(new Event(name));
     await yieldTask();
   }
   return results;
 },Number(process.env.BANK_ROUNDS??12));
 for(const [k,v] of Object.entries(measurements))(times[k]??=[]).push(...v);
 await page.clock.runFor(40);
 if(!block)warmWrites=await page.evaluate(()=>window.counts.writes);
 if(!cdp){
   const Nodes=await page.evaluate(()=>document.getElementsByTagName('*').length);
   snapshots.push({Nodes});
   console.log(block,'elements',Nodes);
   continue;
 }
 await cdp.send('HeapProfiler.collectGarbage');
 const {metrics}=await cdp.send('Performance.getMetrics');
 const snapshot=Object.fromEntries(metrics.filter(m=>['JSHeapUsedSize','Nodes','JSEventListeners','Documents','TaskDuration'].includes(m.name)).map(m=>[m.name,m.value]));
 console.log(block,snapshot.JSHeapUsedSize,snapshot.Nodes,snapshot.JSEventListeners,snapshot.Documents,snapshot.TaskDuration.toFixed(2));
 snapshots.push(snapshot);
}
const stats=Object.entries(times).map(([k,t])=>[k,t.sort((a,b)=>a-b)[Math.floor(.95*t.length)],t.length]);
console.log('p95',stats.sort((a,b)=>b[1]-a[1]).slice(0,7),'taps',stats.reduce((a,b)=>a+b[2],0));
assert.ok(Object.values(times).some(values=>values.some(ms=>ms>0)),'Real tap clock did not advance');
const counts=await page.evaluate(()=>window.counts);
console.log(counts,Object.fromEntries(reads));
assert.deepEqual([...missing],[]);
assert.equal(reads.get('/neuron.png'),1);
assert.equal(reads.get('/receiz-public-capitalization.json'),1);
assert.ok(warmWrites>0,'Expected an owner-scoped display checkpoint');
assert.deepEqual(counts,{deposit:1,receipts:1,writes:warmWrites});
assert.equal(errors.length,0);
const warm=snapshots[6],end=snapshots.at(-1);
assert.equal(documents,1,'Unexpected navigation');
assert.ok(end.Nodes<=warm.Nodes+100,'Retained DOM accumulated across panel visits');
if(cdp){
console.log('After warm-up', {heapBytes:end.JSHeapUsedSize-warm.JSHeapUsedSize,
 lastSixBlocksBytes:end.JSHeapUsedSize-snapshots.at(-7).JSHeapUsedSize,
 taskMs:Math.round((end.TaskDuration-warm.TaskDuration)*1000)});
assert.equal(end.Documents,warm.Documents);
assert.ok(end.JSEventListeners<=warm.JSEventListeners+16,'Event subscriptions accumulated');
assert.ok(end.JSHeapUsedSize<warm.JSHeapUsedSize+2*1024*1024,'Retained heap increased by over 2 MiB after warm-up');
}
}finally{await browser?.close();server.closeAllConnections();server.close();}
