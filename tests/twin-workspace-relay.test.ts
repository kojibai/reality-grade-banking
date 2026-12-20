import {afterEach,expect,it,vi} from 'vitest';import {relayTwinWorkspace} from '../server/twin-workspace';
const uid='11111111-1111-4111-8111-111111111111',continuation=JSON.stringify({keyId:'fixture-key',signatureB64Url:'fixture-not-live'}),cookie='receiz_session='+('signed-session.'.repeat(4)),operation={id:'owner-operation-01',quoteExpiresAt:'2026-10-27T00:00:00Z'};
afterEach(()=>vi.unstubAllGlobals());
const request=(body:Record<string,unknown>,headers:Record<string,string>={})=>new Request('https://bankeiz.com/api/bank/twin-workspace',{method:'POST',headers:{origin:'https://bankeiz.com','content-type':'application/json',...headers},body:JSON.stringify({accountUid:uid,continuation,...body})});
const host=(native:(path:string,init:RequestInit)=>Response|Promise<Response>,owner=uid)=>{const fetcher=vi.fn<typeof fetch>(async(url,init={})=>{const path=new URL(String(url)).pathname;expect(init.credentials).toBe('omit');expect(init.redirect).toBe('error');if(path==='/api/auth/receiz-id/continue')return Response.json({ok:true,session:{uid:owner}},{headers:{'set-cookie':cookie+'; HttpOnly; Secure; Path=/'}});expect(new Headers(init.headers).get('cookie')).toBe(cookie);return native(path,init);});vi.stubGlobal('fetch',fetcher);return fetcher;};
it('uses the existing same-owner continuation and one named read without returning session credentials',async()=>{const fetcher=host(path=>{expect(path).toBe('/api/world/agent');return Response.json({ok:true,profile:{userId:uid,username:'studio'},agent:null,avatar:null});});const response=await relayTwinWorkspace(request({action:'inspect'}));expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toBe('no-store');expect(await response.text()).not.toMatch(/signed-session|fixture-not-live/);expect(fetcher).toHaveBeenCalledTimes(2);});
it('uses the existing Bank application grant only to launch a task or send saved outreach',async()=>{
 const authorization='Bearer fixture.bank.grant';
 const taskId='22222222-2222-4222-8222-222222222222';
 const writes:unknown[]=[];
 const fetcher=host((path,init)=>{
  expect(path).toBe('/api/world/concierge/tasks');
  expect(new Headers(init.headers).get('authorization')).toBe(authorization);
  writes.push(JSON.parse(String(init.body)));
  return Response.json({ok:true,task:{id:'task-one'}});
 });
 expect((await relayTwinWorkspace(request({action:'task',prompt:'Find contacts',operation},{authorization}))).status).toBe(200);
 expect((await relayTwinWorkspace(request({action:'manage-work',workAction:'send',taskId,operation},{authorization}))).status).toBe(200);
 expect(new Headers(fetcher.mock.calls[0][1]?.headers).has('authorization')).toBe(false);
 expect((await relayTwinWorkspace(request({action:'work',view:'tasks'},{authorization}))).status).toBe(403);
 expect((await relayTwinWorkspace(request({action:'manage-work',workAction:'archive',taskId,operation},{authorization}))).status).toBe(403);
 expect(fetcher).toHaveBeenCalledTimes(4);
 expect(writes).toEqual([{action:'start',message:'Find contacts',clientOperationId:operation.id},{action:'send',taskId,savedWork:true,clientOperationId:operation.id}]);
});
it('reads only the native task board when chat is watching one outreach task',async()=>{
 const fixture={id:'task-one',status:'running'};
 const fetcher=host(path=>{expect(path).toBe('/api/world/concierge/tasks');return Response.json({ok:true,tasks:[fixture]});});
 const response=await relayTwinWorkspace(request({action:'work',view:'tasks'}));
 expect(await response.json()).toEqual({ok:true,tasks:[fixture]});expect(fetcher).toHaveBeenCalledTimes(2);
});
it('does not borrow another owner and refuses arbitrary destinations, ambient credentials and unexpected fields',async()=>{const fetcher=host(()=>{throw Error('No native request');},'other');expect((await relayTwinWorkspace(request({action:'inspect'}))).status).toBe(403);expect(fetcher).toHaveBeenCalledTimes(1);fetcher.mockClear();for(const req of [request({action:'delete'}),request({action:'inspect',path:'/api/other'}),request({action:'inspect'},{cookie:'ambient'}),request({action:'inspect'},{origin:'https://other.example'})])expect((await relayTwinWorkspace(req)).status).toBeGreaterThanOrEqual(400);expect(fetcher).not.toHaveBeenCalled();});
it('keeps the exact native settings operation, and never repeats a possible write after a lost response',async()=>{const fetcher=host((path,init)=>{expect(path).toBe('/api/world/agent');expect(JSON.parse(String(init.body))).toEqual({configurationPatch:{displayName:'Studio'},clientOperationId:operation.id,quoteExpiresAt:operation.quoteExpiresAt});throw Error('Lost response');});const response=await relayTwinWorkspace(request({action:'save',patch:{displayName:'Studio'},operation}));expect(response.status).toBe(503);expect(fetcher).toHaveBeenCalledTimes(2);});
it('passes the selected Twin image through the native multipart portrait operation without changing the profile image',async()=>{const file=new File(['synthetic portrait'],'portrait.png',{type:'image/png'}),form=new FormData();form.set('input',JSON.stringify({accountUid:uid,continuation,action:'portrait',style:'illustrated',prompt:'Calm',operation}));form.set('image',file);const fetcher=host(async(path,init)=>{expect(path).toBe('/api/world/avatar/generate');expect(init.body).toBeInstanceOf(FormData);const sent=init.body as FormData;expect(await (sent.get('image') as File).text()).toBe('synthetic portrait');expect(sent.get('clientOperationId')).toBe(operation.id);return Response.json({ok:true,avatar:{ownerUserId:uid,avatarId:'portrait'}});});const response=await relayTwinWorkspace(new Request('https://bankeiz.com/api/bank/twin-workspace',{method:'POST',headers:{origin:'https://bankeiz.com'},body:form}));expect(response.status).toBe(200);expect(fetcher).toHaveBeenCalledTimes(2);});

