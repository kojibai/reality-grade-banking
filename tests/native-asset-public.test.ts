import './helpers/held-kai';
import {expect,it,vi} from 'vitest';
import {generateKeyPairSync,sign} from 'node:crypto';
import {canonicalizeReceizV122} from '@receiz/sdk';
import {inspectNativeAssetHolding,verifyNativeAssetPublicSignature,inspectNativeAssetPublicProjection,NATIVE_ASSET_PUBLIC_DOMAIN} from '../src/receiz/native-asset-holding-protocol';
import {readRetainedHolding,openNativeAssetHoldingFile} from '../src/receiz/native-asset-holding';
import {NATIVE_ASSET_HOLDING_DOMAIN,verifyNativeAssetHoldingSignature} from '../src/receiz/native-asset-holding-protocol';
import {openNativeAssetPublic} from '../src/receiz/native-asset-public';
import {conformanceOfflineFixture} from './helpers/conformance-offline-sealer';

const synthetic=vi.hoisted(()=>({roots:new Map<string,unknown>(),sdk:null as unknown}));
vi.mock('../native/receiz/packages/receiz-sdk/src/verifier/roots',async importOriginal=>({
 ...await importOriginal<Record<string,unknown>>(),receizCurrentPinnedSignatureV4Roots:()=>synthetic.roots,
}));
vi.mock('../src/receiz/client',()=>({loadReceiz:async()=>synthetic.sdk}));
it('verifies only a closed public asset snapshot and rejects private fields, tampering and private holding reads',async()=>{
 const pair=generateKeyPairSync('ed25519'),kid='test.public.asset',root={kid,alg:'Ed25519' as const,publicKeyRawB64u:pair.publicKey.export({format:'jwk'}).x!,status:'active' as const};
 const payload={schema:'receiz.bank.native-asset-public.v1',domain:NATIVE_ASSET_PUBLIC_DOMAIN,issuerRootKid:kid,asset:{id:'a'.repeat(64),definition:{name:'A complete work',symbol:'WORK',supplyMicro:'10000000',description:'The original work',linkedProofDigest:'b'.repeat(64)},supplyMicro:'10000000',backingRail:'reserve',backingUsdCents:'100',backingPhiMicro:'500000',status:'active',issuanceSourceSha256:'c'.repeat(64),headSourceSha256:'c'.repeat(64),headKaiUPulse:'100000000'},issuedAtKaiUPulse:'100000001'};
 const certificate={...payload,rootSignature:{kid,alg:'Ed25519',sig:sign(null,Buffer.from(canonicalizeReceizV122(payload)),pair.privateKey).toString('base64url')}};
 expect(await verifyNativeAssetPublicSignature(certificate,new Map([[kid,root]]))).toEqual(certificate);
 expect(()=>inspectNativeAssetHolding(certificate)).toThrow();expect(()=>inspectNativeAssetPublicProjection({...certificate,holder:{accountId:'private'}})).toThrow();
 expect(await verifyNativeAssetPublicSignature({...certificate,asset:{...certificate.asset,backingUsdCents:'101'}},new Map([[kid,root]]))).toBeNull();
 expect(await verifyNativeAssetPublicSignature({...certificate,asset:{...certificate.asset,quantityMicro:'1'}},new Map([[kid,root]]))).toBeNull();
});

