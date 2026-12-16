import {afterEach,it,vi} from 'vitest';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {IDBFactory} from 'fake-indexeddb';
import {conformanceOfflineFixture} from './helpers/conformance-offline-sealer';
import * as publication from '../src/receiz/asset-publication.ts';
import * as adoption from '../src/receiz/asset-publication-adoption.ts';
import * as assetComposer from '../src/receiz/asset-composer.ts';
import {validateAssetDefinition} from '../src/receiz/asset-definition.ts';
import {publicAccountUsername} from '../src/receiz/receiving-username.ts';
import {projectHeldDeposit} from '../src/receiz/deposit-source.ts';
import {BANK_APPLICATION_ID} from '../src/receiz/config.ts';
import {createAssetPublicationFetch} from '../src/receiz/asset-publication-runtime';
import {nativeFetch} from '../src/receiz/native-transport';
import {relayNativeAccount} from '../server/native-account';
const globals=['indexedDB','localStorage','window','navigator'];const originalGlobals=new Map(globals.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
afterEach(()=>{vi.unstubAllGlobals();adoption.forgetAssetPublicationAdmissions();for(const[name,descriptor]of originalGlobals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else Reflect.deleteProperty(globalThis,name);}});

// Scheduling owns no proof authority. Each case uses actual preferred-SDK
// sealed/admitted protected Originals and the actual Native private writer.
// Only public/private HTTP byte-provider ports and the checkpoint store are fixtures.
for(const mode of ['normal','failure','abort','lost-completion'] as const)it(`independent public Source progresses with two bounded private jobs: ${mode}`,async()=>{
const lockTails=new Map<string,Promise<void>>();
const store=new Map<string,string>(),events=new EventTarget(),storage={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k),key:(i:number)=>[...store.keys()][i]??null,get length(){return store.size;}};
Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:new IDBFactory()});Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:storage,sessionStorage:storage,location:{origin:'https://bankeiz.test',pathname:'/',href:'https://bankeiz.test/'},setTimeout,clearTimeout,dispatchEvent:events.dispatchEvent.bind(events),addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)}});
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true,hardwareConcurrency:2,locks:{request:async(name:string,options:unknown,run?:()=>Promise<unknown>)=>{const previous=lockTails.get(name)??Promise.resolve();let release!:()=>void;const next=new Promise<void>(resolve=>{release=resolve;});lockTails.set(name,previous.then(()=>next));await previous;try{return await(typeof options==='function'?options():run!());}finally{release();}}}}});
const forbidden=async()=>{throw Error('UNRELATED_NETWORK_FORBIDDEN');},deferred=()=>{let resolve!:()=>void;const promise=new Promise<void>(yes=>{resolve=yes;});return{promise,resolve};};
const f=await conformanceOfflineFixture({composer:true,account:true}),r=f.runtime;
const actor=await r.createReceizArtifactAdmissionEngine()(await r.verifyReceizArtifact(new File([new Uint8Array(f.identity.bytes)],'identity.png')),{profile:'identity',identityPassphrase:f.identity.phrase});
const publicBinding=await r.readReceizIdentityPublicBinding(actor),owner=publicBinding.artifactOwnerReceizId,uid='13c41d48-d844-414f-9f72-efae2db63325',username='fixture_creator';
const binding={...publicBinding,artifactSha256:await r.sha256ReceizBytes(f.identity.bytes)};
const offline=r.offline.createReceizOfflineSealer({ownerIdentityAdmission:actor,store:f.store,resources:f.resources,fetch:forbidden});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQmcAAAAASUVORK5CYII=','base64');

