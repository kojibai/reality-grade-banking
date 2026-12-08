import {expect,it,vi} from 'vitest';
import {createPublicBookingConversation,createPublicBookingRequest} from '../src/receiz/public-booking-conversation';
import {createPublicBookingIdentity} from '../src/receiz/public-booking-identity';
import * as identitySdk from '@receiz/sdk';
async function heldVisitor(uid:string,restoring?:Promise<void>){const created=await identitySdk.createReceizIdentityKeyFile({owner:{uid,displayName:uid}});const identity=createPublicBookingIdentity({restore:async()=>{await restoring;return{binding:{keyId:created.keyId,identityOwnerReceizId:uid,publicKeyRawB64u:created.publicKeyRawB64u},knownWallet:()=>({wallet:{userId:uid}}),knownProfile:()=>({userId:uid,username:'visitor',displayName:uid}),localHistory:{portableStateVerified:false},backup:()=>({bytes:new TextEncoder().encode(identitySdk.serializeReceizIdentityArtifact(created.keyFile)),phrase:'',filename:'record.json'}),dispose(){}} as never;}});return identity;}
function stream(events:unknown[]){return new Response(events.map(value=>'data: '+JSON.stringify(value)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});}
function accepted(payload:any,extra={}){return{type:'reply_done',world:{username:'alice'},assistantMessage:{id:payload.clientAssistantMessageId},reply:{message:'Native review',memory:[{id:payload.clientUserMessageId,role:'user',body:payload.message},{id:payload.clientAssistantMessageId,role:'assistant',body:'Native review'}],bookingProposal:{slotStartAt:'2026-11-01T15:00:00Z'},bookingConfirmation:null,...extra}};}
it('sends and displays the first reply while existing identity warming remains stalled',async()=>{
 const identity=createPublicBookingIdentity({restore:()=>new Promise(()=>{})}),request=vi.fn<typeof fetch>(async(_url,init)=>stream([accepted(JSON.parse(String(init?.body)))]));
 const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),identity,request});controller.warmIdentity();controller.setDraft('Tomorrow?');const sent=controller.send();expect(request).toHaveBeenCalledOnce();await sent;expect(controller.known().messages.at(-1)?.body).toBe('Native review');controller.dispose();
});
it('keeps an interrupted guest operation anonymous when the held signer becomes ready before retry',async()=>{
 let ready=false,turn=0;const calls:Headers[]=[],sign=vi.fn(()=>ready?Promise.resolve({'x-receiz-local-action-id':'a'.repeat(64)} as never):null);
 const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),identity:{warm:async()=>{},sign,dispose(){}},request:async(_url,init)=>{calls.push(new Headers(init?.headers));return ++turn===1?stream([]):stream([accepted(JSON.parse(String(init?.body)))]);}});
 controller.setDraft('Tomorrow?');await controller.send();ready=true;await controller.retry();expect(calls.every(headers=>!headers.has('x-receiz-local-action-id'))).toBe(true);expect(sign).toHaveBeenCalledOnce();controller.dispose();
});
it('quarantines A transcript and pending proof during B warm and excludes A late replies and retries',async()=>{
 const a=await heldVisitor('11111111-1111-4111-8111-111111111111');await a.warm();let releaseWarm!:()=>void;const b=await heldVisitor('22222222-2222-4222-8222-222222222222',new Promise<void>(resolve=>releaseWarm=resolve));
 let releaseA!:(response:Response)=>void;const calls:Array<{body:any;headers:Headers}>=[];const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),identity:a,request:async(_url,init)=>{const body=JSON.parse(String(init?.body));calls.push({body,headers:new Headers(init?.headers)});if(calls.length===2)return new Promise(resolve=>releaseA=resolve);return stream([accepted(body,{message:calls.length===1?'Private A answer':'Current anonymous answer',memory:[]})]);}});
 controller.setDraft('Private A question');await controller.send();controller.setDraft('A pending request');const pending=controller.send();await vi.waitFor(()=>expect(calls).toHaveLength(2));controller.refreshIdentity(b);
 expect(controller.known().messages).toEqual([]);expect(controller.known().pending).toBeNull();await controller.retry();expect(calls).toHaveLength(2);
 controller.setDraft('New visitor question');const anonymous=controller.send();expect(calls).toHaveLength(3);expect(calls[2].headers.has('x-receiz-local-action-id')).toBe(false);expect(calls[2].body.replyToOperationId).toBeNull();await anonymous;
 releaseA(stream([accepted(calls[1].body,{message:'Late private A answer'})]));await pending;expect(controller.known().messages.some(row=>row.body.includes('Private A')||row.body.includes('private A'))).toBe(false);
 releaseWarm();await b.warm();await Promise.resolve();controller.setDraft('B next question');await controller.send();expect(calls[3].headers.has('x-receiz-local-action-id')).toBe(true);expect(controller.known().messages.some(row=>row.body.includes('Private A')||row.body.includes('private A'))).toBe(false);controller.dispose();
});
it('quarantines an interrupted actor request and restores its exact proof only when that same actor returns',async()=>{
 const calls:any[]=[],uid='11111111-1111-4111-8111-111111111111',a=await heldVisitor(uid),b=await heldVisitor('22222222-2222-4222-8222-222222222222');await a.warm();
 const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),identity:a,request:async(_url,init)=>{const body=JSON.parse(String(init?.body));calls.push({body,headers:new Headers(init?.headers)});return calls.length===1?stream([]):stream([accepted(body)]);}});
 controller.setDraft('A exact interrupted question');await controller.send();const pending=controller.known().pending;expect(pending).not.toBeNull();controller.refreshIdentity(b);await b.warm();await Promise.resolve();expect(controller.known().pending).toBeNull();expect(controller.known().messages).toEqual([]);await controller.retry();expect(calls).toHaveLength(1);
 const returning=await heldVisitor(uid);controller.refreshIdentity(returning);await returning.warm();await Promise.resolve();expect(controller.known().pending).toEqual(pending);expect(controller.known().messages[0]?.body).toBe('A exact interrupted question');await controller.retry();expect(calls).toHaveLength(2);expect(calls[1].body).toEqual(calls[0].body);expect([...calls[1].headers]).toEqual([...calls[0].headers]);expect(controller.known().pending).toBeNull();controller.dispose();
});
it('keeps interrupted booking text visible during an exact retry and does not duplicate replayed deltas',async()=>{
 let wire!:ReadableStreamDefaultController<Uint8Array>,payload:any,calls=0;
 const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{payload=JSON.parse(String(init?.body));if(++calls===1)return stream([{type:'reply_delta',messageId:payload.clientAssistantMessageId,delta:'Checking Tuesday'}]);return new Response(new ReadableStream<Uint8Array>({start(value){wire=value;}}),{headers:{'content-type':'text/event-stream'}});}});
 controller.setDraft('Tuesday?');await controller.send();const retry=controller.retry();
 expect(controller.known().messages.at(-1)?.body).toBe('Checking Tuesday');
 await vi.waitFor(()=>expect(wire).toBeDefined());
 wire.enqueue(new TextEncoder().encode('data: '+JSON.stringify({type:'reply_delta',messageId:payload.clientAssistantMessageId,delta:'Checking '})+'\n\n'));
 await vi.waitFor(()=>expect(controller.known().messages.at(-1)?.status).toBe('streaming'));
 expect(controller.known().messages.at(-1)?.body).toBe('Checking Tuesday');
 wire.enqueue(new TextEncoder().encode('data: '+JSON.stringify(accepted(payload,{message:'Checking Tuesday for you.'}))+'\n\n'));wire.close();await retry;
 expect(controller.known().messages.at(-1)?.body).toBe('Checking Tuesday for you.');
});
it('shows source-bound preview text immediately while keeping booking effects provisional',async()=>{
 let wire!:ReadableStreamDefaultController<Uint8Array>,payload:any;
 const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{payload=JSON.parse(String(init?.body));return new Response(new ReadableStream<Uint8Array>({start(value){wire=value;}}),{headers:{'content-type':'text/event-stream'}});}});
 controller.setDraft('Tuesday?');const task=controller.send();await vi.waitFor(()=>expect(wire).toBeDefined());
 wire.enqueue(new TextEncoder().encode('data: '+JSON.stringify({type:'reply_preview',messageId:payload.clientAssistantMessageId,message:'Tuesday at 3 works.'})+'\n\n'));
 await vi.waitFor(()=>expect(controller.known().messages.at(-1)?.body).toBe('Tuesday at 3 works.'));
 expect(controller.known().lastAcceptedOperationId).toBeNull();expect(controller.known().bookingConfirmation).toBeNull();
 wire.enqueue(new TextEncoder().encode('data: '+JSON.stringify(accepted(payload,{message:'Tuesday at 3 works.'}))+'\n\n'));wire.close();await task;
});
it('opens without any request and retains an exact interrupted operation tuple for retry, then links only accepted parent',async()=>{
 const calls:any[]=[];const request:typeof fetch=async(url,init)=>{const body=JSON.parse(String(init?.body));calls.push({url,body});return calls.length===1?stream([{type:'reply_delta',messageId:body.clientAssistantMessageId,delta:'Provisional'}]):stream([accepted(body)]);};
 const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams('slotMinutes=30'),request});expect(calls).toHaveLength(0);expect(controller.known().messages).toEqual([]);controller.setDraft('Tuesday please');await controller.send();const pending=controller.known().pending;expect(pending).not.toBeNull();expect(controller.known().lastAcceptedOperationId).toBeNull();expect(controller.known().messages.at(-1)?.status).toBe('interrupted');controller.setDraft('Different draft');await controller.send();expect(calls).toHaveLength(1);await controller.retry();expect(calls[1].body).toEqual(calls[0].body);expect(controller.known().pending).toBeNull();expect(controller.known().draft).toBe('Different draft');expect(controller.known().messages).toHaveLength(2);expect(controller.known().messages.at(-1)?.id).toBe(pending?.clientAssistantMessageId);await controller.send();expect(calls[2].body.replyToOperationId).toBe(pending?.clientOperationId);expect(calls[2].body.clientOperationId).not.toBe(pending?.clientOperationId);expect(String(calls[0].url)).toBe('/api/bank/booking/alice/conversation?slotMinutes=30');
});
it('coalesces double Send before the native reply returns',async()=>{let finish!:(response:Response)=>void;const request=vi.fn<typeof fetch>(()=>new Promise(resolve=>{finish=resolve;}));const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request});controller.setDraft('Any morning?');const first=controller.send();const second=controller.send();expect(request).toHaveBeenCalledTimes(1);const payload=JSON.parse(String(request.mock.calls[0][1]?.body));finish(stream([accepted(payload)]));await Promise.all([first,second]);expect(controller.known().messages).toHaveLength(2);});
it.each(['indeterminate','accepted'])('retains unresolved %s operations and never silently creates a second booking attempt',async status=>{const request=vi.fn<typeof fetch>(async()=>Response.json({ok:false,error:'native_outcome_unknown',operationStatus:status},{status:409}));const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request});controller.setDraft('Yes, confirm');await controller.send();expect(controller.known().pending).not.toBeNull();controller.setDraft('Yes again');await controller.send();expect(request).toHaveBeenCalledTimes(1);expect(controller.known().bookingConfirmation).toBeNull();});
it.each(['released','rejected','quote_expired'])('allows an explicit new turn after a definitive %s refusal without accepting it',async status=>{const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async()=>Response.json({ok:false,error:'declined',operationStatus:status},{status:409})});controller.setDraft('Hello');await controller.send();expect(controller.known().pending).toBeNull();expect(controller.known().lastAcceptedOperationId).toBeNull();expect(controller.known().draft).toBe('Hello');});
it('only exposes an actual accepted native booking confirmation, never prose or provisional output',async()=>{let turn=0;const confirmation={eventId:'event-native',title:'Conversation',startAt:'2026-11-01T15:00:00Z',endAt:'2026-11-01T15:30:00Z',attendeeName:'Visitor',attendeeEmail:'v@example.com',timezone:'UTC',location:'https://receiz.com/meet/actual'};const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{const payload=JSON.parse(String(init?.body));return stream([accepted(payload,++turn===1?{message:'Booked!'}:{bookingConfirmation:confirmation})]);}});controller.setDraft('Tuesday');await controller.send();expect(controller.known().bookingConfirmation).toBeNull();controller.setDraft('Yes');await controller.send();expect(controller.known().bookingConfirmation).toEqual(confirmation);});
it('disposal and owner replacement exclude late old-owner replies, preserving the new draft',async()=>{let finish!:(response:Response)=>void;let body:any;const first=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{body=JSON.parse(String(init?.body));return new Promise(resolve=>{finish=resolve;});}});first.setDraft('Private to alice');const work=first.send();first.dispose();const next=createPublicBookingConversation({username:'bravo',options:new URLSearchParams(),request:vi.fn()});next.setDraft('For bravo');finish(stream([accepted(body)]));await work;expect(first.known().lastAcceptedOperationId).toBeNull();expect(next.known().messages).toEqual([]);expect(next.known().draft).toBe('For bravo');});
it('wrong-owner acceptance remains unresolved',async()=>{const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>stream([{...accepted(JSON.parse(String(init?.body))),world:{username:'bravo'}}])});controller.setDraft('Tuesday');await controller.send();expect(controller.known().pending).not.toBeNull();expect(controller.known().messages.every(message=>message.status!=='accepted')).toBe(true);});
it('adapts the existing calendar read/manual submit into the same public relay without an extra GET',async()=>{const calls:any[]=[];const request=createPublicBookingRequest(async(url,init)=>{calls.push({url,init});return Response.json({ok:true});});await request('/api/calendar/embed/alice?slotMinutes=30');await request('/api/calendar/embed/alice',{method:'POST',body:'{}'});expect(calls.map(row=>row.url)).toEqual(['/api/bank/booking/alice?slotMinutes=30','/api/bank/booking/alice']);expect(calls.every(row=>row.init.credentials==='same-origin')).toBe(true);await expect(request('/api/private/account')).rejects.toThrow('BOOKING_PATH_DENIED');});
it('publishes streamed text before EOF and uses stable snapshots until the next event',async()=>{let wire!:ReadableStreamDefaultController<Uint8Array>,payload:any;const encode=(value:unknown)=>new TextEncoder().encode('data: '+JSON.stringify(value)+'\n\n');const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{payload=JSON.parse(String(init?.body));return new Response(new ReadableStream<Uint8Array>({start(value){wire=value;}}),{headers:{'content-type':'text/event-stream'}});}});expect(controller.known()).toBe(controller.known());let notifications=0;const unsubscribe=controller.subscribe(()=>notifications++);controller.setDraft('Tuesday?');const task=controller.send();await vi.waitFor(()=>expect(wire).toBeDefined());wire.enqueue(encode({type:'reply_delta',messageId:payload.clientAssistantMessageId,delta:'Checking Tuesday'}));await vi.waitFor(()=>expect(controller.known().messages.at(-1)?.body).toBe('Checking Tuesday'));expect(controller.known().busy).toBe(true);expect(controller.known().lastAcceptedOperationId).toBeNull();wire.enqueue(encode(accepted(payload)));wire.close();await task;expect(controller.known().messages.at(-1)?.status).toBe('accepted');expect(notifications).toBeGreaterThan(2);unsubscribe();});
it('keeps the selected link immutable and preserves accepted native memory/proposal when later replies carry a shorter memory window',async()=>{const options=new URLSearchParams('slotMinutes=30');const paths:string[]=[];let turn=0;const controller=createPublicBookingConversation({username:'alice',options,request:async(url,init)=>{paths.push(String(url));const payload=JSON.parse(String(init?.body));return stream([accepted(payload,++turn===1?{memory:[{id:'native-history',role:'assistant',body:'An earlier accepted fact',scope:'thread',channel:'profile'}]}:{memory:[]})]);}});options.set('slotMinutes','45');controller.setDraft('Tuesday');await controller.send();const proposal=controller.known().reply?.bookingProposal;expect(proposal).toEqual({slotStartAt:'2026-11-01T15:00:00Z'});controller.setDraft('What about Wednesday?');await controller.send();expect(controller.known().messages.find(row=>row.id==='native-history')?.body).toBe('An earlier accepted fact');expect(paths).toEqual(['/api/bank/booking/alice/conversation?slotMinutes=30','/api/bank/booking/alice/conversation?slotMinutes=30']);});
it('recovers a lost reply through the actual relay using the original native operation, visitor, thread and accepted parent',async()=>{
 const {handlePublicBookingConversation}=await import('../server/public-booking-conversation');let cookie='';const operations:any[]=[];const retained=new Map<string,unknown>();let interrupt=true;
 const native:typeof fetch=async(url,init)=>{if(init?.method==='GET'){expect(String(url)).toBe('https://receiz.com/api/calendar/embed/alice?slotMinutes=30');return Response.json({ok:true,owner:{username:'alice'},slots:[]});}const payload=JSON.parse(String(init?.body));operations.push(payload);if(!retained.has(payload.clientOperationId))retained.set(payload.clientOperationId,accepted(payload));if(interrupt){interrupt=false;return stream([{type:'reply_delta',messageId:payload.clientAssistantMessageId,delta:'Part of review'}]);}return stream([retained.get(payload.clientOperationId)]);};
 const request:typeof fetch=async(url,init)=>{const headers=new Headers(init?.headers);headers.set('Origin','https://bankeiz.com');if(cookie)headers.set('Cookie',cookie);const response=await handlePublicBookingConversation(new Request('https://bankeiz.com'+url,{...init,headers}),{fetch:native});cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie;return response;};
 await createPublicBookingRequest(request)('/api/calendar/embed/alice?slotMinutes=30');const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams('slotMinutes=30'),request});controller.setDraft('Tuesday at 3');await controller.send();expect(controller.known().pending).not.toBeNull();await controller.retry();expect(operations[1]).toEqual(operations[0]);expect(retained.size).toBe(1);expect(controller.known().messages.at(-1)?.status).toBe('accepted');controller.setDraft('Yes, confirm');await controller.send();expect(operations[2].replyToOperationId).toBe(operations[0].clientOperationId);expect(operations[2].threadKey).toBe(operations[0].threadKey);expect(operations[2].visitorKey).toBe(operations[0].visitorKey);expect(retained.size).toBe(2);
});

