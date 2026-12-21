// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {renderToStaticMarkup} from 'react-dom/server';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {parsePublicMarket} from '../src/receiz/public-market';
import {cardPreview,DocumentCard} from '../src/features/media/CardPreview';
import {PublicObjectArtwork} from '../src/features/market/PublicObjectRow';
import entries from '../src/features/media/card-previews.generated.json' with {type:'json'};

const raw=JSON.parse(readFileSync('public/receiz-public-market.json','utf8'));
const {items}=parsePublicMarket(raw,raw.snapshot);
const pdf=items.find(item=>item.mediaKind==='pdf'&&cardPreview(item,item.documentUrl))!;
const photo=items.find(item=>item.mediaKind==='epub'&&cardPreview(item,item.artworkUrl))!;

it('binds each rendition to current public display bytes and rejects changed sources',()=>{
 const catalog=new Map(items.map(item=>[item.id,item]));
 for(const [key,entry] of Object.entries(entries)){
  const item=catalog.get(entry.id)!;
  const source=item.mediaKind==='pdf'&&!key.endsWith('-art')?item.documentUrl:item.artworkUrl;
  const url=cardPreview(item,source);
  expect(url).toBe('/card-previews/'+entry.file+'.webp');
  const bytes=readFileSync('public'+url);
  expect(bytes.subarray(8,12).toString()).toBe('WEBP');
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(entry.file);
  expect(cardPreview({...item,originalDigest:'f'.repeat(64)},source)).toBeNull();
  expect(cardPreview({...item,id:'other'},source)).toBeNull();
  expect(cardPreview(item,source+'?changed')).toBeNull();
  expect(cardPreview(item,null)).toBeNull();
 }
});

it('renders prepared first pages and small card artwork without client effects',()=>{
 const custom=items.find(item=>item.mediaKind==='pdf'&&cardPreview(item,item.artworkUrl))!;
 const artwork=renderToStaticMarkup(<PublicObjectArtwork item={custom} artworkUrl={custom.artworkUrl}/>);
 expect(artwork).toContain('src="'+cardPreview(custom,custom.artworkUrl)+'"');
 expect(artwork).not.toContain(cardPreview(custom,custom.documentUrl)!);
 const src=cardPreview(pdf,pdf.documentUrl)!;
 const markup=renderToStaticMarkup(<DocumentCard item={pdf} src={src} eager/>);
 expect(markup).toContain('src="'+src+'"');
 expect(markup).not.toContain('/api/bank/public-document');
 const cover=renderToStaticMarkup(<PublicObjectArtwork item={photo} artworkUrl={photo.artworkUrl}/>);
 expect(cover).toContain('src="'+cardPreview(photo,photo.artworkUrl)+'"');
 expect(cover).not.toContain('receiz.com');
});

it('falls back once if a prepared image is absent, without reopening the catalog',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 vi.stubGlobal('IntersectionObserver',class{observe(){}disconnect(){}});
 // Happy DOM reports unloaded images complete with zero natural width.
 // Simulate an in-flight request until the explicit error event below.
 const complete=vi.spyOn(HTMLImageElement.prototype,'complete','get').mockReturnValue(false);
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<PublicObjectArtwork item={photo} artworkUrl={photo.artworkUrl}/>));
  expect(host.querySelector('img')?.getAttribute('src')).toBe(cardPreview(photo,photo.artworkUrl));
  const fail=()=>act(async()=>{host.querySelector('img')!.dispatchEvent(new Event('error'));});
  await fail();expect(host.querySelector('img')?.src).toBe(photo.artworkUrl);
  await fail();expect(host.querySelector('img')).toBeNull();
  await act(async()=>root.render(<DocumentCard item={pdf} src={cardPreview(pdf,pdf.documentUrl)!} eager/>));
  await fail();expect(host.querySelector('.proof-pdf-preview')).not.toBeNull();expect(host.querySelector('img')).toBeNull();
 }finally{act(()=>root.unmount());complete.mockRestore();vi.unstubAllGlobals();}
});
