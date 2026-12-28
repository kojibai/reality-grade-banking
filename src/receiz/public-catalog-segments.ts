import {decodePublicDocumentGzip} from './public-document-gzip.ts';
import {
 appendReceizCompositeMerkleLeaf,createEmptyReceizCompositeMerkleState,
 digestReceizCompositeCanonical,receizCompositeFibonacciDistancesUpTo,
} from '../../node_modules/@receiz/sdk/dist/compositeProofKernel.js';
import type {PublicMarketCatalog} from './public-market';

type Packet={gzipB64u:string;bytes:number};
export type CatalogPacket=Packet&{segments?:Packet[];root?:string;itemCount?:number};
const invalid=():never=>{throw Error('PUBLIC_CATALOG_SEGMENT_INVALID');};
// Display integrity only. The selected Source and its Kai coordinate still
// own the catalog. Never promote this transport root to a proof or a head.
const leaf=(packet:Packet)=>digestReceizCompositeCanonical([packet.bytes,packet.gzipB64u]);
const first=(packet:Packet)=>appendReceizCompositeMerkleLeaf(createEmptyReceizCompositeMerkleState(),leaf(packet));
// Use the existing 512-row material window. Grow from the opening window
// along the SDK Fibonacci distances, then repeat bounded groups.
function* ranges(count:number){
 const distances=receizCompositeFibonacciDistancesUpTo(16);
 let start=0;
 while(start<count){
  const base=start;
  for(const distance of distances){
   const end=Math.min(count,base+distance*512);
   yield {start,end};start=end;
   if(start===count)return;
  }
 }
}
// A display document still materializes its complete selected collection.
// Bound the total expansion as well as each independent gzip stream, both
// before publication and before decoding an untrusted saved document.
function checkDelivery(header:Packet,segments:Packet[]){
 let encoded=0,decoded=0;
 const check=(packet:Packet)=>{
  if(typeof packet?.gzipB64u!=='string'||!Number.isSafeInteger(packet.bytes)||packet.bytes<1||packet.bytes>32*1024*1024||
     (encoded+=packet.gzipB64u.length)>32*1024*1024||(decoded+=packet.bytes)>64*1024*1024)invalid();
 };
 check(header);for(const part of segments)check(part);
}
export function packCatalogSegments(catalog:PublicMarketCatalog,compress:(value:unknown)=>Packet):CatalogPacket{
 const {items,...metadata}=catalog,header=compress(metadata),segments:Packet[]=[];
 let state=first(header);
 for(const {start,end} of ranges(items.length)){
  const part=compress(items.slice(start,end));
  state=appendReceizCompositeMerkleLeaf(state,leaf(part));segments.push(part);
 }
 checkDelivery(header,segments);
 return {...header,segments,root:state.root,itemCount:items.length};
}
export async function openCatalogPacket(input:CatalogPacket):Promise<PublicMarketCatalog>{
 const decoder=new TextDecoder('utf-8',{fatal:true});
 const read=async(packet:Packet)=>JSON.parse(decoder.decode(await decodePublicDocumentGzip(packet,{raw:32*1024*1024,gzip:8*1024*1024})));
 if(input.segments===undefined&&input.root===undefined&&input.itemCount===undefined)return read(input);
 const {itemCount,segments,root}=input;
 if(!Array.isArray(segments)||!segments.length||!Number.isSafeInteger(itemCount)||!itemCount||itemCount<1||
    typeof root!=='string'||!/^[a-f0-9]{64}$/.test(root))return invalid();
 checkDelivery(input,segments);
 const metadata=await read(input);
 if(!metadata||metadata.complete!==true||Object.hasOwn(metadata,'items'))return invalid();
 let state=first(input),ordinal=0;
 const items:PublicMarketCatalog['items'][number][]=[];
 for(const {start,end} of ranges(itemCount)){
  const part=segments[ordinal++];if(!part)return invalid();
  const rows=await read(part);
  if(!Array.isArray(rows)||rows.length!==end-start)return invalid();
  state=appendReceizCompositeMerkleLeaf(state,leaf(part));
  items.push(...rows);
 }
 if(ordinal!==segments.length||state.root!==root)return invalid();
 return {...metadata,items};
}