const sealDocument=await r.createBankNativeNoteSealer({enrollment:await f.store.load(),resources:f.resources}),custody=r.createImportedProofSourceCustody();
const protectedBlocks=new Map<string,Uint8Array>();
const originals=[] as Array<{digest:string;file:File;content:any;exact:Uint8Array}>;
for(let i=0;i<3;i++){
 const data=new TextEncoder().encode('CourierOriginal\0'+i),chunk=new Uint8Array(data.length+12),view=new DataView(chunk.buffer);view.setUint32(0,data.length);chunk.set(new TextEncoder().encode('tEXt'),4);chunk.set(data,8);let crc=0xffffffff;for(const byte of chunk.subarray(4,-4)){crc^=byte;for(let n=0;n<8;n++)crc=crc&1?0xedb88320^(crc>>>1):crc>>>1;}view.setUint32(chunk.length-4,(crc^0xffffffff)>>>0);const distinctPng=new Uint8Array(png.length+chunk.length);distinctPng.set(png.subarray(0,-12));distinctPng.set(chunk,png.length-12);distinctPng.set(png.subarray(-12),png.length-12+chunk.length);
 const primary=await offline.seal({bytes:distinctPng,filename:`original-${i}.png`,mimeType:'image/png'}),privateFile=new File([primary.artifactBytes],primary.filename,{type:primary.mimeType});
 const content=await r.composer.prepareConnectedComposerContent({ownerReceizId:owner,creatorUsername:username,assertCurrent(){},writeBlock:async(ref:any,bytes:Uint8Array)=>custody.writeBlock(ref,bytes),writeProtectedBlock:async(ref:any,bytes:Uint8Array)=>{protectedBlocks.set(ref.sha256,bytes.slice());},draft:{definition:{name:`Courier Original ${i}`,symbol:`COLD${i}`,units:'1000',description:'Three independent Originals',linkedProofDigest:null},kind:'image',title:`Courier Original ${i}`,description:'Three independent Originals',longForm:`Exact authored text ${i}`,files:[{id:'preview',role:'primary',file:new File([png],'preview.png',{type:'image/png'})}],protectedOriginal:{profileIdentity:uid,file:privateFile},collection:{allowOriginalDownload:true,allowDerivativeDownload:false,allowMomentRecordDownload:false,gateAudioPlayback:false,originalDownloadLimit:null,derivativeDownloadLimit:null,originalDownloadPriceCents:100000,derivativeDownloadPriceCents:null}}});
 const prepared=await r.composer.sealConnectedComposerContent({content,sealDocument,assertCurrent(){},writeBlock:async(ref:any,bytes:Uint8Array)=>custody.writeBlock(ref,bytes)});
 const admitted=await r.connectedComposer.admitConnectedComposerSource({file:prepared.artifact,ownerReceizId:owner,username,profileIdentity:uid,assertCurrent(){}});assert.equal(admitted.reference.artifactSha256,prepared.reference.artifactSha256);assert.ok(admitted.source.projection.bankAsset.composer.protectedOriginal);
 originals.push({digest:prepared.reference.artifactSha256,file:prepared.artifact,content,exact:new Uint8Array(await prepared.artifact.arrayBuffer())});
}
assert.equal(new Set(originals.map(x=>x.content.protectedOriginal.file.sha256)).size,3,'private Originals must not share the Native per-file transfer key');originals.sort((a,b)=>a.digest.localeCompare(b.digest));const byDigest=new Map(originals.map(x=>[x.digest,x]));let state:publication.AssetPublicationState|null=null;const readState=()=>state as publication.AssetPublicationState;
const gate=deferred(),privateEntered=deferred(),thirdPublicStarted=deferred(),publicAttempts:string[]=[],privateAttempts:string[]=[];const recover=mode==='failure'||mode==='lost-completion';let failPrivate=recover,puts=0,checks=0;const providerFinished=deferred(),recoveryFinished=deferred();const lifetime=new AbortController();let seedIndex=0,activePrivate=0,maxPrivate=0;
const receipt=(source:any)=>({status:'published' as const,artifactDigest:source.digest,operationCount:3,visibleChildCount:3});
// These fixtures create only the existing encrypted-checkpoint shape. They do
// not admit any public Source or stand in for the server receiver. All three
// Original files above have actually passed the existing SDK Source admission.
for(const source of originals){const published=seedIndex++<2;const api=publication.createAssetPublication({ownerReceizId:owner,assertOpen(){},lock:async run=>run(),read:async()=>state,write:async(next,previous)=>{assert.deepEqual(state,previous);state=structuredClone(next);},seal:async()=>source.file,retain:async()=>source.digest,restore:async()=>source.file,readIntent:async()=>({composer:source.content}),privateOriginalDelivery:async()=>()=>Promise.reject(Error('FIXTURE_SEED_PRIVATE_UNAVAILABLE')),publish:async()=>published?receipt(source):{status:'pending',code:'FIXTURE_PUBLIC_TRANSPORT_PENDING'}});await api.create({composer:source.content});}
assert.deepEqual(publication.readPendingAssetPublicationDigests(state,owner),originals.map(x=>x.digest));assert.equal(readState().pendingSources!.filter(x=>x.status==='published'&&x.privateOriginalDeliveryPending).length,2);
adoption.forgetAssetPublicationAdmissions();
const sourcePath=new URL('../src/receiz/native-identity.ts',import.meta.url);const nativeText=await readFile(sourcePath,'utf8'),file=ts.createSourceFile('native-identity.ts',nativeText,ts.ScriptTarget.Latest,true);const bodies=new Map<string,string>();
function find(node:ts.Node){if(ts.isFunctionDeclaration(node)&&node.name&&['createAsset','startAssetSignatureSync','runPrivateOriginalDelivery'].includes(node.name.text))bodies.set(node.name.text,node.getText(file));ts.forEachChild(node,find);}find(file);assert.ok(bodies.size===2||bodies.size===3);let prefix='';function findPool(node:ts.Node){if(ts.isVariableStatement(node)&&node.declarationList.declarations.some(x=>x.name.getText(file)==='privateOriginalDeliveries'))prefix=node.getText(file);ts.forEachChild(node,findPool);}findPool(file);
const replacements=[['./asset-publication','Promise.resolve(assetPublicationModule)'],['./identity-vault','Promise.resolve(vault)'],['./asset-publication-adoption','Promise.resolve(adoptionModule)'],['./asset-composer','Promise.resolve(assetComposer)'],['./asset-publication-runtime','Promise.resolve(nativeModule)']]as const;
let compiled=ts.transpileModule(prefix+'\n'+[...bodies.values()].join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;for(const[path,value]of replacements)compiled=compiled.replaceAll(`import('${path}')`,value);
const vault={loadAssetPublicationState:async()=>state,saveAssetPublicationState:async(_binding:any,next:any,previous:any)=>{assert.deepEqual(state,previous);state=structuredClone(next);}};
const nativeModule={loadAssetPublicationRuntime:async()=>r.connectedComposer};
const privateBucket='receiz-profile-originals-private';
const privateUploadPath=`/api/connect/profile/showcase/publication?applicationId=${BANK_APPLICATION_ID}&action=private-original-upload`;
vi.stubGlobal('fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
 const url=new URL(String(input),'https://bankeiz.test');
 if(url.origin==='https://bankeiz.test')return relayNativeAccount(new Request(url,init));
 if(url.origin==='https://fixture.supabase.co'){
  puts++;assert.equal(init?.method,'PUT');assert.equal(init?.credentials,'omit');
  const exact=new Uint8Array(await new Response(init?.body).arrayBuffer());
  const digest=await r.sha256ReceizBytes(exact);
  assert.equal(url.pathname,`/storage/v1/object/upload/sign/${privateBucket}/originals/${uid}/${digest}.png`,'private PUT carries exact sealed bytes');
  return new Response(null,{status:200});
 }
 assert.equal(url.href,'https://receiz.com'+privateUploadPath);
 assert.equal(new Headers(init?.headers).get('x-receiz-profile-username'),username);
 const body=JSON.parse(String(init?.body)),path=`originals/${uid}/${body.sha256Hex}.png`;
 const source=originals.find(x=>x.content.protectedOriginal.file.sha256===body.sha256Hex);assert.ok(source,'private transport must select one exact admitted Original');
 if(mode==='lost-completion'&&!failPrivate){
  assert.equal(body.action,undefined);
  if(++checks===3)recoveryFinished.resolve();
  return Response.json({ok:true,provider:'supabase',upload:{path,sha256Hex:body.sha256Hex,size:body.size,mime:body.mime,storage:{bucket:privateBucket,path},alreadyStored:true}});
 }
 if(body.action==='complete'){
  assert.equal(body.path,path);
  privateAttempts.push(source.digest);activePrivate++;maxPrivate=Math.max(maxPrivate,activePrivate);
  if(privateAttempts.length===2)privateEntered.resolve();if(privateAttempts.length===3)providerFinished.resolve();if(privateAttempts.length===6)recoveryFinished.resolve();
  try{await gate.promise;if(failPrivate)return Response.json({ok:false},{status:503});}finally{activePrivate--;}
 }
 return Response.json({ok:true,provider:'supabase',upload:{name:body.filename,path,sha256Hex:body.sha256Hex,size:body.size,mime:body.mime,storage:{bucket:privateBucket,path},...(!body.action?{signedUrl:`https://fixture.supabase.co/storage/v1/object/upload/sign/${privateBucket}/${path}?token=fixture`}:{})}});
});
const assertCurrent=()=>lifetime.signal.throwIfAborted();
const openPrivate=(module=r)=>module.connectedComposer.createConnectedAssetPublicationRuntime({identity:new Uint8Array(f.identity.bytes),passphrase:f.identity.phrase,account:{uid,username},assertCurrent,sealDocument:forbidden,resolveProtectedBlock:async(ref:any)=>protectedBlocks.get(ref.sha256)??null,
 fetchImpl:createAssetPublicationFetch({applicationId:BANK_APPLICATION_ID,username,profileIdentity:uid,assertCurrent,request:nativeFetch})});
