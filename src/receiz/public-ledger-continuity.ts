import {retainLedgerIssuer} from '../../node_modules/@receiz/sdk/dist/heldLedgerKai.js';
import {observedKaiMicro} from './display-kai';
import {retainLedgerCurrencyActivity,executedUnitMicros,currencyPricesAlreadySelected,retainCurrencyPriceHistory,type CurrencyPricePoint,type CurrencyTrade} from './currency-ledger-view';
import type {PublicLedgerFileReview} from './public-ledger-proof';
import type {PublicLedgerSource,PublicSpotlightPlacement} from './public-ledger-statement';
import {readPublicLedgerBytes} from './public-ledger-transfer';
import {mergePublicRecords,type PublicRecord} from './public-network';
import {walletPointTime} from './wallet-series';
import {projectSpotlightPlacements} from './spotlight-placement-view';

// The existing projection selects one continuous Ledger. Reuse its SDK
// interval for display only, leaving wallet recovery and execution untouched.
const retainDisplayIssuer=retainLedgerIssuer();
let displayIssuer:ReturnType<typeof retainDisplayIssuer>|undefined;
export function ledgerDisplayPulse(carried:number){
 const micro=observedKaiMicro()??displayIssuer?.('head');
 return micro===undefined?carried:Math.max(carried,Number(micro/1_000_000n));
}

// A validator is only a transfer hint for this exact verified review.
// Never carry it across different originals or use it to admit any bytes.
const validators=new WeakMap<PublicLedgerFileReview,string>();
let pending:Promise<PublicLedgerFileReview|null>|null=null;
let heldRead:Promise<PublicLedgerFileReview|null>|null=null;
export function readHeldPublicLedger(){
 if(heldRead)return heldRead;
 const operation=import('./public-ledger-retention').then(({readRetainedPublicLedger})=>readRetainedPublicLedger()).catch(()=>null);
 heldRead=operation;
 void operation.finally(()=>{if(heldRead===operation)heldRead=null;});
 return operation;
}
async function retainDisplay(review:PublicLedgerFileReview|null){
 if(!review?.snapshot)return review;
 const {loadPublicNetworkCache,savePublicLedgerDisplayCache}=await import('./public-network-cache');
 const cache=currencyPricesAlreadySelected(review.artifactSha256)?await loadPublicNetworkCache(review):await loadPublicNetworkCache();
 if(cache==='unchanged')return review;
 const records=await publicLedgerDisplayRows(review,cache?.records??[]);
 let capturedAt=cache?.capturedAt??null;
 let capturedMs=capturedAt?Date.parse(capturedAt):-Infinity;
 for(const row of records){
  if(!row.time)continue;
  const time=Date.parse(row.time);
  if(time>capturedMs){capturedAt=row.time;capturedMs=time;}
 }
 // The original has already been retained independently. A display-cache
 // failure cannot undo that custody or manufacture successful verification.
 if(await savePublicLedgerDisplayCache(review,{...cache,records,capturedAt,coverage:cache?.coverage??[]})===false)throw Error('PUBLIC_LEDGER_DISPLAY_CACHE_UNAVAILABLE');
 return review;
}
/** Shared read-only polling. Accepted originals still pass canonical verification
 * and the retention transaction's full-prefix comparison; rows never seal a source. */
export function synchronizePublicLedger():Promise<PublicLedgerFileReview|null>{
 if(pending)return pending;
 const operation=(async()=>{
  const held=await readHeldPublicLedger();
  const validator=held&&validators.get(held);
  let response:Response;
  try{response=await fetch('/api/bank/ledger-proof',{...(validator?{headers:{'If-None-Match':validator}}:{}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(30_000)});}catch{return retainDisplay(held);}
  if(!response.ok)return retainDisplay(held);
  const tag=response.headers.get('etag');
  const remember=(review:PublicLedgerFileReview)=>{
    if(tag&&/^"[a-f0-9]{64}"$/.test(tag))validators.set(review,tag);
    return retainDisplay(review);
  };
  const wire:PublicLedgerSource=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readPublicLedgerBytes(response,24*1024*1024)));
  const {heldPublicLedgerFile,openPublicLedgerSource}=await import('./public-ledger-proof');
  // A claimed digest alone is insufficient. Reuse only the entire exact wire
  // already held beneath canonical verification, including its original bytes.
  const source=held&&heldPublicLedgerFile(held).source;
  if(source&&wire&&typeof wire==='object'&&Object.keys(wire).length===6&&Object.entries(source).every(([key,value])=>wire[key as keyof PublicLedgerSource]===value))return remember(held);
  const opened=await openPublicLedgerSource(wire),{retainPublicLedgerReview}=await import('./public-ledger-retention');
  let retained:PublicLedgerFileReview;
  try{retained=await retainPublicLedgerReview(opened);}catch(error){
   if(error instanceof Error&&error.message==='PUBLIC_LEDGER_LOCAL_STORAGE_UNAVAILABLE')return opened;
   throw error;
  }
  if(retained.artifactSha256===opened.artifactSha256&&heldPublicLedgerFile(retained).source?.exactBytesB64u===wire.exactBytesB64u)return remember(retained);
  return retainDisplay(retained);
 })();
 pending=operation;
 void operation.finally(()=>{if(pending===operation)pending=null;}).catch(()=>{});
 return operation;
}
/** Display only the action fields actually carried by a verified original.
 * Additional source collections and completeness anchors retain their own reads. */
