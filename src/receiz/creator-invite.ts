import {creatorCode} from './creator-report.js';

// A visitor selects one invite in their own account. The browser tab bounds
// its lifetime. This is routing metadata only, never a custody or clock input.
const key='bankeiz.creator.invite.v1';
export function selectedInvite(uid:string){
 try {
  const saved=JSON.parse(sessionStorage.getItem(key)??'null');
  if(saved?.uid===uid&&creatorCode(saved.ref))return saved.ref as string;
 } catch {/* Ordinary checkout works even if tab storage is unavailable. */}
}
export function selectInvite(uid:string,ref:string){
 if(!creatorCode(ref)||!uid)throw Error('INVITE_INVALID');
 sessionStorage.setItem(key,JSON.stringify({uid,ref}));
}
export function forgetInvite(uid:string){
 if(selectedInvite(uid))sessionStorage.removeItem(key);
}
