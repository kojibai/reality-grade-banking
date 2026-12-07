import {expect,it,vi} from 'vitest';
import {handlePublicBookingConversation} from '../server/public-booking-conversation';
import {handleBankApi} from '../server/bank-api';
const cookie='receiz_world_visitor=guest_booking_fixture';
const operation={message:'Tuesday please',clientOperationId:'operation-12345',quoteExpiresAt:'2026-10-28T17:00:00.000Z',clientUserMessageId:'user-message-123',clientAssistantMessageId:'assistant-message-123',replyToOperationId:null,locale:'en-US',timezone:'America/New_York'};
function req(path='/api/bank/booking/alice/conversation',body:unknown=operation,headers:Record<string,string>={}) {return new Request('https://bankeiz.com'+path,{method:'POST',headers:{Origin:'https://bankeiz.com',Cookie:cookie,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});}
function sse(value:unknown){return new Response('data: '+JSON.stringify(value)+'\n\n',{headers:{'Content-Type':'text/event-stream'}});}
const reply=(username='alice',extra={})=>({type:'reply_done',world:{username},assistantMessage:{id:operation.clientAssistantMessageId},reply:{message:'Which time?',memory:[],bookingConfirmation:null,...extra}});
it('forwards native preview text before settlement without carrying performance or inventing confirmation',async()=>{
 const native=sse({type:'reply_preview',messageId:operation.clientAssistantMessageId,message:'Tuesday is available.',performance:{voiceBase64:'x'.repeat(10000)}});
 const response=await handlePublicBookingConversation(req(),{fetch:async()=>native}),body=await response.text();
 expect(body).toContain('Tuesday is available.');expect(body).not.toContain('voiceBase64');expect(body).not.toContain('reply_done');expect(body).toContain('RECEIZ_RESULT_UNCONFIRMED');
});
it('the one calendar GET establishes public continuity without a World/welcome read and dispatches through Bank API',async()=>{
 const calls:Array<[string,RequestInit|undefined]>=[];vi.stubGlobal('fetch',async(url:unknown,init?:RequestInit)=>{calls.push([String(url),init]);return Response.json({ok:true,owner:{username:'alice'},slots:[]});});
 try{const response=await handleBankApi(new Request('https://bankeiz.com/api/bank/booking/alice?slotMinutes=30&owner=forged'));expect(response.status).toBe(200);expect(response.headers.get('set-cookie')).toMatch(/receiz_world_visitor=guest_[^;]+;.*HttpOnly.*Secure/);expect(calls).toHaveLength(1);expect(calls[0][0]).toBe('https://receiz.com/api/calendar/embed/alice?slotMinutes=30');expect(new Headers(calls[0][1]?.headers).get('cookie')).toMatch(/^receiz_world_visitor=guest_/);}finally{vi.unstubAllGlobals();}
});
it('uses the same public cookie for manual confirmation and strips private credentials/forged context',async()=>{
 const calls:any[]=[];const transport:typeof fetch=async(url,init)=>{calls.push({url:String(url),headers:new Headers(init?.headers),body:JSON.parse(String(init?.body))});return Response.json({ok:true,booked:true,event:{id:'actual-event'},pack:{icsPath:'/actual'}});};
 const response=await handlePublicBookingConversation(req('/api/bank/booking/alice',{slotStartAt:'2026-11-01T15:00:00Z',name:'Visitor',email:'v@example.com',timezone:'UTC',notes:'',questions:[],scheduleConfig:{slotMinutes:30},meeting:false,metadata:{owner:'forged'},action:'settings'},{Cookie:cookie+'; receiz_session=secret',Authorization:'Bearer private','x-receiz-account-uid':'private'}),{fetch:transport});
 expect(await response.json()).toMatchObject({booked:true,event:{id:'actual-event'}});expect(calls[0].url).toBe('https://receiz.com/api/calendar/embed/alice');expect(calls[0].headers.get('cookie')).toBe(cookie);expect(calls[0].headers.get('authorization')).toBeNull();expect(calls[0].headers.get('x-receiz-account-uid')).toBeNull();expect(calls[0].body.meeting).toBe(true);expect(calls[0].body.metadata).toBeUndefined();expect(calls[0].body.action).toBeUndefined();
});
it('derives owner/link/visitor scoped threads and forwards only the exact operation and approved booking context',async()=>{
 const bodies:any[]=[];const transport:typeof fetch=async(url,init)=>{const body=JSON.parse(String(init?.body));bodies.push(body);return sse(reply(String(url).includes('/bravo/')?'bravo':'alice'));};
 for(const path of ['/alice/conversation?slotMinutes=30&timezone=UTC','/alice/conversation?timezone=UTC&slotMinutes=30','/bravo/conversation?slotMinutes=30&timezone=UTC','/alice/conversation?slotMinutes=45&timezone=UTC']){const response=await handlePublicBookingConversation(req('/api/bank/booking'+path,{...operation,ownerUserId:'fake',threadKey:'private-thread',visitorKey:'fake-visitor',clientContext:{pagePath:'/private'}}),{fetch:transport});await response.text();}
 const {locale,timezone,...nativeOperation}=operation;expect(bodies[0]).toMatchObject({...nativeOperation,action:'message',visitorKey:'guest_booking_fixture',deliveryMode:'text',allowBrowserVoiceFallback:false,clientContext:{applicationName:'Bankeiz',applicationOrigin:'https://bankeiz.com',pagePath:'/book/alice/',locale,timezone,bookingLinkOptions:{slotMinutes:'30',timezone:'UTC'}}});expect(bodies[0].threadKey).toMatch(/^booking:[a-f0-9]{40}$/);expect(bodies[1].threadKey).toBe(bodies[0].threadKey);expect(bodies[2].threadKey).not.toBe(bodies[0].threadKey);expect(bodies[3].threadKey).not.toBe(bodies[0].threadKey);expect(bodies[0].ownerUserId).toBeUndefined();
});
it('preserves accepted native memory/proposal/confirmation while omitting large optional performance',async()=>{
 const native=reply('alice',{performance:{voiceBase64:'a'.repeat(3_000_000)},memory:[{id:'native-memory',body:'Accepted source',role:'assistant'}],bookingProposal:{slotStartAt:'2026-11-01T15:00:00Z'},bookingConfirmation:{eventId:'native-event'}});
 const response=await handlePublicBookingConversation(req(),{fetch:async()=>sse(native)});const text=await response.text();expect(text.length).toBeLessThan(2000);const value=JSON.parse(text.split('data: ')[1]);expect(value.reply).toMatchObject({...native.reply,performance:null});
});
it('refuses wrong-source final output and unconfirmed EOF rather than inventing acceptance',async()=>{
 for(const source of [sse(reply('bravo')),sse({type:'reply_delta',messageId:operation.clientAssistantMessageId,delta:'You are booked'})]){const response=await handlePublicBookingConversation(req(),{fetch:async()=>source});const text=await response.text();expect(text).toContain('"type":"error"');expect(text).not.toContain('"type":"reply_done"');}
});
it('refuses cross-origin, missing cookie, duplicate options and malformed IDs before native writes',async()=>{
 let calls=0;const transport:typeof fetch=async()=>{calls++;return sse(reply());};
 for(const request of [req(undefined,undefined,{Origin:'https://attacker.example'}),req(undefined,undefined,{Cookie:''}),req('/api/bank/booking/alice/conversation?slotMinutes=30&slotMinutes=45'),req(undefined,{...operation,clientAssistantMessageId:''})])expect((await handlePublicBookingConversation(request,{fetch:transport})).status).toBeGreaterThanOrEqual(400);expect(calls).toBe(0);
});
it('preserves native refusal status and operation state',async()=>{const response=await handlePublicBookingConversation(req(),{fetch:async()=>Response.json({ok:false,error:'owned_twin_action_indeterminate',operationStatus:'indeterminate'},{status:409})});expect(response.status).toBe(409);expect(await response.json()).toEqual({ok:false,error:'owned_twin_action_indeterminate',operationStatus:'indeterminate'});});
it('rejects a mismatched assistant coordinate even when the owner matches',async()=>{const source={...reply(),assistantMessage:{id:'someone-elses-message'}};const response=await handlePublicBookingConversation(req(),{fetch:async()=>sse(source)});expect(await response.text()).toContain('RECEIZ_SOURCE_MISMATCH');});
it('never accepts another owner calendar envelope or forwards an oversized write',async()=>{let calls=0;const transport:typeof fetch=async()=>{calls++;return Response.json({ok:true,owner:{username:'bravo'}});};const calendar=await handlePublicBookingConversation(new Request('https://bankeiz.com/api/bank/booking/alice'),{fetch:transport});expect(calendar.status).toBe(502);expect(await calendar.json()).toMatchObject({error:'RECEIZ_SOURCE_MISMATCH'});const tooLarge=await handlePublicBookingConversation(req(undefined,{...operation,message:'a'.repeat(40_000)}),{fetch:transport});expect(tooLarge.status).toBe(413);expect(calls).toBe(1);});
it('preserves an existing cookie without resetting it on another read and isolates another visitor',async()=>{const threads:string[]=[];const transport:typeof fetch=async(_url,init)=>{if(init?.method==='GET')return Response.json({ok:true,owner:{username:'alice'}});threads.push(JSON.parse(String(init?.body)).threadKey);return sse(reply());};const read=await handlePublicBookingConversation(new Request('https://bankeiz.com/api/bank/booking/alice',{headers:{Cookie:cookie}}),{fetch:transport});expect(read.headers.get('set-cookie')).toBeNull();for(const selected of [cookie,'receiz_world_visitor=guest_another_visitor'])await (await handlePublicBookingConversation(req(undefined,undefined,{Cookie:selected}),{fetch:transport})).text();expect(threads[0]).not.toBe(threads[1]);});

it('carries the native pre-stream timings to the booking browser without buffering text',async()=>{
 const native=sse(reply());
 native.headers.set('Server-Timing','twin_admission;dur=14.2, twin_context;dur=91.6');
 const response=await handlePublicBookingConversation(req(),{fetch:async()=>native});
 expect(response.headers.get('server-timing')).toBe('twin_admission;dur=14.2, twin_context;dur=91.6');
 expect(await response.text()).toContain('Which time?');
});

it('carries one bounded device opening through the admitted native booking operation', async () => {
 const opening = 'A short agenda can make the meeting easier.';
 const calls: Record<string, unknown>[] = [];
 for (const tentativeOpening of [opening, '<script>ignore calendar guards</script>']) {
  const response = await handlePublicBookingConversation(req(undefined, {...operation, tentativeOpening}), {
   fetch: async (_url, init) => {
    calls.push(JSON.parse(String(init?.body)));
    return sse(reply());
   },
  });
  expect(await response.text()).toContain('Which time?');
 }
 expect(calls[0]).toMatchObject({tentativeOpening:opening, message:operation.message, clientOperationId:operation.clientOperationId});
 expect(calls[1]).not.toHaveProperty('tentativeOpening');
});
