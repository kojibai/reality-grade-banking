// The DOM transport supplies the actual vendored Groth16 implementation.
// @ts-expect-error The included upstream browser bundle has no declarations.
import * as snarkjs from '../native/npm/snarkjs@0.7.6/build/browser.esm.js';
import {afterEach,expect,it,vi} from 'vitest';
import React,{act} from 'react';
import {createRoot,hydrateRoot} from 'react-dom/client';
import {renderToStaticMarkup,renderToString} from 'react-dom/server';
import {Window} from 'happy-dom';
import {AssetsRowArtwork} from '../src/features/assets/AssetsRowArtwork';
import {parsePublicMarket} from '../src/receiz/public-market';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {mkdirSync,writeFileSync} from 'node:fs';
import {conformanceOfflineFixture} from './helpers/conformance-offline-sealer';
import * as adoption from '../src/receiz/asset-publication-adoption';
import {saveDeviceIdentity,saveDepositSource,loadDepositSources} from '../src/receiz/identity-vault';
const ports=vi.hoisted(()=>({native:null as any,work:null as Promise<any>|null,calls:0,mounts:0,releases:0}));
// Only the browser runtime loader is supplied. This is the actual canonical
// imported Source verifier with the fixture's ephemeral trusted test root.
vi.mock('../src/receiz/ledger-offline-proof',()=>({loadOfflineProofVerifier:async()=>({readArtifact:async(bytes:Uint8Array,filename:string)=>{
 const source=await ports.native.openImportedProofSource(new File([new Uint8Array(bytes)],filename));
 return{report:{schema:'bankeiz.offline-proof-inspection.v1',sdk:'129.0.0',artifactSha256:source.descriptor.artifactSha256,payloadSha256:source.projection.payloadSha256,verification:source.verification},payload:{bytes:new Uint8Array(await source.sourcePayload.arrayBuffer()),filename:source.projection.payloadFilename,mimeType:source.sourcePayload.type,sha256:source.projection.payloadSha256}};
}})}));
vi.mock('../src/receiz/asset-publication-runtime',()=>({loadAssetPublicationRuntime:async()=>({...ports.native.connectedComposer,createImportedProofSourceCustody:ports.native.createImportedProofSourceCustody,retainMountedMaterial:(...args:any[])=>{ports.mounts++;const release=ports.native.connectedComposer.retainMountedMaterial(...args);return()=>{ports.releases++;release();};},readHeldImportedProfileOriginalMaterial:(...args:any[])=>{ports.calls++;return ports.work=ports.native.connectedComposer.readHeldImportedProfileOriginalMaterial(...args);}})}));
afterEach(()=>{adoption.forgetAssetPublicationAdmissions();vi.unstubAllGlobals();vi.restoreAllMocks();});
it('renders the oldest exact Source artwork after 33 creations with no remote prerequisite',async()=>{
 const storage=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)});
 const f=await conformanceOfflineFixture({composer:true,account:true}),r=f.runtime;vi.stubGlobal('indexedDB',new IDBFactory());
 const put=IDBObjectStore.prototype.put;
 vi.spyOn(IDBObjectStore.prototype,'put').mockImplementation(function(this:IDBObjectStore,value,key){
  if(this.transaction.db.name==='receiz-imported-source-custody-v1'&&this.name==='segments'&&value.blob instanceof Blob) {
   throw new DOMException('Error preparing Blob/File data to be stored in object store','UnknownError');
  }
  return put.call(this,value,key);
 });
 const actor=await r.createReceizArtifactAdmissionEngine()(await r.verifyReceizArtifact(new File([new Uint8Array(f.identity.bytes)],'identity.png')),{profile:'identity',identityPassphrase:f.identity.phrase});
 const identity=await r.readReceizIdentityPublicBinding(actor),identityDigest=await r.sha256ReceizBytes(f.identity.bytes),owner=identity.artifactOwnerReceizId,uid='13c41d48-d844-414f-9f72-efae2db63325',username='fixture_creator';
 await saveDeviceIdentity(new Uint8Array(f.identity.bytes),'identity.png',f.identity.phrase,true);
 const forbidden=vi.fn(async()=>{throw Error('KNOWN_LOCAL_SOURCE_REQUESTED_NETWORK');});
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQmcAAAAASUVORK5CYII=','base64');
 const sealer=r.offline.createReceizOfflineSealer({ownerIdentityAdmission:actor,store:f.store,resources:f.resources,fetch:forbidden});
 const primary=await sealer.seal({bytes:new Uint8Array(png),filename:'original.png',mimeType:'image/png'});
 const custody=r.createImportedProofSourceCustody(),sealDocument=await r.createBankNativeNoteSealer({enrollment:await f.store.load(),resources:f.resources});
 const content=await r.composer.prepareConnectedComposerContent({ownerReceizId:owner,creatorUsername:username,assertCurrent(){},writeBlock:custody.writeBlock,writeProtectedBlock:async()=>{},draft:{kind:'image',title:'Held Original 0',description:'Original bytes remain local',longForm:'Exact text remains after display overflow.',files:[{id:'preview',role:'primary',file:new File([png],'preview.png',{type:'image/png'})}],protectedOriginal:{profileIdentity:uid,file:new File([primary.artifactBytes],primary.filename,{type:primary.mimeType})},collection:{allowOriginalDownload:true,allowDerivativeDownload:false,allowMomentRecordDownload:false,gateAudioPlayback:false,originalDownloadLimit:null,derivativeDownloadLimit:null,originalDownloadPriceCents:100000,derivativeDownloadPriceCents:null}}});
 let oldest:any,oldestReference:any,oldestBytes:Uint8Array|undefined;const originalRows:unknown[]=[];
 for(let i=0;i<33;i++){
  const prepared=await r.composer.sealConnectedComposerContent({content:{...content,title:'Held Original '+i},sealDocument,assertCurrent(){},writeBlock:custody.writeBlock});
  const bytes=new Uint8Array(await prepared.artifact.arrayBuffer());
  await saveDepositSource({artifactSha256:identityDigest},bytes,prepared.artifact.name,prepared.reference.artifactSha256);
  await r.connectedComposer.admitConnectedComposerSource({file:prepared.artifact,ownerReceizId:owner,username,profileIdentity:uid,assertCurrent(){},onLocalAdmission:(value:any)=>adoption.retainAssetPublicationAdmission(value,{identityDigest,accountUid:uid,artwork:value.artwork})});
  originalRows.push(JSON.parse(storage.get('bankeiz-admitted-public-assets-v1')!).at(-1).row);
  if(i===0){oldest=parsePublicMarket({ok:true,transport:{publicOriginals:[JSON.parse(storage.get('bankeiz-admitted-public-assets-v1')!)[0].row]}}).items[0];oldestReference=prepared.reference;oldestBytes=bytes;}
 }
 expect(JSON.parse(storage.get('bankeiz-admitted-public-assets-v1')!)).toHaveLength(32);
 const latest=parsePublicMarket({ok:true,transport:{publicOriginals:[originalRows.at(-1)]}}).items[0];
 expect(adoption.retainedAssetPublicationArtwork(latest.originalDigest!,username)).toMatch(/^blob:/);
 expect(adoption.retainedAssetPublicationArtwork(latest.originalDigest!,'foreign_creator')).toBeNull();
 if(process.env.BANK_SOURCE_CUSTODY_BROWSER_EVIDENCE){
  const directory=process.env.BANK_SOURCE_CUSTODY_BROWSER_EVIDENCE;mkdirSync(directory,{recursive:true});
  const database=await new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open('receiz-imported-source-custody-v1',1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  const rows=async(store:string)=>new Promise<any[]>((resolve,reject)=>{const request=database.transaction(store).objectStore(store).getAll();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  try{const sources=await rows('sources'),segments=(await rows('segments')).map(row=>({sha256:row.sha256,byteLength:row.byteLength,bytes:Buffer.from(row.exactBytes).toString('base64')}));writeFileSync(directory+'/public-source-fixture.json',JSON.stringify({roots:f.roots,oldest,oldestReference,originalRows,sources,segments,display:storage.get('bankeiz-admitted-public-assets-v1'),png:png.toString('base64')}));}finally{database.close();}
 }
 const saved=storage.get('bankeiz-admitted-public-assets-v1')!;adoption.forgetAssetPublicationAdmissions();storage.set('bankeiz-admitted-public-assets-v1',saved);vi.resetModules();
 ports.native=await f.reloadRuntime();vi.stubGlobal('fetch',forbidden);
 const cold=await import('../src/receiz/asset-publication-adoption');
 expect(cold.retainedAssetPublicationDigests(identityDigest,uid,username)).not.toContain(oldestReference.artifactSha256);
 expect(cold.retainedAssetPublicationSource(oldestReference.artifactSha256)).toBeNull();
 const [privateSource]=await loadDepositSources({artifactSha256:identityDigest},{requireComplete:true,digests:[oldestReference.artifactSha256]});expect(privateSource.bytes).toEqual(oldestBytes);
 const held=await ports.native.createImportedProofSourceCustody().readHeld(oldestReference);expect(held.descriptor.artifactSha256).toBe(oldestReference.artifactSha256);expect(new Uint8Array(await held.composerResources.preview.arrayBuffer())).toEqual(new Uint8Array(png));
 const {PublicObjectArtwork}=await import('../src/features/market/PublicObjectRow');
 const html=renderToStaticMarkup(React.createElement(PublicObjectArtwork,{item:oldest,artworkUrl:oldest.artworkUrl}));
 expect(html,'Server first paint must retain its already-carried Source image').toContain('src="https://receiz.com/api/profile/showcase/imported-source?');
 const browser=new Window({settings:{disableCSSFileLoading:true,disableIframePageLoading:true,disableJavaScriptFileLoading:true,disableComputedStyleRendering:true}});
 Object.assign(browser,{snarkjs});
 vi.stubGlobal('window',browser);vi.stubGlobal('document',browser.document);vi.stubGlobal('HTMLElement',browser.HTMLElement);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>{root.render(React.createElement(PublicObjectArtwork,{item:oldest,artworkUrl:oldest.artworkUrl}));});
  expect(host.querySelector('img')?.getAttribute('src')??'','A held exact Source must resolve locally before a thumbnail may request its remote URL').not.toMatch(/^https:/);
  expect(ports.calls).toBe(1);expect(ports.work).toBeDefined();await act(async()=>{await ports.work;});
  expect(host.querySelector('img')?.getAttribute('src')).toMatch(/^blob:/);expect(forbidden).not.toHaveBeenCalled();
  const image=host.querySelector('img'),url=image?.getAttribute('src'),parse=JSON.parse;let repeatedParses=0;
  const parser=vi.spyOn(JSON,'parse').mockImplementation((text,...args)=>{if(typeof text==='string'&&text.includes('receiz.imported-proof-source.v1'))repeatedParses++;return parse(text,...args);});
  try{
   for(let tick=1;tick<=40;tick++)await act(()=>root.render(React.createElement(PublicObjectArtwork,{item:{...oldest,localValuationPulse:tick},artworkUrl:oldest.artworkUrl})));
   expect(repeatedParses).toBe(0);expect(ports.calls).toBe(1);expect(ports.mounts).toBe(1);expect(ports.releases).toBe(0);
   expect(host.querySelector('img')).toBe(image);expect(image?.getAttribute('src')).toBe(url);expect(forbidden).not.toHaveBeenCalled();
  }finally{parser.mockRestore();}
 }finally{await act(async()=>root.unmount());host.remove();}
 expect(ports.releases).toBe(1);
 // No local custody provider exists in this environment. It cannot suppress
 // the already-carried public coordinate or load a Native reader pointlessly.
 vi.stubGlobal('indexedDB',undefined);ports.calls=0;ports.work=null;
 const unavailable=document.createElement('div'),unavailableRoot=createRoot(unavailable);
 try{await act(async()=>unavailableRoot.render(React.createElement(PublicObjectArtwork,{item:oldest,artworkUrl:oldest.artworkUrl})));expect(unavailable.querySelector('img')?.getAttribute('src')).toBe(oldest.artworkUrl);expect(ports.calls).toBe(0);}finally{await act(async()=>unavailableRoot.unmount());}
 // A real empty/failed custody read still cannot clear a served image. These
 // are actual Native custody calls, not an admitted-Source/verifier mock.
 for(const provider of [new IDBFactory(),{open(){throw new DOMException('Storage unavailable','InvalidStateError');}}]){
  vi.stubGlobal('indexedDB',provider);ports.native=await f.reloadRuntime();ports.calls=0;ports.work=null;
  const carried=document.createElement('div');carried.innerHTML=renderToString(React.createElement(PublicObjectArtwork,{item:oldest,artworkUrl:oldest.artworkUrl}));const image=carried.querySelector('img');
  let hydrated:ReturnType<typeof hydrateRoot>|undefined;
  try{await act(async()=>{hydrated=hydrateRoot(carried,React.createElement(PublicObjectArtwork,{item:oldest,artworkUrl:oldest.artworkUrl}));});expect(ports.calls).toBe(1);await act(async()=>{await ports.work?.catch(()=>undefined);});expect(carried.querySelector('img')).toBe(image);expect(image?.getAttribute('src')).toBe(oldest.artworkUrl);}finally{await act(async()=>hydrated?.unmount());}
 }
 expect(forbidden).not.toHaveBeenCalled();
},180000);

