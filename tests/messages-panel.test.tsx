// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeAll,expect,it,vi} from 'vitest';
const verifiedEmailCustody=vi.hoisted(()=>({open:vi.fn()}));
vi.mock('../src/receiz/pbi-account',()=>({openVerifiedInvitationAccount:verifiedEmailCustody.open}));
import {MessagesPanel} from '../src/features/messages/MessagesPanel';
import {MessagingError,type ChatConversation,type ChatMessage,type ChatNativeMessage,type ChatPage,type NativeMessaging,type MessageSendOptions} from '../src/receiz/native-messaging';
import type {OpenIdentity} from '../src/receiz/native-identity';
import type {NativeTwinAsk,NativeTwinMemory,NativeTwinReply} from '../src/receiz/native-twin';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
// Cold module transforms belong to fixture setup, not the one-second UI wait.
// These views still mount only through the real Messages controls in each test.
beforeAll(async()=>{await Promise.all([import('../src/receiz/money-conversation'),import('../src/features/messages/MoneyReceipts'),import('../src/features/messages/TwinCreditsPanel'),import('../src/features/messages/TwinUpgradePanel'),import('../src/features/messages/proposals/ProposalComposer'),import('../src/receiz/chat-proposal-workspace'),import('../src/receiz/relationship-document-parties'),import('../src/features/messages/RelationshipWorkspacePanel')]);});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});});
const uid='33333333-3333-4333-8333-333333333333',threadId='11111111-1111-4111-8111-111111111111';
const peer={kind:'user' as const,userId:'22222222-2222-4222-8222-222222222222',username:'sam',displayName:'Sam',avatarUrl:null};
const other={...peer,userId:'44444444-4444-4444-8444-444444444444',username:'alex',displayName:'Alex'};
const message:ChatNativeMessage={id:'message-1',conversationId:threadId,senderUserId:peer.userId,senderKind:'user',senderAiId:null,senderDisplay:'Sam',body:'An actual fixture message',createdAt:'2026-10-19T12:00:00Z',receizedAt:'2026-10-19T12:00:00Z',receipt:null,sealedOriginalAvailable:false};
const conversation:ChatConversation={id:threadId,kind:'dm',title:'Sam',members:[peer],aiAgents:[],defaultAiId:null,unreadCount:1,previewMessage:message,createdAt:message.createdAt,updatedAt:message.createdAt,lastMessageAt:message.createdAt};
const page:ChatPage={conversation,messages:[message],hasMore:true,nextCursor:'2026-10-19T12:00:00Z'};
function deferred<T>(){let resolve!:(value:T)=>void,reject!:(reason:unknown)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}
function fixture(consented=true){
 let approved=consented;
 const twin={readiness:vi.fn(()=>({status:'configured',availability:'unchecked',requires:['business','usage-credits']})),ask:vi.fn(async(input:NativeTwinAsk):Promise<NativeTwinReply>=>({requestId:input.requestId,message:'A generated answer',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[{kind:'pay',label:'Review proposal',href:'https://receiz.com/review',authority:'proposal-only',admitted:false}]}))};
 const api={accountUid:uid,twin,callTransport:{heldFetch:vi.fn(async(_path:string,_init?:RequestInit)=>Response.json({ok:true,calls:[],activeCall:null}))},knownConversations:()=>[conversation],knownMessages:():ChatPage|null=>page,conversations:vi.fn(async(_signal?:AbortSignal)=>[conversation]),messages:vi.fn(async(_id:string,_before?:string,_signal?:AbortSignal)=>page),search:vi.fn(async(_query:string,_signal?:AbortSignal)=>[peer,other]),createConversation:vi.fn(async(_input:{participantUserIds:string[];title?:string})=>threadId),send:vi.fn(async(_id:string,_body:string,_options?:MessageSendOptions):Promise<ChatMessage>=>({...message,id:'sent-1',senderUserId:uid,body:'My draft'}))};
 const identity={binding:{identityOwnerReceizId:'owner'},knownTwinAccess:()=>true,messaging:vi.fn(async(approve=false)=>{if(!approved&&!approve)throw Error('MESSAGING_CONSENT_REQUIRED');approved=true;return api;})} as unknown as OpenIdentity;
 const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host),onClose=vi.fn(),onOpen=vi.fn(),onVisit=vi.fn(),onPreparePayment=vi.fn();
 const render=(active=true,nextIdentity=identity,twinContextRecords?:ReadonlyArray<{id:string;title:string;text:string}>,initialRecipient?:{id:number;person:typeof peer},initialNotification?:import('../src/pwa/notification-target').NotificationTarget,initialBusinessRequest?:{id:string;start?:import('../src/features/messages/useBusinessEntry').BusinessStart},onBusinessConsumed?: (id:string)=>void,initialMeeting?:import('../src/receiz/meeting-invitation').MeetingEntry,initialEmailMessage?:import('../src/receiz/email-message-entry').EmailMessageObservation,initialTwin=false)=>act(async()=>root.render(<MessagesPanel initialTwin={initialTwin} onVisit={onVisit} identity={nextIdentity} active={active} onClose={onClose} onOpen={onOpen} onPreparePayment={onPreparePayment} twinContextRecords={twinContextRecords} initialRecipient={initialRecipient} initialNotification={initialNotification} initialBusinessRequest={initialBusinessRequest} onBusinessConsumed={onBusinessConsumed} initialMeeting={initialMeeting} initialEmailMessage={initialEmailMessage}/>));
 const click=async(label:string)=>{const button=[...host.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent===label);expect(button,'button '+label).toBeTruthy();await act(async()=>button!.click());};
 const input=async(label:string,value:string)=>{const field=host.querySelector<HTMLInputElement>('[aria-label="'+label+'"]')!;expect(field,'input '+label).toBeTruthy();await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,value);field.dispatchEvent(new Event('input',{bubbles:true}));});};
 const submit=()=>act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 return{api:api as typeof api&NativeMessaging,identity,host,render,click,input,submit,onClose,onOpen,onVisit,onPreparePayment,unmount(){act(()=>root.unmount());host.remove();}};
}
it('keeps a failed Messages connection readable and waits for one explicit retry',async()=>{
 const f=fixture();
 const connect=vi.mocked(f.identity.messaging!);
 connect.mockRejectedValueOnce(Error('{}'));
 try{
  await f.render();
  expect(f.host.textContent).toContain('Messages could not connect.');
  expect(connect).toHaveBeenCalledTimes(1);
  await f.click('Reconnect');
  expect(connect).toHaveBeenCalledTimes(2);
  expect(f.host.textContent).not.toContain('Messages could not connect.');
 }finally{f.unmount();}
});
it('opens Messages first and places Twin second when the existing account has no Twin access',async()=>{
 const f=fixture(),identity={...f.identity,knownTwinAccess:()=>false};
 try{await f.render(true,identity);expect([...f.host.querySelectorAll('.bank-messaging-nav>button')].slice(0,2).map(button=>button.textContent)).toEqual(['Messages','Your agent']);expect(f.host.querySelector('.sheet-header h2')?.textContent).toBe('Messages');expect(f.host.querySelector('[aria-label="Search messages"]')).not.toBeNull();await f.click('Your agent');expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull();expect(f.host.textContent).not.toContain('Explore Twin access');}finally{f.unmount();}
});
it('does no organizer work on ordinary opening and preserves the conversation draft through Contacts',async()=>{
 await (await import('../src/features/messages/MessagesPanel')).preloadMessageOrganizer();
 const f=fixture(),request=vi.fn(async()=>Response.json({ok:true,signedIn:true,complete:true,ownerUid:uid,projection:{ownerUid:uid,complete:true,contacts:[]}}));
 const {createNativeOrganizer}=await import('../src/receiz/native-organizer');const held=createNativeOrganizer({accountUid:uid,request}),organizer=vi.fn(async()=>held),identity={...f.identity,organizer};
 try{await f.render(true,identity);expect(organizer).not.toHaveBeenCalled();await f.click('Messages');await f.click('Open conversation '+conversation.title);await f.input('Message…','Keep this exact draft');await f.click('Contacts');await act(async()=>{await vi.waitFor(()=>expect(request).toHaveBeenCalledTimes(1));});await f.click('Return to conversation');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('Keep this exact draft');expect(organizer).toHaveBeenCalledTimes(1);expect(request).toHaveBeenCalledTimes(1);expect(f.api.send).not.toHaveBeenCalled();}finally{f.unmount();}
});
it.each([false,true])('opens the same saved contact and Twin outreach thread in both directions (held contact: %s)',async held=>{
 await (await import('../src/features/messages/MessagesPanel')).preloadMessageOrganizer();
 const {createNativeOrganizer}=await import('../src/receiz/native-organizer');
 const f=fixture(),saved={id:'saved-studio',linkedUserId:'',fullName:'Studio Owner',email:'owner@example.test',phone:'',notes:'Verified research details',createdAt:message.createdAt,updatedAt:message.createdAt,interactions:[{id:'outreach',kind:'email',summary:'Email sent',detail:'',occurredAt:message.createdAt,conversationId:threadId}]};
 const response=deferred<Response>(),request=vi.fn(()=>response.promise),createEmail=vi.fn(async()=>threadId);
 f.api.createEmailConversation=createEmail;
 const organizer=createNativeOrganizer({accountUid:uid,request});
 if(held)organizer.mergeSavedContacts(uid,[saved]);
 const identity={...f.identity,organizer:async()=>organizer,knownOrganizer:()=>organizer};
 try{
  await f.render(true,identity);await f.click('Messages');await f.click('Open conversation Sam');
  await f.input('Message…','Keep my existing draft');await f.click('Open Sam contact');
  if(!held){expect(f.host.textContent).not.toContain('Edit contact');await act(async()=>response.resolve(Response.json({ok:true,signedIn:true,complete:true,ownerUid:uid,projection:{ownerUid:uid,complete:true,contacts:[saved]}})));}
  expect(f.host.textContent).toContain('Studio Owner');expect(f.host.textContent).toContain(saved.notes);
  await f.click('Message');expect(f.host.querySelector('.sheet-header h2')?.textContent).toBe('Sam');
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('Keep my existing draft');
  await f.click('Contacts');await f.click(saved.fullName);await f.click('Message');
  expect(f.host.querySelector('[data-chat-message="'+message.id+'"]')).not.toBeNull();
  expect(createEmail).not.toHaveBeenCalled();expect(f.api.createConversation).not.toHaveBeenCalled();expect(f.api.send).not.toHaveBeenCalled();
 }finally{response.resolve(Response.json({ok:false}));f.unmount();}
});
it.each(['csv','json'] as const)('opens a %s email-only contact card before drafting a Bankeiz message',async format=>{
 await (await import('../src/features/messages/MessagesPanel')).preloadMessageOrganizer();
 const {createNativeOrganizer}=await import('../src/receiz/native-organizer');
 const {createNativeMessaging}=await import('../src/receiz/native-messaging');
 const {projectMessagingDisplay}=await import('../src/receiz/messaging-retention');
 const f=fixture(),email='alex@example.test',body='Hello from Bankeiz';
 const person={id:'imported-alex',fullName:'',email,phone:'',linkedUserId:'',createdAt:message.createdAt,updatedAt:message.createdAt,interactions:[]};
 const room:ChatConversation={...conversation,kind:'group',title:email,members:[],previewMessage:null,emailChannel:{schema:'receiz.chat.email-channel.v2',ownerUserId:uid,correspondentUserId:peer.userId,correspondentEmail:email,subject:'',displayName:null}};
 const savedContacts:typeof person[]=[];
 const organizer=createNativeOrganizer({accountUid:uid,request:async(path,init)=>{
  if(path==='/api/contacts/import'){
   const input=JSON.parse(String(init?.body));expect(input.source).toBe(format);
   expect(input.contacts).toEqual([format==='csv'?expect.objectContaining({email,fullName:'',phone:''}):{email}]);
   savedContacts.push(person);return Response.json({ok:true,contacts:savedContacts});
  }
  expect(path).toBe('/api/contacts');
  return Response.json({ok:true,signedIn:true,complete:true,ownerUid:uid,projection:{ownerUid:uid,complete:true,contacts:savedContacts}});
 }});
 const writes:Array<{path:string;body:unknown}>=[];
 let retained:ReturnType<typeof projectMessagingDisplay>|undefined;
 const messaging=createNativeMessaging({accountUid:uid,onChange:value=>{retained=projectMessagingDisplay(value);},request:async(path,init)=>{
  if(init?.method==='POST')writes.push({path,body:JSON.parse(String(init.body))});
  if(path==='/api/chat/conversations')return Response.json(init?.method==='POST'?{ok:true,conversation:{id:room.id}}:{ok:true,conversations:[],capabilities:{emailConversations:true}});
  if(path===`/api/chat/conversations/${room.id}/messages`&&init?.method==='POST')return Response.json({ok:true,message:{...message,senderUserId:uid,body}});
  if(path.startsWith(`/api/chat/conversations/${room.id}/messages?`))return Response.json({ok:true,conversation:room,messages:[],hasMore:false,nextCursor:null});
  return Response.json({ok:true,calls:[],activeCall:null});
 }});
 const identity:OpenIdentity={...f.identity,knownTwinAccess:()=>false,organizer:async()=>organizer,messaging:async()=>({...messaging,twin:f.api.twin})};
 try{
  await f.render(true,identity);await f.click('Contacts');await f.click('Import contacts');
  const file=f.host.querySelector<HTMLInputElement>('[aria-label="Choose a contacts file"]')!;
  const importText=format==='csv'?'Email\n'+email:JSON.stringify([{email}]);
  Object.defineProperty(file,'files',{value:[new File([importText],'contacts.'+format,{type:format==='csv'?'text/csv':'application/json'})]});
  await act(async()=>file.dispatchEvent(new Event('change',{bubbles:true})));
  await vi.waitFor(()=>expect(f.host.textContent).toContain('Contacts imported.'));
  expect(f.host.querySelector('[aria-label="Contact details for '+email+'"]')).toBeNull();
  await f.click(email);
  expect(f.host.textContent).toContain('Edit contact');
  expect(f.host.querySelector('[aria-label="Message…"]')).toBeNull();
  expect(f.host.querySelector('a[href^="mailto:"]')).toBeNull();
  expect(writes).toEqual([]);
  await f.click('Email '+email);
  expect(f.host.querySelector('[aria-label="Message…"]')).not.toBeNull();
  expect(writes).toEqual([]);
  await f.click('Contacts');
  await f.click(email);
  expect(f.host.textContent).toContain('Edit contact');
  expect(f.host.querySelector('a[href^="mailto:"]')).toBeNull();
  await f.click('Message');
  expect(f.host.querySelector('[aria-label="Message…"]')).not.toBeNull();
  await f.input('Message…',body);
  expect(writes).toEqual([]);
  await f.submit();
  expect(writes).toEqual([
   {path:'/api/chat/conversations',body:{emailRecipient:email}},
   {path:`/api/chat/conversations/${room.id}/messages`,body:{body}},
  ]);
  expect(f.host.querySelector('[data-chat-message="'+message.id+'"]')?.textContent).toContain(body);

  const stalled=vi.fn(()=>new Promise<Response>(()=>{}));
  const reopenedOrganizer=createNativeOrganizer({accountUid:uid,retained:organizer.known(),request:stalled});
  const reopenedMessaging=createNativeMessaging({accountUid:uid,retained,request:stalled});
  await f.render(true,{...identity,organizer:async()=>reopenedOrganizer,knownOrganizerDisplay:()=>reopenedOrganizer.known(),
   knownMessagingDisplay:()=>retained??null,messaging:async()=>({...reopenedMessaging,twin:f.api.twin})});
  await f.click('Contacts');await f.click(email);
  expect(f.host.textContent).toContain('Edit contact');
  await f.click('Email '+email);
  expect(f.host.querySelector('[data-chat-message="'+message.id+'"]')?.textContent).toContain(body);
  expect(f.host.querySelector('[aria-label="Message…"]')).not.toBeNull();
  expect(stalled.mock.calls.length).toBeGreaterThan(0);
 }finally{f.unmount();}
});
it('opens the free Twin over a retained inbox without sending, billing or reloading the conversation',async()=>{
 const f=fixture(),upgradeTwin=vi.fn(),identity={...f.identity,knownTwinAccess:()=>false,upgradeTwin};
 const openTwin=()=>f.render(true,identity,undefined,undefined,undefined,undefined,undefined,undefined,undefined,true);
 try{
  await openTwin();
  expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull();
  await f.input('Ask your agent…','What is 15% of $800?');
  await f.click('Messages');
  await f.render(true,identity);
  const reads=f.api.conversations.mock.calls.length;
  await openTwin();await openTwin();
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('What is 15% of $800?');
  expect(f.api.conversations).toHaveBeenCalledTimes(reads);
  expect(f.host.querySelector('.bank-twin-upgrade')).toBeNull();
  expect(f.api.twin.ask).not.toHaveBeenCalled();expect(f.api.send).not.toHaveBeenCalled();expect(upgradeTwin).not.toHaveBeenCalled();
 }finally{f.unmount();}
});

