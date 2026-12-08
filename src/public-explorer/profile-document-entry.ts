import {readPublicFirstFrame,type PublicFirstFrame} from '../core/public-document-format';
import type {PublicProfile} from '../receiz/public-profile';
import {startPublicDocumentRuntime} from '../core/public-document-entry';

export type CarriedProfileFrame={generation:string;profile:PublicProfile;format:PublicFirstFrame};
const frames=new WeakMap<Element,CarriedProfileFrame|null>();
function profileFrameElement(root:HTMLElement){
 const next=root.nextElementSibling;
 return next?.tagName==='NOSCRIPT'?next.nextElementSibling:next;
}

/** A closed, owner-bound display frame. The full accepted family remains the
 * sole catalog adopted by the shared reader. */
export function readCarriedProfileFrame(root:HTMLElement):CarriedProfileFrame|null{
 const seed=profileFrameElement(root),format=readPublicFirstFrame(root);
 if(!format||root.dataset.publicProfileRendered!=='true'||seed?.id!=='public-profile-frame'||seed.nextElementSibling?.id!=='public-market-seed')return null;
 if(frames.has(seed))return frames.get(seed)??null;
 let result:CarriedProfileFrame|null=null;
 try{
  const raw=seed.textContent??'';
  if(raw.length<=32*1024*1024){
   const {generation,profile}=JSON.parse(raw) as Omit<CarriedProfileFrame,'format'>;
   if(/^[a-f0-9]{64}$/.test(generation)&&profile?.schema==='bankeiz.public-profile.v1'&&profile.username===root.dataset.publicProfileEntry&&
    typeof profile.userId==='string'&&profile.userId.length>0&&profile.nextCursor===null&&Array.isArray(profile.items)&&profile.stats?.originals===profile.items.length&&
    profile.items.every(item=>item.ownerIdentity?.userId===profile.userId&&item.ownerIdentity.username===profile.username))result={generation,profile,format};
  }
 }catch{/* Older or incomplete responses use the existing full-family reader. */}
 frames.set(seed,result);return result;
}
/** The complete carried profile precedes navigation's opening element. Its
 * presence means the parser has closed the profile JSON; its trailing payload
 * need not finish before the existing profile can become interactive. */
export function startProfileDocumentRuntime(start:()=>void,doc:Document=document):()=>void{
 const opening=()=>{const root=doc.getElementById('public-explore-root');return root&&readCarriedProfileFrame(root)?profileFrameElement(root)?.nextElementSibling??null:null;};
 return startPublicDocumentRuntime('explore',start,doc,()=>{
  if(opening())return true;
  const seed=doc.getElementById('public-profile-seed')??doc.getElementById('public-profile-error')??(doc.getElementById('public-explore-root')?.hasAttribute('data-public-profile-entry')?doc.getElementById('public-market-seed'):null);
  return seed?.nextElementSibling?.id==='receiz-navigation';
 },()=>opening()??doc.getElementById('receiz-navigation'));
}
