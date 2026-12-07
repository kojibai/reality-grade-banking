import {safeImportedSourceUrl} from './imported-source-url';
import type {PublicPlayback} from './public-asset-embed';

/** Mount the already admitted playback role. Its exact Source can be opened
 * from SDK custody before letting a native player request remote bytes. */
export function mountPublicPlayback(stream:PublicPlayback,kind:'audio'|'video',sourceDigest:string|null,ready:(url:string)=>void,refused:()=>void):()=>void{
 const coordinate=safeImportedSourceUrl(stream.url,'media');
 if(!coordinate){ready(stream.url);return ()=>{};}
 const query=new URL(coordinate).searchParams;
 const reference=JSON.parse(query.get('reference')!);
 if(!sourceDigest||reference.artifactSha256!==sourceDigest){refused();return ()=>{};}
 if(typeof indexedDB==='undefined'){ready(stream.url);return ()=>{};}
 const file=query.get('file'),assetFile=query.get('assetFile');
 let mounted=true,release:(()=>void)|undefined;
 void import('./asset-publication-runtime').then(async({loadAssetPublicationRuntime})=>{
  const native=await loadAssetPublicationRuntime();
  if(!mounted)return;
  release=native.retainMountedMaterial(coordinate);
  const known=native.peekHeldProfileOriginalMaterial(coordinate,sourceDigest);
  const held=known??await native.readHeldImportedProfileOriginalMaterial(reference,coordinate,{...(file!==null?{file}:{}),...(assetFile!==null?{assetFile:Number(assetFile)}:{})});
  if(!mounted)return;
  if(held&&(held.sealedArtifactSha256Hex!==sourceDigest||!held.payloadMimeType.startsWith(kind+'/'))){refused();return;}
  ready(held?.payloadObjectUrl??stream.url);
 }).catch(()=>{if(mounted)refused();});
 return ()=>{mounted=false;release?.();};
}