it('shows the same Twin view for free and paid accounts, offering an upgrade only on send and preserving the draft',async()=>{
 const free=fixture(),paid=fixture(),upgrade=vi.fn();
 const identity={...free.identity,knownTwinAccess:()=>false,upgradeTwin:upgrade};
 try{
  await free.render(true,identity);await free.click('Your agent');await paid.render();
  expect(free.host.querySelector('.bank-twin-welcome')?.innerHTML).toBe(paid.host.querySelector('.bank-twin-welcome')?.innerHTML);
  expect(free.host.querySelector('.bank-message-composer')).not.toBeNull();expect(free.host.querySelector('.bank-message-composer')?.innerHTML).toBe(paid.host.querySelector('.bank-message-composer')?.innerHTML);
  expect(free.host.querySelector('.bank-twin-upgrade')).toBeNull();expect(upgrade).not.toHaveBeenCalled();
  await free.input('Ask your agent…','Automate my payment reminders');await free.submit();
  expect(free.host.querySelector('.bank-twin-access-reply')?.textContent).toContain('Know where your money stands');
  expect(free.host.querySelector('.bank-message-own')?.textContent).toBe('Automate my payment reminders');
  expect(free.host.querySelector('.bank-twin-upgrade')).toBeNull();
  await free.click('Explore Business');await vi.waitFor(()=>expect(free.host.textContent).toContain('Continue to secure payment'));
  expect(free.api.twin.ask).not.toHaveBeenCalled();expect(upgrade).not.toHaveBeenCalled();
  await free.click('Back to conversation');
  expect(free.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Automate my payment reminders');
  expect(free.host.querySelector('.bank-twin-upgrade')).toBeNull();
 }finally{free.unmount();paid.unmount();}
});
it('returns the preserved draft after verified upgrade without automatically submitting or billing a Twin request',async()=>{
 const f=fixture(),upgrade=vi.fn(async()=>({accountUid:uid,twinAccess:true})),identity={...f.identity,knownTwinAccess:()=>false,upgradeTwin:upgrade};
 try{
  await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','Schedule a meeting with Sam');await f.submit();await f.click('Explore Business');
  await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));await f.click('Continue to secure payment');
  expect(f.api.twin.ask).not.toHaveBeenCalled();expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Schedule a meeting with Sam');
  await f.submit();expect(f.api.twin.ask).toHaveBeenCalledOnce();expect(f.api.twin.ask.mock.calls[0]?.[0].message).toBe('Schedule a meeting with Sam');
 }finally{f.unmount();}
});
it('keeps the access reply and upgrade action when returning to Twin or closing and reopening messages',async()=>{
 const f=fixture(),identity={...f.identity,knownTwinAccess:()=>false};
 try{
  await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','Send a reminder tomorrow');await f.submit();
  await f.click('Messages');await f.click('Your agent');await f.render(false,identity);await f.render(true,identity);
  expect(f.host.querySelector('.bank-message-own')?.textContent).toBe('Send a reminder tomorrow');expect(f.host.querySelector('.bank-twin-access-reply')).not.toBeNull();
  await f.click('Explore Business');await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));expect(f.api.twin.ask).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('reopens an earlier access reply from existing encrypted display retention without another message or upgrade call',async()=>{
 const f=fixture(),retain=vi.fn(),identity={...f.identity,knownTwinAccess:()=>false,retainTwinAccessQuestions:retain,knownMessagingDisplay:()=>({schema:'bankeiz.messaging-display.v1' as const,accountUid:uid,inbox:[conversation],pages:[page],twinAccessQuestions:[{id:'held-question',question:'My earlier question'}]})};
 try{
  await f.render(true,identity);await f.click('Your agent');expect(f.host.querySelector('.bank-message-own')?.textContent).toBe('My earlier question');await f.click('Explore Business');await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));expect(f.api.twin.ask).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('allows the local access conversation before a public username is ready',async()=>{
 const f=fixture(),identity={...f.identity,knownTwinAccess:()=>false};f.api.twin.readiness.mockReturnValue({status:'profile-required',availability:'unchecked',requires:['public-username']});
 try{await f.render(true,identity);await f.click('Your agent');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.disabled).toBe(false);await f.input('Ask your agent…','What can you help with?');await f.submit();expect(f.host.querySelector('.bank-twin-access-reply')).not.toBeNull();expect(f.api.twin.ask).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('restores the question from the selected access reply instead of a newer question',async()=>{
 const f=fixture(),identity={...f.identity,knownTwinAccess:()=>false};
 try{
  await f.render(true,identity);await f.click('Your agent');for(const text of ['Schedule a meeting on Monday','Schedule a meeting on Tuesday']){await f.input('Ask your agent…',text);await f.submit();}
  await act(async()=>f.host.querySelector<HTMLButtonElement>('.bank-twin-access-reply button')!.click());await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));await f.click('Back to conversation');
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Schedule a meeting on Monday');
 }finally{f.unmount();}
});
it('uses verified access that finishes after returning from the upgrade, without another upsell or automatic send',async()=>{
 const f=fixture(),pending=deferred<{accountUid:string;twinAccess:boolean}>();let entitled=false;
 const upgrade=vi.fn(async()=>{const result=await pending.promise;entitled=result.twinAccess;return result;}),identity={...f.identity,knownTwinAccess:()=>entitled,upgradeTwin:upgrade};
 try{
  await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','Send an email to Sam');await f.submit();await f.click('Explore Business');await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));await f.click('Continue to secure payment');await f.click('Back to conversation');
  await act(async()=>pending.resolve({accountUid:uid,twinAccess:true}));expect(f.api.twin.ask).not.toHaveBeenCalled();await f.submit();expect(f.api.twin.ask).toHaveBeenCalledOnce();expect(upgrade).toHaveBeenCalledOnce();
 }finally{f.unmount();}
});
it('opens Twin first from held access without waiting for messaging transport',async()=>{
 const f=fixture(),pending=deferred<NativeMessaging>(),identity={...f.identity,messaging:()=>pending.promise};
 try{await f.render(true,identity);expect([...f.host.querySelectorAll('.bank-messaging-nav>button')].slice(0,2).map(button=>button.textContent)).toEqual(['Your agent','Messages']);expect(f.host.querySelector('.sheet-header h2')?.textContent).toBe('Your agent');expect(f.host.textContent).not.toMatch(/assistant/i);expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull();}finally{f.unmount();}
});
it('keeps an explicit Twin selection when an unupgraded account connection finishes',async()=>{
 const f=fixture(),pending=deferred<NativeMessaging>(),identity={...f.identity,knownTwinAccess:()=>false,messaging:()=>pending.promise};
 try{await f.render(true,identity);await f.click('Your agent');await act(async()=>pending.resolve(f.api));expect(f.host.querySelector('.sheet-header h2')?.textContent).toBe('Your agent');expect(f.host.textContent).not.toMatch(/assistant/i);expect([...f.host.querySelectorAll('.bank-messaging-nav>button')].slice(0,2).map(button=>button.textContent)).toEqual(['Messages','Your agent']);}finally{f.unmount();}
});
it('shows carried participant images in the inbox, conversation and contact choices without another profile lookup',async()=>{
 const f=fixture(),avatar='https://receiz.com/portrait.png',withImage={...conversation,members:[{...peer,avatarUrl:avatar}]};
 f.api.conversations.mockResolvedValue([withImage]);f.api.messages.mockResolvedValue({...page,conversation:withImage});
 try{await f.render();await f.click('Messages');expect(f.host.querySelector('.bank-thread-row img')?.getAttribute('src')).toBe(avatar);await f.click('Open conversation Sam');expect(f.host.querySelector('.bank-message-sender img')?.getAttribute('src')).toBe(avatar);await f.click('Back to messages');await f.click('New conversation');expect(f.host.querySelector('.bank-pick-person img')?.getAttribute('src')).toBe(avatar);expect(f.api.search).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('shows public Identity Seals for numeric and custom-name inbox accounts from the carried chat coordinates',async()=>{
 const {chatPerson}=await import('../src/receiz/native-messaging'),{projectMessagingDisplay,readMessagingDisplay}=await import('../src/receiz/messaging-retention');
 const birth={createdAt:'2026-02-25T06:44:59.650624Z'};
 const numeric=chatPerson({...peer,...birth,username:'receiz_numeric',displayName:'10,824,603',displayNameSource:'creation-pulse'})!,tash=chatPerson({...other,...birth,username:'receiz_tash',displayName:'Tash S',displayNameSource:'custom'})!;
 const rows=[{...conversation,title:'10,824,603',members:[numeric]},{...conversation,id:'55555555-5555-4555-8555-555555555555',title:'Tash S',members:[tash]}];
 const held=readMessagingDisplay(projectMessagingDisplay({accountUid:uid,inbox:rows,pages:[]})),f=fixture();f.api.conversations.mockResolvedValue(rows);
 try{
  await f.render(true,{...f.identity,knownMessagingDisplay:()=>held});await f.click('Messages');
  const portraits=[...f.host.querySelectorAll<HTMLImageElement>('.bank-thread-row .profile-avatar img')];expect(portraits).toHaveLength(2);
  expect(portraits.every(image=>image.getAttribute('src')?.startsWith('data:image/svg+xml'))).toBe(true);
  expect([...f.host.querySelectorAll('.bank-conversation-avatar')].map(avatar=>avatar.textContent)).toEqual(['','']);
  expect(f.host.querySelector('[aria-label="Open conversation 10,824,603"]')).not.toBeNull();expect(f.host.querySelector('[aria-label="Open conversation Tash S"]')).not.toBeNull();
  expect(f.api.search).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('uses the carried member portrait for a world Twin while preparing, streaming and after reply, leaving outgoing bubbles unchanged',async()=>{
 const f=fixture(),pending=deferred<ChatMessage>(),avatar='https://receiz.com/portrait.png',withImage={...conversation,members:[{...peer,avatarUrl:avatar}]};let options:MessageSendOptions|undefined;
 f.api.conversations.mockResolvedValue([withImage]);f.api.messages.mockResolvedValue({...page,conversation:withImage});f.api.knownMessages=()=>({...page,conversation:withImage});f.api.send.mockImplementation(async(_id,_body,value)=>{options=value;return pending.promise;});
 try{
  await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','Hello');await f.submit();
  const agent='world:'+peer.userId;
  await act(()=>options!.onAiStart?.({id:agent,name:'Sam’s Twin'}));
  expect(f.host.querySelector('[aria-label="Sam’s Twin is responding"] img')?.getAttribute('src')).toBe(avatar);
  await act(()=>options!.onDelta?.(agent,'A live answer'));
  expect([...f.host.querySelectorAll('.bank-message-other')].find(node=>node.textContent?.includes('A live answer'))?.querySelector('img')?.getAttribute('src')).toBe(avatar);
  await act(()=>{options!.onMessage?.({...message,id:'world-reply',senderKind:'ai',senderAiId:agent,body:'A live answer'});options!.onAiDone?.(agent);});
  expect(f.host.querySelector('[aria-label="Sam’s Twin is responding"]')).toBeNull();
  const handset=f.host.querySelector<HTMLButtonElement>('[aria-label="Call Sam’s Twin"]');
  expect(handset?.textContent).toBe('');
  expect(f.host.querySelector('[aria-label="Video call"]')).toBeTruthy();
  expect(document.querySelector('.bank-bj-dialog')).toBeNull();
  expect([...f.host.querySelectorAll('.bank-message-other')].find(node=>node.textContent?.includes('A live answer'))?.querySelector('img')?.getAttribute('src')).toBe(avatar);
  expect(f.host.querySelector('.bank-message-own img')).toBeNull();expect(f.api.search).not.toHaveBeenCalled();
  await act(()=>pending.resolve({...message,id:'own-ack',senderUserId:uid,body:'Hello'}));
 }finally{f.unmount();}
});
it('requires one explicit permission before private reads, then opens Twin without sending anything',async()=>{
 const outbound=vi.fn(()=>{throw Error('No outbound tests');});vi.stubGlobal('fetch',outbound);const f=fixture(false);
 try{await f.render();expect(f.host.textContent).toContain('Use your existing Receiz messages, groups, calls and agent through this ID. Nothing sent until you send.');expect(f.api.conversations).not.toHaveBeenCalled();expect(f.api.twin.ask).not.toHaveBeenCalled();await f.click('Enable messages');expect(f.identity.messaging).toHaveBeenLastCalledWith(true);expect(f.host.textContent).toContain('A little more room');expect(f.api.twin.ask).not.toHaveBeenCalled();expect(outbound).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('uses known thread truth immediately and keeps it through a background refresh',async()=>{
 const pending=deferred<ChatPage>(),f=fixture();f.api.messages.mockImplementation(()=>pending.promise);
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');expect(f.host.textContent).toContain('An actual fixture message');expect(f.host.textContent).not.toContain('Loading messages');await act(async()=>pending.resolve({...page,messages:[message,{...message,id:'appended',body:'A verified addition'}]}));expect(f.host.textContent).toContain('A verified addition');}finally{f.unmount();}
});
it('shows the composer and retained conversations before remote admission finishes, without an opening screen',async()=>{
 const f=fixture(),pending=deferred<NativeMessaging>();
 const identity={...f.identity,knownMessagingDisplay:()=>({schema:'bankeiz.messaging-display.v1' as const,accountUid:uid,inbox:[conversation],pages:[page]}),messaging:()=>pending.promise};
 try{await f.render(true,identity);expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull();expect(f.host.textContent).not.toContain('Opening your');await f.click('Messages');await f.click('Open conversation Sam');expect(f.host.textContent).toContain('An actual fixture message');expect(f.api.conversations).not.toHaveBeenCalled();await f.input('Message…','Draft before connection');await f.submit();expect(f.api.send).not.toHaveBeenCalled();await act(async()=>pending.resolve(f.api));expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('Draft before connection');expect(f.api.conversations).toHaveBeenCalledTimes(1);}finally{f.unmount();}
});
it('retains an uncertain send draft, refreshes to inspect, and never retries automatically',async()=>{
 const f=fixture();f.api.send.mockRejectedValue(new MessagingError('CHAT_SEND_OUTCOME_UNKNOWN',true));
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','My draft');await f.submit();expect(f.api.send).toHaveBeenCalledTimes(1);expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('My draft');expect(f.host.textContent).toContain('Check the conversation before sending again.');expect(f.api.messages.mock.calls.length).toBeGreaterThan(1);await f.click('Refresh conversation');expect(f.api.send).toHaveBeenCalledTimes(1);}finally{f.unmount();}
});
it('clears a draft only when the message was acknowledged, including a lost AI reply',async()=>{
 const f=fixture();f.api.send.mockRejectedValue(new MessagingError('CHAT_AI_RESPONSE_FAILED',true,'acknowledged-user-message'));
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','My draft');await f.submit();expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('');expect(f.host.textContent).toContain('Your message was received');expect(f.api.send).toHaveBeenCalledTimes(1);}finally{f.unmount();}
});
it('searches after debounce, aborts superseded queries and creates groups using stable user IDs',async()=>{
 vi.useFakeTimers();const f=fixture();
 try{await f.render();await f.click('Messages');await f.click('New conversation');await f.input('Find a person by name, Receiz ID, or email','sam');await act(async()=>vi.advanceTimersByTimeAsync(300));const signal=f.api.search.mock.calls[0]?.[1] as AbortSignal;await f.click('Select Sam');await f.input('Find a person by name, Receiz ID, or email','alex');expect(signal.aborted).toBe(true);await act(async()=>vi.advanceTimersByTimeAsync(300));await f.click('Select Alex');await f.input('Group name','Studio');await f.click('Start conversation');expect(f.api.createConversation).toHaveBeenCalledWith({participantUserIds:[peer.userId,other.userId],title:'Studio'});}finally{f.unmount();}
});
it('loads older history with the held cursor and starts a call only after entering call controls',async()=>{
 const f=fixture();
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Load earlier messages');expect(f.api.messages).toHaveBeenCalledWith(threadId,page.nextCursor,expect.any(AbortSignal));expect(f.api.callTransport.heldFetch.mock.calls.every(([,init])=>!init?.method||init.method==='GET')).toBe(true);await f.click('Voice call');await vi.waitFor(()=>expect(f.host.textContent).toContain('Start call'));expect(f.api.callTransport.heldFetch).toHaveBeenCalled();}finally{f.unmount();}
});
it('never overlaps refreshes, aborts hidden reads and does not poll an inactive panel',async()=>{
 vi.useFakeTimers();const f=fixture(),pending=deferred<ChatConversation[]>();f.api.conversations.mockImplementation(()=>pending.promise);
 try{await f.render();expect(f.api.conversations).toHaveBeenCalledTimes(1);const signal=f.api.conversations.mock.calls[0]?.[0] as AbortSignal;await act(async()=>vi.advanceTimersByTimeAsync(36000));expect(f.api.conversations).toHaveBeenCalledTimes(1);await f.render(false);expect(signal.aborted).toBe(true);await act(async()=>vi.advanceTimersByTimeAsync(36000));expect(f.api.conversations).toHaveBeenCalledTimes(1);await act(async()=>pending.resolve([conversation]));}finally{f.unmount();}
});
it('keeps the first inbox request alive when switching from Twin to Messages',async()=>{
 const f=fixture(),pending=deferred<ChatConversation[]>();f.api.knownConversations=()=>[];f.api.conversations.mockImplementation(()=>pending.promise);
 try{await f.render();const signal=f.api.conversations.mock.calls[0]?.[0]as AbortSignal;await f.click('Messages');expect(signal.aborted).toBe(false);await act(async()=>pending.resolve([conversation]));expect(f.host.textContent).toContain('Sam');expect(f.api.conversations).toHaveBeenCalledTimes(1);}finally{f.unmount();}
});
it('discards results and drafts from an identity replaced while its request is unresolved',async()=>{
 const f=fixture(),pending=deferred<NativeMessaging>();const stale={binding:{identityOwnerReceizId:'old-owner'},messaging:()=>pending.promise} as unknown as OpenIdentity;
 try{await f.render(true,stale);await f.render(true,f.identity);await act(async()=>pending.resolve({...f.api,knownConversations:()=>[{...conversation,title:'Foreign private title'}]}));await f.click('Messages');expect(f.host.textContent).not.toContain('Foreign private title');expect(f.host.textContent).toContain('Sam');}finally{f.unmount();}
});
it('submits the existing Twin only explicitly, discloses metering and leaves actions as proposals',async()=>{
 const f=fixture();
 try{await f.render();expect(f.host.textContent).toContain('Business');expect(f.host.textContent).toContain('usage credits');await f.click('Prepare a payment');expect(f.api.twin.ask).not.toHaveBeenCalled();await f.submit();expect(f.api.twin.ask).toHaveBeenCalledTimes(1);expect(f.api.twin.ask.mock.calls[0]?.[0]).toMatchObject({message:'Prepare a payment',requestId:expect.any(String),quoteExpiresAt:expect.any(String)});expect(f.api.twin.ask.mock.calls[0]?.[0]).not.toHaveProperty('context');expect(f.host.textContent).toContain('A generated answer');expect(f.host.textContent).toContain('Proposal');expect(f.host.querySelector('a[href="https://receiz.com/review"]')).toBeNull();}finally{f.unmount();}
});
it('recovers a failed Twin request only explicitly using its original ID, expiry and selected context',async()=>{
 const f=fixture();f.api.twin.ask.mockRejectedValueOnce(Error('network interrupted'));
 try{await f.render();await f.input('Ask your agent…','A question');await f.submit();const first=f.api.twin.ask.mock.calls[0]![0];expect(f.host.textContent).toContain('response is not confirmed');await f.submit();expect(f.api.twin.ask).toHaveBeenCalledTimes(1);await f.click('Check previous agent request');const recovered=f.api.twin.ask.mock.calls[1]![0];expect({...recovered,signal:undefined}).toEqual({...first,signal:undefined});expect(f.host.textContent).toContain('A generated answer');}finally{f.unmount();}
});
it('automatically supplies relevant held records without a context control and preserves returned Twin memory',async()=>{
 const f=fixture(),records=[{id:'one',title:'Payment to Mira',text:'Recorded fuel payment to Mira'},{id:'two',title:'Other record',text:'Unrelated domain setup'}];
 f.api.twin.ask.mockImplementationOnce(async(input)=>({requestId:input.requestId,message:'A generated answer',authority:'generated-interpretation',source:'upstream',memoryScope:'relationship',memory:[{id:'older-owner-memory',role:'assistant',body:'Existing owner Twin memory',createdAt:'2026-10-18T00:00:00Z',scope:'relationship',channel:'chat'}],sourceReferences:[],sharedContext:[],actionHandoffs:[]}));
 try{await f.render(true,f.identity,records);expect(f.host.querySelector('.bank-twin-context')).toBeNull();expect(f.host.querySelector('input[type="checkbox"]')).toBeNull();await f.input('Ask your agent…','Explain my fuel payment to Mira');await f.submit();expect(f.api.twin.ask.mock.calls[0]?.[0].context).toEqual({schema:'receiz.owner-twin.context.v1',ownerUid:uid,disclosure:'owner-approved-for-this-request',records:[records[0]]});expect(f.host.textContent).toContain('Existing owner Twin memory');}finally{f.unmount();}
});
it('streams real AI deltas and aborts the pending send when the document is hidden',async()=>{
 const f=fixture(),pending=deferred<ChatMessage>();f.api.messages.mockResolvedValue({...page,conversation:{...conversation,aiAgents:['existing-ai']}});
 f.api.send.mockImplementation(async(_id,_body,options)=>{options?.onDelta?.('existing-ai','Actual streamed delta');return pending.promise;});
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','My draft');await f.submit();expect(f.api.send.mock.calls[0]?.[2]?.stream).toBe(true);expect(f.host.textContent).toContain('Actual streamed delta');const signal=f.api.send.mock.calls[0]?.[2]?.signal;Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});await act(async()=>document.dispatchEvent(new Event('visibilitychange')));expect(signal?.aborted).toBe(true);await act(async()=>pending.resolve({...message,id:'late',body:'A late private result'}));expect(f.host.textContent).not.toContain('A late private result');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('My draft');}finally{f.unmount();}
});
it('shows an existing call in the active thread without starting media or reading other call lists',async()=>{
 const f=fixture(),media=vi.fn();Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:media}});
 const call={id:'55555555-5555-4555-8555-555555555555',conversationId:threadId,mode:'voice',status:'active',topology:'mesh',participants:[],activeParticipantCount:0};f.api.callTransport.heldFetch.mockImplementation(async()=>Response.json({ok:true,activeCall:call,call,calls:[call]}));
 try{await f.render();expect(f.api.callTransport.heldFetch).not.toHaveBeenCalled();await f.click('Messages');await f.click('Open conversation Sam');expect(f.host.textContent).toContain('Call in progress');expect(media).not.toHaveBeenCalled();await f.click('Call in progress · Open to join');expect(f.host.querySelector('[aria-label="Join call"]')).not.toBeNull();expect(media).not.toHaveBeenCalled();expect(f.api.callTransport.heldFetch.mock.calls.every(([path])=>path.includes('/'+threadId+'/calls'))).toBe(true);}finally{f.unmount();}
});
it('renders returned current Twin pairs once, matches earlier pairs by carried IDs and retains distinct repeated text',async()=>{
 const f=fixture(),original=f.api.twin.ask.getMockImplementation()!;
 const memory=(id:string,role:'user'|'assistant',body:string,persistedId?:string,transportId?:string):NativeTwinMemory=>({id,role,body,createdAt:'2026-10-19T12:00:00Z',scope:'relationship',channel:'chat',...(persistedId?{persistedId}:{}),...(transportId?{transportId}:{})});
 const historical=[memory('old-user','user','Repeated question'),memory('old-assistant','assistant','Repeated answer')];
 const firstPair=[memory('fresh-user-uuid','user','Repeated question','persisted-user','transport-user'),memory('fresh-assistant-uuid','assistant','Repeated answer','persisted-assistant','transport-assistant')];
 const count=(text:string)=>[...f.host.querySelectorAll('p,.bank-twin-exchange>.bank-message-own')].filter(element=>element.textContent===text).length;
 f.api.twin.ask.mockImplementation(async(input)=>{
  const second=input.message==='Second question';
  return {...await original(input),message:second?'Second answer':'Repeated answer',memoryScope:'relationship',memory:[...historical,...(second?[memory('persisted-user','user','Repeated question'),memory('transport-assistant','assistant','Repeated answer')]:firstPair),...(second?[memory('another-user-uuid','user',input.message),memory('another-assistant-uuid','assistant','Second answer')]:[])]};
 });
 try{
  await f.render();await f.input('Ask your agent…','Repeated question');await f.submit();
  expect(count('Repeated question')).toBe(2);expect(count('Repeated answer')).toBe(2);
  await f.input('Ask your agent…','Second question');await f.submit();
  expect(count('Repeated question')).toBe(2);expect(count('Repeated answer')).toBe(2);
  expect(count('Second question')).toBe(1);expect(count('Second answer')).toBe(1);
  expect(f.host.querySelectorAll('.bank-twin-proposal')).toHaveLength(2);
 }finally{f.unmount();}
});
it('keeps extended free conversations bounded and answers follow-ups without the host',async()=>{
 const f=fixture(),identity={...f.identity,knownTwinAccess:()=>false};
 try{
  await f.render(true,identity);await f.click('Your agent');
  const ask=async(text:string)=>{await f.input('Ask your agent…',text);await f.submit();};
  await ask('My name is Casey.');
  for(let i=1;i<=12;i++)await ask('What is 10% of $'+i+'?');
  await ask('What is my name?');
  expect([...f.host.querySelectorAll('.bank-twin-local-answer')].at(-1)?.textContent).toContain('Casey');
  for(let i=13;i<=40;i++)await ask('What is 10% of $'+i+'?');
  expect(f.host.querySelectorAll('.bank-twin-local-answer')).toHaveLength(36);
  expect(f.host.textContent).not.toContain('My name is Casey.');
  expect(f.host.querySelector('.bank-message-own')?.textContent).toBe('What is 10% of $6?');
  expect(f.api.twin.ask).not.toHaveBeenCalled();
  expect(f.api.send).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('keeps distinct local Twin exchanges when memory is disabled even if their text repeats',async()=>{
 const f=fixture();
 try{await f.render();for(let i=0;i<2;i++){await f.input('Ask your agent…','The same question');await f.submit();}expect([...f.host.querySelectorAll('.bank-twin-exchange>.bank-message-own')].filter(element=>element.textContent==='The same question')).toHaveLength(2);expect([...f.host.querySelectorAll('.bank-twin-reply>p')].filter(element=>element.textContent==='A generated answer')).toHaveLength(2);}finally{f.unmount();}
});
it('uses the host stream for ordinary DMs and appends incremental AI chunks exactly once',async()=>{
 const f=fixture(),pending=deferred<ChatMessage>();
 f.api.send.mockImplementation(async(_id,_body,options)=>{options?.onDelta?.('peer-owner-twin','H');options?.onDelta?.('peer-owner-twin','e');return pending.promise;});
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','My draft');await f.submit();expect(f.api.send.mock.calls[0]?.[2]?.stream).toBe(true);expect([...f.host.querySelectorAll('.bank-message-other>p')].some(element=>element.textContent==='He')).toBe(true);expect(f.host.textContent).not.toContain('HHe');await act(async()=>pending.resolve({...message,id:'acknowledged-dm',senderUserId:uid,body:'My draft'}));}finally{f.unmount();}
});

it('opens the existing payment review for the selected person without sending a message or executing money',async()=>{
 const f=fixture();try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Send money');expect(f.onPreparePayment).toHaveBeenCalledWith({userId:peer.userId,username:peer.username});expect(f.api.send).not.toHaveBeenCalled();expect(f.api.twin.ask).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('keeps the message composer free of any context selector',async()=>{
 const f=fixture();try{await f.render(true,f.identity,[{id:'one',title:'Money transfer · $1.00 · Oct 19',text:'Held excerpt'}]);expect(f.host.querySelector('.bank-twin-context')).toBeNull();expect(f.host.textContent).not.toMatch(/select context|add context|chosen excerpts/i);}finally{f.unmount();}
});

it('presents a structured money transfer once as a compact payment receipt',async()=>{
 const f=fixture(),payment={...message,body:'Transferred $25.00 to @sam',senderUserId:uid,walletTransfer:{kind:'chat_transfer',senderUserId:uid,recipientUserId:peer.userId,amountUsdCents:'2500',amountPhiMicro:'123456',note:'Lunch',transactionHref:'/transactions/one'}};
 f.api.messages.mockResolvedValue({...page,messages:[payment]});
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');expect(f.host.textContent).toContain('Money sent');expect(f.host.textContent).toContain('$25.00');expect(f.host.textContent).toContain('Lunch');expect(f.host.textContent).not.toContain('Transferred $25.00 to @sam');expect(f.host.querySelector('article[aria-label="Recorded money transfer"] details')?.hasAttribute('open')).toBe(false);expect(f.host.querySelector('a[href="https://receiz.com/transactions/one"]')).not.toBeNull();}finally{f.unmount();}
});

it('paints an outgoing bubble immediately, then replaces it with the exact acknowledgement before the AI stream ends',async()=>{
 const f=fixture(),pending=deferred<ChatMessage>();let options:Parameters<typeof f.api.send>[2];
 f.api.send.mockImplementation(async(_id,_body,value)=>{options=value;return pending.promise;});
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','Instant outgoing');await f.submit();expect(f.host.querySelector('.bank-message-pending')?.textContent).toContain('Instant outgoing');expect(f.host.textContent).toContain('Sending');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('');
  const sent={...message,id:'real-ack',senderUserId:uid,body:'Instant outgoing'};
  await act(async()=>options!.onMessage?.(sent));expect(f.host.querySelector('.bank-message-pending')).toBeNull();expect([...f.host.querySelectorAll('.bank-message-own>p')].filter(p=>p.textContent==='Instant outgoing')).toHaveLength(1);
  await act(async()=>{options!.onAiStart?.({id:'peer-twin',name:'Sam’s Twin'});});expect(f.host.querySelector('[aria-label="Sam’s Twin is responding"]')).not.toBeNull();
  await act(async()=>options!.onDelta?.('peer-twin','A live reply'));expect(f.host.textContent).toContain('A live reply');
  await act(async()=>{options!.onMessage?.({...message,id:'real-ai',senderKind:'ai',senderAiId:'peer-twin',body:'A live reply'});options!.onAiDone?.('peer-twin');});
  expect(f.host.querySelector('[aria-label="Sam’s Twin is responding"]')).toBeNull();
  const handset=f.host.querySelector<HTMLButtonElement>('[aria-label="Call Sam’s Twin"]');
  expect(handset).toBeNull(); // A display name alone cannot identify a public Twin.
  expect(f.host.querySelector('[aria-label="Video call"]')).toBeTruthy();
  expect(document.querySelector('.bank-bj-dialog')).toBeNull();expect([...f.host.querySelectorAll('.bank-message-other>p')].filter(p=>p.textContent==='A live reply')).toHaveLength(1);
  await act(async()=>pending.resolve(sent));expect(f.api.send).toHaveBeenCalledTimes(1);
 }finally{f.unmount();}
});
it('keeps an unacknowledged bubble visibly uncertain without inventing delivery or retrying it',async()=>{
 const f=fixture();f.api.send.mockRejectedValue(new MessagingError('CHAT_SEND_OUTCOME_UNKNOWN',true));
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','Keep this once');await f.submit();expect(f.host.querySelector('.bank-message-pending')?.textContent).toContain('Delivery not confirmed');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('Keep this once');await f.click('Refresh conversation');expect(f.api.send).toHaveBeenCalledTimes(1);}finally{f.unmount();}
});
it('shows the Twin question as a bubble as soon as it is submitted',async()=>{
 const f=fixture(),pending=deferred<NativeTwinReply>();f.api.twin.ask.mockImplementation(()=>pending.promise);
 try{await f.render();await f.input('Ask your agent…','Explain this payment');await f.submit();expect(f.host.querySelector('.bank-twin-pending .bank-message-own')?.textContent).toContain('Explain this payment');expect(f.host.querySelector('[aria-label="Your agent is responding"]')).not.toBeNull();}finally{f.unmount();}
});

it('shows only real peer typing activity and releases it on send and navigation without polling',async()=>{
 const f=fixture(),update=vi.fn(),close=vi.fn();let emit!:(ids:string[])=>void;
 f.api.typing=vi.fn((_id:string,onPeers:(ids:string[])=>void)=>{emit=onPeers;return{update,close};});
 try{await f.render();expect(f.api.typing).not.toHaveBeenCalled();await f.click('Messages');await f.click('Open conversation Sam');expect(f.api.typing).toHaveBeenCalledTimes(1);await act(async()=>emit([peer.userId]));expect(f.host.querySelector('[aria-label="Sam is typing"]')).not.toBeNull();await f.input('Message…','A private draft');expect(update).toHaveBeenLastCalledWith(true);await f.submit();expect(update).toHaveBeenLastCalledWith(false);await f.click('Back to messages');expect(close).toHaveBeenCalledTimes(1);expect(f.api.typing).toHaveBeenCalledTimes(1);}finally{f.unmount();}
});

it('ignores a closed typing subscriber after changing conversations or waking the PWA',async()=>{
 const f=fixture(),callbacks:Array<(ids:string[])=>void>=[],closed=vi.fn();f.api.typing=vi.fn((_id:string,onPeers:(ids:string[])=>void)=>{callbacks.push(onPeers);return{update:vi.fn(),close:closed};});
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await act(async()=>window.dispatchEvent(new Event('pagehide')));expect(closed).toHaveBeenCalledTimes(1);await act(async()=>window.dispatchEvent(new Event('pageshow')));expect(f.api.typing).toHaveBeenCalledTimes(2);await act(async()=>callbacks[1]([peer.userId]));await act(async()=>callbacks[0]([]));expect(f.host.querySelector('[aria-label="Sam is typing"]')).not.toBeNull();}finally{f.unmount();}
});

it('keeps one joined call while Messages closes, another conversation opens, and the floating window restores it',async()=>{
 const f=fixture(),stop=vi.fn(),track={kind:'audio',id:'held-call-audio',enabled:true,readyState:'live',stop},stream=Object.assign(new MediaStream([track as unknown as MediaStreamTrack]),{getTracks:()=>[track]});
 const media=vi.fn(async()=>stream);Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:media}});
 const second={...conversation,id:'66666666-6666-4666-8666-666666666666',title:'Alex',members:[other]};f.api.conversations.mockResolvedValue([conversation,second]);f.api.messages.mockImplementation(async(id)=>({...page,conversation:id===second.id?second:conversation}));
 const call={id:'55555555-5555-4555-8555-555555555555',conversationId:threadId,mode:'voice',status:'active',topology:'mesh',participants:[{participantKind:'user',userId:uid,leftAt:null,displayName:'You'}],activeParticipantCount:1,viewerPermissions:{canEndCall:true}};
 f.api.callTransport.heldFetch.mockImplementation(async(path)=>path.endsWith('/ice')?Response.json({ok:true,iceServers:[{urls:'stun:synthetic.invalid'}],source:'fallback'}):path.includes('/signals?')?Response.json({ok:true,signals:[],lastSignalAt:null}):Response.json({ok:true,call,calls:[call],activeCall:call}));
 const leaves=()=>f.api.callTransport.heldFetch.mock.calls.filter(([,init])=>init?.method==='DELETE');
 try{
  await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Voice call');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Join call"]')).not.toBeNull());await f.click('Join call');
  expect(media).toHaveBeenCalledOnce();const video=f.host.querySelector('video');expect(video).not.toBeNull();
  await f.render(false);expect(document.querySelector('.bank-call-minimized')).not.toBeNull();expect(document.querySelector('.bank-call video')).toBe(video);expect(stop).not.toHaveBeenCalled();expect(leaves()).toHaveLength(0);
  await act(async()=>document.querySelector<HTMLButtonElement>('[aria-label="Return to call"]')!.click());expect(f.onOpen).toHaveBeenCalledOnce();await f.render(true);expect(f.host.querySelector('.bank-call video')).toBe(video);
  await f.click('Return to conversation');await f.click('Back to messages');await f.click('Open conversation Alex');expect(stop).not.toHaveBeenCalled();expect(leaves()).toHaveLength(0);expect(f.host.querySelector('video')).toBe(video);
  await f.click('Voice call');expect(f.host.querySelector('.bank-call')?.getAttribute('aria-label')).toBe('Call with Sam');expect(f.host.querySelector('video')).toBe(video);expect(media).toHaveBeenCalledOnce();
  await f.click('Leave call');expect(stop).toHaveBeenCalledOnce();expect(leaves()).toHaveLength(1);
 }finally{f.unmount();}expect(leaves()).toHaveLength(1);
});

it('opens a profile recipient in the existing direct conversation without creating a duplicate',async()=>{
 const f=fixture();try{await f.render(true,f.identity,undefined,{id:1,person:peer});expect(f.host.querySelector('.bank-thread-title')?.textContent??f.host.textContent).toContain('Sam');expect(f.api.createConversation).not.toHaveBeenCalled();expect(document.activeElement).toBe(f.host.querySelector('[aria-label="Message…"]'));}finally{f.unmount();}
});
it('uses the explicit profile Message action to open messaging access and leave the composer ready without sending',async()=>{
 const f=fixture(false);try{await f.render(true,f.identity,undefined,{id:41,person:peer});expect(f.host.querySelector('[aria-label="Message…"]')).not.toBeNull();expect(document.activeElement).toBe(f.host.querySelector('[aria-label="Message…"]'));expect(f.api.createConversation).not.toHaveBeenCalled();expect(f.api.send).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('creates only once for a new profile Message intent and never sends a message automatically',async()=>{
 const f=fixture();f.api.knownConversations=()=>[];try{await f.render(true,f.identity,undefined,{id:2,person:other});expect(f.api.createConversation).toHaveBeenCalledExactlyOnceWith({participantUserIds:[other.userId]});expect(f.api.send).not.toHaveBeenCalled();await f.render(false,f.identity,undefined,{id:2,person:other});await f.render(true,f.identity,undefined,{id:2,person:other});expect(f.api.createConversation).toHaveBeenCalledTimes(1);}finally{f.unmount();}
});
it('links a direct chat header and sender photo/name to the Bankeiz profile using existing member data',async()=>{
 const f=fixture();try{await f.render(true,f.identity,undefined,{id:40,person:peer});const header=f.host.querySelector<HTMLAnchorElement>('.bank-chat-profile'),sender=f.host.querySelector<HTMLAnchorElement>('.bank-message-sender[href]');expect(header?.getAttribute('href')).toBe('/sam/');expect(sender?.getAttribute('href')).toBe('/sam/');expect(sender?.querySelector('.profile-avatar')).not.toBeNull();expect(f.api.search).not.toHaveBeenCalled();expect(f.api.createConversation).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('opens a compact group people list with local profile links and no member lookup',async()=>{
 const f=fixture(),group={...conversation,kind:'group' as const,title:'Friends',members:[peer,other]};f.api.knownConversations=()=>[group];f.api.conversations.mockResolvedValue([group]);f.api.messages.mockResolvedValue({...page,conversation:group});try{await f.render();await f.click('Messages');await f.click('Open conversation Friends');const before=f.api.conversations.mock.calls.length;await f.click('View group members');expect(f.host.querySelector('[aria-label="Group profiles"] a[href="/sam/"]')).not.toBeNull();expect(f.host.querySelector('[aria-label="Group profiles"] a[href="/alex/"]')).not.toBeNull();expect(f.api.conversations).toHaveBeenCalledTimes(before);expect(f.api.search).not.toHaveBeenCalled();}finally{f.unmount();}
});

it('opens the exact notification conversation without sending or creating anything',async()=>{const f=fixture();try{await f.render(true,f.identity,undefined,undefined,{recipientUserId:uid,conversationId:threadId});expect(f.host.querySelector('[aria-label="Message…"]')).not.toBeNull();expect(f.host.textContent).toContain('An actual fixture message');expect(f.api.send).not.toHaveBeenCalled();expect(f.api.createConversation).not.toHaveBeenCalled();}finally{f.unmount();}});
it('does not fetch a foreign notification thread or answer an expired call',async()=>{const f=fixture();try{await f.render(true,f.identity,undefined,undefined,{recipientUserId:peer.userId,conversationId:threadId});expect(f.host.textContent).toContain('belongs to another ID');expect(f.api.messages).not.toHaveBeenCalled();await f.render(true,f.identity,undefined,undefined,{recipientUserId:uid,conversationId:threadId,callId:other.userId,mode:'voice'});expect(f.host.querySelector('[aria-label="Message…"]')).not.toBeNull();expect(f.api.callTransport.heldFetch.mock.calls.every(([,init])=>!init?.method||init.method==='GET')).toBe(true);}finally{f.unmount();}});


it('notification lifecycle: retries an interrupted notification after foreground',async()=>{
 const f=fixture(),pending=deferred<ChatPage>(),target={recipientUserId:uid,conversationId:threadId};
 f.api.knownMessages=()=>null;
 f.api.messages.mockImplementationOnce(async(_id,_before,signal)=>{await pending.promise;if(signal?.aborted)throw new DOMException('Aborted','AbortError');return page;});
 try{await f.render(true,f.identity,undefined,undefined,target);expect(f.api.messages).toHaveBeenCalledTimes(1);
 Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});await act(async()=>document.dispatchEvent(new Event('visibilitychange')));
 await act(async()=>pending.resolve(page));Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});await act(async()=>document.dispatchEvent(new Event('visibilitychange')));
 expect(f.api.messages).toHaveBeenCalledTimes(2);expect(f.host.querySelector('[aria-label="Message…"]')).not.toBeNull();
 }finally{f.unmount();}
});
it('notification lifecycle: keeps the latest manual conversation intent while notification fetch is pending',async()=>{
 const f=fixture(),pending=deferred<ChatPage>(),target={recipientUserId:uid,conversationId:threadId},second={...conversation,id:'66666666-6666-4666-8666-666666666666',title:'Alex',members:[other]};
 f.api.knownMessages=()=>null;f.api.conversations.mockResolvedValue([conversation,second]);f.api.messages.mockImplementation(async(id)=>id===threadId?pending.promise:{...page,conversation:second});
 try{await f.render(true,f.identity,undefined,undefined,target);await f.click('Messages');await f.click('Open conversation Alex');expect(f.host.querySelector('.sheet-header h2')?.textContent).toBe('Alex');
 await act(async()=>pending.resolve(page));expect(f.host.querySelector('.sheet-header h2')?.textContent).toBe('Alex');
 }finally{f.unmount();}
});

it('notification lifecycle: does not replace a call joined while notification lookup is pending',async()=>{
 const f=fixture(),pending=deferred<Response>(),stop=vi.fn(),track={kind:'audio',id:'held-call-audio',enabled:true,readyState:'live',stop},stream=Object.assign(new MediaStream([track as unknown as MediaStreamTrack]),{getTracks:()=>[track]});
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:vi.fn(async()=>stream)}});
 const second={...conversation,id:'66666666-6666-4666-8666-666666666666',title:'Alex',members:[other]},call={id:'55555555-5555-4555-8555-555555555555',conversationId:threadId,mode:'voice',status:'active',topology:'mesh',participants:[{participantKind:'user',userId:uid,leftAt:null,displayName:'You'}],activeParticipantCount:1,viewerPermissions:{canEndCall:true}},secondCall={...call,id:'77777777-7777-4777-8777-777777777777',conversationId:second.id};
 f.api.knownMessages=((id:string)=>id===second.id?{...page,conversation:second}:page) as typeof f.api.knownMessages;f.api.conversations.mockResolvedValue([conversation,second]);
 f.api.callTransport.heldFetch.mockImplementation(async(path)=>path===('/api/chat/conversations/'+second.id+'/calls')?pending.promise:path.endsWith('/ice')?Response.json({ok:true,iceServers:[{urls:'stun:synthetic.invalid'}],source:'fallback'}):path.includes('/signals?')?Response.json({ok:true,signals:[],lastSignalAt:null}):Response.json({ok:true,call,calls:[call],activeCall:call}));
 try{
 await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Voice call');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Join call"]')).not.toBeNull());
 await f.render(true,f.identity,undefined,undefined,{recipientUserId:uid,conversationId:second.id,callId:secondCall.id,mode:'voice'});
 await f.click('Join call');expect(stop).not.toHaveBeenCalled();
 await act(async()=>pending.resolve(Response.json({ok:true,call:secondCall,calls:[secondCall],activeCall:secondCall})));expect(f.host.querySelector('.bank-call')?.getAttribute('aria-label')).toBe('Call with Sam');
 expect(stop).not.toHaveBeenCalled();
 }finally{f.unmount();}
});


