import {profileAvatarUrl} from './profile-avatar';
import {profileUsername} from './public-profile';
import {isActiveTwinWork,isTwinWorkAction,projectTwinWorkReview,projectTwinWorkTask,type TwinWorkAction} from './twin-work-display';
export type TwinAgent={version:number;agentId:string;ownerUserId:string;displayName:string;systemPersona:string;memoryScope:string;capabilities:string[];policy:Record<string,unknown>;updatedAt:string};
export type TwinPortrait={ownerUserId?:string;avatarId:string;avatarImageUrl:string;visualStyle?:string;sourceImageUrl?:string|null};
export type TwinSettings={profile:{userId:string;username:string;displayName?:string};agent:TwinAgent|null;avatar:TwinPortrait|null};
export const twinEmbedCode=(settings:TwinSettings)=>`<script src="https://receiz.com/receiz-twin-embed.js" data-username="${settings.profile.username}" async></script>`;
export type TwinWorkspaceRequest={action:'inspect'|'save'|'portrait'|'work'|'task'|'manage-work'|'connections';command?:Record<string,unknown>;taskId?:string;workAction?:TwinWorkAction;patch?:Record<string,unknown>;style?:string;prompt?:string;view?:'tasks'|'summary';operation?:{id:string;quoteExpiresAt:string}};
export type TwinWork={tasks:Record<string,unknown>[];campaigns:Record<string,unknown>[];attribution?:Record<string,unknown>};
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
/** Same owner, same native Twin. No reads until requested, no second settings
 * store, and no mutation retry with a replacement operation identifier. */