it('opens the exact signed asset-coordinate certificate used by connected currency publication',async()=>{
 const fixture=await conformanceOfflineFixture({account:true,composer:true}),sdk=fixture.runtime;
 synthetic.roots=new Map(fixture.roots.map(root=>[root.kid,root]));synthetic.sdk=sdk;
 const seal=await sdk.createBankNativeNoteSealer({enrollment:await fixture.store.load(),resources:fixture.resources});
 const id='a'.repeat(64),issuedAtKaiUPulse=String(sdk.receizKaiNow().uPulse);
 const authoredSource={schema:'receiz.imported-proof-source.v1',artifactSha256:'b'.repeat(64),byteLength:2,filename:'authored.receizbundle',
  mimeType:'application/vnd.receiz.bundle+json',bytes:{kind:'bytes',sha256:'e'.repeat(64),byteLength:2,contentByteLength:2,height:0}};
 const payload={schema:'receiz.bank.native-asset-public.v1',domain:NATIVE_ASSET_PUBLIC_DOMAIN,issuerRootKid:fixture.roots[0].kid,
  asset:{id,definition:{name:'Spotlight',symbol:'SPT',supplyMicro:'1000000',description:'The existing Original',linkedProofDigest:authoredSource.artifactSha256},
   supplyMicro:'1000000',backingRail:'reserve',backingUsdCents:'0',backingPhiMicro:'0',status:'active',
   currency:{policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'3',preset:'currency',issuerControls:true,quantityIncrementMicro:'1000'},
    issuerAccountId:'00000000-0000-4000-8000-000000000001',salesPaused:false,availableQuantityMicro:'1000000',
    liquidityReserveUsdCents:'0',liquidityReservePhiMicro:'0',liquiditySettlementPhiMicro:'0'},
   issuanceSourceSha256:'c'.repeat(64),headSourceSha256:'c'.repeat(64),headKaiUPulse:issuedAtKaiUPulse},issuedAtKaiUPulse};
 const signature=await fixture.signFinancial(new TextEncoder().encode(canonicalizeReceizV122(payload)));
 const certificate={...payload,rootSignature:{kid:signature.kid,alg:signature.alg,sig:signature.sig}};
 const fileBytes=new TextEncoder().encode(canonicalizeReceizV122(certificate));
 const sealFor=async(ownerReceizId:string)=>(await seal({fileBytes,filename:'native-asset-public.json',mime:'application/json',kaiUpulse:issuedAtKaiUPulse,
  options:{forceBundleEnvelope:true,nativeRecordSeal:{ownerReceizId,recordId:'record:'+await sdk.sha256ReceizBytes(fileBytes)}}})).artifactBytes as Uint8Array;
 const exact=await sealFor(id);
 const artifactSha256=await sdk.sha256ReceizBytes(exact);
 await expect(openNativeAssetPublic(exact)).resolves.toEqual({certificate,artifactSha256});
 const ownerReceizId='artist.receiz.id';
 const owner={keyId:'d'.repeat(64),artifactOwnerReceizId:ownerReceizId};
 const holding={...payload,schema:'receiz.bank.native-asset-holding.v1',domain:NATIVE_ASSET_HOLDING_DOMAIN,
  holder:{accountId:'00000000-0000-4000-8000-000000000001',receizId:ownerReceizId,keyId:owner.keyId,authorizationHead:'e'.repeat(64),walletHead:'f'.repeat(64)},
  asset:{...payload.asset,quantityMicro:'1000000',lockedAskQuantityMicro:'0',currency:{...payload.asset.currency,availableQuantityMicro:'0',liquidityReserveUsdCents:'3',liquidityReservePhiMicro:'3000'}}};
 const {kid,alg,sig}=await fixture.signFinancial(new TextEncoder().encode(canonicalizeReceizV122(holding)));
 const rootSignature={kid,alg,sig};
 const signedHolding={...holding,rootSignature};
 expect(inspectNativeAssetHolding(signedHolding)).toEqual(signedHolding);
 expect(await verifyNativeAssetHoldingSignature(signedHolding)).toEqual(signedHolding);
 const raw=new TextEncoder().encode(canonicalizeReceizV122(signedHolding));
 const saved=await seal({fileBytes:raw,filename:'holding.json',mime:'application/json',kaiUpulse:issuedAtKaiUPulse,
  options:{forceBundleEnvelope:true,nativeRecordSeal:{ownerReceizId,recordId:'record:'+await sdk.sha256ReceizBytes(raw)}}});
 const file=new File([new Uint8Array(saved.artifactBytes)],'holding.receizbundle',{type:'application/vnd.receiz.bundle+json'});
 const clock=vi.fn(()=>{throw Error('KAI_RECONNECT_REQUIRED');});
 synthetic.sdk={...sdk,canonicalizeReceizV122,receizKaiNow:clock};
 try{
  const opened=await (await import('../src/receiz/proof-capture')).openCanonicalProofFile(file);
  expect(opened.sealedArtifact.kind).toBe('receiz.native-record-seal');
  expect(opened.sealedArtifact.continuity).toMatchObject({ownerReceizId,recordId:'record:'+opened.verifiedPayload.sha256});
  expect(String(opened.verification.bundle?.kaiPulseEternal)).toBe(String(BigInt(issuedAtKaiUPulse)/1000000n));
  expect((await readRetainedHolding(file,owner)).deposit.nativeAsset?.quantityMicro).toBe('1000000');
  await expect(readRetainedHolding(file,{...owner,keyId:'b'.repeat(64)})).rejects.toThrow('BANK_ASSET_HOLDING_UNVERIFIED');
  expect(clock).not.toHaveBeenCalled();
  await expect(openNativeAssetHoldingFile(file,owner)).rejects.toThrow('KAI_RECONNECT_REQUIRED');
  expect(clock).toHaveBeenCalledOnce();
 }finally{synthetic.sdk=sdk;}
 const content=new Blob([JSON.stringify({schema:'receiz.bank.asset-content.v2',ownerReceizId,title:'Spotlight',description:'The existing Original',
  kind:'moment',longForm:'',files:[],nativeAsset:{authoredSource,publicCertificateB64u:sdk.receizBase64UrlEncode(exact),publicCertificateSha256:artifactSha256}})],{type:'application/json'});
 await expect(sdk.readBankAssetContent(content,ownerReceizId)).resolves.toMatchObject({nativeAsset:{id,publicCertificateSha256:artifactSha256,currency:{symbol:'SPT',preset:'currency',priceUsdCentsPerUnit:'3'}}});
 await expect(openNativeAssetPublic(await sealFor('d'.repeat(64)))).rejects.toThrow('BANK_NATIVE_ASSET_PUBLIC_UNVERIFIED');
},60000);