it('places newly restored native history before the current turn and retains it across shorter later windows',async()=>{
 let turn=0;const calls:any[]=[];
 const earlier=[{id:'earlier-user',role:'user',body:'Our earlier question'},{id:'earlier-answer',role:'assistant',body:'Our earlier answer'}];
 const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{
  const payload=JSON.parse(String(init?.body));calls.push(payload);const current=accepted(payload);
  return stream([{...current,reply:{...current.reply,memory:++turn===1?[...earlier,...current.reply.memory]:current.reply.memory}}]);
 }});
 controller.setDraft('Tuesday please');await controller.send();
 expect(controller.known().messages.map(row=>row.body)).toEqual(['Our earlier question','Our earlier answer','Tuesday please','Native review']);
 expect(controller.known().messages.slice(-2).map(row=>row.id)).toEqual([calls[0].clientUserMessageId,calls[0].clientAssistantMessageId]);
 controller.setDraft('Yes, that time');await controller.send();
 expect(controller.known().messages.map(row=>row.body)).toEqual(['Our earlier question','Our earlier answer','Tuesday please','Native review','Yes, that time','Native review']);
 expect(controller.known().messages).toHaveLength(6);
});

it('keeps a held accepted reply when the next native memory projection carries only its prefix',async()=>{
 const calls:any[]=[];const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{
  const payload=JSON.parse(String(init?.body));calls.push(payload);const next=accepted(payload);
  if(calls.length>1)next.reply.memory.unshift({id:calls[0].clientAssistantMessageId,role:'assistant',body:'Native'});
  return stream([next]);
 }});
 controller.setDraft('Tuesday');await controller.send();controller.setDraft('Yes');await controller.send();
 expect(controller.known().messages.find(row=>row.id===calls[0].clientAssistantMessageId)?.body).toBe('Native review');
 expect(controller.known().messages.at(-1)?.body).toBe('Native review');
});

