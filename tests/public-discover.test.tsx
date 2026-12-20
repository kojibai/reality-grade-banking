// @vitest-environment happy-dom
import {act} from 'react';import {createRoot} from 'react-dom/client';import {afterEach,expect,it,vi} from 'vitest';
// Display/quote behavior controls its own operands; directory delivery has separate integration coverage.
vi.mock('../src/receiz/public-profile-directory',async original=>({...await original<typeof import('../src/receiz/public-profile-directory')>(),subscribePublicProfileDirectory:()=>()=>{}}));
import type {PublicMarketCatalog,PublicMarketItem} from '../src/receiz/public-market';
const load=vi.hoisted(()=>vi.fn(async()=>[]));vi.mock('../src/public-feed/feed-source',async original=>({...await original<typeof import('../src/public-feed/feed-source')>(),prepareFeedItems:load,prepareFeedCollectibles:vi.fn(async()=>[])}));
vi.mock('../src/receiz/prepared-bank-catalog',async original=>({...await original<typeof import('../src/receiz/prepared-bank-catalog')>(),readPreparedBankCatalog:vi.fn(async()=>null)}));
const publications=vi.hoisted(()=>new Set<(catalog?:PublicMarketCatalog)=>void>());
vi.mock('../src/receiz/asset-publication-adoption',async original=>({...await original<typeof import('../src/receiz/asset-publication-adoption')>(),subscribeAssetPublicationAdmissions:(listener:(catalog?:PublicMarketCatalog)=>void)=>{publications.add(listener);return()=>{publications.delete(listener);};}}));
vi.mock('../src/features/market/MarketFeedPopover',()=>({MarketFeedPopover:(p:any)=><div data-selected-work={p.selectedItemId??'all'} data-work-title={p.items.find((item:PublicMarketItem)=>item.id===p.selectedItemId)?.title}><button onClick={p.onClose}>Close discovery viewer</button></div>}));
import {Discover} from '../src/public-discover/Discover';Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const work=(id:string,mediaKind:PublicMarketItem['mediaKind']):PublicMarketItem=>({id,assetId:id,title:id,summary:'What we focus on grows',category:'proof',mediaKind,sourceUrl:null,verifyUrl:null,originalUrl:null,originalDigest:null,pulse:null,sealedAt:null,ownerUsername:'bjklock',ownerDisplayName:'BJ Klock',ownerProfileUrl:null,artworkUrl:'https://receiz.com/cover.png',priceUsd:null,changePct:null,chart:[],authority:'projection-only',canTrade:false});
afterEach(()=>{vi.restoreAllMocks();load.mockClear();});
it('opens the exact chosen work, closes to the retained filter and reads the public collection only once',async()=>{const host=document.createElement('div'),root=createRoot(host);document.body.append(host);try{await act(async()=>root.render(<Discover seed={[work('Song','audio'),work('Moment','moment')]} active/>));await act(async()=>[...host.querySelectorAll<HTMLButtonElement>('[aria-label="Discover categories"] button')].find(button=>button.textContent==='Music')!.click());expect(host.querySelector('[aria-label="Open Moment"]')).toBeNull();await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Open Song"]')!.click());expect(host.querySelector('[data-selected-work="Song"]')).not.toBeNull();await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Close discovery viewer')!.click());expect(host.querySelector('[data-selected-work]')).toBeNull();expect(host.querySelector('[aria-pressed=true]')?.textContent).toBe('Music');expect(load).toHaveBeenCalledTimes(1);}finally{act(()=>root.unmount());host.remove();}});
it('adopts confirmed publication additions and same-source changes without a read, stale rollback or resetting the open Discover view',async()=>{
 const retainedListeners=new Set(publications);
 const image={...work('image','image'),originalDigest:'e'.repeat(64),hasPbiSignature:false},seed=[image,work('Moment','moment')],host=document.createElement('div'),root=createRoot(host);document.body.append(host);
 const emit=(catalog?:PublicMarketCatalog)=>act(async()=>{for(const listener of publications)listener(catalog);});
 const catalog=(items:PublicMarketItem[],observedAt:string):PublicMarketCatalog=>({items,observedAt,complete:true,revision:observedAt,sourceCount:items.length});
 try{
  await act(async()=>root.render(<Discover seed={seed} active={false}/>));await act(async()=>[...host.querySelectorAll<HTMLButtonElement>('[aria-label="Discover categories"] button')].find(button=>button.textContent==='Images')!.click());
  const input=host.querySelector('input'),card=host.querySelector('[aria-label="Open image"]');await act(async()=>(card as HTMLButtonElement).click());Object.defineProperty(window,'scrollY',{value:777,configurable:true});
  await emit();expect(host.querySelector('[aria-label="Open Current Original"]')).toBeNull();
  const updated={...image,title:'Current Original',hasPbiSignature:true,pbiReceiptHash:'a'.repeat(64),ownerDisplayName:'Current creator'},added={...work('Confirmed addition','image'),originalDigest:'b'.repeat(64)};
  await emit(catalog([updated,added],'2026-11-04T15:00:00Z'));
  expect(host.querySelector('[aria-label="Open Current Original"]')).toBe(card);expect(host.querySelector('[data-selected-work="image"]')?.getAttribute('data-work-title')).toBe('Current Original');expect([...host.querySelectorAll('.discover-work-title')].map(row=>row.textContent)).toEqual(['Current Original','Confirmed addition']);
  await emit(catalog([{...updated,title:'Stale title'},work('Stale addition','image')],'2026-11-04T14:00:00Z'));expect(host.textContent).not.toContain('Stale title');expect(host.textContent).not.toContain('Stale addition');
  await emit(catalog([{...updated,title:'Different source',originalDigest:'f'.repeat(64)}],'2026-11-04T16:00:00Z'));expect(host.textContent).not.toContain('Different source');
  expect(host.querySelector('input')).toBe(input);expect(host.querySelector('[aria-pressed=true]')?.textContent).toBe('Images');expect(window.scrollY).toBe(777);expect(load).not.toHaveBeenCalled();
  await act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent==='Close discovery viewer')!.click());expect(host.querySelector('[aria-pressed=true]')?.textContent).toBe('Images');expect(host.querySelector('[aria-label="Open Confirmed addition"]')).not.toBeNull();
 }finally{act(()=>root.unmount());host.remove();Object.defineProperty(window,'scrollY',{value:0,configurable:true});}
 // The shared feed source keeps its document-wide listener; this view must remove only its own.
 expect(publications).toEqual(retainedListeners);
});
it('renders real carried moment words without substituting the receipt artwork or claiming profile verification',async()=>{const host=document.createElement('div'),root=createRoot(host);try{await act(async()=>root.render(<Discover seed={[{...work('Moment','moment'),hasPbiSignature:true}]} active={false}/>));expect(host.querySelector('.discover-cover img')).toBeNull();expect(host.querySelector('.discover-text-work')?.textContent).toContain('This happenedWhat we focus on grows');expect(host.querySelector('[aria-label*=verified]')).toBeNull();expect(load).not.toHaveBeenCalled();}finally{act(()=>root.unmount());}});
it('reveals the same search controls on upward scrolling and hides them on downward scrolling without another read',async()=>{const host=document.createElement('div'),root=createRoot(host),frames:FrameRequestCallback[]=[];vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{frames.push(fn);return frames.length;});vi.stubGlobal('cancelAnimationFrame',()=>{});document.body.append(host);const scroll=async(y:number)=>{Object.defineProperty(window,'scrollY',{value:y,configurable:true});await act(async()=>{dispatchEvent(new Event('scroll'));while(frames.length)frames.shift()!(0);});};try{await act(async()=>root.render(<Discover seed={[work('Song','audio')]} active/>));const input=host.querySelector('input');await scroll(450);expect(host.querySelector('.discover-search-tools')?.classList.contains('is-away')).toBe(true);await scroll(400);expect(host.querySelector('.discover-search-tools')?.classList.contains('is-away')).toBe(false);await scroll(470);expect(host.querySelector('.discover-search-tools')?.classList.contains('is-away')).toBe(true);expect(host.querySelector('input')).toBe(input);expect(host.querySelectorAll('input')).toHaveLength(1);expect(load).toHaveBeenCalledTimes(1);}finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();Object.defineProperty(window,'scrollY',{value:0,configurable:true});}});