export async function publicLedgerDisplayRows(review:PublicLedgerFileReview,known:readonly PublicRecord[]):Promise<PublicRecord[]>{
 const {heldPublicLedgerFile}=await import('./public-ledger-proof');heldPublicLedgerFile(review);
 if(!review.snapshot)return [...known];
 const existing=new Map(known.filter(row=>row.source==='actions').map(row=>[row.sourceId,row]));
 const incoming:PublicRecord[]=[];
 const prices=currencyPricesAlreadySelected(review.artifactSha256)?null:new Map<string,CurrencyPricePoint[]>();
 const trades=new Map<string,CurrencyTrade[]>();
 const placements:PublicSpotlightPlacement[]=[];
 for(const record of review.snapshot.records){
  if(record.placement)placements.push(record.placement);
  // The retained original may support coordinates larger than this UI cache.
  // Such records remain in the original rather than being truncated or coerced.
  if(record.kaiUpulse.length>30||record.amountUsdCents!==null&&record.amountUsdCents.length>25)continue;
  const previous=existing.get(record.id),compatible=previous&&(!previous.evidence.entryHash||previous.evidence.entryHash===record.entryHash)?previous:undefined;
  let time:string|null=null;try{time=walletPointTime(record.kaiUpulse);}catch{/* The exact coordinate remains available. */}
  if(prices&&time&&record.currency&&(!record.currency.neuronEvent||record.currency.neuronEvent==='buy'||record.currency.neuronEvent==='sell')&&!record.kind.endsWith('-service-placement')){
   const currency=record.currency,key=currency.assetId+':'+currency.symbol;
   const points=prices.get(key)??[];
   const pulsesPerUnit=currency.pulsesPerUnit??points.at(-1)?.pulsesPerUnit;
   const micros=executedUnitMicros(currency);
   const execution=micros===undefined?{}:{unitMicros:micros};
   points.push({...execution,at:time,usdCents:currency.priceUsdCentsPerUnit,kaiUPulse:record.kaiUpulse,
    ...(pulsesPerUnit?{pulsesPerUnit}:{})});
   prices.set(key,points);
   if(currency.quantityMicro&&(record.kind==='asset.buy-currency'||record.kind==='asset.sell-currency')){
    const activity=trades.get(key)??[];
    activity.push({...execution,id:record.entryHash,side:record.kind==='asset.buy-currency'?'buy':'sell',at:time,kaiUPulse:record.kaiUpulse,
     quantityMicro:currency.quantityMicro,priceUsdCentsPerUnit:currency.priceUsdCentsPerUnit,tradeUsdCents:currency.tradeUsdCents});
    trades.set(key,activity);
   }
  }
  // A statement can carry only the recorded rate. Keep any fuller display
  // terms for the exact action while the Original owns all signed fields.
  const projected:PublicRecord={...compatible,id:`actions:${record.id}`,sourceId:record.id,source:'actions',kind:record.kind,
   title:compatible?.title??record.kind.replace(/[._]/g,' '),detail:compatible?.detail??'',time:compatible?.time??time,actor:compatible?.actor??null,
   amountUsdCents:record.amountUsdCents,kaiUpulse:record.kaiUpulse,pulse:(BigInt(record.kaiUpulse)/1_000_000n).toString(),sourceUrl:compatible?.sourceUrl??null,
   evidence:{...compatible?.evidence,entryHash:record.entryHash,prevHash:record.previousHash},
   ...(record.currency?{details:{...compatible?.details,currency:record.currency}}:{}),authority:'public-source-projection'};
  incoming.push(record.currency&&compatible?.details?.currency?retainLedgerCurrencyActivity(compatible,projected):projected);
 }
 projectSpotlightPlacements(review.snapshot,review.artifactSha256,placements);
 if(prices){
  for(const [key,points] of prices){
   points.sort((a,b)=>{
    const left=BigInt(a.kaiUPulse),right=BigInt(b.kaiUPulse);
    return left<right?-1:left>right?1:0;
   });
   prices.set(key,points.filter((point,index)=>index===0||index===points.length-1||point.usdCents!==points[index-1].usdCents||point.unitMicros!==points[index-1].unitMicros||point.pulsesPerUnit!==points[index-1].pulsesPerUnit));
  }
  const {ledgerId,sourceHistory}=review.snapshot;
  for(const activity of trades.values())activity.sort((a,b)=>{
   const left=BigInt(a.kaiUPulse),right=BigInt(b.kaiUPulse);
   return left>right?-1:left<right?1:a.id.localeCompare(b.id);
  });
  retainCurrencyPriceHistory({id:ledgerId,history:sourceHistory,artifact:review.artifactSha256},prices,trades);
  if(currencyPricesAlreadySelected(review.artifactSha256)){
   const micro=BigInt(review.snapshot.kaiUpulse);
   if(micro>0n&&micro<BigInt(Number.MAX_SAFE_INTEGER))displayIssuer=retainDisplayIssuer(micro);
  }
 }
 // The exact admitted original outranks conflicting discovery rows. Do not
 // route those weaker duplicates through the peer-evidence conflict policy.
 const authoritativeIds=new Set(incoming.map(record=>record.id));
 return mergePublicRecords(known.filter(record=>!authoritativeIds.has(record.id)),incoming);
}