it('accepts the relay’s bounded native result when carried receipt context is larger than two megabytes',async()=>{
 const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{
  const payload=JSON.parse(String(init?.body));return stream([accepted(payload,{carriedReceiptContext:'r'.repeat(2_100_000)})]);
 }});
 controller.setDraft('Can we meet Tuesday?');await controller.send();
 expect(controller.known().pending).toBeNull();expect(controller.known().messages.at(-1)?.body).toBe('Native review');expect(controller.known().error).toBe('');
});

it('carries only the accepted owner/parent-bound paid booking handoff and never turns it into a booking or payment',async()=>{let turn=0;const input={slotStartAt:'2026-11-02T09:00:00.000Z',name:'Alex',email:'alex@example.test',timezone:'UTC',notes:'',questions:[],meeting:true,bookingPolicyRevision:'policy-one'},bookingPrice={currency:'usd',priceUsdCents:'2500',feeUsdCents:'0',policyRevision:'policy-one'};const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{const pending=JSON.parse(String(init?.body));return stream([accepted(pending,++turn===1?{}:{bookingPaymentRequest:{username:'alice',proposalOperationId:pending.replyToOperationId,bookingPrice,input}})]);}});controller.setDraft('Tuesday please');await controller.send();const parent=controller.known().lastAcceptedOperationId;controller.setDraft('Yes, that appointment');await controller.send();expect(controller.known()).toMatchObject({bookingPaymentRequest:{username:'alice',proposalOperationId:parent,bookingPrice,input},bookingConfirmation:null,pending:null});});
it.each(['foreign-owner','wrong-parent','wrong-price-revision'])('refuses a mismatched %s payment handoff without granting a new operation',async(mismatch)=>{let turn=0;const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams(),request:async(_url,init)=>{const pending=JSON.parse(String(init?.body)),bookingPrice={currency:'usd',priceUsdCents:'2500',feeUsdCents:'0',policyRevision:'policy-one'};return stream([accepted(pending,++turn===1?{}:{bookingPaymentRequest:{username:mismatch==='foreign-owner'?'bravo':'alice',proposalOperationId:mismatch==='wrong-parent'?'other-parent':pending.replyToOperationId,bookingPrice,input:{slotStartAt:'2026-11-02T09:00:00.000Z',name:'Alex',email:'alex@example.test',timezone:'UTC',notes:'',questions:[],meeting:true,bookingPolicyRevision:mismatch==='wrong-price-revision'?'other-price':'policy-one'}}})]);}});controller.setDraft('Tuesday');await controller.send();controller.setDraft('Yes');await controller.send();expect(controller.known().bookingPaymentRequest).toBeNull();expect(controller.known().pending).not.toBeNull();expect(controller.known().bookingConfirmation).toBeNull();});

