import {insertPngTextChunks,readPngTextChunks} from '../../../native/receiz/app/utils/pngChunks';
import {drawVaultArtwork,vaultPublicUrl} from './artwork';
import {readVaultCarrier,type VaultCarrier} from './carrier';
import {vaultCanonical,vaultDigest} from './encoding';
import type {VaultPublicRecord} from './public-record';

const PRIVATE='receiz.bank.vault.private.v1',NOTE_PRIVATE='receiz.bank.note-vault.private.v1',PUBLIC='receiz.bank.vault.public.v1',MAX=48*1024*1024;
const json=(value:unknown)=>new TextEncoder().encode(vaultCanonical(value));
type VerifiedPublic={record:VaultPublicRecord;recordSha256:string;vaultId:string;name:string;ownerReceizId:string;holdings:readonly unknown[];sealedAtKaiUPulse:string};
type ImageInput={bytes:Uint8Array;filename:string;mimeType:'image/png'};
export type VaultImagePorts={
 sealPrivate?(prepare:(micro:string)=>Promise<ImageInput>):Promise<{artifactBytes:Uint8Array}>;
 render(svg:string):Promise<Uint8Array>;seal(input:ImageInput):Promise<{artifactBytes:Uint8Array}>;verify(bytes:Uint8Array):Promise<boolean>};

/** This reader admits the standard outer seal and closed carrier only. It
 * deliberately grants no custody: callers must independently admit every
 * enclosed native source before displaying holdings or opening authority. */
export async function openVaultImage(input:Uint8Array,verify:(bytes:Uint8Array)=>Promise<boolean>):Promise<{kind:'private'|'note-private';value:VaultCarrier}|{kind:'public';value:unknown}>{
 const bytes=new Uint8Array(input);if(!bytes.length||bytes.length>MAX)throw Error('VAULT_IMAGE_CAPACITY');
 if(!await verify(bytes))throw Error('VAULT_IMAGE_SEAL_INVALID');
 const chunks=readPngTextChunks(bytes,{maxCompressedBytes:MAX,maxTextBytes:MAX}).filter(v=>v.keyword===PRIVATE||v.keyword===NOTE_PRIVATE||v.keyword===PUBLIC);
 if(chunks.length!==1||new TextEncoder().encode(chunks[0].text).length>MAX)throw Error('VAULT_IMAGE_FORMAT_INVALID');
 const value=JSON.parse(chunks[0].text);
 return chunks[0].keyword===PUBLIC?{kind:'public',value}:{kind:chunks[0].keyword===NOTE_PRIVATE?'note-private':'private',value:readVaultCarrier(value)};
}
/** Routing hint only. Opening still verifies the enclosing seal and complete
 * carried sources. An untrusted marker never supplies ownership or value. */
export function isNoteVaultImage(bytes:Uint8Array):boolean{
 if(!bytes.length||bytes.length>MAX)return false;
 try{const chunks=readPngTextChunks(bytes,{maxCompressedBytes:MAX,maxTextBytes:MAX}).filter(v=>v.keyword===PRIVATE||v.keyword===NOTE_PRIVATE||v.keyword===PUBLIC);return chunks.length===1&&chunks[0].keyword===NOTE_PRIVATE;}catch{return false;}
}
async function seal(art:string|((micro:string)=>string),keyword:string,value:unknown,filename:string,ports:VaultImagePorts){
 const captured=vaultCanonical(value);
 let svg='';
 async function prepare(drawing:string):Promise<ImageInput>{
  svg=drawing;
  const png=await ports.render(svg);
  const bytes=insertPngTextChunks(png,[{keyword,text:captured}]);
  if(bytes.length>MAX)throw Error('VAULT_IMAGE_CAPACITY');
  return {bytes,filename,mimeType:'image/png'};
 }
 const result=typeof art==='string'?await ports.seal(await prepare(art)):
   await ports.sealPrivate!(micro=>prepare(art(micro)));
 const bytes=new Uint8Array(result.artifactBytes);
 const opened=await openVaultImage(bytes,ports.verify);
 if(opened.kind!==(keyword===PRIVATE?'private':keyword===NOTE_PRIVATE?'note-private':'public')||vaultCanonical(opened.value)!==captured)throw Error('VAULT_IMAGE_SOURCE_CHANGED');
 return{bytes,filename,mimeType:'image/png' as const,digest:await vaultDigest(bytes),svg};
}
type PrivateDetails={name:string;kaiUPulse?:string;holdings:number};
async function exportPrivate(value:VaultCarrier,details:PrivateDetails,ports:VaultImagePorts,keyword:string){
 const carrier=readVaultCarrier(structuredClone(value)),id=carrier.header.id;
 const sourceDigest=await vaultDigest(json(carrier));
 const draw=(kaiUPulse:string)=>drawVaultArtwork({vaultId:id,name:details.name,ownerReceizId:carrier.header.owner.receizId,sourceDigest,kaiUPulse,kind:'private',protection:carrier.schema==='bank.vault.encrypted.v1'?'passkey':'image',publicUrl:vaultPublicUrl(id),holdings:details.holdings});
 if(!ports.sealPrivate&&!details.kaiUPulse)throw Error('VAULT_PRIVATE_KAI_REQUIRED');
 return seal(ports.sealPrivate?draw:draw(details.kaiUPulse!),keyword,carrier,`vault-${id}.private.png`,ports);
}
export const exportVaultPrivateImage=(value:VaultCarrier,details:PrivateDetails,ports:VaultImagePorts)=>exportPrivate(value,details,ports,PRIVATE);
export const exportNoteVaultPrivateImage=(value:VaultCarrier,details:PrivateDetails,ports:VaultImagePorts)=>exportPrivate(value,details,ports,NOTE_PRIVATE);
export async function exportVaultPublicImage(input:unknown,inspect:(value:unknown)=>Promise<VerifiedPublic>,ports:VaultImagePorts){
 const verified=await inspect(structuredClone(input));
 const svg=drawVaultArtwork({vaultId:verified.vaultId,name:verified.name,ownerReceizId:verified.ownerReceizId,sourceDigest:verified.recordSha256,kaiUPulse:verified.sealedAtKaiUPulse,kind:'public',publicUrl:vaultPublicUrl(verified.vaultId,verified.recordSha256),holdings:verified.holdings.length});
 const result=await seal(svg,PUBLIC,verified.record,`vault-${verified.vaultId}.public.png`,ports);
 const reopened=await openVaultImage(result.bytes,ports.verify);if(reopened.kind!=='public')throw Error('VAULT_IMAGE_SOURCE_CHANGED');
 const checked=await inspect(reopened.value);if(checked.recordSha256!==verified.recordSha256)throw Error('VAULT_IMAGE_SOURCE_CHANGED');
 return{...result,publicUrl:vaultPublicUrl(verified.vaultId,verified.recordSha256)};
}
export async function rasterizeVaultArtwork(svg:string):Promise<Uint8Array>{
 const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
 try{
  const image=new Image();image.decoding='async';
  await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(Error('VAULT_IMAGE_RENDER_FAILED'));image.src=url;});
  const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1000;
  const context=canvas.getContext('2d');if(!context)throw Error('VAULT_IMAGE_RENDER_FAILED');context.drawImage(image,0,0);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('VAULT_IMAGE_RENDER_FAILED')),'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
 }finally{URL.revokeObjectURL(url);}
}