it('lands Get Business directly in payment review and retains one opening question behind Back',async()=>{
 const f=fixture(false),consumed=vi.fn(),identity={...f.identity,knownTwinAccess:()=>false};
 const request={id:'business-intro-fixture'};
 try{
  await f.render(true,identity,undefined,undefined,undefined,request,consumed);
  await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));
  expect(f.host.querySelector('.sheet-header h2')?.textContent).toBe('Your agent');expect(f.host.textContent).not.toMatch(/assistant/i);
  expect(f.host.textContent).toContain('$149/month');expect(f.host.textContent).toContain('7,600 Neurons each month');
  expect(f.identity.messaging).toHaveBeenCalledWith(true);
  expect(consumed).toHaveBeenCalledExactlyOnceWith(request.id);expect(f.api.twin.ask).not.toHaveBeenCalled();
  await f.click('Back to conversation');
  expect(f.host.querySelector('.bank-message-own')?.textContent).toBe('Show me how Business can make managing my money easier.');
  await f.render(false,identity,undefined,undefined,undefined,request,consumed);
  await f.render(true,identity,undefined,undefined,undefined,request,consumed);
  expect(f.host.querySelectorAll('.bank-twin-access-reply')).toHaveLength(1);
 }finally{f.unmount();}
});
it('sends the paid Business opening request once without automatically sharing records or retrying an unknown response',async()=>{
 const f=fixture(),consumed=vi.fn(),request={id:'paid-business-intro'};
 f.api.twin.ask.mockRejectedValueOnce(Error('connection interrupted'));
 try{
  await f.render(true,f.identity,[{id:'private',title:'Private record',text:'Never selected'}],undefined,undefined,request,consumed);
  expect(f.api.twin.ask).toHaveBeenCalledOnce();expect(f.api.twin.ask.mock.calls[0]?.[0]).not.toHaveProperty('context');
  const first=f.api.twin.ask.mock.calls[0]![0];
  await f.render(false,f.identity,undefined,undefined,undefined,request,consumed);
  await f.render(true,f.identity,undefined,undefined,undefined,request,consumed);
  expect(f.api.twin.ask).toHaveBeenCalledOnce();
  await f.click('Check previous agent request');expect(f.api.twin.ask).toHaveBeenCalledTimes(2);
  expect(f.api.twin.ask.mock.calls[1]?.[0].requestId).toBe(first.requestId);
 }finally{f.unmount();}
});

