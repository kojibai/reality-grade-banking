// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {parsePublicProfile} from '../src/receiz/public-profile';
import {profileFixture} from './fixtures/public-profile';
import {fetchPublicMarket,type PublicMarketCatalog} from '../src/receiz/public-market';
import {retainPublicAsset,retainedPublicAsset} from '../src/receiz/public-asset-page';
const selected=vi.hoisted(()=>({catalog:null as PublicMarketCatalog|null,status:'loading'}));
vi.mock('../src/receiz/usePublicMarket',()=>({usePublicMarket:()=>({...selected,error:null})}));
vi.mock('../src/components/KaiKlok',()=>({KaiKlok:()=>null}));
vi.mock('../src/features/market/Market',()=>({Market:()=>null}));
import {PublicExplorer} from '../src/public-explorer/PublicExplorer';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
afterEach(()=>{document.body.replaceChildren();vi.unstubAllGlobals();});
it('never declares an Original absent from a historical, pending or failed collection, performs no missing-asset lookup, then displays the arriving Original',async()=>{
 const item=parsePublicProfile(profileFixture(),'alexmorgan').items[0],host=document.createElement('div'),root=createRoot(host),fetcher=vi.fn(()=>new Promise<Response>(()=>{}));
 vi.stubGlobal('fetch',fetcher);history.replaceState(null,'','/asset/'+encodeURIComponent(item.id)+'/');
 try{
  for(const status of ['loading','stale','error']){
   selected.catalog={items:[],complete:true,revision:'historical',observedAt:null,sourceCount:0};selected.status=status;
   await act(async()=>root.render(<PublicExplorer active={false}/>));
   expect(host.textContent).not.toContain('This asset is not in the available public collection yet.');
   expect(host.textContent).not.toContain('being resolved');
  }
  selected.status='live';selected.catalog={...selected.catalog!,complete:false};
  await act(async()=>root.render(<PublicExplorer active={false}/>));expect(host.textContent).not.toContain('This asset is not in the available public collection yet.');
  expect(fetcher).not.toHaveBeenCalled();
  selected.catalog={...selected.catalog!,items:[item],complete:true};
  await act(async()=>root.render(<PublicExplorer active={false}/>));
  expect(host.querySelector('.asset-detail-heading')?.textContent).toContain(item.title);expect(host.textContent).not.toContain('This asset is not in the available public collection yet.');
 }finally{await act(async()=>root.unmount());}
});
it('shows the publication notice only after the complete live collection confirms absence',async()=>{
 selected.catalog={items:[],complete:true,revision:'selected',observedAt:null,sourceCount:0};selected.status='live';
 history.replaceState(null,'','/asset/genuinely-missing-original/');const host=document.createElement('div');
 const view=createRoot(host);try{await act(async()=>view.render(<PublicExplorer active={false}/>));expect(host.textContent).toContain('This asset is not in the available public collection yet.');expect(host.textContent).toContain('Its original source remains authoritative.');}finally{await act(async()=>view.unmount());}
});


it('retains a cold asset notice while its exact entry is open without marking unrelated entries absent',async()=>{
 selected.catalog=null;selected.status='error';
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 const host=document.createElement('div'),root=createRoot(host),id='entry-with-saved-notice';
 try{
  history.replaceState(null,'','/asset/'+id+'/');
  await act(async()=>root.render(<PublicExplorer active={false} unavailableAssetId={id}/>));
  expect(host.textContent).toContain('This asset is not in the available public collection yet.');
  history.replaceState(null,'','/asset/another-entry/');
  await act(async()=>root.render(<PublicExplorer active={false} unavailableAssetId={id}/>));
  expect(host.textContent).not.toContain('This asset is not in the available public collection yet.');
  expect(fetcher).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());}
});

