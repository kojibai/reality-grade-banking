import {safeImportedSourceUrl} from '../src/receiz/imported-source-url';

const limit=32*1024*1024;
const pending=new Map<string,Promise<Buffer>>();
async function prepare(source:string,digest:string){
 // Overlap cold renderer startup with the single public media read.
 const renderer=import('./render-card');
 void renderer.catch(()=>{});
 const response=await fetch(source,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});
 const headers=response.headers,policy=headers.get('cache-control')??'';
 const mime=headers.get('content-type')?.split(';')[0],size=Number(headers.get('content-length'));
 if(response.status!==200||!response.body||response.redirected||headers.get('x-receiz-source-sha256')!==digest||
    !/\bpublic\b/i.test(policy)||!/\bimmutable\b/i.test(policy)||/\b(?:private|no-store)\b/i.test(policy)||
    !mime||!['image/jpeg','image/png','image/webp','image/avif','application/pdf'].includes(mime)||
    !Number.isSafeInteger(size)||size<1||size>limit){
  await response.body?.cancel();
  throw Error('Unsupported public card');
 }
 const bytes=Buffer.allocUnsafe(size),reader=response.body.getReader();
 let offset=0;
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  if(offset+value.length>size){await reader.cancel();throw Error('Oversized card');}
  bytes.set(value,offset);offset+=value.length;
 }
 if(offset!==size)throw Error('Incomplete card');
 const image=await (await renderer).renderCard(bytes,mime==='application/pdf');
 if(!image||image.length>1024*1024)throw Error('Use existing display role');
 return image;
}

export async function serveCard(url:URL,head:boolean){
 const miss=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const query=new URLSearchParams(url.search);
 query.delete('card');
 if(url.search!=='?card=1&'+query.toString())return miss();
 const source=safeImportedSourceUrl('/api/profile/showcase/imported-source?'+query,'media');
 if(!source)return miss();
 const reference=JSON.parse(query.get('reference')!);
 if(reference.byteLength>limit)return miss();
 try{
  // Coalesce simultaneous cold requests. Excess work takes the ordinary
  // reader path immediately. Never retain input buffers across requests.
  let work=pending.get(source);
  if(!work){
   if(pending.size>=3)return miss();
   work=prepare(source,reference.artifactSha256).finally(()=>pending.delete(source));
   pending.set(source,work);
  }
  const image=await work;
  return new Response(head?null:new Uint8Array(image),{headers:{
   'Content-Type':'image/webp','Content-Length':String(image.length),'X-Content-Type-Options':'nosniff',
   'Cache-Control':'public, max-age=31536000, s-maxage=31536000, immutable',
   'X-Receiz-Source-Sha256':reference.artifactSha256
  }});
 }catch{return miss();}
}
