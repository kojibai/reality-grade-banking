import {getCache, waitUntil} from '@vercel/functions';
import {createHash} from 'node:crypto';
import {decodePreparedAssetFrame, type AssetFirstFrame} from './prepared-asset-frame.js';

type Saved = {selection:string;frameBuild:string;document:AssetFirstFrame};
const digest=(body:string)=>createHash('sha256').update(body).digest('hex');

// The existing Receiz reader alone selects a frame. This store holds only
// anonymous delivery bytes and a transport checksum, never a negative result.
export async function openAssetDelivery(id:string,build:string){
 const cache=getCache({namespace:'bank-asset-v1'});
 const key=digest(JSON.stringify([build,id]));
 let held:Saved|undefined;
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const value=await Promise.race([
   cache.get(key),
   new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),30);}),
  ]);
  if(typeof value==='string'&&value.length<=262144&&digest(value.slice(64))===value.slice(0,64)){
   const {selection,frameBuild,document}=JSON.parse(value.slice(64));
   if(typeof selection==='string'&&typeof frameBuild==='string'&&/^[a-f0-9]{64}$/.test(selection)&&/^[a-f0-9]{64}$/.test(frameBuild)){
    held={selection,frameBuild,document:decodePreparedAssetFrame(document,id)};
   }
  }
 }catch{ /* Use the usual complete read on a miss or damaged transfer. */ }
 finally{clearTimeout(timer);}
 return {held,save(value:Saved){
  try{
   const body=JSON.stringify(value);
   if(Buffer.byteLength(body)+64<=262144){
    waitUntil(cache.set(key,digest(body)+body,{ttl:86400,name:'Public Original'}).catch(()=>{}));
   }
  }catch{ /* Delivery retention cannot block this response. */ }
 }};
}
