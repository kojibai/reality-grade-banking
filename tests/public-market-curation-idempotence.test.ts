import {expect,it,vi} from 'vitest';
import {curatePublicMarketMembership} from '../server/public-market';
import {PUBLIC_DISPLAY_POLICY,preparePublicMarketRenderMaterial} from '../server/public-market-preparation';
import {publicMarketRecord} from '../src/receiz/public-network';
import {parsePublicMarket,readPublicProofPresentation} from '../src/receiz/public-market';

const digest='a'.repeat(64),claim='b'.repeat(64),receipt='c'.repeat(64),artifact=`https://receiz.com/api/proof-material/packages/${digest}/artifact`;
function source(){
 const rows=['image','audio','video','pdf','moment'].map((kind,index)=>{const id=`public-${kind}`,media=kind==='moment'?null:{kind,src:kind==='pdf'?`https://receiz.com/api/profile/originals/media?receizId=${id}&slot=preview`:kind==='image'?`https://receiz.com/api/profile/originals/media?receizId=${id}&slot=preview`:undefined,audioCoverSrc:kind==='audio'?`https://receiz.com/api/profile/originals/media?receizId=${id}&slot=audioCover`:undefined,videoPosterSrc:kind==='video'?`https://receiz.com/api/profile/originals/media?receizId=${id}&slot=videoPoster`:undefined,epubCoverSrc:kind==='pdf'?`https://receiz.com/api/profile/originals/media?receizId=${id}&slot=epubCover`:undefined,gateAudioPlayback:false,playbackSrc:kind==='video'?`https://receiz.com/api/profile/originals/media?receizId=${id}&slot=playback`:undefined,playbackMime:kind==='video'?'video/mp4':undefined,originalDownloadMime:kind==='audio'?'audio/mpeg':kind==='video'?'video/mp4':kind==='pdf'?'application/pdf':'image/png',originalDownloadSrc:`https://receiz.com/api/profile/originals/download?receizId=${id}&kind=original`,originalDownloadSha256Hex:digest,sha256Hex:'d'.repeat(64),receiptTzMinutesEast:330,material:{sealedArtifactSha256Hex:digest,proofObjectUrl:`https://receiz.com/v/synthetic/12345678/14700000#material=rmc1:${digest}`,privateSession:'omit-private-field'},privateSession:'omit-private-field'};
 return{id,receizId:id,title:`Public ${kind}`,summary:'Public description',visibility:'public',ownerUsername:'synthetic_owner',ownerDisplayName:'Synthetic owner',ownerAvatarUrl:'https://receiz.com/artwork/synthetic-owner.png',canonicalHref:`https://receiz.com/synthetic_owner/verified/${id}`,verifyHref:'https://receiz.com/v/synthetic/12345678/14700000?a=12345678&ms=1793700000000',pulse:'14700000',createdAt:'2026-11-03T00:00:00Z',valueUsd:100+index,livePulseSeed:{kind:'sigil',claimPulse:14700000,beat:2,stepIndex:3,creatorVerified:true},privateWallet:'omit-private-field',profileOriginal:{code:'12345678',pulse:'14700000',verifyPath:'/v/synthetic/12345678/14700000',claimHashHex:claim,hasPbiSignature:true,pbiReceiptHash:receipt,recordCardMediaSha256Hex:'e'.repeat(64),recordMediaSha256Hex:'f'.repeat(64),proof:{circuit:'public-circuit',groth16Id:'public-groth16',poseidon:'public-poseidon',privateSession:'omit-private-field'},originalCreator:{userId:'public-creator',username:'synthetic_creator',displayName:'Synthetic creator',privateEmail:'omit-private-field'},sourceProvenance:{sourceArtifactSha256:digest,payloadSha256:'1'.repeat(64),sourceIdentity:{artifactId:'public-artifact',namespace:'public-namespace',genesisOwnerReceizId:'synthetic_creator.receiz.id'},privateKey:'omit-private-field'},longForm:kind==='audio'?{title:'Public lyrics',text:'The complete public work.',sha256Hex:'2'.repeat(64),privateField:'omit-private-field'}:undefined,attachments:[{id:'public-attachment',name:'Public source',src:'/v/synthetic/12345678/14700000',downloadName:'source.json',sha256Hex:'3'.repeat(64),privateSession:'omit-private-field'}],media,privateSigner:'omit-private-field'}};});
 return{ok:true,transport:{generatedAt:'2026-11-05T10:00:00Z',publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:rows.length,revision:'synthetic-public'},publicOriginals:rows,wallet:{privateValue:'omit-private-field'}}};
}
const selected=()=>JSON.parse(JSON.stringify(curatePublicMarketMembership(source()))) as ReturnType<typeof source>;
it('keeps the same selected public media and proof facts when an already-curated membership crosses the boundary again',()=>{
 const first=selected(),second=curatePublicMarketMembership(structuredClone(first));
 expect(first.transport.publicOriginals.find(x=>x.receizId==='public-audio')!.profileOriginal).toMatchObject({mediaKind:'audio',artworkUrl:'https://receiz.com/api/profile/originals/media?receizId=public-audio&slot=audioCover',longForm:{text:'The complete public work.'},playback:{url:artifact,mimeType:'audio/mpeg'},readingTzMinutesEast:330,media:{material:{sealedArtifactSha256Hex:digest,originalArtifactSrc:artifact}}});
 expect(second).toEqual(first);expect(curatePublicMarketMembership(structuredClone(second))).toEqual(first);expect(JSON.stringify(second)).not.toContain('omit-private-field');
 const catalog=parsePublicMarket(second);expect(catalog.complete).toBe(true);expect(catalog.items).toHaveLength(5);expect(catalog.items.filter(x=>x.artworkUrl)).toHaveLength(4);expect(catalog.items.every(x=>x.originalCreator?.username==='synthetic_creator'&&x.hasPbiSignature&&x.pbiReceiptHash===receipt)).toBe(true);
});
it('keeps existing document, playback, creator, claim, provenance, valuation and quote data through the real accepted-delta preparation path without another read',async()=>{
 const inventory={schema:'receiz.market.share-inventory.v1',marketItemId:'public-audio',assetId:'public-audio',family:'generic',quantityScope:'canonical-asset',observedAtKaiUPulse:'14710000000000',outstandingShareQuantityMicro:'5000000',positionsMicro:'3000000',certificatesMicro:'2000000',reservedBuyMicro:'0',availableShareQuantityMicro:'7000000',availability:'quote-capacity',releaseCapitalization:{kaiUPulse:'14700000000000',unitPriceUsdCents:'25000',outstandingShareQuantityMicro:'0',availableShareQuantityMicro:'12000000',modelVersion:'market-share-quote-v1'}};
 const membership=selected(),snapshot={ok:true,data:{schema:'receiz.market.public-snapshot.v1',liveMarkets:[{itemId:'public-audio',visibility:'public',priceUsd:250,quoteUsdPerPhi:2,changePct:5,chart:[{value:2},{value:3}],shareInventory:inventory}]}},before=parsePublicMarket(membership,snapshot),read=vi.fn(()=>{throw Error('UNEXPECTED_PUBLIC_READ');});
 expect(before.items.find(x=>x.assetId==='public-audio')).toMatchObject({priceUsd:250,chart:[4,6],shareInventory:inventory});
 const next=await preparePublicMarketRenderMaterial({previousMaterial:JSON.stringify({publicDisplayPolicy:PUBLIC_DISPLAY_POLICY,membership,snapshot}),membership:structuredClone(membership),read}),value=JSON.parse(next.material);
 expect(value.membership).toEqual(membership);expect(parsePublicMarket(value.membership,value.snapshot)).toEqual(before);expect(read).not.toHaveBeenCalled();expect(JSON.stringify(value)).not.toContain('omit-private-field');
});
it('revalidates normalized media locators without copying arbitrary hosts or private fields',()=>{
 const input=selected(),row=input.transport.publicOriginals.find(x=>x.receizId==='public-audio')!;
 Object.assign(row.profileOriginal,{artworkUrl:'https://private.example/omit-private-field.png',playback:{url:'https://private.example/omit-private-field.mp3',mimeType:'audio/mpeg'},documentUrl:'https://private.example/omit-private-field.pdf'});
 const result=curatePublicMarketMembership(input),profile=(result.transport as {publicOriginals:Array<{receizId:string;profileOriginal:Record<string,unknown>}>}).publicOriginals.find(x=>x.receizId==='public-audio')!.profileOriginal;
 expect(profile.artworkUrl).toBeNull();expect(profile.playback).toBeNull();expect(profile.documentUrl).toBeNull();expect(JSON.stringify(result)).not.toContain('private.example');expect(JSON.stringify(result)).not.toContain('omit-private-field');
});
it('preserves an explicit unknown reading timezone and rejects an invalid normalized timezone',()=>{
 const input=selected(),row=input.transport.publicOriginals.find(x=>x.receizId==='public-audio')!;
 Object.assign(row.profileOriginal,{readingTzMinutesEast:null});const unknown=curatePublicMarketMembership(structuredClone(input));
 expect((unknown.transport as typeof input.transport).publicOriginals.find(x=>x.receizId==='public-audio')!.profileOriginal).toHaveProperty('readingTzMinutesEast',null);
 Object.assign(row.profileOriginal,{readingTzMinutesEast:1000});const invalid=curatePublicMarketMembership(input);
 expect((invalid.transport as typeof input.transport).publicOriginals.find(x=>x.receizId==='public-audio')!.profileOriginal).toHaveProperty('readingTzMinutesEast',undefined);
});
it('keeps the existing raw media kind and cover priority before falling back to already-selected normalized fields',()=>{
 const input=source(),image=input.transport.publicOriginals.find(x=>x.receizId==='public-image')!,moment=input.transport.publicOriginals.find(x=>x.receizId==='public-moment')!;
 Object.assign(image.profileOriginal,{mediaKind:'video',artworkUrl:'https://receiz.com/artwork/older-selected.png'});Object.assign(moment.profileOriginal,{mediaKind:'image'});
 const first=curatePublicMarketMembership(input),rows=(first.transport as typeof input.transport).publicOriginals;
 expect(rows.find(x=>x.receizId==='public-image')!.profileOriginal).toMatchObject({mediaKind:'image',artworkUrl:'https://receiz.com/api/profile/originals/media?receizId=public-image&slot=preview'});
 expect(rows.find(x=>x.receizId==='public-moment')!.profileOriginal).toMatchObject({mediaKind:'moment',media:null});
 expect(curatePublicMarketMembership(JSON.parse(JSON.stringify(first)))).toEqual(JSON.parse(JSON.stringify(first)));
});

