import {shippedObservatoryDirectory} from '../src/observatory/directory';
import {PUBLIC_PROFILE_GROWTH_START} from '../src/observatory/profile-growth-window.mjs';
import type {PublicMarketCatalog} from '../src/receiz/public-market';
import {publicDirectoryCardVisible} from '../src/receiz/public-profile';
import {publicProfileDirectoryBindings} from '../src/receiz/public-profile-directory-contract';
import {publicAccountDisplayName} from '../src/receiz/account-name';

// Build only. The historical catalog predates corrected public registrations.
// Project the directory's exact labels only for headerless, pre-launch owners.
// Never import membership, inventory, artwork or history from a directory.
export function withRegisteredOwners(catalog:PublicMarketCatalog) {
 const start=Date.parse(PUBLIC_PROFILE_GROWTH_START);
 const legacy=new Set(catalog.items.flatMap(({ownerIdentity:o})=>o&&Date.parse(o.createdAt)<start?[o.userId]:[]));
 if(!legacy.size)return catalog;
 const bound=publicProfileDirectoryBindings(catalog);
 for(const head of catalog.publicProfileHeads??[])legacy.delete(String(head.profile.userId));
 const corrections=new Map<string,{username:string;createdAt:string;displayName:string}>();
 for(const head of shippedObservatoryDirectory().publicProfileHeads??[]){
  if(!legacy.has(String(head.profile.userId)))continue;
  const {userId,username,createdAt}=head.profile;
  if(typeof userId!=='string'||typeof username!=='string'||typeof createdAt!=='string'||!(Date.parse(createdAt)>=start)
     ||head.profile.isPrivate!==false||!bound({userId,username})||!publicDirectoryCardVisible(username,userId,catalog))continue;
  corrections.set(userId,{username,createdAt,displayName:publicAccountDisplayName(head.profile,username)});
 }
 if(!corrections.size)return catalog;
 return {...catalog,items:catalog.items.map(item=>{
  const owner=item.ownerIdentity,card=owner&&corrections.get(owner.userId);
  if(!owner||!card||card.username!==item.ownerUsername||owner.username!==card.username||!(Date.parse(owner.createdAt)<start))return item;
  return {...item,ownerIdentity:{...owner,createdAt:card.createdAt},ownerDisplayName:card.displayName};
 })};
}
