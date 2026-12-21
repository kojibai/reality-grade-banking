// @vitest-environment happy-dom
// Presentation fixtures only; canonical proof verification is tested separately.
import {renderToString} from 'react-dom/server';
import{act}from'react';import{createRoot}from'react-dom/client';import{afterEach,expect,it,vi}from'vitest';
const {open,readPublic,retained}=vi.hoisted(()=>({open:vi.fn(),readPublic:vi.fn(),retained:vi.fn()}));vi.mock('../src/receiz/proof-media',()=>({openProofMedia:open,retainedPublicMedia:retained}));
vi.mock('../src/receiz/proof-reading',()=>({readPublicProofReading:readPublic,retainedPublicReading:()=>null}));
import{ProofMedia}from'../src/features/media/ProofMedia';
import{PublicAssetDetail}from'../src/features/market/PublicAssetDetail';
import{parsePublicMarket}from'../src/receiz/public-market';
import type{HeldDeposit}from'../src/receiz/deposit-source';
import{Sheet}from'../src/components/Sheet';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const source={kind:'held' as const,digest:'a'.repeat(64),filename:'source.receiz',bytes:new Uint8Array([1])};
const media={artifactDigest:source.digest,files:[{kind:'text',filename:'Essay.html',mimeType:'text/html',bytes:new TextEncoder().encode('<p>Bound text</p>'),payloadDigest:'b'.repeat(64),text:'Bound text'}]};
afterEach(()=>{open.mockReset();readPublic.mockReset();retained.mockReset();vi.restoreAllMocks();});
it('emits a working reader command and the entire closed dialog in the initial Moment markup',()=>{
 const text='The first tap should open this complete essay.';
 const [item]=parsePublicMarket({ok:true,transport:{publicOriginals:[{
  id:'profile:artist:bench',receizId:'bench',title:'The Bench',summary:'A place to rest.',
  profileOriginal:{media:null,hasLongForm:true,longForm:{title:'The Bench',text,sha256Hex:'c'.repeat(64)}},
 }]}}).items;
 const html=renderToString(<PublicAssetDetail item={item} readOnly standalone/>);
 const host=document.createElement('div');
 host.innerHTML=html;
 const reader=host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!;
 const dialog=host.querySelector('dialog')!;
 expect(reader.getAttribute('command')).toBe('show-modal');
 expect(reader.getAttribute('commandfor')).toBe(dialog.id);
 expect(dialog.open).toBe(false);
 expect(dialog.querySelector('article')?.textContent).toBe(text);
 expect(dialog.querySelector('form')?.getAttribute('method')).toBe('dialog');
});
it('opens a text-only Moment’s full essay on its asset page without a separate media source',async()=>{
 const text='The bench was there before anyone asked.\n\nThe complete essay is already carried.';
 const [item]=parsePublicMarket({ok:true,transport:{publicOriginals:[{
  id:'profile:artist:bench',receizId:'bench',title:'The Bench',summary:'A place to rest.',
  profileOriginal:{media:null,hasLongForm:true,longForm:{title:'The Bench',text,sha256Hex:'c'.repeat(64)}},
 }]}}).items;
 expect(item.originalUrl).toBeNull();expect(item.originalDigest).toBeNull();
 const fetcher=vi.spyOn(globalThis,'fetch');
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});
 vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(()=>root.render(<PublicAssetDetail item={item} readOnly standalone/>));
  expect(host.querySelector('.moment-card')).not.toBeNull();
  const read=host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]');
  expect(read).not.toBeNull();
  await act(()=>read!.click());
  expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe(text);
  expect(fetcher).not.toHaveBeenCalled();expect(readPublic).not.toHaveBeenCalled();expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('opens complete carried public text without rereading it or claiming independent verification',async()=>{
 const publicSource={kind:'public' as const,digest:source.digest,url:'https://receiz.com/api/proof-material/packages/'+'b'.repeat(64)+'/artifact',postUrl:'https://receiz.com/v/20261105_1234/ABCDEFGH/123?a=public&ms=1',hasLongForm:true};
 const carriedText={title:'A carried essay',text:'Already present in the selected public object.',sha256Hex:'c'.repeat(64)};
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:carried-text');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);try{
  await act(async()=>root.render(<ProofMedia source={publicSource} title="Essay" carriedText={carriedText} publicImageUrl={publicSource.url} autoOpen/>));
  expect(host.querySelector('.proof-carried-reading')?.textContent).toContain(carriedText.text);expect(readPublic).not.toHaveBeenCalled();expect(open).not.toHaveBeenCalled();
  await act(async()=>host.querySelector<HTMLButtonElement>('.proof-carried-reading')!.click());expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe(carriedText.text);expect(host.querySelector('dialog')?.textContent).toContain('Public carried text');expect(host.textContent).not.toContain('Verified carried text');expect(host.textContent).not.toContain('Original verified');
 }finally{act(()=>root.unmount());}
});
it('opens a changed selected public source without retaining the previous source media',async()=>{
 const first={kind:'public' as const,digest:source.digest,url:'https://receiz.com/api/proof-material/packages/'+'1'.repeat(64)+'/artifact'},next={...first,digest:'2'.repeat(64),url:'https://receiz.com/api/proof-material/packages/'+'2'.repeat(64)+'/artifact'};
 open.mockResolvedValueOnce(media).mockResolvedValueOnce({...media,artifactDigest:next.digest,files:[{...media.files[0],text:'The next exact source.'}]});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:source-revision');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);try{
  await act(async()=>root.render(<ProofMedia source={first} title="First" autoOpen/>));expect(host.querySelector('.proof-reading-text')?.textContent).toBe('Bound text');
  await act(async()=>root.render(<ProofMedia source={next} title="Next" autoOpen/>));expect(host.querySelector('.proof-reading-text')?.textContent).toBe('The next exact source.');expect(open).toHaveBeenCalledTimes(2);expect(open).toHaveBeenLastCalledWith(next,expect.any(AbortSignal));
 }finally{act(()=>root.unmount());}
});
it('keeps passive audio metadata out of document loading while Play remains immediate on the same element',async()=>{
 const ready=vi.spyOn(document,'readyState','get').mockReturnValue('loading');
 const play=vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue(undefined),reload=vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/proof-material/packages/'+'b'.repeat(64)+'/artifact',digest:source.digest},stream={assetId:'song',url:publicSource.url,mimeType:'audio/mpeg'};
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<ProofMedia source={publicSource} title="Cold song" publicAudio={stream} autoOpen/>));
  const audio=host.querySelector('audio')!;expect(audio.getAttribute('src')).toBe(stream.url);expect(audio.preload).toBe('none');expect(play).not.toHaveBeenCalled();
  await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Play audio"]')!.click());expect(play).toHaveBeenCalledOnce();expect(play.mock.instances[0]).toBe(audio);
  audio.currentTime=12;ready.mockReturnValue('complete');act(()=>window.dispatchEvent(new Event('load')));
  expect(audio.preload).toBe('metadata');expect(host.querySelector('audio')).toBe(audio);expect(audio.currentTime).toBe(12);expect(reload).not.toHaveBeenCalled();expect(play).toHaveBeenCalledOnce();expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('keeps held audio playable before its exact local cover opens',async()=>{
 const fetcher=vi.spyOn(globalThis,'fetch');
 const audioFile={kind:'audio',filename:'Song.mp3',mimeType:'audio/mpeg',bytes:new Uint8Array([1,2,3]),payloadDigest:'b'.repeat(64)};
 let resolveArtwork:(cover:Blob)=>void=()=>{};
 const readArtwork=vi.fn(()=>new Promise<Blob>(resolve=>{resolveArtwork=resolve;}));
 open.mockResolvedValue({artifactDigest:source.digest,files:[audioFile],readArtwork});
 vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>blob instanceof Blob&&blob.type==='image/png'?'blob:held-cover':'blob:held-audio');
 const revoke=vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<ProofMedia source={source} title="Held song" autoOpen/>));
  const audio=host.querySelector('audio');
  expect(audio?.getAttribute('src')).toBe('blob:held-audio');
  expect(readArtwork).toHaveBeenCalledOnce();
  await act(async()=>resolveArtwork(new Blob([new Uint8Array([1])],{type:'image/png'})));
  expect(host.querySelector('.proof-audio-artwork img')?.getAttribute('src')).toBe('blob:held-cover');
  expect(host.querySelector('audio')).toBe(audio);
  expect(fetcher).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
 expect(revoke).toHaveBeenCalledWith('blob:held-cover');
});
it('opens the exact held preview in the owner’s Showcase while the public stream is unavailable',async()=>{
 const fetcher=vi.spyOn(globalThis,'fetch');
 const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:source.digest,byteLength:1,filename:source.filename,mimeType:'application/vnd.receiz.bundle+json',bytes:{kind:'bytes',byteLength:1,contentByteLength:1,height:0,sha256:source.digest}};
 const original='/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference)});
 const stream=original+'&file=preview';
 const [item]=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'profile:artist:imported-song',receizId:'imported-song',title:'Held song',ownerUsername:'artist',profileOriginal:{mediaKind:'audio',media:{kind:'audio',originalDownloadSrc:original,originalDownloadSha256Hex:source.digest,gateAudioPlayback:false,playbackSrc:stream,playbackMime:'audio/mpeg'}}}]}}).items;
 expect(item?.playback?.url).toBe('https://receiz.com'+stream);
 const held:HeldDeposit={...source,kind:'proof',status:'held-proof',title:'Held song',pulse:'10',composerOriginal:true};
 open.mockResolvedValue({artifactDigest:source.digest,files:[{kind:'audio',filename:'Song.mp3',mimeType:'audio/mpeg',bytes:new Uint8Array([1]),payloadDigest:'b'.repeat(64)}]});
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:exact-preview');
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<PublicAssetDetail item={item!} readOnly heldAudio={held}/>));
  expect(host.querySelector('audio')?.getAttribute('src')).toBe('blob:exact-preview');
  expect(open).toHaveBeenCalledExactlyOnceWith(source,expect.any(AbortSignal));
  expect(fetcher).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('mounts native public range video immediately without downloading or verifying the complete movie first',async()=>{
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/profile/originals/download?receizId=video&kind=original',digest:source.digest},stream={assetId:'video',url:'https://receiz.com/api/storage/object?bucket=receiz-profile-originals&path=originals%2Fartist%2Fmovie.mp4',mimeType:'video/mp4'};
 const host=document.createElement('div'),root=createRoot(host);try{
 await act(()=>root.render(<ProofMedia source={publicSource} title="A movie" publicVideo={stream} autoOpen/>));expect(host.querySelector('video')?.getAttribute('src')).toBe(stream.url);expect(host.querySelector('video')?.getAttribute('preload')).toBe('metadata');expect(host.querySelector('video')?.hasAttribute('playsinline')).toBe(true);expect(host.textContent).toContain('Public playback');expect(host.textContent).not.toContain('Original verified');expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('mounts a public sealed movie directly even when complete-file reading would exceed capacity',async()=>{
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/proof-material/packages/'+'b'.repeat(64)+'/artifact',digest:source.digest},stream={assetId:'movie',url:publicSource.url,mimeType:'video/quicktime'};
 open.mockRejectedValue(Error('PUBLIC_LEDGER_FILE_CAPACITY'));
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(()=>root.render(<ProofMedia source={publicSource} title="Large movie" publicVideo={stream} autoOpen/>));
  expect(host.querySelector('video')?.getAttribute('src')).toBe(stream.url);
  expect(host.querySelector('video')?.hasAttribute('controls')).toBe(true);
  expect(host.textContent).toContain('Public playback');expect(host.textContent).not.toContain('PUBLIC_LEDGER_FILE_CAPACITY');expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it.each([{requested:false,before:'none',after:'metadata'},{requested:true,before:'auto',after:'auto'}])('keeps video preparation outside cold document loading and honors requested playback: $requested',async({requested,before,after})=>{
 const ready=vi.spyOn(document,'readyState','get').mockReturnValue('loading'),reload=vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/profile/originals/download?receizId=video&kind=original',digest:source.digest},stream={assetId:'video',url:'https://receiz.com/video/clip.mp4',mimeType:'video/mp4'};
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(()=>root.render(<ProofMedia source={publicSource} title="Cold video" publicVideo={stream} autoOpen playVideoOnOpen={requested}/>));
  const video=host.querySelector('video')!;expect(video.src).toBe(stream.url);expect(video.controls).toBe(true);expect(video.preload).toBe(before);expect(video.autoplay).toBe(requested);
  video.currentTime=1;ready.mockReturnValue('complete');act(()=>window.dispatchEvent(new Event('load')));
  expect(host.querySelector('video')).toBe(video);expect(video.currentTime).toBe(1);expect(video.preload).toBe(after);expect(video.autoplay).toBe(requested);expect(reload).not.toHaveBeenCalled();expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('also defers passive metadata for already-retained original video without reopening or replacing it',async()=>{
 const ready=vi.spyOn(document,'readyState','get').mockReturnValue('loading');
 retained.mockReturnValue({...media,files:[{kind:'video',filename:'Clip.mp4',mimeType:'video/mp4',bytes:new Uint8Array([1,2,3]),payloadDigest:'b'.repeat(64)}]});
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:retained-video');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<ProofMedia source={source} title="Retained video"/>));
  const video=host.querySelector('video')!;expect(video.src).toBe('blob:retained-video');expect(video.controls).toBe(true);expect(video.preload).toBe('none');expect(video.autoplay).toBe(false);
  video.currentTime=1;ready.mockReturnValue('complete');act(()=>window.dispatchEvent(new Event('load')));
  expect(host.querySelector('video')).toBe(video);expect(video.currentTime).toBe(1);expect(video.preload).toBe('metadata');expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('keeps one public audio element and its position through full view without reading the separately sold Original',async()=>{
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/profile/originals/download?receizId=song&kind=original',digest:source.digest},stream={assetId:'song',url:'https://receiz.com/api/storage/object?bucket=receiz-profile-originals&path=originals%2Fartist%2Fsong.mp3',mimeType:'audio/mpeg'};
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const play=vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue(undefined),host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<ProofMedia source={publicSource} title="Public song" publicAudio={stream} autoOpen/>));
  const audio=host.querySelector('audio')!;expect(audio?.getAttribute('src')).toBe(stream.url);expect(audio.getAttribute('preload')).toBe('metadata');expect(audio.autoplay).toBe(false);expect(play).not.toHaveBeenCalled();
  act(()=>{Object.defineProperty(audio,'duration',{configurable:true,value:180});audio.currentTime=42;audio.dispatchEvent(new Event('loadedmetadata'));audio.dispatchEvent(new Event('timeupdate'));});
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Open full media view"]')!.click());expect(host.querySelectorAll('audio')).toHaveLength(1);expect(host.querySelector('audio')).toBe(audio);expect(audio.currentTime).toBe(42);expect(host.querySelector('dialog [aria-label="Seek audio"]')?.getAttribute('aria-valuetext')).toBe('0:42 of 3:00');
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Close media"]')!.click());expect(host.querySelector('audio')).toBe(audio);expect(audio.currentTime).toBe(42);expect(host.textContent).toContain('Public playback');expect(host.textContent).not.toContain('Original verified');expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('reuses an already verified audio Original instead of mounting competing public-stream controls',async()=>{
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/profile/originals/download?receizId=song&kind=original',digest:source.digest},stream={assetId:'song',url:'https://receiz.com/music/song.mp3',mimeType:'audio/mpeg'};
 retained.mockReturnValue({...media,files:[{kind:'audio',filename:'Song.mp3',mimeType:'audio/mpeg',bytes:new Uint8Array([1,2,3]),payloadDigest:'b'.repeat(64)}]});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:verified-song');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<ProofMedia source={publicSource} title="Public song" publicAudio={stream} autoOpen/>));expect(host.querySelector('audio')?.getAttribute('src')).toBe('blob:verified-song');expect(host.textContent).toContain('Original verified');expect(host.querySelectorAll('[aria-label="Open full media view"]')).toHaveLength(1);
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Open full media view"]')!.click());expect(host.querySelectorAll('dialog')).toHaveLength(1);expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('retries an audio object’s carried public text independently of its sealed Original',async()=>{
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/profile/originals/download?receizId=song&kind=original',digest:source.digest,postUrl:'https://receiz.com/v/20260601_0930/CD3A5EA2/12413334?a=ba6517cc&ms=1780320602933',hasLongForm:true},stream={assetId:'song',url:'https://receiz.com/music/song.mp3',mimeType:'audio/mpeg'};
 readPublic.mockRejectedValueOnce(Error('Public text unavailable.')).mockResolvedValue({title:'Song lyrics',text:'Carried public lyrics.',sha256:'e'.repeat(64),artifactDigest:'f'.repeat(64)});
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:public-lyrics');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<ProofMedia source={publicSource} title="Public song" publicAudio={stream}/>));await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!.click());
  expect(host.querySelector('.proof-media-error')?.textContent).toContain('Public text unavailable');await act(async()=>host.querySelector<HTMLButtonElement>('.proof-media-error button')!.click());expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe('Carried public lyrics.');expect(readPublic).toHaveBeenCalledTimes(2);expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('uses the carried asset title when an EPUB metadata title is a placeholder, without renaming its proof',async()=>{
 open.mockResolvedValue({...media,files:[{kind:'book',filename:'Unknown.epub',mimeType:'application/epub+zip',bytes:new Uint8Array([1]),payloadDigest:'book-fixture-title',chapters:[{title:'One',text:'A real chapter.'}],book:{title:'Unknown',author:null,images:[]}}]});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:book');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);try{await act(async()=>root.render(<ProofMedia source={source} title="The Actual Book" autoOpen/>));await act(()=>vi.dynamicImportSettled());expect(host.textContent).not.toContain('Unknown');expect(host.textContent).toContain('The Actual Book');expect(host.querySelector('a[download]')?.getAttribute('download')).toBe('The Actual Book.epub');expect(open).toHaveBeenCalledWith(source,expect.any(AbortSignal));}finally{act(()=>root.unmount());}
});
it('prepares carried text beside inline media without gating its opening and reuses an in-flight read when tapped',async()=>{
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/proof-material/packages/'+'b'.repeat(64)+'/artifact',digest:source.digest,postUrl:'https://receiz.com/v/20261012_1401/0C19C291/14611069?a=cd412215&ms=1791828092396',hasLongForm:true};
 let finish!:(reading:unknown)=>void;readPublic.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));open.mockResolvedValue({...media,files:[{kind:'image',filename:'Original.png',mimeType:'image/png',bytes:new Uint8Array([1]),payloadDigest:'b'.repeat(64)}]});
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:verified-original');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);try{
 await act(async()=>root.render(<ProofMedia source={publicSource} title="Object" autoOpen/>));expect(host.querySelector('.proof-image-open img')?.getAttribute('src')).toBe('blob:verified-original');expect(readPublic).toHaveBeenCalledOnce();expect(host.querySelector('dialog')).toBeNull();
 act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!.click());expect(readPublic).toHaveBeenCalledOnce();
 await act(async()=>finish({title:'Carried essay',text:'The prepared complete essay.',sha256:'e'.repeat(64),artifactDigest:'f'.repeat(64)}));expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe('The prepared complete essay.');
 act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Close media"]')!.click());act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!.click());expect(host.querySelector('dialog')?.open).toBe(true);expect(readPublic).toHaveBeenCalledOnce();expect(open).toHaveBeenCalledOnce();
 }finally{act(()=>root.unmount());}
});
it('opens and zooms a legacy public image and reads its public carried text without trying the sealed-download sale',async()=>{
 const preview='https://receiz.com/artwork/public-original.png',publicSource={kind:'public' as const,url:'https://receiz.com/api/profile/originals/download?receizId=old-image&kind=original',digest:'d'.repeat(64),postUrl:'https://receiz.com/v/20260811_2153/35D1E00F/13593419?a=c237f28b&ms=1786499609033',hasLongForm:true};
 readPublic.mockRejectedValueOnce(Error('Background preparation did not finish.')).mockRejectedValueOnce(Error('This public text could not be opened yet.')).mockResolvedValue({title:'Carried public text',text:'The exact verified public text.',sha256:'e'.repeat(64),artifactDigest:'f'.repeat(64)});
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:verified-text');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<ProofMedia source={publicSource} title="Legacy image" artworkUrl={preview} publicImageUrl={preview} autoOpen/>));
  expect(host.querySelector('.proof-image-open img')?.getAttribute('src')).toBe(preview);expect(host.textContent).not.toContain('Original verified');expect(host.querySelector('.proof-object-cover')).toBeNull();expect(open).not.toHaveBeenCalled();
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Open full image"]')!.click());expect(host.querySelector('dialog[open] img')?.getAttribute('src')).toBe(preview);
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click());expect(host.querySelector('dialog[open] img')?.getAttribute('style')).toContain('150%');expect(host.querySelector('dialog a[download]')).toBeNull();
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Close media"]')!.click());await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!.click());
  expect(host.querySelector('.proof-media-error')?.textContent).toContain('public text could not be opened');await act(async()=>host.querySelector<HTMLButtonElement>('.proof-media-error button')!.click());
  expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe('The exact verified public text.');expect(readPublic).toHaveBeenLastCalledWith(publicSource.postUrl,publicSource.digest,expect.any(AbortSignal));expect(readPublic).toHaveBeenCalledTimes(3);expect(open).not.toHaveBeenCalled();expect(host.querySelector('.proof-media-error')).toBeNull();
 }finally{act(()=>root.unmount());}
});
it('shows the existing public image immediately, then opens the verified image without a receipt request',async()=>{
 const artwork='https://receiz.com/api/proof-material/packages/'+'c'.repeat(64)+'/artifact';
 let finish!:(value:unknown)=>void;open.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:verified-image');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<ProofMedia source={source} title="An image" artworkUrl={artwork} autoOpen/>));
  expect(host.querySelector('img')?.getAttribute('src')).toBe(artwork);expect(host.querySelector('img')?.crossOrigin).toBe('anonymous');expect(host.querySelector('img')?.getAttribute('loading')).toBe('eager');expect(host.textContent).not.toContain('Original verified');
  await act(async()=>finish({...media,files:[{kind:'image',filename:'Original.png',mimeType:'image/png',bytes:new Uint8Array([1]),payloadDigest:'b'.repeat(64)}]}));
  expect(host.querySelector('.proof-image-open img')?.getAttribute('src')).toBe('blob:verified-image');expect(host.textContent).toContain('Original verified');expect(open).toHaveBeenCalledOnce();expect(host.innerHTML).not.toContain('/api/receiz/download');
 }finally{act(()=>root.unmount());}
});
it('starts a standalone cover eagerly while original verification remains pending, without marking the cover verified',async()=>{
 const artwork='https://receiz.com/api/profile/originals/media?receizId=song&slot=audioCover';
 let finish!:(value:unknown)=>void;open.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:verified-song');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const play=vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue(undefined);
 const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<ProofMedia source={source} title="Album" artworkUrl={artwork} autoOpen/>));
  expect(host.querySelector('img')?.getAttribute('loading')).toBe('eager');expect(host.querySelector('img')?.getAttribute('fetchpriority')).toBe('high');
  expect(host.querySelector('img')?.src).toBe(artwork);expect(host.textContent).not.toContain('Original verified');expect(open).toHaveBeenCalledOnce();
  await act(async()=>finish({...media,files:[{kind:'audio',filename:'Song.mp3',mimeType:'audio/mpeg',bytes:new Uint8Array([1]),payloadDigest:'b'.repeat(64)}]}));
  expect(host.querySelector('.proof-audio-artwork img')?.getAttribute('src')).toBe(artwork);
  expect(host.querySelector('.proof-audio-artwork img')?.getAttribute('loading')).toBe('eager');
  expect(host.querySelector('[aria-label="Play audio"]')).not.toBeNull();expect(play).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());}
});
it('shows public album artwork before opening and keeps controls tied to the verified original audio',async()=>{
 const artwork='https://receiz.com/api/profile/originals/media?receizId=song&slot=audioCover';
 open.mockResolvedValue({...media,files:[{kind:'audio',filename:'Song.mp3',mimeType:'audio/mpeg',bytes:new Uint8Array([1,2,3]),payloadDigest:'b'.repeat(64)}]});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:verified-song');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{act(()=>root.render(<ProofMedia source={source} title="Album" artworkUrl={artwork}/>));expect(host.querySelector('img')?.src).toBe(artwork);expect(open).not.toHaveBeenCalled();expect(host.textContent).not.toContain('Original verified');
  await act(async()=>host.querySelector<HTMLButtonElement>('.proof-object-cover')!.click());expect(host.querySelector('.proof-audio-artwork img')?.getAttribute('src')).toBe(artwork);expect(host.querySelector('audio')?.src).toBe('blob:verified-song');expect(host.querySelector('audio')?.controls).toBe(true);expect(host.querySelector('audio')?.autoplay).toBe(false);
 }finally{act(()=>root.unmount());}
});
it('keeps the artwork request mode when a proof-material cover moves from preview to the audio player',async()=>{
 const artwork='https://receiz.com/api/proof-material/packages/'+'c'.repeat(64)+'/artifact';
 open.mockResolvedValue({...media,files:[{kind:'audio',filename:'Song.mp3',mimeType:'audio/mpeg',bytes:new Uint8Array([1,2,3]),payloadDigest:'b'.repeat(64)}]});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:verified-song');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{act(()=>root.render(<ProofMedia source={source} title="Album" artworkUrl={artwork}/>));expect(host.querySelector('img')?.getAttribute('crossorigin')).toBe('anonymous');
  await act(async()=>host.querySelector<HTMLButtonElement>('.proof-object-cover')!.click());const cover=host.querySelector('.proof-audio-artwork img')!;expect(cover.getAttribute('src')).toBe(artwork);expect(cover.getAttribute('crossorigin')).toBe('anonymous');expect(cover.getAttribute('loading')).toBe('eager');expect(open).toHaveBeenCalledOnce();
 }finally{act(()=>root.unmount());}
});
it('falls back from broken artwork and never embeds an unsafe artwork URL',()=>{
 const host=document.createElement('div'),root=createRoot(host);
 try{act(()=>root.render(<ProofMedia source={source} title="Album" artworkUrl="https://other.example/cover.jpg"/>));expect(host.querySelector('img')).toBeNull();
  act(()=>root.render(<ProofMedia source={source} title="Album" artworkUrl="https://receiz.com/artwork/cover.jpg"/>));expect(host.querySelector('img')).not.toBeNull();act(()=>host.querySelector('img')!.dispatchEvent(new Event('error')));expect(host.querySelector('img')).toBeNull();expect(host.textContent).toContain('Experience the original');
 }finally{act(()=>root.unmount());}
});
it('retains the verified audio position and artwork when moving into full view',async()=>{
 const artwork='https://receiz.com/artwork/cover.jpg';open.mockResolvedValue({...media,files:[{kind:'audio',filename:'Song.mp3',mimeType:'audio/mpeg',bytes:new Uint8Array([1,2,3]),payloadDigest:'b'.repeat(64)}]});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:verified-song');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{act(()=>root.render(<ProofMedia source={source} title="Album" artworkUrl={artwork}/>));await act(async()=>host.querySelector<HTMLButtonElement>('.proof-object-cover')!.click());const inline=host.querySelector('audio')!;inline.currentTime=42;act(()=>inline.dispatchEvent(new Event('timeupdate')));act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Open full media view"]')!.click());const expanded=host.querySelector<HTMLAudioElement>('audio')!;expect(expanded).toBe(inline);Object.defineProperty(expanded,'duration',{configurable:true,value:180});act(()=>expanded.dispatchEvent(new Event('loadedmetadata')));expect(expanded.currentTime).toBe(42);expect(host.querySelectorAll('audio')).toHaveLength(1);expect(host.querySelector('dialog .proof-audio-artwork img')?.getAttribute('src')).toBe(artwork);
 }finally{act(()=>root.unmount());}
});
it('retains every paragraph without amplifying text into unbounded DOM nodes',async()=>{
 const text='A\n\n'.repeat(5000)+'The end.';open.mockResolvedValue({...media,files:[{...media.files[0],text}]});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:test-only');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host);
 try{act(()=>root.render(<ProofMedia source={source} title="Long essay"/>));await act(async()=>host.querySelector<HTMLButtonElement>('.proof-object-cover')!.click());expect(host.querySelector('.proof-reading-text')?.textContent).toBe(text);expect(host.querySelector('.proof-reading-paper')?.querySelectorAll('*')).toHaveLength(1);}finally{act(()=>root.unmount());}
});
it('opens complete media on demand, retains inert document URLs and releases them when closed',async()=>{
 open.mockResolvedValue(media);const url=vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:test-only'),release=vi.spyOn(URL,'revokeObjectURL');
 const host=document.createElement('div'),root=createRoot(host);
 try{act(()=>root.render(<ProofMedia source={source} title="Essay"/>));expect(open).not.toHaveBeenCalled();expect(host.textContent).not.toContain('Original verified');
  await act(async()=>host.querySelector<HTMLButtonElement>('.proof-object-cover')!.click());expect(host.textContent).toContain('Bound text');expect(host.textContent).toContain('Original verified');
  expect((url.mock.calls[0][0]as Blob).type).toBe('text/plain');expect(host.querySelector('iframe,script')).toBeNull();
 }finally{act(()=>root.unmount());}expect(release).toHaveBeenCalledWith('blob:test-only');
});
it('moves the single reader into its dialog and restores the inline view on close',async()=>{
 open.mockResolvedValue(media);vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:test-only');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{await act(async()=>root.render(<ProofMedia source={source} title="Essay"/>));await act(async()=>host.querySelector<HTMLButtonElement>('.proof-object-cover')!.click());
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!.click());expect(host.querySelectorAll('.proof-reading-paper')).toHaveLength(1);expect(host.querySelector('dialog')?.open).toBe(true);
  act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Close media"]')!.click());expect(host.querySelector('dialog')).toBeNull();expect(host.querySelectorAll('.proof-reading-paper')).toHaveLength(1);
 }finally{act(()=>root.unmount());host.remove();}
});
it('closes only the reader when Escape is pressed inside an asset sheet',async()=>{
 open.mockResolvedValue(media);vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:test-only');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const closeSheet=vi.fn(),host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{await act(async()=>root.render(<Sheet title="Public asset" onClose={closeSheet}><ProofMedia source={source} title="Essay"/></Sheet>));await act(async()=>host.querySelector<HTMLButtonElement>('.proof-object-cover')!.click());act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!.click());
  await act(async()=>host.querySelector('.proof-media-dialog')!.dispatchEvent(new Event('cancel',{bubbles:true,cancelable:true})));expect(closeSheet).not.toHaveBeenCalled();expect(host.querySelector('.proof-media-dialog')).toBeNull();expect(host.querySelector<HTMLDialogElement>('.sheet')?.open).toBe(true);
 }finally{act(()=>root.unmount());host.remove();}
});
it('opens complete inert text from a compact preview with the reading control',async()=>{
 const text='First paragraph.\n\n'+('A complete carried paragraph.\n\n'.repeat(80))+'<script>kept as text</script>\n\nThe final paragraph.';
 open.mockResolvedValue({...media,files:[{...media.files[0],filename:'Complete essay.txt',mimeType:'text/plain',text}]});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:test-only');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{await act(async()=>root.render(<ProofMedia source={source} title="Complete essay"/>));await act(async()=>host.querySelector<HTMLButtonElement>('.proof-object-cover')!.click());
  const read=host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]');expect(read).not.toBeNull();act(()=>read!.click());
  expect(host.querySelector('dialog')?.open).toBe(true);expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe(text);expect(host.querySelector('dialog script')).toBeNull();
  const paper=host.querySelector<HTMLElement>('dialog .proof-reading-paper')!;expect(paper.style.fontSize).toBe('17px');act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Larger text"]')!.click());expect(paper.style.fontSize).toBe('19px');
 }finally{act(()=>root.unmount());host.remove();}
});
it('reads the separately verified carried essay and restores its small opener on close',async()=>{
 const text='A carried essay.\n\n'+('A full paragraph.\n\n'.repeat(80))+'The end.',reading={title:'A carried essay',text,sha256:'c'.repeat(64),artifactDigest:'d'.repeat(64)};
 open.mockResolvedValue({artifactDigest:source.digest,files:[{...media.files[0],kind:'image',mimeType:'image/png'}],readText:async()=>reading});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:test-only');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host),publicSource={kind:'public' as const,url:'https://receiz.com/api/proof-material/packages/'+'b'.repeat(64)+'/artifact',digest:source.digest,postUrl:'https://receiz.com/v/20261012_1401/0C19C291/14611069?a=cd412215&ms=1791828092396',hasLongForm:true};
 try{await act(async()=>root.render(<ProofMedia source={publicSource} title="Object caption"/>));const read=host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!;expect(read).not.toBeNull();read.focus();await act(async()=>read.click());expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe(text);const paper=host.querySelector<HTMLElement>('dialog .proof-reading-paper')!;paper.scrollTop=120;act(()=>paper.dispatchEvent(new Event('scroll',{bubbles:true})));
  await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Close media"]')!.click());expect(host.querySelector('dialog')).toBeNull();expect(document.activeElement).toBe(read);await act(async()=>read.click());expect(host.querySelector<HTMLElement>('dialog .proof-reading-paper')?.scrollTop).toBe(120);expect(host.querySelector('.proof-carried-reading')?.textContent?.length).toBeLessThan(400);
 }finally{act(()=>root.unmount());host.remove();}
});
it('aborts and discards carried text when the selected post changes even with the same image',async()=>{
 let finish!:(value:unknown)=>void,signal:AbortSignal|undefined;
 open.mockResolvedValue({artifactDigest:source.digest,files:[{...media.files[0],kind:'image',mimeType:'image/png'}],readText:(value:AbortSignal)=>{signal=value;return new Promise(resolve=>{finish=resolve;});}});vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:test-only');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const host=document.createElement('div'),root=createRoot(host),publicSource={kind:'public' as const,url:'https://receiz.com/api/proof-material/packages/'+'b'.repeat(64)+'/artifact',digest:source.digest,postUrl:'https://receiz.com/v/20261012_1401/0C19C291/14611069?a=cd412215&ms=1791828092396',hasLongForm:true};
 try{await act(async()=>root.render(<ProofMedia source={publicSource} title="First post"/>));await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!.click());
  act(()=>root.render(<ProofMedia source={{...publicSource,postUrl:publicSource.postUrl.replace('cd412215','deadbeef')}} title="Second post"/>));expect(signal?.aborted).toBe(true);
  await act(async()=>finish({title:'Old essay',text:'Stale private-looking text must not appear.',sha256:'c'.repeat(64),artifactDigest:'d'.repeat(64)}));expect(host.querySelector('dialog')).toBeNull();expect(host.textContent).not.toContain('Stale private-looking');
 }finally{act(()=>root.unmount());}
});

