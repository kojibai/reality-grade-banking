import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {webkit,devices} from 'playwright';
import {expect} from 'vitest';

type LedgerWindow=Window & {reader:typeof import('../../src/receiz/public-ledger-proof') & typeof import('../../src/receiz/public-ledger-retention')};

// Opt in with BANK_LEDGER_WEBKIT=1 on a machine with Playwright WebKit.
// Serve only the ephemeral public root and the exact synthetic Original.
export async function readLedgerInWebKit(file:{bytes:Uint8Array;filename:string},roots:unknown[]){
 const bundle=await build({
  stdin:{contents:`export {inspectPublicLedgerFile,heldPublicLedgerFile} from './src/receiz/public-ledger-proof';
   export {retainPublicLedgerReview,readRetainedPublicLedger} from './src/receiz/public-ledger-retention';`,resolveDir:process.cwd()},
  bundle:true,platform:'browser',target:'es2022',format:'esm',write:false,minify:true,
  plugins:[{name:'fixture-public-issuer',setup(builder){
   builder.onLoad({filter:/receiz-sdk\/src\/verifier\/roots\.ts$/},()=>({
    contents:`export const receizCurrentPinnedSignatureV4Roots=()=>new Map(${JSON.stringify(roots)}.map(root=>[root.kid,root]))`,
   }));
  }}],
 });
 const browser=await webkit.launch();
 try{
  const device=devices['iPhone 13'];
  for(const suffix of ['', ' Instagram 360.0.0.0.0']){
   const page=await browser.newPage({...device,userAgent:device.userAgent+suffix});
   const unexpected:string[]=[];
   await page.route(/^https?:/,route=>{
    switch(route.request().url()){
     case 'https://ledger.test/':return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Ledger</title><script type="module">import * as reader from "/reader.js";window.reader=reader</script>'});
     case 'https://ledger.test/snarkjs.min.js':return route.fulfill({contentType:'text/javascript',body:readFileSync('native/npm/snarkjs@0.7.6/build/snarkjs.min.js')});
     case 'https://ledger.test/reader.js':return route.fulfill({contentType:'text/javascript',body:Buffer.from(bundle.outputFiles[0].contents)});
     case 'https://ledger.test/original':return route.fulfill({contentType:'application/octet-stream',body:Buffer.from(file.bytes)});
     default:unexpected.push(route.request().url());return route.abort();
    }
   });
   await page.goto('https://ledger.test/');
   const result=await page.evaluate(async filename=>{
    const {reader}=window as unknown as LedgerWindow;
    const bytes=new Uint8Array(await (await fetch('/original')).arrayBuffer());
    const opened=await reader.inspectPublicLedgerFile({filename,bytes});
    const held=await reader.retainPublicLedgerReview(opened);
    let refused=false;
    try{await reader.inspectPublicLedgerFile({filename,bytes:bytes.slice(0,bytes.length>>>1)});}catch{refused=true;}
    return [held.snapshot!.records.length,held.snapshot!.sourceHistory.length,refused,await reader.readRetainedPublicLedger()===held];
   },file.filename);
   expect(result).toEqual([100_001,100_001,true,true]);
   await page.reload();
   expect(await page.evaluate(async()=>{
    const {reader}=window as unknown as LedgerWindow;
    const held=await reader.readRetainedPublicLedger();
    if(!held)throw Error("Missing retained Original");
    return [held.snapshot!.records.length,reader.heldPublicLedgerFile(held).bytes.length];
   })).toEqual([100_001,file.bytes.length]);
   expect(unexpected).toEqual([]);
   await page.close();
  }
 }finally{await browser.close();}
}
