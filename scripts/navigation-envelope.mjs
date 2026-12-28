import {constants,gzipSync} from 'node:zlib';
import {decodeNavigationEnvelope as decodeLegacyEnvelope,navigationArrays,sharedExampleMarkup} from '../src/presentation/navigation-envelope.mjs';
import {COMPACT_NAVIGATION_ENVELOPE_FORMAT,decodeCompactNavigationEnvelope,encodeNavigationBytes} from '../src/presentation/navigation-compact-text.mjs';
export {sharedExampleMarkup};
export function decodeNavigationEnvelope(input){
 const value=typeof input==='string'?JSON.parse(input):input;
 return value?.format===COMPACT_NAVIGATION_ENVELOPE_FORMAT?decodeCompactNavigationEnvelope(value):decodeLegacyEnvelope(value);
}
const decodeText=value=>value.replaceAll('&quot;','"').replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&amp;','&');
/** Lossless grammar over presentation references, beneath existing source and
 * custody. Literal strings and unknown fields are never normalized or dropped. */
// Long receipt links contain repeated URLs and field names. Base64 shifts
// repeated bytes out of alignment. Carry their exact binary strings inside
// the gzip packet, without parsing, shortening or regenerating any receipt.
function packLedgerLinks(content){
 if(!Array.isArray(content)||content.some(v=>typeof v==='string'&&v.includes('\0')))return false;
 let packed=false;
 for(const [i,value] of content.entries()){
  if(typeof value!=='string')continue;
  content[i]=value.replace(/(href="\/receipt\/#r=)([\w-]{512,32000})"/g,(match,prefix,encoded)=>{
   const bytes=Buffer.from(encoded,'base64url');
   if(bytes.includes(0)||bytes.toString('base64url')!==encoded)return match;
   packed=true;
   return prefix+'\0'+bytes.toString('latin1')+'\0"';
  });
 }
 return packed;
}
function packNavigationReferences(input,examples,literalCost,packReceipts,minUses=16){
 const navigation=structuredClone(input),sharedExamples=structuredClone(examples);
 const ledgerLinks=packReceipts&&packLedgerLinks(navigation.pages?.['/ledger/']?.content);
 const arrays=navigationArrays(navigation,sharedExamples),flatTokens=arrays.reduce((sum,row)=>sum+row.length,0),dictionary=[],known=new Map(),key=(a,b)=>JSON.stringify([a,b]);
 for(const row of arrays)if(!row.every(part=>typeof part==='string'||Number.isSafeInteger(part)&&part>=0))throw Error('NAVIGATION_REFERENCE_INVALID');
 for(let pass=0;pass<14;pass++){
  const counts=new Map();for(const row of arrays)for(let i=0;i+1<row.length;i++){const pair=key(row[i],row[i+1]);counts.set(pair,(counts.get(pair)??0)+1);}
  const candidates=new Set([...counts].filter(([pair,count])=>count>=minUses&&pair.length*count>pair.length+20+count*(pair.includes('"')?literalCost:7)).map(([pair])=>pair));let changed=0;
  for(const row of arrays){const next=[];for(let i=0;i<row.length;){const pair=i+1<row.length?key(row[i],row[i+1]):'';if(candidates.has(pair)){let id=known.get(pair);if(id===undefined){id=-dictionary.length-1;dictionary.push([row[i],row[i+1]]);known.set(pair,id);}next.push(id);i+=2;changed++;}else next.push(row[i++]);}row.length=0;for(const part of next)row.push(part);}
  if(!changed)break;
 }

 return Buffer.from(JSON.stringify({navigation,sharedExamples,dictionary,flatTokens,ledgerLinks:ledgerLinks||undefined}));
}
function sharedExamples(shared){
 const match=shared.match(/^<template data-shared-example-views>([^<]*)<\/template>$/),examples=shared?JSON.parse(decodeText(match?.[1]??'null')):null;
 if(shared&&(!match||sharedExampleMarkup(examples)!==shared))throw Error('NAVIGATION_SHARED_TEMPLATE_INVALID');
 return examples;
}
function compactPacket(bytes,compressed){
 return {format:COMPACT_NAVIGATION_ENVELOPE_FORMAT,decodedBytes:bytes.length,compressedBytes:compressed.length,data:encodeNavigationBytes(compressed)};
}
// Only the final home document carries both the entire guide collection and
// inline Bank styles. Spend the extra compression effort once, at build time.
// The browser still gets the same v2 packet and uses the same gzip reader.
export async function homeNavigationScript(input,shared=''){
 const {gzipAsync}=await import('@gfx/zopfli');
 const bytes=packNavigationReferences(input,sharedExamples(shared),11,false,12);
 const compressed=await gzipAsync(bytes,{numiterations:2});
 return scriptTag(compactPacket(bytes,compressed));
}
export function encodeNavigationEnvelope(input,shared='',{preferSmaller=false,compactText=false,packReceipts=false}={}){
 const examples=sharedExamples(shared);
 const original=packNavigationReferences(input,examples,7,packReceipts),gzip={level:9,memLevel:5};
 let bytes=original,compressed=gzipSync(original,gzip);
 if(preferSmaller){
  // Repeated short text compresses well in place. Charge extra for
  // replacing a pair containing a literal, keeping numeric spans compact.
  // Only the static build compares sizes. Both use the same exact decoder.
  // Home carries the full guide collection. Include shorter repeated runs
  // in its existing size comparison without changing the reader or content.
  const selective=packNavigationReferences(input,examples,11,packReceipts,compactText?12:16);
  const filtered=gzipSync(original,{level:9,memLevel:6,strategy:constants.Z_FILTERED});
  const selectiveCompressed=gzipSync(selective,gzip);
  if(filtered.length<compressed.length)compressed=filtered;
  if(selectiveCompressed.length<compressed.length){bytes=selective;compressed=selectiveCompressed;}
 }
 if(compactText)return compactPacket(bytes,compressed);
 return {format:'bank.presentation-envelope.v1',decodedBytes:bytes.length,data:compressed.toString('base64url')};
}
function scriptTag(packet){return `<script id="receiz-navigation" type="application/json">${JSON.stringify(packet)}</script>`;}
export function navigationScript(navigation,shared='',options){return scriptTag(encodeNavigationEnvelope(navigation,shared,options));}
