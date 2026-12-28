import sharp from 'sharp';
import decode from '../src/vendor/jsqr/index.js';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';
import { conformanceOfflineFixture } from './helpers/conformance-offline-sealer';
import { digest, type Entry, type Host } from '../src/drive/model';
import { createDrive } from '../src/drive/engine';

afterEach(() => { vi.doUnmock('../src/drive/native'); vi.unstubAllGlobals(); });

it('projects an uploaded file once, retains the exact original and reuses the inspected shared PNG across reopen', async () => {
  const fixture = await conformanceOfflineFixture({composer:true});
  const sdk = fixture.runtime;
  vi.stubGlobal('indexedDB',new IDBFactory());
  vi.stubGlobal('snarkjs',await import('snarkjs'));
  // Compile the real Drive reader with the ephemeral fixture issuer alongside
  // the pinned roots. Production artifacts and verifier behavior stay intact.
  const built = await build({
    entryPoints:['src/drive/native.entry.ts.txt'],loader:{'.txt':'ts'},bundle:true,write:false,
    platform:'browser',format:'esm',target:'es2022',minify:true,
    alias:{'@':resolve('native/receiz'),qrcode:resolve('native/npm/qrcode@1.5.4/lib/browser.js'),
      dijkstrajs:resolve('native/npm/dijkstrajs@1.0.3')},
    define:{'process.env':JSON.stringify({NEXT_PUBLIC_RECEIZ_SIGNING_V4_ROOT_PUBLIC_KEYS_JSON:JSON.stringify(fixture.roots)})},
  });
  const path='data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].contents).toString('base64');
  const native:typeof import('../src/drive/contract')=await import(/* @vite-ignore */ path);
  const admit=vi.fn(native.admit),material=vi.fn(native.sharedMaterial),retain=vi.fn(native.retainDelivery);
  vi.doMock('../src/drive/native',()=>({...native,admit,sharedMaterial:material,retainDelivery:retain}));
  const identity=await sdk.createReceizArtifactAdmissionEngine()(await sdk.verifyReceizArtifact(
    new File([new Uint8Array(fixture.identity.bytes)],'identity.png')),{profile:'identity',identityPassphrase:fixture.identity.phrase});
  const ownerReceizId=(await sdk.readReceizIdentityPublicBinding(identity)).artifactOwnerReceizId;
  const seal=await sdk.createBankNativeNoteSealer({enrollment:await fixture.store.load(),resources:fixture.resources});
  const fileBytes=new TextEncoder().encode('Exact uploaded file');
  const recordId='native:'+await digest(new Blob([fileBytes]));
  const upload=await seal({fileBytes,filename:'original.txt',mime:'text/plain',
    options:{forceBundleEnvelope:true,nativeRecordSeal:{ownerReceizId,recordId}}});
  const bytes=Buffer.from(upload.artifactBytes), id=crypto.randomUUID(), share=crypto.randomUUID();
  const entry:Entry={id,kind:'file',parent:'',name:'original.txt',filename:upload.downloadName,
    mime:'application/vnd.receiz.bundle+json',size:bytes.length,sha:await digest(new Blob([bytes])),author:'sender',at:1,previous:''};
  const grant={id:share,root:id,items:[id],access:'public',download:true};
  let reads=0;
  const sealImage=vi.fn((args:Parameters<Host['seal']>[0])=>seal(args));
  const host:Host={uid:'',brand:'Bankeiz',seal:sealImage,owner:()=>{throw Error('Guest');},request:async ({op})=>{
    if(op==='index')return Response.json({grant,entries:[entry]});
    if(op==='read' && ++reads===1)return Response.json({data:bytes.toString('base64')});
    throw Error('Unexpected read');
  }};
  const drive=createDrive(host,share,()=>{});
  await drive.start();
  const [a,b]=await Promise.all([drive.present(entry),drive.present(entry)]);
  expect(a).toBe(b);
  expect(a.text).toBe('Exact uploaded file');
  expect(drive.presented(entry)).toBe(a);
  expect(Buffer.from(await a.original.file.arrayBuffer())).toEqual(bytes);
  expect(material).toHaveBeenCalledTimes(1);
  expect(admit).not.toHaveBeenCalled();
  expect(sealImage).not.toHaveBeenCalled();
  await expect(native.sharedMaterial(a.original.file,'0'.repeat(64))).rejects.toThrow('mismatch');

  // Only the artwork surface is synthetic. The packer, device PNG seal,
  // native admission, custody, archive inspector and subsequent reopen are real.
  vi.stubGlobal('location',new URL('https://bankeiz.com/drive?share='+share+'&invitation=1#private'));
  const noop=()=>{};
  const labels:string[]=[];
  let artwork:{input:Buffer;left:number;top:number}|undefined;
  vi.stubGlobal('Image',class{
    src='';
    get naturalWidth(){return Number(/width="(\d+)"/.exec(atob(this.src.split(',')[1]))?.[1]);}
    get naturalHeight(){return this.naturalWidth;}
    async decode(){if(!this.src.startsWith('data:image/svg+xml;base64,'))throw Error('Offline');}
  });
  const surface={
    createRadialGradient:()=>({addColorStop:noop}),beginPath:noop,roundRect:noop,fillRect:noop,
    stroke:noop,fillText:(text:string)=>labels.push(text),measureText:()=>({width:10}),
    drawImage(image:{src:string},left:number,top:number){
      artwork={input:Buffer.from(image.src.split(',')[1],'base64'),left,top};
    },
  };
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>surface,
    toBlob:async(done:(b:Blob)=>void)=>{
      const canvas=sharp({create:{width:1080,height:1080,channels:3,background:'#10233f'}});
      if(artwork)canvas.composite([artwork]);
      done(new Blob([new Uint8Array(await canvas.png().toBuffer())],{type:'image/png'}));
    },
  })});
  const image=await drive.backup(entry);
  expect(labels).toContain("Files embedded in this PNG");
  expect(labels).toContain("Scan to open");
  expect(artwork?.left).toBe(1080-74-150);
  const raster=await sharp(Buffer.from(await image.arrayBuffer())).ensureAlpha().raw().toBuffer();
  expect(decode(new Uint8ClampedArray(raster),1080,1080)?.data).toBe('https://bankeiz.com/drive?share='+share);
  const mobile=await sharp(Buffer.from(await image.arrayBuffer())).resize(540).ensureAlpha().raw().toBuffer();
  expect(decode(new Uint8ClampedArray(mobile),540,540)?.data).toBe('https://bankeiz.com/drive?share='+share);
  const archive=await native.archiveContents(new Uint8Array(await image.arrayBuffer()));
  expect(Buffer.from(archive.get('originals/'+entry.sha)!)).toEqual(bytes);
  expect(await drive.backup(entry)).toBe(image);
  expect(sealImage).toHaveBeenCalledTimes(1);
  expect(admit).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
  drive.close();
  const cold=createDrive(host,share,()=>{});
  await cold.start();
  await cold.restoreRows();
  expect(await digest(await cold.backup(entry))).toBe(await digest(image));
  expect(material).toHaveBeenCalledTimes(1);
  expect((await cold.present(entry)).text).toBe(a.text);
  expect(retain).toHaveBeenCalledTimes(1);
  expect(admit).toHaveBeenCalledTimes(1);
  expect(sealImage).toHaveBeenCalledTimes(1);
  expect(reads).toBe(1);
  grant.download=false;
  await cold.pull();
  await expect(cold.backup(entry)).rejects.toThrow('view only');
},30000);
