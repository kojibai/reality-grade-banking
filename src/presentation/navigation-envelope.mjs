import {gunzipSync} from 'fflate';
export const COMPACT_NAVIGATION_ENVELOPE_FORMAT='bank.presentation-envelope.v2';
const FORMAT='bank.presentation-envelope.v1',MAX_BYTES=64*1024*1024,MAX_TOKENS=8*1024*1024;
export const sharedExampleMarkup=values=>values===null?'':`<template data-shared-example-views>${JSON.stringify(values).replaceAll('&','&amp;').replaceAll('<','&lt;')}</template>`;
export function navigationArrays(navigation,examples){const rows=[];for(const page of [...Object.values(navigation.pages??{}),navigation.bank??{}])for(const key of ['head','content'])if(Array.isArray(page?.[key]))rows.push(page[key]);for(const value of Object.values(navigation.bank?.css??{}))if(Array.isArray(value))rows.push(value);for(const example of examples??[])if(Array.isArray(example?.html))rows.push(example.html);return rows;}
// Five HTML-safe characters carry four gzip bytes. The final word is
// zero-padded, and its original byte length travels with the envelope.
const alphabet='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?_,~()[]{}@%$#';
const digits=new Int8Array(128).fill(-1);
for(let i=0;i<alphabet.length;i++)digits[alphabet.charCodeAt(i)]=i;

export function encodeNavigationBytes(bytes){
 let encoded='';
 for(let i=0;i<bytes.length;i+=4){
  let word=((bytes[i]*256+(bytes[i+1]??0))*256+(bytes[i+2]??0))*256+(bytes[i+3]??0);
  let group='';
  for(let j=0;j<5;j++){
   group=alphabet[word%85]+group;
   word=Math.floor(word/85);
  }
  encoded+=group;
 }
 return encoded;
}

function decodeNavigationBytes(encoded,length,fail){
 if(!Number.isSafeInteger(length)||length<18||length>MAX_BYTES||encoded.length!==Math.ceil(length/4)*5)return fail();
 const bytes=new Uint8Array(length);
 for(let i=0,offset=0;i<encoded.length;i+=5,offset+=4){
  let word=0;
  for(let j=0;j<5;j++){
   const digit=digits[encoded.charCodeAt(i+j)];
   if(!(digit>=0))return fail();
   word=word*85+digit;
  }
  if(word>0xffffffff)return fail();
  for(let j=3;j>=0;j--){
   const byte=word&255;
   if(offset+j<length)bytes[offset+j]=byte;
   else if(byte!==0)return fail();
   word>>>=8;
  }
 }
 return bytes;
}

/** Presentation transport only. All literal bytes and the existing lazy reader
 * survive. This envelope never verifies or authorizes a sealed proof object. */
export function decodeNavigationEnvelope(input){
 const value=typeof input==='string'?JSON.parse(input):input;
 const compact=value?.format===COMPACT_NAVIGATION_ENVELOPE_FORMAT;
 if(!compact&&value?.format!==FORMAT)return {navigation:value,shared:''};
 const fail=()=>{throw Error('NAVIGATION_ENVELOPE_INVALID');};
 if(!Number.isSafeInteger(value.decodedBytes)||value.decodedBytes<1||value.decodedBytes>MAX_BYTES||typeof value.data!=='string'||!value.data||value.data.length>MAX_BYTES)return fail();
 if(!compact&&!/^[A-Za-z0-9_-]+$/.test(value.data))return fail();
 const bytes=compact
  ?decodeNavigationBytes(value.data,value.compressedBytes,fail)
  :Uint8Array.from(atob(value.data.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 if(bytes.length<18||bytes[0]!==31||bytes[1]!==139||new DataView(bytes.buffer).getUint32(bytes.length-4,true)!==value.decodedBytes)return fail();
 const decoded=gunzipSync(bytes,{out:new Uint8Array(value.decodedBytes)});if(decoded.length!==value.decodedBytes)return fail();
 const packet=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decoded)),{navigation,sharedExamples,dictionary,flatTokens}=packet;
 if(!navigation||typeof navigation!=='object'||Array.isArray(navigation)||!Array.isArray(dictionary)||dictionary.length>65536||!Number.isSafeInteger(flatTokens)||flatTokens<0||flatTokens>MAX_TOKENS||sharedExamples!==null&&!Array.isArray(sharedExamples))return fail();
 const token=(part,index)=>typeof part==='string'||Number.isSafeInteger(part)&&(part>=0||-part-1<index&&part<0);
 for(let i=0;i<dictionary.length;i++)if(!Array.isArray(dictionary[i])||dictionary[i].length!==2||!dictionary[i].every(part=>token(part,i)))return fail();
 let total=0;
 for(const row of navigationArrays(navigation,sharedExamples)){const restored=[],stack=[...row].reverse();while(stack.length){const part=stack.pop();if(!token(part,dictionary.length))return fail();if(typeof part==='number'&&part<0){const pair=dictionary[-part-1];stack.push(pair[1],pair[0]);}else{if(++total>flatTokens)return fail();restored.push(part);}}row.length=0;for(const part of restored)row.push(part);}
 if(total!==flatTokens)return fail();return {navigation,shared:sharedExampleMarkup(sharedExamples)};
}