it('opens imported authored text with the same reader without requesting a legacy post record',async()=>{
 const reading={title:'Image and essay',text:'The complete sealed essay.',sha256:'c'.repeat(64),artifactDigest:source.digest};
 open.mockResolvedValue({artifactDigest:source.digest,files:[{...media.files[0],kind:'image',mimeType:'image/png'}],readText:async()=>reading});
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:authored-essay');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:source.digest,byteLength:1,filename:'authored.receiz',mimeType:'application/json',bytes:{kind:'bytes',sha256:'d'.repeat(64),byteLength:1,contentByteLength:1,height:0}};
 const publicSource={kind:'public' as const,digest:source.digest,url:'https://receiz.com/api/profile/showcase/imported-source?reference='+encodeURIComponent(JSON.stringify(reference)),postUrl:'https://receiz.com/v/20261012_1401/0C19C291/14611069?a=cd412215&ms=1791828092396',hasLongForm:true};
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<ProofMedia source={publicSource} title={reading.title} publicImageUrl="https://receiz.com/image.jpg" autoOpen/>));
  await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]')!.click());
  expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe(reading.text);expect(readPublic).not.toHaveBeenCalled();expect(open).toHaveBeenCalledOnce();
 }finally{act(()=>root.unmount());host.remove();}
});

