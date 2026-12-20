import {cachedReceiptSnapshot,retainReceiptSnapshot} from './receipt-snapshot-cache';
import {BANK_PUBLIC_ORIGIN} from './config';
import {readLedgerReceipt,readReceiptLink,readPublicLedgerSelection,type LedgerReceipt} from './ledger-receipts';
const MAX_BYTES=8*1024*1024;
const endpoint=(digest:string)=>`https://receiz.com/api/public/display-snapshots/${digest}`;
const valid=(digest:string)=>/^[a-f0-9]{64}$/.test(digest);
export function receiptSnapshotDigest(link:string){const url=new URL(link,BANK_PUBLIC_ORIGIN);return !url.search&&!url.hash?url.pathname.match(/^\/receipt\/([a-f0-9]{64})\/?$/)?.[1]??null:null;}
export function receiptSnapshotUrl(digest:string){if(!valid(digest))throw Error('RECEIPT_INVALID');return `${BANK_PUBLIC_ORIGIN}/receipt/${digest}/`;}
export async function receiptDigest(bytes:Uint8Array){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.slice().buffer)),b=>b.toString(16).padStart(2,'0')).join('');}
async function boundedBody(response:Response){if(Number(response.headers.get('content-length'))>MAX_BYTES)throw Error('RECEIPT_TOO_LARGE');if(!response.body)throw Error('RECEIPT_INVALID');const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BYTES)throw Error('RECEIPT_TOO_LARGE');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;}
const receiptReads=new WeakMap<typeof fetch,Map<string,Promise<LedgerReceipt>>>();
// Exact successful display reads survive reopening, bounded by their carried
// byte size. A different transport still performs its own integrity check.
const receiptResults=new WeakMap<typeof fetch,Map<string,{receipt:LedgerReceipt;bytes:number}>>();
export async function readReceiptSnapshot(digest:string,fetcher:typeof fetch=fetch):Promise<LedgerReceipt>{
 if(!valid(digest))throw Error('RECEIPT_INVALID');
 let results=receiptResults.get(fetcher);if(!results){results=new Map();receiptResults.set(fetcher,results);}
 const held=results.get(digest);if(held){results.delete(digest);results.set(digest,held);return held.receipt;}
 let pending=receiptReads.get(fetcher);if(!pending){pending=new Map();receiptReads.set(fetcher,pending);}
 const existing=pending.get(digest);if(existing)return existing;
 const work=readReceiptSource(digest,fetcher).then(result=>{while(results.size&&(results.size>=24||[...results.values()].reduce((sum,item)=>sum+item.bytes,0)+result.bytes>MAX_BYTES))results.delete(results.keys().next().value!);if(result.bytes<=MAX_BYTES)results.set(digest,result);return result.receipt;});pending.set(digest,work);
 try{return await work;}finally{if(pending.get(digest)===work)pending.delete(digest);}
}
async function readReceiptSource(digest:string,fetcher:typeof fetch):Promise<{receipt:LedgerReceipt;bytes:number}>{
 if(!valid(digest))throw Error('RECEIPT_INVALID');
 const retained=typeof window!=='undefined'?await cachedReceiptSnapshot(digest):null;
 if(retained){const bytes=new TextEncoder().encode(retained.payload);if(bytes.length<=MAX_BYTES&&await receiptDigest(bytes)===digest)return {receipt:readLedgerReceipt(JSON.parse(retained.payload)),bytes:bytes.length};}
 const response=await fetcher(endpoint(digest),{credentials:'omit',cache:'force-cache',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error(response.status===404?'RECEIPT_NOT_FOUND':'RECEIPT_READ_UNAVAILABLE');
 const bytes=await boundedBody(response);if(await receiptDigest(bytes)!==digest)throw Error('RECEIPT_INTEGRITY_FAILED');
 const payload=new TextDecoder('utf-8',{fatal:true}).decode(bytes),receipt=readLedgerReceipt(JSON.parse(payload));
 if(typeof window!=='undefined')void retainReceiptSnapshot(digest,payload);
 return {receipt,bytes:bytes.length};
}
// Successful URLs only; failures remain retryable. No account/row initialization.
const inFlight=new Map<string,Promise<string>>(),saved=new Set<string>();
function rememberSnapshot(digest:string){
 saved.add(digest);
 if(saved.size>128)saved.delete(saved.values().next().value!);
}
export async function saveReceiptSnapshot(receipt:LedgerReceipt,fetcher:typeof fetch=fetch){
 const payload=JSON.stringify(readLedgerReceipt(receipt)),bytes=new TextEncoder().encode(payload);if(bytes.length>MAX_BYTES)throw Error('RECEIPT_TOO_LARGE');
 const digest=await receiptDigest(bytes),url=receiptSnapshotUrl(digest);
 if(saved.has(digest))return url;
 const existing=inFlight.get(digest);if(existing)return existing;
 const work=(async()=>{const retained=await cachedReceiptSnapshot(digest);if(retained?.payload===payload){rememberSnapshot(digest);return url;}const response=await fetcher(endpoint(digest),{method:'POST',credentials:'omit',headers:{'content-type':'application/json'},body:payload,signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('RECEIPT_SAVE_UNAVAILABLE');const result=await response.json();if(result.ok!==true||result.sha256!==digest)throw Error('RECEIPT_SAVE_UNAVAILABLE');rememberSnapshot(digest);void retainReceiptSnapshot(digest,payload);return url;})();
 inFlight.set(digest,work);try{return await work;}finally{inFlight.delete(digest);}
}
/** A seed is supplied only by the short receipt server after its digest check. */
export function initialReceiptSnapshot(link:string):LedgerReceipt|null{
 const digest=receiptSnapshotDigest(link);if(!digest||typeof document==='undefined')return null;
 const seed=document.getElementById('receipt-snapshot');if(seed?.getAttribute('data-digest')!==digest)return null;
 try{return readLedgerReceipt(JSON.parse(seed.textContent??''));}catch{return null;}
}
function publicReceiptHref(link:string){try{const url=new URL(link,BANK_PUBLIC_ORIGIN);if(url.origin!==BANK_PUBLIC_ORIGIN&&(typeof location==='undefined'||url.origin!==location.origin))return null;const path=url.pathname+url.search+url.hash,canonical=BANK_PUBLIC_ORIGIN+path;if(receiptSnapshotDigest(canonical))return canonical;const search=url.search?url.searchParams:new URLSearchParams(url.hash.slice(1));return url.pathname==='/receipt/'&&search.size===1&&(search.has('r')||!url.search&&search.has('p'))?canonical:null;}catch{return null;}}
export function receiptLedgerUrl(receipt:LedgerReceipt,sourceHref?:string){const source=sourceHref?publicReceiptHref(sourceHref):null;return `${BANK_PUBLIC_ORIGIN}/ledger/#record=${encodeURIComponent(receipt.source+':'+receipt.id)}${source?'&receipt='+encodeURIComponent(source):''}`;}
let selectedReceipt:{key:string;source:string|null;receipt:LedgerReceipt}|null=null,selectionEpoch=0;
/** One selected, already shareable receipt by reference. Never copy the private
 * in-app context into public caches, indexes, archive rows or server state. */
export function retainReceiptLedgerSelection(receipt:LedgerReceipt,sourceHref:string){selectionEpoch++;selectedReceipt={key:receipt.source+':'+receipt.id,source:publicReceiptHref(sourceHref),receipt};}
export function receiptLedgerSource(link:string){try{const url=new URL(link,BANK_PUBLIC_ORIGIN),params=new URLSearchParams(url.hash.slice(1));return readPublicLedgerSelection(link)&&params.getAll('receipt').length===1&&params.get('receipt')!.length<=40000?publicReceiptHref(params.get('receipt')!):null;}catch{return null;}}
export function initialLedgerReceipt(link:string):LedgerReceipt|null{
 const selection=readPublicLedgerSelection(link);if(!selection)return null;const source=receiptLedgerSource(link);
 if(selectedReceipt?.key===selection.key&&(!source||selectedReceipt.source===source))return selectedReceipt.receipt;
 if(!source)return null;try{const receipt=initialReceiptSnapshot(source)??readReceiptLink(source);if(receipt.source+':'+receipt.id!==selection.key)return null;selectionEpoch++;selectedReceipt={key:selection.key,source,receipt};return receipt;}catch{return null;}
}
export async function readLedgerReceiptSelection(link:string):Promise<LedgerReceipt|null>{
 const held=initialLedgerReceipt(link);if(held)return held;const selection=readPublicLedgerSelection(link),source=receiptLedgerSource(link),digest=source&&receiptSnapshotDigest(source);if(!selection||!digest)return null;
 const epoch=++selectionEpoch,receipt=await readReceiptSnapshot(digest);if(receipt.source+':'+receipt.id!==selection.key)throw Error('RECEIPT_SELECTION_MISMATCH');if(selectionEpoch===epoch)selectedReceipt={key:selection.key,source,receipt};return receipt;
}
