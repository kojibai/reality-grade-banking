// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {FeedVideo} from '../src/public-feed/FeedPlayback';
import {DiscoveryVideo} from '../src/public-discover/DiscoveryVideo';
import {createFeedMusicOwner} from '../src/public-feed/feed-music-owner';
import {mountPublicPlayback} from '../src/receiz/held-public-playback';
import type {PublicMarketItem} from '../src/receiz/public-market';

const projection=vi.hoisted(()=>({read:vi.fn(),peek:vi.fn(),retain:vi.fn(()=>vi.fn())}));
vi.mock('../src/receiz/asset-publication-runtime',()=>({loadAssetPublicationRuntime:async()=>({readHeldImportedProfileOriginalMaterial:projection.read,peekHeldProfileOriginalMaterial:projection.peek,retainMountedMaterial:projection.retain})}));
const digest='a'.repeat(64);
const reference={schema:'receiz.imported-proof-source.v1',artifactSha256:digest,filename:'original.png',mimeType:'image/png',byteLength:12,bytes:{kind:'bytes',sha256:'b'.repeat(64),height:0,byteLength:12,contentByteLength:12}};
const playbackUrl='https://receiz.com/api/profile/showcase/imported-source?'+new URLSearchParams({reference:JSON.stringify(reference),file:'primary'});
function media(kind:'audio'|'video'):PublicMarketItem{
 return {id:kind,assetId:kind,category:'proof',sourceUrl:'https://receiz.com/creator/verified/'+kind,title:kind,summary:'',originalUrl:null,verifyUrl:null,originalDigest:digest,mediaKind:kind,playback:{url:playbackUrl,mimeType:kind==='video'?'video/mp4':'audio/wav'},pulse:null,sealedAt:null,ownerUsername:'creator',ownerDisplayName:'Creator',ownerProfileUrl:null,chart:[],priceUsd:null,changePct:null,authority:'projection-only',canTrade:false};
}
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();projection.read.mockReset();projection.peek.mockReset();projection.retain.mockClear();});

it('uses the imported video Blob in Feed and Discover before assigning any remote media URL',async()=>{
 vi.stubGlobal('indexedDB',{});
 const item=media('video'),host=document.createElement('div'),discover=createRoot(host);
 projection.read.mockResolvedValue({payloadObjectUrl:'blob:held-video',payloadMimeType:'video/mp4',sealedArtifactSha256Hex:digest});
 vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});
 const feed=document.createElement('div'),feedRoot=createRoot(feed);
 try{
  await act(async()=>feedRoot.render(<FeedVideo item={item} controls muted onMute={()=>{}}/>));
  await vi.waitFor(()=>expect(feed.querySelector('video')?.getAttribute('src')).toBe('blob:held-video'));
  await act(async()=>discover.render(<DiscoveryVideo item={item} active/>));
  await vi.waitFor(()=>expect(host.querySelector('video')?.getAttribute('src')).toBe('blob:held-video'));
  expect(projection.read).toHaveBeenCalledWith(reference,playbackUrl,{file:'primary'});
 }finally{act(()=>{feedRoot.unmount();discover.unmount();});}
});

it('keeps native music inert while the selected exact material is pending, then uses its held Blob',async()=>{
 vi.stubGlobal('indexedDB',{});
 let opened!:(value:unknown)=>void;
 projection.read.mockImplementation(()=>new Promise(resolve=>{opened=resolve;}));
 const players:HTMLAudioElement[]=[];
 const owner=createFeedMusicOwner(()=>{const audio=document.createElement('audio');players.push(audio);return audio;});
 const play=vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});
 try{
  owner.toggle([media('audio')],0);
  expect(players[0].hasAttribute('src')).toBe(false);
  expect(play).not.toHaveBeenCalled();
  await vi.waitFor(()=>expect(projection.read).toHaveBeenCalled());
  opened({payloadObjectUrl:'blob:held-audio',payloadMimeType:'audio/wav',sealedArtifactSha256Hex:digest});
  await vi.waitFor(()=>expect(players[0].getAttribute('src')).toBe('blob:held-audio'));
  expect(play).toHaveBeenCalledTimes(1);
 }finally{owner.dispose();}
});

it('retains the existing remote playback role when custody is empty and refuses a mismatched source',async()=>{
 vi.stubGlobal('indexedDB',{});
 const ready=vi.fn(),refused=vi.fn(),stream=media('audio').playback!;
 projection.read.mockResolvedValue(null);
 const release=mountPublicPlayback(stream,'audio',digest,ready,refused);
 try{
  await vi.waitFor(()=>expect(ready).toHaveBeenCalledExactlyOnceWith(playbackUrl));
  expect(refused).not.toHaveBeenCalled();
  mountPublicPlayback(stream,'audio','f'.repeat(64),ready,refused)();
  expect(refused).toHaveBeenCalledTimes(1);
  expect(ready).toHaveBeenCalledTimes(1);
 }finally{release();}
});

