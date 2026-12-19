import {createHash} from 'node:crypto';
import {membershipLists,maxPatchBytes} from '../src/receiz/public-membership-wire.js';

type Patch={base:string;digest:string;bytes:Uint8Array};
// One bounded representation per cached response. Neither the old collection
// nor a chain of earlier representations is held by this association.
const patches=new WeakMap<Uint8Array,Patch|null>();
export function membershipPatch(base:string,previous:{bytes:Uint8Array;etag:string|null}|undefined,bytes:Uint8Array):Patch|null{
 if(bytes.length<4096)return null;
 const saved=patches.get(bytes);
 if(saved!==undefined)return saved?.base===base?saved:null;
 if(!previous||previous.bytes===bytes)return null;
 if(previous.etag!==base){
  // A second viewer can arrive after the server has advanced. Reuse only
  // the identical result. No earlier full response is held for that viewer.
  const last=patches.get(previous.bytes);
  if(last?.base!==base||last.digest!==createHash('sha256').update(bytes).digest('hex'))return null;
  patches.set(bytes,last);
  return last;
 }
 patches.set(bytes,null);
 const prior=JSON.parse(new TextDecoder().decode(previous.bytes)).transport;
 const next=JSON.parse(new TextDecoder().decode(bytes));
 for(const key of membershipLists){
  const current=next.transport[key],before=prior[key];
  if(current===undefined)continue;
  if(!Array.isArray(current)||current.some(row=>!row||typeof row!=='object'))return null;
  if(!Array.isArray(before))continue;
  // Identity, ordering, visibility and media can all change under one ID.
  // Copy only byte-identical public rows. Never expose an old row in a patch.
  const positions=new Map<string,number>();
  for(let i=0;i<before.length;i++)positions.set(JSON.stringify(before[i]),i);
  for(let i=0;i<current.length;i++){
   const text=JSON.stringify(current[i]),index=positions.get(text);
   if(index===undefined)continue;
   current[i]=index;positions.delete(text);
  }
 }
 const compact=new TextEncoder().encode(JSON.stringify(next));
 if(compact.length>=bytes.length/2||compact.length>maxPatchBytes)return null;
 const patch={base,digest:createHash('sha256').update(bytes).digest('hex'),bytes:compact};
 patches.set(bytes,patch);
 return patch;
}
