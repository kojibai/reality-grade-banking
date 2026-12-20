import {expect,it,vi} from 'vitest';
import {publicAssetManifest,readPublicAssetManifestSource,publicManifestLink,retainPublicMomentManifest} from '../src/receiz/public-asset-manifest';
import {parsePublicMarket} from '../src/receiz/public-market';
const hash='ab'.repeat(32),verifyPath='/v/20261020_1200/ABCD1234/12345678';
const profile={code:'ABCD1234',pulse:'12345678',verifyPath,proof:{circuit:'Groth16',groth16Id:'ABCDEF0123456789',poseidon:'12345678901234567890'},claimHashHex:hash,pbiReceiptHash:hash,media:{sha256Hex:hash},attachments:[{id:'appendix',name:'Complete appendix.pdf',sha256Hex:hash,src:'/api/storage/object?bucket=receiz-profile-originals&path=creator/appendix.pdf',downloadName:'appendix.pdf'}]};
it('preserves every live-player manifest row, full commitments and attachment references',()=>{
 const rows=publicAssetManifest(profile);
 expect(rows.map(row=>row.label)).toEqual(['Coordinate','Pulse','Verify Path','Circuit','Groth16','Poseidon','Claim SHA-256','Media SHA-256','Attachment 1','Attachment 1 SHA-256','PBI Signature','Offline Verifier','Verification Key']);
 expect(rows.find(row=>row.label==='Coordinate')?.value).toBe('ABCD1234/12345678');expect(rows.find(row=>row.label==='Poseidon')?.value).toBe(profile.proof.poseidon);expect(rows.find(row=>row.label==='Claim SHA-256')?.value).toBe(hash.toUpperCase());
 expect(rows.find(row=>row.label==='Attachment 1')).toMatchObject({value:'Complete appendix.pdf',href:'https://receiz.com/api/storage/object?bucket=receiz-profile-originals&path=creator/appendix.pdf',downloadName:'appendix.pdf'});
 expect(rows.at(-1)?.href).toBe('https://receiz.com/zk/verification_key.json');
});
it('carries the manifest in the existing catalogue parse without source requests',()=>{
 const item=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'profile:artist:original',receizId:'original',title:'Original',pulse:'12345678',verifyHref:verifyPath,profileOriginal:profile}]}}).items[0];
 expect(item.proofManifest).toBeUndefined();expect(publicAssetManifest(item.proofManifestSource)).toEqual(publicAssetManifest(profile));expect(item.authority).toBe('projection-only');expect(item.canTrade).toBe(false);
});
it('keeps absent evidence explicit and does not invent hashes or attachments',()=>{
 const rows=publicAssetManifest({}, {verifyUrl:'https://receiz.com'+verifyPath,pulse:'12345678'});
 expect(rows.find(row=>row.label==='Coordinate')?.value).toBe('ABCD1234/12345678');expect(rows.find(row=>row.label==='Claim SHA-256')?.value).toBe('Unavailable');expect(rows.find(row=>row.label==='PBI Signature')?.value).toBe('Not attached');expect(rows.some(row=>row.label.startsWith('Attachment'))).toBe(false);
});
it('keeps arbitrary URLs inert and accepts only scoped public Receiz proof links',()=>{
 for(const value of ['javascript:alert(1)','https://other.example/a','https://receiz.com/api/account','https://name:secret@receiz.com/offline-verifier.html','https://receiz.com/offline-verifier.html?token=secret','/api/storage/object?bucket=private&path=secret.pdf','/api/storage/object?bucket=receiz-profile-originals&path=creator/../secret.pdf'])expect(publicManifestLink(value)).toBeNull();
 expect(publicManifestLink('/offline-verifier.html')).toBe('https://receiz.com/offline-verifier.html');expect(publicManifestLink('/api/proof-material/packages/'+hash+'/artifact?attachment=appendix')).not.toBeNull();
 const rows=publicAssetManifest({...profile,attachments:[{name:'Unsafe link',src:'javascript:alert(1)'}]});expect(rows.find(row=>row.label==='Attachment 1')?.href).toBeUndefined();
});