it('answers a chat work lookup from native tasks without requesting the dashboard',async()=>{
 const task={id:'task-one',status:'running'};
 const fetcher=host(path=>{expect(path).toBe('/api/world/concierge/tasks');return Response.json({ok:true,tasks:[task]});});
 const response=await relayTwinWorkspace(request({action:'work',view:'summary'}));
 expect(await response.json()).toEqual({ok:true,tasks:[task],campaigns:[]});
 expect(fetcher).toHaveBeenCalledTimes(2);
 expect(String(fetcher.mock.calls[1][0])).toContain('/api/world/concierge/tasks?view=retained');
});
it.each(['empty','unavailable'])('falls back to saved campaigns when the task board is %s',async board=>{
 const campaign={id:'campaign-one',status:'waiting'};
 const fetcher=host(path=>path.endsWith('/tasks')
  ? board==='empty'?Response.json({ok:true,tasks:[]}):Response.json({ok:false},{status:503})
  : Response.json({ok:true,campaigns:[campaign]}));
 const response=await relayTwinWorkspace(request({action:'work',view:'summary'}));
 expect(await response.json()).toEqual({ok:true,tasks:[],campaigns:[campaign]});
 expect(fetcher).toHaveBeenCalledTimes(3);
 expect(new URL(String(fetcher.mock.calls[2][0])).search).toBe('');
});
it('reports an unavailable read when the task board fails and no campaign is returned',async()=>{
 host(path=>path.endsWith('/tasks')?Response.json({ok:false},{status:503}):Response.json({ok:true,campaigns:[]}));
 expect((await relayTwinWorkspace(request({action:'work',view:'summary'}))).status).toBe(503);
});

it('passes saved work management to the exact authenticated task and refuses a substituted owner',async()=>{
 const taskId='22222222-2222-4222-8222-222222222222';
 const fetcher=host((path,init)=>{
  expect(path).toBe('/api/world/concierge/tasks');
  expect(init.method).toBe('POST');
  expect(JSON.parse(String(init.body))).toEqual({action:'archive',taskId,savedWork:true,clientOperationId:operation.id});
  return Response.json({ok:true,task:{id:taskId},archived:true});
 });
 const input={action:'manage-work',workAction:'archive',taskId,operation};
 expect(await (await relayTwinWorkspace(request(input))).json()).toMatchObject({ok:true,archived:true});
 expect((await relayTwinWorkspace(request({...input,ownerUserId:'someone-else'}))).status).toBe(400);
 expect(fetcher).toHaveBeenCalledTimes(2);
});

it('restricts connection commands to the continued owner and one private route',async()=>{
 const command={op:'list'};
 host((path,init)=>{
  expect(path).toBe('/api/world/connections');
  expect(new Headers(init.headers).get('x-receiz-connections')).toBe('1');
  expect(JSON.parse(String(init.body))).toEqual(command);
  return Response.json({ok:true,owner:uid,links:[]});
 });
 const response=await relayTwinWorkspace(request({action:'connections',command}));
 expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toContain('no-store');
 host(()=>Response.json({ok:true,owner:'someone-else'}));
 expect((await relayTwinWorkspace(request({action:'connections',command}))).status).toBe(403);
 expect((await relayTwinWorkspace(request({action:'connections',command:{op:'proxy'}}))).status).toBe(400);
});

it('only expands the private body limit for continued owner chat uploads',async()=>{
 const command={op:'chat-put',encoded:'a'.repeat(90000)};
 const headers={'x-bankeiz-chat-upload':'1'};
 const fetcher=host((path,init)=>{
  expect(path).toBe('/api/world/connections');
  expect(new Headers(init.headers).get('x-receiz-chat-upload')).toBe('1');
  expect(JSON.parse(String(init.body))).toEqual(command);
  return Response.json({ok:true,owner:uid});
 });
 expect((await relayTwinWorkspace(request({action:'connections',command},headers))).status).toBe(200);
 expect((await relayTwinWorkspace(request({action:'connections',command:{...command,op:'ask'}},headers))).status).toBe(400);
 expect((await relayTwinWorkspace(request({action:'connections',command}))).ok).toBe(false);
 expect(fetcher).toHaveBeenCalledTimes(2);
 host(()=>Response.json({ok:true,owner:uid}),'22222222-2222-4222-8222-222222222222');
 expect((await relayTwinWorkspace(request({action:'connections',command},headers))).status).toBe(403);
});