it('resumes the Business opening after an earlier ordinary message finishes',async()=>{
 const f=fixture(),pending=deferred<ChatMessage>(),identity={...f.identity,knownTwinAccess:()=>false},request={id:'after-message'};
 f.api.send.mockImplementation(()=>pending.promise);
 try{
  await f.render(true,identity);await f.click('Open conversation Sam');await f.input('Message…','An earlier message');await f.submit();
  await f.render(true,identity,undefined,undefined,undefined,request);
  expect(f.host.querySelector('.bank-twin-access-reply')).toBeNull();
  await act(async()=>pending.resolve({...message,id:'ack-before-business',senderUserId:uid,body:'An earlier message'}));
  await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));
  expect(f.api.send).toHaveBeenCalledOnce();expect(f.api.twin.ask).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('paints the local Business offer while the existing messaging connection opens in parallel',async()=>{
 const f=fixture(),pending=deferred<NativeMessaging>(),consumed=vi.fn(),request={id:'before-transport'};
 const identity={...f.identity,knownTwinAccess:()=>false,messaging:()=>pending.promise};
 try{
  await f.render(true,identity,undefined,undefined,undefined,request,consumed);
  await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));
  expect(consumed).toHaveBeenCalledExactlyOnceWith(request.id);
  expect(f.api.twin.ask).not.toHaveBeenCalled();
  await act(async()=>pending.resolve(f.api));
  expect(f.host.textContent).toContain('Continue to secure payment');
  await f.click('Back to conversation');expect(f.host.querySelectorAll('.bank-twin-access-reply')).toHaveLength(1);
 }finally{f.unmount();}
});

it('explains the full Business value to an explicit automation request in customer language',async()=>{
 const f=fixture(),identity={...f.identity,knownTwinAccess:()=>false};
 try{
  await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','Automate my weekly invoices');await f.submit();
  const reply=f.host.querySelector('.bank-twin-access-reply')!;
  for(const outcome of ['Know where your money stands','Make getting paid less work','Get the money admin off your evening','Work through the next money move','Keep clients moving while you work','connected across conforming apps','$149/month'])expect(reply.textContent).toContain(outcome);
  expect(reply.textContent).toContain('same account');expect(reply.textContent).toContain('supported value stay free');
  expect(f.api.twin.ask).not.toHaveBeenCalled();
 }finally{f.unmount();}
});

it.each([false,true])('opens the promised first task after confirmed Business access, including Back/reopen=%s, without an automatic send',async(reopen)=>{
 const f=fixture(),start={title:'Get the client revision ready.',question:'Help me turn this feedback into the next campaign draft.',hint:'Bring the brief and approved feedback.'};
 const upgrade=vi.fn(async()=>({accountUid:uid,twinAccess:true})),identity={...f.identity,knownTwinAccess:()=>false,upgradeTwin:upgrade};
 try{
  await f.render(true,identity,[{id:'private',title:'Private record',text:'Never selected'}],undefined,undefined,{id:'first-task',start});
  await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));
  expect(f.host.textContent).toContain(start.title);if(reopen){await f.click('Back to conversation');await f.click('Get Business — $149/month');await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));}await f.click('Continue to secure payment');
  const draft=f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')!;expect(draft.value).toBe(start.question);expect(f.host.textContent).toContain(start.hint);expect(f.api.twin.ask).not.toHaveBeenCalled();
  await f.submit();expect(f.api.twin.ask).toHaveBeenCalledOnce();expect(f.api.twin.ask.mock.calls[0]?.[0]).toMatchObject({message:start.question});expect(f.api.twin.ask.mock.calls[0]?.[0]).not.toHaveProperty('context');expect(upgrade).toHaveBeenCalledOnce();
 }finally{f.unmount();}
});


it.each([false,true])('preserves an ordinary unsent agent draft when an explicit Business opening arrives; already paid=%s',async(paid)=>{
 const f=fixture(),start={title:'Finish the proposal.',question:'Help me finish this chosen proposal.',hint:'Bring the client brief.'};
 const upgrade=vi.fn(async()=>({accountUid:uid,twinAccess:true})),identity={...f.identity,knownTwinAccess:()=>paid,upgradeTwin:upgrade};
 try{
  await f.render(true,identity);if(!paid)await f.click('Your agent');await f.input('Ask your agent…','My custom unsent question');
  await f.render(true,identity,undefined,undefined,undefined,{id:'preserve-draft',start});
  if(!paid){await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));await f.click('Continue to secure payment');expect(f.api.twin.ask).not.toHaveBeenCalled();}
  else{await vi.waitFor(()=>expect(f.api.twin.ask).toHaveBeenCalledOnce());expect(f.api.twin.ask.mock.calls[0]?.[0].message).toBe(start.question);}
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('My custom unsent question');
 }finally{f.unmount();}
});

it('streams the actual native answer and executes the returned setup in the same open conversation',async()=>{
 const f=fixture(),pending=deferred<NativeTwinReply>();let asked:NativeTwinAsk|undefined;
 const execute=vi.fn(async()=>[{id:'native-result',tool:'business_update_profile',status:'accepted' as const,title:'Profile saved',summary:'Your changes are saved on /owner.'}]),identity={...f.identity,businessSetup:async()=>({execute,selectFiles(){},resume:vi.fn()})} as unknown as OpenIdentity;
 f.api.twin.ask.mockImplementationOnce(input=>{asked=input;input.onDelta?.('I am preparing');return pending.promise;});
 try{await f.render(true,identity);await f.input('Ask your agent…','Set my bio to My work');await f.submit();expect(asked?.businessSetup).toBe(true);expect(f.host.textContent).toContain('I am preparing');expect(execute).not.toHaveBeenCalled();await act(async()=>pending.resolve({requestId:asked!.requestId,message:'I will save your bio.',authority:'generated-interpretation',source:'upstream',memoryScope:'relationship',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],businessActions:[{tool:'business_update_profile',args:{patch:{bio:'My work'}}}]}));await vi.waitFor(()=>expect(f.host.textContent).toContain('Profile saved'));expect(execute).toHaveBeenCalledExactlyOnceWith(asked!.requestId,[{tool:'business_update_profile',args:{patch:{bio:'My work'}}}],expect.objectContaining({onProgress:expect.any(Function)}));expect(f.host.textContent).toContain('Profile saved');expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull();await f.input('Ask your agent…','What did you save?');await f.submit();expect(f.api.twin.ask.mock.calls[1]?.[0].context?.records[0].text).toContain('Your changes are saved');}finally{f.unmount();}
});

it('retrieves a relevant record beyond the first twelve without asking the owner to select it',async()=>{const f=fixture(),records=Array.from({length:20},(_,index)=>({id:'record-'+index,title:index===18?'Invoice for Mira':'Different event '+index,text:index===18?'Fuel payment for Mira':'Other service'}));try{await f.render(true,f.identity,records);await f.input('Ask your agent…','Explain the fuel payment for Mira');await f.submit();expect(f.api.twin.ask.mock.calls[0]?.[0].context?.records).toEqual([records[18]]);}finally{f.unmount();}});

it('resumes the same setup after the real popup return and monitors only confirmed DNS through to live',async()=>{const f=fixture(),popup=window;vi.spyOn(window,'open').mockReturnValue(popup);const domain={status:'waiting' as const,hostname:'example.com',summary:'Waiting',warning:null,liveUrl:null,connectionOptions:[],verificationRecords:[],steps:[],provider:'namecheap',providerResult:{status:'applied' as const,records:[]}},waiting=[{id:'domain-result',tool:'business_dns_configure',status:'waiting' as const,title:'DNS saved',summary:'Checking',domain}],resume=vi.fn(async()=>waiting),monitorDomain=vi.fn(async(_id:string,options:{onUpdate(receipts:unknown[]):void})=>options.onUpdate([{...waiting[0],status:'accepted',title:'Domain is live',summary:'Ready',domain:{...domain,status:'live',liveUrl:'https://example.com'}}])),execute=vi.fn(async()=>[{id:'domain-result',tool:'business_dns_configure',status:'connect',title:'Connect your provider',summary:'Approve access',connect:{label:'Connect Namecheap',href:'https://connect.vercel.com/authorize/fixture'}}]);const identity={...f.identity,businessSetup:async()=>({execute,resume,monitorDomain,selectFiles(){}})} as unknown as OpenIdentity;f.api.twin.ask.mockImplementationOnce(async input=>({requestId:input.requestId,message:'I can connect it.',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],businessActions:[{tool:'business_dns_configure',args:{mode:'automatic',provider:'namecheap'}}]}));try{await f.render(true,identity);await f.input('Ask your agent…','Set up example.com');await f.submit();await vi.waitFor(()=>expect(f.host.querySelector('.bank-business-receipt')?.textContent).toContain('Connect Namecheap'));await f.click('Connect Namecheap');await act(async()=>window.dispatchEvent(new MessageEvent('message',{origin:'https://foreign.test',source:popup,data:{type:'bankeiz:dns-connected'}})));expect(resume).not.toHaveBeenCalled();await act(async()=>window.dispatchEvent(new MessageEvent('message',{origin:location.origin,source:popup,data:{type:'bankeiz:dns-connected'}})));await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});expect(resume).toHaveBeenCalledOnce();expect(monitorDomain).toHaveBeenCalledOnce();expect(f.host.textContent).toContain('Domain is live');expect(f.host.querySelector('a[href="https://example.com"]')).not.toBeNull();await act(async()=>window.dispatchEvent(new MessageEvent('message',{origin:location.origin,source:popup,data:{type:'bankeiz:dns-connected'}})));expect(resume).toHaveBeenCalledOnce();expect(execute).toHaveBeenCalledOnce();}finally{f.unmount();}});

it('keeps truthful typing feedback from the first token through native setup work and clears it on completion',async()=>{const f=fixture();let finish!:()=>void;const work=new Promise<void>(resolve=>{finish=resolve;});let deliver!:()=>void;const brain=new Promise<void>(resolve=>{deliver=resolve;});f.api.twin.ask.mockImplementationOnce(async request=>{await brain;request.onDelta?.('I’ll save your profile.');return{requestId:request.requestId,message:'I’ll save your profile.',authority:'generated-interpretation',memoryScope:'none',memory:[],sourceReferences:[],source:'upstream',sharedContext:[],actionHandoffs:[],businessActions:[{tool:'business_update_profile',args:{patch:{bio:'My work'}}}]};});const identity={...f.identity,businessSetup:async()=>({execute:async()=>{await work;return[{id:'saved',tool:'business_update_profile',status:'accepted',title:'Profile saved',summary:'Your changes are saved.'}];}})} as unknown as OpenIdentity;try{await f.render(true,identity);await f.input('Ask your agent…','Save my profile');await f.submit();expect(f.host.querySelector('[aria-label="Your agent is responding"] .bank-typing-dots')).not.toBeNull();await act(async()=>deliver());expect(f.host.querySelector('[aria-label="Your agent is working"] .bank-typing-dots')).not.toBeNull();expect(f.host.querySelector('[aria-label="Your agent is working"]')?.textContent).toContain('Saving your profile');await act(async()=>finish());expect(f.host.querySelector('[aria-label="Your agent is working"]')).toBeNull();await vi.waitFor(()=>expect(f.host.textContent).toContain('Profile saved'));}finally{deliver();finish();f.unmount();}});

it('clears setup typing when hidden work fails before the conversation is reopened',async()=>{const f=fixture(),work=deferred<never>();f.api.twin.ask.mockImplementationOnce(async request=>({requestId:request.requestId,message:'Saving your profile.',authority:'generated-interpretation',memoryScope:'none',memory:[],sourceReferences:[],source:'upstream',sharedContext:[],actionHandoffs:[],businessActions:[{tool:'business_update_profile',args:{patch:{bio:'My work'}}}]}));const identity={...f.identity,businessSetup:async()=>({execute:()=>work.promise})} as unknown as OpenIdentity;try{await f.render(true,identity);await f.input('Ask your agent…','Save my bio');await f.submit();expect(f.host.querySelector('[aria-label="Your agent is working"]')).not.toBeNull();await f.render(false,identity);await act(async()=>work.reject(Error('No response')));await f.render(true,identity);expect(f.host.querySelector('[aria-label="Your agent is working"]')).toBeNull();}finally{f.unmount();}});

it.each(['background','closed'] as const)('resumes provider approval exactly once after returning from %s to the same conversation',async state=>{const f=fixture(),popup=window;vi.spyOn(window,'open').mockReturnValue(popup);const resume=vi.fn(async()=>[{id:'domain-1',tool:'business_dns_configure',status:'accepted',title:'Domain is live',summary:'Verified'}]),identity={...f.identity,businessSetup:async()=>({execute:async()=>[{id:'domain-1',tool:'business_dns_configure',status:'connect',title:'Connect',summary:'Approve access',connect:{label:'Connect Namecheap',href:'https://connect.vercel.com/authorize/fixture'}}],resume})} as unknown as OpenIdentity;f.api.twin.ask.mockImplementationOnce(async input=>({requestId:input.requestId,message:'I can connect it.',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],businessActions:[{tool:'business_dns_configure',args:{mode:'automatic',provider:'namecheap'}}]}));try{await f.render(true,identity);await f.input('Ask your agent…','Connect my domain');await f.submit();await vi.waitFor(()=>expect(f.host.querySelector('.bank-business-receipt')?.textContent).toContain('Connect Namecheap'));await f.click('Connect Namecheap');if(state==='background'){Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});await act(async()=>document.dispatchEvent(new Event('visibilitychange')));}else await f.render(false,identity);const complete=()=>window.dispatchEvent(new MessageEvent('message',{origin:location.origin,source:popup,data:{type:'bankeiz:dns-connected'}}));await act(async()=>complete());expect(resume).not.toHaveBeenCalled();if(state==='background'){Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});await act(async()=>document.dispatchEvent(new Event('visibilitychange')));}else await f.render(true,identity);await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20));});expect(resume).toHaveBeenCalledOnce();expect(f.host.textContent).toContain('Domain is live');await act(async()=>complete());expect(resume).toHaveBeenCalledOnce();}finally{f.unmount();}});

