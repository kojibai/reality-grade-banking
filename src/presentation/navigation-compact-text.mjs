import {decodeNavigationEnvelope} from './navigation-envelope.mjs';

export const COMPACT_NAVIGATION_ENVELOPE_FORMAT='bank.presentation-envelope.v2';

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
 if(!Number.isSafeInteger(length)||length<18||encoded.length!==Math.ceil(length/4)*5)return fail();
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

export function decodeCompactNavigationEnvelope(input){
 const value=typeof input==='string'?JSON.parse(input):input;
 const fail=()=>{throw Error('NAVIGATION_ENVELOPE_INVALID');};
 if(value?.format!==COMPACT_NAVIGATION_ENVELOPE_FORMAT)return fail();
 return decodeNavigationEnvelope(value,({data,compressedBytes})=>decodeNavigationBytes(data,compressedBytes,fail));
}