it('includes the device timezone on the first send without a lookup and refreshes it only for a new turn',async()=>{
 const resolved=Intl.DateTimeFormat.prototype.resolvedOptions;let zone='Asia/Kathmandu';
 const device=vi.spyOn(Intl.DateTimeFormat.prototype,'resolvedOptions').mockImplementation(function(this:Intl.DateTimeFormat){return {...resolved.call(this),timeZone:zone};});
 try{
  const calls:any[]=[];
  const controller=createPublicBookingConversation({username:'alice',options:new URLSearchParams('timezone=America/New_York'),request:async(url,init)=>{const body=JSON.parse(String(init?.body));calls.push({url,body});return calls.length===1?stream([]):stream([accepted(body)]);}});
  expect(calls).toHaveLength(0);controller.setDraft('Tomorrow?');const sent=controller.send();
  expect(calls).toHaveLength(1);expect(calls[0].body.timezone).toBe('Asia/Kathmandu');await sent;
  zone='America/Los_Angeles';await controller.retry();expect(calls[1].body).toEqual(calls[0].body);
  controller.setDraft('And the next day?');await controller.send();expect(calls).toHaveLength(3);expect(calls[2].body.timezone).toBe('America/Los_Angeles');
  controller.dispose();
 }finally{device.mockRestore();}
});

