import type {OpenIdentity} from './native-identity';
type SourceFile=Readonly<{id:string;role:string;name:string;mime:string;size:number;sha256:string;bytes:import('../../native/receiz/packages/receiz-sdk/src/exactByteBlocks').ExactByteBlockReference}>;

/** The caller selects the descriptor from an already admitted composer. Only
 * the bound active owner can resolve its encrypted primary, including offline. */
export async function readComposerFileBytes(identity:OpenIdentity,primary:SourceFile,protectedOriginal:{profileIdentity:string;file:SourceFile}|undefined,assertCurrent:()=>void,resource?:Blob){
 assertCurrent();
 if(protectedOriginal&&protectedOriginal.file!==primary)throw Error('ORIGINAL_FILE_SOURCE_MISMATCH');
 let payload:Blob|undefined;
 if(protectedOriginal){
  if(protectedOriginal.profileIdentity!==identity.walletReceivingAddress?.()||!identity.binding?.artifactSha256)throw Error('ORIGINAL_FILE_OWNER_REQUIRED');
  const [{readExactByteBlocks},{composerOriginalCustody}]=await Promise.all([import('../../native/receiz/packages/receiz-sdk/src/exactByteBlocks'),import('./composer-original-custody')]);assertCurrent();
  const custody=composerOriginalCustody(identity.binding,assertCurrent),parts:Blob[]=[];
  for await(const bytes of readExactByteBlocks(primary.bytes,custody.resolveProtectedBlock,{component:'saved composer Original',maxContentBytes:primary.size,maxBlockReads:131072})){assertCurrent();parts.push(new Blob([bytes.slice().buffer as ArrayBuffer]));}
  payload=new Blob(parts,{type:primary.mime});
 }else payload=resource;
 if(!payload||payload.size!==primary.size)throw Error('ORIGINAL_FILE_SOURCE_UNAVAILABLE');
 const bytes=new Uint8Array(await payload.arrayBuffer());assertCurrent();
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(value=>value.toString(16).padStart(2,'0')).join('');assertCurrent();
 if(digest!==primary.sha256)throw Error('ORIGINAL_FILE_SOURCE_MISMATCH');
 return bytes;
}
