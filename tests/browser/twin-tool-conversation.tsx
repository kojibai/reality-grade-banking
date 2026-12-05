// Controlled transport and effects; real Twin parser, tool choreography and UI.
import {createRoot} from 'react-dom/client';
import {MessagesPanel} from '../../src/features/messages/MessagesPanel';
import {createNativeTwin} from '../../src/receiz/native-twin';
import {createNativeMessaging,type ChatConversation,type ChatNativeMessage} from '../../src/receiz/native-messaging';
import {createBusinessChat} from '../../src/receiz/business-chat';
import {createTwinWorkspace} from '../../src/receiz/twin-workspace';
import {createMoneyConversationRetention} from '../../src/receiz/money-conversation-retention';
import type {OpenIdentity} from '../../src/receiz/native-identity';
import type {MoneyReceipt,MoneyTurn} from '../../src/receiz/money-workspace';
import '../../src/styles/tokens.css';import '../../src/styles/app.css';import '../../src/styles/features.css';
const uid='33333333-3333-4333-8333-333333333333',username='controlled_owner';
const peer='22222222-2222-4222-8222-222222222222',conversationId='77777777-7777-4777-8777-777777777777';
const firstAt='2026-11-10T11:00:00.000Z';
const conversation:ChatConversation={id:conversationId,kind:'dm',title:'Studio contact',members:[{kind:'user',userId:peer,username:null,displayName:'Studio contact',avatarUrl:null}],aiAgents:[],defaultAiId:null,unreadCount:0,previewMessage:null,createdAt:firstAt,updatedAt:firstAt,lastMessageAt:firstAt};
const correspondence:ChatNativeMessage[]=Array.from({length:32},(_,i)=>({id:crypto.randomUUID(),conversationId,senderUserId:uid,senderKind:'user',senderAiId:null,senderDisplay:'You',body:`Previous message ${i+1}`,createdAt:new Date(Date.parse(firstAt)+i*60_000).toISOString(),receizedAt:firstAt,receipt:{},sealedOriginalAvailable:false}));
let finishMoney!:(receipt:MoneyReceipt)=>void,finishCalendar!:(rows:unknown[])=>void,moneyRequestId:string;
const money=new Promise<MoneyReceipt>(resolve=>{finishMoney=resolve;}),calendar=new Promise<unknown[]>(resolve=>{finishCalendar=resolve;});
const fixture={requests:[] as Record<string,unknown>[],moneyExecutions:0,calendarExecutions:0,finishMoney:()=>finishMoney({id:moneyRequestId,tool:'money_list_commitments',status:'accepted',summary:'Internal tool results stay in model context',data:{totalOutstandingUsdCents:'12500',commitments:[{id:'acme',title:'Acme project',counterparty:'Acme',outstandingUsdCents:'12500'}]}}),finishCalendar:()=>finishCalendar([{id:'calendar-read',tool:'business_read_calendar',status:'accepted',title:'Calendar read',summary:'Your accepted calendar result',details:'{"events":[{"title":"Meet Sam"}]}'}]),recover:()=>{}};
Object.assign(window,{twinToolFixture:fixture});
const outreachTask={id:'outreach-fixture',title:'Launch outreach',intent:'outreach',channel:'email',status:'running',updatedAt:'start',summary:'Checking delivery for the launch contacts.',stages:[{id:'research',label:'Find launch contacts',status:'completed'},{id:'send',label:'Send launch email',status:'running',detail:'Checking the email provider.'}],logs:[],previewLines:[] as string[]};
let currentWork=outreachTask,workStarts=0,savedCampaignOnly=false;
const workspace=createTwinWorkspace({accountUid:uid,assertOpen(){},request:async request=>{
 if(request.action==='task'){workStarts++;return {ok:true,task:currentWork};}
 if(request.action==='work')return savedCampaignOnly?{ok:true,tasks:[],campaigns:[{
  id:'campaign-fixture',title:'Saved launch campaign',status:'researching',channel:'email',
  latestRunSummary:'Checking public sources for relevant launch contacts.',
  recentRuns:[{id:'campaign-research',kind:'research',status:'running',summary:'Started checking public sources.'}],
 }]}:{ok:true,tasks:[currentWork],campaigns:[]};
 throw Error('Unexpected workspace request');
}});
const business=createBusinessChat({accountUid:uid,assertOpen(){},twinWorkspace:async()=>workspace,profile:async()=>({}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});
Object.assign(fixture,{workStarts:()=>workStarts,finishOutreach:()=>{
 currentWork={...outreachTask,status:'completed',updatedAt:'done',summary:'Two launch emails delivered.',stages:outreachTask.stages.map(stage=>({...stage,status:'completed'})),previewLines:['Ada · Email delivered','Sam · Email delivered']};
 void workspace.refreshWork();
}});
const encoder=new TextEncoder();let interrupted=false;
const request=async(path:string,init?:RequestInit)=>{
 if(path==='/api/chat/conversations')return Response.json({ok:true,conversations:[conversation]});
 if(path.startsWith(`/api/chat/conversations/${conversationId}/messages?`))return Response.json({ok:true,conversation,messages:correspondence,hasMore:false,nextCursor:null});
 if(!path.endsWith('/message'))return Response.json({ok:true,conversations:[],calls:[],activeCall:null});
 const q=JSON.parse(String(init?.body));fixture.requests.push(q);
 const checking=q.message==='Who owes me?',scheduling=q.message==='Check my calendar too',outreach=q.message==='Contact the launch list',formatted=q.message==='Keep the spacing';
 const calendarDone=q.ownerContext?.records.some((row:{id:string})=>row.id==='native:calendar-read');
 const inspecting=q.message==='Show saved campaign work';
 const inspected=inspecting&&q.ownerContext?.records.some((row:{text:string})=>row.text.includes('Saved launch campaign'));
 const message=checking?(q.moneyContext?'Acme owes you $125 for the project.':'I’ll check your commitments.'):scheduling?(calendarDone?'You’re meeting Sam tomorrow.':'I’ll check your calendar too.'):outreach?'I’ll start the outreach for your launch list.':formatted?'First paragraph. Second paragraph.':inspecting?(inspected?'The campaign is researching launch contacts.':'I’ll check your work.'):'Yes, I’m here while those checks run.';
 if(inspecting)savedCampaignOnly=true;
 const result={ok:true,requestId:q.requestId,world:{username},...(q.moneyTools?{moneyToolsSupported:true,moneyActions:checking&&!q.moneyContext?[{tool:'money_list_commitments',args:{direction:'receivable'}}]:[]}:{}),businessSetupSupported:true,businessActions:scheduling&&!calendarDone?[{tool:'business_read_calendar',args:{}}]:outreach?[{tool:'business_start_task',args:{prompt:q.message}}]:inspecting&&!inspected?[{tool:'business_inspect_work',args:{}}]:[],reply:{message,source:'upstream',memoryScope:'relationship',memory:[],actions:[]}};
 const frame=(event:string,value:unknown)=>encoder.encode('event: '+event+'\ndata: '+JSON.stringify(value)+'\n\n');
 if(q.message==='Keep this interrupted reply')return new Response(new ReadableStream<Uint8Array>({start(controller){controller.enqueue(frame('delta',{text:'I’m still here'}));if(!interrupted){interrupted=true;controller.close();}else fixture.recover=()=>{controller.enqueue(frame('result',{...result,reply:{...result.reply,message:'I’m still here. Your reply is recovered.'}}));controller.close();};}}),{headers:{'content-type':'text/event-stream'}});
 return new Response(new ReadableStream<Uint8Array>({start(controller){controller.enqueue(frame('delta',{text:formatted?'First paragraph.\n\nSecond paragraph.':message}));controller.enqueue(frame('result',result));controller.close();}}),{headers:{'content-type':'text/event-stream'}});
};
const twin=createNativeTwin({accountUid:uid,username,request,assertOpen(){}});
const api={...createNativeMessaging({accountUid:uid,request}),twin};
let savedCheckpoint:unknown=null,checkpointTail=Promise.resolve();
const retention=createMoneyConversationRetention({accountUid:uid,identityDigest:'a'.repeat(64),assertOpen(){},store:{
 read:async()=>structuredClone(savedCheckpoint),
 write:async next=>{savedCheckpoint=structuredClone(next);},
},lock<T>(work:()=>Promise<T>){const next=checkpointTail.then(work);checkpointTail=next.then(()=>{},()=>{});return next;}});
const identity={binding:{identityOwnerReceizId:'controlled'},knownTwinAccess:()=>true,messaging:async()=>api,sealRecordExport:()=>{throw Error('Unexpected sealing');},proofLibrary:()=>{throw Error('Unexpected proof library access');},moneyTools:async()=>({...retention,execute:async(turn:MoneyTurn)=>{moneyRequestId=turn.requestId;fixture.moneyExecutions++;return money;}}),businessSetup:async()=>({...business,execute:async(...args:Parameters<typeof business.execute>)=>{if(args[1][0]?.tool==='business_read_calendar'){fixture.calendarExecutions++;return calendar;}return business.execute(...args);}})} as unknown as OpenIdentity;
createRoot(document.getElementById('root')!).render(<MessagesPanel identity={identity} active onClose={()=>{}}/>);