it('renders device words in the same booking reply before native headers and continues with the accepted tool result', async () => {
 const opening = 'A clear agenda can help.';
 let admitted!: () => void;
 const ready = new Promise<void>(resolve => { admitted = resolve; });
 let finish!: (response: Response) => void;
 const source = new Promise<Response>(resolve => { finish = resolve; });
 let turn: {clientAssistantMessageId:string; tentativeOpening?:string} | undefined;
 const controller = createPublicBookingConversation({
  username:'alice',
  options:new URLSearchParams(),
  opening:{warmTwinOpening(){},prepareTwinOpening(){return Promise.resolve(opening);},beginTwinOpening(){return {ready:opening};}},
  request:async (_url,init) => {
   turn = JSON.parse(String(init?.body));
   admitted();
   return source;
  },
 });
 controller.setDraft('How should I plan this appointment?');
 const sent = controller.send();
 await Promise.race([ready, sent]);
 expect(turn?.tentativeOpening).toBe(opening);
 expect(controller.known().messages.at(-1)).toMatchObject({id:turn?.clientAssistantMessageId,body:'',displayBody:opening,status:'streaming'});
 expect(controller.known().bookingConfirmation).toBeNull();
 const full = opening + ' Bring a decision and your first two questions.';
 const frame = (value: unknown) => 'data: '+JSON.stringify(value)+'\n\n';
 finish(new Response(
  frame({type:'reply_delta',messageId:turn?.clientAssistantMessageId,delta:'A clear agenda'}) +
  frame({type:'reply_delta',messageId:turn?.clientAssistantMessageId,delta:full.slice(14)}) +
  frame({type:'reply_done',world:{username:'alice'},assistantMessage:{id:turn?.clientAssistantMessageId},reply:{message:full,memory:[],bookingConfirmation:null}}),
  {headers:{'Content-Type':'text/event-stream'}},
 ));
 await sent;
 expect(controller.known().messages).toHaveLength(2);
 expect(controller.known().messages.at(-1)).toMatchObject({id:turn?.clientAssistantMessageId,body:full,status:'accepted'});
 controller.dispose();
});

