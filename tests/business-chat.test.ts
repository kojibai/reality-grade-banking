import {expect,it,vi} from 'vitest';
import {createBusinessChat} from '../src/receiz/business-chat';
it('keeps each concurrent seal and publish workflow bound to its exact Original',async()=>{
 let release!:()=>void,retaining!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;}),started=new Promise<void>(resolve=>{retaining=resolve;}),a=new File(['A'],'A.receiz'),b=new File(['B'],'B.receiz'),publish=vi.fn(async(_source:File)=>({status:'published'}));
 const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({sealObject:async(draft:{title:string})=>({original:draft.title==='A'?a:b,view:{title:draft.title}}),publishObject:publish}) as never,retainOriginal:async file=>{if(file===a){retaining();await gate;}},setup:async()=>({}) as never,dns:async()=>({}) as never});
 const seal=(title:string)=>({tool:'business_seal_object',args:{title,description:title,longForm:title,kind:'moment'}});
 const first=chat.execute('concurrent-A',[seal('A'),{tool:'business_publish_object',args:{}}]);await started;
 await chat.execute('concurrent-B',[seal('B')]);release();await first;
 expect(publish).toHaveBeenCalledExactlyOnceWith(a);
 await chat.execute('publish-latest',[{tool:'business_publish_object',args:{}}]);expect(publish.mock.calls.at(-1)?.[0]).toBe(b);
});
it('keeps the latest submitted seal selected when older work reaches its seal later',async()=>{
 let release!:()=>void,started!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;}),waiting=new Promise<void>(resolve=>{started=resolve;}),a=new File(['A'],'A.receiz'),b=new File(['B'],'B.receiz'),publish=vi.fn(async(_source:File)=>({status:'published'}));
 const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({updateProfile:async()=>{started();await gate;return{profilePath:'/owner'};},sealObject:async(draft:{title:string})=>({original:draft.title==='A'?a:b,view:{title:draft.title}}),publishObject:publish}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});
 const seal=(title:string)=>({tool:'business_seal_object',args:{title,description:title,longForm:title,kind:'moment'}});
 const first=chat.execute('workflow-A',[{tool:'business_update_profile',args:{patch:{bio:'A'}}},seal('A')]);await waiting;await chat.execute('workflow-B',[seal('B')]);release();await first;
 await chat.execute('publish-latest',[{tool:'business_publish_object',args:{}}]);expect(publish).toHaveBeenCalledExactlyOnceWith(b);
});
it('runs an actual profile update once per retained native response and returns a concise confirmed receipt',async()=>{const update=vi.fn(async()=>({accountUid:'owner',profilePath:'/owner',profile:{}}));const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({updateProfile:update}) as never,setup:async()=>({execute:vi.fn()}) as never,dns:async()=>({}) as never});const action={tool:'business_update_profile',args:{patch:{bio:'My work'}}};const one=await chat.execute('response-1',[action]),two=await chat.execute('response-1',[action]);expect(one).toEqual(two);expect(one[0]).toMatchObject({status:'accepted',title:'Profile saved'});expect(update).toHaveBeenCalledOnce();});
it('never supplies fake files, crosses identity or executes unknown tool names',async()=>{const profile=vi.fn();let open=true;const chat=createBusinessChat({accountUid:'owner',assertOpen(){if(!open)throw Error('closed');},profile,setup:async()=>({}) as never,dns:async()=>({}) as never});expect((await chat.execute('response-1',[{tool:'business_set_profile_image',args:{kind:'avatar'}}]))[0].status).toBe('needs-file');expect(profile).not.toHaveBeenCalled();expect((await chat.execute('response-2',[{tool:'pay',args:{}}]))[0].status).toBe('refused');open=false;await expect(chat.execute('response-3',[])).rejects.toThrow('closed');});
it('an ambiguous result is retained without retrying the action',async()=>{const update=vi.fn(async()=>{throw Error('lost response');});const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({updateProfile:update}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});const action={tool:'business_update_profile',args:{patch:{bio:'My work'}}};expect((await chat.execute('result-1',[action]))[0].status).toBe('unknown');await chat.execute('result-1',[action]);expect(update).toHaveBeenCalledOnce();});

it('resumes only the pending connection action, keeping completed effects and unknown outcomes retained',async()=>{
 const {BusinessDnsConnectionRequired}=await import('../src/receiz/business-dns-tools');let connected=false;const update=vi.fn(async()=>({accountUid:'owner',profilePath:'/owner',profile:{}})),configure=vi.fn(async()=>{if(!connected)throw new BusinessDnsConnectionRequired({label:'Connect Cloudflare',href:'https://vercel.com/connect/approve'});return{status:'live',hostname:'example.com',summary:'Confirmed live',steps:[],connectionOptions:[],verificationRecords:[],warning:null,liveUrl:'https://example.com'};});const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({updateProfile:update}) as never,setup:async()=>({}) as never,dns:async()=>({configure}) as never});
 const result=await chat.execute('request-001',[{tool:'business_update_profile',args:{patch:{bio:'My work'}}},{tool:'business_dns_configure',args:{mode:'automatic',provider:'cloudflare'}}]);expect(result.map(row=>row.status)).toEqual(['accepted','connect']);connected=true;const resumed=await chat.resume('request-001');expect(resumed.map(row=>row.status)).toEqual(['accepted','accepted']);await chat.resume('request-001');expect(update).toHaveBeenCalledOnce();expect(configure).toHaveBeenCalledTimes(2);
});