it('reopens the same sealed currency history and Activity offline without using current Kai as a history gate',async()=>{
 const {createNativeAssets,verifyNativeAssetSource}=await import('../src/receiz/native-asset');
 const {nativeAssetChallenge}=await import('../src/receiz/native-asset-protocol');
 const {BANK_APPLICATION_ID}=await import('../src/receiz/config');
 const {includeCurrencyReceipts}=await import('../src/features/ledger/currency-records');
 const {createHeldSourceView}=await import('../src/receiz/held-source-view');
 const fixture=await conformanceOfflineFixture({account:true,composer:true}),sdk=fixture.runtime;
 synthetic.roots=new Map(fixture.roots.map(root=>[root.kid,root]));
 const seal=await sdk.createBankNativeNoteSealer({enrollment:await fixture.store.load(),resources:fixture.resources});
 const keyId='d'.repeat(64),ownerReceizId='artist.receiz.id',assetId='c'.repeat(64),base=BigInt(sdk.receizKaiNow().uPulse);
 const checkpoint=async(n:number)=>{
  const transactionId=crypto.randomUUID(),kai=String(base+BigInt(n)*1000000n),digest=String(n).repeat(64);
  const review={schema:'receiz.bank.native-asset-review.v1',keyId,planDigest:'e'.repeat(64),
   request:{schema:'bankeiz.operation-request.v1',applicationId:BANK_APPLICATION_ID,requestId:crypto.randomUUID(),actorReceizId:ownerReceizId,
     kind:'buy-currency',assetId,quantityMicro:'1000000'},
   terms:{assetDigest:'a'.repeat(64),recipient:null,expiresAtKaiUPulse:Number(base)+100000000,quantityMicro:'1000000',
     debitUsdCents:'1',debitPhiMicro:'1000',creditUsdCents:'0',creditPhiMicro:'0',feeUsdCents:'0',
     fundingComponents:[{rail:'reserve',amountUsdCents:'1',amountPhiMicro:'1000'}]}} as const;
  const challengeB64Url=nativeAssetChallenge(review);
  const payload={schema:'receiz.bank.native-asset-receipt.v1',domain:'receiz.bank.native-asset.root-signature.v1',issuerRootKid:fixture.roots[0].kid,
   review,transactionId,kaiUPulse:kai,issuedAtKaiUPulse:kai,nativeAssetSourceSha256:digest,
   actorAfter:{balancePhiMicro:'0',reserveUsdCents:'0',reserveBackingPhiMicro:'0'},
   assetAfter:{id:assetId,sourceSha256:digest,status:'active',ownerQuantityMicro:String(n*1e6),supplyMicro:String(n*1e6),
    backingRail:'reserve',backingUsdCents:'0',backingPhiMicro:'0',currency:{policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'1',
     preset:'currency',issuerControls:true,issueOnPurchase:true,neuronSpreadBps:50},
     issuerAccountId:'00000000-0000-4000-8000-000000000001',salesPaused:false,availableQuantityMicro:'0',
     liquidityReserveUsdCents:String(n),liquidityReservePhiMicro:String(n*1000),liquiditySettlementPhiMicro:'0'}}};
  const bytes=(value:unknown)=>new TextEncoder().encode(canonicalizeReceizV122(value));
  const {kid,alg,sig}=await fixture.signFinancial(bytes(payload));
  const {artifactBytes}=await seal({fileBytes:bytes({...payload,rootSignature:{kid,alg,sig}}),filename:'native-asset.json',mime:'application/json',kaiUpulse:kai,
   options:{forceBundleEnvelope:true,nativeRecordSeal:{ownerReceizId,recordId:transactionId}}});
  const source={schema:'receiz.bank.native-asset-result.v1',status:'committed',source:{filename:'native-asset.receizbundle',
   mimeType:'application/vnd.receiz.bundle+json',exactBytesB64u:sdk.receizBase64UrlEncode(artifactBytes),artifactSha256:await sdk.sha256ReceizBytes(artifactBytes)}};
  return {state:'committed',prepared:{...review,ticket:'cc1.test',challengeB64Url},consentProof:{keyId,challengeB64Url},source};
 };
 const first=await checkpoint(1),second=await checkpoint(2);
 const clock=vi.fn(()=>{throw Error('KAI_RECONNECT_REQUIRED');});
 const clients=vi.fn(sdk.createReceizClient);
 synthetic.sdk={...sdk,canonicalizeReceizV122,createReceizClient:clients,receizKaiNow:clock};
 const read=vi.fn(async()=>structuredClone({schema:'bank.native-assets.v1',history:[first],current:second}));
 const reject=async()=>{throw Error('unexpected external read or write');};
 const open=()=>{
  const api=createNativeAssets({ownerReceizId,keyId,assertOpen(){},store:{read,write:reject},lock:run=>run(),request:reject,sign:reject});
  return createHeldSourceView({assertOpen(){},read:api.readConnectedCurrencyReceipts});
 };
 try{
  const view=open();
  const receipts=await view.read() as import('../src/receiz/currency-observations').CurrencySnapshot;
  expect(await view.read()).toBe(receipts);
  expect(read).toHaveBeenCalledOnce();
  expect(clients).toHaveBeenCalledTimes(2);
  expect(receipts.observations?.get(assetId)?.map(row=>row.quantity)).toEqual([1000000n,2000000n]);
  const activity=includeCurrencyReceipts([],receipts,[]);
  expect(activity).toMatchObject([{details:{currency:{symbol:'NEU'}}},{details:{currency:{symbol:'NEU'}}}]);
  expect(await open().read()).toEqual(receipts);
  expect(clients).toHaveBeenCalledTimes(4);
  expect(clock).not.toHaveBeenCalled();
  read.mockResolvedValueOnce({schema:'bank.native-assets.v1',history:[second],current:first});
  const restored=await open().read() as typeof receipts;
  expect(restored.observations?.get(assetId)).toEqual(receipts.observations?.get(assetId));
  expect(restored[0].assetAfter.ownerQuantityMicro).toBe('2000000');
  expect(includeCurrencyReceipts(activity.slice(0,1),restored,[])).toEqual(activity);
  expect(clients).toHaveBeenCalledTimes(6);
  // A receipt from another device need not be present on this device.
  // Both admitted debits survive the gap without pricing the extra units.
  const fourth=await checkpoint(4);
  read.mockResolvedValueOnce({schema:'bank.native-assets.v1',history:[fourth],current:first});
  const mixed=open(),snapshot=await mixed.read() as typeof receipts;
  expect(snapshot.observations?.get(assetId)?.at(-1)).toMatchObject({
    quantity:4000000n,basis:null,partial:{quantity:2000000n,cost:2n}});
  expect(await mixed.read()).toBe(snapshot);
  expect(clients).toHaveBeenCalledTimes(8);
  expect(clock).not.toHaveBeenCalled();
  const recovery=createNativeAssets({ownerReceizId,keyId,assertOpen(){},store:{read,write:reject},lock:run=>run(),request:reject,sign:reject}).recovery;
  expect(await recovery.status()).toMatchObject({state:'committed'});
  expect(await recovery.resolve()).toMatchObject({status:'committed',nativeAssetSource:second.source});
  expect(clock).not.toHaveBeenCalled();
  await expect(verifyNativeAssetSource(second.source)).rejects.toThrow('KAI_RECONNECT_REQUIRED');
  expect(clock).toHaveBeenCalledOnce();
  const altered=structuredClone(first);
  altered.source.source.artifactSha256='0'.repeat(64);
  read.mockResolvedValueOnce({schema:'bank.native-assets.v1',history:[altered],current:second});
  await expect(open().read()).rejects.toThrow('BANK_ASSET_SOURCE_INVALID');
 }finally{synthetic.sdk=sdk;}
},60000);