it('keeps chat and the rest of the account usable while DNS verifies in the background',async()=>{const f=fixture(),waiting={id:'domain-background',tool:'business_dns_configure',status:'waiting',title:'DNS saved',summary:'Checking',domain:{status:'waiting',hostname:'example.com',summary:'Waiting',warning:null,liveUrl:null,connectionOptions:[],verificationRecords:[],steps:[],providerResult:{status:'applied',records:[]}}};let monitor:{signal:AbortSignal;onUpdate(receipts:unknown[]):void}|undefined;const finish=deferred<void>(),monitorDomain=vi.fn(async(_id:string,options:typeof monitor)=>{monitor=options;await finish.promise;}),identity={...f.identity,businessSetup:async()=>({execute:async()=>[waiting],monitorDomain})} as unknown as OpenIdentity;f.api.twin.ask.mockImplementationOnce(async input=>({requestId:input.requestId,message:'DNS is saved.',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],businessActions:[{tool:'business_dns_configure',args:{mode:'automatic',provider:'namecheap'}}]}));try{await f.render(true,identity);await f.input('Ask your agent…','Set up my domain');await f.submit();await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20));});expect(monitor).toBeDefined();expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.disabled).toBe(false);await f.input('Ask your agent…','Now help me write my bio');await f.submit();expect(f.api.twin.ask).toHaveBeenCalledTimes(2);await f.render(false,identity);expect(monitor!.signal.aborted).toBe(false);await act(async()=>monitor!.onUpdate([{...waiting,status:'accepted',title:'Domain is live',domain:{...waiting.domain,status:'live',liveUrl:'https://example.com'}}]));await act(async()=>finish.resolve());await f.render(true,identity);await vi.waitFor(()=>expect(f.host.textContent).toContain('Domain is live'));expect(monitorDomain).toHaveBeenCalledOnce();}finally{finish.resolve();f.unmount();}});
it('retrieves money tools itself, carries actual results into the same Twin, and keeps one visible human question',async()=>{
 const f=fixture(),execute=vi.fn(async()=>({id:'money-result',tool:'money_list_commitments',status:'accepted' as const,summary:'Tracked commitments',data:{count:1,totalOutstandingUsdCents:'12500',commitments:[{id:'acme',title:'Acme project',counterparty:'Acme',amountUsdCents:'12500',outstandingUsdCents:'12500',paymentState:'unpaid'}]}})),identity={...f.identity,moneyTools:async()=>({execute,synchronize:async()=>{},clearReviewDisplay(){},markReviewDisplayed(){},checkpoint:async()=>{},recoverQuestion:async()=>null,downloadSource:async()=>new File(['exact source'],'account-proof.json')})} as OpenIdentity;
 let count=0;f.api.twin.ask.mockImplementation(async q=>({requestId:q.requestId,message:++count===1?'I am checking your commitments.':'Acme owes you $125 for the project.',authority:'generated-interpretation',source:'upstream',memoryScope:'relationship',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],moneyActions:count===1?[{tool:'money_list_commitments',args:{direction:'receivable'}}]:[]}));
 try{await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','Who owes me?');await f.submit();await vi.waitFor(()=>expect(f.host.textContent).toContain('Acme owes you $125'));
  expect(f.api.twin.ask).toHaveBeenCalledTimes(2);expect(f.api.twin.ask.mock.calls[0][0].moneyTools).toBe(true);expect(f.api.twin.ask.mock.calls[1][0].moneyContext?.results).toContain('12500');expect(f.host.querySelectorAll('.bank-message-own')).toHaveLength(1);expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.disabled).toBe(false);
  await vi.waitFor(()=>expect(f.host.querySelector('.bank-money-receipts')).not.toBeNull());
 }finally{f.unmount();}
});
it('keeps financial narration and follow-up replies in submission order while the original tool is still working',async()=>{
 const f=fixture(),tool=deferred<import('../src/receiz/money-workspace').MoneyReceipt>(),execute=vi.fn(()=>tool.promise),checkpoint=vi.fn(async()=>{});
 const identity={...f.identity,moneyTools:async()=>({execute,checkpoint,recoverQuestion:async()=>null,markReviewDisplayed(){}})} as unknown as OpenIdentity;
 f.api.twin.ask.mockImplementation(async q=>{
  const message=q.moneyContext?'Acme owes you $125.':q.message==='Who owes me?'?'I’ll check your commitments.':'Yes, we can talk while I check.';
  q.onDelta?.(message);
  return{requestId:q.requestId,message,authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],moneyActions:q.moneyTools&&!q.moneyContext?[{tool:'money_list_commitments',args:{direction:'receivable'}}]:[]};
 });
 try{
  await f.render(true,identity);await f.input('Ask your agent…','Who owes me?');await f.submit();await vi.waitFor(()=>expect(execute).toHaveBeenCalledOnce());
  expect(f.host.textContent).toContain('I’ll check your commitments.');
  await f.input('Ask your agent…','Can we talk meanwhile?');
  expect(f.host.querySelector<HTMLButtonElement>('[aria-label="Ask your agent"]')?.disabled).toBe(false);
  await f.submit();await vi.waitFor(()=>expect(f.host.textContent).toContain('Yes, we can talk while I check.'));
  await f.input('Ask your agent…','Keep this unsent draft');
  await act(async()=>tool.resolve({id:'read-commitments',tool:'money_list_commitments',status:'accepted',summary:'Tracked commitments',data:{commitments:[{id:'acme',title:'Acme project',counterparty:'Acme',outstandingUsdCents:'12500'}]}}));
  await vi.waitFor(()=>expect(f.host.textContent).toContain('Acme owes you $125.'));
  const turns=[...f.host.querySelectorAll('.bank-twin-exchange')];
  expect(turns.map(row=>row.querySelector('.bank-message-own')?.textContent)).toEqual(['Who owes me?','Can we talk meanwhile?']);
  expect(turns[0].textContent).toContain('I’ll check your commitments.');expect(turns[0].textContent).toContain('Acme owes you $125.');
  expect(turns[1].textContent).toContain('Yes, we can talk while I check.');
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Keep this unsent draft');
  expect(execute).toHaveBeenCalledOnce();expect(f.api.twin.ask.mock.calls[1][0].moneyTools).not.toBe(true);
 }finally{f.unmount();}
});
it('does not erase accepted owner-tool narration when the same turn continues with the result',async()=>{
 const f=fixture();let count=0;
 f.api.twin.ask.mockImplementation(async q=>({requestId:q.requestId,message:++count===1?'I’ll check your calendar.':'You’re meeting Sam tomorrow.',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],businessActions:count===1?[{tool:'business_read_calendar',args:{}}]:[]}));
 const identity={...f.identity,businessSetup:async()=>({execute:async()=>[{id:'calendar',tool:'business_read_calendar',status:'accepted',title:'Calendar',summary:'Sam tomorrow'}]})} as unknown as OpenIdentity;
 try{await f.render(true,identity);await f.input('Ask your agent…','Who am I meeting?');await f.submit();await vi.waitFor(()=>expect(f.host.textContent).toContain('You’re meeting Sam tomorrow.'));expect(f.host.textContent).toContain('I’ll check your calendar.');expect(f.host.querySelectorAll('.bank-message-own')).toHaveLength(1);}finally{f.unmount();}
});
it('shows completed work before offering credits on a later owner turn',async()=>{
 const f=fixture(),execute=vi.fn(async()=>[{id:'calendar',tool:'business_read_calendar',status:'accepted',title:'Calendar',summary:'Sam tomorrow'}]);
 const upgradeTwin=vi.fn();const identity={...f.identity,upgradeTwin,businessSetup:async()=>({execute})} as unknown as OpenIdentity;
 f.api.twin.ask.mockImplementationOnce(async q=>({requestId:q.requestId,message:'I’ll check your calendar.',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],businessActions:[{tool:'business_read_calendar',args:{}}]}));
 f.api.twin.ask.mockRejectedValueOnce(Error('usage_insufficient_credits')).mockRejectedValueOnce(Error('usage_insufficient_credits'));
 try{await f.render(true,identity);await f.input('Ask your agent…','Who am I meeting?');await f.submit();await vi.waitFor(()=>expect(f.host.textContent).toContain('Sam tomorrow'));
  expect(f.host.querySelector('.bank-chat-credits')).toBeNull();expect(execute).toHaveBeenCalledOnce();
  await f.input('Ask your agent…','Give me the full recap');await f.submit();expect(f.host.querySelector('.bank-chat-credits')).not.toBeNull();expect(f.host.textContent).toContain('Sam tomorrow');
  expect(execute).toHaveBeenCalledOnce();expect(upgradeTwin).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('keeps an interrupted follow-up stream visible and retries its exact request without disturbing background work',async()=>{
 const f=fixture(),tool=deferred<import('../src/receiz/money-workspace').MoneyReceipt>(),execute=vi.fn(()=>tool.promise),identity={...f.identity,moneyTools:async()=>({execute,checkpoint:async()=>{},recoverQuestion:async()=>null})} as unknown as OpenIdentity;
 let failed=false;f.api.twin.ask.mockImplementation(async q=>{
  if(q.message==='Can we talk?'&&!failed){failed=true;q.onDelta?.('Yes, I’m here');throw Error('STREAM_INTERRUPTED');}
  const message=q.message==='Can we talk?'?'Yes, I’m here for you.':q.moneyContext?'There are no tracked commitments.':'I’ll check.';
  return{requestId:q.requestId,message,authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],moneyActions:q.moneyTools&&!q.moneyContext?[{tool:'money_list_commitments',args:{}}]:[]};
 });
 try{await f.render(true,identity);await f.input('Ask your agent…','Check commitments');await f.submit();await vi.waitFor(()=>expect(execute).toHaveBeenCalledOnce());await f.input('Ask your agent…','Can we talk?');await f.submit();expect(f.host.textContent).toContain('Yes, I’m here');const first=f.api.twin.ask.mock.calls[1][0];await f.click('Retry this reply');expect(f.api.twin.ask.mock.calls[2][0].requestId).toBe(first.requestId);expect(f.host.textContent).toContain('Yes, I’m here for you.');expect(execute).toHaveBeenCalledOnce();await act(async()=>tool.resolve({id:'read',tool:'money_list_commitments',status:'accepted',summary:'No tracked commitments'}));}finally{f.unmount();}
});
it('opens a secure credit top-up from the message box and returns to the same draft and conversation',async()=>{
 const f=fixture(),result={accountUid:uid,twinAccess:true,creditsBalance:{grantRemaining:'100',purchasedRemaining:'50',totalRemaining:'150'}},balance=deferred<typeof result>();
 const upgradeTwin=vi.fn(async(input:import('../src/receiz/twin-upgrade').TwinUpgradeInput)=>{
  if(input.action==='credits-balance')return balance.promise;
  if(input.action!=='credits-quote')throw Error('UNEXPECTED_CREDIT_EFFECT');
  return{accountUid:uid,twinAccess:true,creditFunding:{quote:{schema:'receiz.usage.reserve-purchase.quote.v1' as const,ownerUserId:uid,clientOperationId:input.operationId,credits:'2500',amountUsdCents:'2500',expiresAt:new Date(Date.now()+60000).toISOString(),bankContributionUsdCents:'0',cardShortfallUsdCents:'2500',minimumCardDepositUsdCents:'50' as const,exactCardDepositAvailable:true}}};
 }),identity={...f.identity,upgradeTwin};
 try{
  f.api.twin.ask.mockRejectedValueOnce(Error('usage_insufficient_credits'));
  await f.render(true,identity);await f.click('Your agent');expect(f.host.querySelector('.bank-chat-credits')).toBeNull();await f.input('Ask your agent…','My unfinished money question');await f.submit();await f.click('Add Neurons');
  await vi.waitFor(()=>{
   expect(f.host.textContent).toContain('Add Neurons');
   expect(upgradeTwin.mock.calls.map(call=>call[0].action)).toEqual(['credits-balance']);
  });
  expect(f.host.querySelector('.bank-credits-balance')).toBeNull();
  await act(async()=>balance.resolve(result));
  await vi.waitFor(()=>{
   expect(f.host.querySelector('.bank-credits-balance strong')?.textContent).toBe('150');
   expect(upgradeTwin.mock.calls.map(call=>call[0].action)).toEqual(['credits-balance']);
   expect(f.host.querySelector<HTMLButtonElement>('.bank-twin-credits .primary-button')?.disabled).toBe(false);
  });
  await f.click('Buy Neurons');
  await vi.waitFor(()=>{
   expect(upgradeTwin.mock.calls.map(call=>call[0].action)).toEqual(['credits-balance','credits-quote']);
   expect(f.host.querySelector<HTMLButtonElement>('.bank-twin-credits .primary-button')?.disabled).toBe(false);
  });
  expect(f.host.querySelector('.bank-twin-credits [role="alert"]')).toBeNull();
  await f.click('Back to conversation');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('My unfinished money question');expect(f.api.twin.ask).toHaveBeenCalledOnce();
 }finally{f.unmount();balance.resolve(result);}
});
it('keeps the composer usable after a definitive credit refusal and offers the same in-chat top-up',async()=>{
 const f=fixture(),identity={...f.identity,upgradeTwin:vi.fn(async()=>({accountUid:uid,twinAccess:true,creditsBalance:{grantRemaining:'0',purchasedRemaining:'0',totalRemaining:'0'}}))};f.api.twin.ask.mockRejectedValueOnce(Error('usage_insufficient_credits'));
 try{await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','Explain my last payment');await f.submit();expect(f.host.textContent).toContain('Add Neurons to keep going');expect(f.host.querySelector('.bank-twin-recovery')).toBeNull();expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.disabled).toBe(false);expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Explain my last payment');await f.click('Add Neurons');await vi.waitFor(()=>expect(f.host.textContent).toContain('Add Neurons'));}finally{f.unmount();}
});
it.each(['usage_provider_budget_exhausted','usage_provider_allowance_exhausted'])('keeps a provider limit distinct from an empty account balance (%s)',async code=>{
 const f=fixture(),upgradeTwin=vi.fn(),identity={...f.identity,upgradeTwin};
 f.api.twin.ask.mockRejectedValueOnce(Error(code));
 try{await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','Finish the recap');await f.submit();
  expect(f.host.textContent).toContain('This request reached its provider limit');
  expect(f.host.querySelector('.bank-chat-credits')).toBeNull();expect(upgradeTwin).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('uses icon-only New chat and Past conversations controls and switches back to the held exact chat',async()=>{
 const f=fixture();try{await f.render();expect(f.host.querySelector('button[aria-label="New chat"]')).not.toBeNull();expect(f.host.querySelector('button[aria-label="Past conversations"]')).toBeNull();expect(f.host.querySelector('button[aria-label="New chat"]')?.textContent).toBe('');
 await f.input('Ask your agent…','Original private task');await f.submit();expect(f.api.twin.ask.mock.calls[0][0].threadKey).toBe(`api:${uid}`);await f.click('New chat');expect(f.host.textContent).not.toContain('Original private task');await f.input('Ask your agent…','Separate private task');await f.submit();const second=f.api.twin.ask.mock.calls[1][0].threadKey;expect(second).toMatch(new RegExp('^api:'+uid+':[a-f0-9-]{36}$'));
 await f.click('Past conversations');await f.click('Open conversation: Original private task');expect(f.host.textContent).toContain('Original private task');expect(f.host.textContent).not.toContain('Separate private task');await f.click('Past conversations');await f.click('Open conversation: Separate private task');expect(f.host.textContent).toContain('Separate private task');expect(f.api.twin.ask).toHaveBeenCalledTimes(2);
 }finally{f.unmount();}
});
it('cannot move an in-flight answer into a different Twin chat',async()=>{
 const f=fixture(),held=deferred<NativeTwinReply>();f.api.twin.ask.mockImplementationOnce(()=>held.promise);try{await f.render();await f.input('Ask your agent…','The original pending question');await f.submit();const newChat=f.host.querySelector<HTMLButtonElement>('button[aria-label="New chat"]');expect(newChat).not.toBeNull();expect(newChat!.disabled).toBe(true);await f.click('New chat');await act(async()=>held.resolve({requestId:f.api.twin.ask.mock.calls[0][0].requestId,message:'Exact original answer',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[]}));expect(f.host.textContent).toContain('The original pending question');expect(f.host.textContent).toContain('Exact original answer');}finally{f.unmount();}
});
it('keeps a credit-paused task in its original chat and resets visible-review acknowledgment on explicit switching',async()=>{
 const f=fixture(),legacy=`api:${uid}`,clearReviewDisplay=vi.fn(),question={message:'Original paused money task',requestId:'paused-generation-0001',threadKey:legacy,quoteExpiresAt:'2026-10-25T10:00:00.000Z',moneyTools:true,moneyPaused:'credits'as const,moneyTask:{humanRequestId:'original-human-0001',humanText:'Original paused money task',step:0,receipts:[],completed:{}}};
 const tools={execute:vi.fn(),synchronize:async()=>{},clearReviewDisplay,markReviewDisplayed:vi.fn(),checkpoint:vi.fn(async()=>{}),recoverQuestion:vi.fn(async(key?:string)=>!key||key===legacy?question:null),downloadSource:async()=>new File(['source'],'source.json')},identity={...f.identity,moneyTools:async()=>tools}as unknown as OpenIdentity;
 try{await f.render(true,identity);await vi.waitFor(()=>expect(f.host.textContent).toContain('Resume money task'));await f.click('New chat');expect(f.host.textContent).not.toContain('Resume money task');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('');await f.click('Past conversations');await f.click('Open conversation: Original paused money task');expect(f.host.textContent).toContain('Resume money task');expect(f.api.twin.ask).not.toHaveBeenCalled();expect(clearReviewDisplay).toHaveBeenCalledTimes(2);expect(tools.checkpoint).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('ignores a late history response after explicit New chat while keeping held conversations usable',async()=>{
 const f=fixture(),key=`api:${uid}:22222222-2222-4222-8222-222222222222`,older=deferred<import('../src/receiz/twin-conversations').TwinConversationPage>();
 Object.assign(f.api.twin,{conversations:{list:async()=>({threads:[{threadKey:key,title:'Earlier project',preview:'Old source',updatedAt:'2026-10-25T10:00:00Z'}],hasMore:false,nextCursor:null}),read:()=>older.promise}});
 try{await f.render();await f.input('Ask your agent…','Held current task');await f.submit();await f.click('Past conversations');await f.click('Open conversation: Earlier project');expect(f.host.textContent).toContain('Held current task');await f.click('New chat');await act(async()=>older.resolve({threadKey:key,entries:[{id:'older-message',role:'assistant',body:'Late old remote content',scope:'relationship',channel:'profile',createdAt:'2026-10-25T10:00:00Z'}],hasMore:false,nextCursor:null,sourceDigest:'a'.repeat(64)}));expect(f.host.textContent).not.toContain('Late old remote content');expect(f.host.textContent).not.toContain('Held current task');expect(f.api.twin.ask).toHaveBeenCalledOnce();}finally{f.unmount();}
});
it('replaces every private thread and displayed money review before paint for another owner with the same identity digest',async()=>{
 const f=fixture(),digest='a'.repeat(64),review={id:'old-receipt',tool:'money_review_message',status:'needs-confirmation'as const,summary:'Private old review',data:{reviewId:'old-review',username:'old-client',body:'Old owner private invoice',amountUsdCents:'12000'}},question={message:'Old owner money task',threadKey:`api:${uid}`,requestId:'old-generation-0001',quoteExpiresAt:'2026-10-25T10:00:00Z',moneyTools:true,moneyPaused:'credits'as const,moneyTask:{humanRequestId:'old-human-root-0001',humanText:'Old owner money task',step:1,receipts:[review],completed:{}}};
 const tools={execute:vi.fn(),synchronize:async()=>{},clearReviewDisplay:vi.fn(),markReviewDisplayed:vi.fn(),checkpoint:async()=>{},recoverQuestion:async()=>question,downloadSource:async()=>new File(['source'],'source.json')},identity={...f.identity,binding:{...f.identity.binding,artifactSha256:digest},moneyTools:async()=>tools}as unknown as OpenIdentity;
 try{await f.render(true,identity);await vi.waitFor(()=>expect(f.host.textContent).toContain('Old owner private invoice'));await f.click('New chat');await f.input('Ask your agent…','Old separate draft');await f.click('Past conversations');expect(f.host.textContent).toContain('Old owner money task');
 const nextUid='55555555-5555-4555-8555-555555555555',nextApi={...f.api,accountUid:nextUid},next={...f.identity,binding:{...f.identity.binding,artifactSha256:digest},messaging:async()=>nextApi}as unknown as OpenIdentity;
 await f.render(true,next);expect(f.host.textContent).not.toContain('Old owner private invoice');expect(f.host.textContent).not.toContain('Old owner money task');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('');expect(f.host.querySelector('[aria-label="Past conversations"]')).toBeNull();expect(f.host.textContent).not.toContain('Old owner money task');expect(f.host.textContent).not.toContain('Old separate draft');
 }finally{f.unmount();}
});
it('ignores old owner asynchronous conversation restore after replacing the open identity',async()=>{
 const f=fixture(),restore=deferred<import('../src/receiz/money-conversation').MoneyQuestion|null>(),tools={execute:vi.fn(),synchronize:async()=>{},clearReviewDisplay(){},markReviewDisplayed(){},checkpoint:async()=>{},recoverQuestion:()=>restore.promise,downloadSource:async()=>new File(['source'],'source.json')},identity={...f.identity,moneyTools:async()=>tools}as unknown as OpenIdentity;
 try{await f.render(true,identity);const next={...f.identity,messaging:async()=>({...f.api,accountUid:'55555555-5555-4555-8555-555555555555'})}as unknown as OpenIdentity;await f.render(true,next);await act(async()=>restore.resolve({message:'Late private old owner task',requestId:'old-generation-0001',threadKey:`api:${uid}`,quoteExpiresAt:'2026-10-25T10:00:00Z',moneyTools:true,moneyPaused:'credits'}));expect(f.host.textContent).not.toContain('Late private old owner task');expect(f.host.textContent).not.toContain('Resume money task');}finally{f.unmount();}
});
it('locks the old composer and recovery while an explicit target conversation is being opened',async()=>{
 const f=fixture(),key=`api:${uid}:22222222-2222-4222-8222-222222222222`,older=deferred<import('../src/receiz/twin-conversations').TwinConversationPage>();
 Object.assign(f.api.twin,{conversations:{list:async()=>({threads:[{threadKey:key,title:'Target conversation',preview:'Old source',updatedAt:'2026-10-25T10:00:00Z'}],hasMore:false,nextCursor:null}),read:()=>older.promise}});
 try{await f.render();await f.input('Ask your agent…','Keep this draft on the old thread');await f.click('Past conversations');await f.click('Open conversation: Target conversation');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.disabled).toBe(true);await f.submit();expect(f.api.twin.ask).not.toHaveBeenCalled();await act(async()=>older.resolve({threadKey:key,entries:[],hasMore:false,nextCursor:null,sourceDigest:'a'.repeat(64)}));expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.disabled).toBe(false);}finally{f.unmount();}
});
it('opens exact legacy base history from Past conversations even when the base key is already selected or only a placeholder was held',async()=>{
 const f=fixture(),base=`api:${uid}`,read=vi.fn(async()=>({threadKey:base,entries:[{id:'legacy-source',role:'assistant'as const,body:'Exact accepted legacy private history',scope:'relationship'as const,channel:'profile'as const,createdAt:'2026-10-25T10:00:00Z'}],hasMore:false,nextCursor:null,sourceDigest:'a'.repeat(64)}));
 Object.assign(f.api.twin,{conversations:{list:async()=>({threads:[{threadKey:base,title:'Legacy project notes',preview:'Exact accepted legacy private history',updatedAt:'2026-10-25T10:00:00Z'}],hasMore:false,nextCursor:null}),read}});
 try{await f.render();await f.click('Past conversations');await f.click('Open conversation: Legacy project notes');expect(read).toHaveBeenCalledOnce();expect(f.host.textContent).toContain('Exact accepted legacy private history');await f.click('New chat');await f.click('Past conversations');await f.click('Open conversation: Legacy project notes');expect(f.host.textContent).toContain('Exact accepted legacy private history');expect(read).toHaveBeenCalledOnce();}finally{f.unmount();}
});
it('keeps a background domain completion and its exact setup context inside the originating Twin thread',async()=>{
 const f=fixture(),waiting={id:'domain-private-thread',tool:'business_dns_configure',status:'waiting',title:'DNS saved',summary:'Checking',domain:{status:'waiting',hostname:'oldthread.example.com',summary:'Waiting',warning:null,liveUrl:null,connectionOptions:[],verificationRecords:[],steps:[],providerResult:{status:'applied',records:[]}}};let monitor:{onUpdate(receipts:unknown[]):void}|undefined;const finished=deferred<void>(),identity={...f.identity,businessSetup:async()=>({execute:async()=>[waiting],monitorDomain:async(_id:string,options:typeof monitor)=>{monitor=options;await finished.promise;}})}as unknown as OpenIdentity;
 f.api.twin.ask.mockImplementationOnce(async q=>({requestId:q.requestId,message:'DNS is saved.',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[],businessActions:[{tool:'business_dns_configure',args:{mode:'automatic'}}]}));
 try{await f.render(true,identity);await f.input('Ask your agent…','Set up the old private domain');await f.submit();await vi.waitFor(()=>expect(monitor).toBeDefined());await f.click('New chat');await act(async()=>monitor!.onUpdate([{...waiting,status:'accepted',title:'Domain is live',domain:{...waiting.domain,status:'live',liveUrl:'https://oldthread.example.com'}}]));await act(async()=>finished.resolve());await f.input('Ask your agent…','Independent new chat');await f.submit();expect(JSON.stringify(f.api.twin.ask.mock.calls[1][0].context??null)).not.toContain('oldthread.example.com');await f.click('Past conversations');await f.click('Open conversation: Set up the old private domain');expect(f.host.textContent).toContain('Domain is live');}finally{finished.resolve();f.unmount();}
});

it('shows Past conversations only with agent entitlement and actual saved history',async()=>{const f=fixture(),list=vi.fn(async()=>({threads:[],hasMore:false,nextCursor:null}));Object.assign(f.api.twin,{conversations:{list,read:vi.fn()}});try{await f.render(true,{...f.identity,knownTwinAccess:()=>false});await f.click('Your agent');expect(f.host.querySelector('[aria-label="Past conversations"]')).toBeNull();expect(list).not.toHaveBeenCalled();await f.render(true,f.identity);await vi.waitFor(()=>expect(list).toHaveBeenCalledTimes(1));expect(f.host.querySelector('[aria-label="Past conversations"]')).toBeNull();}finally{f.unmount();}});
it('uses the first needed history list for the eligible icon and reuses it when opened',async()=>{const f=fixture(),list=vi.fn(async()=>({threads:[{threadKey:`api:${uid}`,title:'Existing saved conversation',preview:'A real saved reply',updatedAt:'2026-10-26T12:00:00Z'}],hasMore:false,nextCursor:null}));Object.assign(f.api.twin,{conversations:{list,read:vi.fn()}});try{await f.render();await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Past conversations"]')).not.toBeNull());await f.click('Past conversations');expect(f.host.textContent).toContain('Existing saved conversation');expect(list).toHaveBeenCalledTimes(1);}finally{f.unmount();}});

it('only offers credit funding after an exhausted-credit response and clears it when the agent can reply',async()=>{
 const f=fixture(),upgradeTwin=vi.fn(),identity={...f.identity,upgradeTwin};
 f.api.twin.ask.mockRejectedValueOnce(Error('usage_insufficient_credits'));
 try{await f.render(true,identity);await f.click('Your agent');expect(f.host.querySelector('.bank-chat-credits')).toBeNull();expect(upgradeTwin).not.toHaveBeenCalled();
  await f.input('Ask your agent…','Keep my question');await f.submit();expect(f.host.querySelector('.bank-chat-credits')).not.toBeNull();
  await f.submit();expect(f.host.querySelector('.bank-chat-credits')).toBeNull();expect(upgradeTwin).not.toHaveBeenCalled();
 }finally{f.unmount();}
});

it('opens the actual appointment message from an invite, joins its existing conversation once, and leaves video off',async()=>{
 const f=fixture(),key='abcdefghijklmnop',messageId='55555555-5555-4555-8555-555555555555',meeting={eventId:threadId,key},url=`https://bankeiz.com/meet/${threadId}/${key}/`;
 const invitation={...message,id:messageId,walletTransfer:{kind:'bankeiz.meeting.invitation',title:'Review the plan',startAt:'2026-11-01T14:00:00Z',endAt:'2026-11-01T14:30:00Z',note:'A shared agenda',url}},invited={...page,messages:[invitation],hasMore:false,nextCursor:null};
 f.api.knownMessages=()=>invited;f.api.messages.mockResolvedValue(invited);f.api.callTransport.heldFetch.mockImplementation(async(_path,init)=>Response.json(init?.method==='POST'?{ok:true,viewerId:uid,conversationId:threadId,messageId}:{ok:true,calls:[],activeCall:null}));
 try{await f.render(true,f.identity,undefined,undefined,undefined,undefined,undefined,meeting);await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Meeting invitation"]')).not.toBeNull());expect(f.host.textContent).toContain('Review the plan');expect(f.host.querySelector('.bank-chat-meeting a')?.getAttribute('href')).toBe('/meet/'+threadId+'/'+key+'/');expect(f.host.querySelector('video')).toBeNull();await f.render(false,f.identity,undefined,undefined,undefined,undefined,undefined,meeting);await f.render(true,f.identity,undefined,undefined,undefined,undefined,undefined,meeting);expect(f.api.callTransport.heldFetch.mock.calls.filter(([,init])=>init?.method==='POST')).toHaveLength(1);
 }finally{f.unmount();}
});
it('offers an explicit invitation retry after one failed open without recreating identity or starting a call',async()=>{const f=fixture(),meeting={eventId:threadId,key:'abcdefghijklmnop'},messageId='55555555-5555-4555-8555-555555555555',invited={...page,messages:[{...message,id:messageId}],hasMore:false,nextCursor:null};f.api.knownMessages=()=>invited;f.api.messages.mockResolvedValue(invited);let attempts=0;f.api.callTransport.heldFetch.mockImplementation(async(_path,init)=>{if(init?.method==='POST'){if(++attempts===1)throw Error('temporary_network_failure');return Response.json({ok:true,viewerId:uid,conversationId:threadId,messageId});}return Response.json({ok:true,calls:[],activeCall:null});});try{await f.render(true,f.identity,undefined,undefined,undefined,undefined,undefined,meeting);await vi.waitFor(()=>expect(f.host.textContent).toContain('Retry invitation'));expect(attempts).toBe(1);await f.click('Retry invitation');await vi.waitFor(()=>expect(f.host.querySelector('[data-chat-message="'+messageId+'"]')).not.toBeNull());expect(attempts).toBe(2);}finally{f.unmount();}});
it('does not replay an abandoned email invitation after the user chooses Messages and reopens the panel',async()=>{const f=fixture(),meeting={eventId:threadId,key:'abcdefghijklmnop'},pending=deferred<Response>();let starts=0;f.api.callTransport.heldFetch.mockImplementation(async(_path,init)=>init?.method==='POST'?(starts++,pending.promise):Response.json({ok:true,calls:[],activeCall:null}));try{await f.render(true,f.identity,undefined,undefined,undefined,undefined,undefined,meeting);expect(starts).toBe(1);await f.click('Messages');await f.render(false,f.identity,undefined,undefined,undefined,undefined,undefined,meeting);await f.render(true,f.identity,undefined,undefined,undefined,undefined,undefined,meeting);expect(starts).toBe(1);}finally{pending.resolve(Response.json({ok:false}));f.unmount();}});

it('sends and continues the full owner Twin through the real retained-money validator',async()=>{
 const {createMoneyConversationRetention}=await import('../src/receiz/money-conversation-retention');
 const f=fixture();let saved:unknown=null;
 const retention=createMoneyConversationRetention({accountUid:uid,identityDigest:'a'.repeat(64),assertOpen(){},store:{read:async()=>structuredClone(saved),write:async next=>{saved=structuredClone(next);}},lock:async work=>work()});
 const execute=vi.fn(),tools={...retention,execute,synchronize:async()=>{},clearReviewDisplay(){},markReviewDisplayed(){},downloadSource:async()=>new File(['source'],'source.json')};
 const sealRecordExport=vi.fn(),proofLibrary=vi.fn();
 const identity={...f.identity,organizer:vi.fn(),twinWorkspace:vi.fn(),receizTools:vi.fn(),sealRecordExport,proofLibrary,moneyTools:async()=>tools} as unknown as OpenIdentity;
 try{
  await f.render(true,identity);await f.input('Ask your agent…','Let get some work done');await f.submit();
  await vi.waitFor(()=>expect(f.host.textContent).toContain('A generated answer'));
  expect(f.api.twin.ask).toHaveBeenCalledOnce();expect(f.api.twin.ask.mock.calls[0][0]).toMatchObject({organizerTools:true,worldTools:true,documentTools:true,receizTools:true,moneyTools:true});
  expect(f.host.textContent).not.toContain('Awaiting confirmation');expect(f.host.textContent).not.toContain('MONEY_CONVERSATION_INVALID');
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.disabled).toBe(false);
  await f.input('Ask your agent…','And what did we discuss?');await f.submit();
  await vi.waitFor(()=>expect(f.api.twin.ask).toHaveBeenCalledTimes(2));
  await vi.waitFor(async()=>expect(await retention.recoverQuestion()).toBeNull());
  expect(execute).not.toHaveBeenCalled();expect(identity.organizer).not.toHaveBeenCalled();
  expect(sealRecordExport).not.toHaveBeenCalled();expect(proofLibrary).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('auto-enables messaging only for the closed email entry after custody/adoption and opens its exact message',async()=>{
 const f=fixture(false),email=await import('../src/receiz/email-message-entry'),targetId='55555555-5555-4555-8555-555555555555',wire={ok:true as const,recipient:{userId:uid,email:'owner@example.test'},invitation:{conversationId:threadId,messageId:targetId}};
 const targetPage={...page,messages:[{...message,id:targetId}],hasMore:false,nextCursor:null};f.api.knownMessages=()=>targetPage;f.api.messages.mockResolvedValue(targetPage);
 verifiedEmailCustody.open.mockResolvedValue({dispose:vi.fn()});vi.stubGlobal('fetch',vi.fn(async input=>Response.json(String(input).endsWith('/adopt')?{...wire,adopted:true}:wire)));
 const verified=await email.openEmailMessage(),identity={...f.identity,walletReceivingAddress:()=>uid}as OpenIdentity;
 try{await f.render(true,identity,undefined,undefined,undefined,undefined,undefined,undefined,verified);await vi.waitFor(()=>expect(f.host.querySelector('[data-chat-message="'+targetId+'"]')).not.toBeNull());expect(identity.messaging).toHaveBeenCalledWith(true);expect(f.host.textContent).not.toContain('Enable messages');expect(f.api.createConversation).not.toHaveBeenCalled();expect(f.api.send).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('a caller-crafted email notification cannot approve first-device messaging access',async()=>{
 const f=fixture(false),identity={...f.identity,walletReceivingAddress:()=>uid}as OpenIdentity,forged={ok:true as const,recipient:{userId:uid,email:'owner@example.test'},invitation:{conversationId:threadId,messageId:'55555555-5555-4555-8555-555555555555'}};
 try{await f.render(true,identity,undefined,undefined,undefined,undefined,undefined,undefined,forged);expect(identity.messaging).toHaveBeenCalledWith(false);expect(identity.messaging).not.toHaveBeenCalledWith(true);expect(f.api.messages).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('a delayed email append preserves the active unsent draft and the actual client chronological merge',async()=>{
 const f=fixture(),{createNativeMessaging}=await import('../src/receiz/native-messaging');let finish!:(value:Response)=>void;
 const early={...message,id:'early',createdAt:'2026-10-19T10:00:00Z'},late={...message,id:'late',createdAt:'2026-10-19T12:00:00Z'};
 const delayed:ChatMessage={...message,id:'delayed',createdAt:'2026-10-19T11:00:00Z',senderKind:'external-email',senderUserId:null,senderAiId:null,walletTransfer:null,body:'A delayed email',transport:{fromEmail:'mail@example.test',recipientAlias:'alice@receiz.com'}};
 const client=createNativeMessaging({accountUid:uid,callTransport:f.api.callTransport,retained:{schema:'bankeiz.messaging-display.v1',accountUid:uid,inbox:[conversation],pages:[{...page,messages:[early,late]}]},request:async path=>path==='/api/chat/conversations'?Response.json({ok:true,conversations:[conversation]}):new Promise(resolve=>{finish=resolve;})});
 const identity={...f.identity,knownTwinAccess:()=>false,messaging:vi.fn(async()=>({...client,twin:f.api.twin,typing:undefined,notifications:undefined}))}as unknown as OpenIdentity;
 try{await f.render(true,identity);await f.click('Open conversation Sam');await f.input('Message…','Keep my draft');await act(async()=>finish(Response.json({ok:true,conversation,messages:[delayed],hasMore:false,nextCursor:null})));expect([...f.host.querySelectorAll('[data-chat-message]')].map(node=>node.getAttribute('data-chat-message'))).toEqual(['early','delayed','late']);expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('Keep my draft');}finally{f.unmount();}
});
it('allows a full-length external email only when the existing messaging capability permits it',async()=>{
 const f=fixture(),email='a'.repeat(64)+'@'+'b'.repeat(63)+'.'+'c'.repeat(63)+'.'+'d'.repeat(61),createEmail=vi.fn(async()=>threadId);
 expect(email).toHaveLength(254);f.api.emailConversationsAvailable=()=>true;f.api.createEmailConversation=createEmail;
 try{await f.render();await f.click('Messages');await f.click('New conversation');await f.input('Find a person by name, Receiz ID, or email',email);expect(f.host.querySelector<HTMLInputElement>('[aria-label="Find a person by name, Receiz ID, or email"]')?.maxLength).toBe(254);await f.click('Start conversation');expect(createEmail).toHaveBeenCalledWith(email);expect(f.api.createConversation).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('does not advertise or dispatch email conversation creation when the held Native capability is disabled',async()=>{
 const f=fixture(),createEmail=vi.fn(async()=>threadId);f.api.emailConversationsAvailable=()=>false;f.api.createEmailConversation=createEmail;
 try{await f.render();await f.click('Messages');await f.click('New conversation');await f.input('Find a person by name, Receiz ID, or email','someone@example.test');const start=[...f.host.querySelectorAll('button')].find(button=>button.textContent?.startsWith('Start conversation'));expect(start?.disabled).toBe(true);expect(f.host.textContent).not.toContain('Start a conversation with someone@example.test');expect(createEmail).not.toHaveBeenCalled();}finally{f.unmount();}
});
it('displays held history immediately and fetches only the exact email entry message missing from that page',async()=>{
 const f=fixture(),email=await import('../src/receiz/email-message-entry'),targetId='55555555-5555-4555-8555-555555555555',wire={ok:true as const,recipient:{userId:uid,email:'owner@example.test'},invitation:{conversationId:threadId,messageId:targetId}};
 const reading=deferred<ChatPage>();f.api.messages.mockReturnValue(reading.promise);verifiedEmailCustody.open.mockResolvedValue({dispose:vi.fn()});vi.stubGlobal('fetch',vi.fn(async input=>Response.json(String(input).endsWith('/adopt')?{...wire,adopted:true}:wire)));
 const verified=await email.openEmailMessage(),identity={...f.identity,walletReceivingAddress:()=>uid}as OpenIdentity;
 try{await f.render(true,identity,undefined,undefined,undefined,undefined,undefined,undefined,verified);expect(f.host.textContent).toContain('An actual fixture message');expect(f.api.messages).toHaveBeenCalledWith(threadId,undefined,expect.any(AbortSignal),targetId);await act(async()=>reading.resolve({...page,messages:[message,{...message,id:targetId,body:'Selected exact email'}]}));expect(f.host.querySelector('[data-chat-message="'+targetId+'"]')?.textContent).toContain('Selected exact email');expect(f.api.send).not.toHaveBeenCalled();expect(f.api.createConversation).not.toHaveBeenCalled();}finally{f.unmount();}
});

it('drafts privately from one subtle chat action without sending to the other person',async()=>{
 const f=fixture();try{await f.render();await f.click('Messages');await f.click('Open conversation '+conversation.title);await f.input('Message…','Keep my message');await f.click('Create in chat');await f.click('Create proposal');await act(async()=>{await vi.waitFor(()=>expect(f.host.textContent).toContain('Draft with your Twin'));});expect(f.api.send).not.toHaveBeenCalled();expect(f.api.twin.ask).toHaveBeenCalledOnce();await f.click('Back to chat');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('Keep my message');expect(f.host.textContent).toContain(message.body);}finally{f.unmount();}
});
it('recognizes an explicit draft request in a person chat and keeps it private for review',async()=>{
 const f=fixture();f.api.twin.ask.mockImplementation(async(input:NativeTwinAsk)=>({requestId:input.requestId,message:JSON.stringify({kind:'proposal',title:'Website',summary:'Agreed site',items:[{description:'Website',quantity:'1',unitPriceUsdCents:''}],deliverables:['Source files'],timeline:'',terms:''}),authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[]}));
 try{await f.render();await f.click('Messages');await f.click('Open conversation '+conversation.title);await f.input('Message…','Draft a proposal from this chat');await f.submit();await act(async()=>{await vi.waitFor(()=>expect(f.host.querySelector<HTMLInputElement>('[aria-label="Title"]')?.value).toBe('Website'));});expect(f.api.send).not.toHaveBeenCalled();expect(f.api.twin.ask).toHaveBeenCalledOnce();expect(f.host.textContent).toContain('Add a price');}finally{f.unmount();}
});

function workspaceHistory(f:ReturnType<typeof fixture>){const read=vi.fn(async(key:string)=>({threadKey:key,entries:[],hasMore:false,nextCursor:null,sourceDigest:'a'.repeat(64)}));Object.assign(f.api.twin,{conversations:{read,list:vi.fn(async()=>({threads:[],hasMore:false,nextCursor:null}))}});return read;}
it('opens one relationship workspace, keeps its main draft, and asks the existing Twin with only that contact context',async()=>{const f=fixture(),read=workspaceHistory(f);try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','Keep my main-thread draft');await f.click('Open relationship workspace');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull());await f.input('Ask your agent…','Explain this relationship');await f.submit();const ask=f.api.twin.ask.mock.calls.at(-1)![0];expect(ask.threadKey).toBe(`api:${uid}:${threadId}`);expect(JSON.stringify(ask.context)).toContain('An actual fixture message');expect(JSON.stringify(ask.context)).toContain(peer.userId);expect(read).toHaveBeenCalledOnce();expect(f.api.send).not.toHaveBeenCalled();await f.click('Back to main thread');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Message…"]')?.value).toBe('Keep my main-thread draft');}finally{f.unmount();}});
it('prepares a Twin reply for the named main thread and sends only on the explicit workspace Send action',async()=>{const f=fixture();workspaceHistory(f);try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull());await f.input('Ask your agent…','Write a reply');await f.submit();await f.click('Prepare reply for main thread');await vi.waitFor(()=>expect(f.host.querySelector<HTMLTextAreaElement>('[aria-label="Message to main thread"]')?.value).toBe('A generated answer'));expect(f.api.send).not.toHaveBeenCalled();await f.click('Send to Sam');expect(f.api.send).toHaveBeenCalledWith(threadId,'A generated answer',expect.anything());}finally{f.unmount();}});
it('keeps Workspace and manual work useful without Twin access, opening Business only when Twin is requested',async()=>{const f=fixture(),read=workspaceHistory(f),identity={...f.identity,knownTwinAccess:()=>false};try{await f.render(true,identity);await f.click('Open conversation Sam');await f.click('Open relationship workspace');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Message to main thread"]')).not.toBeNull());expect(f.host.querySelector('[aria-label="Create for this conversation"]')).not.toBeNull();expect(f.host.querySelector('.bank-twin-upgrade')).toBeNull();expect(read).not.toHaveBeenCalled();await f.click('Twin');await f.input('Ask your agent…','Automate project follow-ups');await f.submit();expect(f.api.twin.ask).not.toHaveBeenCalled();expect(f.host.querySelector('.bank-twin-access-reply')).not.toBeNull();expect(f.host.querySelector('.bank-twin-access-reply')?.textContent).toContain('Business');expect(f.host.textContent).toContain('Automate project follow-ups');}finally{f.unmount();}});
it('keeps relationship context apart from unrelated account records and suppresses a late private reply after another contact is selected',async()=>{const f=fixture();workspaceHistory(f);const result=deferred<NativeTwinReply>();f.api.twin.ask.mockImplementationOnce(()=>result.promise);try{await f.render(true,f.identity,[{id:'unrelated',title:'Other client',text:'Do not disclose my other client'}]);await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull());await f.input('Ask your agent…','Think through this');await f.submit();expect(JSON.stringify(f.api.twin.ask.mock.calls[0][0].context)).not.toContain('Do not disclose');await f.click('Back to main thread');await act(async()=>result.resolve({requestId:'late',message:'PRIVATE_LATE_RESULT',authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[]}));expect(f.api.send).not.toHaveBeenCalled();expect(f.host.querySelector('.bank-thread-messages')?.textContent).not.toContain('PRIVATE_LATE_RESULT');}finally{f.unmount();}});
it('returns to the general Twin after leaving a relationship and never adds unrelated account context to that relationship thread',async()=>{const f=fixture();workspaceHistory(f);try{await f.render(true,f.identity,[{id:'general',title:'General account',text:'ONLY_GENERAL_CONTEXT'}]);await f.input('Ask your agent…','General account question');await f.submit();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull());await f.input('Ask your agent…','PRIVATE_RELATIONSHIP_QUESTION');await f.submit();await f.click('Back to main thread');await f.click('Your agent');expect(f.host.textContent).not.toContain('PRIVATE_RELATIONSHIP_QUESTION');await f.input('Ask your agent…','General account followup');await f.submit();expect(f.api.twin.ask.mock.calls.at(-1)![0].threadKey).toBe(`api:${uid}`);}finally{f.unmount();}});
it('keeps free relationship questions out of account-wide Twin retention',async()=>{const f=fixture(),globalRetain=vi.fn();workspaceHistory(f);const identity={...f.identity,knownTwinAccess:()=>false,retainTwinAccessQuestions:globalRetain};try{await f.render(true,identity);await f.click('Open conversation Sam');await f.click('Open relationship workspace');await f.click('Twin');await f.input('Ask your agent…','PRIVATE_FREE_RELATIONSHIP_QUESTION');await f.submit();expect(globalRetain).not.toHaveBeenCalled();await f.click('Back to main thread');await f.click('Your agent');expect(f.host.textContent).not.toContain('PRIVATE_FREE_RELATIONSHIP_QUESTION');}finally{f.unmount();}});
it('clears only the selected relationship access intent after verified upgrade',async()=>{const f=fixture(),globalRetain=vi.fn(),retain=vi.fn(),upgradeTwin=vi.fn(async()=>({accountUid:uid,twinAccess:true}));workspaceHistory(f);Object.assign(f.api,{retainProposalDraft:retain});const identity={...f.identity,knownTwinAccess:()=>false,retainTwinAccessQuestions:globalRetain,upgradeTwin};try{await f.render(true,identity);await f.click('Open conversation Sam');await f.click('Open relationship workspace');await f.click('Twin');await f.input('Ask your agent…','Send an email about our meeting');await f.submit();await f.click('Explore Business');await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));await f.click('Continue to secure payment');expect(globalRetain).not.toHaveBeenCalled();expect(retain.mock.calls.at(-1)?.[1]).toMatchObject({relationshipTwinAccessQuestions:{ownerUid:uid,threadKey:`api:${uid}:${threadId}`,questions:[]}});expect(f.api.twin.ask).not.toHaveBeenCalled();expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Send an email about our meeting');}finally{f.unmount();}});
it('refuses credentials in a relationship Twin question before persistence or model disclosure',async()=>{const f=fixture(),retain=vi.fn();workspaceHistory(f);const identity={...f.identity,knownTwinAccess:()=>false,retainTwinAccessQuestions:retain};try{await f.render(true,identity);await f.click('Open conversation Sam');await f.click('Open relationship workspace');await f.click('Twin');await f.input('Ask your agent…','{"privateKeyPkcs8B64u":"PRIVATE_KEY"}');await f.submit();expect(f.api.twin.ask).not.toHaveBeenCalled();expect(retain).not.toHaveBeenCalled();expect(f.host.querySelector('.bank-twin-access-reply')).toBeNull();}finally{f.unmount();}});
it('keeps an existing main-thread draft when preparing a private Twin reply',async()=>{const f=fixture();workspaceHistory(f);try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.input('Message…','PRESERVE_EXISTING_DRAFT');await f.click('Open relationship workspace');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Ask your agent…"]')).not.toBeNull());await f.input('Ask your agent…','Write a reply');await f.submit();await f.click('Prepare reply for main thread');expect(f.host.querySelector<HTMLTextAreaElement>('[aria-label="Message to main thread"]')?.value).toContain('PRESERVE_EXISTING_DRAFT');expect(f.host.querySelector<HTMLTextAreaElement>('[aria-label="Message to main thread"]')?.value).toContain('A generated answer');expect(f.api.send).not.toHaveBeenCalled();}finally{f.unmount();}});
it('cancels an unfinished relationship history switch when returning to the main thread',async()=>{const f=fixture(),read=workspaceHistory(f),pending=deferred<any>();read.mockImplementationOnce(()=>pending.promise);try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await f.click('Back to main thread');await act(async()=>pending.resolve({threadKey:`api:${uid}:${threadId}`,entries:[{id:'held',role:'assistant',body:'LATE_PRIVATE_HISTORY',createdAt:message.createdAt,scope:'relationship',channel:'profile'}],hasMore:false,nextCursor:null,sourceDigest:'a'.repeat(64)}));await f.click('Your agent');expect(f.host.textContent).not.toContain('LATE_PRIVATE_HISTORY');await f.input('Ask your agent…','General question after return');await f.submit();expect(f.api.twin.ask.mock.calls.at(-1)![0].threadKey).toBe(`api:${uid}`);}finally{f.unmount();}});
it('reads prior relationship memory after Twin access becomes available instead of treating a free empty view as hydrated',async()=>{const f=fixture(),read=workspaceHistory(f);let entitled=false;const identity={...f.identity,knownTwinAccess:()=>entitled};try{await f.render(true,identity);await f.click('Open conversation Sam');await f.click('Open relationship workspace');expect(read).not.toHaveBeenCalled();entitled=true;await f.render(true,identity);await vi.waitFor(()=>expect(read).toHaveBeenCalledOnce());expect(read.mock.calls[0][0]).toBe(`api:${uid}:${threadId}`);}finally{f.unmount();}});
it('reopens a held relationship workspace without another Twin-history or model request',async()=>{const f=fixture(),read=workspaceHistory(f);try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await vi.waitFor(()=>expect(read).toHaveBeenCalledOnce());await f.click('Back to main thread');await f.click('Open relationship workspace');expect(read).toHaveBeenCalledOnce();expect(f.api.twin.ask).not.toHaveBeenCalled();expect(f.host.textContent).toContain('Relationship workspace');}finally{f.unmount();}});
it('prefills proposals from the exact held contact without requiring Twin access',async()=>{const f=fixture();workspaceHistory(f);const identity={...f.identity,knownTwinAccess:()=>false,knownProfile:()=>({userId:uid,displayName:'My Studio',username:'my_studio'}),knownOrganizerDisplay:()=>({accountUid:uid,contacts:[{id:'contact-sam',linkedUserId:peer.userId,fullName:'Sam Rivera',company:'Rivera Studio',email:'sam@example.test',location:'Boston'}]})} as unknown as OpenIdentity;try{await f.render(true,identity);await f.click('Open conversation Sam');await f.click('Open relationship workspace');await act(async()=>f.host.querySelector<HTMLButtonElement>('[aria-label="Create for this conversation"] button')!.click());await f.click('Create invoice');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Recipient name"]')).not.toBeNull());expect(f.host.querySelector<HTMLInputElement>('[aria-label="Recipient name"]')?.value).toBe('Sam Rivera');expect(f.host.querySelector<HTMLTextAreaElement>('[aria-label="Recipient details"]')?.value).toContain('Rivera Studio');expect(f.api.twin.ask).not.toHaveBeenCalled();expect(f.api.send).not.toHaveBeenCalled();}finally{f.unmount();}});

it('places Twin last for free relationship workspaces and first for entitled accounts',async()=>{
 for(const entitled of [false,true]){const f=fixture();workspaceHistory(f);const identity={...f.identity,knownTwinAccess:()=>entitled};try{await f.render(true,identity);if(entitled)await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');expect([...f.host.querySelectorAll('.bank-relationship-header nav button')].map(button=>button.textContent)).toEqual(entitled?['Twin','Work','Context']:['Work','Context','Twin']);}finally{f.unmount();}}
});
it('paints the selected relationship immediately during recovery and preserves the live composer when history arrives',async()=>{
 const f=fixture(),read=workspaceHistory(f),pending=deferred<any>();read.mockImplementationOnce(()=>pending.promise);
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');const input=f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]');expect(input).not.toBeNull();expect(input?.closest('[hidden]')).toBeNull();expect(input?.disabled).toBe(false);expect(f.host.textContent).not.toContain('Reading earlier messages');expect(f.host.textContent).not.toContain('Opening this private');expect(f.host.querySelector('.bank-twin-mark')?.classList.contains('is-reading')).toBe(true);await f.input('Ask your agent…','Keep this draft while reading history');await f.submit();expect(f.api.twin.ask).not.toHaveBeenCalled();await act(async()=>pending.resolve({threadKey:`api:${uid}:${threadId}`,entries:[{id:'earlier-private',role:'assistant',body:'Exact earlier relationship history',scope:'relationship',channel:'profile',createdAt:message.createdAt}],hasMore:false,nextCursor:null,sourceDigest:'a'.repeat(64)}));expect(f.host.querySelector('[aria-label="Ask your agent…"]')).toBe(input);expect(input?.value).toBe('Keep this draft while reading history');expect(f.host.textContent).toContain('Exact earlier relationship history');expect(f.api.send).not.toHaveBeenCalled();}finally{f.unmount();}
});

it('keeps an unresolved relationship recovery from submitting a new request while leaving its draft editable',async()=>{
 const f=fixture(),read=workspaceHistory(f);read.mockRejectedValueOnce(Error('offline'));
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await vi.waitFor(()=>expect(f.host.textContent).toContain('Retry saved conversation'));await f.input('Ask your agent…','Keep this until recovery');await f.submit();expect(f.api.twin.ask).not.toHaveBeenCalled();await f.click('Retry saved conversation');await f.submit();expect(f.api.twin.ask).toHaveBeenCalledOnce();expect(f.api.twin.ask.mock.calls[0][0].message).toBe('Keep this until recovery');}finally{f.unmount();}
});

it('keeps a typed document command until relationship recovery finishes before routing or billing it',async()=>{
 const f=fixture(),read=workspaceHistory(f),pending=deferred<any>();read.mockImplementationOnce(()=>pending.promise);
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await f.input('Ask your agent…','Draft a document for this project');await f.submit();expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Draft a document for this project');expect(f.host.querySelector('[aria-label="Document title"]')).toBeNull();expect(f.api.twin.ask).not.toHaveBeenCalled();}finally{f.unmount();}
});

it.each(['history','money'] as const)('keeps manual document work editable while %s recovery blocks metered Twin generation',async recovery=>{
 const f=fixture(),read=workspaceHistory(f),pending=deferred<any>();
 if(recovery==='history')read.mockImplementationOnce(()=>pending.promise);
 Object.assign(f.api,{saveOwnerDocumentWork:vi.fn(async()=>{})});
 const identity={...f.identity,binding:{...f.identity.binding,artifactOwnerReceizId:'owner'},...(recovery==='money'?{moneyTools:async()=>({clearReviewDisplay(){},recoverQuestion:(key?:string)=>key?pending.promise:Promise.resolve(null)})}:{})} as unknown as OpenIdentity;
 f.api.twin.ask.mockImplementation(async(input:NativeTwinAsk)=>({requestId:input.requestId,message:JSON.stringify({kind:'document',title:'Reviewed project plan',summary:'The selected relationship work.',sections:[{heading:'Next step',body:'Review the agreed project.'}],tables:[]}),authority:'generated-interpretation',source:'upstream',memoryScope:'none',memory:[],sourceReferences:[],sharedContext:[],actionHandoffs:[]}));
 try{
  await f.render(true,identity);await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await f.click('Create in chat');await f.click('Create document');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Document title"]')).not.toBeNull());
  const generate=[...f.host.querySelectorAll('button')].find(button=>button.textContent==='Draft with your Twin')!;expect(generate.disabled).toBe(true);await f.click('Draft with your Twin');expect(f.api.twin.ask).not.toHaveBeenCalled();expect(f.host.querySelector('.bank-twin-upgrade')).toBeNull();
  await f.input('Document title','Keep this manual work');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Document title"]')?.disabled).toBe(false);
  await act(async()=>pending.resolve(recovery==='money'?null:{threadKey:`api:${uid}:${threadId}`,entries:[],hasMore:false,nextCursor:null,sourceDigest:'a'.repeat(64)}));await vi.waitFor(()=>expect(generate.disabled).toBe(false));expect(f.host.querySelector<HTMLInputElement>('[aria-label="Document title"]')?.value).toBe('Keep this manual work');expect(f.api.twin.ask).not.toHaveBeenCalled();
  await f.click('Draft with your Twin');await vi.waitFor(()=>expect(f.api.twin.ask).toHaveBeenCalledOnce());expect(f.api.twin.ask.mock.calls[0][0].threadKey).toBe(`api:${uid}:${threadId}`);
 }finally{f.unmount();}
});

it('keeps a manually opened relationship proposal editable without metered drafting during recovery',async()=>{
 const f=fixture(),read=workspaceHistory(f),pending=deferred<any>();read.mockImplementationOnce(()=>pending.promise);
 try{await f.render();await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await f.click('Work');await act(async()=>f.host.querySelector<HTMLButtonElement>('[aria-label="Create for this conversation"] button')!.click());await f.click('Create proposal');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Title"]')).not.toBeNull());const generate=[...f.host.querySelectorAll('button')].find(button=>button.textContent==='Draft with your Twin')!;expect(generate.disabled).toBe(true);await f.click('Draft with your Twin');expect(f.api.twin.ask).not.toHaveBeenCalled();await f.input('Title','Keep the manual proposal');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Title"]')?.value).toBe('Keep the manual proposal');}finally{f.unmount();}
});

it('keeps document generation blocked when money recovery restores an unconfirmed request',async()=>{
 const f=fixture();workspaceHistory(f);const pending=deferred<any>();Object.assign(f.api,{saveOwnerDocumentWork:vi.fn(async()=>{})});
 const identity={...f.identity,binding:{...f.identity.binding,artifactOwnerReceizId:'owner'},moneyTools:async()=>({clearReviewDisplay(){},recoverQuestion:(key?:string)=>key?pending.promise:Promise.resolve(null)})} as unknown as OpenIdentity;
 try{await f.render(true,identity);await f.click('Messages');await f.click('Open conversation Sam');await f.click('Open relationship workspace');await f.click('Create in chat');await f.click('Create document');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Document title"]')).not.toBeNull());await act(async()=>pending.resolve({message:'Existing unresolved money question',requestId:'prior-request-0001',threadKey:`api:${uid}:${threadId}`,quoteExpiresAt:'2026-10-25T10:00:00.000Z',moneyTools:true}));await vi.waitFor(()=>expect(f.host.textContent).toContain('The previous agent response is not confirmed.'));const generate=[...f.host.querySelectorAll('button')].find(button=>button.textContent==='Draft with your Twin')!;expect(generate.disabled).toBe(true);await f.click('Draft with your Twin');expect(f.api.twin.ask).not.toHaveBeenCalled();await f.input('Document title','Keep manual work beside the unresolved request');expect(f.host.querySelector<HTMLInputElement>('[aria-label="Document title"]')?.disabled).toBe(false);}finally{f.unmount();}
});

it('offers the same in-message and header appointment review in an email-first group without a linked account',async()=>{
 vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-11-15T16:00:00Z'));
 await (await import('../src/features/messages/MessagesPanel')).preloadMessageOrganizer();
 const f=fixture(),email='maya@example.test',incoming:ChatMessage={...message,senderKind:'external-email',senderUserId:null,senderAiId:null,walletTransfer:null,body:'Could we meet tomorrow at 3pm?',createdAt:'2026-11-15T15:00:00Z',transport:{fromEmail:email,recipientAlias:'owner@receiz.com'}},thread:ChatConversation={...conversation,kind:'group',title:'Maya',members:[],emailChannel:{schema:'receiz.chat.email-channel.v2',ownerUserId:uid,correspondentEmail:email,displayName:'Maya',subject:'Appointment'},previewMessage:incoming},mailPage={...page,conversation:thread,messages:[incoming]};
 f.api.knownConversations=()=>[thread];f.api.knownMessages=()=>mailPage;f.api.conversations.mockResolvedValue([thread]);f.api.messages.mockResolvedValue(mailPage);
 const request=vi.fn(async()=>{throw Error('No calendar command before confirmation');}),{createNativeOrganizer}=await import('../src/receiz/native-organizer'),organizer=createNativeOrganizer({accountUid:uid,request}),identity={...f.identity,knownTwinAccess:()=>false,knownOrganizer:()=>organizer,organizer:async()=>organizer};
 try{await f.render(true,identity);await f.click('Open conversation Maya');await f.click('Review appointment from message');expect(f.host.querySelector<HTMLInputElement>('.bank-message-appointment [name="attendees"]')?.value).toBe(email);expect(f.host.querySelector<HTMLInputElement>('.bank-message-appointment [name="date"]')?.value).toBe('2026-11-16');await f.click('Schedule appointment');await vi.waitFor(()=>expect(f.host.querySelector('[aria-label="Appointment title"]')).not.toBeNull());expect(f.host.querySelector<HTMLInputElement>('.organizer-form [name="attendees"]')?.value).toBe(email);expect(f.host.textContent).toContain('With Maya');expect(request).not.toHaveBeenCalled();expect(f.api.send).not.toHaveBeenCalled();await f.click('Return to conversation');await f.click('Open relationship workspace');await f.click('Appointment');expect(f.host.querySelector<HTMLInputElement>('.organizer-form [name="attendees"]')?.value).toBe(email);expect(request).not.toHaveBeenCalled();}finally{f.unmount();}
});

it('cold reopens the selected and previously viewed Twin conversations while transport is stalled',async()=>{
 const {openMessagingRetention}=await import('../src/receiz/messaging-retention');
 const storage:{value:unknown}={value:null};
 const makeRetention=()=>openMessagingRetention({load:async()=>storage.value,save:async value=>{storage.value=JSON.parse(JSON.stringify(value));},isOpen:()=>true});
 const retention=await makeRetention();
 retention.capture({accountUid:uid,inbox:[],pages:[],twinAccess:true});
 const key='api:'+uid,otherKey=key+':'+threadId,body='First saved paragraph.\n\nLast saved paragraph.';
 const entries=[{id:'saved-reply',role:'assistant' as const,body,createdAt:message.createdAt,channel:'profile' as const,scope:'session' as const}];
 const threads=[{threadKey:key,title:'Earlier Twin chat',entries,hasMore:false,nextCursor:null},{threadKey:otherKey,title:'Selected Twin chat',entries:[{...entries[0],id:'latest',body:'Selected transcript appears immediately.'}],hasMore:false,nextCursor:null}];
 retention.retainTwinHistory(uid,{selectedThreadKey:otherKey,threads,directory:threads.map(row=>({threadKey:row.threadKey,title:row.title,preview:row.entries[0].body,updatedAt:message.createdAt}))});
 await retention.flush();
 const reopened=await makeRetention();
 const f=fixture(),connection=deferred<NativeMessaging>();
 try {
  await f.render(true,{...f.identity,messaging:()=>connection.promise,knownMessagingDisplay:reopened.known});
  expect(f.host.textContent).toContain('Selected transcript appears immediately.');
  expect(f.host.textContent).not.toContain(body);
  await f.click('Past conversations');
  await f.click('Open conversation: Earlier Twin chat');
  expect(f.host.textContent).toContain(body);
  expect(f.host.textContent).not.toContain('Selected transcript appears immediately.');
  expect(f.api.twin.ask).not.toHaveBeenCalled();
 }finally{f.unmount();}
});

it('retains a completed Twin answer with its streamed paragraphs and skips duplicate history reads',async()=>{
 const {openMessagingRetention}=await import('../src/receiz/messaging-retention');
 let saved:unknown=null;
 const save=vi.fn(async(value:unknown)=>{saved=JSON.parse(JSON.stringify(value));});
 const open=()=>openMessagingRetention({load:async()=>saved,save,isOpen:()=>true});
 const retention=await open(),f=fixture(),reopened=fixture(),key='api:'+uid;
 const retain=vi.fn(retention.retainTwinHistory);
 const body='First paragraph.\n\nSecond paragraph.';
 const done=deferred<void>();
 const reads=vi.fn(async()=>({threadKey:key,entries:[],hasMore:false,nextCursor:null,sourceDigest:'0'.repeat(64)}));
 const list=vi.fn(async()=>({threads:[{threadKey:key,title:'Keep the paragraphs',preview:body,updatedAt:message.createdAt}],hasMore:false,nextCursor:null}));
 f.api.twin.ask.mockImplementationOnce(async input=>{
  input.onDelta?.('First paragraph.');
  await done.promise;
  input.onDelta?.('\n\nSecond paragraph.');
  const flat='First paragraph. Second paragraph.';
  return{requestId:input.requestId,message:flat,authority:'generated-interpretation',source:'upstream',memoryScope:'session',memory:[
   {id:'user',role:'user',body:input.message,createdAt:message.createdAt,scope:'session',channel:'profile'},
   {id:'agent',role:'assistant',body:flat,createdAt:message.createdAt,scope:'session',channel:'profile'},
  ],sourceReferences:[],sharedContext:[],actionHandoffs:[]};
 });
 try{
  await f.render(true,{...f.identity,retainTwinHistory:retain});
  await f.input('Ask your agent…','Keep the paragraphs');await f.submit();
  expect(f.host.textContent).toContain('First paragraph.');
  expect(retain).not.toHaveBeenCalled();
  await act(async()=>done.resolve());
  await retention.flush();
  expect(retention.known()?.twinHistory?.threads[0]?.entries.at(-1)?.body).toBe(body);
  const next=await open();
  Object.assign(reopened.api.twin,{conversations:{list,read:reads}});
  await reopened.render(true,{...reopened.identity,knownMessagingDisplay:next.known});
  expect(reopened.host.textContent).toContain(body);
  expect(list).toHaveBeenCalledOnce();
  expect(reads).not.toHaveBeenCalled();
 }finally{done.resolve();f.unmount();reopened.unmount();}
});

it('returns from a confirmed embedded Business payment to the same Twin with its draft and can send immediately',async()=>{
 const {requestTwinUpgrade}=await import('../src/receiz/twin-upgrade');
 const f=fixture(),checkoutId='cs_test_original_upgrade',proof={keyId:'fixture',signatureB64Url:'fixture'};
 let business=false,created=0,verified=0;
 const fetcher=vi.fn<typeof fetch>(async(resource,init)=>{
  expect(String(resource)).toBe('/api/bank/native/twin-upgrade');
  const body=JSON.parse(String(init?.body));
  expect(body.accountUid).toBe(uid);
  expect(JSON.parse(body.continuation)).toEqual(proof);
  if(body.action==='checkout'){
   created++;
   return Response.json({ok:true,accountUid:uid,twinAccess:false,checkout:{sessionId:checkoutId,clientSecret:checkoutId+'_secret_fixture',interval:'month'}});
  }
  expect(body).toMatchObject({action:'status',sessionId:checkoutId});
  verified++;
  business=verified===2;
  return Response.json({ok:true,accountUid:uid,twinAccess:business});
 });
 vi.stubGlobal('fetch',fetcher);
 const identity={...f.identity,knownTwinAccess:()=>business,upgradeTwin:(input:import('../src/receiz/twin-upgrade').TwinUpgradeInput)=>requestTwinUpgrade(uid,proof,input)};
 try{
  await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','Automate my monthly follow-up');await f.submit();await f.click('Explore Business');
  await f.click('Continue to secure payment');
  expect(f.host.querySelector('iframe[title="Secure account upgrade"]')).not.toBeNull();
  await f.click('Check upgrade status');expect(f.host.querySelector('iframe[title="Secure account upgrade"]')).not.toBeNull();
  await f.click('Check upgrade status');
  expect(f.host.querySelector('iframe')).toBeNull();
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Automate my monthly follow-up');
  expect(f.api.twin.ask).not.toHaveBeenCalled();
  await f.submit();
  expect(f.host.textContent).toContain('A generated answer');
  expect(f.api.twin.ask).toHaveBeenCalledOnce();
  expect([created,verified]).toEqual([1,2]);
 }finally{f.unmount();}
});

it('keeps the owner handset hidden for a username alone',async()=>{
 const f=fixture();
 try{
  await f.render(true,{...f.identity,confirmedAccountUsername:()=>'owner'});
  expect(f.host.querySelector('[aria-label="Call your Twin"]')).toBeNull();
  expect(document.querySelector('.bank-bj-dialog')).toBeNull();
  expect(f.api.twin.ask).not.toHaveBeenCalled();
 }finally{f.unmount();}
});

it('answers on device before transport resolves, keeps follow-ups and never asks for a paid turn',async()=>{
 const f=fixture(),connection=deferred<NativeMessaging>(),retain=vi.fn(),upgradeTwin=vi.fn();
 const identity={...f.identity,knownTwinAccess:()=>false,walletReceivingAddress:()=>uid,
   retainTwinAccessQuestions:retain,upgradeTwin,messaging:()=>connection.promise};
 try{
  await f.render(true,identity);
  for(const q of ['Hello','Remember that Tuesday is rehearsal','What did I tell you?']){
   await f.input('Ask your agent…',q);
   expect(f.host.querySelector<HTMLButtonElement>('.bank-message-composer button[type=submit]')?.disabled).toBe(false);
   await f.submit();
  }
  expect(f.host.querySelectorAll('.bank-twin-local-answer')[2]?.textContent).toContain('Tuesday is rehearsal');
  expect(f.host.textContent).not.toContain('Explore Business');
  expect(retain.mock.calls.at(-1)?.[0]?.[2]?.answer).toContain('Tuesday is rehearsal');
  await act(async()=>connection.resolve(f.api));
  expect(f.host.textContent).toContain('Tuesday is rehearsal');
  expect(f.api.twin.ask).not.toHaveBeenCalled();expect(upgradeTwin).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('keeps free conversation across an inline Business review and leaves the paid task for explicit submission',async()=>{
 const f=fixture(),upgradeTwin=vi.fn(async()=>({accountUid:uid,twinAccess:true}));
 try{
  await f.render(true,{...f.identity,knownTwinAccess:()=>false,upgradeTwin});await f.click('Your agent');
  await f.input('Ask your agent…','Draft a thank you message for the introduction');await f.submit();
  expect(f.host.textContent).toContain('thank you for the introduction');expect(f.host.textContent).not.toContain('Explore Business');
  await f.input('Ask your agent…','Send an email every morning');await f.submit();
  expect(f.host.textContent).toContain('Nothing has been sent');expect(upgradeTwin).not.toHaveBeenCalled();
  await f.click('Explore Business');await vi.waitFor(()=>expect(f.host.textContent).toContain('Continue to secure payment'));
  await f.click('Continue to secure payment');
  expect(f.host.textContent).toContain('thank you for the introduction');
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Send an email every morning');
  expect(f.api.twin.ask).not.toHaveBeenCalled();
 }finally{f.unmount();}
});
it('does not require remote messaging consent to stay on device',async()=>{
 const f=fixture(false);try{
  await f.render(true,{...f.identity,knownTwinAccess:()=>false});await f.click('Your agent');
  await f.input('Ask your agent…','What can you do?');await f.submit();
  expect(f.host.textContent).toContain('saved calendar');expect(f.identity.messaging).not.toHaveBeenCalledWith(true);
  expect(f.api.conversations).not.toHaveBeenCalled();expect(f.api.twin.ask).not.toHaveBeenCalled();
 }finally{f.unmount();}
});

it('guides a new owner into the same settings, never inspects on first message and admits only a saved live owner',async()=>{
 const f=fixture(),profile={userId:uid,username:'owner',displayName:'Mara'};
 const agent={agentId:'twin',ownerUserId:uid,displayName:'Mara',version:1,systemPersona:'seed',policy:{seededBySystem:true},capabilities:['converse'],updatedAt:'1',memoryScope:'relationship'};
 const avatar={ownerUserId:uid,avatarId:'portrait',avatarImageUrl:'https://receiz.com/a.jpg'};
 const request=vi.fn(async(input:import('../src/receiz/twin-workspace').TwinWorkspaceRequest)=>({ok:true,profile,avatar,
  agent:input.action==='save'?{...agent,...input.patch,updatedAt:'2',policy:{configuredByOwner:true}}:agent}));
 const {createTwinWorkspace}=await import('../src/receiz/twin-workspace');
 const client=createTwinWorkspace({accountUid:uid,assertOpen(){},request});
 const identity={...f.identity,confirmedAccountUsername:()=>'owner',knownTwinAccess:()=>false,freshAccount:true as const,
   twinWorkspace:async()=>client,knownTwinWorkspace:()=>client};
 const handset=()=>f.host.querySelector('[aria-label="Call your Twin"]');
 try{
  await f.render(true,identity);await f.click('Your agent');await f.input('Ask your agent…','hello');await f.submit();
  expect(request).not.toHaveBeenCalled();expect(handset()).toBeNull();
  await f.click('Set up my Twin');await vi.waitFor(()=>expect(f.host.querySelector('.bank-twin-workspace textarea')).toBeTruthy());
  const field=f.host.querySelector<HTMLTextAreaElement>('.bank-twin-workspace textarea')!;
  expect(field.value).toBe('');expect(handset()).toBeNull();
  await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(field,'Help me plan my day.');field.dispatchEvent(new Event('input',{bubbles:true}));});
  await act(async()=>{field.closest('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
  expect(request.mock.calls.map(([input])=>input.action)).toEqual(['inspect','save']);
  await f.click('Conversation');expect(handset()).toBeTruthy();
  expect(f.host.textContent).not.toContain('Set up my Twin');expect(f.api.twin.ask).not.toHaveBeenCalled();
  const {callableOwner}=await import('../src/features/messages/owner-twin');
  const held=client.knownSettings()!;
  expect(callableOwner(held,'another','owner')).toBeNull();
  expect(callableOwner({...held,avatar:null},uid,'owner')).toBeNull();
  for(const policy of [{seededBySystem:true},{configuredByOwner:true,deviceFirst:true},{configuredByOwner:true,replyVoiceMode:'muted'}])
    expect(callableOwner({...held,agent:{...agent,policy}},uid,'owner')).toBeNull();
 }finally{f.unmount();}
});

it('opens inline calendar and bank directions with the existing controls and preserves the draft',async()=>{
 const f=fixture(),request=vi.fn(async()=>Response.json({ok:true,events:[]}));
 const {createNativeOrganizer}=await import('../src/receiz/native-organizer');
 const api=createNativeOrganizer({accountUid:uid,request}),organizer=vi.fn(async()=>api);
 const ask=async(question:string)=>{await f.input('Ask your agent…',question);await f.submit();};
 try{
  await f.render(true,{...f.identity,organizer,knownTwinAccess:()=>false});await f.click('Your agent');
  await ask('What is on my calendar?');
  await f.input('Ask your agent…','Save this draft');
  const open=f.host.querySelector<HTMLButtonElement>('.bank-twin-local-answer .bank-twin-inline-link')!;
  expect(open.textContent).toBe('Open Calendar');
  await act(async()=>{open.focus();open.dispatchEvent(new Event('pointerdown',{bubbles:true}));});
  expect(organizer).not.toHaveBeenCalled();expect(request).not.toHaveBeenCalled();
  await f.click('Open Calendar');await vi.waitFor(()=>expect(organizer).toHaveBeenCalledOnce());
  await f.click('Return to conversation');
  expect(f.host.querySelector<HTMLInputElement>('[aria-label="Ask your agent…"]')?.value).toBe('Save this draft');
  for(const [q,label,destination] of [['My balance?','Open your wallet','wallet'],['My last payment?','Check Ledger','ledger'],['Open Neurons','Open Neurons','neurons']]){
   await ask(q);await f.click(label);expect(f.onVisit).toHaveBeenLastCalledWith(destination);
  }
  expect(f.onVisit).toHaveBeenCalledTimes(3);expect(f.api.twin.ask).not.toHaveBeenCalled();
  await ask('Draft a message about how to open Calendar');
  expect([...f.host.querySelectorAll('.bank-twin-local-answer')].at(-1)?.querySelector('button')).toBeNull();
 }finally{f.unmount();}
});

it('keeps the original thread deadline through quick returns and always checks calls and changed inboxes',async()=>{
 vi.useFakeTimers();
 const f=fixture(),seen={...conversation,unreadCount:0};
 let inbox=[seen];
 f.api.knownConversations=()=>inbox;
 f.api.conversations.mockImplementation(async()=>inbox);
 f.api.messages.mockImplementation(async()=>page);
 try{
  await f.render();await f.click('Messages');await f.click('Open conversation Sam');
  for(let i=0;i<10;i++){
   await act(async()=>vi.advanceTimersByTimeAsync(1000));
   await f.click('Back to messages');await f.click('Open conversation Sam');
   expect(f.host.textContent).toContain('An actual fixture message');
  }
  expect(f.api.messages).toHaveBeenCalledTimes(1);
  expect(f.api.callTransport.heldFetch).toHaveBeenCalledTimes(11);
  await act(async()=>vi.advanceTimersByTimeAsync(2000));
  expect(f.api.messages).toHaveBeenCalledTimes(2);
  inbox=[{...seen,unreadCount:1}];
  await f.click('Back to messages');await f.click('Open conversation Sam');
  expect(f.api.messages).toHaveBeenCalledTimes(3);
 }finally{f.unmount();}
});

it('reuses the same admitted inbox on rapid sheet returns but reconciles on a visibility wake',async()=>{
 vi.useFakeTimers();
 const f=fixture(),rows=[conversation];
 f.api.knownConversations=()=>rows;
 f.api.conversations.mockImplementation(async()=>rows);
 try{
  await f.render();
  for(let i=0;i<10;i++){
   await f.render(false);
   await act(async()=>vi.advanceTimersByTimeAsync(1000));
   await f.render(true);
  }
  expect(f.api.conversations).toHaveBeenCalledTimes(1);
  await act(async()=>vi.advanceTimersByTimeAsync(2000));
  expect(f.api.conversations).toHaveBeenCalledTimes(2);
  for(const value of ['hidden','visible']){
   Object.defineProperty(document,'visibilityState',{configurable:true,value});
   await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});
  }
  expect(f.api.conversations).toHaveBeenCalledTimes(3);
 }finally{f.unmount();}
});

it('connects a pre-existing two-person meeting invitation to the DM without posting or importing the room transcript',async()=>{
 const f=fixture(),eventId='66666666-6666-4666-8666-666666666666';
 const me={...peer,userId:uid,displayName:'Owner'};
 const dm={...conversation,members:[me,peer]};
 const invite={...message,conversationId:eventId,id:'invite',senderUserId:uid,walletTransfer:{
   kind:'bankeiz.meeting.invitation',schema:'bankeiz.meeting.invitation.v1',eventId,hostUserId:uid,
   title:'Review plans',startAt:'2027-01-01T15:00:00Z',endAt:'2027-01-01T16:00:00Z',url:'https://bankeiz.com/meet/'+eventId+'/abcdefghijklmnop/'}};
 const room={...dm,id:eventId,kind:'group' as const,title:'Planning room',previewMessage:invite};
 const rows=[room,dm];
 f.api.knownConversations=()=>rows;
 f.api.conversations.mockResolvedValue(rows);
 f.api.knownMessages=(id?:string)=>id===eventId?{...page,conversation:room,messages:[invite]}:{...page,conversation:dm};
 f.api.messages.mockImplementation(async(id:string)=>f.api.knownMessages(id)!);
 try{
  await f.render();await f.click('Messages');await f.click('Open conversation Sam');
  expect(f.host.textContent).toContain(message.body);
  expect(f.host.querySelectorAll('[aria-label="Meeting invitation"]')).toHaveLength(1);
  expect(f.api.messages.mock.calls.some(([id])=>id===eventId)).toBe(false);
  await f.click('Open meeting room');
  expect(f.host.textContent).toContain('Planning room');
  expect(f.api.send).not.toHaveBeenCalled();
  const {relatedMeetingRooms}=await import('../src/receiz/meeting-invitation');
  expect(relatedMeetingRooms(dm,[{...room,members:[me,other]}],uid)).toEqual([]);
  expect(relatedMeetingRooms(dm,[{...room,members:[me,peer,other]}],uid)).toEqual([]);
 }finally{f.unmount();}
});
