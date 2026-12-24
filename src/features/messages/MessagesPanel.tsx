import {useDeviceTwin} from './useDeviceTwin';
import {callableOwner,hasSavedPersona,hasSavedPortrait} from './owner-twin';
import type {TwinWorkspace} from '../../receiz/twin-workspace';
import {readTwinQuestions,type TwinAccessQuestion} from '../../receiz/messaging-retention';
import {localTwinReply} from '../../receiz/local-twin-reply';
import {contactConversationIds,contactConversationMatch,contactEmails,conversationContactKey} from '../../receiz/contact-conversation';
import type {OrganizerContact} from '../../receiz/organizer-types';
import {isVerifiedEmailMessageEntry,type EmailMessageObservation} from '../../receiz/email-message-entry';
import {mergeChatMessages} from '../../receiz/native-messaging';
import {EmailMessage} from './EmailMessage';
import {peekPrivateHistory} from '../../receiz/private-history-restore';
import type {TwinRecordLink} from './TwinMessageText';
import {TwinMessageText,twinDirections,hasTwinDirection,type TwinDirections,type BankDestination} from './TwinMessageText';
import {profileUsernameLabel,publicContactDisplayName} from '../../receiz/account-name';
import {MessageNavigation} from './MessageNavigation';
import {MeetingInvitation} from './MeetingInvitation';
import {openMeetingInvitation,relatedMeetingRooms,type MeetingEntry} from '../../receiz/meeting-invitation';
import {InlineOpening} from '../../components/InlineOpening';
import {TwinWorkspaceOpening,TwinPresenceLight} from './TwinWorkspaceOpening';
import type {HeldMindConversation,HeldMindLedger} from '../../receiz/twin-mind-display';
import type {MoneyReceipt} from '../../receiz/money-workspace';
import type {MoneyQuestion} from '../../receiz/money-conversation';
import {isOwnerTwinThreadKey,type TwinConversation} from '../../receiz/twin-conversations';
import {mergeTwinTranscript,TWIN_DISPLAY_MAX_MESSAGES,TWIN_DISPLAY_MAX_THREADS,type HeldTwinTranscript} from '../../receiz/twin-history-display';
import {TwinConversations} from './TwinConversations';
import {businessActivityLabel} from './business-activity';
import {automaticTwinOwnerContext} from '../../receiz/twin-owner-context';
import {BUSINESS_OPENING_MESSAGE,BUSINESS_FIRST_TASK,type BusinessStart} from './useBusinessEntry';
import {conversationPeople,peopleSearchQuery,peopleSuggestions} from '../../receiz/people-search';
import {AccountProfileLink} from '../../components/AccountProfileLink';
import {ProfileAvatar} from '../../components/ProfileAvatar';
import {identityProfileUsername,identityProfileAvatar} from '../../receiz/profile-avatar';
import {chatReplyPerson,ReplyIdentity} from './ReplyIdentity';
import type {PeerTypingController} from '../../receiz/peer-typing';
import {OwnerDocuments} from './OwnerDocuments';
import {readWorkspaceFile} from '../../receiz/workspace-file-share';
import {RelationshipWorkspacePanel} from './RelationshipWorkspacePanel';
import {WorkspaceHeader,type RelationshipWorkspaceTab} from './WorkspaceHeader';
import {assertBusinessContextText} from '../../receiz/business-document-context';
import {relationshipTwinKey,relationshipContext} from '../../receiz/relationship-workspace';
import type {MessageCreateKind} from './MessageCreateMenu';
import {MessageComposer,TypingBubble} from './MessagePresentation';
export {MessageComposer,TypingBubble} from './MessagePresentation';
import type {DocumentAuthoringWorkspace} from '../../receiz/chat-document-workspace';
import {readChatDocument,isChatDocumentSignatureBody} from '../../receiz/chat-document';
import {RelationshipMessage} from './RelationshipMessage';
import {readChatProposal,isProposalEventBody} from '../../receiz/chat-proposal';
import type {ChatProposalWorkspace} from '../../receiz/chat-proposal-workspace';
import {NotificationsControl} from './NotificationsControl';
import type {NotificationTarget} from '../../pwa/notification-target';
import {lazy,memo,Suspense,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {ArrowUpRight,Brain,CalendarDays,Check,ChevronLeft,Paperclip,Phone,Search,Users,Video,PanelRightOpen} from 'lucide-react';
import {BankMark} from '../../components/BankMark';
import {Sheet} from '../../components/Sheet';
import {CallPortal} from './CallPortal';
import type {OpenIdentity} from '../../receiz/native-identity';
import {normalizeEmailRecipient,MessagingError,type ChatConversation,type ChatMessage,type ChatPage,type ChatPerson,type NativeMessaging} from '../../receiz/native-messaging';
import type {NativeTwinAsk,NativeTwinMemory,NativeTwinReply} from '../../receiz/native-twin';
import type {OrganizerEntry} from './organizer/OrganizerPanel';
let organizerModule:Promise<{default:typeof import('./organizer/OrganizerPanel').OrganizerPanel}>|undefined,organizerCodeReady=false;
let OrganizerPanel:typeof import('./organizer/OrganizerPanel').OrganizerPanel|undefined;
export const preloadMessageOrganizer=()=>organizerModule??=import('./organizer/OrganizerPanel').then(module=>{OrganizerPanel=module.OrganizerPanel;organizerCodeReady=true;return{default:module.OrganizerPanel};}).catch(cause=>{organizerModule=undefined;throw cause;});
const TwinUpgradePanel=lazy(()=>import('./TwinUpgradePanel').then(module=>({default:module.TwinUpgradePanel})));
let twinWorkspaceCode:Promise<{default:typeof import('./TwinWorkspacePanel').TwinWorkspacePanel}>|undefined;
const loadTwinWorkspaceCode=()=>twinWorkspaceCode??=import('./TwinWorkspacePanel').then(module=>({default:module.TwinWorkspacePanel}));
const TwinWorkspacePanel=lazy(loadTwinWorkspaceCode);
import {TwinNeurons as TwinCreditsPanel} from './TwinNeurons';
const MoneyReceipts=lazy(()=>import('./MoneyReceipts').then(module=>({default:module.MoneyReceipts})));
let BusinessReceipts:typeof import('./BusinessReceipts').BusinessReceipts|undefined,receiptCode:Promise<void>|undefined;
const prepareBusinessReceiptCode=()=>receiptCode??=import('./BusinessReceipts').then(module=>{BusinessReceipts=module.BusinessReceipts;}).catch(cause=>{receiptCode=undefined;throw cause;});
import type {BusinessChatReceipt,TwinDocumentDraft} from '../../receiz/business-chat';

const DocumentComposer=lazy(()=>import('./documents/DocumentComposer').then(module=>({default:module.DocumentComposer})));

const CallPanel=lazy(()=>import('./CallPanel').then(module=>({default:module.CallPanel})));
import './messages.css';

export interface MessagesPanelProps {
  onVisit?:(destination:BankDestination)=>void;
  identity:OpenIdentity;active:boolean;onClose():void;onOpen?():void;onReceive?():void;onRefresh?():void;onPreparePayment?:(recipient?:{userId:string;username:string})=>void;
  heldLedger?:HeldMindLedger;
  twinContextRecords?:TwinRecords|(()=>TwinRecords);
  initialRecipient?:{id:number;person:{userId:string;username:string;displayName:string;avatarUrl:string|null}}|null;
  initialNotification?:NotificationTarget|null;
  initialEmailMessage?:EmailMessageObservation|null;
  initialMeeting?:MeetingEntry|null;
  initialTwin?:boolean;
  initialBusinessRequest?:{id:string;start?:BusinessStart}|null;
  onBusinessConsumed?:(id:string)=>void;
}
type Mode='twin'|'inbox'|'thread'|'new'|'email'|'call';
type ContactEmail={address:string;name:string};
type TwinExchange={id:string;question:string;reply:NativeTwinReply;memoryIds:string[];acceptedAt?:string;messages?:Array<{id:string;body:string;displayBody?:string}>;stream?:string;activity?:string;pending?:boolean;recovery?:MoneyQuestion};
function openingTwinExchange(question:NativeTwinAsk):TwinExchange{return{id:question.requestId,question:question.message,memoryIds:[],messages:[],pending:true,reply:{requestId:question.requestId,message:'',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[]}};}
type TwinHeldThread={title:string;draft:string;exchanges:TwinExchange[];pending:MoneyQuestion|null;moneyReceipts:Record<string,MoneyReceipt[]>;moneyQuestions:Record<string,string>;businessReceipts:Record<string,BusinessChatReceipt[]>;businessContext:BusinessChatReceipt[];history:NativeTwinMemory[];cursor:string|null;hasMore:boolean;accessQuestions:TwinAccessQuestion[];files:File[];start:BusinessStart|null;hydrated:boolean;restored?:boolean};
function restoredTwinThread(thread:HeldTwinTranscript):TwinHeldThread {
  return {title:thread.title,draft:'',exchanges:[],pending:null,moneyReceipts:{},moneyQuestions:{},businessReceipts:{},businessContext:[],history:thread.entries,cursor:thread.nextCursor,hasMore:thread.hasMore,accessQuestions:[],files:[],start:null,hydrated:true,restored:true};
}
function acceptedTwinEntries(exchange:TwinExchange):NativeTwinMemory[] {
  if(!exchange.acceptedAt||!exchange.reply.message)return [];
  const {reply}=exchange;
  const reflowed=exchange.messages?.find(message=>message.id===reply.requestId)?.displayBody;
  if(currentTwinMemoryIds(exchange.question,reply).length){
    const [user,assistant]=reply.memory.slice(-2);
    return [user,reflowed?{...assistant,body:reflowed}:assistant];
  }
  const metadata={createdAt:exchange.acceptedAt,scope:'session',channel:'profile'} as const;
  return [
    {...metadata,id:'display:'+exchange.id+':user',role:'user',body:exchange.question},
    {...metadata,id:'display:'+exchange.id+':assistant',role:'assistant',body:reflowed??reply.message},
  ];
}
function heldTwinTranscript(threadKey:string,thread:TwinHeldThread):HeldTwinTranscript {
  const accepted=thread.exchanges.filter(row=>row.acceptedAt&&!row.pending);
  const recent=mergeTwinTranscript(thread.history.slice(-TWIN_DISPLAY_MAX_MESSAGES),...accepted.slice(-TWIN_DISPLAY_MAX_MESSAGES/2).map(acceptedTwinEntries));
  const omitted=thread.history.length>TWIN_DISPLAY_MAX_MESSAGES||accepted.length>TWIN_DISPLAY_MAX_MESSAGES/2||recent.length>TWIN_DISPLAY_MAX_MESSAGES;
  return {threadKey,title:thread.title,entries:recent.slice(-TWIN_DISPLAY_MAX_MESSAGES),nextCursor:omitted?null:thread.cursor,hasMore:omitted||thread.hasMore||(!thread.history.length&&accepted.length>0)};
}

type PendingChatMessage={id:string;body:string;createdAt:string;status:'sending'|'unknown'|'refused'};
type ActiveCall={id:string;mode:'voice'|'video'};
type HeldCall={conversationId:string;title:string;video:boolean;callId?:string};
const TwinAccessExchange=memo(function TwinAccessExchange({row,onUpgrade,guide,paid,recordLink,destinations}:{guide?:ReactNode;destinations?:TwinDirections;row:TwinAccessQuestion;onUpgrade(question:string):void;paid:boolean;recordLink?:TwinRecordLink}){
  const business=row.question===BUSINESS_OPENING_MESSAGE;
  const link=row.recordId?recordLink?.(row.recordId):null;
  const offer=!paid&&(!row.answer||row.offer);
  const button=<button type="button" onClick={()=>onUpgrade(row.question)}>{business?'Get Business — $149/month':'Explore Business'}<ArrowUpRight size={16}/></button>;
  const reply=row.answer&&!offer?<div className={'bank-twin-reply'+(paid?'':' bank-twin-access-reply')}><span>Your Twin</span><p className="bank-twin-local-answer">{twinDirections(row.answer,destinations)}</p>{link&&<a href={link.href} onClick={link.onClick} className="bank-twin-inline-link">View receipt</a>}</div>:
    <div className="bank-twin-reply bank-twin-access-reply"><span>{business?'Your agent · Business':'Your Twin'}</span>
    {row.answer&&<p className="bank-twin-local-answer">{twinDirections(row.answer,destinations)}</p>}
    <details open={business}><summary>What Business adds</summary><ul>
    <li><strong>Know where your money stands.</strong> Ask about the payment records, costs and commitments you share. See what came in, what went out and what needs attention.</li>
    <li><strong>Make getting paid less work.</strong> Prepare a clear payment request, client response or follow-up with the work and available payment history in view.</li>
    <li><strong>Get the money admin off your evening.</strong> Turn the records you bring into a useful summary, working document or handover you can review.</li>
    <li><strong>Work through the next money move.</strong> Compare an upcoming cost or prepare a supported payment to people or employees. Review the recipient, amount and action before approving it.</li>
    <li><strong>Keep clients moving while you work.</strong> Set up answers to payment questions, your domain and team routes. Keep the supported context connected across conforming apps.</li>
  </ul><p>Ask here with the background you choose. Set up your agent, client payment answers, domain and team routes in the same account. Keep your ID, messages and history. Your Twin is included in Messages. Business adds optional financial tools.</p><p><strong>Business — $149/month.</strong> Renews monthly until cancelled. Review the plan before paying. Your core proof objects, ownership and supported value stay free.</p></details>{button}</div>;
  return <div className="bank-twin-exchange"><div className="bank-message-own">{row.question}</div>{reply}{row.answer&&guide}</div>;
});
function ConversationAvatar({row,owner}:{row:ChatConversation;owner:string}){
 const peers=row.emailCorrespondent&&row.emailCorrespondent.userId!==owner?[row.emailCorrespondent]:row.members.filter(person=>person.kind==='user'&&person.userId!==owner).slice(0,2);
 return <span className={'bank-conversation-avatar'+(row.kind==='group'&&peers.length>1?' group':'')} aria-hidden="true">{peers.length?peers.slice(0,row.kind==='group'?2:1).map(person=><ProfileAvatar account={person} key={person.userId} src={person.avatarUrl} name={personName(person)}/>):<ProfileAvatar name={row.title}/>}</span>;
}
function ChatProfiles({thread,owner,active,onContact}:{thread:ChatConversation;owner:string;active:boolean;onContact?:(person?:ChatPerson)=>void}){
 const [open,setOpen]=useState(false),region=useRef<HTMLDivElement>(null),people=thread.members.filter(person=>person.kind==='user'),peer=thread.emailChannel?(thread.emailCorrespondent?.userId!==owner?thread.emailCorrespondent:people.find(person=>person.userId!==owner)):(thread.kind==='dm'?people.find(person=>person.userId!==owner):null);
 useEffect(()=>{if(!active)setOpen(false);},[active]);
 useEffect(()=>{if(!open)return;const outside=(event:PointerEvent)=>{if(!region.current?.contains(event.target as Node))setOpen(false);},key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setOpen(false);}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key,true);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key,true);};},[open]);
 return onContact&&(peer||conversationContactKey(thread,owner))?<button type="button" className="bank-chat-profile" aria-label={'Open '+(peer?personName(peer):thread.title)+' contact'} onClick={()=>onContact(peer??undefined)}><ProfileAvatar account={peer??undefined} src={peer?.avatarUrl} name={peer?personName(peer):thread.title}/><span>{peer?personName(peer):thread.title}</span></button>:peer?<AccountProfileLink username={peer.username} receivingUsername={peer.receivingUsername} className="bank-chat-profile" label={'View '+personName(peer)+' profile'}><ProfileAvatar account={peer} src={peer.avatarUrl} name={personName(peer)}/><span>{personName(peer)}</span></AccountProfileLink>:<div className="bank-chat-members" ref={region}><button type="button" aria-label="View group members" aria-expanded={open} onClick={()=>setOpen(value=>!value)}><Users size={16}/><span>{people.length} people</span></button>{open&&<div className="bank-chat-member-list" role="region" aria-label="Group profiles">{people.map(person=><AccountProfileLink key={person.userId} username={person.username} receivingUsername={person.receivingUsername} className="bank-chat-member" label={'View '+personName(person)+' profile'}><ProfileAvatar account={person} src={person.avatarUrl} name={personName(person)}/><span><strong>{personName(person)}</strong>{person.username&&<small>@{profileUsernameLabel(person.username,person.receivingUsername)}</small>}</span><ArrowUpRight size={13}/></AccountProfileLink>)}</div>}</div>;
}
function personName(person:ChatPerson){return publicContactDisplayName(person);}
function exhaustedCredits(cause:unknown){return cause instanceof Error&&cause.message==='usage_insufficient_credits';}
function providerTurnLimit(cause:unknown){return cause instanceof Error&&['usage_provider_allowance_exhausted','usage_provider_budget_exhausted'].includes(cause.message);}
function errorText(cause:unknown){const code=cause instanceof Error?cause.message:'Request failed';if(!code.trim()||/^\s*\{\s*\}\s*$/.test(code))return 'Messages could not connect. Please try again.';if(providerTurnLimit(cause))return 'This request reached its provider limit. Any completed work is shown here.';if(code==='usage_provider_response_incomplete')return 'The agent reached its response limit. Any text already streamed is shown here.';if(code==='BANK_TWIN_RESPONSE_TOO_LARGE')return 'The reply exceeded the Messages size limit. Any text already streamed is shown here.';return code==='insufficient_scope'?'Receiz has not granted this permission. Close and reopen messages to review access.':code;}
function timeLabel(raw:string|null){if(!raw)return '';const date=new Date(raw);return Number.isFinite(date.getTime())?new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(date):'';}
const mergedMessages=mergeChatMessages;
function memoryIdentity(row:NativeTwinMemory){return [row.id,row.persistedId,row.transportId].filter((id):id is string=>!!id);}
function currentTwinMemoryIds(question:string,reply:NativeTwinReply):string[]{
  const user=reply.memory.at(-2),assistant=reply.memory.at(-1);
  // This runtime appends the just-acknowledged pair with fresh message IDs.
  // Match that exact trailing pair once, then use its carried identities on
  // later replies. Equal text elsewhere never establishes message identity.
  return user?.role==='user'&&user.body===question&&assistant?.role==='assistant'&&assistant.body===reply.message
    ?[...memoryIdentity(user),...memoryIdentity(assistant)]:[];
}

