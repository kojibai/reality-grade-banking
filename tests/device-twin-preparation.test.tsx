// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {deviceMessages,useDeviceTwin} from '../src/features/messages/useDeviceTwin';

it('keeps constrained chat light and stops a pending shared worker on exit or Data Saver',async()=>{
 const root=createRoot(document.createElement('div'));
 const owner={},workers:Array<{terminate:ReturnType<typeof vi.fn>}>=[];
 const connection=Object.assign(new EventTarget(),{saveData:false,type:'wifi'});
 const browser={gpu:{},connection,onLine:true,deviceMemory:2};
 vi.stubGlobal('navigator',browser);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('isSecureContext',true);
 vi.stubGlobal('Worker',class{
  terminate=vi.fn();
  constructor(){workers.push(this);}
 });
 vi.stubGlobal('requestIdleCallback',(fn:()=>void)=>setTimeout(fn,0));
 vi.stubGlobal('cancelIdleCallback',clearTimeout);
 vi.useFakeTimers();
 function Chat(){useDeviceTwin(true,owner,'private');return <p>Chat</p>;}
 async function render(count:number){
  await act(async()=>root.render(<>{Array.from({length:count},(_,i)=><Chat key={i}/>)}</>));
  await vi.advanceTimersByTimeAsync(80);
 }
 try{
  await render(1);
  expect(workers).toHaveLength(0);
  await render(0);
  Object.assign(browser,{deviceMemory:undefined,maxTouchPoints:5});
  await render(1);
  expect(workers).toHaveLength(0);
  await render(0);
  // A partial Cache Storage entry and offline state are not spare RAM.
  Object.assign(browser,{onLine:false});
  await render(1);
  expect(workers).toHaveLength(0);
  await render(0);
  Object.assign(browser,{onLine:true,deviceMemory:4});
  await render(1);
  expect(workers).toHaveLength(0);
  await render(0);
  Object.assign(browser,{maxTouchPoints:0});
  await render(2);
  expect(workers).toHaveLength(1);
  await render(1);
  expect(workers[0].terminate).not.toHaveBeenCalled();
  connection.saveData=true;
  connection.dispatchEvent(new Event('change'));
  await vi.advanceTimersByTimeAsync(80);
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  connection.saveData=false;
  connection.dispatchEvent(new Event('change'));
  await vi.advanceTimersByTimeAsync(80);
  expect(workers).toHaveLength(2);
  await render(0);
  expect(workers[1].terminate).toHaveBeenCalledOnce();
 }finally{
  act(()=>root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
 }
});

it('starts touch preparation only on a useful turn and releases a reply that finishes hidden',async()=>{
 const owner={},root=createRoot(document.createElement('div')),terminate=vi.fn(),commit=vi.fn();
 let compose!:ReturnType<typeof useDeviceTwin>['compose'],worker!:Worker;
 vi.stubGlobal('navigator',{gpu:{},onLine:true,maxTouchPoints:5});
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('isSecureContext',true);
 vi.stubGlobal('Worker',class{
  terminate=terminate;
  postMessage=vi.fn();
  constructor(){worker=this as unknown as Worker;}
 });
 vi.stubGlobal('requestIdleCallback',(fn:()=>void)=>setTimeout(fn,0));
 vi.stubGlobal('cancelIdleCallback',clearTimeout);
 vi.useFakeTimers();
 function Chat(){compose=useDeviceTwin(true,owner,'private').compose;return null;}
 const ask=()=>compose({id:'1',question:'Help with a plan'},[],null,commit);
 try{
  await act(async()=>root.render(<Chat/>));
  await vi.advanceTimersByTimeAsync(5000);
  expect(worker).toBeUndefined();
  act(ask);
  await vi.advanceTimersByTimeAsync(80);
  await act(async()=>{worker.onmessage!(new MessageEvent('message',{data:{type:'ready'}}));});
  // A first question still on screen runs automatically once ready.
  expect(worker.postMessage).toHaveBeenCalledOnce();
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(terminate).not.toHaveBeenCalled();
  await act(async()=>{worker.onmessage!(new MessageEvent('message',{data:{type:'done',value:'First step'}}));});
  expect(commit).toHaveBeenCalledWith('First step');
  expect(terminate).toHaveBeenCalledOnce();
  hidden.mockRestore();
 }finally{
  act(()=>root.unmount());
  vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals();
 }
});

it('stays inside the previous prompt budget, keeps complete pairs and respects a topic reset',()=>{
 const rows=Array.from({length:20},(_,i)=>({id:String(i),question:'Prompt '+i,answer:'Answer '+i}));
 const ask=(q:string)=>deviceMessages(q,rows,null).history;
 expect(ask('Continue')).toHaveLength(24);
 expect(ask('Continue')[0].content).toBe('Prompt 8');
 expect(ask('New topic. Why is the sky blue?')).toHaveLength(0);
 rows[17].question='Switch topics. Tell me about coral';
 expect(ask('Continue')).toHaveLength(6);
 rows[19].answer='x'.repeat(1200);rows[18].answer='y'.repeat(1200);
 rows[17].question='z'.repeat(1200);rows[17].answer='a'.repeat(1200);
 expect(ask('Continue')).toHaveLength(4);
 expect(deviceMessages('More', [{...rows[18],recordId:'private'},{...rows[19],offer:true}],null).history).toEqual([]);
});

it('serializes a follow-up against the completed reply and drops deferred work on a thread switch',async()=>{
 const root=createRoot(document.createElement('div')),owner={},commit=vi.fn(),post=vi.fn();
 let hook!:ReturnType<typeof useDeviceTwin>,worker!:Worker;
 vi.stubGlobal('navigator',{gpu:{},onLine:true,maxTouchPoints:0});
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('isSecureContext',true);
 vi.stubGlobal('Worker',class{
  terminate=vi.fn();
  postMessage=post;
  constructor(){worker=this as unknown as Worker;}
 });
 vi.stubGlobal('requestIdleCallback',(fn:()=>void)=>setTimeout(fn,0));
 vi.stubGlobal('cancelIdleCallback',clearTimeout);
 vi.useFakeTimers();
 function Chat({id}:{id:string}){hook=useDeviceTwin(true,owner,id);return null;}
 const emit=(type:string,value?:string)=>act(async()=>{worker.onmessage!(new MessageEvent('message',{data:{type,value}}));});
 try{
  await act(async()=>root.render(<Chat id="a"/>));
  await vi.advanceTimersByTimeAsync(100);
  await emit('ready');
  const row={id:'1',question:'Ask me one question at a time.',answer:'initial'};
  act(()=>hook.compose(row,[],null,text=>{row.answer=text;}));
  act(()=>hook.compose({id:'2',question:'Go deeper'},()=>[row],null,commit));
  expect(post).toHaveBeenCalledOnce();
  await emit('done','What do you want? What else?');
  expect(row.answer).toBe('What do you want?');
  expect(post.mock.calls[1][0].at(-2)).toEqual({role:'assistant',content:row.answer});
  act(()=>hook.compose({id:'3',question:'Continue'},[],null,commit));
  await act(async()=>root.render(<Chat id="b"/>));
  await emit('done','From the prior thread');
  expect(commit).not.toHaveBeenCalled();
  expect(post.mock.calls.filter(([v])=>v!==null)).toHaveLength(2);
 }finally{
  act(()=>root.unmount());vi.useRealTimers();vi.unstubAllGlobals();
 }
});

it.each([['iPhone','Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X)'],['MacIntel','Mozilla/5.0 (Macintosh; Intel Mac OS X)']])('answers free turns on %s without reopening an idle model after resume',async(platform,userAgent)=>{
 const owner={},root=createRoot(document.createElement('div')),commit=vi.fn(),terminate=vi.fn(),created=vi.fn();
 let worker!:Worker,compose!:ReturnType<typeof useDeviceTwin>['compose'];
 vi.stubGlobal('navigator',{gpu:{},onLine:true,platform,userAgent,maxTouchPoints:5});
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('isSecureContext',true);
 vi.stubGlobal('Worker',class{
  terminate=terminate;postMessage=vi.fn();
  constructor(){created();worker=this as unknown as Worker;}
 });
 vi.stubGlobal('requestIdleCallback',(fn:()=>void)=>setTimeout(fn,0));
 vi.stubGlobal('cancelIdleCallback',clearTimeout);
 vi.useFakeTimers();
 function Chat(){compose=useDeviceTwin(true,owner,'private').compose;return null;}
 try{
  await act(async()=>root.render(<Chat/>));
  await vi.advanceTimersByTimeAsync(5000);
  expect(created).not.toHaveBeenCalled();
  act(()=>compose({id:'1',question:'Help me draft a plan'},[],null,commit));
  await vi.advanceTimersByTimeAsync(80);
  await act(async()=>{worker.onmessage!(new MessageEvent('message',{data:{type:'ready'}}));});
  expect(worker.postMessage).toHaveBeenCalledOnce();
  await act(async()=>{worker.onmessage!(new MessageEvent('message',{data:{type:'done',value:'Draft'}}));});
  expect(commit).toHaveBeenCalledWith('Draft');
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(terminate).toHaveBeenCalledOnce();
  hidden.mockRestore();
  for(let i=0;i<30;i++){
   window.dispatchEvent(new Event('online'));
   document.dispatchEvent(new Event('visibilitychange'));
   await vi.advanceTimersByTimeAsync(100);
  }
  expect(created).toHaveBeenCalledOnce();
 }finally{act(()=>root.unmount());vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals();}
});