it('advances the actual asset page to its exact PBI receipt while the remaining Market data stays held',async()=>{
 const base=parsePublicProfile(profileFixture(),'alexmorgan').items[0];
 const item={...base,id:'profile:alexmorgan:signed-transition',assetId:'signed-transition',originalDigest:'a'.repeat(64),
  ownerIdentity:{userId:'account-1',username:'alexmorgan',createdAt:'2026-11-21T15:06:34Z'},hasPbiSignature:false,pbiReceiptHash:undefined};
 const signed={...item,hasPbiSignature:true,pbiReceiptHash:'b'.repeat(64)};
 const host=document.createElement('div'),root=createRoot(host),fetcher=vi.fn(()=>new Promise<Response>(()=>{}));
 vi.stubGlobal('fetch',fetcher);
 const path='/asset/'+encodeURIComponent(item.id)+'/';
 history.replaceState(null,'',path);
 const frame=()=><PublicExplorer active={false} initialAsset={item} initialPath={path}/>;
 try{
  selected.status='stale';
  selected.catalog={items:[item],complete:true,revision:'held',observedAt:null,sourceCount:1};
  await act(async()=>root.render(frame()));
  expect(host.querySelector('.asset-detail-heading')?.textContent).toContain(item.title);
  expect(retainedPublicAsset(item.id)?.hasPbiSignature).toBe(false);
  const initialReads=fetcher.mock.calls.slice();
  selected.catalog={...selected.catalog,items:[signed],revision:'accepted'};
  await act(async()=>root.render(frame()));
  expect(retainedPublicAsset(item.id)?.pbiReceiptHash).toBe(signed.pbiReceiptHash);
  selected.catalog={...selected.catalog,items:[item],revision:'older-delivery'};
  await act(async()=>root.render(frame()));
  expect(retainedPublicAsset(item.id)?.pbiReceiptHash).toBe(signed.pbiReceiptHash);
  expect(fetcher.mock.calls).toEqual(initialReads);
 }finally{await act(async()=>root.unmount());}
});

it('keeps the carried shares held visible through an older or thin Market refresh and accepts a newer zero',async()=>{
 const base=parsePublicProfile(profileFixture(),'alexmorgan').items[0];
 const item={...base,id:'profile:alexmorgan:share-refresh',assetId:'share-refresh',originalDigest:'c'.repeat(64)};
 const inventory={schema:'receiz.market.share-inventory.v1',marketItemId:item.id,assetId:item.assetId,family:'generic',quantityScope:'canonical-asset',observedAtKaiUPulse:'15418818000000',outstandingShareQuantityMicro:'268994109',availableShareQuantityMicro:'980200',positionsMicro:'268994109',certificatesMicro:'0',reservedBuyMicro:'0',availability:'quote-capacity'} as const;
 const olderZero={...inventory,observedAtKaiUPulse:'15418817000000',outstandingShareQuantityMicro:'0',positionsMicro:'0'};
 const newerZero={...olderZero,observedAtKaiUPulse:'15418819000000'};
 const host=document.createElement('div'),root=createRoot(host),fetcher=vi.fn((_url:RequestInfo|URL)=>new Promise<Response>(()=>{}));
 vi.stubGlobal('fetch',fetcher);
 const metadata=vi.fn();
 addEventListener('bankeiz:asset-metadata',metadata);
 const path='/asset/'+encodeURIComponent(item.id)+'/';
 history.replaceState(null,'',path);
 const held={...item,shareInventory:inventory};
 const frame=()=> <PublicExplorer active={false} initialAsset={held} initialPath={path}/>;
 const quantity=()=>host.querySelector('.share-inventory-stats > div:nth-child(2) strong')?.textContent;
 const update=async (shareInventory:typeof item.shareInventory)=>{
  selected.catalog={items:[{...item,shareInventory}],complete:true,revision:'current',observedAt:null,sourceCount:1};
  await act(async()=>root.render(frame()));
 };
 try{
  selected.catalog=null;selected.status='stale';
  await act(async()=>root.render(frame()));
  expect(quantity()).toBe('268.994109');
  const initialReads=fetcher.mock.calls.slice(),initialMetadata=metadata.mock.calls.length;
  selected.status='live';
  await update(olderZero);expect(quantity()).toBe('268.994109');
  await update(undefined);expect(quantity()).toBe('268.994109');
  await update(newerZero);expect(quantity()).toBe('0');
  await update(undefined);expect(quantity()).toBe('0');
  expect(fetcher.mock.calls).toEqual(initialReads);
  expect(metadata).toHaveBeenCalledTimes(initialMetadata);
  retainPublicAsset(held);
  await act(async()=>root.render(<PublicExplorer key="reopened" active={false} initialAsset={item} initialPath={path}/>));
  expect(quantity()).toBe('0');
  expect(fetcher.mock.calls.slice(initialReads.length).map(([url])=>url)).toEqual(initialReads.map(([url])=>url));
 }finally{removeEventListener('bankeiz:asset-metadata',metadata);await act(async()=>root.unmount());}
});

