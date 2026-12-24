import {projectTwinHistoryDisplay,TWIN_DISPLAY_MAX_BYTES,type TwinHistoryDisplay} from './twin-history-display';
import {profileUsername} from './public-profile';
import type {TwinSettings} from './twin-workspace';
import {emailReplyDisplay} from './email-reply-display';
import {accountCreationPresentation,accountPersonName} from './account-presentation';
import type {ChatConversation,ChatMessage,ChatPage,ChatPerson,ChatEmailChannel} from './native-messaging';
import {profileAvatarUrl} from './profile-avatar';
import {retainedChatAttachment} from './chat-attachment';
import {isOwnerTwinThreadKey} from './twin-conversations';

/** Optional display retention, never an artifact, grant, outbox or payment source. */
export type TwinAccessQuestion={id:string;question:string;answer?:string;offer?:true;recordId?:string};
export type OwnerDocumentWorkDisplay={threadKey:string;value:Record<string,unknown>};
export type ProposalDraftDisplay={conversationId:string;value:Record<string,unknown>};
export const PROPOSAL_DRAFT_MAX_BYTES=32*1024,PROPOSAL_DRAFT_MAX_ENTRIES=30;
const conversationIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** UI draft JSON only. Domain content is validated by the proposal editor. */
export function readProposalDraftDisplayValue(value:unknown):Record<string,unknown>|null {
 try{
  if(value===null||typeof value!=='object'||Array.isArray(value))return null;
  const ancestors=new Set<object>();let nodes=0;
  const valid=(entry:unknown,depth:number):boolean=>{
   if(++nodes>4096||depth>24)return false;
   if(entry===null||typeof entry==='string'||typeof entry==='boolean')return true;
   if(typeof entry==='number')return Number.isFinite(entry);
   if(typeof entry!=='object'||ancestors.has(entry))return false;
   const array=Array.isArray(entry),prototype=Object.getPrototypeOf(entry);
   if(array?prototype!==Array.prototype:prototype!==Object.prototype&&prototype!==null)return false;
   if(Object.getOwnPropertySymbols(entry).length)return false;
   const properties=Object.getOwnPropertyDescriptors(entry);ancestors.add(entry);
   try{
    if(array){if(entry.length>4096)return false;let bytes=entry.length>0;for(let i=0;i<entry.length;i++){const property=properties[String(i)];if(!property||!('value'in property))return false;const item=property.value;bytes=bytes&&typeof item==='number'&&Number.isInteger(item)&&item>=0&&item<=255;}if(bytes)return false;}
    for(const [key,property]of Object.entries(properties)){
     if(array&&key==='length')continue;
     if(!property.enumerable||!('value'in property)||array&&! /^(0|[1-9]\d*)$/.test(key)||/token|password|passphrase|secret|credential|authorization|privatekey|artifactbytes|filebytes|^bytes$|^file$|^constructor$|^prototype$|^proto$/.test(key.toLowerCase().replace(/[^a-z]/g,''))||!valid(property.value,depth+1))return false;
    }
    return true;
   }finally{ancestors.delete(entry);}
  };
  if(!valid(value,0))return null;const raw=JSON.stringify(value);if(new TextEncoder().encode(raw).byteLength>PROPOSAL_DRAFT_MAX_BYTES)return null;return JSON.parse(raw) as Record<string,unknown>;
 }catch{return null;}
}
function proposalDrafts(value:unknown):ProposalDraftDisplay[]|null {
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>PROPOSAL_DRAFT_MAX_ENTRIES)return null;
 const seen=new Set<string>(),result:ProposalDraftDisplay[]=[];
 for(const entry of value){const row=object(entry),draft=readProposalDraftDisplayValue(row.value);if(typeof row.conversationId!=='string'||!conversationIdPattern.test(row.conversationId)||seen.has(row.conversationId)||!draft||draft.conversationId!==undefined&&draft.conversationId!==row.conversationId)return null;seen.add(row.conversationId);result.push({conversationId:row.conversationId,value:draft});}
 return result;
}
function ownerDocumentWork(value:unknown,ownerUid:string):OwnerDocumentWorkDisplay[]|null{
 if(value===undefined)return[];if(!Array.isArray(value)||value.length>PROPOSAL_DRAFT_MAX_ENTRIES)return null;const seen=new Set<string>(),result:OwnerDocumentWorkDisplay[]=[];
 for(const entry of value){const row=object(entry),work=readProposalDraftDisplayValue(row.value);if(!isOwnerTwinThreadKey(row.threadKey,ownerUid)||seen.has(row.threadKey)||!work||work.threadKey!==row.threadKey||work.ownerUid!==ownerUid)return null;seen.add(row.threadKey);result.push({threadKey:row.threadKey,value:work});}return result;
}
export interface MessagingDisplay {
  schema:'bankeiz.messaging-display.v1';accountUid:string;inbox:ChatConversation[];pages:ChatPage[];
  twinAccess?:boolean;
  emailConversations?:boolean;
  twinAccessQuestions?:TwinAccessQuestion[];
  proposalDrafts?:ProposalDraftDisplay[];
  ownerDocumentWork?:OwnerDocumentWorkDisplay[];
  twinHistory?:TwinHistoryDisplay;
}
export type MessagingDisplaySource=Pick<MessagingDisplay,'accountUid'|'inbox'|'pages'|'twinAccess'|'twinAccessQuestions'|'emailConversations'|'proposalDrafts'|'ownerDocumentWork'|'twinHistory'>;
export const MESSAGING_DISPLAY_MAX_BYTES=1024*1024;
const encoder=new TextEncoder();
const size=(value:unknown)=>encoder.encode(JSON.stringify(value)).byteLength;
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const text=(value:unknown,max:number)=>typeof value==='string'?value.slice(0,max):'';
function retainedTwinSettings(value:unknown,uid:string):TwinSettings|undefined{
  const input=object(value),profile=object(input.profile),agent=object(input.agent),avatar=object(input.avatar);
  const username=profileUsername(profile.username);
  if(profile.userId!==uid||!username)return;
  const policy=input.agent===null?null:readProposalDraftDisplayValue(agent.policy);
  if(input.agent!==null&&(agent.ownerUserId!==uid||!agent.agentId||!policy))return;
  const image=profileAvatarUrl(avatar.avatarImageUrl);
  if(input.avatar!==null&&(avatar.ownerUserId!==uid||!avatar.avatarId||!image))return;
  const settings:TwinSettings={
    profile:{userId:uid,username,displayName:text(profile.displayName,150)},
    agent:policy?{version:Number(agent.version)||1,agentId:text(agent.agentId,200),ownerUserId:uid,displayName:text(agent.displayName,150),systemPersona:text(agent.systemPersona,2400),memoryScope:text(agent.memoryScope,40),capabilities:Array.isArray(agent.capabilities)?agent.capabilities.slice(0,40).map(value=>text(value,80)).filter(Boolean):[],policy,updatedAt:text(agent.updatedAt,48)}:null,
    avatar:image?{ownerUserId:uid,avatarId:text(avatar.avatarId,200),avatarImageUrl:image,visualStyle:text(avatar.visualStyle,80)}:null,
  };
  return size(settings)<=320*1024?settings:undefined;
}

