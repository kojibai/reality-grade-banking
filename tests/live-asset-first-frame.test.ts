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

it('uses the held Original to render the full first response while the saved frame is pending',async()=>{
  const held = JSON.parse(await readFile('public/receiz-public-market.json','utf8'));
  const row = held.transport.publicOriginals.find((value:{id:string})=>value.id===sourceId);
  const framePacket = renderPreparedAssetFrame({
    path:'asset/'+sourceId,
    material:JSON.stringify({schema:'bank.public-asset.render-material.v1',coordinate:'a'.repeat(64),pulse:15422431,row}),
  });
  const {item,frame,content}=JSON.parse(framePacket) as AssetFirstFrame;
  expect(item?.id).toBe(sourceId);
  const liveDocument=vi.fn(async()=>({item,document:null}));
  const catalog=vi.fn(async()=>{throw Error('The exact accepted row already supplies the first frame');});
  const response=await handleAssetPreview(new Request('https://bankeiz.com'+assetPagePath(sourceId)+'?igsh=example-test'),{
    document:async()=>({schema:'bank.public-asset.first-frame.v1',item:null,frame,content:'Awaiting a saved frame'}),
    liveDocument,page:async()=>template,item:catalog,image:async()=>new Uint8Array(),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const html=await response.text();
  expect(html).toContain('data-public-asset-rendered');
  expect(html).toContain(content);
  expect(html).not.toContain('Awaiting a saved frame');
  expect(liveDocument).toHaveBeenCalledExactlyOnceWith(sourceId);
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