it.each([source,{kind:'public' as const,url:'https://receiz.com/api/proof-material/packages/'+'e'.repeat(64)+'/artifact',digest:'e'.repeat(64)}])('keeps canonical authored text accessible when optional projection hints are absent: $kind',async(selected)=>{
 const reading={title:'Held image and essay',text:'Carried on this device.',sha256:'c'.repeat(64),artifactDigest:source.digest};
 retained.mockReturnValue({artifactDigest:source.digest,files:[{...media.files[0],kind:'image',mimeType:'image/png'}],readText:async()=>reading});
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:held-essay');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 vi.spyOn(HTMLDialogElement.prototype,'showModal').mockImplementation(function(this:HTMLDialogElement){this.open=true;});vi.spyOn(HTMLDialogElement.prototype,'close').mockImplementation(function(this:HTMLDialogElement){this.open=false;});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<ProofMedia source={selected} title={reading.title}/>));
  const read=host.querySelector<HTMLButtonElement>('[aria-label="Read full text"]');expect(read).not.toBeNull();
  await act(async()=>read!.click());expect(host.querySelector('dialog .proof-reading-text')?.textContent).toBe(reading.text);expect(readPublic).not.toHaveBeenCalled();expect(open).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());host.remove();}
});


it('reuses one carried artwork resolution before considering the enclosing Original on a cold mount',async()=>{
 const runtime=await import('../src/receiz/asset-publication-runtime');
 const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:source.digest,filename:'original.png',mimeType:'image/png',byteLength:128,bytes:{kind:'bytes',height:0,byteLength:128,contentByteLength:128,sha256:'b'.repeat(64)}};
 const url='https://receiz.com/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference),file:'preview'});
 let deliver!:(value:unknown)=>void;
 const resolveArtwork=vi.fn(()=>new Promise(resolve=>{deliver=resolve;}));
 const loader=vi.spyOn(runtime,'loadAssetPublicationRuntime').mockResolvedValue({retainMountedMaterial:()=>()=>{},peekHeldProfileOriginalMaterial:()=>null,readHeldImportedProfileOriginalMaterial:resolveArtwork} as never);
 vi.stubGlobal('indexedDB',{});
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<ProofMedia source={{kind:'public',digest:source.digest,url:'https://receiz.com/v/20261105_1234/ABCDEFGH/123'}} title="Held artwork" publicImageUrl={url} artworkUrl={url} autoOpen/>));
  expect(loader).toHaveBeenCalledTimes(1);
  expect(resolveArtwork).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  expect(host.textContent).not.toContain('Opening the original');
  await act(async()=>deliver({payloadObjectUrl:'blob:held-image',payloadMimeType:'image/png',sealedArtifactSha256Hex:source.digest}));
  expect(host.querySelector('img')?.getAttribute('src')).toBe('blob:held-image');
  expect(open).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});


