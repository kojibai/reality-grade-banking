import {expect,it} from 'vitest';
import {PDFDocument} from 'pdf-lib';
import {prepareLockedCollectionPreview} from '../src/receiz/collection-preview';
import {composerDraftWithLink,type AssetComposerDraft} from '../src/receiz/asset-composer';
import {readPublicOriginalPresentation} from '../server/public-profile';
import {readFeedSeed} from '../src/public-feed/feed-items';
import {publicDocumentReaderUrl} from '../src/receiz/public-document';
import {parsePublicMarket,publicDocumentCover,withApprovedReadingPages,readPublicProofPresentation} from '../src/receiz/public-market';
import {createHeldPublicMarketInput} from '../src/receiz/public-market-held-catalog';
import {publicOriginalCheckoutUrl} from '../src/receiz/public-original-purchase';
import {curatePublicMarketMembership} from '../server/public-market';

const policy={allowOriginalDownload:true,allowDerivativeDownload:false,allowMomentRecordDownload:false,gateAudioPlayback:false,originalDownloadLimit:null,derivativeDownloadLimit:null,originalDownloadPriceCents:125,derivativeDownloadPriceCents:null};
const primary=new File(['exact private original'],'original.pdf',{type:'application/pdf'});
const draft:AssetComposerDraft={title:'An Original',description:'Its public caption',longForm:'',kind:'pdf',collection:policy,files:[{id:'primary',role:'primary',file:primary}]};
it('keeps the opt-in through native form validation and refuses a price-free lock or public full text',async()=>{
 const selected=composerDraftWithLink({...draft,collectionPreview:{kind:'hidden'}});
 expect(await prepareLockedCollectionPreview(selected,primary,()=>{})).toEqual([]);
 expect(()=>composerDraftWithLink({...selected,collection:{...policy,originalDownloadPriceCents:null}})).toThrow('Set a price');
 expect(()=>composerDraftWithLink({...selected,longForm:'The entire book'})).toThrow('Keep paid text');
 const alias=new File([primary],'renamed.pdf',{type:primary.type});
 await expect(prepareLockedCollectionPreview({...draft,collectionPreview:{kind:'excerpt',pages:3,file:alias}},primary,()=>{})).rejects.toThrow('Choose a file other than the Original');
});

it('carries only a separately selected PDF excerpt within the page limit',async()=>{
 const pdf=await PDFDocument.create();pdf.addPage();pdf.addPage();
 const file=new File([new Uint8Array(await pdf.save())],'excerpt.pdf',{type:'application/pdf'});
 const choice={...draft,collectionPreview:{kind:'excerpt' as const,pages:1 as const,file}};
 await expect(prepareLockedCollectionPreview(choice,primary,()=>{})).rejects.toThrow('has more pages');
 const files=await prepareLockedCollectionPreview({...choice,collectionPreview:{...choice.collectionPreview,pages:3}},primary,()=>{});
 expect(files).toEqual([{id:'collection-excerpt',role:'attachment',attachmentRole:'appendix',file}]);
});

it('keeps a selected purchase offer across repeated curation and cold held catalog read',()=>{
 const assetId='imported-'+'a'.repeat(64),sourceUrl='https://receiz.com/artist/verified/'+assetId;
 const fixture={ok:true,transport:{generatedAt:null,publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:1,revision:'preview-lineage'},publicOriginals:[{
  id:'profile:artist:'+assetId,receizId:assetId,title:'Original',canonicalHref:sourceUrl,ownerUsername:'artist',
  profileOriginal:{importedSource:{protectedOriginal:true},media:{...policy,kind:'image',src:'',originalDownloadSrc:'/api/profile/originals/download?receizId='+assetId+'&kind=original'}}
 }]}};
 const first=JSON.parse(JSON.stringify(curatePublicMarketMembership(structuredClone(fixture))));
 expect(JSON.parse(JSON.stringify(curatePublicMarketMembership(structuredClone(first))))).toEqual(first);
 const catalog=parsePublicMarket(first),item=catalog.items[0]!;
 expect(item.originalOffer).toEqual({amountCents:125,locked:true});
 const held=createHeldPublicMarketInput(catalog);expect(held).not.toBeNull();
 expect(parsePublicMarket(JSON.parse(JSON.stringify(held))).items[0]?.originalOffer).toEqual(item.originalOffer);
 expect(publicOriginalCheckoutUrl(item.sourceUrl,item.assetId)).toBe('/pay/artist/?original='+assetId);
 expect(publicOriginalCheckoutUrl('https://example.com/artist/verified/'+assetId,assetId)).toBeNull();
 expect(publicOriginalCheckoutUrl(sourceUrl,'another-asset')).toBeNull();
 fixture.transport.publicOriginals[0]!.profileOriginal.media.src='/preview.webp';
 expect(parsePublicMarket(fixture).items[0]?.originalOffer).toEqual({amountCents:125,locked:false});
});

