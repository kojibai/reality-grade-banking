import {expect,it} from 'vitest';
import {createNativeTwin} from '../src/receiz/native-twin';

it('keeps a long accepted ordinary reply and its exact final line',async()=>{
 const message='A complete paragraph.\n\n'.repeat(1400)+'Last line…';
 const deltas:string[]=[];
 const twin=createNativeTwin({accountUid:'owner-id',username:'owner',assertOpen(){},request:async(_path,init)=>{
  const {requestId}=JSON.parse(String(init?.body));
  const memory=[{id:'long-reply',role:'assistant',scope:'relationship',channel:'profile',createdAt:new Date().toISOString(),body:message}];
  const result={ok:true,requestId,replyProjection:'messages',world:{username:'owner'},reply:{message,source:'upstream',memoryScope:'relationship',memory,actions:[]}};
  return new Response('event: delta\ndata: '+JSON.stringify({text:message})+'\n\nevent: result\ndata: '+JSON.stringify(result)+'\n\n',{headers:{'content-type':'text/event-stream'}});
 }});
 const reply=await twin.ask({message:'Write the complete report',requestId:'long-response-test',quoteExpiresAt:new Date(Date.now()+60000).toISOString(),onDelta:delta=>deltas.push(delta)});
 expect(reply.message).toBe(message);expect(reply.memory[0].body).toBe(message);expect(deltas.join('')).toBe(message);
});
const q={message:'Set my bio',requestId:'operation-0001',quoteExpiresAt:new Date().toISOString()};
const result=(username='owner')=>({ok:true,requestId:q.requestId,world:{username},businessSetupSupported:true,businessActions:[{tool:'business_update_profile',args:{patch:{bio:'My work'}}}],reply:{message:'I will save that.',source:'upstream',actions:[],memory:[]}});
it('streams actual interpretation then returns only bounded same-owner tool proposals',async()=>{
 const deltas:string[]=[];const twin=createNativeTwin({accountUid:'owner-id',username:'owner',assertOpen(){},request:async(_path,init)=>{expect(JSON.parse(String(init?.body))).toMatchObject({stream:true,businessSetup:true});return new Response(`event: ready\ndata: {}\n\nevent: delta\ndata: {"text":"I will"}\n\nevent: result\ndata: ${JSON.stringify(result())}\n\n`,{headers:{'content-type':'text/event-stream'}});}});
 const reply=await twin.ask({...q,businessSetup:true,onDelta:text=>deltas.push(text)});expect(deltas).toEqual(['I will']);expect(reply.businessActions).toEqual(result().businessActions);
});
it('resolves renamed presentation per ask without recreating the identity',async()=>{let name='owner';const twin=createNativeTwin({accountUid:'owner-id',username:()=>name,assertOpen(){},request:async path=>{expect(path).toContain('/'+name+'/');return Response.json(result(name));}});await twin.ask(q);name='renamed';await twin.ask(q);});
it('does not silently claim Business support from an older counterpart',async()=>{const twin=createNativeTwin({accountUid:'owner-id',username:'owner',assertOpen(){},request:async()=>Response.json({...result(),businessSetupSupported:undefined})});await expect(twin.ask({...q,businessSetup:true})).rejects.toThrow('BANK_TWIN_BUSINESS_UNAVAILABLE');});

it('returns the accepted Twin result while the stream transport is still closing',async()=>{
 let finishCancellation!:()=>void;
 const cancelled=new Promise<void>(resolve=>{finishCancellation=resolve;});
 const twin=createNativeTwin({accountUid:'owner-id',username:'owner',assertOpen(){},request:async()=>new Response(new ReadableStream({
  start(controller){controller.enqueue(new TextEncoder().encode(`event: result\ndata: ${JSON.stringify(result())}\n\n`));},
  cancel(){return cancelled;},
 }),{headers:{'content-type':'text/event-stream'}})});
 try{await expect(twin.ask({...q,onDelta:()=>{}})).resolves.toMatchObject({message:'I will save that.'});}
 finally{finishCancellation();}
},1000);