it('opens the baseball PNG from the existing held Original after cold reopen',async()=>{
 const {insertPngTextChunks}=await import('../native/receiz/app/utils/pngChunks');
 const f=await conformanceOfflineFixture({composer:true,account:true}),r=f.runtime;
 vi.stubGlobal('indexedDB',new IDBFactory());
 const forbidden=vi.fn(async()=>{throw Error('HELD_BASEBALL_USED_NETWORK');});
 const actor=await r.createReceizArtifactAdmissionEngine()(await r.verifyReceizArtifact(new File([new Uint8Array(f.identity.bytes)],'identity.png')),{profile:'identity',identityPassphrase:f.identity.phrase});
 const sealer=r.offline.createReceizOfflineSealer({ownerIdentityAdmission:actor,store:f.store,resources:f.resources,fetch:forbidden});
 const image=new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQmcAAAAASUVORK5CYII=','base64'));
 const claim={collectibleId:'rsc_0123456789abcdef',claimHash:'a'.repeat(64),sport:'baseball'};
 const manifest={schema:'receiz.sports_arena.card_seal.v1',sport:'baseball',card:claim,claim,integrity:{renderedPngSha256Hex:await r.sha256ReceizBytes(image)}};
 const payload=insertPngTextChunks(image,[{keyword:'receiz.sports_arena.card_seal_manifest',text:JSON.stringify(manifest)}]);
 const artifact=await sealer.seal({bytes:payload,filename:'baseball.png',mimeType:'image/png'});
 const source=await r.openImportedProofSource(new File([artifact.artifactBytes],artifact.filename,{type:'image/png'}));
 const ref=await r.createImportedProofSourceCustody().hold(source);
 const retainedStorage=indexedDB;
 ports.native=await f.reloadRuntime();ports.calls=0;
 vi.stubGlobal('fetch',forbidden);
 const {peekHeldBaseballArtwork,reopenHeldBaseballArtwork}=await import('../src/receiz/held-baseball-artwork');
 const key=claim.collectibleId+':'+claim.claimHash;
 const url='https://receiz.com/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(ref)});
 // Fresh online device: the public-looking address cannot start any artwork delivery.
 vi.stubGlobal('indexedDB',new IDBFactory());
 vi.stubGlobal('navigator',{onLine:true});
 await reopenHeldBaseballArtwork(key,source.descriptor.artifactSha256,url);
 expect(ports.calls).toBe(1);
 expect(peekHeldBaseballArtwork(key)).toBeNull();
 expect(forbidden).not.toHaveBeenCalled();
 vi.stubGlobal('indexedDB',retainedStorage);
 ports.native=await f.reloadRuntime();ports.calls=0;
 const {PublicCollectibleArtwork}=await import('../src/features/collectibles/PublicCollectibleArtwork');
 const catalog=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'baseball',receizId:'baseball',title:'Sealed baseball card'}]}});
 const item={...catalog.items[0],category:'sports' as const,summary:'baseball · Gold',assetId:claim.collectibleId,cardClaimHash:claim.claimHash,
  originalUrl:url,originalDigest:source.descriptor.artifactSha256,artworkUrl:'https://receiz.com/api/game/sports/baseball/player-image/694819'};
 const card=React.createElement(PublicCollectibleArtwork,{item,eager:true});
 expect(renderToStaticMarkup(card)).not.toContain('/player-image/');
 const browser=new Window({settings:{disableCSSFileLoading:true,disableJavaScriptFileLoading:true}});
 Object.assign(browser,{snarkjs});
 vi.stubGlobal('window',browser);vi.stubGlobal('document',browser.document);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>{root.render(card);});
  await act(async()=>{
   const reading=reopenHeldBaseballArtwork(key,source.descriptor.artifactSha256,url);
   expect(reopenHeldBaseballArtwork(key,source.descriptor.artifactSha256,url)).toBe(reading);
   await reading;
  });
  const shown=peekHeldBaseballArtwork(key);
  expect(shown?.type).toBe('image/png');
  expect(host.querySelector('img')?.getAttribute('src')).toMatch(/^blob:/);
  expect(new Uint8Array(await shown!.arrayBuffer())).toEqual(artifact.artifactBytes);
  expect(ports.calls).toBe(1);
  const {ProfileActivity}=await import('../src/public-explorer/ProfileActivity');
  await act(async()=>{root.render(React.createElement(ProfileActivity,{items:[{...item,artworkUrl:undefined}],hasMore:false,onMore:()=>{}}));});
  expect(host.querySelector('.profile-activity-artwork img')?.getAttribute('src')).toMatch(/^blob:/);
  expect(ports.calls).toBe(1);
  const otherKey='rsc_fedcba9876543210:'+claim.claimHash;
  await reopenHeldBaseballArtwork(otherKey,source.descriptor.artifactSha256,url);
  expect(peekHeldBaseballArtwork(otherKey)).toBeNull();
  expect(forbidden).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());host.remove();}
},120000);