it('uses the carried receipt-card digest for Moments represented by a compact media projection',()=>{
 const source={mediaKind:'moment',media:{material:null},recordCardMediaSha256Hex:'cd'.repeat(32),recordMediaSha256Hex:'ef'.repeat(32)};
 const item=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'profile:writer:moment',receizId:'moment',title:'A moment.',profileOriginal:source}]}}).items[0];
 expect(publicAssetManifest(item.proofManifestSource).find(row=>row.label==='Media SHA-256')?.value).toBe('CD'.repeat(32));
});

it('uses the carried Moment-card image hash ahead of enclosing artifact and generic media hashes without reading media',()=>{
 const moment={mediaKind:'moment',recordCardMediaSha256Hex:'ab'.repeat(32),recordMediaSha256Hex:'cd'.repeat(32),media:{sha256Hex:'ef'.repeat(32),originalDownloadSha256Hex:'12'.repeat(32)}};
 for(const value of [moment,readPublicAssetManifestSource(moment)])expect(publicAssetManifest(value).find(row=>row.label==='Media SHA-256')?.value).toBe('AB'.repeat(32));
 expect(publicAssetManifest({...moment,mediaKind:'image'}).find(row=>row.label==='Media SHA-256')?.value).toBe('EF'.repeat(32));
});

it('retains the carried sealed receipt image hash when the display-card hash is not separately supplied',()=>{const digest='bb'.repeat(32),source={mediaKind:'moment',media:null,claimHashHex:'aa'.repeat(32),recordMediaSha256Hex:digest};expect(publicAssetManifest(readPublicAssetManifestSource(source)).find(row=>row.label==='Media SHA-256')?.value).toBe(digest.toUpperCase());expect(publicAssetManifest(source).find(row=>row.label==='Claim SHA-256')?.value).toBe('AA'.repeat(32));});

const momentProjection=(cardHash?:string)=>parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'profile:artist:moment',receizId:'moment',ownerUsername:'artist',title:'Moment',pulse:'12345678',verifyHref:verifyPath+'?a=12345678&ms=1791828092396',profileOriginal:{...profile,verifyPath:verifyPath+'?a=12345678&ms=1791828092396',media:null,recordCardMediaSha256Hex:cardHash}}]}}).items[0];
it('keeps the carried Moment-card basis through a thinner projection of the exact signed proof',()=>{
 const previous=momentProjection('cd'.repeat(32)),current=momentProjection(),before=structuredClone(current),fetch=vi.spyOn(globalThis,'fetch');
 try{const retained=retainPublicMomentManifest(current,previous);expect(publicAssetManifest(retained.proofManifestSource).find(row=>row.label==='Media SHA-256')?.value).toBe('CD'.repeat(32));expect(retained.authority).toBe('projection-only');expect(retained.canTrade).toBe(false);expect(current).toEqual(before);expect(fetch).not.toHaveBeenCalled();}finally{fetch.mockRestore();}
});
it('never carries a historical Moment basis across another card signature, proof, claim, coordinate or source',()=>{
 const previous=momentProjection('cd'.repeat(32)),current=momentProjection(),source=current.proofManifestSource!;
 const changed=[{...current,assetId:'other'},{...current,ownerUsername:'other'},{...current,verifyUrl:current.verifyUrl+'&tz=1'},{...current,originalDigest:'ef'.repeat(32)},{...current,proofManifestSource:{...source,pbiReceiptHash:'ef'.repeat(32)}},{...current,proofManifestSource:{...source,claimHashHex:'ef'.repeat(32)}},{...current,proofManifestSource:{...source,proof:{...source.proof,groth16Id:'another'}}},{...current,proofManifestSource:{...source,proof:{...source.proof,poseidon:'another'}}}];
 for(const item of changed)expect(retainPublicMomentManifest(item,previous)).toBe(item);
 const carried=momentProjection('ef'.repeat(32));expect(retainPublicMomentManifest(carried,previous)).toBe(carried);
 expect(retainPublicMomentManifest(current,{...previous,proofManifestSource:{...previous.proofManifestSource!,recordCardMediaSha256Hex:'invalid'}})).toBe(current);
});

