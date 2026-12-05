// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {TwinWorkCard} from '../src/features/messages/TwinWorkCard';
import {createTwinWorkspace} from '../src/receiz/twin-workspace';
import {projectTwinWorkTask} from '../src/receiz/twin-work-display';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
it('reviews retained work in place, opens the existing contact and archives without resending',async()=>{
 const task={id:'22222222-2222-4222-8222-222222222222',title:'Studio prospects',status:'blocked',workActions:['review','send','archive'],stages:[{id:'research',status:'completed',label:'Find contacts'}]};
 const request=vi.fn(async(input:{workAction?:string})=>input.workAction==='review'
  ? {ok:true,task,review:{contacts:[{fullName:'Fixture Owner',company:'Fixture Studio',email:'owner@example.test',signal:'Matches the studio brief'}],contactCount:1,deliveredCount:0}}
  : {ok:true,task,archived:true});
 const api=createTwinWorkspace({accountUid:'owner',request,assertOpen(){}});
 const onContact=vi.fn(),host=document.createElement('div'),root=createRoot(host);
 const button=(label:string)=>[...host.querySelectorAll('button')].find(element=>element.textContent===label);
 try {
  await act(async()=>root.render(<TwinWorkCard task={projectTwinWorkTask(task)} initiallyOpen openWorkClient={async()=>api} onContact={onContact}/>));
  expect(button('Send staged outreach')).toBeUndefined();
  await act(async()=>button('Review work')!.click());
  expect(button('Send staged outreach')).toBeDefined();
  expect(host.textContent).toContain('Matches the studio brief');
  await act(async()=>button('Fixture Owner')!.click());
  expect(onContact).toHaveBeenCalledWith('owner@example.test','Fixture Owner');
  await act(async()=>button('Archive work')!.click());
  expect(host.textContent).toContain('Saved contacts and campaign history are kept');
  expect(request.mock.calls.map(([input])=>input.workAction)).toEqual(['review','archive']);
 } finally { await act(async()=>root.unmount()); }
});