it('defaults to public reading for newly reviewed download-priced or limited PDFs',()=>{
 expect(composerDraftWithLink(draft).publicPdfReading).toBe(true);
 expect(composerDraftWithLink({...draft,collection:{...policy,originalDownloadPriceCents:null,originalDownloadLimit:100}}).publicPdfReading).toBe(true);
 expect(composerDraftWithLink({...draft,collectionPreview:{kind:'hidden'}}).publicPdfReading).toBeUndefined();
 expect(composerDraftWithLink({...draft,collection:undefined}).publicPdfReading).toBeUndefined();
});

it('keeps a priced PDF readable through curation and cold reopen only with a bound page copy',()=>{
 const assetId='imported-'+'a'.repeat(64),sourceUrl='https://receiz.com/artist/verified/'+assetId;
 const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:'a'.repeat(64),byteLength:2,filename:'asset.receizbundle',mimeType:'application/vnd.receiz.bundle+json',bytes:{kind:'bytes',sha256:'b'.repeat(64),byteLength:2,contentByteLength:2,height:0}};
 const resource='/api/profile/showcase/imported-source?reference='+encodeURIComponent(JSON.stringify(reference))+'&file=';
 const cover=resource+'collection-reading-cover',src=resource+'collection-reading-pdf';
 const file={id:'collection-reading-pdf',role:'appendix',name:'Reading copy.pdf',sha256Hex:'d'.repeat(64),size:123,mime:'application/pdf',src};
 const profileOriginal={importedSource:{reference,protectedOriginal:true},attachments:[file],media:{...policy,kind:'pdf',mime:'image/jpeg',src:cover,epubCoverSrc:cover,originalDownloadMime:'application/pdf',originalDownloadSha256Hex:'e'.repeat(64),originalDownloadSrc:'/api/profile/originals/download?receizId='+assetId+'&kind=original'}};
 const fixture={ok:true,transport:{publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:1,revision:'reading'},publicOriginals:[{
  id:'profile:artist:'+assetId,receizId:assetId,title:'Book',canonicalHref:sourceUrl,ownerUsername:'artist',profileOriginal
 }]}};
 const first=curatePublicMarketMembership(structuredClone(fixture));
 const catalog=parsePublicMarket(JSON.parse(JSON.stringify(curatePublicMarketMembership(first))));
 const held=createHeldPublicMarketInput(catalog);expect(held).not.toBeNull();
 for(const item of [parsePublicMarket(fixture).items[0],catalog.items[0],parsePublicMarket(JSON.parse(JSON.stringify(held))).items[0]]){
  expect(item?.documentUrl).toBe('https://receiz.com'+src);
  expect(item?.originalOffer).toEqual({amountCents:125,locked:false});
  expect(publicOriginalCheckoutUrl(item?.sourceUrl,item?.assetId)).toBe('/pay/artist/?original='+assetId);
 }
 for(const patch of [{src:src.replace('a'.repeat(64),'c'.repeat(64))},{id:'collection-excerpt'},{role:'other'},{mime:'image/jpeg'},{sha256Hex:'e'.repeat(64)}]){
  profileOriginal.attachments=[{...file,...patch}];
  expect(parsePublicMarket(fixture).items[0]?.documentUrl).toBeFalsy();
  expect(parsePublicMarket(fixture).items[0]?.originalOffer?.locked).toBe(true);
 }
});

