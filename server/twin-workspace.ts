import {readJson,freshCookie,continuationProof} from './business-setup.js';
const origin='https://receiz.com',uuid=/^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const failure=(error:string,status=503)=>Response.json({ok:false,error},{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
/** Named operations only, using the existing Identity Seal continuation and
 * native owner routes. No private owner or transport is chosen by model args. */
export async function relayTwinWorkspace(request:Request):Promise<Response>{
 const url=new URL(request.url),authorization=request.headers.get('authorization');
 if(request.method!=='POST'||url.search||request.headers.get('origin')!==url.origin||request.headers.has('cookie')||authorization!==null&&!/^Bearer [-A-Za-z0-9._~+/=]{1,4096}$/.test(authorization))return failure('twin_workspace_request_refused',403);
 try{
  let input:Record<string,unknown>,file:File|undefined;
  if(request.headers.get('content-type')?.startsWith('multipart/form-data')){
   const reader=request.body?.getReader();if(!reader)return failure('twin_workspace_input_invalid',400);const chunks:Uint8Array[]=[];let size=0;
   try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4*1024*1024)return failure('twin_image_capacity',413);chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length;}
   const form=await new Request(request.url,{method:'POST',headers:{'content-type':request.headers.get('content-type')!},body}).formData();
   if([...form.keys()].some(key=>!['input','image'].includes(key))||form.getAll('input').length!==1||form.getAll('image').length!==1)return failure('twin_workspace_input_invalid',400);
   input=JSON.parse(String(form.get('input')));const image=form.get('image');if(!(image instanceof File)||!image.type.startsWith('image/')||!image.size||image.size>3_500_000)return failure('twin_image_invalid',400);file=image;
  }else{if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return failure('twin_workspace_input_invalid',400);const upload=request.headers.get('x-bankeiz-chat-upload')==='1';input=await readJson(request,upload?1100000:64*1024);
   if(upload&&(input.action!=='connections'||!record(input.command)||input.command.op!=='chat-put'))return failure('connection_input_invalid',400);}
  if(!record(input)||Object.keys(input).some(key=>!['accountUid','continuation','action','patch','style','prompt','operation','view','taskId','workAction','command'].includes(key))||typeof input.accountUid!=='string'||!uuid.test(input.accountUid)||!['inspect','save','portrait','mind','work','task','manage-work','connections'].includes(String(input.action)))return failure('twin_workspace_input_invalid',400);
  const action=String(input.action),write=['save','portrait','task','manage-work'].includes(action),op=input.operation;
  const brandedOutreach=action==='task'||action==='manage-work'&&input.workAction==='send';
  if((action==='connections')!==Object.hasOwn(input,'command'))return failure('connection_input_invalid',400);
  if(authorization&&!brandedOutreach)return failure('twin_workspace_request_refused',403);
  if(input.view!==undefined&&(action!=='work'||(input.view!=='tasks'&&input.view!=='summary')))return failure('twin_workspace_input_invalid',400);
  if(write&&(!record(op)||Object.keys(op).some(key=>!['id','quoteExpiresAt'].includes(key))||typeof op.id!=='string'||!/^[A-Za-z0-9:_-]{8,100}$/.test(op.id)||typeof op.quoteExpiresAt!=='string'||!Number.isFinite(Date.parse(op.quoteExpiresAt))))return failure('twin_workspace_operation_required',400);
  if(action==='save'&&!record(input.patch)||action==='portrait'&&(!file||!['photoreal','illustrated','stylized-3d','sigil-born'].includes(String(input.style))||typeof input.prompt!=='string'||input.prompt.length>2400)||action==='task'&&(typeof input.prompt!=='string'||!input.prompt.trim()||input.prompt.length>8000))return failure('twin_workspace_input_invalid',400);
  if(action==='manage-work'){
   if(typeof input.taskId!=='string'||!uuid.test(input.taskId)||!['review','continue','restart','send','archive'].includes(String(input.workAction))||input.patch!==undefined||input.style!==undefined||input.prompt!==undefined||file)return failure('twin_workspace_input_invalid',400);
  }else if(input.taskId!==undefined||input.workAction!==undefined)return failure('twin_workspace_input_invalid',400);
  if(!write&&(input.patch!==undefined||input.prompt!==undefined||input.style!==undefined||input.operation!==undefined||file))return failure('twin_workspace_input_invalid',400);
  const proof=continuationProof(input.continuation),signal=AbortSignal.any([request.signal,AbortSignal.timeout(action==='portrait'||action==='connections'&&record(input.command)&&input.command.op==='watch'?120_000:60_000)]),base={credentials:'omit' as const,redirect:'error' as const,signal};
  const continued=await fetch(origin+'/api/auth/receiz-id/continue',{...base,method:'POST',headers:{'content-type':'application/json'},body:proof});const admitted=await readJson(continued,4*1024*1024);
  if(!continued.ok||admitted.ok!==true||!record(admitted.session)||admitted.session.uid!==input.accountUid)return failure('twin_workspace_owner_mismatch',403);const cookie=freshCookie(continued.headers);if(!cookie)return failure('twin_workspace_session_unavailable',403);
  if(action==='connections'){
   const command=input.command;
   if(!record(command)||typeof command.op!=='string'||!['watch','list','older','record','link','unlink','begin','finish','connect','configure','remove','sync','import','plan','execute','retry','ask','invoice','chat-index','chat-get','chat-put','chat-search'].includes(command.op))return failure('connection_input_invalid',400);
   const watching=command.op==='watch';
   if(watching&&Object.keys(command).length!==1)return failure('connection_input_invalid',400);
   const response=await fetch(origin+'/api/world/connections',{...base,method:'POST',headers:{cookie,'content-type':'application/json','x-receiz-connections':'1',...(watching?{accept:'text/event-stream'}:{}),...(command.op==='chat-put'?{'x-receiz-chat-upload':'1'}:{})},body:JSON.stringify(command)});
   if(watching){
    if(!response.ok||!response.body||!response.headers.get('content-type')?.startsWith('text/event-stream')){
     await response.body?.cancel();return failure('connection_unavailable',503);
    }
    return new Response(response.body,{headers:{'content-type':'text/event-stream; charset=utf-8','cache-control':'private,no-store,no-transform','x-accel-buffering':'no'}});
   }
   const value=await readJson(response,3*1024*1024);
   if(!response.ok||value.ok!==true)return failure(typeof value.error==='string'&&/^[a-z_]{4,64}$/.test(value.error)?value.error:'connection_unavailable',400);
   if(value.owner!==input.accountUid)return failure('connection_owner_mismatch',403);
   return Response.json(value,{headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
  }
  const native=async(path:string,method='GET',body?:BodyInit)=>{const response=await fetch(origin+path,{...base,method,headers:{accept:'application/json',cookie,...(brandedOutreach&&authorization?{authorization}:{}),...(typeof body==='string'?{'content-type':'application/json'}:{})},...(body?{body}:{})});const result=await readJson(response,16*1024*1024);if(!response.ok||result.ok!==true)throw Error(typeof result.error==='string'?result.error:'twin_result_unconfirmed');return result;};
  let result:Record<string,unknown>;
  if(action==='inspect')result=await native('/api/world/agent');
  else if(action==='save')result=await native('/api/world/agent','PATCH',JSON.stringify({configurationPatch:input.patch,clientOperationId:(op as Record<string,unknown>).id,quoteExpiresAt:(op as Record<string,unknown>).quoteExpiresAt}));
  else if(action==='portrait'){const form=new FormData();form.set('image',file!);form.set('style',String(input.style));form.set('prompt',String(input.prompt));form.set('clientOperationId',String((op as Record<string,unknown>).id));form.set('quoteExpiresAt',String((op as Record<string,unknown>).quoteExpiresAt));result=await native('/api/world/avatar/generate','POST',form);}
  else if(action==='mind')result=await native('/api/world/twin-mind');
  else if(action==='work'&&input.view==='summary'){
   const current=await native('/api/world/concierge/tasks?view=retained').catch(()=>null);
   const tasks=Array.isArray(current?.tasks)?current.tasks:null;
   if(tasks?.length)result={ok:true,tasks,campaigns:[]};
   else{
    const saved=await native('/api/world/campaigns');
    if(!Array.isArray(saved.campaigns)||(!tasks&&!saved.campaigns.length))throw Error('twin_work_unavailable');
    result={ok:true,tasks:[],campaigns:saved.campaigns};
   }
  }
  else if(action==='work'&&input.view==='tasks'){const tasks=await native('/api/world/concierge/tasks?view=retained');result={ok:true,tasks:tasks.tasks};}
  else if(action==='work'){const [tasks,campaigns]=await Promise.all([native('/api/world/concierge/tasks?view=retained'),native('/api/world/campaigns?includeAttribution=1')]);result={ok:true,tasks:tasks.tasks,campaigns:campaigns.campaigns,attribution:campaigns.attribution};}
  else if(action==='manage-work')result=await native('/api/world/concierge/tasks','POST',JSON.stringify({action:input.workAction,taskId:input.taskId,savedWork:true,clientOperationId:(op as Record<string,unknown>).id}));
  else result=await native('/api/world/concierge/tasks','POST',JSON.stringify({action:'start',message:input.prompt,clientOperationId:(op as Record<string,unknown>).id}));
  return Response.json(result,{headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
 }catch(error){const code=error instanceof Error&&/^[a-zA-Z0-9_:-]{1,160}$/.test(error.message)?error.message:'twin_result_unconfirmed';return failure(code);}
}