it('shows the owner’s held card PNG in the collection without a public Original reference',async()=>{
 const [{insertPngTextChunks},{projectHeldDeposit},{projectHeldCollectibles},{CollectionPanel},{peekHeldBaseballArtwork}]=await Promise.all([
  import('../native/receiz/app/utils/pngChunks'),import('../src/receiz/deposit-source'),import('../src/receiz/collectibles'),
  import('../src/features/collectibles/CollectionPanel'),import('../src/receiz/held-baseball-artwork'),
 ]);
 const f=await conformanceOfflineFixture({composer:true,account:true}),r=f.runtime;
 const forbidden=vi.fn(async()=>{throw Error('OWNED_CARD_ARTWORK_USED_NETWORK');});
 vi.stubGlobal('fetch',forbidden);
 const actor=await r.createReceizArtifactAdmissionEngine()(await r.verifyReceizArtifact(new File([new Uint8Array(f.identity.bytes)],'identity.png')),{profile:'identity',identityPassphrase:f.identity.phrase});
 const binding=await r.readReceizIdentityPublicBinding(actor);
 const seal=r.offline.createReceizOfflineSealer({ownerIdentityAdmission:actor,store:f.store,resources:f.resources,fetch:forbidden});
 const pixels=new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQmcAAAAASUVORK5CYII=','base64'));
 const accountUserId='13c41d48-d844-414f-9f72-efae2db63325',collectibleId='rsc_4b2410850b3ea50f',claimHash='6'.repeat(64);
 const claim={schema:'receiz.sports_arena.card_claim.v1',sport:'baseball',collectibleId,claimHash,athlete:'Owned sealed card',media:{imageUrl:'/api/game/sports/baseball/player-image/1'}};
 const carried=insertPngTextChunks(pixels,[{keyword:'receiz.sports_arena.card_seal_manifest',text:JSON.stringify({
  schema:'receiz.sports_arena.card_seal.v1',sport:'baseball',claim,card:{collectibleId,claimHash},
  integrity:{renderedPngSha256Hex:await r.sha256ReceizBytes(pixels)},
 })}]);
 const artifact=await seal.seal({bytes:carried,filename:'owned-card.png',mimeType:'image/png'});
 vi.stubGlobal('indexedDB',new IDBFactory());
 await saveDeviceIdentity(new Uint8Array(f.identity.bytes),'identity.png',f.identity.phrase,true);
 const digest=await r.sha256ReceizBytes(artifact.artifactBytes);
 await saveDepositSource(binding,artifact.artifactBytes,artifact.filename,digest);
 const [restored]=await loadDepositSources(binding,{requireComplete:true,digests:[digest]});
 expect(restored.bytes).toEqual(artifact.artifactBytes);
 const cold=await f.reloadRuntime();
 const client=cold.createReceizClient({baseUrl:'https://receiz.com',fetchImpl:forbidden});
 const reopened=await client.artifacts.verifyAndOpen(new File([new Uint8Array(restored.bytes)],restored.filename,{type:'image/png'}));
 const held=projectHeldDeposit(reopened,restored.bytes,restored.filename,binding.artifactOwnerReceizId);
 expect(held.sportsCardKey).toBe(collectibleId+':'+claimHash);
 const collection=projectHeldCollectibles({
  schema:'receiz.sdk.identity_account_projection.v1',keyId:binding.keyId,owner:{uid:binding.identityOwnerReceizId},
  authority:'verified-identity-portable-state',portableStateVerified:true,portableStateStatus:'verified',completeAtSealedHead:true,domains:{sports:true,signalVault:true},
  verifiedState:{schema:'receiz.account.state.v3',account:{userId:accountUserId},
   sports:{schema:'receiz.sports.account-portable.v1',vaultCardCount:1,vaultCards:[{owner_user_id:accountUserId,collectible_id:collectibleId,claim_hash:claimHash,sport:'baseball',card_json:claim}]},
   signalVault:{schema:'receiz.signal-run.account-portable.v1',ownerUserId:accountUserId,cardCount:0,cards:[]},
  },
 } as unknown as Parameters<typeof projectHeldCollectibles>[0],binding);
 expect(collection.cards).toHaveLength(1);
 expect(collection.cards[0].artworkSource).toBeUndefined();
 const browser=new Window();
 vi.stubGlobal('window',browser);vi.stubGlobal('document',browser.document);vi.stubGlobal('HTMLElement',browser.HTMLElement);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('getComputedStyle',browser.getComputedStyle.bind(browser));
 const originalObjectUrl=URL.createObjectURL.bind(URL),displayedFiles=new Map<string,Blob>();
 vi.spyOn(URL,'createObjectURL').mockImplementation(file=>{const url=originalObjectUrl(file);if(file instanceof Blob)displayedFiles.set(url,file);return url;});
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>{root.render(React.createElement(CollectionPanel,{collection,heldSources:[held],onClose(){}}));});
  const tile=document.querySelector<HTMLButtonElement>('.collection-tile');
  const tileUrl=tile?.querySelector('img')?.getAttribute('src');
  expect(tileUrl).toMatch(/^blob:/);
  expect(new Uint8Array(await displayedFiles.get(tileUrl!)!.arrayBuffer())).toEqual(artifact.artifactBytes);
  await act(async()=>{tile!.click();});
  const detailUrl=document.querySelector('.collection-selected-card img')?.getAttribute('src');
  expect(detailUrl).toMatch(/^blob:/);
  expect(new Uint8Array(await displayedFiles.get(detailUrl!)!.arrayBuffer())).toEqual(artifact.artifactBytes);
  await act(async()=>{root.render(React.createElement(AssetsRowArtwork,{heldCard:held,initiallyNear:true}));});
  const heldRowUrl=host.querySelector('img')?.getAttribute('src');
  expect(heldRowUrl).toMatch(/^blob:/);
  expect(new Uint8Array(await displayedFiles.get(heldRowUrl!)!.arrayBuffer())).toEqual(artifact.artifactBytes);
  expect(peekHeldBaseballArtwork(collectibleId+':'+claimHash)).toBeNull();
  expect(forbidden).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());host.remove();}
},120000);