it('reuses approved pages only for the same imported proof and paid primary across cold reopen',async()=>{
 const source='86e45e89752702e9b1e59fb2b0d8e607b6c894942262347d118a4fee6ff8603b',assetId='imported-298009ad610d0c4ae7e5f526a415e5558334a081ce4250b66458cce2cd510a99';
 const primary='b6f0ade88a3acb6e16bf8bd36a2bc55e2ee2fd982b4ab5d384ea5c3c87118da3';
 const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:source,byteLength:43019,filename:'asset-content.receized.receizbundle',mimeType:'application/vnd.receiz.bundle+json',bytes:{kind:'bytes',sha256:source,byteLength:43019,contentByteLength:43019,height:0}};
 const media={...policy,kind:'pdf',src:'',originalDownloadPriceCents:599,originalDownloadLimit:100,originalDownloadMime:'application/pdf',originalDownloadSha256Hex:primary,originalDownloadSrc:'/api/profile/originals/download?receizId='+assetId+'&kind=original'};
 const row={id:'profile:bjklock:'+assetId,receizId:assetId,title:'Book',ownerUsername:'bjklock',canonicalHref:'https://receiz.com/bjklock/verified/'+assetId,profileOriginal:{importedSource:{reference,protectedOriginal:true},media,attachments:[]}};
 const input={ok:true,transport:{publicMembership:{version:1,scope:'whole-market-visible-showcase',source:'canonical-complete',isComplete:true,itemCount:1,revision:'copy'},publicOriginals:[row]}};
 const parsed=parsePublicMarket(curatePublicMarketMembership(structuredClone(input)));
 const approved=parsed.items[0]!;
 expect(approved.originalOffer).toEqual({amountCents:599,locked:false});
 expect(approved.documentUrl).toBe('https://receiz.com/reading-pages/35b14f5f6ceed695446283c95668523b580a6f9eb0d41f9eb5faa2a9aef1480d.pdf');
 expect(publicDocumentCover(approved)).toBe('https://receiz.com/reading-pages/079139f0d187bd49280cff7033537da6693a69ccb21e9a2b28b3dec6078c90db.jpg');
 expect(publicDocumentReaderUrl(approved.documentUrl!,assetId)).toContain('/api/bank/public-document?');
 expect(publicDocumentReaderUrl(approved.documentUrl!,'other')).toBeNull();
 expect(withApprovedReadingPages(approved)).toBe(approved);
 const old={...approved,originalOffer:{amountCents:599,locked:true},documentUrl:null,artworkUrl:null,hasDocumentCover:undefined};
 // An accepted pre-publication frame can still contain the purchase-only view.
 const build='b'.repeat(64);
 let reads=0;
 const present=(item:typeof approved)=>readPublicOriginalPresentation('bjklock',assetId,build,async()=>{
   reads++;
   return Response.json({schema:'bank.public-asset.first-frame.v1',item,frame:{locale:'en-US',timeZone:'UTC',pulse:1},content:'saved frame'},
     {headers:{'x-receiz-bank-asset-frame':build}});
 });
 const stale=await present(old);
 expect(stale.item?.documentUrl).toBe(approved.documentUrl);
 expect(stale.document).toBeNull();
 expect((await present(approved)).document?.content).toBe('saved frame');
 expect(reads).toBe(2);
 expect(readFeedSeed(JSON.stringify([old]))[0]?.documentUrl).toBe(approved.documentUrl);
 expect(readPublicProofPresentation(old)?.documentUrl).toBe(approved.documentUrl);
 expect(publicDocumentReaderUrl(approved.documentUrl+'?download=1',assetId)).toBeNull();
 expect(publicDocumentReaderUrl(approved.documentUrl!.replace('receiz.com','other.example'),assetId)).toBeNull();
 const held=createHeldPublicMarketInput({...parsed,items:[old]});
 expect(held).toBeTruthy();
 const cold=parsePublicMarket(JSON.parse(JSON.stringify(held))).items[0]!;
 expect(cold.documentUrl).toBe(approved.documentUrl);
 expect(cold.originalOffer).toEqual(approved.originalOffer);
 expect(cold.originalUrl).toBe(approved.originalUrl);
 for(const patch of [{ownerUsername:'anonymous'},{originalDigest:'f'.repeat(64)},{assetId:'other'},{proofManifestSource:undefined}]){
   const different={...old,...patch};expect(withApprovedReadingPages(different)).toBe(different);
 }
 media.gateAudioPlayback=true;
 const hidden=parsePublicMarket(input);
 expect(hidden.items[0]?.documentUrl).toBeFalsy();
 const reopened=parsePublicMarket(JSON.parse(JSON.stringify(createHeldPublicMarketInput(hidden))));
 expect(reopened.items[0]?.documentUrl).toBeFalsy();
 expect(reopened.items[0]?.originalOffer?.locked).toBe(true);
});
