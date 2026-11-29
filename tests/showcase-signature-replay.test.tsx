// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {LiveAssets} from '../src/features/assets/LiveAssets';
import {acknowledgeAssetPublication,forgetAssetPublicationAdmissions,mergeAdmittedPublicAssets,retainAssetPublicationAdmission} from '../src/receiz/asset-publication-adoption';
import type {OpenIdentity} from '../src/receiz/native-identity';
import {parsePublicMarket} from '../src/receiz/public-market';
import {HeldOriginalDelivery} from '../src/features/assets/HeldOriginalDelivery';
import type {HeldDeposit} from '../src/receiz/deposit-source';

vi.mock('../src/features/market/PublicAssetDetail',()=>({PublicAssetDetail:()=>null}));
const {loadAssetPublicationState}=vi.hoisted(()=>({loadAssetPublicationState:vi.fn()}));
vi.mock('../src/receiz/identity-vault',async importOriginal=>({...await importOriginal<typeof import('../src/receiz/identity-vault')>(),loadAssetPublicationState}));
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const digest='a'.repeat(64),identityDigest='d'.repeat(64),accountUid='owner-uid',signatureHash='e'.repeat(64);
const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:digest,byteLength:2,filename:'original.receizbundle',mimeType:'application/vnd.receiz.bundle+json',bytes:{kind:'bytes',sha256:'b'.repeat(64),byteLength:2,contentByteLength:2,height:0}};
const originalUrl='/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference)});
const original={id:'imported-exact',assetTitle:'A held Original',showOnProfile:true,hasPbiSignature:true,pbiReceiptHash:signatureHash,importedSource:{reference},media:{kind:'image',originalDownloadSrc:originalUrl,originalDownloadSha256Hex:digest}};
const admitted={username:'artist',original,sourceReference:reference,firstPaint:null};
const unsignedCatalog=()=>parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'profile:artist:imported-exact',receizId:original.id,title:original.assetTitle,ownerUsername:'artist',ownerUserId:accountUid,ownerCreatedAt:'2026-01-01T00:00:00Z',profileOriginal:{...original,hasPbiSignature:false,pbiReceiptHash:undefined}}]}});
afterEach(()=>forgetAssetPublicationAdmissions());

it.each([{kind:'pending exact signature',account:accountUid,finish:false,replay:true},{kind:'delivered exact signature',account:accountUid,finish:true,replay:false},{kind:'another account’s signature',account:'another-uid',finish:false,replay:false}])('reopens only the $kind on selection',async({account,finish,replay})=>{
 retainAssetPublicationAdmission(admitted,{identityDigest,accountUid});
 if(finish)acknowledgeAssetPublication(digest,{status:'published',artifactDigest:'c'.repeat(64),operationCount:2,visibleChildCount:1},signatureHash);
 const showcase=mergeAdmittedPublicAssets(unsignedCatalog()).items;
 expect(showcase[0]).toMatchObject({originalDigest:digest,hasPbiSignature:true,pbiReceiptHash:signatureHash});
 const retry=vi.fn(),identity={username:'artist',binding:{keyId:'key',artifactSha256:identityDigest,artifactOwnerReceizId:'artist.receiz.id'},walletReceivingAddress:()=>account,retryAssetSignatureOnOpen:retry} as unknown as OpenIdentity;
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<LiveAssets identity={identity} active revision={0} showcase={showcase} source={{sources:[],busy:false,error:''}} onOpen={()=>{}}/>));
  expect(retry).not.toHaveBeenCalled();
  await act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent?.includes(original.assetTitle))!.click());
  if(replay)expect(retry).toHaveBeenCalledExactlyOnceWith(digest,undefined,showcase[0]!.originalUrl);
  else expect(retry).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});

it('resumes only the selected dismissed Original, then retries its saved signature',async()=>{
 const owner='artist.receiz.id',onRefresh=vi.fn(),retryAssetSignatureOnOpen=vi.fn(),publishAssetToMarket=vi.fn();
 const source:HeldDeposit={digest,kind:'proof',status:'held-proof',title:'Saved song',filename:'original.receizbundle',bytes:new Uint8Array([1]),pulse:'10'};
 const checkpoint={schema:'bank.asset-publication.v1',ownerReceizId:owner,intentDigest:'b'.repeat(64),sourceDigest:digest,filename:source.filename,mimeType:'application/vnd.receiz.bundle+json',status:'pending',creationDismissed:true,pbiReceiptHash:signatureHash,receipt:{status:'pending',code:'BANK_ASSET_PUBLICATION_AUTHORIZATION_UNAVAILABLE'}};
 loadAssetPublicationState.mockResolvedValue(checkpoint);
 const retryAssetPublication=vi.fn(async()=>({...source,publication:{status:'published' as const}}));
 const identity={binding:{artifactSha256:identityDigest,artifactOwnerReceizId:owner},username:'artist',retryAssetPublication,retryAssetSignatureOnOpen,publishAssetToMarket} as unknown as OpenIdentity;
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<HeldOriginalDelivery identity={identity} source={source} onRefresh={onRefresh}/>));
  await act(async()=>{await vi.waitFor(()=>expect(loadAssetPublicationState).toHaveBeenCalledOnce());});
  expect(host.textContent).toContain('BANK_ASSET_PUBLICATION_AUTHORIZATION_UNAVAILABLE');
  expect(retryAssetPublication).not.toHaveBeenCalled();
  await act(async()=>host.querySelector('button')!.click());
  expect(retryAssetPublication).toHaveBeenCalledExactlyOnceWith(digest);
  expect(retryAssetSignatureOnOpen).toHaveBeenCalledExactlyOnceWith(digest,source);
  expect(publishAssetToMarket).not.toHaveBeenCalled();
  expect(host.textContent).toContain('Public delivery confirmed.');
  expect(onRefresh).toHaveBeenCalledOnce();
 }finally{act(()=>root.unmount());}
});