it.each(['receipt','existing public observation','public observation before PBI delivery','pending receipt before retry'] as const)('keeps preparing shares until exact Market discovery across %s',async transition=>{
 const {acknowledgeAssetPublication,acceptDiscoveredProfileAssets,acceptDiscoveredPublicAssets,admittedAssetPublicationItem,forgetAssetPublicationAdmissions,retainAssetPublicationAdmission}=await import('../src/receiz/asset-publication-adoption');
 const {PublicAssetDetail}=await import('../src/features/market/PublicAssetDetail');
 const {createAssetPublication,waitForAssetPublicationDelivery}=await import('../src/receiz/asset-publication');
 const retry=transition==='pending receipt before retry',signed=retry||transition==='public observation before PBI delivery';
 const digest=(transition==='receipt'?'7':retry?'6':signed?'9':'8').repeat(64),username='launchartist',accountUid='launch-owner';
 const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:digest,byteLength:2,filename:'asset.receizbundle',mimeType:'application/vnd.receiz.bundle+json',bytes:{kind:'bytes',sha256:'b'.repeat(64),byteLength:2,contentByteLength:2,height:0}};
 const source='/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference)});
 const owner={identityDigest:'d'.repeat(64),accountUid};
 const original={id:'launch-specimen',assetTitle:'Launch specimen',showOnProfile:true,hasPbiSignature:signed,...(signed?{pbiReceiptHash:'f'.repeat(64)}:{}),importedSource:{reference},media:{kind:'image',src:source+'&payload=1',originalDownloadSrc:source,originalDownloadSha256Hex:digest}};
 retainAssetPublicationAdmission({username,sourceReference:reference,original,firstPaint:null},owner);
 const item=admittedAssetPublicationItem(digest,username,accountUid)!;
 expect(item).toBeTruthy();expect(item.shareInventory).toBeUndefined();
 const host=document.createElement('div'),root=createRoot(host),onTrade=vi.fn(),fetcher=vi.fn(()=>new Promise<Response>(()=>{}));
 vi.stubGlobal('fetch',fetcher);
 const receipt={status:'published' as const,artifactDigest:'e'.repeat(64),operationCount:1,visibleChildCount:1};
 let complete!:(result?:import('../src/receiz/asset-publication').AssetPublicationReceipt)=>void;
 const delivery=new Promise<import('../src/receiz/asset-publication').AssetPublicationReceipt>(resolve=>{complete=(result=receipt)=>resolve(result);});
 const sourceFile=new File(['exact held source'],'launch.receizbundle');
 const ownerReceizId='launch.receiz.id',intent={title:item.title};
 let state:import('../src/receiz/asset-publication').AssetPublicationState|null=null;
 const publisher=createAssetPublication({ownerReceizId,assertOpen(){},lock:async run=>run(),read:async()=>state,
  write:async next=>{state=next;},seal:async()=>sourceFile,retain:async()=>digest,restore:async()=>sourceFile,
  readIntent:async()=>intent,publish:()=>delivery});
 const button=(text:string)=>[...host.querySelectorAll('button')].find(button=>button.textContent===text);
 try{
  await act(async()=>root.render(<PublicAssetDetail item={item} onTrade={onTrade}/>));
  expect(host.querySelector('h1')?.textContent).toBe(item.title);
  expect(button('Buy ownership')?.disabled).toBe(false);
  expect(button('Shares are preparing')).toBeUndefined();
  await act(async()=>{await publisher.createLocal(intent);});
  expect(button('Shares are preparing')?.disabled).toBe(true);
  expect(button('Shares are preparing')?.querySelector('.inline-opening.is-compact')).toBeTruthy();
  expect(button('Take cash')?.disabled).toBe(false);
  button('Shares are preparing')?.click();expect(onTrade).not.toHaveBeenCalled();
  const initialReads=fetcher.mock.calls.slice();
  if(!retry)await act(async()=>acknowledgeAssetPublication(digest,{status:'pending',code:'BANK_ASSET_PUBLICATION_DELIVERY_PENDING'}));
  expect(button('Shares are preparing')?.disabled).toBe(true);
  if(retry){
   const failure={status:'pending' as const,code:'BANK_ASSET_PUBLICATION_DELIVERY_PENDING'};
   const finished=waitForAssetPublicationDelivery(ownerReceizId,digest);
   await act(async()=>{complete(failure);await finished;});
   expect(waitForAssetPublicationDelivery(ownerReceizId,digest)).toBeUndefined();
   expect(button('Shares are preparing')?.disabled).toBe(true);
   expect(button('Shares are preparing')?.querySelector('.inline-opening.is-compact')).toBeTruthy();
   expect(JSON.parse(localStorage.getItem('bankeiz-admitted-public-assets-v1')??'[]').find((row:{sourceDigest:string})=>row.sourceDigest===digest)?.launchPending).toBe(true);
  }
  const observed={...item,admittedOwnerUserId:undefined,hasPbiSignature:false,pbiReceiptHash:undefined,
   ownerIdentity:{userId:accountUid,username,createdAt:'2026-11-30T12:00:00Z'}};
  const market={items:[observed],complete:true,revision:'accepted',observedAt:null,sourceCount:1};
  if(transition==='receipt'){
   const finished=waitForAssetPublicationDelivery(ownerReceizId,digest);
   await act(async()=>{complete();await finished;});
   expect(waitForAssetPublicationDelivery(ownerReceizId,digest)).toBeUndefined();
   expect(button('Shares are preparing')?.disabled).toBe(true);
   await act(async()=>acceptDiscoveredProfileAssets({...parsePublicProfile(profileFixture(),'alexmorgan'),username,userId:accountUid,items:[observed]}));
   expect(button('Shares are preparing')?.disabled).toBe(true);
   await act(async()=>acceptDiscoveredPublicAssets({...market,items:[{...observed,ownerIdentity:{...observed.ownerIdentity,userId:'another-owner'}}]}));
   expect(button('Shares are preparing')?.disabled).toBe(true);
  }else if(retry){
   await act(async()=>acknowledgeAssetPublication(digest,receipt));
   expect(button('Shares are preparing')?.disabled).toBe(true);
  }
  if(transition==='receipt'){
   const row={id:item.id,receizId:item.assetId,title:item.title,ownerUsername:username,ownerUserId:accountUid,ownerCreatedAt:observed.ownerIdentity.createdAt,visibility:'public',profileOriginal:original};
   fetcher.mockResolvedValueOnce(Response.json({ok:true,transport:{publicOriginals:[row]}}));
   let catalog:PublicMarketCatalog|undefined;
   await act(async()=>{catalog=await fetchPublicMarket(undefined,digest);});
   expect(catalog?.items[0]).toMatchObject({id:item.id,originalDigest:digest,ownerIdentity:observed.ownerIdentity});
   expect(fetcher.mock.calls.slice(initialReads.length)).toEqual([['/api/bank/public-market/membership?afterPublication='+digest,expect.any(Object)]]);
  }else await act(async()=>acceptDiscoveredPublicAssets(market));
  const readinessReads=fetcher.mock.calls.slice();
  expect(button('Shares are preparing')).toBeUndefined();
  if(signed)expect(admittedAssetPublicationItem(digest,username,accountUid)?.pbiReceiptHash).toBe('f'.repeat(64));
  expect(button('Buy ownership')?.disabled).toBe(false);
  await act(async()=>button('Buy ownership')?.click());
  expect(onTrade).toHaveBeenCalledOnce();expect(onTrade).toHaveBeenCalledWith('buy',item.id);
  await act(async()=>acknowledgeAssetPublication(digest,{status:'pending',code:'LATE_PUBLICATION_RESULT'}));
  expect(button('Buy ownership')?.disabled).toBe(false);
  expect(fetcher.mock.calls).toEqual(readinessReads);
 }finally{
  const pending=waitForAssetPublicationDelivery(ownerReceizId,digest);
  await act(async()=>{complete();await pending;root.unmount();});
  forgetAssetPublicationAdmissions(username);
 }
});