it.each(['feed-first','asset-first'])('moves the Feed decoder across roots (%s) and retains its Blob until departure',async order=>{
 vi.stubGlobal('indexedDB',{});
 const release=vi.fn();
 projection.retain.mockReturnValueOnce(release);
 projection.read.mockResolvedValue({payloadObjectUrl:'blob:held-video',payloadMimeType:'video/mp4',sealedArtifactSha256Hex:digest});
 vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();
 vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});
 const reload=vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});
 const {ProofStreamingVideo}=await import('../src/features/media/ProofStreamingVideo');
 const host=document.createElement('div'),root=createRoot(host),item=media('video');
 const destination=document.createElement('div'),asset=createRoot(destination);
 const start=location.href;
 try{
  history.replaceState(null,'','/feed/');
  await act(async()=>root.render(<FeedVideo item={item} controls muted onMute={()=>{}}/>));
  const video=host.querySelector('video')!;
  await vi.waitFor(()=>expect(video.getAttribute('src')).toBe('blob:held-video'));
  video.currentTime=7;
  history.replaceState(null,'','/asset/video/');
  if(order==='feed-first')act(()=>root.render(null));
  await act(async()=>asset.render(<ProofStreamingVideo itemId={item.id} digest={digest} url={playbackUrl} title="Film"/>));
  if(order==='asset-first')act(()=>root.render(null));
  expect(destination.querySelector('video')).toBe(video);
  expect(video.currentTime).toBe(7);
  expect(video.controls).toBe(true);
  expect(video.loop).toBe(false);
  expect(reload).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
  expect(projection.read).toHaveBeenCalledTimes(1);
  for(let index=0;index<10;index++){
   video.currentTime=12+index;
   history.replaceState(null,'','/feed/');
   if(order==='asset-first')act(()=>asset.render(null));
   await act(async()=>root.render(<FeedVideo item={item} controls muted onMute={()=>{}}/>));
   if(order==='feed-first')act(()=>asset.render(null));
   expect(host.querySelector('video')).toBe(video);
   expect(video.currentTime).toBe(12+index);
   expect(video.controls).toBe(false);
   expect(video.muted).toBe(true);
   expect(video.loop).toBe(true);
   expect(video.getAttribute('src')).toBe('blob:held-video');
   history.replaceState(null,'','/asset/video/');
   if(order==='feed-first')act(()=>root.render(null));
   act(()=>asset.render(<ProofStreamingVideo itemId={item.id} digest={digest} url={playbackUrl} title="Film"/>));
   if(order==='asset-first')act(()=>root.render(null));
   expect(destination.querySelector('video')).toBe(video);
   expect(video.currentTime).toBe(12+index);
  }
  expect(projection.read).toHaveBeenCalledTimes(1);
  expect(projection.retain).toHaveBeenCalledTimes(1);
  expect(reload).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
 }finally{act(()=>{root.unmount();asset.unmount();});history.replaceState(null,'',start);}
 expect(release).toHaveBeenCalledTimes(1);
});

it('drops mismatched, replaced and abandoned players before any other asset uses them',async()=>{
 const {passVideo,takeVideo}=await import('../src/features/media/video-handoff');
 const video=document.createElement('video'),release=vi.fn(),start=location.href;
 video.src='blob:held-video';
 try{
  history.replaceState(null,'','/asset/video/');
  const offer=()=>passVideo('video',digest,playbackUrl,video,release);
  expect(passVideo('other',digest,playbackUrl,video,release)).toBe(false);
  expect(offer()).toBe(true);
  expect(takeVideo('video','b'.repeat(64),playbackUrl)).toBeUndefined();
  expect(offer()).toBe(true);
  expect(takeVideo('video',digest,playbackUrl+'-other')).toBeUndefined();
  offer();offer();
  history.replaceState(null,'','/feed/');
  window.dispatchEvent(new Event('receiz-bank:surface'));
  expect(release).toHaveBeenCalledTimes(4);
 }finally{history.replaceState(null,'',start);}
});

it('drops an unclaimed return on a changed source or abandoned Feed',async()=>{
 const {registerFeedVideo,resumeFeedVideo,takeVideo}=await import('../src/features/media/video-handoff');
 const previous=location.href;
 const release=vi.fn();
 try{
  for(const mismatch of ['digest','url','id','route']){
   history.replaceState(null,'','/feed/');
   const video=document.createElement('video');
   video.src='blob:held-video';
   const leave=registerFeedVideo('video',digest,playbackUrl,video,release);
   history.replaceState(null,'','/asset/video/');
   leave();
   const player=takeVideo('video',digest,playbackUrl)!;
   history.replaceState(null,'','/feed/');
   player.release();
   if(mismatch==='route'){
    history.replaceState(null,'','/ledger/');
    window.dispatchEvent(new Event('receiz-bank:surface'));
   }
   expect(resumeFeedVideo(mismatch==='id'?'other':'video',mismatch==='digest'?'c'.repeat(64):digest,mismatch==='url'?'different':playbackUrl)).toBeUndefined();
  }
  expect(release).toHaveBeenCalledTimes(4);
 }finally{history.replaceState(null,'',previous);}
});
