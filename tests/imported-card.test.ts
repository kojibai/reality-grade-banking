import {afterEach,expect,it,vi} from 'vitest';
import sharp from 'sharp';
import {PDFDocument,rgb} from 'pdf-lib';
import {handleAssetPreview} from '../server/asset-preview';
import {importedCard,warmPublishedCard} from '../src/receiz/imported-card';
import {parsePublicMarket} from '../src/receiz/public-market';

const digest='e'.repeat(64),asset='imported-'+'3'.repeat(64);
const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:digest,byteLength:450000,filename:'new.receizbundle',mimeType:'application/vnd.receiz.bundle+json',bytes:{kind:'bytes',sha256:digest,byteLength:450000,contentByteLength:450000,height:0}};
const source='https://receiz.com/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference)});
const media=source+'&payload=1';
function next(kind:string){
 const profileOriginal={id:asset,importedSource:{reference},media:{kind,src:media,originalDownloadSrc:source,originalDownloadSha256Hex:digest}};
 const row={id:'profile:artist:'+asset,receizId:asset,title:'New work',visibility:'public',ownerUsername:'artist',profileOriginal};
 return parsePublicMarket({ok:true,transport:{publicOriginals:[row]}}).items[0]!;
}
const get=(url:string)=>handleAssetPreview(new Request('https://bankeiz.com'+url));
function reply(bytes:Uint8Array,type:string,key=digest,policy='public, immutable'){
 return new Response(new Uint8Array(bytes),{headers:{'content-type':type,'content-length':String(bytes.length),'cache-control':policy,'x-receiz-source-sha256':key}});
}
afterEach(()=>vi.unstubAllGlobals());

it('warms the same card for a new public asset once and skips changed bindings',()=>{
 const requests:string[]=[];
 vi.stubGlobal('Image',class{set src(url:string){requests.push(url);}});
 const item=next('image');
 expect(item.artworkUrl).toBe(media);
 const path=importedCard(item,media)!;
 expect(path).toMatch(/^\/api\/asset\?card=1&/);
 warmPublishedCard(item);warmPublishedCard(item);
 expect(requests).toEqual([path]);
 expect(importedCard({...item,ownerUsername:'other'},media)).toBeNull();
 expect(importedCard({...item,originalDigest:'f'.repeat(64)},media)).toBeNull();
 expect(importedCard(item,source)).toBeNull();
 expect(importedCard(item,media+'&file=other')).toBeNull();
});

it('coalesces public first page requests without opening a catalog or a second document',async()=>{
 const item=next('pdf');
 expect(item.documentUrl).toBe(media);
 const path=importedCard(item,media)!;
 const pdf=await PDFDocument.create();
 pdf.addPage([200,240]).drawRectangle({width:200,height:240,color:rgb(1,0,0)});
 pdf.addPage([100,200]);
 const bytes=await pdf.save();
 const read=vi.fn(async()=>reply(bytes,'application/pdf'));
 vi.stubGlobal('fetch',read);
 const [first,second]=await Promise.all([get(path),get(path)]);
 expect(read).toHaveBeenCalledExactlyOnceWith(media,expect.objectContaining({credentials:'omit',redirect:'error'}));
 expect(first.status).toBe(200);
 expect(first.headers.get('content-type')).toBe('image/webp');
 expect(first.headers.get('x-receiz-source-sha256')).toBe(digest);
 expect(first.headers.get('cache-control')).toContain('immutable');
 const a=Buffer.from(await first.arrayBuffer());
 expect(a.equals(Buffer.from(await second.arrayBuffer()))).toBe(true);
 expect(await sharp(a).metadata()).toMatchObject({format:'webp',width:768,height:922});
});

it('bounds large image dimensions and never caches refused, wrong or private responses',async()=>{
 const path=importedCard(next('image'),media)!;
 const png=await sharp({create:{width:1600,height:800,channels:3,background:'blue'}}).png().toBuffer();
 const read=vi.fn(async()=>reply(png,'image/png'));
 vi.stubGlobal('fetch',read);
 for(const bad of [path+'&host=other',path+'&card=1',path.replace('&payload=1',''),path.replace('payload=1','payload=2')]){
  expect((await get(bad)).status).toBe(404);
 }
 expect(read).not.toHaveBeenCalled();
 for(const miss of [reply(png,'image/png','f'.repeat(64)),reply(png,'image/png',digest,'private, no-store'),reply(png,'application/octet-stream'),new Response(null,{status:403})]){
  read.mockResolvedValueOnce(miss);
  const response=await get(path);
  expect(response.status).toBe(404);
  expect(response.headers.get('cache-control')).toBe('no-store');
 }
 const response=await get(path);
 expect(response.status).toBe(200);
 expect(await sharp(await response.arrayBuffer()).metadata()).toMatchObject({width:768,height:384,format:'webp'});
});

it.each([true,false])('starts one card on acknowledged Showcase delivery and retains it on cold reopen (delayed %s)',async delayed=>{
 vi.resetModules();
 const {createAssetPublication}=await import('../src/receiz/asset-publication');
 const adoption=await import('../src/receiz/asset-publication-adoption');
 const requests:string[]=[],saved=new Map<string,string>();
 vi.stubGlobal('Image',class{set src(url:string){requests.push(url);}});
 vi.stubGlobal('localStorage',{getItem:(key:string)=>saved.get(key)??null,setItem:(key:string,value:string)=>saved.set(key,value)});
 const receipt={status:'published' as const,artifactDigest:'b'.repeat(64),operationCount:2,visibleChildCount:1};
 const original={id:asset,assetTitle:'New work',showOnProfile:true,importedSource:{reference},media:{kind:'pdf',src:media,originalDownloadSrc:source,originalDownloadSha256Hex:digest}};
 adoption.retainAssetPublicationAdmission({username:'artist',original,sourceReference:reference,firstPaint:{artifactDigest:receipt.artifactDigest}},{identityDigest:'d'.repeat(64),accountUid:'owner'});
 const item=adoption.admittedAssetPublicationItem(digest,'artist')!;
 expect(item.documentUrl).toBe(media);
 const url=importedCard(item,media);
 expect(requests).toEqual([]);
 const file=new File(['fixture'],'new.receizbundle',{type:reference.mimeType});
 let state:unknown=null;
 const intent={name:'New work'};
 const publisher=createAssetPublication({ownerReceizId:'artist.receiz.id',assertOpen(){},lock:async run=>run(),read:async()=>state,
  write:async next=>{
   // The public card must already be in flight when the local receipt save starts.
   if(next.status==='published')expect(requests).toEqual([url]);
   state=next;
  },seal:async()=>file,retain:async()=>digest,restore:async()=>file,readIntent:async()=>intent,
  publish:async()=>{if(delayed)await Promise.resolve();adoption.acknowledgeAssetPublication(digest,receipt);return receipt;}});
 expect((await publisher.create(intent)).publication.status).toBe('published');
 expect(state).toMatchObject({status:'published'});
 expect(requests).toEqual([url]);
 adoption.acknowledgeAssetPublication(digest,receipt);
 await Promise.resolve();
 expect(requests).toEqual([url]);
 vi.resetModules();
 const cold=await import('../src/receiz/asset-publication-adoption');
 const held=cold.admittedAssetPublicationItem(digest,'artist')!;
 expect(held.documentUrl).toBe(media);
 expect(importedCard(held,held.documentUrl!)).toBe(url);
 expect(requests).toEqual([url]);
});
