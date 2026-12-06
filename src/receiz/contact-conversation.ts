import {normalizeEmailRecipient,type ChatConversation} from './native-messaging';
import type {OrganizerContact} from './organizer-types';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const contactEmails=(contact:OrganizerContact)=>[...new Set([contact.email,...(Array.isArray(contact.emails)?contact.emails:[])].flatMap(value=>{
 const address=typeof value==='string'?normalizeEmailRecipient(value):null;return address?[address]:[];
}))];
export const contactConversationIds=(contact:OrganizerContact)=>[...new Set(contact.interactions.flatMap(event=>
 typeof event?.conversationId==='string'&&uuid.test(event.conversationId)?[event.conversationId.toLowerCase()]:[]))];

export function conversationContactKey(row:ChatConversation,owner:string){
 if(!owner)return null;
 const users=row.members.filter(member=>member.kind==='user');
 const peers=users.filter(member=>member.userId!==owner);
 const channel=row.emailChannel;
 if(channel){
  if(channel.ownerUserId!==owner||!['receiz.chat.email-channel.v1','receiz.chat.email-channel.v2'].includes(channel.schema))return null;
  const email=typeof channel.correspondentEmail==='string'?normalizeEmailRecipient(channel.correspondentEmail):null;
  const peer=channel.correspondentUserId||row.emailCorrespondent?.userId||'';
  if(!email||peer===owner||peers.some(member=>member.userId!==peer))return null;
  return {id:row.id,peer,email};
 }
 return row.kind==='dm'&&peers.length===1?{id:row.id,peer:peers[0].userId,email:''}:null;
}

export function savedConversationContact(contacts:readonly OrganizerContact[],key:{id?:string;peer?:string;email?:string}){
 const available=contacts.filter(row=>!key.peer||!row.linkedUserId||row.linkedUserId===key.peer);
 const thread=key.id?available.filter(row=>contactConversationIds(row).includes(key.id!)):[];
 const linked=key.peer?available.filter(row=>row.linkedUserId===key.peer):[];
 const email=key.email?available.filter(row=>contactEmails(row).includes(key.email!)):[];
 const matches=thread.length?thread:linked.length?linked:email;
 return matches.length===1?matches[0]:null;
}

export function contactConversationMatch(row:ChatConversation,owner:string,contact:OrganizerContact){
 const key=conversationContactKey(row,owner);
 if(!key||contact.linkedUserId&&key.peer&&contact.linkedUserId!==key.peer)return 0;
 if(contactConversationIds(contact).includes(key.id))return 3;
 if(key.peer&&contact.linkedUserId===key.peer)return 2;
 return key.email&&contactEmails(contact).includes(key.email)?1:0;
}