it('dispatches to the full Twin even while the device is still generating the opening', async () => {
 let finishOpening!: (value: string) => void;
 let finishNative!: (value: Response) => void;
 const result = new Promise<string>(resolve => { finishOpening = resolve; });
 const response = new Promise<Response>(resolve => { finishNative = resolve; });
 const request = vi.fn<typeof fetch>(() => response);
 const previousRuntime = {takeTwinOpening(){return result;}};
 const controller = createPublicBookingConversation({
  username:'alice',options:new URLSearchParams(),request,
  opening:{...previousRuntime,warmTwinOpening(){},prepareTwinOpening(){return result;},beginTwinOpening(){return {result};}},
 });
 controller.setDraft('How can I make a short meeting useful?');
 const sent = controller.send();
 expect(request).toHaveBeenCalledOnce();
 const turn = JSON.parse(String(request.mock.calls[0][1]?.body));
 expect(turn).not.toHaveProperty('tentativeOpening');
 const opening = 'Start with one decision.';
 finishOpening(opening);
 await result;
 expect(controller.known().messages.at(-1)).toMatchObject({id:turn.clientAssistantMessageId,body:'',displayBody:opening,status:'streaming'});
 const full = opening + ' Then write down who owns the follow-up.';
 finishNative(stream([{type:'reply_delta',messageId:turn.clientAssistantMessageId,delta:'Start with'},
  {type:'reply_delta',messageId:turn.clientAssistantMessageId,delta:' one decision. Then write down who owns the follow-up.'},
  accepted(turn,{message:full,memory:[]})]));
 await sent;
 expect(controller.known().messages).toHaveLength(2);
 expect(controller.known().messages.at(-1)).toMatchObject({id:turn.clientAssistantMessageId,body:full,status:'accepted'});
 controller.dispose();
});

