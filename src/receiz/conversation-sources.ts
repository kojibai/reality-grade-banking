import {Inflate} from 'fflate';

const bad=():never=>{throw Error('invalid_chat_export')};
const cap=512*1024*1024;

// Split exports as they arrive. A large history never needs to fit in a
// single string. Keep every conversation's source fields, including branches.
function reader(enqueue:(record:string)=>void){
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let state='start',depth=0,quoted=false,escape=false,carry='';
 return (part:Uint8Array,final:boolean)=>{
  const text=decoder.decode(part,{stream:!final});
  let start=depth?0:-1;
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(depth){
    if(quoted){
     if(escape)escape=false;
     else if(c==='\\')escape=true;
     else if(c==='"')quoted=false;
    }else if(c==='"')quoted=true;
    else if(c==='{')depth++;
    else if(c==='}'&&--depth===0){
     enqueue(carry+text.slice(start,i+1));carry='';state='after';
    }
   }else if(/\s/.test(c))continue;
   else if(state==='start'&&c==='[')state='first';
   else if((state==='first'||state==='next')&&c==='{'){start=i;depth=1}
   else if(state==='after'&&c===',')state='next';
   else if((state==='after'||state==='first')&&c===']')state='end';
   else bad();
  }
  if(depth)carry+=text.slice(start);
  if(carry.length>8000000)throw Error('chat_capacity');
  if(final&&state!=='end')bad();
 };
}

const crcTable=Uint32Array.from({length:256},(_,i)=>{let v=i;for(let n=0;n<8;n++)v=v&1?0xedb88320^(v>>>1):v>>>1;return v});
const decode=(bytes:Uint8Array)=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
async function bytes(file:Blob,start:number,end:number){return new Uint8Array(await file.slice(start,end).arrayBuffer())}
const view=(b:Uint8Array)=>new DataView(b.buffer,b.byteOffset,b.byteLength);
// Follow the ZIP directory so even a huge skipped attachment never gets
// buffered. Check the local header and CRC before admitting the new index.
async function documents(file:Blob){
 if(!file.size)bad();
 const magic=await bytes(file,0,4);
 if(magic[0]!==80||magic[1]!==75)return [{file,method:0,size:file.size,crc:null}];
 const tail=await bytes(file,Math.max(0,file.size-65557),file.size),end=view(tail);
 let pos=tail.length-22;
 while(pos>=0&&(end.getUint32(pos,true)!==0x06054b50||pos+22+end.getUint16(pos+20,true)!==tail.length))pos--;
 if(pos<0||end.getUint32(pos+4,true)!==0)return bad();
 const count=end.getUint16(pos+10,true),start=end.getUint32(pos+16,true),size=end.getUint32(pos+12,true);
 if(count===65535||size>16*1024*1024||start+size!==file.size-tail.length+pos||end.getUint16(pos+8,true)!==count)return bad();
 const directory=await bytes(file,start,start+size),d=view(directory),docs=[],names=new Set<string>();
 let at=0,total=0;
 for(let i=0;i<count;i++){
  if(d.getUint32(at,true)!==0x02014b50)return bad();
  const width=d.getUint16(at+28,true),offset=d.getUint32(at+42,true),compressed=d.getUint32(at+20,true),length=d.getUint32(at+24,true);
  const name=decode(directory.subarray(at+46,at+46+width)),flags=d.getUint16(at+8,true),method=d.getUint16(at+10,true),crc=d.getUint32(at+16,true);
  at+=46+width+d.getUint16(at+30,true)+d.getUint16(at+32,true);
  if(!/(^|\/)conversations(?:[-_]\d+)?\.json$/i.test(name))continue;
  if((total+=length)>cap||docs.length>=512)throw Error('chat_capacity');
  if(flags&1||![0,8].includes(method)||names.has(name)||name.split('/').includes('..'))return bad();
  names.add(name);
  const header=await bytes(file,offset,offset+30+width),h=view(header);
  const data=offset+30+width+h.getUint16(28,true);
  if(h.getUint32(0,true)!==0x04034b50||h.getUint16(8,true)!==method||h.getUint16(6,true)!==flags||h.getUint16(26,true)!==width||decode(header.subarray(30))!==name||data+compressed>start)return bad();
  docs.push({file:file.slice(data,data+compressed),size:length,method,crc});
 }
 if(!docs.length||at!==size)return bad();
 return docs;
}

export async function* conversationSources(input:Blob,signal:AbortSignal){
 for(const doc of await documents(input)){
  if(doc.size>cap)throw Error('chat_capacity');
  let produced=0,crc=0xffffffff,done=false;
  const queue:string[]=[];
  const consume=reader(record=>queue.push(record));
  function feed(chunk:Uint8Array,final:boolean){
   if((produced+=chunk.length)>doc.size)bad();
   if(doc.crc!==null)for(const byte of chunk)crc=crcTable[(crc^byte)&255]^(crc>>>8);
   consume(chunk,final);done=final;
  }
  const inflater=doc.method===8?new Inflate(feed):null;
  for(let pos=0;pos<doc.file.size;){
   signal.throwIfAborted();
   const data=await bytes(doc.file,pos,pos+131072);
   if(!data.length)bad();
   pos+=data.length;
   const chunk=inflater?4096:131072;
   for(let i=0;i<data.length;i+=chunk){
    const part=data.subarray(i,i+chunk),final=pos===doc.file.size&&i+chunk>=data.length;
    if(inflater)inflater.push(part,final);else feed(part,final);
    for(const record of queue.splice(0)){signal.throwIfAborted();yield record}
   }
  }
  if(!done||produced!==doc.size||doc.crc!==null&&((crc^0xffffffff)>>>0)!==doc.crc)bad();
 }
}
