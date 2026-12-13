import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {expect,it,vi} from 'vitest';
import {handleAssetPreview} from '../server/asset-preview';
import {renderPreparedAssetFrame} from '../server/prepared-asset-document';
import {readPublicOriginalPresentation} from '../server/public-profile';
import {handlePreparedPublicMarket} from '../server/prepared-public-market';
import {assetPagePath} from '../src/receiz/public-asset-page';
import type {AssetFirstFrame} from '../server/prepared-asset-frame';

const sourceId = 'profile:bjklock:imported-2b20cf0848d384dbb5ac016e5b73465f80a2835ff96654ba7589d11d1724e326';
const build = 'b'.repeat(64);
const template = '<html><head><title>Explore</title></head><body><div id="public-explore-root" data-public-runtime="explore"><main>Explore</main></div><script id="receiz-navigation" type="application/json">{}</script></body></html>';

it('serves the accepted Original in cold HTML after the producer saves it, with one exact read and no catalog',async()=>{
  const held = JSON.parse(await readFile('public/receiz-public-market.json','utf8'));
  const row = held.transport.publicOriginals.find((value:{id:string})=>value.id===sourceId);
  expect(row).toBeDefined();
  const path = 'asset/'+row.id;
  const input = {schema:'bank.public-asset.render-material.v1',coordinate:'a'.repeat(64),pulse:15422431,row};
  const material = JSON.stringify(input);
  const generation = createHash('sha256').update(material).digest('hex');
  const saved = await handlePreparedPublicMarket(
    new Request('https://bankeiz.com/api/explore?'+new URLSearchParams({prepare:'1',path}),{
      method:'POST',headers:{'content-type':'application/json'},
      body: JSON.stringify({schema:'bank.public-market.render-input.v1',material,generation}),
    }),
    {build,render:async request=>renderPreparedAssetFrame(request),prepared:async()=>{throw Error('Visitor read during preparation');}},
  );
  expect(saved.status).toBe(200);
  const frame = await saved.text();
  expect(frame).not.toContain('<');
  const displayed = JSON.parse(frame) as AssetFirstFrame;
  expect(displayed.item).toMatchObject({id:row.id,ownerUsername:'bjklock',hasPbiSignature:row.profileOriginal.hasPbiSignature,pbiReceiptHash:row.profileOriginal.pbiReceiptHash});
  const exact = vi.fn<typeof fetch>(async()=>new Response(frame,{headers:{'x-receiz-bank-asset-frame':build}}));
  const catalog = vi.fn(async()=>{throw Error('First paint must not reopen the catalog');});
  const response = await handleAssetPreview(new Request('https://bankeiz.com'+assetPagePath(row.id)),{
    document:async()=>({schema:'bank.public-asset.first-frame.v1',item:null,frame:displayed.frame,content:'Unresolved'}),
    liveDocument:async()=>readPublicOriginalPresentation('bjklock',row.receizId,build,exact),
    page:async()=>template, item:catalog, image:async()=>new Uint8Array(),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const body = await response.text();
  expect(body).toContain('data-public-asset-rendered');
  expect(body).toContain(displayed.content);
  expect(body).toContain('id="public-asset-seed"');
  expect(exact).toHaveBeenCalledOnce();
  expect(catalog).not.toHaveBeenCalled();
  expect(()=>renderPreparedAssetFrame({path,material:JSON.stringify({...input,row:{...row,ownerUsername:'another'}})})).toThrow();
  expect(()=>renderPreparedAssetFrame({path,material:JSON.stringify({...input,row:{...row,visibility:'private'}})})).toThrow();
});

it('paints the exact held quote with the current markup on a cold deploy, without another read',async()=>{
  const held = JSON.parse(await readFile('public/receiz-public-market.json','utf8'));
  const row = held.transport.publicOriginals.find((value:{id:string})=>value.id===sourceId);
  const quote = held.snapshot.data.liveMarkets.find((value:{itemId:string})=>value.itemId===sourceId);
  const input = {schema:'bank.public-asset.render-material.v1',coordinate:'a'.repeat(64),pulse:15422431,row,quote};
  const path = 'asset/'+sourceId;
  const {item,frame,content}=JSON.parse(renderPreparedAssetFrame({path,material:JSON.stringify(input)})) as AssetFirstFrame;
  expect(item?.shareInventory).toEqual(quote.shareInventory);
  expect(()=>renderPreparedAssetFrame({path,material:JSON.stringify({...input,quote:{...quote,shareInventory:{...quote.shareInventory,marketItemId:'another'}}})})).toThrow();
  const exact=vi.fn<typeof fetch>(async(input)=>{
    const url=new URL(String(input));
    expect(url.searchParams.get('bankFrame')).toBe(build);
    expect(url.searchParams.get('bankAssetSeed')).toBe('1');
    return Response.json({schema:'bank.public-asset.first-frame.v1',item,frame,content:'Previous render markup'},{
      headers:{'x-receiz-bank-asset-frame':'c'.repeat(64)},
    });
  });
  const catalog=vi.fn(async()=>{throw Error('The exact accepted row and quote already supply the first frame');});
  const response=await handleAssetPreview(new Request('https://bankeiz.com'+assetPagePath(sourceId)+'?igsh=example-test'),{
    document:async()=>({schema:'bank.public-asset.first-frame.v1',item:null,frame,content:'Awaiting a saved frame'}),
    liveDocument:()=>readPublicOriginalPresentation('bjklock',row.receizId,build,exact),
    page:async()=>template,item:catalog,image:async()=>new Uint8Array(),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const html=await response.text();
  expect(html).toContain('data-public-asset-rendered');
  expect(html).toContain(content);
  expect(html).not.toContain('Previous render markup');
  expect(html).not.toContain('Awaiting a saved frame');
  const seed=JSON.parse(html.match(/id="public-asset-seed" type="application\/json">([^<]+)<\/script>/)![1]);
  expect(seed.shareInventory).toEqual(quote.shareInventory);
  expect(seed.hasPbiSignature).toBe(item?.hasPbiSignature);
  expect(seed.canTrade).toBe(false);
  expect(exact).toHaveBeenCalledOnce();
  expect(catalog).not.toHaveBeenCalled();
});

it('gives an unavailable Original a complete anonymous notice without fabricating proof or caching absence',async()=>{
  const item=vi.fn(async()=>null);
  const response=await handleAssetPreview(new Request('https://bankeiz.com'+assetPagePath(sourceId)),{
    page:async()=>template,item,image:async()=>new Uint8Array(),
  });
  const html=await response.text();
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(html).toContain('class="public-asset-unavailable"');
  expect(html).toContain(`data-public-asset-unavailable="${encodeURIComponent(sourceId)}"`);
  expect(html).toContain('This asset is not in the available public collection yet.');
  expect(html).toContain('Its original source remains authoritative.');
  expect(html).toContain('href="/explore/">Explore public Originals');
  expect(html).not.toContain('id="public-asset-seed"');
  expect(item).toHaveBeenCalledExactlyOnceWith(sourceId);
});

it('shares only concurrent reads of the same anonymous Original and releases failures and refusals',async()=>{
  const exact=vi.fn<typeof fetch>(async()=>new Response(null,{status:403}));
  const read=(id='one',version=build)=>readPublicOriginalPresentation('bjklock',id,version,exact);
  const pair=await Promise.all([read(),read(),read('two'),read('one','c'.repeat(64))]);
  expect(exact).toHaveBeenCalledTimes(3);
  expect(pair[0]).toEqual({item:null,document:null});
  expect(pair[1]).toBe(pair[0]);
  exact.mockRejectedValueOnce(Error('unavailable'));
  await expect(Promise.all([read(),read()])).rejects.toThrow('unavailable');
  expect(exact).toHaveBeenCalledTimes(4);
  await read();
  expect(exact).toHaveBeenCalledTimes(5);
});

it('delivers through the anonymous producer, reuses a current selection only, and replaces changed or damaged bytes',async()=>{
  const market=JSON.parse(await readFile('public/receiz-public-market.json','utf8'));
  const row=market.transport.publicOriginals.find((r:{id:string})=>r.id===sourceId);
  const material=JSON.stringify({schema:'bank.public-asset.render-material.v1',coordinate:'a'.repeat(64),pulse:15422431,row});
  const bytes=renderPreparedAssetFrame({path:'asset/'+sourceId,material});
  let value:unknown=null,selection='a'.repeat(64),status=200;
  const set=vi.fn(async(_key:string,next:unknown)=>{value=next;});
  const cache={get:async()=>value,set};
  vi.doMock('@vercel/functions',()=>({getCache:()=>cache,waitUntil:()=>{}}));
  vi.stubEnv('VERCEL','1');
  try{
   const exact=vi.fn<typeof fetch>(async(_input,init)=>{
    const match=new Headers(init?.headers).get('x-receiz-bank-frame-selection');
    const headers={'x-receiz-bank-selection':selection};
    if(status!==200)return new Response(null,{status});
    return match===selection?new Response(null,{status:204,headers}):
     new Response(bytes,{headers:{...headers,'x-receiz-bank-asset-frame':build}});
   });
   const open=()=>readPublicOriginalPresentation('bjklock',row.receizId,build,exact);
   const noPage=async():Promise<never>=>{throw Error('Publication must not assemble a page');};
   const warm=await handleAssetPreview(new Request('https://bankeiz.com/api/asset?asset='+encodeURIComponent(sourceId),
    {headers:{'x-bankeiz-prepare-asset':'1'}}),{
     document:async()=>({schema:'bank.public-asset.first-frame.v1',item:null,frame:JSON.parse(bytes).frame,content:''}),
     liveDocument:open,page:noPage,item:noPage,image:noPage,
    });
   expect(warm.status).toBe(204);
   expect(warm.body).toBeNull();
   expect(set).toHaveBeenCalledTimes(1);
   expect((await open()).document).toEqual(JSON.parse(bytes));
   expect(set).toHaveBeenCalledTimes(1);
   selection='e'.repeat(64);
   expect((await open()).item?.id).toBe(sourceId);
   expect(set).toHaveBeenCalledTimes(2);
   value=String(value).slice(0,-4);
   expect((await open()).item?.id).toBe(sourceId);
   expect(set).toHaveBeenCalledTimes(3);
   for(status of [403,404,503])expect(await open()).toEqual({item:null,document:null});
   expect(exact).toHaveBeenCalledTimes(7);
   status=200;
   for(const stripped of [304,204]){
    exact.mockResolvedValueOnce(new Response(null,{status:stripped}));
    expect((await open()).document).toEqual(JSON.parse(bytes));
    expect(new Headers(exact.mock.calls.at(-1)?.[1]?.headers).has('x-receiz-bank-frame-selection')).toBe(false);
   }
   exact.mockResolvedValueOnce(new Response(null,{status:204,headers:{'x-receiz-bank-selection':'d'.repeat(64)}}));
   expect(await open()).toEqual({item:null,document:null});
   expect(exact).toHaveBeenCalledTimes(12);
  }finally{vi.unstubAllEnvs();vi.doUnmock('@vercel/functions');}
});
