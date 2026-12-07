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
