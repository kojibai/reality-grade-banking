// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {useDeviceTwin} from '../src/features/messages/useDeviceTwin';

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
  browser.deviceMemory=4;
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