it('carries the enclosing canonical Source through anonymous delivery independently of a protected media digest',()=>{
 const canonical='4'.repeat(64),payload='5'.repeat(64),reference={schema:'receiz.imported-proof-source.v1',artifactSha256:canonical,byteLength:200,bytes:{kind:'bytes',sha256:canonical,byteLength:200,contentByteLength:200,height:0},filename:'asset-content.receized.receizbundle',mimeType:'application/vnd.receiz.bundle+json'};
 const input=source();for(const original of input.transport.publicOriginals){Object.assign(original.profileOriginal,{importedSource:{reference,privateSession:'omit-private-field'},ownershipKind:'creator',ownershipRole:'creator'});if(original.profileOriginal.media)original.profileOriginal.media.originalDownloadSha256Hex=payload;}
 const first=curatePublicMarketMembership(structuredClone(input)),second=curatePublicMarketMembership(structuredClone(first));expect(second).toEqual(first);expect(JSON.stringify(first)).not.toContain('omit-private-field');
 const rows=(first.transport as {publicOriginals:Array<{profileOriginal:Record<string,unknown>}>}).publicOriginals;
 expect(rows.every(row=>JSON.stringify((row.profileOriginal.importedSource as {reference:unknown})?.reference)===JSON.stringify(reference))).toBe(true);
 const catalog=parsePublicMarket(second);expect(catalog.items).toHaveLength(5);expect(catalog.items.every(row=>row.originalDigest===canonical)).toBe(true);expect(catalog.items.every(row=>row.originalUrl?.includes('/api/profile/showcase/imported-source?'))).toBe(true);
 for(const item of catalog.items){
  const carried=publicMarketRecord(item).details?.publicAsset;
  expect(readPublicProofPresentation(JSON.parse(JSON.stringify(carried??null)))).toMatchObject({id:item.id,originalUrl:item.originalUrl,originalDigest:canonical});
  expect(readPublicProofPresentation({...item,originalDigest:payload})).toBeNull();
 }
});

it('retains the explicit PDF cover role across repeated curation and a serialized reopen',()=>{
 const input=source(),media=input.transport.publicOriginals.find(x=>x.receizId==='public-pdf')!.profileOriginal.media!;
 media.epubCoverSrc='https://receiz.com/artwork/my-cover.jpg';
 const first=curatePublicMarketMembership(input);
 const second=curatePublicMarketMembership(JSON.parse(JSON.stringify(first)));
 const pdf=parsePublicMarket(second).items.find(x=>x.assetId==='public-pdf');
 expect(pdf).toMatchObject({artworkUrl:media.epubCoverSrc,hasDocumentCover:true});
 expect(pdf?.documentUrl).toBeTruthy();
});
