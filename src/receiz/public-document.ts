import {safeImportedSourceUrl} from "./imported-source-url.js";
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
export const PDF_READING_COPY='collection-reading-pdf';
/** Only the composer's explicit reading resource can open a download-only
 * offer. A cover, excerpt or missing file never grants the same role. */
export function pdfReadingResource(profile:Record<string,unknown>):string|null{
 const media=object(profile.media);
 if((profile.mediaKind??media.kind)!=='pdf'||media.gateAudioPlayback===true||!Array.isArray(profile.attachments))return null;
 const file=object(profile.attachments.find(value=>object(value).id===PDF_READING_COPY));
 if(object(profile.importedSource).protectedOriginal!==true||media.allowOriginalDownload!==true||media.originalDownloadMime!=='application/pdf'||
   file.role!=='appendix'||file.mime!=='application/pdf'||typeof file.size!=='number'||!Number.isSafeInteger(file.size)||file.size<1||
   typeof file.sha256Hex!=='string'||! /^[a-f0-9]{64}$/.test(file.sha256Hex)||file.sha256Hex===media.originalDownloadSha256Hex)return null;
 const url=safeImportedSourceUrl(file.src,'media');
 if(!url)return null;
 const params=new URL(url).searchParams;
 const reference=object(object(profile.importedSource).reference);
 return params.get('file')===PDF_READING_COPY&&JSON.parse(params.get('reference')!).artifactSha256===reference.artifactSha256?url:null;
}
// Public coordinates only, from Receiz's owner-approved reading pages.
const approvedPages={
  "imported-298009ad610d0c4ae7e5f526a415e5558334a081ce4250b66458cce2cd510a99": {
    "owner": "bjklock",
    "source": "86e45e89752702e9b1e59fb2b0d8e607b6c894942262347d118a4fee6ff8603b",
    "primary": "b6f0ade88a3acb6e16bf8bd36a2bc55e2ee2fd982b4ab5d384ea5c3c87118da3",
    "pages": "35b14f5f6ceed695446283c95668523b580a6f9eb0d41f9eb5faa2a9aef1480d",
    "cover": "079139f0d187bd49280cff7033537da6693a69ccb21e9a2b28b3dec6078c90db"
  }
} as const;
export const approvedCopy=(id:string)=>Object.hasOwn(approvedPages,id)?approvedPages[id as keyof typeof approvedPages]:null;
export const pageRoot='https://receiz.com/reading-pages/';

/** Existing public document role only. No arbitrary hosts or account authority. */
export function safePublicDocumentUrl(value:unknown,assetId:string):string|null{
 if(typeof value!=='string'||value.length>4096||/[\s\\\x00-\x1f\x7f]/.test(value)||! /^[a-zA-Z0-9_-]{1,128}$/.test(assetId))return null;
 try{const u=new URL(value,'https://receiz.com'),q=u.searchParams;if(u.origin!=='https://receiz.com'||u.username||u.password||u.hash)return null;
  if(u.pathname.startsWith('/reading-pages/')){
   const copy=approvedCopy(assetId);
   return copy&&value===pageRoot+copy.pages+'.pdf'?value:null;
  }
  const imported=safeImportedSourceUrl(value,'media');if(imported)return imported;
  if(u.pathname==='/api/profile/originals/media')return [...q.keys()].length===2&&q.getAll('receizId').length===1&&q.get('receizId')===assetId&&q.getAll('slot').length===1&&q.get('slot')==='preview'?u.href:null;
  if(/^\/api\/proof-material\/packages\/[a-f0-9]{64}\/artifact$/.test(u.pathname)&&!u.search)return u.href;
  if(u.pathname==='/api/storage/object'&&[...q.keys()].length===2&&q.getAll('bucket').length===1&&['receiz-profile-originals','receiz-profile-media'].includes(q.get('bucket')??'')&&q.getAll('path').length===1&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.pdf$/i.test(q.get('path')??''))return u.href;
  return null;
 }catch{return null;}
}
export function publicDocumentUrl(input:unknown,exactOriginalUrl?:string|null):string|null{
 const source=object(input),profile=object(source.profileOriginal),media=object(profile.media),material=object(media.material);
 if((profile.mediaKind??media.kind)!=='pdf'||media.gateAudioPlayback===true)return null;
 if(typeof source.receizId!=='string')return null;
 const candidate=profile.documentUrl??pdfReadingResource(profile)??media.src;
 if(candidate&&candidate!==media.epubCoverSrc){
  const direct=safePublicDocumentUrl(candidate,source.receizId);if(direct)return direct;
 }
 return media.gateAudioPlayback===false&&media.originalDownloadMime==='application/pdf'&&typeof media.originalDownloadSha256Hex==='string'&&media.originalDownloadSha256Hex===material.sealedArtifactSha256Hex?safePublicDocumentUrl(exactOriginalUrl,source.receizId):null;
}
export function publicDocumentReaderUrl(url:string,assetId:string){const safe=safePublicDocumentUrl(url,assetId);return safe?'/api/bank/public-document?'+new URLSearchParams({source:safe,asset:assetId}):null;}