it('keeps the accepted reply when the warm device words arrive after it', async () => {
 let finishOpening!: (value: string) => void;
 const result = new Promise<string>(resolve => { finishOpening = resolve; });
 const controller = createPublicBookingConversation({
  username:'alice',options:new URLSearchParams(),
  opening:{warmTwinOpening(){},prepareTwinOpening(){return result;},beginTwinOpening(){return {result};}},
  request:async (_url,init) => stream([accepted(JSON.parse(String(init?.body)))]),
 });
 controller.setDraft('What is the next step?');
 await controller.send();
 const held = controller.known().messages.at(-1);
 expect(held).toMatchObject({body:'Native review',status:'accepted'});
 finishOpening('Start with one decision.');
 await result;
 expect(controller.known().messages.at(-1)).toBe(held);
 controller.dispose();
});

it('prepares the warm opening from the accepted conversation without sending that local context back to Receiz', async () => {
 const prompts: unknown[]=[];
 const requests: Record<string,unknown>[]=[];
 const controller=createPublicBookingConversation({
  username:'alice',options:new URLSearchParams(),
  opening:{warmTwinOpening(){},prepareTwinOpening(){return undefined;},beginTwinOpening(_message,context){prompts.push(context);return {};}},
  request:async(_url,init)=>{
   const request=JSON.parse(String(init?.body));requests.push(request);
   return Response.json({ok:true,world:{username:'alice'},assistantMessage:{id:request.clientAssistantMessageId},reply:{message:'We can discuss the garden.',memory:[],bookingConfirmation:null}});
  },
 });
 controller.setDraft('I want to discuss irrigation.');
 await controller.send();
 controller.setDraft('What should we cover first?');
 await controller.send();
 expect(prompts[1]).toMatchObject({conversation:[
  {role:'user',body:'I want to discuss irrigation.'},
  {role:'assistant',body:'We can discuss the garden.'},
 ]});
 expect(JSON.stringify(requests[1])).not.toContain('discuss irrigation');
 controller.dispose();
});