/** Replacing an open identity replaces this complete private view before paint. */
export function MessagesPanel(props:MessagesPanelProps){
  const [owner,setOwner]=useState(()=>({identity:props.identity,revision:0}));
  if(owner.identity!==props.identity)setOwner({identity:props.identity,revision:owner.revision+1});
  return <MessagesSession key={owner.revision} {...props}/>;
}
const refreshPeriod=12_000;
function pollMessages(refresh:()=>void,remaining:number){
 let timer:number;
 const tick=()=>{refresh();timer=window.setTimeout(tick,refreshPeriod);};
 if(remaining>0&&remaining<=refreshPeriod)timer=window.setTimeout(tick,remaining);
 else tick();
 return ()=>window.clearTimeout(timer);
}
type TwinRecords=ReadonlyArray<{id:string;title:string;text:string}>;
function MessagesSession({identity,active,onClose,onOpen,onVisit,onReceive,onRefresh,onPreparePayment,heldLedger,twinContextRecords=[],initialRecipient,initialNotification,initialEmailMessage,initialMeeting,initialTwin,initialBusinessRequest,onBusinessConsumed}:MessagesPanelProps){
  const [organizerEntry,setOrganizerEntry]=useState<OrganizerEntry|null>(null),[lastOrganizerEntry,setLastOrganizerEntry]=useState<OrganizerEntry|null>(null);
  const messagesHost=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const host=messagesHost.current,viewport=window.visualViewport;
    if(!active||!host||!viewport)return;
    const sync=()=>{
      if(viewport.scale!==1){
        host.style.removeProperty('--bank-messages-height');
        host.style.removeProperty('--bank-messages-top');
        return;
      }
      host.style.setProperty('--bank-messages-height',`${viewport.height}px`);
      host.style.setProperty('--bank-messages-top',`${viewport.offsetTop}px`);
    };
    sync();
    viewport.addEventListener('resize',sync);
    viewport.addEventListener('scroll',sync);
    return()=>{
      viewport.removeEventListener('resize',sync);
      viewport.removeEventListener('scroll',sync);
      host.style.removeProperty('--bank-messages-height');
      host.style.removeProperty('--bank-messages-top');
    };
  },[active]);
  const organizerIntent=useRef(0);
  const openOrganizer=(view:OrganizerEntry['view'],person?:ChatPerson,correspondent?:OrganizerEntry['correspondent'],conversationId?:string)=>{chooseView();const ticket=organizerIntent.current,entry={id:ticket,view,...(person?{person}:{}),...(correspondent?{correspondent}:{}),...(conversationId?{conversationId}:{})};const show=()=>{if(!live()||ticket!==organizerIntent.current)return;setOrganizerEntry(entry);setLastOrganizerEntry(entry);};if(organizerCodeReady)show();else void preloadMessageOrganizer().then(show).catch(cause=>{if(live()&&ticket===organizerIntent.current)setNotice(errorText(cause));});};
  const [retained]=useState(()=>identity.knownMessagingDisplay?.()??null);
  const retainedTwin=retained?.twinHistory;
  const heldStart=retainedTwin?.threads.find(row=>row.threadKey===retainedTwin.selectedThreadKey);
  const connectedOwner=useRef(retained?.accountUid??null);
  const [api,setApi]=useState<NativeMessaging|null>(null),[consent,setConsent]=useState<'checking'|'needed'|'ready'|'error'>('checking');
  const [twinFirst,setTwinFirst]=useState(()=>identity.knownTwinAccess?.()===true),viewChosen=useRef(!!initialTwin||!!initialBusinessRequest||!!initialMeeting);
  const businessRequests=useRef(new Set<string>()),businessEntryApproval=useRef(!!initialBusinessRequest);
  if(initialBusinessRequest)businessEntryApproval.current=true;
  const verifiedEmailEntry=!!identity.walletReceivingAddress?.()&&isVerifiedEmailMessageEntry(initialEmailMessage,identity.walletReceivingAddress());
  const emailTarget=useMemo<NotificationTarget|null>(()=>verifiedEmailEntry&&initialEmailMessage?{recipientUserId:initialEmailMessage.recipient.userId,conversationId:initialEmailMessage.invitation.conversationId,messageId:initialEmailMessage.invitation.messageId,...(initialEmailMessage.invitation.callId?{callId:initialEmailMessage.invitation.callId,mode:initialEmailMessage.invitation.mode}:{})}:null,[verifiedEmailEntry,initialEmailMessage]);
  const entryNotification=emailTarget??initialNotification;
  const entryApproved=businessEntryApproval.current||!!initialRecipient||!!initialMeeting||verifiedEmailEntry;
  const [businessReviewLanding,setBusinessReviewLanding]=useState<string|undefined>();
  const [businessStart,setBusinessStart]=useState<BusinessStart|null>(()=>initialBusinessRequest?initialBusinessRequest.start??BUSINESS_FIRST_TASK:null);
  const [upgradeOpen,setUpgradeOpen]=useState(false),[upgradeQuestion,setUpgradeQuestion]=useState<string|null>(null),[twinAccessQuestions,setTwinAccessQuestions]=useState<TwinAccessQuestion[]>(()=>retained?.twinAccessQuestions?.filter(row=>!twinFirst||!!row.answer)??[]);
  const [mode,setMode]=useState<Mode>(()=>initialTwin||initialBusinessRequest||twinFirst||!entryApproved&&!entryNotification&&(!retained?.inbox.length||twinAccessQuestions.length)?'twin':'inbox'),[inbox,setInbox]=useState<ChatConversation[]>(()=>retained?.inbox??[]),[selected,setSelected]=useState<ChatConversation|null>(null),[page,setPage]=useState<ChatPage|null>(null);
  const [relationshipWorkspace,setRelationshipWorkspace]=useState<{conversationId:string;threadKey:string}|null>(null),[relationshipTab,setRelationshipTab]=useState<RelationshipWorkspaceTab>('twin');
  const workspaceReturnKey=useRef<string|null>(null),fileContextDirty=useRef(false);
  const [readError,setReadError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[olderBusy,setOlderBusy]=useState(false);
  const [drafts,setDrafts]=useState<Record<string,string>>({}),[twinDraft,setTwinDraft]=useState(''),[exchanges,setExchanges]=useState<TwinExchange[]>([]),[deltas,setDeltas]=useState<Record<string,string>>({});
  const [contactEmail,setContactEmail]=useState<ContactEmail|null>(null);
  const [pendingMessages,setPendingMessages]=useState<Record<string,PendingChatMessage>>({}),[typingNames,setTypingNames]=useState<Record<string,string>>({});
  const [typingPeers,setTypingPeers]=useState<string[]>([]);const peerTyping=useRef<PeerTypingController|null>(null);
  const scrollArea=useRef<HTMLDivElement>(null),followLatest=useRef(true),meetingAttempt=useRef<MeetingEntry|null>(null),messageFocus=useRef<string|null>(null);
  const [inboxQuery,setInboxQuery]=useState(''),[query,setQuery]=useState(''),[people,setPeople]=useState<ChatPerson[]>([]),[picked,setPicked]=useState<ChatPerson[]>([]),[groupName,setGroupName]=useState(''),[searching,setSearching]=useState(false);
  const [activeCall,setActiveCall]=useState<ActiveCall|null>(null),[heldCall,setHeldCall]=useState<HeldCall|null>(null),[callLive,setCallLive]=useState(false),callHost=useRef<HTMLDivElement>(null);
  const notificationAttempt=useRef<NotificationTarget|null>(null),notificationWork=useRef<AbortController|null>(null),notificationEpoch=useRef(0),freshNotificationThread=useRef<string|null>(null);
  const notificationCall=useRef<{target:NotificationTarget;title:string;epoch:number}|null>(null),callLiveRef=useRef(callLive);callLiveRef.current=callLive;
  const onCallLiveChange=useCallback((live:boolean)=>{callLiveRef.current=live;setCallLive(live);},[]);
  const chooseView=(keepRelationship=false)=>{if(!keepRelationship&&relationshipWorkspace)exitRelationshipWorkspace();messageFocus.current=null;meetingAttempt.current=initialMeeting??null;organizerIntent.current++;viewChosen.current=true;notificationEpoch.current++;notificationWork.current?.abort();notificationCall.current=null;freshNotificationThread.current=null;notificationAttempt.current=entryNotification??null;};
  const [twinWorkspaceOpen,setTwinWorkspaceOpen]=useState(false),[twinWorkspaceTab,setTwinWorkspaceTab]=useState<'settings'|'mind'|'work'|'embed'>('settings');
  const [proposal,setProposal]=useState<string|null>(null);
  const [ProposalComposer,setProposalComposer]=useState<typeof import('./proposals/ProposalComposer').ProposalComposer>();
  const [openingProposal,setOpeningProposal]=useState<string|null>(null);
  const [proposalWorkspace,setProposalWorkspace]=useState<ChatProposalWorkspace|null>(null),proposalWorkspaces=useRef(new Map<string,ChatProposalWorkspace>()),proposalOpen=useRef<string|null>(null),proposalOpening=useRef(false);
  useEffect(()=>{if(!active)proposalOpen.current=null;else if(proposalWorkspace)proposalOpen.current=selected?.id??null;},[active,proposalWorkspace,selected?.id]);
  const [documentWorkspace,setDocumentWorkspace]=useState<DocumentAuthoringWorkspace|null>(null),documentWorkspaces=useRef(new Map<string,DocumentAuthoringWorkspace>()),documentOpen=useRef<string|null>(null),documentOpening=useRef(false);
  const [ownerDocumentsVersion,setOwnerDocumentsVersion]=useState(0);
  const [businessReceipts,setBusinessReceipts]=useState<Record<string,BusinessChatReceipt[]>>({}),[businessWorking,setBusinessWorking]=useState(''),[selectedFileNames,setSelectedFileNames]=useState<string[]>([]);
  const domainMonitors=useRef(new Map<string,AbortController>()),domainMonitorDone=useRef(new Set<string>()),businessThreadOwners=useRef(new Map<string,string>());
  const ownerToolTasks=useRef(new Map<string,import('../../receiz/owner-tool-conversation').OwnerToolConversation>()),ownerToolResolutions=useRef(new Set<string>());
  const businessContext=useRef<BusinessChatReceipt[]>([]),connectionCleanup=useRef<(()=>void)|null>(null),providerCompletion=useRef<(()=>Promise<void>)|null>(null),providerOwner=useRef(identity);providerOwner.current=identity;
  function publishBusinessThreadReceipts(key:string,id:string,next:BusinessChatReceipt[]){
    if(!alive.current)return;businessThreadOwners.current.set(id,key);
    const merged=(held:BusinessChatReceipt[])=>[...held.filter(row=>!next.some(value=>value.id===row.id||value.tool==='business_inspect_work'&&row.tool===value.tool)),...next].slice(-6);
    if(key===twinThreadRef.current){businessContext.current=merged(businessContext.current);setBusinessReceipts(rows=>({...rows,[id]:next}));}
    else{const held=heldTwinThreads.current.get(key);if(held)heldTwinThreads.current.set(key,{...held,businessContext:merged(held.businessContext),businessReceipts:{...held.businessReceipts,[id]:next}});}
  }
  const creditsFunded=useCallback(()=>setCreditsNeededFor(current=>current===identity?null:current),[identity]);
  const twinWork=useRef(new Map<string,MoneyQuestion>()),twinTurnOwners=useRef(new Map<string,string>()),twinDeltaHandlers=useRef(new Map<string,{text:string;onDelta:(text:string)=>void}>());
  const updateTwinTurn=(id:string,update:(row:TwinExchange)=>TwinExchange)=>{if(!alive.current)return;const origin=twinTurnOwners.current.get(id)??businessThreadOwners.current.get(id)??twinThreadRef.current;if(origin===twinThreadRef.current)setExchanges(rows=>rows.map(row=>row.id===id?update(row):row));else{const held=heldTwinThreads.current.get(origin);if(held)heldTwinThreads.current.set(origin,{...held,exchanges:held.exchanges.map(row=>row.id===id?update(row):row)});}};
  const streamTwinDelta=(id:string)=>{let attempt=twinDeltaHandlers.current.get(id);if(!attempt){attempt={text:'',onDelta:text=>{const held=twinDeltaHandlers.current.get(id);if(!held)return;held.text+=text;const streamed=held.text;updateTwinTurn(id,row=>({...row,stream:row.stream?.startsWith(streamed)?row.stream:streamed,activity:''}));}};twinDeltaHandlers.current.set(id,attempt);}attempt.text='';return attempt.onDelta;};
  const clearTwinStreamText=(id:string)=>{const held=twinDeltaHandlers.current.get(id);if(held)held.text='';};
  const twinActivity=(id:string,activity:string)=>updateTwinTurn(id,row=>({...row,activity}));
  const recordTwinReply=(id:string,question:NativeTwinAsk,reply:NativeTwinReply)=>updateTwinTurn(id,row=>{
    const messages=row.messages??(row.reply.message?[{id:row.reply.requestId,body:row.reply.message}]:[]);
    const prior=messages.find(message=>message.id===reply.requestId);
    // Older hosts flatten accepted reply whitespace. Reuse streamed formatting
    // only when the complete words and punctuation match the accepted reply.
    const streamed=row.stream?.includes('\n')?row.stream.trim():prior?.displayBody;
    const displayBody=streamed&&!reply.message.includes('\n')&&streamed.replace(/\s+/g,' ')===reply.message.trim().replace(/\s+/g,' ')?streamed:undefined;
    const accepted={id:reply.requestId,body:reply.message,displayBody};
    const next=prior?messages.map(message=>message.id===reply.requestId?accepted:message):[...messages,accepted];
    return{...row,reply,acceptedAt:reply.memory.at(-1)?.createdAt??row.acceptedAt??new Date().toISOString(),messages:next,stream:'',recovery:undefined,memoryIds:[...new Set([...row.memoryIds,...currentTwinMemoryIds(question.message,reply)])]};
  });
  useEffect(()=>()=>{connectionCleanup.current?.();providerCompletion.current=null;for(const monitor of domainMonitors.current.values())monitor.abort();},[identity]);
  const moneyCheckpoint=useRef<MoneyQuestion|null>(null),moneyRestored=useRef<OpenIdentity|null>(null),moneyRestoreSerial=useRef(0),selectedTwinFiles=useRef<File[]>([]);
  const [pendingTwin,setPendingTwin]=useState<MoneyQuestion|null>(null);
  useEffect(()=>{if(pendingTwin?.moneyPaused==='credits')setCreditsNeededFor(identity);},[identity,pendingTwin?.moneyPaused]);
  const [moneyQuestions,setMoneyQuestions]=useState<Record<string,string>>({});
  const [moneyReceipts,setMoneyReceipts]=useState<Record<string,MoneyReceipt[]>>({}),[creditsOpen,setCreditsOpen]=useState<OpenIdentity|null>(null),[creditsNeededFor,setCreditsNeededFor]=useState<OpenIdentity|null>(null);
  const [twinThreadKey,setTwinThreadKey]=useState<string|null>(retainedTwin?.selectedThreadKey??null);
  const [twinHistory,setTwinHistory]=useState<NativeTwinMemory[]>(()=>heldStart?.entries??[]);
  const [twinHistoryCursor,setTwinHistoryCursor]=useState<string|null>(heldStart?.nextCursor??null),[twinHistoryMore,setTwinHistoryMore]=useState(heldStart?.hasMore??false);
  const [hasRemotePast,setHasRemotePast]=useState(!!retainedTwin?.directory.length),pastPrimed=useRef<{identity:OpenIdentity;api:NativeMessaging}|null>(null);
  const [pastOpen,setPastOpen]=useState(false),[pastBusy,setPastBusy]=useState(false),[threadSwitching,setThreadSwitching]=useState(false),[pastThreads,setPastThreads]=useState<TwinConversation[]>(()=>retainedTwin?.directory??[]),[pastCursor,setPastCursor]=useState<string|null>(null),[pastMore,setPastMore]=useState(false);
  const [heldTwinThreads]=useState(()=>({current:new Map(retainedTwin?.threads.map(row=>[row.threadKey,restoredTwinThread(row)]))}));
  const [acceptedTwinDirectory,setAcceptedTwinDirectory]=useState(()=>retainedTwin?.directory??[]);
  const twinThreadEpoch=useRef(0),twinThreadRef=useRef(''),twinSwitching=useRef(false);
  const selectedTwinKey=twinThreadKey??`api:${api?.accountUid??retained?.accountUid??''}`;twinThreadRef.current=selectedTwinKey;
  const workspaceScope=mode==='twin'&&relationshipWorkspace?.conversationId===selected?.id?relationshipWorkspace:null;
  const workspaceCurrent=useRef<string|null>(null);workspaceCurrent.current=workspaceScope?.conversationId??null;
  const workspaceReady=!!workspaceScope&&workspaceScope.threadKey===selectedTwinKey;
  const agentEntitled=api?.knownTwinAccess?.()??identity.knownTwinAccess?.()??twinFirst;
  const workspaceHistoryPending=!!workspaceScope&&agentEntitled&&heldTwinThreads.current.get(workspaceScope.threadKey)?.hydrated!==true;
  const twinRecoveryPending=threadSwitching||workspaceHistoryPending||!!pendingTwin&&!pendingTwin.moneyPaused&&!twinWork.current.size;
  const hasPastConversations=agentEntitled&&(hasRemotePast||exchanges.length>0||twinHistory.length>0||[...heldTwinThreads.current.values()].some(row=>row.exchanges.length>0||row.history.length>0||!!row.pending?.moneyTask));
  const [pageVisible,setPageVisible]=useState(()=>document.visibilityState!=='hidden');
  useEffect(()=>{if(!active&&!callLive){setHeldCall(null);setMode(current=>current==='call'?'thread':current);}},[active,callLive]);
  const openCall=(video:boolean)=>{if(!selected)return;chooseView();if(!callLive)setHeldCall({conversationId:selected.id,title:page?.conversation.title||selected.title,video,callId:activeCall?.id});setMode('call');};
  useEffect(()=>{if(active&&mode==='twin'&&retainedTwin?.settings)void loadTwinWorkspaceCode().catch(()=>{});},[active,mode,retainedTwin?.settings]);
  // Warm next-view code in parallel with Messages, independent of its transport.
  // This mounts no organizer, reads no private records and requests no grant.
  useEffect(()=>{if(active&&identity.organizer&&!organizerCodeReady)void preloadMessageOrganizer().catch(()=>{});},[active,identity]);
  const contacts=useMemo(()=>api?conversationPeople(inbox,api.accountUid):[],[inbox,api]);
  const suggestedPeople=useMemo(()=>api?peopleSuggestions(contacts,people,query,api.accountUid):[],[contacts,people,query,api]);
  const alive=useRef(true),activeRef=useRef(active),selection=useRef<string|null>(null),connection=useRef(0),sending=useRef(false);
  const inboxRead=useRef<{api:NativeMessaging;inbox:ChatConversation[];at:number}|null>(null);
  const threadRead=useRef<{api:NativeMessaging;page:ChatPage;inbox:ChatConversation[];at:number}|null>(null);
  const controllers=useRef(new Set<AbortController>()),reads=useRef(new Map<string,Promise<void>>());
  activeRef.current=active;selection.current=selected?.id??null;
  const live=useCallback(()=>alive.current&&activeRef.current&&document.visibilityState!=='hidden',[]);
  useEffect(()=>{if(active&&pageVisible&&live()&&providerCompletion.current){const resume=providerCompletion.current;providerCompletion.current=null;void resume();}},[active,pageVisible,live]);
  useEffect(()=>{
    if(!pageVisible){for(const monitor of domainMonitors.current.values())monitor.abort();domainMonitors.current.clear();return;}
    if(!identity.businessSetup)return;
    for(const [id,receipts] of Object.entries(businessReceipts)){if(domainMonitors.current.has(id)||domainMonitorDone.current.has(id)||!receipts.some(row=>row.workTaskId&&!row.workTerminal||row.status==='waiting'&&row.domain?.providerResult?.status==='applied'))continue;const abort=new AbortController(),origin=businessThreadOwners.current.get(id)??twinThreadRef.current;businessThreadOwners.current.set(id,origin);domainMonitors.current.set(id,abort);void identity.businessSetup().then(async setup=>{if(abort.signal.aborted)return;const monitor=receipts.some(row=>row.workTaskId&&!row.workTerminal)?setup.monitorWork:setup.monitorDomain;if(typeof monitor!=='function')return;await monitor(id,{signal:abort.signal,onUpdate:next=>{if(!alive.current||abort.signal.aborted)return;publishBusinessThreadReceipts(origin,id,next);}});}).catch(()=>{}).finally(()=>{if(!abort.signal.aborted)domainMonitorDone.current.add(id);if(domainMonitors.current.get(id)===abort)domainMonitors.current.delete(id);});}
  },[pageVisible,businessReceipts,identity]);
  const controller=useCallback(()=>{const value=new AbortController();controllers.current.add(value);return value;},[]);
  const stop=useCallback(()=>{for(const value of controllers.current)value.abort();controllers.current.clear();},[]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;connection.current++;stop();};},[stop]);
  useEffect(()=>{
    const visibility=()=>{const visible=document.visibilityState!=='hidden';setPageVisible(visible);if(!visible){inboxRead.current=threadRead.current=null;stop();}};
    document.addEventListener('visibilitychange',visibility);
    const hide=()=>{inboxRead.current=threadRead.current=null;stop();};window.addEventListener('pagehide',hide);
    if(!active)stop();
    return()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',hide);stop();};
  },[active,stop]);

  const pinLatest=useCallback(()=>{
    const area=scrollArea.current;
    if(followLatest.current&&area?.clientHeight)area.scrollTop=area.scrollHeight;
  },[]);
  const hasTwinTranscript=!!(exchanges.length||pendingTwin||twinAccessQuestions.length||twinHistory.length);
  useLayoutEffect(()=>{if(active)followLatest.current=true;},[active,mode,selected?.id,selectedTwinKey]);
  useLayoutEffect(()=>{if(active)pinLatest();});
  useLayoutEffect(()=>{
    const area=scrollArea.current;
    if(!active||!area||typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(pinLatest);
    observer.observe(area);
    if(mode==='twin'&&area.firstElementChild)observer.observe(area.firstElementChild);
    return()=>observer.disconnect();
  },[active,mode,selected?.id,selectedTwinKey,twinWorkspaceOpen,creditsOpen,upgradeOpen,workspaceReady,hasTwinTranscript,pinLatest]);
  useLayoutEffect(()=>{if(mode!=='thread'||!messageFocus.current||!scrollArea.current)return;const target=scrollArea.current.querySelector<HTMLElement>('[data-chat-message="'+messageFocus.current+'"]');if(target){scrollArea.current.scrollTop=target.offsetTop-scrollArea.current.offsetTop-12;followLatest.current=false;messageFocus.current=null;}},[mode,selected?.id,page?.messages]);
  const trackScroll=()=>{
    const area=scrollArea.current;
    if(area?.clientHeight)followLatest.current=area.scrollHeight-area.scrollTop-area.clientHeight<=2;
  };

  const connect=useCallback(async(approve:boolean)=>{
    const attempt=++connection.current;
    setConsent('checking');setReadError('');
    try{
      if(!identity.messaging)throw Error('Messaging is unavailable for this identity.');
      const next=await identity.messaging(approve);
      if(!live()||attempt!==connection.current)return;
      const first=next.knownTwinAccess?.()??identity.knownTwinAccess?.()??false;
      setTwinFirst(first);
      if(first)setTwinAccessQuestions(rows=>rows.filter(row=>row.answer));
      if(!viewChosen.current)setMode(first||!next.knownConversations().length||retained?.twinAccessQuestions?.some(row=>row.answer)?'twin':'inbox');
      if(connectedOwner.current&&connectedOwner.current!==next.accountUid){
        twinThreadEpoch.current++;moneyRestoreSerial.current++;heldTwinThreads.current.clear();moneyCheckpoint.current=null;moneyRestored.current=null;selectedTwinFiles.current=[];businessContext.current=[];
        setTwinThreadKey(null);setTwinHistory([]);setTwinHistoryCursor(null);setTwinHistoryMore(false);setPastThreads([]);setAcceptedTwinDirectory([]);setHasRemotePast(false);pastPrimed.current=null;setPastOpen(false);setPastCursor(null);setPastMore(false);setPastBusy(false);setThreadSwitching(false);twinSwitching.current=false;setPendingTwin(null);setMoneyReceipts({});setMoneyQuestions({});setExchanges([]);setBusinessReceipts({});setBusinessWorking('');setSelectedFileNames([]);
        connectionCleanup.current?.();providerCompletion.current=null;for(const monitor of domainMonitors.current.values())monitor.abort();domainMonitors.current.clear();domainMonitorDone.current.clear();businessThreadOwners.current.clear();
        setSelected(null);setPage(null);setUpgradeOpen(false);setTwinAccessQuestions([]);setTwinDraft('');setContactEmail(null);setDrafts({});setMode(first?'twin':'inbox');
      }
      connectedOwner.current=next.accountUid;
      setApi(next);setInbox(next.knownConversations());setConsent('ready');
    }catch(cause){
      if(!live()||attempt!==connection.current)return;
      if(cause instanceof Error&&cause.message==='MESSAGING_CONSENT_REQUIRED')setConsent('needed');
      else{setReadError(errorText(cause));setConsent('error');}
    }
  },[identity,live,retained]);
  useEffect(()=>{if(active&&pageVisible&&!api)void connect(entryApproved);return()=>{connection.current++;};},[active,pageVisible,api,connect,entryApproved]);

  // Serialize each read key, including across abort/reopen, without overlapping
  // a slow request. Known rows stay painted while verified additions arrive.
  const read=useCallback(async<T,>(key:string,signal:AbortSignal,work:()=>Promise<T>,accept:(value:T)=>void):Promise<void>=>{
    const prior=reads.current.get(key);if(prior){await prior;if(signal.aborted||!live())return;}
    // Another waiter may have acquired the key while the previous read settled.
    if(reads.current.has(key))return;
    if(signal.aborted||!live())return;
    let attempt!:Promise<void>;
    attempt=(async()=>{try{const value=await work();if(!signal.aborted&&live()){accept(value);setReadError('');}}catch(cause){if(!signal.aborted&&live())setReadError(errorText(cause));}finally{if(reads.current.get(key)===attempt)reads.current.delete(key);}})();
    reads.current.set(key,attempt);await attempt;
  },[live]);
  const refreshInbox=useCallback((signal:AbortSignal)=>{
    if(!api)return Promise.resolve();
    const at=Date.now();
    return read('inbox',signal,()=>api.conversations(signal),next=>{
      inboxRead.current={api,inbox:next,at};setInbox(next);
    });
  },[api,read]);
  const refreshThread=useCallback((id:string,signal:AbortSignal,before?:string)=>{
    if(!api)return Promise.resolve();
    const at=Date.now();
    return read('thread:'+id,signal,()=>api.messages(id,before,signal),next=>{
      if(selection.current!==id)return;
      if(!before)threadRead.current={api,page:next,inbox:api.knownConversations(),at};
      setPage(next);setSelected(next.conversation);
    });
  },[api,read]);
  const refreshCalls=useCallback((id:string,signal:AbortSignal)=>api?read('calls:'+id,signal,async()=>{
    const intent=notificationCall.current;
    const response=await api.callTransport.heldFetch('/api/chat/conversations/'+encodeURIComponent(id)+'/calls',{signal,cache:'no-store'});
    const data=await response.json() as {ok?:boolean;error?:string;activeCall?:{id?:string;conversationId?:string;status?:string;mode?:string}|null};
    if(!response.ok||data.ok!==true)throw Error(data.error||'Call status unavailable');
    const call=data.activeCall;
    return {intent,call:call?.status==='active'&&call.conversationId===id&&typeof call.id==='string'&&['voice','video'].includes(String(call.mode))?{id:call.id,mode:call.mode as 'voice'|'video'}:null};
  },({call:next,intent})=>{
    if(selection.current!==id)return;setActiveCall(next);
    if(!intent||intent!==notificationCall.current||intent.epoch!==notificationEpoch.current||intent.target.conversationId!==id)return;
    notificationAttempt.current=intent.target;notificationCall.current=null;
    if(!callLiveRef.current&&next&&next.id===intent.target.callId){setHeldCall({conversationId:id,title:intent.title,video:next.mode==='video',callId:next.id});setMode('call');}
  }):Promise.resolve(),[api,read]);
  useEffect(()=>{
    if(!api||!active||!pageVisible)return;
    const pending=controller();
    const prior=inboxRead.current;
    const reuse=!entryNotification&&prior?.api===api&&prior.inbox===api.knownConversations();
    const cancel=pollMessages(()=>void refreshInbox(pending.signal),reuse?prior.at+refreshPeriod-Date.now():0);
    return()=>{cancel();pending.abort();controllers.current.delete(pending);};
  },[api,active,pageVisible,controller,refreshInbox,entryNotification]);
  // Navigation must not cancel the inbox already on its way to first paint.
  // Only the selected conversation and its call status follow thread changes.
  useEffect(()=>{
    if(!api||!active||!pageVisible||mode!=='thread'||!selected)return;
    const pending=controller();
    const id=selected.id,prior=threadRead.current;
    // Returning from a sheet does not reset the poll clock. Only the exact
    // same admitted page and inbox can share the rest of the previous period.
    const age=prior?Date.now()-prior.at:refreshPeriod;
    const reuse=prior?.api===api&&age>=0&&age<refreshPeriod&&prior.page===api.knownMessages(id)
      &&prior.inbox===api.knownConversations()&&!prior.inbox.some(row=>row.id===id&&row.unreadCount);
    const notified=freshNotificationThread.current===id;
    if(notified)freshNotificationThread.current=null;
    const remaining=notified?refreshPeriod:reuse?refreshPeriod-age:0;
    // Check live calls immediately, then use one clock for both reads.
    if(remaining)void refreshCalls(id,pending.signal);
    const cancel=pollMessages(()=>{
      void refreshThread(id,pending.signal);
      void refreshCalls(id,pending.signal);
    },remaining);
    return()=>{cancel();pending.abort();controllers.current.delete(pending);};
  },[api,active,pageVisible,mode,selected?.id,controller,refreshThread,refreshCalls]);
  useEffect(()=>{
    if(!api||!active||!pageVisible||mode!=='new')return;
    const pending=controller();setPeople([]);
    if(!peopleSearchQuery(query)||normalizeEmailRecipient(query)){setSearching(false);return()=>{pending.abort();controllers.current.delete(pending);};}
    setSearching(true);
    const timer=window.setTimeout(()=>{void api.search(query,pending.signal).then(next=>{if(!pending.signal.aborted&&live())setPeople(next);}).catch(cause=>{if(!pending.signal.aborted&&live())setReadError(errorText(cause));}).finally(()=>{if(!pending.signal.aborted&&live())setSearching(false);});},300);
    return()=>{window.clearTimeout(timer);pending.abort();controllers.current.delete(pending);};
  },[api,active,pageVisible,mode,query,controller,live]);

  useEffect(()=>{
    if(!api?.typing||!active||!pageVisible||mode!=='thread'||!selected)return;
    const open=()=>{if(peerTyping.current||document.visibilityState==='hidden')return;let current:PeerTypingController;current=api.typing(selected.id,ids=>{if(peerTyping.current===current)setTypingPeers(ids);});peerTyping.current=current;};
    const close=()=>{const previous=peerTyping.current;peerTyping.current=null;previous?.close();setTypingPeers([]);};
    const resume=()=>{close();open();};
    open();window.addEventListener('pagehide',close);window.addEventListener('pageshow',resume);window.addEventListener('online',resume);
    return()=>{window.removeEventListener('pagehide',close);window.removeEventListener('pageshow',resume);window.removeEventListener('online',resume);close();};
  },[api,active,pageVisible,mode,selected?.id]);

  const pick=(conversation:ChatConversation,fromNotification=false)=>{if(!fromNotification)chooseView();viewChosen.current=true;selection.current=conversation.id;setSelected(conversation);setPage(api?.knownMessages(conversation.id)??retained?.pages.find(row=>row.conversation.id===conversation.id)??null);setActiveCall(null);setMode('thread');setNotice('');setDeltas({});setTypingNames({});};
  const refreshNow=()=>{if(!api||!selected)return;const pending=controller();void Promise.all([refreshThread(selected.id,pending.signal),refreshInbox(pending.signal)]).finally(()=>controllers.current.delete(pending));};
  const loadOlder=async()=>{if(!page?.nextCursor||!selected||olderBusy)return;const pending=controller();setOlderBusy(true);await refreshThread(selected.id,pending.signal,page.nextCursor);controllers.current.delete(pending);if(alive.current)setOlderBusy(false);};
  const createConversation=async(participants=picked)=>{
    const emailRecipient=!participants.length&&api?.emailConversationsAvailable?.()?normalizeEmailRecipient(query):null;
    if(!api||!participants.length&&!emailRecipient||sending.current||!live())return;
    sending.current=true;setBusy(true);setNotice('');
    try{
      const id=emailRecipient?await api.createEmailConversation(emailRecipient):await api.createConversation({participantUserIds:participants.map(person=>person.userId),...(participants.length>1&&groupName.trim()?{title:groupName.trim()}: {})});
      if(!live())return;
      // Creation acknowledges only the ID. Do not fabricate a conversation row.
      const pending=controller();await refreshInbox(pending.signal);if(!live())return;
      const held=api.knownConversations().find(row=>row.id===id);
      selection.current=id;setSelected(held??null);setPage(api.knownMessages(id));setPicked([]);setGroupName('');setQuery('');
      // A real thread read resolves title and membership when the inbox has not
      // yet projected the newly acknowledged conversation.
      await read('thread:'+id,pending.signal,()=>api.messages(id,undefined,pending.signal),next=>{setSelected(next.conversation);setPage(next);setMode('thread');});
      if(held)setMode('thread');controllers.current.delete(pending);
    }catch(cause){if(live())setNotice(cause instanceof MessagingError&&cause.ambiguous?'Conversation outcome is unknown. Check Messages before trying again.':errorText(cause));}
    finally{sending.current=false;if(alive.current){setBusy(false);setBusinessWorking('');}}
  };
  const [meetingRetry,setMeetingRetry]=useState(0),[meetingFailure,setMeetingFailure]=useState(false);
  useEffect(()=>{
    if(!initialMeeting||!api||!active||!pageVisible||meetingAttempt.current===initialMeeting)return;
    const pending=controller(),ticket=++notificationEpoch.current;viewChosen.current=true;notificationWork.current=pending;
    void (async()=>{try{
      const result=await openMeetingInvitation(api,initialMeeting,pending.signal);
      if(pending.signal.aborted||!live()||notificationEpoch.current!==ticket)return;
      setMeetingFailure(false);meetingAttempt.current=initialMeeting;pick(result.page.conversation,true);messageFocus.current=result.messageId;setPage(result.page);
      const invitation=result.page.messages.find(message=>message.id===result.messageId)?.walletTransfer;
      if(identity.organizer&&invitation&&typeof invitation.title==='string'&&typeof invitation.startAt==='string'&&typeof invitation.endAt==='string')void identity.organizer().then(organizer=>organizer.saveEvent({title:invitation.title as string,startAt:invitation.startAt as string,endAt:invitation.endAt as string,meetingAttendance:initialMeeting})).catch(()=>{});
      const url=new URL(location.href);url.searchParams.delete('meeting');url.searchParams.delete('meetingKey');history.replaceState(history.state,'',url.pathname+url.search+url.hash);
    }catch(cause){if(!pending.signal.aborted&&live()&&notificationEpoch.current===ticket){setNotice(errorText(cause));setMeetingFailure(true);}}
    finally{if(notificationWork.current===pending)notificationWork.current=null;controllers.current.delete(pending);}})();
    return()=>pending.abort();
  },[initialMeeting,meetingRetry,api,active,pageVisible,controller,live,identity]);
  const recipientAttempt=useRef<number|null>(null);
  useEffect(()=>{
    if(!entryNotification||!api||!active||!pageVisible||notificationAttempt.current===entryNotification)return;
    viewChosen.current=true;
    if(entryNotification.recipientUserId!==api.accountUid){notificationAttempt.current=entryNotification;setNotice('This notification belongs to another ID. Open that ID to view its conversation.');return;}
    const pending=controller(),target=entryNotification,ticket=++notificationEpoch.current;
    notificationWork.current=pending;
    void (async()=>{
      try{
        const held=api.knownMessages(target.conversationId);
        if(held){pick(held.conversation,true);setPage(held);}
        const next=held&&(!target.messageId||held.messages.some(row=>row.id===target.messageId))?held:target.messageId?await api.messages(target.conversationId,undefined,pending.signal,target.messageId):await api.messages(target.conversationId,undefined,pending.signal);
        if(pending.signal.aborted||!live()||notificationEpoch.current!==ticket)return;
        const alreadyThread=selection.current===target.conversationId&&mode==='thread';
        if(!held&&!alreadyThread)freshNotificationThread.current=target.conversationId;
        // Reuse the normal thread call read. An earlier read cannot consume a
        // later invitation, and a live call is never replaced by a push hint.
        if(target.callId&&!callLiveRef.current)notificationCall.current={target,title:next.conversation.title,epoch:ticket};else notificationAttempt.current=target;
        pick(next.conversation,true);messageFocus.current=target.messageId??null;setPage(next);
        if(alreadyThread&&notificationCall.current?.target===target)await refreshCalls(target.conversationId,pending.signal);
      }catch(cause){if(!pending.signal.aborted&&live()&&notificationEpoch.current===ticket)setNotice(errorText(cause));}finally{if(notificationWork.current===pending)notificationWork.current=null;controllers.current.delete(pending);}
    })();
    return()=>pending.abort();
  },[entryNotification,api,active,pageVisible,controller,live,refreshCalls]);
  useEffect(()=>{
    if(!initialRecipient||!api||!active||!pageVisible||sending.current||recipientAttempt.current===initialRecipient.id)return;
    recipientAttempt.current=initialRecipient.id;chooseView();
    const person:ChatPerson={kind:'user',...initialRecipient.person};
    if(person.userId===api.accountUid){setMode('inbox');return;}
    const known=api.knownConversations().find(row=>row.kind==='dm'&&row.members.some(member=>member.kind==='user'&&member.userId===person.userId));
    if(known){pick(known);return;}
    setPicked([person]);setMode('new');void createConversation([person]);
    // One explicit profile Message intent uses the existing conversation path.
    // A failed/ambiguous creation is never automatically repeated on reopen.
  },[initialRecipient?.id,api,active,pageVisible,busy]);
  const connectBusinessProvider=(requestId:string,href:string)=>{
    const origin=twinThreadRef.current;
    if(!identity.businessSetup||!live())return;
    const url=new URL(href);if(!['https://vercel.com','https://connect.vercel.com'].includes(url.origin))return;
    connectionCleanup.current?.();providerCompletion.current=null;
    const popup=window.open(url.href,'bankeiz-provider-connect','popup,width=520,height=740');
    if(!popup){setNotice('Allow the provider connection window, then try Connect again.');return;}
    let finished=false;setBusinessWorking('Waiting for your provider approval…');
    const continueSetup=async()=>{if(!alive.current||providerOwner.current!==identity)return;try{if(origin===twinThreadRef.current)setBusinessWorking('Checking your connection and setting up your domain…');const setup=await identity.businessSetup!(),receipts=await setup.resume(requestId,{onProgress:tool=>{if(live()&&origin===twinThreadRef.current)setBusinessWorking(businessActivityLabel(tool));}});if(!alive.current||providerOwner.current!==identity)return;publishBusinessThreadReceipts(origin,requestId,receipts);}catch(cause){if(alive.current&&providerOwner.current===identity&&origin===twinThreadRef.current)setNotice('Provider setup needs checking. '+errorText(cause));}finally{if(alive.current&&providerOwner.current===identity&&origin===twinThreadRef.current)setBusinessWorking('');}};
    const resume=async()=>{if(finished)return;finished=true;cleanup();if(!live()){if(alive.current&&providerOwner.current===identity){providerCompletion.current=continueSetup;setBusinessWorking('');}return;}await continueSetup();};
    const receive=(event:MessageEvent)=>{if(event.origin===location.origin&&event.source===popup&&event.data?.type==='bankeiz:dns-connected')void resume();};
    const poll=setInterval(()=>{if(popup.closed)void resume();},500),timeout=setTimeout(()=>{if(!finished){finished=true;cleanup();if(live()){setBusinessWorking('');setNotice('Provider approval is still pending. You can return to Connect when ready.');}}},10*60*1000);
    function cleanup(){clearInterval(poll);clearTimeout(timeout);window.removeEventListener('message',receive);connectionCleanup.current=null;}
    connectionCleanup.current=()=>{finished=true;cleanup();};window.addEventListener('message',receive);
  };
  const applyBusinessActions=async(reply:NativeTwinReply,question:NativeTwinAsk)=>{
    const origin=twinThreadRef.current;businessThreadOwners.current.set(reply.requestId,origin);
    if(reply.businessActions?.length)twinActivity(question.requestId,businessActivityLabel(reply.businessActions[0].tool));
    if(!identity.businessSetup||!reply.businessActions?.length)return;
    // Presentation code never gates native execution. Publish held receipts as
    // they arrive, then repaint once if their renderer finishes after them.
    const receiptCodePending=!BusinessReceipts;
    void prepareBusinessReceiptCode().then(()=>{if(receiptCodePending&&alive.current&&providerOwner.current===identity)setBusinessReceipts(rows=>Object.keys(rows).length?{...rows}:rows);},()=>{if(live())setNotice('The result display could not be opened.');});
    const workOnly=reply.businessActions.every(action=>action.tool==='business_inspect_work'||action.tool==='business_manage_work');
    if(api&&(workOnly||reply.businessActions.every(action=>/^business_(?:find_contacts|save_contact|read_calendar|create_appointment|update_appointment|cancel_appointment|booking_link|read_availability|update_availability|receiz_call)$/.test(action.tool)))){
      const root=question.requestId;businessThreadOwners.current.set(root,origin);setBusinessWorking(businessActivityLabel(reply.businessActions[0].tool));
      let completedActions=false;
      try{const [{createOwnerToolConversation},setup]=await Promise.all([import('../../receiz/owner-tool-conversation'),identity.businessSetup()]);if(!live())return;
       const task=createOwnerToolConversation({accountUid:api.accountUid,question,workOnly,assertOpen:()=>{if(!live())throw Error('OWNER_TOOL_CONVERSATION_CLOSED');},
        ask:next=>{twinActivity(root,'Putting your records together…');return api.twin.ask({...next,onDelta:streamTwinDelta(root)});},execute:async(id,actions)=>{twinActivity(root,businessActivityLabel(actions[0].tool));return setup.execute(id,actions);},
        onReceipts:receipts=>{completedActions=receipts.length>0&&receipts.every(row=>row.status==='accepted');publishBusinessThreadReceipts(origin,root,receipts);},onReply:next=>{if(live())recordTwinReply(root,question,next);}});
       ownerToolTasks.current.set(root,task);
       const result=await task.start(reply);
       if(!result.receipts.some(row=>row.reviewTool||row.inspectTool))ownerToolTasks.current.delete(root);
      }catch(cause){if(live()){
        if(exhaustedCredits(cause)&&completedActions){ownerToolTasks.current.delete(root);setNotice('Your completed work is shown here.');}
        else if(exhaustedCredits(cause)){setCreditsNeededFor(identity);setNotice('Add Neurons to continue. Your completed work is still here.');}
        else setNotice(completedActions?'Your completed work is shown here. '+errorText(cause):(workOnly?'Work result needs checking. ':'Organizer result needs checking. ')+errorText(cause));
      }}finally{if(alive.current)setBusinessWorking('');}return;
    }
    setBusinessWorking(businessActivityLabel(reply.businessActions[0].tool));
    try{const setup=await identity.businessSetup();if(!live())return;const receipts=await setup.execute(reply.requestId,reply.businessActions,{onProgress:tool=>{if(live()&&origin===twinThreadRef.current)twinActivity(question.requestId,businessActivityLabel(tool));}});if(!live())return;publishBusinessThreadReceipts(origin,reply.requestId,receipts);}
    catch(cause){if(live())setNotice('Setup result needs checking. '+errorText(cause));}
    finally{if(alive.current)setBusinessWorking('');}
  };
  const resolveReceizAction=async(requestId:string,id:string,action:'approve'|'inspect')=>{
    if(!identity.businessSetup||businessWorking||ownerToolResolutions.current.has(requestId))return;ownerToolResolutions.current.add(requestId);updateTwinTurn(requestId,row=>({...row,pending:true,activity:action==='approve'?'Running your Receiz action…':'Checking the same Receiz attempt…'}));const origin=businessThreadOwners.current.get(requestId)??twinThreadRef.current;setBusinessWorking(action==='approve'?'Running your Receiz action…':'Checking the same Receiz attempt…');
    try{const tools=await identity.businessSetup();if(!live())return;const operationId=id.slice(0,id.lastIndexOf(':')),receipts=await tools.resolveReceizAction(operationId,id,action);if(live()){const task=ownerToolTasks.current.get(requestId);if(task)await task.resume(receipts);else publishBusinessThreadReceipts(origin,requestId,receipts);}}catch(cause){if(live())setNotice('Receiz result needs checking. '+errorText(cause));}finally{ownerToolResolutions.current.delete(requestId);updateTwinTurn(requestId,row=>({...row,pending:false,activity:''}));if(alive.current)setBusinessWorking('');}
  };
  const acceptTwin=(question:Omit<NativeTwinAsk,'signal'>,reply:NativeTwinReply)=>{
    if((question.threadKey??`api:${api?.accountUid}`)!==twinThreadRef.current)return false;
    setCreditsNeededFor(null);
    recordTwinReply(question.requestId,question,reply);
    if(!twinWork.current.size||twinWork.current.has(question.requestId))setPendingTwin(current=>(current?.moneyTask?.humanRequestId??current?.requestId)===question.requestId?null:current);
    return true;
  };
  const saveMoneyCheckpoint=async(question:MoneyQuestion|null,key=question?.threadKey??twinThreadRef.current)=>{if(key===twinThreadRef.current)moneyCheckpoint.current=question;if(identity.moneyTools){const tools=await identity.moneyTools();await tools.checkpoint?.(question,key);}};
  const pauseMoneyTask=async(rootId?:string)=>{const held=moneyCheckpoint.current;if(!held?.moneyTask||rootId&&held.moneyTask.humanRequestId!==rootId)return false;const next:MoneyQuestion={...held,requestId:crypto.randomUUID(),quoteExpiresAt:new Date(Date.now()+5*60*1000).toISOString(),moneyPaused:'credits'};await saveMoneyCheckpoint(next);setPendingTwin(next);updateTwinTurn(held.moneyTask.humanRequestId,row=>({...row,recovery:next}));setTwinDraft(current=>current||held.moneyTask!.humanText);return true;};
  useEffect(()=>{if(mode!=='twin'||relationshipWorkspace||!active||!api||!identity.moneyTools||moneyRestored.current===identity)return;moneyRestored.current=identity;const epoch=twinThreadEpoch.current,serial=moneyRestoreSerial.current;void identity.moneyTools().then(async tools=>{const question=await tools.recoverQuestion?.();if(!question||!live()||moneyCheckpoint.current||epoch!==twinThreadEpoch.current||serial!==moneyRestoreSerial.current)return;const key=question.threadKey??`api:${api.accountUid}`;if(!isOwnerTwinThreadKey(key,api.accountUid))return;if(key!==twinThreadRef.current){
    heldTwinThreads.current.set(twinThreadRef.current,captureTwin());
    activateHeldTwin(key,heldTwinThreads.current.get(key)??restoredTwinThread({threadKey:key,title:question.moneyTask?.humanText??question.message,entries:[],nextCursor:null,hasMore:false}));
  }moneyCheckpoint.current=question;setPendingTwin(question);setExchanges(rows=>rows.some(row=>row.id===(question.moneyTask?.humanRequestId??question.requestId))?rows:[...rows,{...openingTwinExchange({...question,requestId:question.moneyTask?.humanRequestId??question.requestId,message:question.moneyTask?.humanText??question.message}),pending:false}]);if(question.moneyTask){const root=question.moneyTask.humanRequestId;setMoneyReceipts(rows=>({...rows,[root]:question.moneyTask!.receipts}));setMoneyQuestions(rows=>({...rows,[root]:question.moneyTask!.humanText}));}if(question.moneyPaused)setTwinDraft(current=>current||question.moneyTask?.humanText||question.message);}).catch(()=>{});},[mode,active,api,identity]);
  const askTwin=async(question:MoneyQuestion,signal:AbortSignal)=>{
    if(!api)throw Error('MESSAGING_UNAVAILABLE');
    const rootId=question.moneyTask?.humanRequestId??question.requestId;
    if(!identity.moneyTools||!question.moneyTools){const reply=await api.twin.ask({...question,signal,onDelta:streamTwinDelta(rootId)});return{reply,question};}
    const {runMoneyConversation}=await import('../../receiz/money-conversation');
    setMoneyQuestions(rows=>({...rows,[rootId]:question.moneyTask?.humanText??question.message}));
    const result=await runMoneyConversation({accountUid:api.accountUid,question,signal,
      ask:next=>{if(signal.aborted||!live())throw Error('MONEY_CHAT_INACTIVE');twinActivity(rootId,'');return api.twin.ask({...next,onDelta:streamTwinDelta(rootId)});},
      execute:async(turn,action)=>{if(signal.aborted||!live())throw Error('MONEY_CHAT_INACTIVE');const workspace=await identity.moneyTools!();if(signal.aborted||!live())throw Error('MONEY_CHAT_INACTIVE');return workspace.execute(turn,action);},
      onCheckpoint:async next=>{if(!signal.aborted&&live()){await saveMoneyCheckpoint(next);setPendingTwin(next);}},
      onDelta:streamTwinDelta(rootId),onReply:reply=>{if(!signal.aborted&&live())recordTwinReply(rootId,question,reply);},
      onProgress:status=>{if(!signal.aborted&&live())twinActivity(rootId,status);},
      onReceipt:receipt=>{if(!signal.aborted&&live())setMoneyReceipts(rows=>({...rows,[rootId]:rows[rootId]?.some(row=>row.id===receipt.id)?rows[rootId].map(row=>row.id===receipt.id?receipt:row):[...(rows[rootId]??[]),receipt]}));},
    });
    return{reply:result.reply,question:{...question,requestId:result.humanRequestId,message:result.humanText}};
  };
  const twinRecordLink:TwinRecordLink=id=>{
    const uid=api?.accountUid??identity.walletReceivingAddress?.()??retained?.accountUid;if(!uid)return null;
    const record=(heldLedger?.accountUid===uid?heldLedger.records.find(row=>row.id===id):undefined)??peekPrivateHistory(identity,uid)?.records.find(row=>row.id===id);if(!record)return null;
    // Resolve/serialize just this selected record on intent; never publish private
    // account coordinates or manufacture an anonymous/public transaction route.
    return{href:'#',onClick:event=>{event.preventDefault();void import('../../receiz/ledger-receipts').then(async({receiptLink,openLedgerReceipt})=>{
      if(!live())return;const {ledgerValueForRecord}=await import('../../receiz/ledger-value'),value=ledgerValueForRecord(record),link=receiptLink(record,value);
      if(link&&live())openLedgerReceipt(event,link,{record,value,sourceReader:identity.readHeldLedgerOriginal});
    }).catch(()=>{if(live())setNotice('This record could not be opened. Your conversation is kept here.');});}};
  };
  const downloadMoneySource=async(digest:string)=>{
    if(!identity.moneyTools||!live())return;
    try{const tools=await identity.moneyTools(),file=await tools.downloadSource(digest);if(!live())return;const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(cause){if(live())setNotice('Source download needs attention. '+errorText(cause));}
  };
  const recoverTwin=async(question:MoneyQuestion|null=pendingTwin)=>{
    if(!api||!question||sending.current||twinSwitching.current||!live())return;
    const rootId=question.moneyTask?.humanRequestId??question.requestId;if(twinWork.current.has(rootId)||question.moneyTools&&twinWork.current.size)return;
    moneyRestoreSerial.current++;twinWork.current.set(rootId,question);twinTurnOwners.current.set(rootId,question.threadKey??twinThreadRef.current);updateTwinTurn(rootId,row=>({...row,pending:true}));setBusy(true);setNotice('');const pending=controller();
    try{
      const {moneyPaused,...held}=question;const result=await askTwin({...held,quoteExpiresAt:moneyPaused?new Date(Date.now()+5*60*1000).toISOString():held.quoteExpiresAt},pending.signal);
      if(!pending.signal.aborted&&live()){if(acceptTwin(result.question,result.reply)){if(question.moneyTools)void saveMoneyCheckpoint(null,result.question.threadKey??`api:${api.accountUid}`).catch(()=>{});await applyBusinessActions(result.reply,result.question);}}
    }catch(cause){if(!pending.signal.aborted&&live()){if(exhaustedCredits(cause)){setCreditsNeededFor(identity);setTwinDraft(current=>current||question.moneyTask?.humanText||question.message);if((pendingTwin?.moneyTask?.humanRequestId??pendingTwin?.requestId)===rootId&&!await pauseMoneyTask(rootId))setPendingTwin(null);setNotice('Add Neurons to keep going. Your conversation and completed work are still here.');}else setNotice('Agent response is not confirmed. '+errorText(cause));}}
    finally{controllers.current.delete(pending);twinWork.current.delete(rootId);clearTwinStreamText(rootId);if(alive.current){updateTwinTurn(rootId,row=>({...row,pending:false,activity:''}));setBusy(twinWork.current.size>0);setBusinessWorking('');}}
  };
  const sendTwin=async(text:string,openingId?:string)=>{
    if(!api)return;
    const requestThread=selectedTwinKey;if(fileContextDirty.current&&identity.businessSetup){const setup=await identity.businessSetup();if(!live()||requestThread!==twinThreadRef.current)return;setup.selectFiles(selectedTwinFiles.current);fileContextDirty.current=false;}
    const conversational=twinWork.current.size>0,requestId=crypto.randomUUID();
    const receipts=businessContext.current.map(receipt=>{
      const tasks=receipt.workTasks??(receipt.workTask?[receipt.workTask]:[]);
      const work=tasks.slice(0,4).map(task=>({id:task.id,actions:task.actions,title:task.title.slice(0,80),status:task.status,summary:task.summary.slice(0,180),nextAction:task.nextAction.slice(0,100)}));
      return{id:'setup:'+receipt.id,title:receipt.title,text:JSON.stringify({status:receipt.status,summary:receipt.summary,...(work.length?{work,progressAvailable:!receipt.workUnavailable}:{}),...(receipt.domain?{hostname:receipt.domain.hostname,warning:receipt.domain.warning}:{}),...(receipt.details?{nativeResultExcerpt:receipt.details.slice(0,1200)}:{})})};
    });
    let records:ReadonlyArray<{id:string;title:string;text:string}>;try{const source=workspaceScope?(api.knownMessages(workspaceScope.conversationId)??page):null;if(workspaceScope&&(!workspaceReady||!source))throw Error('Open the selected relationship before asking your Twin.');records=openingId?[]:source?relationshipContext(source,api.accountUid,text):automaticTwinOwnerContext(text,typeof twinContextRecords==='function'?twinContextRecords():twinContextRecords,receipts);}catch(cause){setNotice(errorText(cause));return;}
    const question:MoneyQuestion={message:text,requestId,threadKey:selectedTwinKey,quoteExpiresAt:new Date(Date.now()+5*60*1000).toISOString(),...(identity.businessSetup?{businessSetup:true}:{}),...(identity.organizer?{organizerTools:true}:{}),...(identity.twinWorkspace?{worldTools:true,worldWorkActions:true}:{}),...(identity.sealRecordExport&&identity.proofLibrary?{documentTools:true}:{}),...(identity.receizTools?{receizTools:true}:{}),...(!conversational&&identity.moneyTools?{moneyTools:true}:{}),...(records.length?{context:{schema:'receiz.owner-twin.context.v1',ownerUid:api.accountUid,disclosure:'owner-approved-for-this-request',records:records.map(({id,title,text})=>({id,title,text}))}}:{})};
    const pending=controller();twinWork.current.set(requestId,question);twinTurnOwners.current.set(requestId,selectedTwinKey);followLatest.current=true;setBusy(true);setNotice('');
    setExchanges(rows=>[...rows,openingTwinExchange(question)]);if(!openingId)setTwinDraft('');if(!conversational)setPendingTwin(question);
    try{
      const result=await askTwin(question,pending.signal);
      if(pending.signal.aborted||!live())return;
      if(acceptTwin(result.question,result.reply)){
        if(!conversational)void saveMoneyCheckpoint(null,result.question.threadKey??`api:${api.accountUid}`).catch(()=>{});
        await applyBusinessActions(result.reply,result.question);
      }
    }catch(cause){if(!pending.signal.aborted&&live()){
      updateTwinTurn(requestId,row=>({...row,recovery:question.moneyTools&&moneyCheckpoint.current?.moneyTask?.humanRequestId===requestId?moneyCheckpoint.current:question}));
      if(exhaustedCredits(cause)){setCreditsNeededFor(identity);if(!conversational&&!await pauseMoneyTask(requestId))setPendingTwin(null);setTwinDraft(current=>current||text);setNotice('Add Neurons to keep going. Your conversation and completed work are still here.');}
      else setNotice('Agent response is not confirmed. Your conversation is kept here. '+errorText(cause));
    }}finally{if(pending.signal.aborted)updateTwinTurn(requestId,row=>({...row,recovery:question.moneyTools&&moneyCheckpoint.current?.moneyTask?.humanRequestId===requestId?moneyCheckpoint.current:question}));controllers.current.delete(pending);twinWork.current.delete(requestId);clearTwinStreamText(requestId);if(alive.current){updateTwinTurn(requestId,row=>({...row,pending:false,activity:''}));setBusy(twinWork.current.size>0);if(!conversational)setBusinessWorking('');}}
  };
  function finishLocalReview(){
    // Keep the local exchange in this view. The owner chooses whether to submit
    // the restored draft. No private on-device transcript goes to the provider.
    const kept=twinAccessQuestions.filter(row=>row.answer);
    setTwinAccessQuestions(kept);
    if(workspaceScope)retainRelationshipQuestions([]);else identity.retainTwinAccessQuestions?.(kept);
  }
  const send=async(text:string,isTwin:boolean,id?:string,openingId?:string,viaEmail=false)=>{
    if(!isTwin&&(!api||sending.current)||!live())return;
    if(isTwin&&(twinSwitching.current||workspaceHistoryPending))return;
    text=text.trim();if(!text||!isTwin&&!id)return;if(isTwin)moneyRestoreSerial.current++;
    const source=isTwin&&workspaceScope?api?.knownMessages(workspaceScope.conversationId)??page:null;
    if(isTwin&&workspaceScope){
      if(!api||source&&source.conversation.id!==workspaceScope.conversationId)return;
      try{assertBusinessContextText(text);if(source)relationshipContext(source,api.accountUid,text);}catch(cause){setNotice(errorText(cause));return;}
    }
    const twinAccess=twinFirst||identity.knownTwinAccess?.()===true;
    if(isTwin&&(!twinAccess||(!openingId&&!workspaceScope&&!businessStart&&!selectedTwinFiles.current.length&&ownSettings&&!hasSavedPersona(ownSettings)&&ownSettings.agent?.policy.seededBySystem===true))){
      viewChosen.current=true;
      followLatest.current=true;
      const row:TwinAccessQuestion={id:openingId??crypto.randomUUID(),question:text};
      const uid=api?.accountUid??identity.walletReceivingAddress?.()??retained?.accountUid??'';
      let compose=false;
      if(!openingId){
        try{
          const result=localTwinReply({identity,uid,question:text,previous:currentQuestions.current,
            settings:workspaceScope?undefined:ownSettings,ledger:heldLedger,relationship:workspaceScope?source:undefined});
          compose='compose' in result;
          if(compose)row.answer=result.answer;else Object.assign(row,result);
        }
        catch{row.answer='I couldn’t read that saved item. You can still ask about something else here.';}
      }
      // Use the existing transcript limit for a live personal conversation.
      // The encrypted reopen projection and relationship drafts stay at eight.
      const questions=[...currentQuestions.current,row].slice(workspaceScope?-8:-TWIN_DISPLAY_MAX_MESSAGES/2);
      currentQuestions.current=questions;setTwinAccessQuestions(questions);setNotice('');
      if(workspaceScope)retainRelationshipQuestions(questions);else identity.retainTwinAccessQuestions?.(questions);
      device.clearPending();
      if(compose&&!workspaceScope)device.compose(row,()=>currentQuestions.current.slice(0,-1),ownSettings,answer=>{
        if(!alive.current||providerOwner.current!==identity||twinThreadRef.current!==selectedTwinKey)return;
        // A model answer can arrive after another local turn. Update its own
        // surviving row only, including in the existing retained projection.
        const latest=currentQuestions.current;
        if(!latest.includes(row))return;
        const completed=latest.map(item=>item===row?{...row,answer}:item);
        currentQuestions.current=completed;
        setTwinAccessQuestions(completed);
        identity.retainTwinAccessQuestions?.(completed);
      });
      if(!openingId)setTwinDraft('');
      return;
    }
    if(!api)return;
    if(isTwin&&!twinFirst){setTwinFirst(true);finishLocalReview();}
    if(isTwin&&readiness?.status==='profile-required')return;
    if(isTwin&&pendingTwin?.moneyPaused&&text===(pendingTwin.moneyTask?.humanText??pendingTwin.message)){void recoverTwin();return;}
    if(isTwin&&pendingTwin&&!pendingTwin.moneyPaused&&!twinWork.current.size){setNotice('Agent response is not confirmed. Check the previous request before asking again.');return;}
    if(isTwin){await sendTwin(text,openingId);return;}
    peerTyping.current?.update(false);
    sending.current=true;followLatest.current=true;setBusy(true);setNotice('');setDeltas({});setTypingNames({});const pending=controller();
    let acknowledged=false;
    const outgoing=!isTwin&&id?{id:crypto.randomUUID(),body:text,createdAt:new Date().toISOString(),status:'sending' as const}:null;
    if(outgoing&&id){setPendingMessages(rows=>({...rows,[id]:outgoing}));setDrafts(rows=>rows[id]&&rows[id].trim()!==text?rows:{...rows,[id]:''});}
    const clearOutgoing=()=>{if(!id||!outgoing)return;setPendingMessages(rows=>{if(rows[id]?.id!==outgoing.id)return rows;const next={...rows};delete next[id];return next;});};
    try{
      if(id){
        const accept=(message:ChatMessage)=>{
          if(message.senderKind==='user'&&message.senderUserId===api.accountUid)acknowledged=true;
          if(pending.signal.aborted||!live())return;
          if(acknowledged)clearOutgoing();
          if(selection.current===id)setPage(current=>{const held=api.knownMessages(id)??current;return held?{...held,messages:mergedMessages(held.messages,[message])}:held;});
          setInbox(api.knownConversations());
        };
        const sent=await api.send(id,text,{stream:!viaEmail,signal:pending.signal,onMessage:accept,
          onAiStart:agent=>{if(!pending.signal.aborted&&live()&&selection.current===id){setTypingNames(rows=>({...rows,[agent.id]:agent.name}));setDeltas(rows=>({...rows,[agent.id]:''}));}},
          onDelta:(agentId,delta)=>{if(!pending.signal.aborted&&live()&&selection.current===id)setDeltas(rows=>({...rows,[agentId]:(rows[agentId]??'')+delta}));},
          onAiDone:agentId=>{if(!pending.signal.aborted&&live()&&selection.current===id)setDeltas(rows=>{const next={...rows};delete next[agentId];return next;});},
        });
        if(pending.signal.aborted||!live())return;
        if(!sent)throw new MessagingError('CHAT_SEND_OUTCOME_UNKNOWN',true);
        acknowledged=true;clearOutgoing();
        if(selection.current===id)setPage(current=>{const held=api.knownMessages(id)??current;return held?{...held,messages:mergedMessages(held.messages,[sent])}:held;});
        setInbox(api.knownConversations());setDeltas({});
        return sent;
      }
    }catch(cause){
      if(outgoing&&id&&!acknowledged&&alive.current)setPendingMessages(rows=>rows[id]?.id===outgoing.id?{...rows,[id]:{...rows[id],status:cause instanceof MessagingError&&!cause.ambiguous?'refused':'unknown'}}:rows);
      if(!pending.signal.aborted&&live()){
        if(!isTwin&&id&&cause instanceof MessagingError&&cause.ambiguous){
          if(cause.acknowledgedMessageId){acknowledged=true;clearOutgoing();}
          setNotice(cause.acknowledgedMessageId?'Your message was received. The Intelligence reply is incomplete; refresh to inspect it.':'Delivery is not confirmed. Check the conversation before sending again.');
          await Promise.all([refreshThread(id,pending.signal),refreshInbox(pending.signal)]);
        }else if(isTwin&&exhaustedCredits(cause)){setCreditsNeededFor(identity);if(!await pauseMoneyTask())setPendingTwin(null);setTwinDraft(current=>current||text);setNotice('Add Neurons to keep going. Your conversation and completed work are still here.');}else setNotice(isTwin?'Agent response is not confirmed. Check the previous request before asking again. '+errorText(cause):errorText(cause));
      }
    }finally{controllers.current.delete(pending);sending.current=false;if(alive.current){if(outgoing&&id&&!acknowledged){setDrafts(rows=>rows[id]?rows:{...rows,[id]:text});setPendingMessages(rows=>rows[id]?.id===outgoing.id&&rows[id].status==='sending'?{...rows,[id]:{...rows[id],status:'unknown'}}:rows);}setBusy(twinWork.current.size>0);setDeltas({});setTypingNames({});}}
  };

  const ownerEmailThread=(row:ChatConversation)=>!!row.emailChannel&&row.emailChannel.ownerUserId===(api?.accountUid??retained?.accountUid);
  const isContactEmailThread=(row:ChatConversation,address:string)=>conversationContactKey(row,api?.accountUid??retained?.accountUid??'')?.email===address;
  const knownEmailThread=(address:string)=>{
    const matches=(row:ChatConversation)=>isContactEmailThread(row,address);
    const held=api?.knownConversations().find(matches);
    if(held)return held;
    const display=identity.knownMessagingDisplay?.()??retained;
    return display?.inbox.find(matches)??display?.pages.find(row=>matches(row.conversation))?.conversation;
  };
  const openSavedContactThread=(row:ChatConversation,addresses:readonly string[])=>{
    setOrganizerEntry(null);
    setDrafts(rows=>{
      if(rows[row.id])return rows;
      const key=addresses.map(address=>'email:'+address).find(address=>!!rows[address]);
      if(!key)return rows;
      const next={...rows,[row.id]:rows[key]};delete next[key];return next;
    });
    pick(row);
  };
  const openContactConversation=(contact:OrganizerContact,origin?:string)=>{
    const display=identity.knownMessagingDisplay?.()??retained;
    const uid=api?.accountUid??display?.accountUid??'';
    const rows=[...(display?.accountUid===uid?[...display.inbox,...display.pages.map(row=>row.conversation)]:[]),...(api?.knownConversations()??[])];
    if(selected)rows.push(api?.knownMessages(selected.id)?.conversation??selected);
    const matches=new Map(rows.map(row=>[row.id,row])),explicit=contactConversationIds(contact),addresses=contactEmails(contact);
    const candidates=[...new Set([...(origin?[origin]:[]),...explicit])];
    for(const id of candidates){
      const row=matches.get(id)??api?.knownMessages(id)?.conversation;
      if(row&&row.id===id&&conversationContactKey(row,uid)&&(id===origin||contactConversationMatch(row,uid,contact))){
        openSavedContactThread(row,addresses);return true;
      }
      if(!row&&api){
        const ticket=++organizerIntent.current,pending=controller();
        void api.messages(id,undefined,pending.signal).then(page=>{
          if(!live()||pending.signal.aborted||ticket!==organizerIntent.current)return;
          if(page.conversation.id!==id||!conversationContactKey(page.conversation,uid)||!contactConversationMatch(page.conversation,uid,contact))throw Error('This saved conversation does not match the contact.');
          openSavedContactThread(page.conversation,addresses);
        }).catch(cause=>{
          if(live()&&!pending.signal.aborted&&ticket===organizerIntent.current)setNotice(errorText(cause));
        }).finally(()=>controllers.current.delete(pending));
        return true;
      }
    }
    const ranked=[...matches.values()].map(row=>({row,rank:contactConversationMatch(row,uid,contact)})).filter(value=>value.rank>0);
    const strongest=Math.max(0,...ranked.map(value=>value.rank));
    const matching=ranked.filter(value=>value.rank===strongest);
    if(matching.length===1){openSavedContactThread(matching[0].row,addresses);return true;}
    if(matching.length>1||explicit.length){setNotice('Open an existing conversation for this contact in Messages.');return true;}
    return false;
  };
  const messageEmailContact=(recipient:ContactEmail)=>{
    setOrganizerEntry(null);
    const held=knownEmailThread(recipient.address);
    if(held){openSavedContactThread(held,[recipient.address]);return;}
    chooseView();setNotice('');setContactEmail(recipient);setMode('email');
  };
  const submitContactEmail=async(event:FormEvent)=>{
    event.preventDefault();
    if(!contactEmail||!api?.emailConversationsAvailable?.()||sending.current||!live())return;
    const key='email:'+contactEmail.address,text=(drafts[key]??'').trim();
    if(!text)return;
    if(new TextEncoder().encode(text).byteLength>16384){setNotice('This message is too long to send.');return;}
    const ticket=organizerIntent.current,pending=controller();
    const isCurrent=()=>live()&&!pending.signal.aborted&&ticket===organizerIntent.current;
    sending.current=true;setBusy(true);setNotice('');
    let target:ChatConversation;
    try{
      const held=knownEmailThread(contactEmail.address);
      const id=held?.id??await api.createEmailConversation(contactEmail.address);
      if(!isCurrent())return;
      target=held??(api.knownMessages(id)??await api.messages(id,undefined,pending.signal)).conversation;
      if(!isCurrent())return;
      if(target.emailChannel&&!isContactEmailThread(target,contactEmail.address))throw Error('This conversation does not match the contact’s email address.');
    }catch(cause){
      if(isCurrent())setNotice(cause instanceof MessagingError&&cause.ambiguous?'Conversation opening was not confirmed. Check Messages before trying again.':errorText(cause));
      return;
    }finally{
      controllers.current.delete(pending);sending.current=false;
      if(alive.current)setBusy(false);
    }
    pick(target);
    setDrafts(rows=>({...rows,[key]:''}));
    const sent=await send(text,false,target.id,undefined,true);
    if(sent&&live()&&!api.knownConversations().some(row=>row.id===target.id)){
      const refresh=controller();
      void refreshInbox(refresh.signal).finally(()=>controllers.current.delete(refresh));
    }
  };

  const openProposal=async(kind?:'proposal'|'invoice',useTwin=false)=>{
    if(!api||!selected||!live()||proposalOpening.current)return;const id=selected.id;proposalOpening.current=true;setOpeningProposal(id);
    try{const [{createChatProposalWorkspace},{resolveRelationshipDocumentParties},composer]=await Promise.all([
      import('../../receiz/chat-proposal-workspace'),import('../../receiz/relationship-document-parties'),
      ProposalComposer?null:import('./proposals/ProposalComposer')
    ]);if(!live()||providerOwner.current!==identity||selection.current!==id)return;
      if(composer)setProposalComposer(()=>composer.ProposalComposer);
      let workspace=proposalWorkspaces.current.get(id);if(!workspace||workspace.snapshot().phase==='sent'){const conversation=api.knownMessages(id)?.conversation??selected,parties=await resolveRelationshipDocumentParties({identity,api,conversation,isCurrent:()=>live()&&providerOwner.current===identity&&selection.current===id});if(!live()||providerOwner.current!==identity||selection.current!==id)return;workspace=createChatProposalWorkspace({identity,api,conversation,parties:{...parties,issuerName:parties.issuerName||'Your business'},isCurrent:()=>live()&&providerOwner.current===identity&&selection.current===id&&proposalOpen.current===id});proposalWorkspaces.current.set(id,workspace);}
      proposalOpen.current=id;setProposalWorkspace(workspace);if(kind&&workspace.snapshot().draft.kind!==kind)workspace.updateDraft({...workspace.snapshot().draft,kind});if(useTwin&&agentEntitled)void workspace.generate(kind??'proposal');
    }catch(cause){if(live()&&selection.current===id)setNotice(errorText(cause));}finally{proposalOpening.current=false;setOpeningProposal(null);}
  };
  const openDocument=async(kind:'document'|'agreement',instruction='',format?:'pdf'|'docx'|'xlsx'|'pptx',target?:'relationship',useTwin=false,prepared?:TwinDocumentDraft)=>{
    if(!api||!live()||documentOpening.current)return;const privateWork=mode==='twin'&&target!=='relationship',context=privateWork?selectedTwinKey:selected?.id;if(!context)return;documentOpening.current=true;
    try{let workspace=documentWorkspaces.current.get(context),created=false;
      const sourceConversation=workspaceScope||!privateWork?api.knownMessages(selected!.id)?.conversation??selected:null;
      const partyResult=sourceConversation?await(await import('../../receiz/relationship-document-parties')).resolveRelationshipDocumentParties({identity,api,conversation:sourceConversation,isCurrent:()=>live()&&providerOwner.current===identity&&(privateWork?twinThreadRef.current===context:selection.current===context)}):{issuerName:identity.knownProfile?.()?.displayName||identity.accountUsername?.()||identity.username||'Your business',issuerDetails:'',clientName:'',clientDetails:''};
      const parties={...partyResult,issuerName:partyResult.issuerName||'Your business'};
      if(!live()||providerOwner.current!==identity||(privateWork?twinThreadRef.current!==context:selection.current!==context))return;
      if(!workspace||['sent','created'].includes(workspace.snapshot().phase)){created=true;
        if(privateWork){const {createOwnerDocumentWorkspace}=await import('../../receiz/owner-document-workspace');if(!live()||twinThreadRef.current!==context)return;
          const recent=[...twinHistory.slice(-6).map(row=>({id:'twin:'+row.id,title:row.role==='user'?'Your earlier message':'Your agent’s earlier work',text:row.body.slice(0,1600)})),...exchanges.slice(-4).flatMap(row=>[{id:'question:'+row.id,title:'Your message',text:row.question.slice(0,1600)},...row.reply.message?[{id:'answer:'+row.id,title:'Your agent’s work',text:row.reply.message.slice(0,1600)}]:[]])];
          workspace=createOwnerDocumentWorkspace({identity,api,threadKey:context,parties,context:workspaceScope?relationshipContext(api.knownMessages(workspaceScope.conversationId)??page!,api.accountUid,instruction):automaticTwinOwnerContext(instruction,typeof twinContextRecords==='function'?twinContextRecords():twinContextRecords,recent),files:selectedTwinFiles.current,isCurrent:()=>live()&&providerOwner.current===identity&&twinThreadRef.current===context&&documentOpen.current===context});
        }else{const {createChatDocumentWorkspace}=await import('../../receiz/chat-document-workspace');if(!live()||selection.current!==context||!selected)return;workspace=createChatDocumentWorkspace({identity,api,conversation:api.knownMessages(context)?.conversation??selected,parties,isCurrent:()=>live()&&providerOwner.current===identity&&selection.current===context&&documentOpen.current===context});}
        documentWorkspaces.current.set(context,workspace);
      }
      documentOpen.current=context;setDocumentWorkspace(workspace);
      if(prepared){
        const held=workspace.snapshot();
        if(created||!held.draft.title.trim()&&!held.draft.summary.trim()&&!held.draft.sections.some(section=>section.body.trim())&&!held.draft.tables.length){workspace.setFormat(prepared.format);workspace.updateDraft(prepared.draft);}
        else setNotice('Finish your open document before reviewing this new draft.');
        return;
      }
      if(format)workspace.setFormat(format);if(created&&workspace.snapshot().draft.kind!==kind)workspace.updateDraft({...workspace.snapshot().draft,kind});if(useTwin&&agentEntitled)void workspace.generate(kind,instruction||undefined);
    }catch(cause){if(live())setNotice(errorText(cause));}finally{documentOpening.current=false;}
  };
  const closeDocument=()=>{documentOpen.current=null;setDocumentWorkspace(null);};
  const createInChat=(kind:MessageCreateKind)=>{if(mode==='twin'&&!workspaceScope&&(kind==='proposal'||kind==='invoice'))void openDocument('document','Prepare a '+kind);else if(kind==='proposal'||kind==='invoice')void openProposal(kind,true);else void openDocument(kind);};
  const createForRelationship=(kind:MessageCreateKind)=>{if(kind==='proposal'||kind==='invoice')void openProposal(kind);else void openDocument(kind,'',undefined,'relationship');};
  const requireTwin=(request?:string)=>{if(request)setTwinDraft(request);closeDocument();closeProposal();setRelationshipTab('twin');setMode('twin');setUpgradeQuestion('Help me prepare work for this relationship');setUpgradeOpen(true);};
  const closeProposal=()=>{proposalOpen.current=null;setProposalWorkspace(null);};
  const proposalUpdated=(id:string)=>{if(!api||!live()||selection.current!==id)return;const held=api.knownMessages(id);if(held)setPage(held);setInbox(api.knownConversations());};
  const submit=(event:FormEvent)=>{event.preventDefault();const isTwin=mode==='twin',id=selected?.id,text=isTwin?twinDraft:id?drafts[id]??'':'';if(isTwin&&(twinSwitching.current||twinRecoveryPending))return;
    if(!isTwin&&selected&&ownerEmailThread(page?.conversation??selected)){
      if(api?.emailConversationsAvailable?.())void send(text,false,id,undefined,true);
      return;
    }
    const documentRequest=/^\/(document|agreement|contract|report|spreadsheet|presentation)$|^(?:(?:hey )?(?:twin|ai)[,:]?\s+)?(?:please\s+)?(?:create|draft|generate|make|prepare|write)\s+(?:(?:a|an|the|full|branded|new)\s+)*(document|agreement|contract|report|letter|plan|spreadsheet|workbook|presentation|slides)\b([\s\S]*)$/i.exec(text.trim());
    if(documentRequest&&text.length>2400){setNotice('Keep this request under 2,400 characters, or attach the full brief for your agent.');return;}
    if(isTwin&&/^(?:\/(?:proposal|invoice)|(?:please\s+)?(?:create|draft|generate|make|prepare)\s+(?:a |an |the )?(?:proposal|invoice)\b)/i.test(text.trim())){setTwinDraft('');void openDocument('document',text,undefined,undefined,true);return;}
    if(documentRequest&&!(isTwin&&!twinFirst&&documentRequest[2]?.toLowerCase()==='plan')){const noun=(documentRequest[1]??documentRequest[2]).toLowerCase(),kind=['agreement','contract'].includes(noun)?'agreement':'document',format=['spreadsheet','workbook'].includes(noun)?'xlsx':['presentation','slides'].includes(noun)?'pptx':undefined;if(isTwin)setTwinDraft('');else if(id)setDrafts(rows=>({...rows,[id]:''}));void openDocument(kind,text,format,undefined,true);return;}
    if(!isTwin&&id){const match=/^\/(proposal|invoice)$/i.exec(text.trim())??/^(?:(?:hey )?(?:twin|ai)[,:]?\s+)?(?:please\s+)?(?:create|draft|generate|make)\s+(?:(?:a|an|the|full|branded)\s+)*(proposal|invoice)(?:\s+(?:from|based on|for|using)\s+(?:this|our|the)\s+(?:chat|conversation))?[.!]?$/i.exec(text.trim());if(match){setDrafts(rows=>({...rows,[id]:''}));void openProposal(match[1].toLowerCase() as 'proposal'|'invoice',true);return;}}
    void send(text,isTwin,id);
  };
  useEffect(()=>{
    if(!initialBusinessRequest||!active||!pageVisible||businessRequests.current.has(initialBusinessRequest.id))return;
    viewChosen.current=true;setMode('twin');
    if(sending.current||pendingTwin)return;
    if(!api&&(twinFirst||identity.knownTwinAccess?.()===true))return;
    businessRequests.current.add(initialBusinessRequest.id);
    const start=initialBusinessRequest.start??BUSINESS_FIRST_TASK;setBusinessStart(start);
    if((twinFirst||identity.knownTwinAccess?.()===true)&&api?.twin.readiness().status==='profile-required'){
      setTwinDraft(current=>current||start.question);
    }else{
      // This explicit click submits only the opening question, never account records.
      // Unpaid accounts reuse the local offer response without a metered AI request.
      void send(twinFirst||identity.knownTwinAccess?.()===true?start.question:BUSINESS_OPENING_MESSAGE,true,undefined,initialBusinessRequest.id);
      if(!twinFirst&&identity.knownTwinAccess?.()!==true){setUpgradeQuestion(BUSINESS_OPENING_MESSAGE);setBusinessReviewLanding(initialBusinessRequest.id);setUpgradeOpen(true);}
    }
    onBusinessConsumed?.(initialBusinessRequest.id);
  },[initialBusinessRequest,active,pageVisible,api,pendingTwin,twinFirst,busy,onBusinessConsumed]);

  const accountUid=api?.accountUid??retained?.accountUid??'';
  const twinTitle=exchanges[0]?.question??pendingTwin?.moneyTask?.humanText??pendingTwin?.message??pastThreads.find(row=>row.threadKey===selectedTwinKey)?.title??heldTwinThreads.current.get(selectedTwinKey)?.title??(selectedTwinKey===`api:${accountUid}`?'Current conversation':'New conversation');
  const captureTwin=():TwinHeldThread=>({title:twinTitle.slice(0,100),draft:twinDraft,exchanges,pending:pendingTwin,moneyReceipts,moneyQuestions,businessReceipts,businessContext:businessContext.current,history:twinHistory,cursor:twinHistoryCursor,hasMore:twinHistoryMore,accessQuestions:twinAccessQuestions,files:selectedTwinFiles.current,start:businessStart,restored:heldTwinThreads.current.get(selectedTwinKey)?.restored,hydrated:!!(exchanges.length||pendingTwin||twinHistory.length||heldTwinThreads.current.get(selectedTwinKey)?.hydrated)});
  useEffect(()=>{
    if(!accountUid||!identity.retainTwinHistory||!isOwnerTwinThreadKey(selectedTwinKey,accountUid)||exchanges.some(row=>row.pending))return;
    const thread=captureTwin(),current=heldTwinTranscript(selectedTwinKey,thread);
    current.title=acceptedTwinDirectory.find(row=>row.threadKey===selectedTwinKey)?.title??exchanges.find(row=>row.acceptedAt&&!row.pending)?.question.slice(0,100)??heldTwinThreads.current.get(selectedTwinKey)?.title??'Conversation';
    if(!current.entries.length&&!acceptedTwinDirectory.length&&!twinThreadKey)return;
    const selectedThreadKey=workspaceScope?workspaceReturnKey.current??`api:${accountUid}`:selectedTwinKey;
    const others=[...heldTwinThreads.current].reverse().filter(([key,value])=>key!==selectedTwinKey&&(value.history.length||value.exchanges.some(row=>row.acceptedAt&&!row.pending)));
    if(workspaceScope)others.sort(([a],[b])=>Number(b===selectedThreadKey)-Number(a===selectedThreadKey));
    const threads=[current,...others.slice(0,TWIN_DISPLAY_MAX_THREADS-1).map(([key,value])=>heldTwinTranscript(key,value))].filter(row=>row.entries.length);
    if(workspaceScope)threads.sort((a,b)=>Number(b.threadKey===selectedThreadKey)-Number(a.threadKey===selectedThreadKey));
    const directory=new Map(acceptedTwinDirectory.map(row=>[row.threadKey,row]));
    for(const row of threads){
      if(directory.has(row.threadKey))continue;
      const last=row.entries.at(-1)!;
      directory.set(row.threadKey,{threadKey:row.threadKey,title:row.title,preview:last.body.slice(0,180),updatedAt:last.createdAt});
    }
    identity.retainTwinHistory(accountUid,{selectedThreadKey,threads,directory:[...directory.values()]});
  },[identity,accountUid,selectedTwinKey,twinThreadKey,twinTitle,twinHistory,twinHistoryCursor,twinHistoryMore,exchanges,acceptedTwinDirectory,workspaceScope]);
  const localTwinThreads=()=>{
    heldTwinThreads.current.set(selectedTwinKey,captureTwin());
    return [...heldTwinThreads.current].filter(([key,value])=>accountUid&&isOwnerTwinThreadKey(key,accountUid)&&(value.hydrated||!!value.draft.trim()||key!==`api:${accountUid}`)).map(([threadKey,value])=>({threadKey,title:value.title,preview:value.exchanges.at(-1)?.reply.message.slice(0,180)??value.pending?.message.slice(0,180)??value.history.at(-1)?.body.slice(0,180)??'',updatedAt:value.exchanges.at(-1)?.acceptedAt??value.history.at(-1)?.createdAt??new Date().toISOString()}));
  };
  const listTwinThreads=async(cursor?:string)=>{
    if(!api||!live())return;const epoch=twinThreadEpoch.current,local=localTwinThreads();setPastThreads(rows=>[...new Map([...rows,...local].map(row=>[row.threadKey,row])).values()]);
    let held:TwinConversation[]=[];const serial=moneyRestoreSerial.current;
    void (async()=>{const tools=await identity.moneyTools?.(),retained=await tools?.retainedThreads?.()??[];if(!live()||epoch!==twinThreadEpoch.current||serial!==moneyRestoreSerial.current)return;held=retained.map(row=>({...row,updatedAt:new Date().toISOString()}));if(held.length)setHasRemotePast(true);setPastThreads(rows=>[...new Map([...rows,...held,...local].map(row=>[row.threadKey,row])).values()]);})().catch(cause=>{if(live()&&epoch===twinThreadEpoch.current)setNotice('Some saved money tasks could not be read. Your held chat is preserved. '+errorText(cause));});
    if(!api.twin.conversations?.list)return;setPastBusy(true);
    try{
      const page=await api.twin.conversations.list(cursor);
      if(!live()||epoch!==twinThreadEpoch.current)return;
      if(page.threads.length){
        setHasRemotePast(true);
        setAcceptedTwinDirectory(rows=>{
          const latest=[...page.threads,...rows.filter(row=>!page.threads.some(entry=>entry.threadKey===row.threadKey))].slice(0,60);
          return latest.length===rows.length&&latest.every((row,index)=>row.threadKey===rows[index].threadKey&&row.updatedAt===rows[index].updatedAt&&row.title===rows[index].title&&row.preview===rows[index].preview)?rows:latest;
        });
      }
      setPastThreads(rows=>[...new Map([...rows,...local,...held,...page.threads].map(row=>[row.threadKey,row])).values()]);
      setPastCursor(page.nextCursor);setPastMore(page.hasMore);
      const key=selectedTwinKey,latest=page.threads.find(row=>row.threadKey===key);
      const known=heldTwinThreads.current.get(key);
      const heldAt=known&&heldTwinTranscript(key,known).entries.at(-1)?.createdAt;
      if(!cursor&&latest&&!workspaceScope&&!twinWork.current.size&&(!heldAt||Date.parse(latest.updatedAt)>Date.parse(heldAt))){
        void api.twin.conversations.read(key).then(history=>{
          if(!live()||epoch!==twinThreadEpoch.current||key!==twinThreadRef.current)return;
          setTwinHistory(rows=>mergeTwinTranscript(rows,history.entries));
          if(!known?.history.length){setTwinHistoryCursor(history.nextCursor);setTwinHistoryMore(history.hasMore);}
        }).catch(()=>{/* The already-held transcript stays visible. */});
      }
    }
    catch(cause){if(live()&&epoch===twinThreadEpoch.current)setNotice('Past conversations are unavailable. Your current chat is preserved. '+errorText(cause));}
    finally{if(alive.current&&epoch===twinThreadEpoch.current)setPastBusy(false);}
  };
  useEffect(()=>{if(!active||!pageVisible||mode!=='twin'||!api||!agentEntitled||pastPrimed.current?.identity===identity&&pastPrimed.current.api===api)return;pastPrimed.current={identity,api};void listTwinThreads();},[active,pageVisible,mode,api,agentEntitled,identity]);
  function activateHeldTwin(key:string,held:TwinHeldThread){heldTwinThreads.current.set(key,held);setTwinThreadKey(key);twinThreadRef.current=key;setTwinDraft(held.draft);setExchanges(held.exchanges);setPendingTwin(held.pending);moneyCheckpoint.current=held.pending;setMoneyReceipts(held.moneyReceipts);setMoneyQuestions(held.moneyQuestions);setBusinessReceipts(held.businessReceipts);businessContext.current=held.businessContext;setTwinHistory(held.history);setTwinHistoryCursor(held.cursor);setTwinHistoryMore(held.hasMore);selectedTwinFiles.current=held.files;setSelectedFileNames(held.files.map(file=>file.name));setTwinAccessQuestions(held.accessQuestions);setBusinessStart(held.start);setPastOpen(false);setNotice('');setBusinessWorking('');followLatest.current=true;}
  function relationshipQuestions(conversationId:string,key:string){const value=api?.knownProposalDraft?.(conversationId) as {relationshipTwinAccessQuestions?:{ownerUid?:string;threadKey?:string;questions?:unknown}}|undefined;const item=value?.relationshipTwinAccessQuestions;if(!item||item.ownerUid!==api?.accountUid||item.threadKey!==key||!Array.isArray(item.questions))return[];return readTwinQuestions(item.questions);}
  function retainRelationshipQuestions(questions:TwinAccessQuestion[]){if(!api||!workspaceScope)return;const id=workspaceScope.conversationId,raw=api.knownProposalDraft?.(id),held=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};try{const next={...held,schema:'bankeiz.proposal-composer.v1',conversationId:id,relationshipTwinAccessQuestions:{ownerUid:api.accountUid,threadKey:workspaceScope.threadKey,questions}};api.retainProposalDraft?.(id,next);}catch{setNotice('Your question remains here. Its saved workspace copy could not be updated.');}}
  function exitRelationshipWorkspace(){const scope=relationshipWorkspace;if(!scope)return;if(selectedTwinKey===scope.threadKey)heldTwinThreads.current.set(selectedTwinKey,captureTwin());const key=workspaceReturnKey.current??`api:${api?.accountUid}`,held=heldTwinThreads.current.get(key);twinThreadEpoch.current++;twinSwitching.current=false;setThreadSwitching(false);setPastBusy(false);workspaceCurrent.current=null;setRelationshipWorkspace(null);workspaceReturnKey.current=null;if(held){fileContextDirty.current=selectedTwinFiles.current.length>0||held.files.length>0;activateHeldTwin(key,held);}}
  const switchTwinThread=async(key:string,readNative=true,presentImmediately=false)=>{
    if(!accountUid||twinWork.current.size||ownerToolResolutions.current.size||busy||sending.current||businessWorking||!isOwnerTwinThreadKey(key,accountUid))return false;
    if(key===selectedTwinKey&&captureTwin().hydrated){setPastOpen(false);return true;}
    if(!api&&!heldTwinThreads.current.get(key)?.hydrated)return false;
    const epoch=++twinThreadEpoch.current;heldTwinThreads.current.set(selectedTwinKey,captureTwin());
    const prefix=heldTwinThreads.current.get(key);
    if(!api&&prefix){activateHeldTwin(key,prefix);setPastBusy(false);return true;}
    if(presentImmediately){
      const held=prefix??{title:selected?.title??'Conversation',draft:'',exchanges:[],pending:null,moneyReceipts:{},moneyQuestions:{},businessReceipts:{},businessContext:[],history:[],cursor:null,hasMore:false,accessQuestions:[],files:[],start:null,hydrated:false};
      fileContextDirty.current=selectedTwinFiles.current.length>0||held.files.length>0;
      activateHeldTwin(key,held);
      if(held.hydrated&&!fileContextDirty.current&&(!held.restored||!identity.moneyTools)){twinSwitching.current=false;setThreadSwitching(false);setPastBusy(false);return true;}
    }
    twinSwitching.current=true;setThreadSwitching(true);setPastBusy(true);
    try{
      const tools=await identity.moneyTools?.();tools?.clearReviewDisplay?.();
      let held=heldTwinThreads.current.get(key);
      if(!held?.hydrated){
        const pending=held?.pending??await tools?.recoverQuestion?.(key)??null;
        const page=pending||!readNative?{entries:[],nextCursor:null,hasMore:false}:await api?.twin.conversations?.read(key);if(!page)throw Error('TWIN_CONVERSATION_UNAVAILABLE');
        held={title:pastThreads.find(row=>row.threadKey===key)?.title??held?.title??'Conversation',draft:held?.draft??'',exchanges:held?.exchanges??[],pending,moneyReceipts:{},moneyQuestions:{},businessReceipts:{},businessContext:[],history:page.entries,cursor:page.nextCursor,hasMore:page.hasMore,accessQuestions:held?.accessQuestions??[],files:held?.files??[],start:held?.start??null,hydrated:readNative};
      }
      if(held.restored)held={...held,restored:false,pending:held.pending??await tools?.recoverQuestion?.(key)??null};
      if((selectedTwinFiles.current.length||held.files.length)&&identity.businessSetup){const setup=await identity.businessSetup();if(!live()||epoch!==twinThreadEpoch.current)return;setup.selectFiles(held.files);}
      if(!live()||epoch!==twinThreadEpoch.current)return;
      if(held.pending&&!held.exchanges.some(row=>row.id===(held!.pending!.moneyTask?.humanRequestId??held!.pending!.requestId)))held={...held,exchanges:[...held.exchanges,{...openingTwinExchange({...held.pending,requestId:held.pending.moneyTask?.humanRequestId??held.pending.requestId,message:held.pending.moneyTask?.humanText??held.pending.message}),pending:false}]};
      if(held.pending?.moneyTask){const task=held.pending.moneyTask;held={...held,moneyReceipts:{...held.moneyReceipts,[task.humanRequestId]:task.receipts},moneyQuestions:{...held.moneyQuestions,[task.humanRequestId]:task.humanText}};}
      if(presentImmediately){
        // Append recovered history beneath the selected, already-mounted editor.
        // Recovery must not replace a draft typed while its native read ran.
        const restored=held;heldTwinThreads.current.set(key,restored);
        setTwinHistory(rows=>[...new Map([...restored.history,...rows].map(row=>[row.id,row])).values()]);
        setTwinHistoryCursor(restored.cursor);setTwinHistoryMore(restored.hasMore);
        setPendingTwin(value=>value??restored.pending);moneyCheckpoint.current=restored.pending;
        setExchanges(rows=>[...new Map([...restored.exchanges,...rows].map(row=>[row.id,row])).values()]);
        setBusinessReceipts(rows=>({...restored.businessReceipts,...rows}));businessContext.current=restored.businessContext;
        setMoneyReceipts(rows=>({...restored.moneyReceipts,...rows}));setMoneyQuestions(rows=>({...restored.moneyQuestions,...rows}));
        fileContextDirty.current=false;
      }else activateHeldTwin(key,held);return true;
    }catch(cause){if(live()&&epoch===twinThreadEpoch.current)setNotice('This conversation could not be opened. Your current chat is preserved. '+errorText(cause));}
    finally{if(alive.current&&epoch===twinThreadEpoch.current){twinSwitching.current=false;setThreadSwitching(false);setPastBusy(false);}}
  };
  const openRelationshipWorkspace=async()=>{
    if(!api||!selected||busy||sending.current||twinWork.current.size)return;const conversationId=selected.id,key=relationshipTwinKey(api.accountUid,conversationId);workspaceReturnKey.current??=selectedTwinKey;chooseView(true);setRelationshipWorkspace({conversationId,threadKey:key});setRelationshipTab(agentEntitled?'twin':'work');setMode('twin');setTwinWorkspaceOpen(false);setUpgradeOpen(false);
    if(!agentEntitled&&!heldTwinThreads.current.has(key))heldTwinThreads.current.set(key,{title:selected.title,draft:'',exchanges:[],pending:null,moneyReceipts:{},moneyQuestions:{},businessReceipts:{},businessContext:[],history:[],cursor:null,hasMore:false,accessQuestions:relationshipQuestions(conversationId,key),files:[],start:null,hydrated:false});
    await switchTwinThread(key,!!agentEntitled,true);
  };
  const backToRelationship=(messageId?:string)=>{if(!selected)return;exitRelationshipWorkspace();setMode('thread');setTwinWorkspaceOpen(false);if(messageId)messageFocus.current=messageId;};
  const prepareWorkspaceReply=(text:string)=>{if(!workspaceScope||!workspaceReady)return;if(new TextEncoder().encode(text).length>16384){setNotice('This reply is too long for one message. Create a document or shorten the reviewed reply.');return;}setDrafts(rows=>{const prior=rows[workspaceScope.conversationId]?.trim(),next=prior?prior+'\n\n'+text:text;if(new TextEncoder().encode(next).length>16384){setNotice('Your existing draft is kept. Shorten it or create a document before adding this reply.');return rows;}return{...rows,[workspaceScope.conversationId]:next};});setRelationshipTab('work');};
  useEffect(()=>{if(workspaceScope&&agentEntitled&&!busy&&!twinSwitching.current&&heldTwinThreads.current.get(workspaceScope.threadKey)?.hydrated===false)void switchTwinThread(workspaceScope.threadKey,true,true);},[workspaceScope?.conversationId,agentEntitled,busy]);
  const newTwinThread=()=>{
    if(!api||twinWork.current.size||ownerToolResolutions.current.size||busy||sending.current||businessWorking)return;
    const key=`api:${api.accountUid}:${crypto.randomUUID()}`;
    heldTwinThreads.current.set(key,{title:'New conversation',draft:'',exchanges:[],pending:null,moneyReceipts:{},moneyQuestions:{},businessReceipts:{},businessContext:[],history:[],cursor:null,hasMore:false,accessQuestions:[],files:[],start:null,hydrated:true});
    void switchTwinThread(key);
  };
  const earlierTwinMessages=async()=>{
    if(!api?.twin.conversations||pastBusy||!live())return;const key=selectedTwinKey,epoch=twinThreadEpoch.current;setPastBusy(true);
    try{const page=await api.twin.conversations.read(key,twinHistoryCursor??undefined);if(!live()||key!==twinThreadRef.current||epoch!==twinThreadEpoch.current)return;setTwinHistory(rows=>mergeTwinTranscript(rows,page.entries));setTwinHistoryCursor(page.nextCursor);setTwinHistoryMore(page.hasMore);}
    catch(cause){if(live()&&key===twinThreadRef.current)setNotice('Earlier messages are unavailable. Your held conversation is preserved. '+errorText(cause));}
    finally{if(alive.current&&key===twinThreadRef.current)setPastBusy(false);}
  };
  const thread=page?.conversation??selected,title=workspaceScope?'Workspace':mode==='twin'?'Your agent':mode==='new'?'New conversation':mode==='email'?contactEmail?.name||'New message':mode==='inbox'?'Messages':thread?.title||'Conversation';
  const sendsByEmail=!!thread&&ownerEmailThread(thread),canSendEmail=api?.emailConversationsAvailable?.()===true;
  const emailDraftKey=contactEmail?'email:'+contactEmail.address:'';
  const linkedRooms=useMemo(()=>relatedMeetingRooms(thread,inbox,accountUid),[thread,inbox,accountUid]);
  const linkedInvites=useMemo(()=>{
    if(!linkedRooms.length)return [];
    const present=new Set(page?.messages.flatMap(item=>item.walletTransfer?.kind==='bankeiz.meeting.invitation'?[item.walletTransfer.eventId]:[]));
    return linkedRooms.filter(({room})=>!present.has(room.id));
  },[linkedRooms,page]);
  const canSchedule=!!identity.organizer&&!!thread&&(thread.kind==='dm'||!!thread.emailChannel);
  const scheduleConversation=()=>{if(!thread||!canSchedule)return;const person=thread.emailCorrespondent?.userId!==accountUid?thread.emailCorrespondent:undefined,peer=person??thread.members.find(row=>row.kind==='user'&&row.userId!==accountUid),channel=thread.emailChannel;openOrganizer('appointment',peer,channel?{email:channel.correspondentEmail,displayName:channel.displayName??thread.title}:undefined,channel?undefined:thread.id);};
  const memberById=useMemo(()=>new Map(thread?.members.map(person=>[person.userId,person])),[thread?.members]);
  const ownHandle=mode==='twin'&&!workspaceScope?identityProfileUsername(identity):null;
  const [inspected,setInspected]=useState<TwinWorkspace|null>(null);
  const ownerUid=accountUid||(mode==='twin'?identity.walletReceivingAddress?.():'')||'';
  const settings=(identity.knownTwinWorkspace?.()??inspected)?.knownSettings()??retainedTwin?.settings;
  const ownSettings=settings?.profile.userId===ownerUid&&(!ownHandle||settings.profile.username===ownHandle)?settings:null;
  const currentQuestions=useRef(twinAccessQuestions);
  useLayoutEffect(()=>{currentQuestions.current=twinAccessQuestions;},[twinAccessQuestions]);
  const device=useDeviceTwin(active&&mode==='twin'&&!workspaceScope&&!twinFirst,identity,selectedTwinKey);
  const ownTwinUsername=callableOwner(ownSettings,ownerUid,ownHandle);
  useEffect(()=>{
    // A first visit on a second device can lack the saved projection. Never
    // block conversation, create a fresh account's seed or poll for readiness.
    if(!active||!pageVisible||!api||!ownHandle||!identity.twinWorkspace||settings||
       identity.freshAccount||consent!=='ready'||twinWorkspaceOpen)return;
    let closed=false;
    void identity.twinWorkspace().then(async client=>{
      if(closed||client.accountUid!==api.accountUid)return;
      await client.settings();
      if(!closed)setInspected(client);
    }).catch(()=>{});
    return()=>{closed=true;};
  },[active,pageVisible,api,ownHandle,identity,settings,consent,twinWorkspaceOpen]);
  const selectMessageView=(view:Mode)=>{setOrganizerEntry(null);chooseView();setUpgradeOpen(false);setMode(view);setNotice('');};
  // The public Twin link selects the same private conversation as the tab.
  // It never grants access, submits a prompt or opens the Business review.
  useLayoutEffect(()=>{
    if(initialTwin&&active){selectMessageView('twin');setTwinWorkspaceOpen(false);}
  },[initialTwin,active]);
  const openTwinSettings=()=>{chooseView();setTwinWorkspaceTab('settings');setTwinWorkspaceOpen(true);};
  const reviewUpgrade=useCallback((question:string)=>{setUpgradeQuestion(question);setUpgradeOpen(true);},[]);
  const destinations:TwinDirections={
    warm(target){
      if(target==='calendar'||target==='contacts')void preloadMessageOrganizer().catch(()=>{});
      else if(target==='twin settings')void loadTwinWorkspaceCode().catch(()=>{});
    },
    ...(identity.organizer?{calendar:()=>openOrganizer('calendar'),contacts:()=>openOrganizer('contacts')}:{}),
    ...(identity.twinWorkspace&&!workspaceScope?{'twin settings':openTwinSettings}:{}),
    ...(onVisit?{
      wallet:()=>onVisit('wallet'),ledger:()=>onVisit('ledger'),market:()=>onVisit('market'),
      assets:()=>onVisit('assets'),neurons:()=>onVisit('neurons'),profile:()=>onVisit('profile'),
    }:{}),
  };
  const needsPersona=!ownSettings||!hasSavedPersona(ownSettings);
  const setupGuide=!workspaceScope&&identity.twinWorkspace&&(needsPersona||!ownSettings||!hasSavedPortrait(ownSettings))&&
    <div className="bank-twin-reply bank-twin-access-reply">
      <p>{needsPersona?'Give your Twin a name and tell it how to help. Save it here, then come right back to our chat.':'Add a portrait in settings to give your Twin a face. You can keep chatting here for free.'}</p>
      <button type="button" onPointerDown={()=>void loadTwinWorkspaceCode()} onFocus={()=>void loadTwinWorkspaceCode()} onClick={openTwinSettings}>
        <Brain size={16}/>{needsPersona?'Set up my Twin':'Add Twin portrait'}<ArrowUpRight size={16}/>
      </button>
    </div>;
  const lastTwinReply=useMemo(()=>{
    if(mode!=='thread'||thread?.kind!=='dm'||!page)return null;
    for(let i=page.messages.length-1;i>=0;i--){
      const msg=page.messages[i];
      if(msg.senderKind!=='ai'||!msg.senderAiId?.startsWith('world:'))continue;
      const member=chatReplyPerson(null,msg.senderAiId,thread.members);
      if(member?.kind==='user'&&member.username)return {id:msg.id,member};
    }
    return null;
  },[mode,thread,page]);
  const ownAvatar=memberById.get(accountUid)?.avatarUrl??identityProfileAvatar(identity);
  const draft=mode==='twin'?twinDraft:selected?drafts[selected.id]??'':'',readiness=api?.twin.readiness();
  const heldMindConversations=useMemo<readonly HeldMindConversation[]>(()=>{
    if(!twinWorkspaceOpen)return [];
    const entries=(history:NativeTwinMemory[],turns:TwinExchange[])=>mergeTwinTranscript(history,...turns.flatMap(turn=>[turn.reply.memory,turn.pending?[]:acceptedTwinEntries(turn)]));
    return [...Array.from(heldTwinThreads.current,([threadKey,row])=>({threadKey,entries:entries(row.history,row.exchanges)})).filter(row=>row.threadKey!==selectedTwinKey),{threadKey:selectedTwinKey,entries:entries(twinHistory,exchanges)}];
  },[twinWorkspaceOpen,twinHistory,exchanges,selectedTwinKey]);
  const lastReplyMemory=exchanges.at(-1)?.reply.memory;
  const representedMemoryIds=exchanges.flatMap(exchange=>exchange.memoryIds).join('\u001f');
  const twinMemory=useMemo(()=>{
    const represented=new Set(representedMemoryIds.split('\u001f'));
    return mergeTwinTranscript(twinHistory,lastReplyMemory??[]).filter(row=>!memoryIdentity(row).some(id=>represented.has(id)));
  },[twinHistory,lastReplyMemory,representedMemoryIds]);
  const setDraft=(value:string)=>{if(mode==='twin')setTwinDraft(value);else if(selected){setDrafts(rows=>({...rows,[selected.id]:value}));peerTyping.current?.update(!!value.trim());}};
  const peerNames=thread?.members.filter(person=>person.kind==='user'&&typingPeers.includes(person.userId)).map(personName)??[];
  const peerLabel=peerNames.slice(0,2).join(', ')+(peerNames.length>2?' and '+(peerNames.length-2)+' others':'');
  const preparePayment=()=>{if(!onPreparePayment)return;const peers=mode==='thread'&&thread?.kind==='dm'?thread.members.filter(person=>person.kind==='user'&&person.userId!==accountUid):[];const peer=peers.length===1?peers[0]:null;onPreparePayment(peer?.username&&/^[a-z0-9_]{3,24}$/.test(peer.username)?{userId:peer.userId,username:peer.username}:undefined);};
  const messageContact=(person:ChatPerson)=>{setOrganizerEntry(null);if(!api)return;const known=api.knownConversations().find(row=>row.kind==='dm'&&row.members.some(member=>member.kind==='user'&&member.userId===person.userId));if(known)pick(known);else{chooseView();setPicked([person]);setMode('new');void createConversation([person]);}};
  return <div className="bank-messages-host" ref={messagesHost}><Sheet className="bank-messages-sheet" title={twinWorkspaceOpen&&mode==='twin'&&!organizerEntry?'Your Twin':organizerEntry?organizerEntry.view==='calendar'||organizerEntry.view==='appointment'?'Calendar':'Contacts':title} active={active} onClose={onClose}><section className="bank-messaging" aria-label="Your agent and messages">
    {consent==='needed'&&(mode!=='twin'||twinFirst||twinWorkspaceOpen)?<div className="bank-messaging-consent"><BankMark/><h3>Your conversations,<br/>through your ID.</h3><p>Use your existing Receiz messages, groups, calls and agent through this ID. Nothing sent until you send.</p><button className="primary-button" type="button" onClick={()=>void connect(true)}>Enable messages<ArrowUpRight size={17}/></button>{!twinFirst&&<button type="button" onClick={()=>{chooseView();setTwinWorkspaceOpen(false);setMode('twin');}}>Talk to your Twin offline</button>}</div>:<>
      {(mode!=='call'&&mode!=='new'||organizerEntry)&&<MessageNavigation twinFirst={twinFirst} mode={mode} organizing={!!organizerEntry} organizerView={organizerEntry?.view} hasOrganizer={!!identity.organizer} onWarmOrganizer={()=>{void preloadMessageOrganizer();}} onOrganizer={openOrganizer} onView={selectMessageView} onNew={()=>{setOrganizerEntry(null);chooseView();setMode('new');setNotice('');}}><NotificationsControl api={api}/></MessageNavigation>}
      {lastOrganizerEntry&&OrganizerPanel&&<OrganizerPanel identity={identity} entry={lastOrganizerEntry} active={active&&!!organizerEntry} onBack={()=>{organizerIntent.current++;setOrganizerEntry(null);}} onMessage={messageContact} onEmailMessage={messageEmailContact} onOpenConversation={openContactConversation}/> }
      <div className="bank-message-views" hidden={!!organizerEntry}>
      {mode==='twin'&&twinWorkspaceOpen&&(!!ownSettings||consent!=='checking')&&<Suspense fallback={<div className="bank-twin-opening"><button type="button" onClick={()=>setTwinWorkspaceOpen(false)}><ChevronLeft size={15}/>Conversation</button><nav aria-label="Twin controls">{(['settings','mind','work','embed'] as const).map(tab=><button type="button" key={tab} aria-current={twinWorkspaceTab===tab?'page':undefined} onClick={()=>setTwinWorkspaceTab(tab)}>{tab==='embed'?'Add to website':tab[0].toUpperCase()+tab.slice(1)}</button>)}</nav><TwinWorkspaceOpening view={twinWorkspaceTab} active={active&&!organizerEntry}/></div>}><TwinWorkspacePanel key={identity.binding.artifactSha256} workAccess={!!agentEntitled} onWorkUpgraded={()=>{setTwinFirst(true);finishLocalReview();}} identity={identity} accountUid={api?.accountUid??accountUid??''} heldConversations={heldMindConversations} heldLedger={heldLedger} onWorkContact={(email,displayName)=>openOrganizer('person',undefined,{email,displayName})} initialTab={twinWorkspaceTab} active={active&&!organizerEntry} onBack={()=>setTwinWorkspaceOpen(false)}/></Suspense>}
      {mode==='twin'&&<div className="bank-twin-content" hidden={twinWorkspaceOpen}>{workspaceScope&&<WorkspaceHeader twinFirst={!!agentEntitled} title={thread?.title||'Conversation'} tab={relationshipTab} onTab={setRelationshipTab} onBack={()=>backToRelationship()}/>}<div className="bank-relationship-twin" hidden={!!workspaceScope&&(relationshipTab!=='twin'||!workspaceReady)}>{(creditsOpen===identity?<Suspense fallback={null}><TwinCreditsPanel identity={identity} active={active} onRefresh={onRefresh} onReceive={onReceive} onBack={()=>setCreditsOpen(null)} onFunded={creditsFunded}/></Suspense>:!upgradeOpen||twinFirst?<>{!workspaceScope&&<TwinConversations ownUsername={ownTwinUsername} hasPast={hasPastConversations} title={twinTitle} open={pastOpen} busy={pastBusy} disabled={busy||!!businessWorking||!!ownerToolResolutions.current.size||!api&&!heldTwinThreads.current.size} canStart={!!api} threads={pastThreads} selected={selectedTwinKey} hasMore={pastMore} onNew={newTwinThread} onToggle={()=>{if(!hasPastConversations)return;const local=localTwinThreads();setPastThreads(rows=>[...new Map([...rows,...local].map(row=>[row.threadKey,row])).values()]);setPastOpen(value=>!value);}} onSelect={key=>void switchTwinThread(key,true,heldTwinThreads.current.get(key)?.restored===true)} onMore={()=>void listTwinThreads(pastCursor??undefined)}/>}<div className="bank-conversation-scroll" ref={scrollArea} onScroll={trackScroll}>{!exchanges.length&&!pendingTwin&&!twinAccessQuestions.length&&!twinHistory.length?<div className="bank-twin-welcome"><div className={"bank-twin-mark"+(workspaceScope&&threadSwitching?" is-reading":"")}><BankMark/>{workspaceScope&&threadSwitching&&<TwinPresenceLight/>}</div>{businessStart?<><h3>{businessStart.title}</h3><p>{businessStart.hint} Keep the background together and work toward a result you can review and use.</p></>:<><h3>{workspaceScope?'Think it through together.':<>A little more room<br/>for your life.</>}</h3><p>{workspaceScope?'Think privately, prepare your work and choose what to share with '+(thread?.title||'the conversation')+'.':'Your money, people, and plans, together. Talk it through with your Twin and take the next step.'}</p></>}<div className="bank-twin-suggestions">{(workspaceScope?['What needs attention?','Prepare a reply','Plan the next step']:['Explain my last payment','What’s owed and due?','Prepare a payment']).map(text=><button key={text} type="button" onClick={()=>setTwinDraft(text)}>{text}<ArrowUpRight size={16}/></button>)}</div></div>:<div className="bank-thread-messages">{(!!twinMemory.length||twinHistoryMore||!!pendingTwin&&!!api?.twin.conversations)&&<section className="bank-twin-memory" aria-label="Earlier conversation"><p className="bank-message-date">Earlier conversation</p>{(twinHistoryMore||!twinHistory.length)&&api?.twin.conversations&&<button type="button" className="bank-twin-history-more" disabled={pastBusy} onClick={()=>void earlierTwinMessages()}>Earlier messages</button>}{twinMemory.map(row=><div key={row.persistedId||row.transportId||row.id} className={row.role==='user'?'bank-message-own':'bank-message-other'}><span className="bank-message-sender">{row.role==='user'?'You':'Your agent'} · {row.scope} memory</span><p>{row.role==='assistant'?twinDirections(row.body,destinations):row.body}</p></div>)}</section>}{twinAccessQuestions.map((row,index)=><TwinAccessExchange key={row.id} guide={index===0?setupGuide:undefined} destinations={device.preview?.id===row.id||hasTwinDirection(row.answer)?destinations:undefined} row={device.preview?.id===row.id?{...row,answer:device.preview.text}:row} paid={twinFirst} recordLink={row.recordId?twinRecordLink:undefined} onUpgrade={reviewUpgrade}/>)}{exchanges.map((exchange,index)=><div className={"bank-twin-exchange"+(exchange.pending?" bank-twin-pending":"")} key={exchange.id}><div className="bank-message-own">{exchange.question}</div><div className="bank-twin-reply"><span className="bank-twin-reply-identity">{ownAvatar&&<ProfileAvatar src={ownAvatar} name="Your agent" eager/>}Your agent · Generated interpretation{exchange.reply.source!=='upstream'?' · '+exchange.reply.source:''}</span>{(exchange.messages??(exchange.reply.message?[{id:exchange.reply.requestId,body:exchange.reply.message,displayBody:undefined}]:[])).map(message=><TwinMessageText destinations={destinations} key={message.id} text={message.displayBody??message.body} recordLink={twinRecordLink}/>)}{!exchange.pending&&exchange.stream&&<TwinMessageText destinations={destinations} text={exchange.stream} recordLink={twinRecordLink}/>} {exchange.recovery&&!exchange.pending&&exchange.id!==(pendingTwin?.moneyTask?.humanRequestId??pendingTwin?.requestId)&&<button type="button" disabled={!!exchange.recovery.moneyTools&&busy} onClick={()=>void recoverTwin(exchange.recovery)}>Retry this reply</button>}{exchange.pending&&(exchange.activity?<TypingBubble name="Your agent" text={exchange.stream??''} activity="working" status={exchange.activity} avatarUrl={ownAvatar}/>:<TypingBubble name="Your agent" text={exchange.stream??''} avatarUrl={ownAvatar}/>)}{moneyReceipts[exchange.id]?.length?<Suspense fallback={null}><MoneyReceipts recordLink={twinRecordLink} receipts={moneyReceipts[exchange.id]} onDownload={digest=>void downloadMoneySource(digest)} onReviewShown={reviewId=>{if(live())void identity.moneyTools?.().then(tools=>tools.markReviewDisplayed(reviewId,exchange.id));}}/></Suspense>:null}{businessReceipts[exchange.id]?.length&&BusinessReceipts?<BusinessReceipts receipts={businessReceipts[exchange.id]} openWorkClient={identity.twinWorkspace} onWorkContact={(email,displayName)=>openOrganizer('person',undefined,{email,displayName})} onConnect={href=>connectBusinessProvider(exchange.id,href)} onReceizAction={(id,action)=>void resolveReceizAction(exchange.id,id,action)} onReviewDocument={prepared=>void openDocument(prepared.draft.kind,prepared.draft.title,prepared.format,undefined,false,prepared)}/>:null}{workspaceScope&&!exchange.pending&&!!exchange.reply.message&&<button type="button" className="bank-relationship-prepare-reply" aria-label="Prepare reply for main thread" onClick={()=>prepareWorkspaceReply(exchange.reply.message)}>Prepare reply for {thread?.title||'main thread'}<ArrowUpRight size={14}/></button>}{!!exchange.reply.sharedContext.length&&<p className="bank-twin-context-used">Shared for this request: {exchange.reply.sharedContext.map(record=>record.title).join(', ')}</p>}{exchange.reply.actionHandoffs.map((action,index)=><div className="bank-twin-proposal" key={index}><small>Proposal · review before acting</small><button type="button" onClick={()=>setProposal(proposal===action.href?null:action.href)}>{action.label}<ArrowUpRight size={15}/></button>{proposal===action.href&&<div><p>This suggestion has not been executed.</p><a href={action.href} target="_blank" rel="noopener noreferrer">Review in Receiz</a>{onPreparePayment&&['pay','deposit'].includes(action.kind)&&<button type="button" onClick={()=>onPreparePayment?.()}>Prepare a payment in Bank</button>}</div>}</div>)}</div>{index===0&&!twinAccessQuestions.length&&!exchange.pending&&setupGuide}</div>)}</div>}{api&&!workspaceScope&&<OwnerDocuments key={selectedTwinKey} identity={identity} api={api} threadKey={selectedTwinKey} revision={ownerDocumentsVersion} isCurrent={()=>live()&&providerOwner.current===identity&&twinThreadRef.current===selectedTwinKey}/>}</div>
        {twinFirst&&readiness?.status==='profile-required'&&<p className="bank-messaging-notice" role="status">Your agent needs a public username before you can ask it.</p>}
        {(twinFirst||identity.twinWorkspace&&!workspaceScope)&&<div className="bank-business-attachment-row">{twinFirst&&identity.businessSetup&&<label className="bank-business-attach"><Paperclip size={14}/><span>{selectedFileNames.length?selectedFileNames.join(', '):'Attach work or an image'}</span><input type="file" multiple disabled={busy} onChange={event=>{const files=Array.from(event.currentTarget.files??[]);selectedTwinFiles.current=files;void identity.businessSetup!().then(setup=>{if(live()){setup.selectFiles(files);setSelectedFileNames(files.map(file=>file.name));}}).catch(cause=>{if(live())setNotice(errorText(cause));});}}/></label>}{identity.twinWorkspace&&<button type="button" className="bank-twin-settings-button" aria-label="Your Twin settings and mind" onPointerDown={()=>void loadTwinWorkspaceCode()} onFocus={()=>void loadTwinWorkspaceCode()} onClick={openTwinSettings}><Brain size={18}/></button>}</div>}
        <MessageComposer draft={draft} setDraft={setDraft} submit={submit} placeholder="Ask your agent…" onCreate={kind=>{if(kind==='proposal'||kind==='invoice'){void openDocument('document',`Prepare a ${kind} from the current business context. Use agreed facts and leave unknown facts clearly marked for review.`);return;}createInChat(kind);}} onSendMoney={onPreparePayment?preparePayment:undefined} busy={false} connected={!!api||!twinFirst} sendDisabled={threadSwitching||workspaceHistoryPending} disabled={threadSwitching&&!workspaceScope||twinFirst&&readiness?.status==='profile-required'||!!pendingTwin&&!pendingTwin.moneyPaused&&!busy} maxLength={1200}/>
        {identity.upgradeTwin&&creditsNeededFor===identity&&<div className="bank-chat-credits"><button type="button" onClick={()=>setCreditsOpen(identity)}>Add Neurons<ArrowUpRight size={12}/></button></div>}
        {pendingTwin&&!busy&&<div className="bank-twin-recovery"><p role="status">{pendingTwin.moneyPaused?'Your money task is saved. Add Neurons, then continue.':'The previous agent response is not confirmed.'}</p><button type="button" disabled={threadSwitching} onClick={()=>void recoverTwin()}>{pendingTwin.moneyPaused?'Resume money task':'Check previous agent request'}</button><button type="button" disabled={threadSwitching} onClick={()=>{setPendingTwin(null);void saveMoneyCheckpoint(null).catch(()=>{});setNotice('The previous question may have been received. A new question is a separate request.');}}>Write a new question</button></div>}{twinFirst&&<p className="bank-messaging-caption">Business uses Neurons as usage credits. Questions and replies may remain in your existing conversation memory.</p>}
      </>:<Suspense fallback={null}><TwinUpgradePanel identity={identity} initialReview firstTask={upgradeQuestion===BUSINESS_OPENING_MESSAGE?businessStart??undefined:undefined} paymentLandingId={businessReviewLanding} onBack={()=>{setBusinessReviewLanding(undefined);setUpgradeOpen(false);setTwinDraft(current=>current||(upgradeQuestion===BUSINESS_OPENING_MESSAGE?businessStart?.question??BUSINESS_FIRST_TASK.question:upgradeQuestion)||twinAccessQuestions.at(-1)?.question||'');}} onUpgraded={()=>{setTwinFirst(true);setUpgradeOpen(false);setTwinDraft(current=>current||(upgradeQuestion===BUSINESS_OPENING_MESSAGE?businessStart?.question??BUSINESS_FIRST_TASK.question:upgradeQuestion)||twinAccessQuestions.at(-1)?.question||'');finishLocalReview();setNotice('Business is active. Send your question when you’re ready.');}}/></Suspense>)}</div>{workspaceScope&&workspaceHistoryPending&&!threadSwitching&&relationshipTab==='twin'&&<button type="button" className="bank-relationship-history-retry" onClick={()=>void switchTwinThread(workspaceScope.threadKey,true,true)}>Retry saved conversation</button>}{workspaceScope&&!workspaceReady&&!threadSwitching&&relationshipTab==='twin'&&<p role="status">This private conversation needs checking. Your relationship work remains available in Work.</p>}{workspaceScope&&api&&thread&&<Suspense fallback={<InlineOpening label="Opening relationship work"/>}><RelationshipWorkspacePanel key={workspaceScope.conversationId} identity={identity} api={api} conversation={thread} page={page} tab={relationshipTab} threadKey={workspaceScope.threadKey} revision={ownerDocumentsVersion} active={active&&pageVisible&&!organizerEntry&&!twinWorkspaceOpen&&relationshipTab==='work'} onShared={message=>proposalUpdated(message.conversationId)} draft={drafts[workspaceScope.conversationId]??''} onDraft={value=>setDrafts(rows=>({...rows,[workspaceScope.conversationId]:value}))} onSend={()=>void send(drafts[workspaceScope.conversationId]??'',false,workspaceScope.conversationId)} onCreate={createForRelationship} onOpenMessage={id=>backToRelationship(id)} onLoadEarlier={()=>void loadOlder()} onSchedule={canSchedule?scheduleConversation:undefined} earlierBusy={olderBusy} busy={busy} isCurrent={()=>live()&&providerOwner.current===identity&&selection.current===workspaceScope.conversationId&&workspaceCurrent.current===workspaceScope.conversationId}/></Suspense>}</div>}
      {mode==='inbox'&&<div className="bank-inbox"><label className="bank-message-search"><Search size={17}/><input aria-label="Search messages" placeholder="Search messages" value={inboxQuery} onChange={event=>setInboxQuery(event.target.value)}/></label>{inbox.filter(row=>(row.title+' '+row.members.map(personName).join(' ')).toLowerCase().includes(inboxQuery.toLowerCase())).map(row=><button type="button" key={row.id} className="bank-thread-row" aria-label={'Open conversation '+row.title} onClick={()=>pick(row)}><ConversationAvatar row={row} owner={accountUid}/><span className="bank-thread-summary"><strong>{row.title}</strong><span>{(row.previewMessage&&(readChatProposal(row.previewMessage)?.draft.title||(isProposalEventBody(row.previewMessage.body)?'Proposal activity':readChatDocument(row.previewMessage)?.title||readWorkspaceFile(row.previewMessage)?.title||(isChatDocumentSignatureBody(row.previewMessage.body)?'Agreement signature':row.previewMessage.body))))||'No messages yet'}</span></span><span className="bank-thread-time">{timeLabel(row.lastMessageAt)}{row.unreadCount>0&&<i aria-label={row.unreadCount+' unread messages'}/>}</span></button>)}{!inbox.length&&<p className="bank-empty-message">Your existing conversations appear here. Start one with a Receiz username.</p>}</div>}
      {mode==='new'&&<div className="bank-new-thread"><button type="button" className="bank-messaging-back" onClick={()=>{chooseView();setMode('inbox');}}><ChevronLeft size={17}/>Messages</button><p>Who would you like to talk to?</p><label className="bank-message-search"><Search size={17}/><input aria-label="Find a person by name, Receiz ID, or email" placeholder="Name, Receiz ID, or email" value={query} onChange={event=>setQuery(event.target.value)} autoComplete="off" maxLength={254}/></label>{!!picked.length&&<div className="bank-picked-people">{picked.map(person=><button key={person.userId} type="button" onClick={()=>setPicked(rows=>rows.filter(row=>row.userId!==person.userId))}>Remove {personName(person)} ×</button>)}</div>}{picked.length>1&&<input className="bank-group-name" aria-label="Group name" placeholder="Group name (optional)" value={groupName} maxLength={120} onChange={event=>setGroupName(event.target.value)}/>}
        {!peopleSearchQuery(query)&&suggestedPeople.length>0&&<span className="bank-recent-caption">Recent contacts</span>}{suggestedPeople.map(person=><button className="bank-pick-person" type="button" aria-label={'Select '+personName(person)} key={person.userId} onClick={()=>setPicked(rows=>rows.some(row=>row.userId===person.userId)?rows.filter(row=>row.userId!==person.userId):[...rows,person])}><ProfileAvatar account={person} src={person.avatarUrl} name={personName(person)}/><span><strong>{personName(person)}</strong><small>@{profileUsernameLabel(person.username,person.receivingUsername)}</small></span><span className={'bank-person-check'+(picked.some(row=>row.userId===person.userId)?' selected':'')}>{picked.some(row=>row.userId===person.userId)&&<Check size={15}/>}</span></button>)}
        <p className="bank-new-hint" role="status">{searching?'Finding matching profiles…':!peopleSearchQuery(query)?(api?.emailConversationsAvailable?.()?'Search a name, Receiz ID, or email. Choose one person, or add more for a group.':'Search a name or Receiz ID. Choose one person, or add more for a group.'):api?.emailConversationsAvailable?.()&&normalizeEmailRecipient(query)?'Start a conversation with '+normalizeEmailRecipient(query)+'.':!suggestedPeople.length?'No matching profiles found.':'Choose one person, or add more for a group.'}</p><button className="primary-button" type="button" disabled={!api||!picked.length&&!(api?.emailConversationsAvailable?.()&&normalizeEmailRecipient(query))||busy} onClick={()=>void createConversation()}>{<>Start conversation{busy&&<InlineOpening compact label="Preparing conversation"/>}</>}<ArrowUpRight size={17}/></button>
      </div>}
      {mode==='email'&&contactEmail&&<>
        <div className="bank-thread-toolbar"><button type="button" onClick={()=>openOrganizer('contacts')}><ChevronLeft size={18}/>Contacts</button></div>
        <div className="bank-conversation-scroll bank-thread-messages"><p className="bank-messaging-caption">To {contactEmail.address}</p></div>
        <MessageComposer draft={drafts[emailDraftKey]??''} setDraft={value=>setDrafts(rows=>({...rows,[emailDraftKey]:value}))} submit={submitContactEmail} placeholder="Message…" busy={busy} disabled={busy} connected={canSendEmail} maxLength={16384}/>
        <p className="bank-messaging-caption">{api&&!canSendEmail?'Email delivery is currently unavailable.':'Your message will be delivered by email.'}</p>
      </>}
      {mode==='thread'&&selected&&<><div className="bank-thread-toolbar"><button type="button" onClick={()=>{chooseView();setMode('inbox');}} aria-label="Back to messages"><ChevronLeft size={18}/>Messages</button>{thread&&<ChatProfiles key={thread.id} thread={thread} owner={accountUid} active={active} onContact={identity.organizer?person=>{const key=conversationContactKey(thread,accountUid);if(key)openOrganizer('person',person,key.email?{email:key.email,displayName:thread.emailChannel?.displayName??thread.title}:undefined,thread.id);}:undefined}/>}<button type="button" aria-label="Open relationship workspace" title="Relationship workspace" disabled={!api||busy} onClick={()=>void openRelationshipWorkspace()}><PanelRightOpen size={18} strokeWidth={1.6}/></button>{canSchedule&&<button type="button" aria-label="Schedule appointment" onClick={scheduleConversation}><CalendarDays size={17}/></button>}<button type="button" aria-label="Voice call" disabled={!api} onClick={()=>openCall(false)}><Phone size={18}/></button><button type="button" aria-label="Video call" disabled={!api} onClick={()=>openCall(true)}><Video size={19}/></button></div>{activeCall&&<button type="button" className="bank-active-call" onClick={()=>openCall(activeCall.mode==='video')}>Call in progress · Open to join<Phone size={14}/></button>}<div className="bank-conversation-scroll bank-thread-messages" ref={scrollArea} onScroll={trackScroll}>{page?.hasMore&&<button type="button" className="bank-load-earlier" disabled={!api||olderBusy} onClick={()=>void loadOlder()}>{<>Load earlier messages{olderBusy&&<InlineOpening compact label="Preparing earlier messages"/>}</>}</button>}{page?.messages.map(message=><div key={message.id} data-chat-message={message.id} className={(message.senderUserId===accountUid?'bank-message-own':'bank-message-other')+(readChatProposal(message)||readChatDocument(message)?' bank-message-document':'')}>{message.senderUserId!==accountUid&&<ReplyIdentity twin={lastTwinReply?.id===message.id?lastTwinReply.member:null} human={message.senderKind==='user'} name={message.senderDisplay||message.senderAiId||'Participant'} person={message.senderKind==='external-email'?thread?.emailCorrespondent:chatReplyPerson(message.senderUserId,message.senderAiId,thread?.members??[])}/>}{message.senderKind==='external-email'?<EmailMessage message={message} appointment={identity.organizer?{identity,accountUid,attendees:[thread?.emailChannel?.correspondentEmail||message.transport.fromEmail],title:thread?.title??'Appointment'}:undefined} download={async()=>{if(!api)throw Error('unavailable');const blob=await api.emailOriginal(message.conversationId,message.id),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='email.eml';link.click();URL.revokeObjectURL(url);}}/>:<RelationshipMessage identity={identity} api={api} message={message} messages={page?.messages??[]} thread={thread} accountUid={accountUid} onUpdated={()=>proposalUpdated(message.conversationId)} isCurrent={()=>live()&&providerOwner.current===identity&&selection.current===message.conversationId}/>}{message.walletTransfer?.kind==='bankeiz.meeting.invitation'&&thread?.kind==='dm'&&inbox.some(row=>row.kind==='group'&&row.id===message.walletTransfer?.eventId)&&<button type="button" className="subtle-link" onClick={()=>{const room=inbox.find(row=>row.kind==='group'&&row.id===message.walletTransfer?.eventId);if(room)pick(room);}}>Open meeting room</button>}<time dateTime={message.createdAt}>{timeLabel(message.createdAt)}</time></div>)}{linkedInvites.map(({room,message})=><div key={room.id} className={message.senderUserId===accountUid?'bank-message-own':'bank-message-other'}><MeetingInvitation message={message}/><button type="button" className="subtle-link" onClick={()=>pick(room)}>Open meeting room</button></div>)}{selected&&pendingMessages[selected.id]&&<div className="bank-message-own bank-message-pending"><p>{pendingMessages[selected.id].body}</p><small className="bank-delivery-status">{pendingMessages[selected.id].status==='sending'?'Sending':pendingMessages[selected.id].status==='refused'?'Not sent':'Delivery not confirmed'}</small></div>}{!!peerNames.length&&<TypingBubble name={peerLabel} text="" activity="typing" person={typingPeers.length===1?memberById.get(typingPeers[0]):null}/>}{Object.entries(deltas).map(([id,text])=><TypingBubble key={id} name={typingNames[id]||'Agent'} text={text} person={chatReplyPerson('',id,thread?.members??[])}/>)}</div><MessageComposer focusRequest={active?initialRecipient?.id:undefined} onCreate={createInChat} draft={draft} setDraft={setDraft} submit={submit} placeholder="Message…" onSendMoney={onPreparePayment?preparePayment:undefined} busy={busy} connected={!!api&&(!sendsByEmail||canSendEmail)} onBlur={()=>peerTyping.current?.update(false)} maxLength={16384}/><p className="bank-messaging-caption">{sendsByEmail?api&&!canSendEmail?'Email delivery is currently unavailable.':'Your message will be delivered by email.':'Messages stay in your existing Receiz conversation.'}</p></>}
      <div ref={callHost} className="bank-call-inline-host" hidden={mode!=='call'}/>
      {(readError&&(mode!=='twin'||twinFirst)||notice)&&<div className="bank-messaging-feedback"><p className="bank-messaging-error" role="alert">{notice||readError}</p>{meetingFailure&&initialMeeting?<button type="button" onClick={()=>{setMeetingFailure(false);setNotice('');setMeetingRetry(value=>value+1);}}>Retry invitation</button>:!api?<button type="button" onClick={()=>void connect(false)}>Reconnect</button>:mode==='thread'&&<button type="button" onClick={refreshNow}>Refresh conversation</button>}</div>}
      </div>
    </>}
    {documentWorkspace&&active&&(documentOpen.current===(mode==='twin'?selectedTwinKey:mode==='thread'?selected?.id:null)||!!workspaceScope&&documentOpen.current===workspaceScope.conversationId)&&<Suspense fallback={<InlineOpening label="Opening document"/>}><DocumentComposer workspace={documentWorkspace} onClose={closeDocument} onSent={message=>{proposalUpdated(message.conversationId);closeDocument();}} canDraftWithTwin={!!agentEntitled} twinDraftingDisabled={!!workspaceScope&&!!agentEntitled&&twinRecoveryPending} onTwinRequired={requireTwin} onCreated={()=>{setOwnerDocumentsVersion(value=>value+1);closeDocument();}}/></Suspense>}
    {openingProposal&&active&&(mode==='thread'||!!workspaceScope)&&openingProposal===selected?.id&&<InlineOpening label="Opening proposal"/>}
    {ProposalComposer&&proposalWorkspace&&active&&(mode==='thread'||!!workspaceScope)&&!!selected&&proposalOpen.current===selected.id&&<ProposalComposer workspace={proposalWorkspace} canDraftWithTwin={!!agentEntitled} twinDraftingDisabled={!!workspaceScope&&!!agentEntitled&&twinRecoveryPending} onTwinRequired={requireTwin} onClose={closeProposal} onSent={()=>{if(selected)proposalUpdated(selected.id);closeProposal();}}/>}
  </section></Sheet>{heldCall&&api&&<CallPortal inlineHost={callHost} expanded={active&&mode==='call'}><Suspense fallback={null}><CallPanel identity={api.callTransport} conversationId={heldCall.conversationId} conversationTitle={heldCall.title} userId={api.accountUid} initialVideo={heldCall.video} initialCallId={heldCall.callId} minimized={!active||mode!=='call'} onLiveChange={onCallLiveChange} onMinimize={()=>setMode(selected?'thread':'inbox')} onRestore={()=>{chooseView();setMode('call');if(!active)onOpen?.();}} onClose={()=>{setHeldCall(null);setCallLive(false);setMode(selected?'thread':'inbox');}}/></Suspense></CallPortal>}</div>;
}