it('stops a dependent action sequence after an unknown seal, so it cannot publish an older Original',async()=>{const publish=vi.fn(),seal=vi.fn(async()=>{throw Error('seal not confirmed');});const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({sealObject:seal,publishObject:publish}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});const receipts=await chat.execute('request-002',[{tool:'business_seal_object',args:{title:'New work',description:'New',longForm:'Text',kind:'moment'}},{tool:'business_publish_object',args:{}}]);expect(receipts).toHaveLength(1);expect(receipts[0].status).toBe('unknown');expect(publish).not.toHaveBeenCalled();});

it('publishes the explicitly attached verified Original rather than an earlier sealed object',async()=>{const old=new File(['A'],'A.receiz'),chosen=new File(['B'],'B.receiz'),publish=vi.fn(async()=>({status:'published',sourceDigest:'a'.repeat(64),showcaseArtifactDigest:'b'.repeat(64),operationCount:1,visibleChildCount:1}));const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({sealObject:async()=>({original:old,view:{status:'sealed',title:'A',sourceDigest:'a'.repeat(64)}}),publishObject:publish}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});await chat.execute('request-003',[{tool:'business_seal_object',args:{title:'A',description:'A',longForm:'A',kind:'moment'}}]);chat.selectFiles([chosen]);await chat.execute('request-004',[{tool:'business_publish_object',args:{}}]);expect(publish).toHaveBeenCalledExactlyOnceWith(chosen);});

it('cannot publish a prior moment after a newer sealing intent is unconfirmed',async()=>{const original=new File(['A'],'A.receiz'),publish=vi.fn(),seal=vi.fn().mockResolvedValueOnce({original,view:{status:'sealed',title:'A',sourceDigest:'a'.repeat(64)}}).mockRejectedValueOnce(Error('B unknown'));const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({sealObject:seal,publishObject:publish}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});for(const title of ['A','B'])await chat.execute('request-'+title+'01',[{tool:'business_seal_object',args:{title,description:title,longForm:title,kind:'moment'}}]);const result=await chat.execute('request-publish',[{tool:'business_publish_object',args:{}}]);expect(result[0].status).toBe('needs-file');expect(publish).not.toHaveBeenCalled();});

it('keeps a confirmed DNS receipt on its original hostname when the saved domain changes during monitoring',async()=>{const original={status:'waiting' as const,hostname:'studio.example.com',provider:'Namecheap',connectionOptions:[],verificationRecords:[],steps:[],summary:'Waiting for DNS',warning:null,liveUrl:null,providerResult:{status:'applied' as const,records:[]}},check=vi.fn(),updates:import('../src/receiz/business-chat').BusinessChatReceipt[][]=[];const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:async()=>({}) as never,setup:async()=>({}) as never,dns:async()=>({configure:async()=>original,inspect:async()=>({...original,hostname:'other.example.com'}),check}) as never});const actions=[{tool:'business_dns_configure',args:{mode:'automatic'}}];await chat.execute('request-domain-change',actions);await chat.monitorDomain('request-domain-change',{signal:new AbortController().signal,onUpdate:rows=>updates.push(rows)});const result=(await chat.execute('request-domain-change',actions))[0];expect(result.status).toBe('refused');expect(result.domain?.hostname).toBe('studio.example.com');expect(result.summary).toContain('other.example.com');expect(result.domainChecking).toBe(false);expect(updates.every(rows=>rows.every(row=>row.domain?.hostname==='studio.example.com'))).toBe(true);expect(check).not.toHaveBeenCalled();});

