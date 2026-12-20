import {expect,it} from 'vitest';
import {buildDiscoveryIndex,searchDiscovery} from '../src/public-discover/discovery-index';
import type {PublicMarketItem} from '../src/receiz/public-market';
const work=(id:string,extra:Partial<PublicMarketItem>={}):PublicMarketItem=>({id,assetId:id,title:id,summary:'',category:'proof',mediaKind:'image',sourceUrl:null,verifyUrl:null,originalUrl:null,originalDigest:null,pulse:null,sealedAt:null,ownerUsername:'bjklock',ownerDisplayName:'BJ Klock',ownerProfileUrl:null,priceUsd:null,changePct:null,chart:[],authority:'projection-only',canTrade:false,...extra});
it('searches carried work and creator text locally, including diacritics and multiple words',()=>{const song=work('bridge',{title:'A bridge',mediaKind:'audio',ownerDisplayName:'José Klock'}),index=buildDiscoveryIndex([song,work('other',{ownerUsername:'other'})]);expect(searchDiscovery(index,'jose bridge','All').items).toEqual([song]);expect(searchDiscovery(index,'@bjklock','People').people.map(p=>p.username)).toEqual(['bjklock']);expect(searchDiscovery(index,'','audio').items).toEqual([song]);});
it('deduplicates public rows and creators without mutating source or granting proof/ownership',()=>{const rows=[work('one'),work('two',{mediaKind:'moment'}),work('one')],before=JSON.stringify(rows),index=buildDiscoveryIndex(rows);expect(index.items).toHaveLength(2);expect(index.people).toHaveLength(1);expect(index.people[0].items).toHaveLength(2);expect(index.items[0]).toBe(rows[0]);expect(index.items.every(i=>i.canTrade===false&&i.authority==='projection-only')).toBe(true);expect(JSON.stringify(rows)).toBe(before);});
it('does not invent public people or infer profile verification from an Original signature',()=>{const index=buildDiscoveryIndex([work('one',{ownerUsername:'api',hasPbiSignature:true}),work('two',{ownerUsername:null})]);expect(index.people).toEqual([]);expect(searchDiscovery(index,'missing','All').items).toEqual([]);});

it('keeps the visible prefix when a new media kind arrives',()=>{const first=work('video',{mediaKind:'video'}),next=work('photo');expect(buildDiscoveryIndex([first,next]).items).toEqual([first,next]);});

it('finds partial handles with or without @ while retaining the full Receiz ID and profile route',()=>{const row=work('short-handle',{ownerUsername:'receiz_fyudsis',ownerDisplayName:'14,000,001'}),index=buildDiscoveryIndex([row]);expect(searchDiscovery(index,'@fyudsis','All').items).toEqual([row]);expect(searchDiscovery(index,'fyudsis','All').items).toEqual([row]);expect(searchDiscovery(index,'@fyudsis','People').people[0]?.username).toBe('receiz_fyudsis');expect(searchDiscovery(index,'@receiz_fyudsis','People').people).toHaveLength(1);expect(row.ownerUsername).toBe('receiz_fyudsis');});

it('includes images carrying long-form text in both Images and Essays, including their creators',()=>{
 const illustrated=work('illustrated-essay',{hasLongForm:true,ownerUsername:'writer'}),photo=work('photo',{hasLongForm:false,ownerUsername:'photographer'}),essay=work('text-essay',{mediaKind:'moment',hasLongForm:true,ownerUsername:'writer'}),lyrics=work('lyrics',{mediaKind:'audio',hasLongForm:true,ownerUsername:'musician'}),card=work('card',{category:'sports',hasLongForm:true,ownerUsername:'collector'}),index=buildDiscoveryIndex([illustrated,photo,essay,lyrics,card]);
 expect(searchDiscovery(index,'','essay').items.map(item=>item.id)).toEqual(['illustrated-essay','text-essay']);
 expect(searchDiscovery(index,'','essay').people.map(person=>person.username)).toEqual(['writer']);
 expect(searchDiscovery(index,'','image').items.map(item=>item.id)).toEqual(['illustrated-essay','photo']);
 expect(searchDiscovery(index,'illustrated','essay').items).toEqual([illustrated]);
 expect(searchDiscovery(index,'','All').items).toEqual([illustrated,photo,essay,lyrics]);
 expect(searchDiscovery(index,'collector','All').items).toEqual([]);
});

it('indexes a public person from the carried owner header even before their first Original',()=>{
 const username='receiz_pbahqdfouqyxgsifc',receivingUsername='pbahqdfouqyxgsifcy';
 const head={profile:{userId:'exact-owner',username,receivingUsername,displayName:'New creator',isPrivate:false},viewer:{canView:true},stats:{}};
 const index=buildDiscoveryIndex([],[head]);
 expect(searchDiscovery(index,'@'+receivingUsername,'People').people).toEqual([
  expect.objectContaining({username,receivingUsername,name:'New creator',items:[]})
 ]);
});

it('applies exact owner refusals only to People while keeping independently accepted public works',()=>{
 const owner={userId:'refused-uid',username:'bjklock',createdAt:'2026-01-01T12:00:00Z'},row=work('accepted-work',{ownerIdentity:owner}),refusal={profile:{userId:owner.userId,username:owner.username,isPrivate:true as const},viewer:{canView:false as const},stats:{}};
 const index=buildDiscoveryIndex([row],[refusal]);expect(index.people).toEqual([]);expect(index.items).toEqual([row]);expect(index.items[0]).toBe(row);
 const unrelated=buildDiscoveryIndex([{...row,ownerIdentity:{...owner,userId:'public-uid'}}],[refusal]);expect(unrelated.people.map(person=>person.username)).toEqual(['bjklock']);
});
