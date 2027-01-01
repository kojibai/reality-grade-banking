// @vitest-environment happy-dom
import{act}from'react';import{createRoot}from'react-dom/client';import{expect,it,vi}from'vitest';import type{PublicMarketItem}from'../src/receiz/public-market';
const calls=vi.hoisted(()=>({url:'',open:vi.fn()}));vi.mock('../src/receiz/proof-media',()=>({openProofMedia:calls.open}));vi.mock('../src/features/media/ProofPdfPreview',()=>({ProofPdfPreview:(p:any)=>{calls.url=p.url;return <img alt="Actual document page"/>}}));
import{FeedStage}from'../src/public-feed/FeedStage';import FeedDocument from'../src/public-feed/FeedDocument';Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const item={id:'pdf',assetId:'pdf',title:'Document',summary:'',category:'proof',mediaKind:'pdf',artworkUrl:'https://receiz.com/receipt.png',documentUrl:'https://receiz.com/api/storage/object?bucket=receiz-profile-originals&path=originals/document.pdf'}as PublicMarketItem;
it('a document stage never presents its receipt artwork as the document cover',async()=>{const host=document.createElement('div'),root=createRoot(host);try{await act(async()=>root.render(<FeedStage item={item} current playing={false} controls muted onMute={()=>{}} onToggle={()=>{}} onRead={()=>{}} onBuy={()=>{}} onPay={()=>{}} onShare={()=>{}} onBrowse={()=>{}}/>));expect(host.querySelector('img[src="https://receiz.com/receipt.png"]')).toBeNull();}finally{act(()=>root.unmount());}});
it('reuses the existing public document reader coordinate for its actual page preview',async()=>{const host=document.createElement('div'),root=createRoot(host),fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);try{await act(async()=>root.render(<FeedDocument item={item}/>));expect(host.querySelector('[alt="Actual document page"]')).not.toBeNull();expect(calls.url).toContain('/api/bank/public-document?');expect(calls.url).not.toContain('receipt.png');expect(fetcher).not.toHaveBeenCalled();}finally{act(()=>root.unmount());vi.unstubAllGlobals();}});

it('opens a legacy document through the same canonical proof-media source as the full reader',async()=>{const host=document.createElement('div'),root=createRoot(host),create=vi.fn(()=> 'blob:verified-document'),revoke=vi.fn(),bytes=new TextEncoder().encode('%PDF-1.7\nActual document');vi.stubGlobal('URL',class extends URL{static createObjectURL=create;static revokeObjectURL=revoke;});calls.open.mockResolvedValueOnce({artifactDigest:'a'.repeat(64),files:[{kind:'pdf',bytes}]});const legacy={...item,id:'legacy',documentUrl:undefined,originalUrl:'https://receiz.com/original.png',originalDigest:'a'.repeat(64),readingUrl:'https://receiz.com/v/legacy',hasLongForm:true};try{await act(async()=>root.render(<FeedDocument item={legacy}/>));expect(calls.open).toHaveBeenCalledWith({kind:'public',url:legacy.originalUrl,digest:legacy.originalDigest,postUrl:legacy.readingUrl,hasLongForm:true},expect.any(AbortSignal));expect(calls.url).toBe('blob:verified-document');expect(create).toHaveBeenCalledOnce();}finally{act(()=>root.unmount());expect(revoke).toHaveBeenCalledWith('blob:verified-document');vi.unstubAllGlobals();}});

it('keeps a designated document cover and falls back to the document when the cover fails',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const cover='https://receiz.com/artwork/author.png';
 try{
  await act(async()=>root.render(<FeedStage item={{...item,artworkUrl:cover,hasDocumentCover:true}} current playing={false} controls muted onMute={()=>{}} onToggle={()=>{}} onRead={()=>{}} onBuy={()=>{}} onPay={()=>{}} onShare={()=>{}} onBrowse={()=>{}}/>));
  const image=host.querySelector('img.feed-artwork');
  expect(image?.getAttribute('src')).toBe(cover);
  await act(async()=>{image!.dispatchEvent(new Event('error'));});
  expect(host.querySelector('img.feed-artwork')).toBeNull();
 }finally{act(()=>root.unmount());}
});