it.each(['audio','video'] as const)('reopens held %s offline without starting the streaming URL',async kind=>{
 const connection=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 const publicSource={kind:'public' as const,digest:source.digest,url:'https://receiz.com/api/proof-material/packages/'+'b'.repeat(64)+'/artifact'};
 const mimeType=kind==='audio'?'audio/mpeg':'video/mp4',stream={assetId:'saved-media',url:publicSource.url,mimeType};
 open.mockResolvedValue({...media,files:[{kind,filename:'Saved media',mimeType,bytes:new Uint8Array([1]),payloadDigest:'b'.repeat(64)}]});
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:held-media');
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<ProofMedia source={publicSource} title="Held media" {...(kind==='audio'?{publicAudio:stream}:{publicVideo:stream})} autoOpen/>));
  expect(open).toHaveBeenCalledExactlyOnceWith(publicSource,expect.any(AbortSignal));
  expect(host.querySelector(kind)?.getAttribute('src')).toBe('blob:held-media');
  expect(host.innerHTML).not.toContain(stream.url);
 }finally{await act(async()=>root.unmount());connection.mockRestore();}
});

it.each(['/asset/film/','/explore/#object/film','/#market/public/film'])('preserves the exact already playing film through %s and repeat renders offline',async path=>{
 const {passVideo}=await import('../src/features/media/video-handoff');
 const publicSource={kind:'public' as const,url:'https://receiz.com/api/profile/originals/download?receizId=film&kind=original',digest:source.digest};
 const stream={assetId:'film',itemId:'film',url:'https://receiz.com/video/clip.mp4',mimeType:'video/mp4'};
 const host=document.createElement('div'),root=createRoot(host),initial=location.href,previous=history.state;
 const player=document.createElement('video'),release=vi.fn();
 player.src=stream.url;player.currentTime=12;
 const load=vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});
 vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});
 vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 try{
  history.replaceState({publicObjectId:'film'},'',path);
  expect(passVideo('film',source.digest,stream.url,player,release)).toBe(true);
  for(const title of ['Film','Updated title']){
   await act(async()=>root.render(<ProofMedia source={publicSource} title={title} publicVideo={{...stream}} autoOpen={path.startsWith('/asset/')}/>));
   expect(host.querySelector('video')).toBe(player);
   expect(player.currentTime).toBe(12);
   expect(player.getAttribute('aria-label')).toBe(title);
  }
  expect(load).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
  await act(async()=>root.render(<ProofMedia source={{...publicSource,digest:'b'.repeat(64)}} title="New edition" publicVideo={stream}/>));
  expect(host.querySelector('video')).toBeNull();
  expect(release).toHaveBeenCalledTimes(1);
 }finally{act(()=>root.unmount());history.replaceState(previous,'',initial);}
 expect(release).toHaveBeenCalledTimes(1);
});
