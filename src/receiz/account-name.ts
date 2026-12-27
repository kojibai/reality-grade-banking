import {profileClaimOnlyNamespaces} from '../content/public-routes.mjs';
import {publicProfileUsername} from '../../native/receiz/app/lib/profile/receivingUsername.js';
export {publicProfileUsername};
import {projectReceizAccountDisplayName} from '../../native/receiz/packages/receiz-sdk/src/accountDisplayName.js';
export {projectReceizAccountDisplayName};
import {publicProfileDisplayName} from '../../native/receiz/app/lib/profile/displayName.js';
const names=/^[a-z0-9_]{3,24}$/;
export const publicProfileReservedNames=['drive','creators','circle','vote','participant','build','accept','receive','receiving','invitation','merchant','discover','feed','moments','meet','book','email','banking','guide','action','crypto','nft','nfts','economy','farmers','fuel','repairs','grocers','housing','workers','trust','money','deposit','fees','help','about','customers','switch','start','privacy','terms','docs','standard','standards','agent','agents','fraud','recover','proof','together','cooperate','protect','vaults','fit','coops','cooperatives','business','pay','api','asset','assets','auth','conformance','registry','explore','explorer','learn','legal','ledger','analytics','observatory','market','market-cap','native','offline','receipt','source','verify','proposals','matter','oembed','android','booking','institutions','developers','releases','app','embed','invoice','shares','shop','vault','for','schemas','u'] as const;
const reserved=new Set<string>(publicProfileReservedNames);
const reservedSelections=new Set([...publicProfileReservedNames,...profileClaimOnlyNamespaces].map(name=>name.replaceAll('-','_')));
const exactUsername=/^[a-z0-9]+(?:_[a-z0-9]+)*$/;
export const profileUsernameSelectionMessages={
 PROFILE_USERNAME_INVALID:'Use 3–24 lowercase letters or numbers. Separate words with a single underscore.',
 PROFILE_USERNAME_RESERVED:'That username is reserved for a Bankeiz page.',
} as const;
type ProfileUsernameSelectionError=keyof typeof profileUsernameSelectionMessages;

/** A new username must survive Receiz's existing canonicalization exactly.
 * Held profile names and legacy URLs continue through the separate reader. */
export function profileUsernameSelectionError(value:unknown):ProfileUsernameSelectionError|null {
 if(typeof value!=='string'||value.length<3||value.length>24||exactUsername.exec(value)?.[0]!==value)return 'PROFILE_USERNAME_INVALID';
 return reservedSelections.has(value)?'PROFILE_USERNAME_RESERVED':null;
}
export const profileUsername=(value:unknown):string|null=>typeof value==='string'&&(names.test(value)||/^receiz_[a-z0-9]{18}$/.test(value))?value:null;
export function profilePagePath(username:string){if(!profileUsername(username))throw Error('PROFILE_USERNAME_INVALID');return reserved.has(username)?`/u/${username}/`:`/${username}/`;}
export function profilePageUsername(path:string):string|null{
 const match=/^\/(?:u\/)?([a-z0-9_]+)\/?$/.exec(path);if(!match||!profileUsername(match[1])||!path.startsWith('/u/')&&reserved.has(match[1]))return null;return match[1];
}

/** Preserve Native's original-account resolver and the complete username
 * selected as a display name. This adapter changes no carried coordinates. */
export function publicAccountDisplayName(profile:Readonly<Record<string,unknown>>,fallback?:string):string{
 const username=typeof profile.username==='string'?profile.username:'';
 const receiving=typeof profile.receivingUsername==='string'?profile.receivingUsername:undefined;
 if(profile.displayNameSource==='username'&&username)return profileUsernameLabel(username,receiving)||'Receiz ID';
 const name=publicProfileDisplayName(profile,fallback);
 return /^receiz_[a-z0-9]{17}$/.test(name)?profileUsernameLabel(name,receiving)||'Receiz ID':name;
}

/** The visible handle matches the canonical username used by its links. */
export function profileUsernameLabel(username:string|null|undefined,receivingUsername?:string|null):string {
 // Prefer the complete owner-bound name; retain a known legacy name when
 // its full form is absent rather than erasing it or guessing a character.
 return publicProfileUsername(username??'',receivingUsername);
}

/** Contacts already carry the exact receiving name when it is known. */
export function publicContactDisplayName(contact:Readonly<{displayName?:string|null;username?:string|null;receivingUsername?:string|null}>):string {
 const displayName=contact.displayName;
 if(displayName&&!/^receiz_[a-z0-9]{17,18}$/.test(displayName))return displayName;
 return profileUsernameLabel(contact.username,contact.receivingUsername)||'Receiz account';
}
