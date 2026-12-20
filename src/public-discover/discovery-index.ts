import {displayAsset} from '../receiz/market-categories';
import {feedKind,type FeedKind} from '../public-feed/feed-items';
import {curatePublicProfileHead,readPublicProfileHeadRefusals,type PublicProfileHead,type PublicProfileHeadRefusal} from '../receiz/public-profile-header';
import {profileAvatarUrl} from '../receiz/profile-avatar';
import {publicAccountDisplayName,publicProfileUsername} from '../receiz/account-name';
import {profileUsername,profilePageUsername} from '../receiz/public-profile';
import type {PublicMarketItem} from '../receiz/public-market';
export type DiscoveryProfileHead=PublicProfileHead&Readonly<{avatarFallback?:string}>;
export type DiscoveryFilter='All'|'People'|FeedKind;
export const discoveryOwnerName=(item:PublicMarketItem)=>publicAccountDisplayName({displayName:item.ownerDisplayName,username:item.ownerUsername,receivingUsername:item.ownerReceivingUsername},item.ownerUsername??'');
export type DiscoveryPerson={username:string;receivingUsername?:string;name:string;avatarUrl:string|null;avatarProfile?:Readonly<Record<string,unknown>>;items:PublicMarketItem[]};
const normalize=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
const kinds:FeedKind[]=['image','book','audio','moment','video','essay','document','collectible'];
/** An index of the existing public presentation; never proof or custody admission. */
export function buildDiscoveryIndex(rows:readonly PublicMarketItem[],heads:readonly DiscoveryProfileHead[]=[],refusals:readonly PublicProfileHeadRefusal[]=readPublicProfileHeadRefusals(heads)){
 const seen=new Set<string>(),items:PublicMarketItem[]=[],people=new Map<string,DiscoveryPerson>(),refused=new Set(refusals.map(head=>head.profile.userId+'\0'+head.profile.username));
 for(const row of rows){if(!displayAsset(row)||seen.has(row.id))continue;seen.add(row.id);items.push(row);
  const username=profileUsername(row.ownerUsername);if(!username||!profilePageUsername(`/${username}/`)||row.ownerIdentity&&refused.has(row.ownerIdentity.userId+'\0'+username))continue;
  let person=people.get(username);if(!person){person={username,...(row.ownerReceivingUsername?{receivingUsername:row.ownerReceivingUsername}:{}),name:discoveryOwnerName(row),avatarUrl:row.ownerAvatarUrl??null,items:[]};people.set(username,person);}person.items.push(row);
 }
 for(const head of heads){
  const selected=curatePublicProfileHead(head);if(!selected)continue;
  const profile=selected.profile,username=String(profile.username),userId=String(profile.userId);
  if(refused.has(userId+'\0'+username))continue;
  const existing=people.get(username);
  if(existing?.items.some(item=>item.ownerIdentity?.userId!==userId))continue;
  const thumbnail=profileAvatarUrl(head.avatarFallback),custom=profileAvatarUrl(profile.avatarUrl),fallback=!custom&&thumbnail?.startsWith('data:image/webp;base64,')?thumbnail:null;
  const receiving=typeof profile.receivingUsername==='string'&&publicProfileUsername(username,profile.receivingUsername)===profile.receivingUsername?profile.receivingUsername:undefined;
  people.set(username,{username,receivingUsername:receiving,name:publicAccountDisplayName(profile,username),avatarUrl:custom??fallback,
   ...(!custom&&!fallback&&!existing?.items[0]?.ownerAvatarFallback?{avatarProfile:profile}:{}),items:existing?.items??[]});
 }
 return {items,people:[...people.values()],entries:new Map(items.map(item=>[item.id,normalize(`${item.title} ${item.summary} ${item.ownerDisplayName??''} @${item.ownerUsername??''}`)]))};
}
export type DiscoveryIndex=ReturnType<typeof buildDiscoveryIndex>;
export function searchDiscovery(index:DiscoveryIndex,query:string,filter:DiscoveryFilter){
 const words=normalize(query.trim()).split(/\s+/).filter(Boolean).map(word=>word.replace(/^@(?=[a-z0-9_])/,'')),matches=(text:string)=>words.every(word=>text.includes(word));
 const matchesKind=(item:PublicMarketItem)=>{if(filter==='All')return true;const kind=feedKind(item);return kind===filter||filter==='essay'&&kind==='image'&&item.hasLongForm===true;};
 const items=filter==='People'?[]:index.items.filter(item=>matchesKind(item)&&matches(index.entries.get(item.id)!));
 const people=index.people.filter(person=>(filter==='All'||filter==='People'||person.items.some(matchesKind))&&matches(normalize(`${person.name} @${person.username} ${person.receivingUsername??''}`)));
 return {items,people};
}

/** Initial composition only. Later additions retain the complete visible prefix. */
export function orderDiscoveryItems(rows:readonly PublicMarketItem[]):PublicMarketItem[]{
 const index=buildDiscoveryIndex(rows),buckets=new Map<FeedKind,PublicMarketItem[]>();
 for(const item of index.items){const kind=feedKind(item),bucket=buckets.get(kind)??[];bucket.push(item);buckets.set(kind,bucket);}
 const out:PublicMarketItem[]=[];for(let at=0;out.length<index.items.length;at++)for(const kind of kinds){const item=buckets.get(kind)?.[at];if(item)out.push(item);}return out;
}
