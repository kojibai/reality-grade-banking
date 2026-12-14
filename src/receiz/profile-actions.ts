import type {PublicProfile,PublicProfileHeader} from './public-profile';
import {requestBankNavigation} from '../core/bank-navigation';
type MessageRecipient=Pick<PublicProfile,'userId'|'username'|'displayName'|'avatarUrl'>;
type AccountAction={id:number;kind:'send';profile:PublicProfile}|{id:number;kind:'messages';profile:MessageRecipient};
export type ProfileEditRequest={id:number;profile:PublicProfile;slot:HTMLElement|null;kind?:'create-asset';active?:boolean};
let owner:string|null=null,ownerHeader:PublicProfileHeader|null=null,edit:ProfileEditRequest|null=null,action:AccountAction|null=null,sequence=0;
const listeners=new Set<()=>void>();const notify=()=>listeners.forEach(fn=>fn());
export const subscribeProfileActions=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export const readProfileOwner=()=>owner;
export const readProfileOwnerHeader=()=>ownerHeader;
export function publishProfileOwner(uid:string|null,header?:PublicProfileHeader|null){const next=uid&&header?.userId===uid?header:null;if(owner!==uid||ownerHeader!==next){owner=uid;ownerHeader=next;if(edit?.profile.userId!==uid)edit=null;notify();}}
export const readProfileEdit=()=>edit;
export function beginProfileEdit(profile:PublicProfile){if(profile.userId!==owner)return;edit={id:++sequence,profile,slot:null};notify();}
export function beginProfileAssetCreation(profile:PublicProfile){if(profile.userId!==owner)return;edit={id:++sequence,profile,slot:null,kind:'create-asset'};notify();}
export function closeProfileEdit(id=edit?.id){if(edit?.id===id){edit=null;notify();}}
export function attachProfileEdit(id:number,slot:HTMLElement|null,active=true){if(edit?.id===id&&(edit.slot!==slot||edit.active!==active)){edit={...edit,slot,active};notify();}}
export function beginProfileAccountAction(...[kind,profile]:['send',PublicProfile]|['messages',MessageRecipient]){
 action=kind==='send'?{id:++sequence,kind,profile}:{id:++sequence,kind,profile};notify();requestBankNavigation(`#account/${kind}`);}
export const readProfileAccountAction=()=>action;
export function consumeProfileAccountAction(id:number){if(action?.id===id){action=null;notify();}}

let profileSigner:{uid:string;sign:()=>Promise<void>}|null=null;
export function registerProfilePbiSigner(uid:string,sign:()=>Promise<void>){const handler={uid,sign};profileSigner=handler;return()=>{if(profileSigner===handler)profileSigner=null;};}
export async function signProfileWithPbi(profile:PublicProfile){if(profile.userId!==owner||profileSigner?.uid!==profile.userId)throw Error('Reopen your account to sign this profile.');await profileSigner.sign();}