let actualPrivate=await openPrivate();
const privateErrors:Array<{message:string}>=[];
const runtime={publish:async(file:File)=>{const digest=await r.sha256ReceizBytes(new Uint8Array(await file.arrayBuffer()));publicAttempts.push(digest);if(digest===originals[2].digest)thirdPublicStarted.resolve();return receipt(byDigest.get(digest));},deliverPrivateOriginal:async(file:File)=>{try{await actualPrivate.deliverPrivateOriginal(file);}catch(error){privateErrors.push({message:error instanceof Error?error.message:String(error)});throw error;}}};
const load=async(_binding:any,options:any)=>options.digests.map((digest:string)=>{const source=byDigest.get(digest)!;return{bytes:source.exact,filename:source.file.name};});
const names=['lifetime','binding','noteOpen','accountUid','knownWallet','presentationUsername','keyFile','publicAccountUsername','adoptionModule','assetPublicationModule','vault','nativeModule','loadDepositSources','sdk','retainCalendarOriginal','publishAssetSignature','validateAssetDefinition','assetComposer','unsigned','projectHeldDeposit','openComposedPublisher','openAssetPublicationRuntime','ownedSealer','assetDocumentSealer','holdProof','projectOwnedSource','heldSourceView'];
const values=[lifetime,binding,()=>lifetime.signal.throwIfAborted(),uid,null,username,{owner:{username}},publicAccountUsername,adoption,publication,vault,nativeModule,load,r,()=>{},forbidden,validateAssetDefinition,assetComposer,r.createReceizClient({applicationId:BANK_APPLICATION_ID,baseUrl:'https://receiz.com',fetchImpl:forbidden}),projectHeldDeposit,async()=>runtime,async()=>runtime,forbidden,forbidden,forbidden,forbidden,{invalidate(){}}];
const courier=new Function(...names,`let assetSignatureSync;${compiled};return{start:startAssetSignatureSync,done:()=>assetSignatureSync,retry:(digest)=>createAsset(null,undefined,false,undefined,undefined,digest),activePrivate:()=>typeof privateOriginalDeliveries==='undefined'?null:privateOriginalDeliveries.size};`)(...values);
courier.start();await privateEntered.promise;{await thirdPublicStarted.promise;await courier.done();if(mode==='normal'){courier.start();await courier.done();await courier.retry(originals[2].digest);}}await new Promise<void>(resolve=>setImmediate(resolve));const before={publicAttempts:[...publicAttempts],privateAttempts:[...privateAttempts],maxPrivate,thirdPublicPending:originals[2].digest,syncStillActive:!!courier.done(),privateEffects:[readState(),...readState().pendingSources??[]].filter(x=>x.privateOriginalDeliveryPending).length};
// Release only after capturing the disputed scheduling boundary. The current
// code then reaches the same third Source, proving this is not a bad fixture.
if(mode==='abort')lifetime.abort(Error('FIXTURE_ACCOUNT_CLOSED'));gate.resolve();await courier.done();if(mode!=='abort')await providerFinished.promise;for(let i=0;i<12;i++)await new Promise<void>(resolve=>setImmediate(resolve));
if(mode==='normal')assert.equal([readState(),...readState().pendingSources??[]].filter(x=>x.privateOriginalDeliveryPending).length,0,'successful private transfers retire only their effects');
const foreignErrors:string[]=[];
if(mode==='normal'){
 const other=await f.otherIdentity();for(const test of [{identity:new Uint8Array(f.identity.bytes),passphrase:f.identity.phrase,account:{uid:'foreign-account',username}},{identity:new Uint8Array(other.bytes),passphrase:other.phrase,account:{uid,username}}]){
  let requests=0;const foreign=await r.connectedComposer.createConnectedAssetPublicationRuntime({...test,assertCurrent(){},sealDocument:forbidden,resolveProtectedBlock:async(ref:any)=>protectedBlocks.get(ref.sha256)??null,fetchImpl:async()=>{requests++;throw Error('FOREIGN_PRIVATE_REQUEST_FORBIDDEN');}});
  await assert.rejects(foreign.deliverPrivateOriginal(originals[2].file),(error:Error)=>{foreignErrors.push(error.message);return /OWNER_MISMATCH/.test(error.message);});assert.equal(requests,0);
 }
}
const failedBeforeRecovery=recover?[readState(),...readState().pendingSources??[]].filter(x=>x.privateOriginalDeliveryPending).length:null;
if(recover){
 assert.equal(failedBeforeRecovery,3,'all failed private intents remain durable');const beforePublic=[...publicAttempts];failPrivate=false;actualPrivate=await openPrivate(await f.reloadRuntime());courier.start();await courier.done();await recoveryFinished.promise;for(let i=0;i<20;i++)await new Promise<void>(resolve=>setImmediate(resolve));assert.equal([readState(),...readState().pendingSources??[]].filter(x=>x.privateOriginalDeliveryPending).length,0,'cold native module resumes exact private-only custody');assert.deepEqual(publicAttempts,beforePublic,'private-only recovery never republishes public Source');
 if(mode==='lost-completion'){
  for(let wake=0;wake<12;wake++){courier.start();await courier.done();}
  assert.equal(checks,3,'one check per unconfirmed Original, none after receipt');
  assert.equal(puts,3,'only the three initial uploads');
  assert.deepEqual(publicAttempts,beforePublic);
  assert.deepEqual(publication.readPendingAssetPublicationDigests(state,owner),[]);
 }
}
const evidence={case:'actual current courier and createAsset: two stalled private-only checkpoints precede third genuine held Original public delivery',sdkIssuedOriginals:originals.map(x=>x.digest),distinctPrivateOriginalDigests:originals.map(x=>x.content.protectedOriginal.file.sha256),beforePrivateReleased:before,afterRelease:{publicAttempts,privateAttempts,privateErrors,foreignErrors,maxPrivate,failedBeforeRecovery,privateEffectsRemaining:[readState(),...readState().pendingSources??[]].filter(x=>x.privateOriginalDeliveryPending).length,mode},boundaries:'Genuine SDK Original Source admission/custody; actual extracted scheduler/createAsset and real checkpoint controller. Public/private HTTP transport ports only; no actual server append or deployed/phone claim.'};console.info(JSON.stringify(evidence));assert.equal(maxPrivate,2);{assert.equal(before.privateAttempts.length,2,'repeated wakes cannot execute a third private transfer while slots are occupied');assert.ok(before.publicAttempts.includes(originals[2].digest));assert.equal(readState().status,'published');if(mode==='abort')assert.equal(privateAttempts.length,2,'cancelled queued private work never begins');if(mode==='abort')assert.equal([readState(),...readState().pendingSources??[]].filter(x=>x.privateOriginalDeliveryPending).length,3,'failed/cancelled private work stays durable');}assert.ok(publicAttempts.includes(originals[2].digest),'fixture must reach third Source once private work is released');assert.ok(before.publicAttempts.includes(originals[2].digest),'independent third public Source must start while the first two optional private transfers remain stalled');

},120000);