it('keeps focused Discover search visible during scrolling and retains it when deactivated',async()=>{
 const host=document.createElement('div'),root=createRoot(host),frames:FrameRequestCallback[]=[],seed=[work('Song','audio')];vi.stubGlobal('requestAnimationFrame',(read:FrameRequestCallback)=>{frames.push(read);return frames.length;});vi.stubGlobal('cancelAnimationFrame',()=>{});Object.defineProperty(window,'scrollY',{value:0,configurable:true});document.body.append(host);
 const scroll=(y:number)=>act(()=>{Object.defineProperty(window,'scrollY',{value:y,configurable:true});dispatchEvent(new Event('scroll'));while(frames.length)frames.shift()!(0);});
 try{await act(async()=>root.render(<Discover seed={seed} active/>));const input=host.querySelector('input')!,tools=host.querySelector('.discover-search-tools')!;scroll(450);expect(tools.classList.contains('is-away')).toBe(true);act(()=>input.focus());expect(tools.classList.contains('is-away')).toBe(false);scroll(550);expect(tools.classList.contains('is-away')).toBe(false);act(()=>input.blur());scroll(650);expect(tools.classList.contains('is-away')).toBe(true);await act(async()=>root.render(<Discover seed={seed} active={false}/>));expect(host.querySelector('input')).toBe(input);expect(load).toHaveBeenCalledTimes(1);}finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();Object.defineProperty(window,'scrollY',{value:0,configurable:true});}
});
it('opens the header Feed in place and returns to the same discovery controls',async()=>{const host=document.createElement('div'),root=createRoot(host);try{await act(async()=>root.render(<Discover seed={[work('Song','audio')]} active={false}/>));const input=host.querySelector('input');await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Open feed"]')!.click());expect(host.querySelector('[data-selected-work="all"]')).not.toBeNull();await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Close discovery viewer')!.click());expect(host.querySelector('input')).toBe(input);expect(host.querySelector('[data-selected-work]')).toBeNull();}finally{act(()=>root.unmount());}});

it('keeps additional already-indexed people in the compact horizontal row',async()=>{const host=document.createElement('div'),root=createRoot(host),seed=['firstperson','secondperson','thirdperson','fourthperson'].map((username,i)=>({...work(String(i),'image'),ownerUsername:username,ownerDisplayName:username}));try{await act(async()=>root.render(<Discover seed={seed} active={false}/>));expect([...host.querySelectorAll('.discover-people-list a')].map(a=>a.getAttribute('href'))).toEqual(seed.map(item=>'/'+item.ownerUsername+'/'));expect(load).not.toHaveBeenCalled();}finally{act(()=>root.unmount());}});

it('continues the horizontal people row through the complete indexed list before its end',async()=>{const observed:{callback:IntersectionObserverCallback;options:IntersectionObserverInit;live:boolean}[]=[],host=document.createElement('div'),root=createRoot(host),seed=Array.from({length:55},(_,i)=>({...work('Work '+i,'image'),ownerUsername:'person_'+i,ownerDisplayName:'Person '+i}));vi.stubGlobal('IntersectionObserver',class{entry:{callback:IntersectionObserverCallback;options:IntersectionObserverInit;live:boolean};constructor(callback:IntersectionObserverCallback,options:IntersectionObserverInit){this.entry={callback,options,live:true};observed.push(this.entry);}observe(){}disconnect(){this.entry.live=false;}});document.body.append(host);try{await act(async()=>root.render(<Discover seed={seed} active/>));const row=host.querySelector('.discover-people-list');expect(row?.querySelectorAll('a')).toHaveLength(20);const continueRow=async()=>{const observer=[...observed].reverse().find(o=>o.live&&o.options.root===row)!;expect(observer.options.rootMargin).toBe('0px 400px');await act(async()=>observer.callback([{isIntersecting:true}]as IntersectionObserverEntry[],{}as IntersectionObserver));};await continueRow();expect(row?.querySelectorAll('a')).toHaveLength(40);await continueRow();expect(row?.querySelectorAll('a')).toHaveLength(55);expect(row).toBe(host.querySelector('.discover-people-list'));expect(load).toHaveBeenCalledTimes(1);}finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}});

it('expands People into viewport-scrolled batches from the same held collection',async()=>{
 const observed:{callback:IntersectionObserverCallback;options:IntersectionObserverInit;live:boolean;target?:Element}[]=[],host=document.createElement('div'),root=createRoot(host),seed=Array.from({length:55},(_,i)=>({...work('Work '+i,'image'),ownerUsername:'person_'+i,ownerDisplayName:'Person '+i}));
 vi.stubGlobal('IntersectionObserver',class{entry:typeof observed[number];constructor(callback:IntersectionObserverCallback,options:IntersectionObserverInit){this.entry={callback,options,live:true};observed.push(this.entry);}observe(target:Element){this.entry.target=target;}disconnect(){this.entry.live=false;}});document.body.append(host);
 try{
  await act(async()=>root.render(<Discover seed={seed} active/>));
  await act(async()=>[...host.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent?.startsWith('See all'))!.click());
  const list=host.querySelector('.discover-people-list')!;
  expect(list.querySelectorAll('a')).toHaveLength(20);
  const observer=[...observed].reverse().find(entry=>entry.live&&entry.target===list.lastElementChild)!;
  expect(observer.options.root??null).toBeNull();
  expect(observer.options.rootMargin).toBe('400px 0px');
  await act(async()=>observer.callback([{isIntersecting:true}]as IntersectionObserverEntry[],{}as IntersectionObserver));
  expect(list.querySelectorAll('a')).toHaveLength(40);
  await act(async()=>[...host.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent?.startsWith('Show more'))!.click());
  expect(list.querySelectorAll('a')).toHaveLength(55);
  expect(list.lastElementChild?.getAttribute('href')).toBe('/person_54/');
  expect([...host.querySelectorAll('button')].some(button=>button.textContent?.startsWith('Show more'))).toBe(false);
  expect(host.querySelector('.discover-people-list')).toBe(list);
  expect(load).toHaveBeenCalledTimes(1);
 }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it('omits sports from discovery seeds, search, artwork and category controls',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const card={...work('Retained card','image'),category:'sports' as const,artworkUrl:'https://receiz.com/unavailable-card.png'};
 const seed=[card,work('Visible work','moment')];
 try{
  await act(async()=>root.render(<Discover seed={seed} active={false}/>));
  expect(host.textContent).not.toContain('Collectibles');
  expect(host.querySelector('[aria-label="Open Retained card"]')).toBeNull();
  expect(host.querySelector('[aria-label="Open Visible work"]')).not.toBeNull();
  expect(host.innerHTML).not.toContain('unavailable-card.png');
  const {buildDiscoveryIndex,searchDiscovery}=await import('../src/public-discover/discovery-index');
  const index=buildDiscoveryIndex(seed);
  expect(searchDiscovery(index,'Retained card','All').items).toEqual([]);
  expect(index.people.flatMap(person=>person.items)).not.toContain(card);
  expect(seed[0]).toBe(card);
 }finally{act(()=>root.unmount())}
});
