/** Shared bounded byte delivery for prepared public display documents. This is
 * compression, not a proof reader or a financial admission boundary. */
export async function decodePublicDocumentGzip(value:unknown,limits:{raw:number;gzip:number}):Promise<Uint8Array>{
 const packet=value as {gzipB64u?:unknown;bytes?:unknown},size=packet?.bytes,text=packet?.gzipB64u;
 if(typeof text!=='string'||!text.length||text.length>Math.ceil(limits.gzip*4/3)||!/^[A-Za-z0-9_-]+$/.test(text)||!Number.isSafeInteger(size)||Number(size)<1||Number(size)>limits.raw)throw Error('PUBLIC_DOCUMENT_CAPACITY');
 const tail='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(text.at(-1)!),remainder=text.length%4;
 if(remainder===1||remainder===2&&(tail&15)!==0||remainder===3&&(tail&3)!==0)throw Error('PUBLIC_DOCUMENT_INVALID');
 const native=(Uint8Array as Uint8ArrayConstructor&{fromBase64?:(text:string,options:{alphabet:'base64url'})=>Uint8Array<ArrayBuffer>}).fromBase64;
 let compressed:Uint8Array<ArrayBuffer>;
 if(native)compressed=native(text,{alphabet:'base64url'});
 else{
  const binary=atob(text.replaceAll('-','+').replaceAll('_','/'));compressed=new Uint8Array(binary.length);
  for(let index=0;index<binary.length;index++)compressed[index]=binary.charCodeAt(index);
 }
 if(compressed.length>limits.gzip)throw Error('PUBLIC_DOCUMENT_CAPACITY');
 let bytes:Uint8Array;
 if(typeof DecompressionStream==='undefined'){
  const {gunzipSync}=await import('fflate');bytes=gunzipSync(compressed,{out:new Uint8Array(Number(size)+1)});
 }else{
  // Feed the existing bounded bytes directly. A Blob would copy the
  // complete packet before delivering those same bytes to the decoder.
  let cursor=0;
  const stream=new ReadableStream<Uint8Array<ArrayBuffer>>({pull(controller){
   const end=Math.min(cursor+65536,compressed.length);
   controller.enqueue(compressed.subarray(cursor,end));cursor=end;
   if(end===compressed.length)controller.close();
  }});
  const reader=stream.pipeThrough(new DecompressionStream('gzip')).getReader();
  bytes=new Uint8Array(Number(size));let offset=0;
  try{for(;;){const part=await reader.read();if(part.done)break;if(offset+part.value.length>bytes.length)throw Error('PUBLIC_DOCUMENT_CAPACITY');bytes.set(part.value,offset);offset+=part.value.length;}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  if(offset!==bytes.length)throw Error('PUBLIC_DOCUMENT_INVALID');
 }
 if(bytes.length!==size)throw Error('PUBLIC_DOCUMENT_INVALID');return bytes;
}