it('reopens signed payment outcomes locally and still checks current Kai on admission',async()=>{
 const {createNativePayments,verifyNativePaymentSource}=await import('../src/receiz/native-payment');
 const {PAYMENT_DOMAIN,nativePaymentChallenge}=await import('../src/receiz/native-payment-protocol');
 const {BANK_APPLICATION_ID}=await import('../src/receiz/config');
 const fixture=await conformanceOfflineFixture({account:true,composer:true}),sdk=fixture.runtime;
 synthetic.roots=new Map(fixture.roots.map(root=>[root.kid,root]));
 const seal=await sdk.createBankNativeNoteSealer({enrollment:await fixture.store.load(),resources:fixture.resources});
 const keyId='d'.repeat(64),ownerReceizId='sender.receiz.id',transactionId=crypto.randomUUID(),kai=String(sdk.receizKaiNow().uPulse);
 const review={schema:'receiz.bank.native-payment-review.v1',keyId,planDigest:'b'.repeat(64),
  request:{schema:'bankeiz.operation-request.v1',applicationId:BANK_APPLICATION_ID,requestId:crypto.randomUUID(),actorReceizId:ownerReceizId,
   kind:'send-value',rail:'reserve',amountUsdCents:'400',recipient:'receiver.receiz.id'},
  terms:{debitUsdCents:'400',debitPhiMicro:'2000000',creditUsdCents:'0',creditPhiMicro:'0',feeUsdCents:'0',
   quantityMicro:'0',assetDigest:null,recipient:'receiver.receiz.id',expiresAtKaiUPulse:Number(kai)+100000000}} as const;
 const payload={schema:'receiz.bank.native-payment-receipt.v1',domain:PAYMENT_DOMAIN,issuerRootKid:fixture.roots[0].kid,review,transactionId,
  kaiUPulse:kai,issuedAtKaiUPulse:kai,nativeTransferSourceSha256:'c'.repeat(64),senderAfter:{balancePhiMicro:'3000000',reserveUsdCents:'600',reserveBackingPhiMicro:'3000000'}};
 const bytes=(value:unknown)=>new TextEncoder().encode(canonicalizeReceizV122(value));
 const {kid,alg,sig}=await fixture.signFinancial(bytes(payload));
 const {artifactBytes}=await seal({fileBytes:bytes({...payload,rootSignature:{kid,alg,sig}}),filename:'native-payment.json',mime:'application/json',
  kaiUpulse:kai,options:{forceBundleEnvelope:true,nativeRecordSeal:{ownerReceizId,recordId:transactionId}}});
 const source={schema:'receiz.bank.native-payment-result.v1',status:'committed',source:{filename:'native-payment.receizbundle',
  mimeType:'application/vnd.receiz.bundle+json',exactBytesB64u:sdk.receizBase64UrlEncode(artifactBytes),artifactSha256:await sdk.sha256ReceizBytes(artifactBytes)}};
 const challengeB64Url=nativePaymentChallenge(review);
 const current={state:'committed',prepared:{...review,ticket:'test',challengeB64Url},consentProof:{keyId,challengeB64Url},source};
 const clock=vi.fn(()=>{throw Error('KAI_RECONNECT_REQUIRED');});
 synthetic.sdk={...sdk,canonicalizeReceizV122,receizKaiNow:clock};
 const reject=async()=>{throw Error('unexpected external read or write');};
 const read=async()=>structuredClone({schema:'bank.native-payments.v1',history:[],current});
 const {recovery}=createNativePayments({ownerReceizId,keyId,assertOpen(){},store:{read,write:reject},lock:run=>run(),request:reject,sign:reject});
 try{
  expect(await recovery.status()).toMatchObject({state:'committed'});
  expect(await recovery.resolve()).toMatchObject({nativePaymentSource:source});
  expect(JSON.parse(new TextDecoder().decode((await recovery.exportRecovery()).bytes))).toEqual(source);
  expect(clock).not.toHaveBeenCalled();
  await expect(verifyNativePaymentSource(source)).rejects.toThrow('KAI_RECONNECT_REQUIRED');
  expect(clock).toHaveBeenCalledOnce();
 }finally{synthetic.sdk=sdk;}
},60000);