it('exposes an exact native tool review and only the human callback executes it once',async()=>{const {createNativeReceizTools}=await import('../src/receiz/native-receiz-tools');const request=vi.fn(async(_path:string,init?:RequestInit)=>{const body=JSON.parse(init!.body as string);return Response.json({jsonrpc:'2.0',id:body.id,result:body.method==='tools/list'?{tools:[{name:'receiz_app_apply',description:'Apply reviewed change',inputSchema:{type:'object'},annotations:{readOnlyHint:false}}]}:{content:[{type:'text',text:'Actual native result'}],_meta:{private:'never shared'}}});}),native=createNativeReceizTools({request,assertOpen(){}}),chat=createBusinessChat({accountUid:'owner',assertOpen(){},receizTools:async()=>native,profile:async()=>({}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});const actions=[{tool:'business_receiz_call',args:{name:'receiz_app_apply',arguments:{contract:'chosen'}}}];const proposed=await chat.execute('native-tool-request',actions);expect(proposed[0].status).toBe('review');expect(request).toHaveBeenCalledTimes(1);const applied=await chat.resolveReceizAction('native-tool-request',proposed[0].id,'approve');expect(applied[0].status).toBe('accepted');expect(applied[0].details).toContain('Actual native result');expect(applied[0].details).not.toContain('never shared');await chat.resolveReceizAction('native-tool-request',proposed[0].id,'approve');expect(request).toHaveBeenCalledTimes(2);});

it('hands a lead research task to the existing World runtime once and keeps start distinct from completion',async()=>{
 const task=vi.fn(async()=>({ok:true,task:{id:'actual-task',status:'planning',summary:'Preparing the research'}}));
 const chat=createBusinessChat({accountUid:'owner',assertOpen(){},twinWorkspace:async()=>({task,inspectWork:vi.fn()}) as never,profile:async()=>({}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});
 const action={tool:'business_start_task',args:{prompt:'Find suitable launch contacts and prepare a campaign'}};const first=await chat.execute('lead-research-request',[action]);await chat.execute('lead-research-request',[action]);expect(task).toHaveBeenCalledExactlyOnceWith(action.args.prompt);expect(first[0]).toMatchObject({title:'Your work has started',summary:'Preparing the research',workTaskId:'actual-task',workTerminal:false,workTask:{status:'planning'}});expect(first[0].details).toBeUndefined();
});

it('validates a proposed document and returns it for review without creating a file',async()=>{
 const profiles=vi.fn();const chat=createBusinessChat({accountUid:'owner',assertOpen(){},profile:profiles,setup:async()=>({}) as never,dns:async()=>({}) as never});
 const draft={kind:'document',title:'Launch brief',summary:'A plan for launch.',sections:[{heading:'Timing',body:'Agree a date.'}],tables:[]};
 const [receipt]=await chat.execute('document-review-01',[{tool:'business_prepare_document',args:{format:'pdf',draft}}]);
 expect(receipt).toMatchObject({status:'review',documentDraft:{format:'pdf',draft}});expect(profiles).not.toHaveBeenCalled();
 const [invalid]=await chat.execute('document-review-02',[{tool:'business_prepare_document',args:{format:'pdf',draft:{...draft,signature:'fake'}}}]);
 expect(invalid.status).toBe('refused');expect(profiles).not.toHaveBeenCalled();
});

it('updates every task started by the same request and stops only after all of them finish',async()=>{
 let changed!:(value:any)=>void;const stop=vi.fn(),watchWork=vi.fn((callback:any)=>{changed=callback;return stop;}),task=vi.fn().mockResolvedValueOnce({ok:true,task:{id:'task-one'}}).mockResolvedValueOnce({ok:true,task:{id:'task-two'}});
 const chat=createBusinessChat({accountUid:'owner',assertOpen(){},twinWorkspace:async()=>({task,watchWork}) as never,profile:async()=>({}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});
 const actions=[{tool:'business_start_task',args:{prompt:'First research task'}},{tool:'business_start_task',args:{prompt:'Second research task'}}];await chat.execute('multi-task-request',actions);
 const updates:any[]=[];const pending=chat.monitorWork('multi-task-request',{signal:new AbortController().signal,onUpdate:rows=>updates.push(rows)});await vi.waitFor(()=>expect(watchWork).toHaveBeenCalledOnce());
 changed({tasks:[{id:'task-one',status:'completed',summary:'First complete'},{id:'task-two',status:'running',summary:'Second in progress'}],campaigns:[]});expect(stop).not.toHaveBeenCalled();
 changed({tasks:[{id:'task-one',status:'completed',summary:'First complete'},{id:'task-two',status:'completed',summary:'Second complete'}],campaigns:[]});await pending;
 expect(updates.at(-1).map((r:any)=>[r.workTaskId,r.workTerminal,r.summary])).toEqual([['task-one',true,'First complete'],['task-two',true,'Second complete']]);expect(stop).toHaveBeenCalledOnce();expect(watchWork).toHaveBeenCalledOnce();expect(task).toHaveBeenCalledTimes(2);
});

it('shows saved campaign work when a worker returns no active tasks, without another request',async()=>{
 const work=vi.fn(async()=>({tasks:[],campaigns:[{
  id:'campaign-01',title:'Launch outreach',status:'waiting',channel:'email',
  latestRunSummary:'Three messages sent.',nextAction:'Watch for replies.',
  recentRuns:[{id:'run-1',kind:'dispatch',status:'completed',summary:'Messages accepted.'}],
  metrics:{deliveredCount:3,repliedCount:1},
 }]}));
 const chat=createBusinessChat({accountUid:'owner',assertOpen(){},twinWorkspace:async()=>({inspectWork:work}) as never,profile:async()=>({}) as never,setup:async()=>({}) as never,dns:async()=>({}) as never});
 expect((await chat.execute('inspect-work-01',[{tool:'business_inspect_work',args:{}}]))[0]).toMatchObject({
  status:'accepted',summary:'Latest saved campaign updates.',workTasks:[{
   id:'campaign:campaign-01',status:'waiting',summary:'Three messages sent.',nextAction:'Watch for replies.',
   updates:[{id:'run-1',message:'Messages accepted.'}],
   results:['Sent: 3','Replies: 1'],
  }],
 });
 expect(work).toHaveBeenCalledExactlyOnceWith();
});