it('projects the exact UTF-8 claim description hash when a sealed native Original has no separate claim field',async()=>{
 const claim='  The money doesn’t need to come back.\nΦ remains.  ',expected=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(claim))).toString('hex').toUpperCase();
 const source={claim,claimHashHex:null,proof:{circuit:'Groth16'}};
 for(const value of [source,readPublicAssetManifestSource(source)])expect(publicAssetManifest(value).find(row=>row.label==='Claim SHA-256')?.value).toBe(expected);
 expect(source.claimHashHex).toBeNull();
 const recorded={...source,claimHashHex:'cd'.repeat(32)};
 expect(publicAssetManifest(recorded).find(row=>row.label==='Claim SHA-256')?.value).toBe('CD'.repeat(32));
});

it('retains a carried proof-bearing receipt longer than a bare verification path without fetching it',()=>{
 const proofPath=verifyPath+'?c='+('x'.repeat(1400)),fetcher=vi.spyOn(globalThis,'fetch');
 try{const source=readPublicAssetManifestSource({...profile,verifyPath:proofPath});expect(source?.verifyPath).toBe(proofPath);
  for(const input of [{...profile,verifyPath:proofPath},source])expect(publicAssetManifest(input).find(row=>row.label==='Verify Path')).toMatchObject({value:proofPath,href:'https://receiz.com'+proofPath});
  expect(fetcher).not.toHaveBeenCalled();
 }finally{fetcher.mockRestore();}
});

it('keeps only an admitted receipt PNG as Moment display material across cold reopen without a read',()=>{
 const fetcher=vi.spyOn(globalThis,'fetch');
 try{
  const receipt={id:'receiz:verified-card',role:'receipt',mime:'image/png',sha256Hex:'ab'.repeat(32)};
  const moment={media:null,attachments:[receipt],recordMediaSha256Hex:'cd'.repeat(32)};
  const read=(value:unknown)=>{
   const source=readPublicAssetManifestSource(value);
   expect(readPublicAssetManifestSource(JSON.parse(JSON.stringify(source)))).toEqual(source);
   return publicAssetManifest(source).find(row=>row.label==='Media SHA-256')?.value;
  };
  expect(read(moment)).toBe('AB'.repeat(32));
  expect(read({...moment,recordCardMediaSha256Hex:'ef'.repeat(32)})).toBe('EF'.repeat(32));
  for(const change of [{role:'file'},{mime:'text/plain'},{id:'receipt'},{sha256Hex:'bad'}])
   expect(read({...moment,attachments:[{...receipt,...change}]})).toBe('CD'.repeat(32));
  expect(read({...moment,importedSource:{reference:{}},attachments:[{...receipt,id:'receipt'}]})).toBe('AB'.repeat(32));
  expect(fetcher).not.toHaveBeenCalled();
 }finally{fetcher.mockRestore();}
});
it('carries a verified card without PBI only on the exact same owner and proof',()=>{
 const ownerIdentity={userId:'original-owner',username:'artist',createdAt:'2026-11-01T00:00:00Z'};
 const base=momentProjection();
 const item={...base,ownerIdentity,hasPbiSignature:false,pbiReceiptHash:undefined,proofManifestSource:{...base.proofManifestSource!,pbiReceiptHash:null}};
 const previous={...item,proofManifestSource:{...item.proofManifestSource,recordCardMediaSha256Hex:'AB'.repeat(32)}};
 expect(retainPublicMomentManifest(item,previous).proofManifestSource?.recordCardMediaSha256Hex).toBe('AB'.repeat(32));
 for(const changed of [{...item,ownerIdentity:{...ownerIdentity,userId:'changed'}},{...item,hasPbiSignature:true},{...item,ownerIdentity:undefined},{...item,proofManifestSource:{...item.proofManifestSource,recordMediaSha256Hex:'EF'.repeat(32)}}]){
  expect(retainPublicMomentManifest(changed,previous)).toBe(changed);
 }
});
it('keeps the coordinate and card without exporting a device-only verification route',()=>{
 const source=readPublicAssetManifestSource({...profile,media:null,verifyPath:verifyPath+'?a=12345678&local=1&ms=1791828092396',recordCardMediaSha256Hex:hash});
 expect(source?.verifyPath).toBeNull();
 expect(source?.code).toBe(profile.code);expect(source?.recordCardMediaSha256Hex).toBe(hash.toUpperCase());
});