export function createTwinWorkspace(input:{accountUid:string;assertOpen():void;retainedSettings?:TwinSettings;onWork?(value:TwinWork&{ownerUid:string}):void;onSettings?(value:TwinSettings):void;onContacts?(owner:string,contacts:unknown[]):Promise<void>;request(input:TwinWorkspaceRequest,file?:File,signal?:AbortSignal):Promise<unknown>}){
 let heldSettings=input.retainedSettings?.profile.userId===input.accountUid?input.retainedSettings:null;
 let settings=heldSettings?Promise.resolve(heldSettings):undefined,work:Promise<TwinWork>|undefined,heldWork:TwinWork|null=null;
 let hasCampaigns=false,lastWorkVersion='';
 const versions=new WeakMap<TwinWork,string>();
 const workVersion=(value:TwinWork)=>{
  let version=versions.get(value);
  if(!version){
   version=JSON.stringify([value.tasks.map(row=>[row.id,row.updatedAt,row.status,row.contactsSyncedAt]),
     value.campaigns.map(row=>[row.id,row.updatedAt,row.latestRunAt]),value.attribution]);
   versions.set(value,version);
  }
  return version;
 };
 const retainWork=()=>{
  if(!input.onWork||!heldWork||!hasCampaigns)return;
  const version=workVersion(heldWork);
  if(version===lastWorkVersion)return;
  input.onWork({...heldWork,ownerUid:input.accountUid});lastWorkVersion=version;
 };
 const contactVersions=new Map<string,string>();let workReading:'tasks'|'full'|null=null,workIsComplete=false;
 let pending:{request:TwinWorkspaceRequest;file?:File}|undefined;
 function owner(value:unknown):TwinAgent|null{if(value===null)return null;if(!record(value)||value.ownerUserId!==input.accountUid||typeof value.agentId!=='string'||typeof value.displayName!=='string'||typeof value.systemPersona!=='string'||!Array.isArray(value.capabilities)||!record(value.policy))throw Error('TWIN_WORKSPACE_OWNER_MISMATCH');return value as TwinAgent;}
 function portrait(value:unknown):TwinPortrait|null{if(value===null)return null;if(!record(value)||value.ownerUserId!==input.accountUid||typeof value.avatarId!=='string'||typeof value.avatarImageUrl!=='string')throw Error('TWIN_WORKSPACE_OWNER_MISMATCH');const avatarImageUrl=profileAvatarUrl(value.avatarImageUrl);if(!avatarImageUrl)throw Error('TWIN_IMAGE_URL_INVALID');return{...value,avatarImageUrl,sourceImageUrl:profileAvatarUrl(value.sourceImageUrl)} as TwinPortrait;}
 async function read(request:TwinWorkspaceRequest,file?:File){input.assertOpen();const result=await input.request(request,file);input.assertOpen();if(!record(result)||result.ok!==true)throw Error(record(result)&&typeof result.error==='string'?result.error:'TWIN_RESULT_UNCONFIRMED');return result;}
 const load=()=>{input.assertOpen();return settings??=read({action:'inspect'}).then(result=>{const p=result.profile;if(!record(p)||p.userId!==input.accountUid||!profileUsername(p.username))throw Error('TWIN_WORKSPACE_OWNER_MISMATCH');heldSettings={profile:p as TwinSettings['profile'],agent:owner(result.agent),avatar:portrait(result.avatar)};input.onSettings?.(heldSettings);return heldSettings;}).catch(error=>{settings=undefined;throw error;});};
 async function apply(){if(!pending)throw Error('TWIN_CHANGE_MISSING');const held=pending;const result=await read(held.request,held.file),current=await load();input.assertOpen();
  if(held.request.action==='save')settings=Promise.resolve(heldSettings={...current,agent:owner(result.agent)});
  else if(held.request.action==='portrait')settings=Promise.resolve(heldSettings={...current,avatar:portrait(result.avatar)});
  if(heldSettings)input.onSettings?.(heldSettings);
  pending=undefined;return result;
 }
 async function change(request:TwinWorkspaceRequest,file?:File){input.assertOpen();if(pending)throw Error('TWIN_CHANGE_PENDING');await load();input.assertOpen();pending={request:{...request,operation:{id:crypto.randomUUID(),quoteExpiresAt:new Date(Date.now()+15*60_000).toISOString()}},...(file?{file}:{})};return apply();}
 async function keepContactUpdates(tasks:Record<string,unknown>[]){
  for(const task of tasks){if(typeof task.id!=='string'||typeof task.contactsSyncedAt!=='string'||!Array.isArray(task.contactUpdates)||contactVersions.get(task.id)===task.contactsSyncedAt)continue;await input.onContacts?.(input.accountUid,task.contactUpdates);input.assertOpen();contactVersions.set(task.id,task.contactsSyncedAt);}
 }
 async function loadWork(refresh=false,tasksOnly=false):Promise<TwinWork>{
  input.assertOpen();
  if(workReading){
   if(tasksOnly||workReading==='full')return work!;
   await work?.catch(()=>{});
   return loadWork(false,false);
  }
  if(refresh||!tasksOnly&&!workIsComplete)work=undefined;
  if(!work){workReading=tasksOnly?'tasks':'full';work=read({action:'work',...(tasksOnly?{view:'tasks'}:{})}).then(async result=>{
    if(!Array.isArray(result.tasks)||!result.tasks.every(record)||!tasksOnly&&(!Array.isArray(result.campaigns)||!result.campaigns.every(record)))throw Error('TWIN_WORK_UNAVAILABLE');
    await keepContactUpdates(result.tasks);
    input.assertOpen();workIsComplete=!tasksOnly;if(!tasksOnly)hasCampaigns=true;
    const campaigns=tasksOnly?heldWork?.campaigns??[]:result.campaigns,attribution=tasksOnly?heldWork?.attribution:result.attribution;
    heldWork={tasks:result.tasks,campaigns,...(record(attribution)?{attribution}:{})} as TwinWork;retainWork();return heldWork;
   }).catch(error=>{work=undefined;throw error;}).finally(()=>{workReading=null;});}return work;}
 const listeners=new Set<{next(value:TwinWork):void;error(cause:unknown):void;watchForTask?:boolean;version?:string}>();
 let timer:ReturnType<typeof setTimeout>|undefined,reading:'tasks'|'full'|null=null,queuedRefresh=false,failedReads=0,idleReads=0;
 const visible=()=>typeof document==='undefined'||document.visibilityState!=='hidden';
 async function tick(refresh=false){
  const tasksOnly=[...listeners].every(listener=>listener.watchForTask);
  if(reading){if(refresh||reading==='tasks'&&!tasksOnly)queuedRefresh=true;return;}
  if(!listeners.size||!visible())return;reading=tasksOnly?'tasks':'full';clearTimeout(timer);
  try{
   const value=await loadWork(refresh,tasksOnly),version=workVersion(value);
   failedReads=0;
   for(const listener of listeners)if(listener.version!==version){listener.version=version;listener.next(value);}
   const hasActiveWork=value.tasks.some(row=>isActiveTwinWork(row.status));
   idleReads=hasActiveWork?0:idleReads+1;
   if(listeners.size&&(hasActiveWork||idleReads<3&&[...listeners].some(listener=>listener.watchForTask)))timer=setTimeout(()=>void tick(true),4000);
  }catch(cause){
   for(const listener of listeners){listener.version=undefined;listener.error(cause);}
   if(listeners.size&&++failedReads<3)timer=setTimeout(()=>void tick(true),4000 * failedReads);
  }finally{reading=null;if(queuedRefresh){queuedRefresh=false;void tick(true);}}
 }
 const refresh=()=>{idleReads=0;failedReads=0;return tick(true);};
 const resume=()=>{clearTimeout(timer);if(visible())void refresh();};
 return{
  accountUid:input.accountUid,
  async watchConnections(signal:AbortSignal){
   input.assertOpen();
   const response=await input.request({action:'connections',command:{op:'watch'}},undefined,signal);
   input.assertOpen();
   if(!(response instanceof Response))throw Error('connection_unavailable');
   return response;
  },
  connections(command:Record<string,unknown>){return read({action:'connections',command});},
  knownSettings(){try{input.assertOpen();return heldSettings;}catch{return null;}},
  knownWork(){try{input.assertOpen();return heldWork;}catch{return null;}},
  settings:load,
  embed(){input.assertOpen();return load().then(twinEmbedCode);},
  save(patch:Record<string,unknown>){return change({action:'save',patch});},
  portrait(file:File,style:string,prompt:string){if(!file.type.startsWith('image/')||!file.size||file.size>3_500_000)return Promise.reject(Error('TWIN_IMAGE_INVALID'));return change({action:'portrait',style,prompt},file);},
  retry(){input.assertOpen();if(pending?.request.action!=='portrait')return Promise.reject(Error('TWIN_INSPECT_CURRENT_REQUIRED'));return apply();},
  pendingKind:()=>pending?.request.action,
  async refresh(){input.assertOpen();settings=undefined;const view=await load();if(pending?.request.action==='save')pending=undefined;return view;},
  hasPending:()=>!!pending,
  work:loadWork,
  async inspectWork():Promise<TwinWork>{
   const result=await read({action:'work',view:'summary'});
   if(!Array.isArray(result.tasks)||!result.tasks.every(record)||!Array.isArray(result.campaigns)||!result.campaigns.every(record))throw Error('TWIN_WORK_UNAVAILABLE');
   await keepContactUpdates(result.tasks);
   return {tasks:result.tasks,campaigns:result.campaigns};
  },
  refreshWork:refresh,
  watchWork(next:(value:TwinWork)=>void,error:(cause:unknown)=>void=()=>{},options?:{watchForTask?:boolean}){
   input.assertOpen();const listener={next,error,watchForTask:options?.watchForTask};listeners.add(listener);if(listeners.size===1&&typeof document!=='undefined')document.addEventListener('visibilitychange',resume);if(options?.watchForTask)idleReads=0;void tick();
   return()=>{listeners.delete(listener);if(!listeners.size){clearTimeout(timer);if(typeof document!=='undefined')document.removeEventListener('visibilitychange',resume);}};
  },
  async manageWork(taskId:string,action:TwinWorkAction,operationId:string=crypto.randomUUID()){
   if(!/^[0-9a-f-]{36}$/i.test(taskId)||!isTwinWorkAction(action))throw Error('TWIN_WORK_ACTION_INVALID');
   const result=await read({action:'manage-work',taskId,workAction:action,operation:{id:operationId,quoteExpiresAt:new Date(Date.now()+15*60_000).toISOString()}});
   if(!record(result.task)||result.task.id!==taskId)throw Error('TWIN_WORK_RESULT_UNCONFIRMED');
   if(action!=='review'){
    const next=result.task;
    if(heldWork)heldWork={...heldWork,tasks:result.archived===true?heldWork.tasks.filter(row=>row.id!==taskId):[next,...heldWork.tasks.filter(row=>row.id!==taskId)]};
    retainWork();if(!workReading)work=undefined;
    void refresh();
   }
   return {task:projectTwinWorkTask(result.task),archived:result.archived===true,review:record(result.review)?projectTwinWorkReview(result.review):undefined};
  },
  task(prompt:string){if(!prompt.trim()||prompt.length>8000)return Promise.reject(Error('TWIN_TASK_INVALID'));return read({action:'task',prompt,operation:{id:crypto.randomUUID(),quoteExpiresAt:new Date(Date.now()+15*60_000).toISOString()}}).then(result=>{if(!workReading)work=undefined;void refresh();return result;});},
 };
}
export type TwinWorkspace=ReturnType<typeof createTwinWorkspace>;