it('withdraws the open public presentation on a newer complete selection while keeping the owner proof intact',async()=>{
 const base=parsePublicProfile(profileFixture(),'alexmorgan').items[0];
 const item={...base,id:'profile:alexmorgan:visibility-cycle',assetId:'visibility-cycle',originalDigest:'a'.repeat(64)};
 const path='/asset/'+encodeURIComponent(item.id)+'/';
 const host=document.createElement('div'),root=createRoot(host);
 history.replaceState(null,'',path);
 vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(()=>{})));
 const render=async(sequence:number,visible:boolean,complete=true,provider='a'.repeat(64))=>{
  selected.catalog={items:visible?[item]:[],complete,revision:String(sequence),observedAt:null,sourceCount:visible?1:0,
   selection:{provider,sequence:String(sequence).padStart(20,'0')}};
  await act(async()=>root.render(<PublicExplorer active={false} initialAsset={item} initialPath={path}/>));
  return host.querySelector('.asset-detail-heading')?.textContent;
 };
 try{
  selected.status='stale';
  expect(await render(4,true)).toContain(item.title);
  expect(await render(3,false)).toContain(item.title);
  expect(await render(5,false,false)).toContain(item.title);
  expect(await render(5,false,true,'b'.repeat(64))).toContain(item.title);
  expect(await render(5,false)).toBeUndefined();
  expect(host.textContent).toContain('This asset is not in the available public collection yet.');
  expect(retainedPublicAsset(item.id)?.originalDigest).toBe(item.originalDigest);
  expect(await render(6,true)).toContain(item.title);
 }finally{await act(async()=>root.unmount());}
});