function person(value:ChatPerson):ChatPerson {
  return {...accountCreationPresentation(value as unknown as Record<string,unknown>),kind:value.kind,userId:text(value.userId,200),username:text(value.username,100)||null,displayName:value.kind==='user'?accountPersonName(value):text(value.displayName,200)||null,avatarUrl:profileAvatarUrl(value.avatarUrl),aiAgentId:text(value.aiAgentId,100)||null};
}
// Keep the appointment display in the encrypted inbox. Never copy the
// meeting key, URL or arbitrary metadata into the display record.
function retainedInvitation(value:Record<string,unknown>,sender:string|null){
  if(value.kind!=='bankeiz.meeting.invitation'||value.schema!=='bankeiz.meeting.invitation.v1'||
    !sender||sender!==value.hostUserId||typeof value.eventId!=='string'||!conversationIdPattern.test(value.eventId))return null;
  const startAt=text(value.startAt,50),endAt=text(value.endAt,50);
  if(!(Date.parse(startAt)<Date.parse(endAt)))return null;
  return {kind:value.kind,schema:value.schema,eventId:value.eventId,hostUserId:sender,title:text(value.title,160),
    startAt,endAt,note:text(value.note,2000),displayOnly:true};
}
function message(value:ChatMessage,preview=false):ChatMessage {
  value=emailReplyDisplay(value);
  const payment=object(value.walletTransfer);
  const walletTransfer=payment.kind==='chat_transfer'?Object.fromEntries(['kind','senderUserId','recipientUserId','amountUsdCents','amountPhiMicro','transferId','note','transactionHref','receiptHref'].filter(key=>typeof payment[key]==='string').map(key=>[key,text(payment[key],key==='note'?280:4096)])):retainedInvitation(payment,value.senderUserId)??retainedChatAttachment(payment);
  if(value.senderKind==='external-email')return{id:text(value.id,200),conversationId:value.conversationId,senderKind:'external-email',senderUserId:null,senderAiId:null,senderDisplay:text(value.senderDisplay,200)||null,body:text(value.body,preview?1024:262144),createdAt:text(value.createdAt,50),receizedAt:text(value.receizedAt,50),receipt:null,sealedOriginalAvailable:false,walletTransfer:null,transport:{fromEmail:text(value.transport.fromEmail,254),recipientAlias:text(value.transport.recipientAlias,254),...(value.transport.subject?{subject:text(value.transport.subject,998)}:{})}};
  return {id:text(value.id,200),conversationId:value.conversationId,senderUserId:text(value.senderUserId,200),senderKind:value.senderKind,senderAiId:text(value.senderAiId,100)||null,senderDisplay:text(value.senderDisplay,200)||null,body:text(value.body,preview?1024:262144),createdAt:text(value.createdAt,50),receizedAt:text(value.receizedAt,50),receipt:null,sealedOriginalAvailable:false,walletTransfer};
}
function emailChannel(value:ChatEmailChannel|null|undefined):ChatEmailChannel|null{if(!value||!['receiz.chat.email-channel.v1','receiz.chat.email-channel.v2'].includes(value.schema))return null;return{schema:value.schema,ownerUserId:text(value.ownerUserId,200),...(value.correspondentUserId?{correspondentUserId:text(value.correspondentUserId,200)}:{}),correspondentEmail:text(value.correspondentEmail,254),displayName:text(value.displayName,200)||null,subject:text(value.subject,998)};}
function conversation(value:ChatConversation):ChatConversation {
  return {id:value.id,kind:value.kind,emailChannel:emailChannel(value.emailChannel),emailCorrespondent:value.emailCorrespondent?person(value.emailCorrespondent):null,title:text(value.title,1000),members:value.members.slice(0,50).map(person),aiAgents:[],defaultAiId:text(value.defaultAiId,100)||null,unreadCount:value.unreadCount,previewMessage:value.previewMessage?message(value.previewMessage,true):null,createdAt:text(value.createdAt,50),updatedAt:text(value.updatedAt,50),lastMessageAt:text(value.lastMessageAt,50)||null};
}
// Image metadata is optional; it must never evict the conversation or messages.
function withoutAvatars(value:ChatConversation):ChatConversation{return{...value,members:value.members.map(person=>({...person,avatarUrl:null}))};}
// Local replies share the existing bounded, owner-private display. Nothing here
// is an execution request, a remote memory entry or a verified receipt.
export function readTwinQuestions(value:unknown):TwinAccessQuestion[]{
  if(!Array.isArray(value))return [];
  return value.slice(-8).map(item=>{
    const row=object(item),answer=text(row.answer,1200),recordId=text(row.recordId,256);
    return {id:text(row.id,200),question:text(row.question,1200),
      ...(answer?{answer,...(row.offer===true?{offer:true as const}:{}),...(recordId&&recordId===row.recordId?{recordId}:{})}:{})};
  }).filter(row=>row.id&&row.question);
}
export function projectMessagingDisplay(source:MessagingDisplaySource):MessagingDisplay {
  const drafts=proposalDrafts(source.proposalDrafts),work=ownerDocumentWork(source.ownerDocumentWork,source.accountUid);if(!drafts||!work)throw Error('CHAT_PROPOSAL_DRAFT_INVALID');
  const questions=readTwinQuestions(source.twinAccessQuestions);
  const display:MessagingDisplay={schema:'bankeiz.messaging-display.v1',accountUid:source.accountUid,inbox:[],pages:[],...(typeof source.emailConversations==='boolean'?{emailConversations:source.emailConversations}:{}),...(typeof source.twinAccess==='boolean'?{twinAccess:source.twinAccess}:{}),...(questions.length?{twinAccessQuestions:questions}:{}),...(drafts.length?{proposalDrafts:drafts}:{}),...(work.length?{ownerDocumentWork:work}:{})};
  // Budget the exact UTF-8 JSON bytes once per row. Only descriptive attachment
  // metadata is held; no artifacts, pending writes or credentials are copied.
  let remaining=MESSAGING_DISPLAY_MAX_BYTES-size(display)-64;
  for(const row of source.inbox.slice(0,256)){
    let next=conversation(row),cost=size(next)+1;if(cost>remaining/2){next=withoutAvatars(next);cost=size(next)+1;}if(cost>remaining/2)break;
    display.inbox.push(next);remaining-=cost;
  }
  for(const row of source.pages.slice(-12).reverse()){
    const next:ChatPage={conversation:conversation(row.conversation),messages:[],hasMore:row.hasMore,nextCursor:row.nextCursor};
    let base=size(next)+128;if(base>remaining){next.conversation=withoutAvatars(next.conversation);base=size(next)+128;}if(base>remaining)continue;remaining-=base;
    // Prefer the newest messages, preserving their original order and IDs.
    for(const entry of row.messages.slice(-100).reverse()){
      const retained=message(entry),cost=size(retained)+1;if(cost>remaining)break;
      next.messages.unshift(retained);remaining-=cost;
    }
    if(next.messages.length<row.messages.length){next.hasMore=true;next.nextCursor=next.messages[0]?.createdAt??row.nextCursor;}
    display.pages.unshift(next);
  }
  if(source.twinHistory){
    const twin=projectTwinHistoryDisplay(source.twinHistory,source.accountUid,retainedTwinSettings(source.twinHistory.settings,source.accountUid));
    if(twin.selectedThreadKey||twin.threads.length||twin.directory.length||twin.settings||twin.work||twin.neurons||twin.neuronTotal||twin.currencies)display.twinHistory=twin;
  }
  return display;
}
function validMessage(value:unknown,conversationId:string):value is ChatMessage {
  const v=object(value);return typeof v.id==='string'&&v.id.length<=200&&v.conversationId===conversationId&&['user','ai','external-email'].includes(String(v.senderKind))&&(v.senderKind!=='external-email'||v.senderUserId===null&&v.senderAiId===null&&v.walletTransfer===null&&typeof object(v.transport).fromEmail==='string'&&typeof object(v.transport).recipientAlias==='string')&&typeof v.body==='string'&&v.body.length<=262144&&typeof v.createdAt==='string'&&Number.isFinite(Date.parse(v.createdAt));
}
function validConversation(value:unknown):value is ChatConversation {
  const v=object(value);return typeof v.id==='string'&&/^[\da-f-]{36}$/i.test(v.id)&&['dm','group'].includes(String(v.kind))&&typeof v.title==='string'&&Array.isArray(v.members)&&v.members.length<=50&&v.members.every(p=>typeof object(p).userId==='string')&&Number.isSafeInteger(v.unreadCount)&&(!v.previewMessage||validMessage(v.previewMessage,v.id));
}
export function readMessagingDisplay(value:unknown,accountUid?:string):MessagingDisplay|null {
  try{
    const v=object(value);
    if(v.schema!=='bankeiz.messaging-display.v1'||typeof v.accountUid!=='string'||!v.accountUid||v.accountUid.length>200||accountUid&&v.accountUid!==accountUid||!Array.isArray(v.inbox)||v.inbox.length>256||!v.inbox.every(validConversation)||!Array.isArray(v.pages)||v.pages.length>12||size(value)>MESSAGING_DISPLAY_MAX_BYTES+TWIN_DISPLAY_MAX_BYTES)return null;
    if(!v.pages.every(entry=>{const page=object(entry);return validConversation(page.conversation)&&Array.isArray(page.messages)&&page.messages.length<=100&&page.messages.every(m=>validMessage(m,(page.conversation as ChatConversation).id))&&typeof page.hasMore==='boolean'&&(page.nextCursor===null||typeof page.nextCursor==='string'&&Number.isFinite(Date.parse(page.nextCursor)));}))return null;
    return projectMessagingDisplay(v as unknown as MessagingDisplay);
  }catch{return null;}
}
export async function openMessagingRetention({load,save,isOpen}:{load:()=>Promise<unknown>;save:(value:MessagingDisplay,expected:unknown)=>Promise<void>;isOpen:()=>boolean}) {
  let previous:unknown=null,available=true;
  try{previous=await load();}catch{/* A later save still has to pass the vault's exact identity/revision checks. */}
  let known=readMessagingDisplay(previous),serialized=JSON.stringify(known),pending:MessagingDisplaySource|null=null,writing:Promise<void>|null=null;
  function capture(source:MessagingDisplaySource){
    if(!isOpen())return;
    const held=pending??known;
    pending={...source,...(source.twinAccessQuestions===undefined&&held?.accountUid===source.accountUid?{twinAccessQuestions:held.twinAccessQuestions}:{}),...(source.proposalDrafts===undefined&&held?.accountUid===source.accountUid?{proposalDrafts:held.proposalDrafts}:{}),...(source.ownerDocumentWork===undefined&&held?.accountUid===source.accountUid?{ownerDocumentWork:held.ownerDocumentWork}:{}),...(source.twinHistory===undefined&&held?.accountUid===source.accountUid?{twinHistory:held.twinHistory}:{})};
    queueMicrotask(()=>{void flush();});
  }
  async function flush():Promise<void>{
    if(writing)return writing;
    const attempt=(async()=>{
      while(pending&&isOpen()){
        const source=pending;pending=null;
        const next=projectMessagingDisplay(source),raw=JSON.stringify(next);known=next;
        if(raw===serialized||!available)continue;
        try{await save(next,previous);previous=next;serialized=raw;}catch{available=false;}
      }
      if(!isOpen())pending=null;
    })();
    writing=attempt;try{await attempt;}finally{if(writing===attempt)writing=null;}
  }
  return {
    known:()=>isOpen()?known:null,
    capture,
    retainTwinAccess(accountUid:string,twinAccess:boolean){
      const held=pending??known;if(held&&held.accountUid!==accountUid)return;
      if(held?.twinAccess!==twinAccess)capture({...held??{accountUid,inbox:[],pages:[]},twinAccess});
    },
    retainTwinAccessQuestions(accountUid:string,questions:readonly TwinAccessQuestion[]){
      const held=pending??known;if(held&&held.accountUid!==accountUid)return;
      capture({...held??{accountUid,inbox:[],pages:[]},twinAccessQuestions:questions.slice(-8)});
    },
    retainTwinHistory(accountUid:string,update:Partial<TwinHistoryDisplay>){
      const held=pending??known;
      if(held&&held.accountUid!==accountUid)return;
      capture({...held??{accountUid,inbox:[],pages:[]},twinHistory:{threads:[],directory:[],...held?.twinHistory,...update}});
    },
    flush,
    async flushRequired(){
      await flush();
      if(pending)await flush();
      // Display opening remains best effort. An explicit mutation checkpoint
      // must establish that the encrypted vault actually accepted this state.
      if(!isOpen()||!available||pending||serialized!==JSON.stringify(known))throw Error('CHAT_PROPOSAL_DRAFT_NOT_SAVED');
    },
  };
}
