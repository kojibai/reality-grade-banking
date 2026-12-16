// @vitest-environment happy-dom
import {expect,it,vi} from 'vitest';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {NeuronPlot,NeuronSpark} from '../src/features/messages/NeuronPlot';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
it('connects real samples through quiet days without inventing volume or selectable records',async()=>{
  const host=document.createElement('div'),root=createRoot(host),inspect=vi.fn();
  const points=[{index:0,value:1,count:9},{index:3,value:2,count:12},{index:6,value:1,count:3}];
  const render=(samples:typeof points)=>act(async()=>root.render(<NeuronPlot samples={samples} slots={7}
    selected={0} name="Daily" describe={i=>String(samples[i].value)} inspect={inspect}/>));
  try{
    await render(points);
    expect(host.querySelector('path[stroke-linecap]')?.getAttribute('d')).toBe('M7 68L157 8L307 68');
    expect(host.querySelectorAll('rect')).toHaveLength(3);
    const slider=host.querySelector('svg')!;
    expect(slider.getAttribute('aria-valuemax')).toBe('2');
    slider.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    expect(inspect).toHaveBeenCalledWith(1);
    await render([points[1]]);
    expect(host.querySelectorAll('rect')).toHaveLength(1);
    expect(host.querySelector('path[stroke-dasharray="4 3"]')).toBeTruthy();
    await render([]);
    expect(host.querySelector('svg')).toBeNull();
  }finally{await act(async()=>root.unmount());}
});

it('stays live under the opening tap but tracks deliberate chart movement',async()=>{
  const host=document.createElement('div'),root=createRoot(host),inspect=vi.fn();
  try{
    await act(async()=>root.render(<NeuronPlot samples={[{index:0,value:1},{index:1,value:2}]} slots={2}
      selected={-1} name="Live" describe={String} inspect={inspect}/>));
    const svg=host.querySelector('svg')!;
    vi.spyOn(svg,'getBoundingClientRect').mockReturnValue(new DOMRect(0,0,314,80));
    const move=(pointerType:string,movementX:number,buttons=0)=>{
      const event=new PointerEvent('pointermove',{bubbles:true,pointerType,isPrimary:true,buttons,clientX:10});
      Object.defineProperties(event,{movementX:{value:movementX},movementY:{value:0}});
      svg.dispatchEvent(event);
    };
    move('mouse',0);
    expect(inspect).not.toHaveBeenCalled();
    move('mouse',2);
    move('touch',0,1);
    expect(inspect.mock.calls).toEqual([[0],[0]]);
    svg.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',isPrimary:true}));
    expect(inspect).toHaveBeenLastCalledWith(undefined);
  }finally{await act(async()=>root.unmount());}
});

it('keeps price extrema in time order and bounds the Wallet sparkline',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const samples=Array.from({length:500},(_,index)=>({index,value:index===100?200:index===101?0:100}));
 try{
  await act(async()=>root.render(<NeuronSpark samples={samples} slots={500}/>));
  const line=host.querySelector('path')!.getAttribute('d')!;
  expect(line.split('L').length).toBeLessThanOrEqual(86);
  expect(line).toMatch(/^M7 38.* 8L.* 68L.*307 38$/);
 }finally{await act(async()=>root.unmount());}
});

it('keeps the last price marker mounted through ticks, a pending quote and inspection',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const render=(selected:number,pulse?:number)=>act(async()=>root.render(<NeuronPlot
   samples={[{index:0,value:1},{index:1,value:2}]} slots={2} pulse={pulse} name="Price"
   selected={selected} describe={String} inspect={()=>{}}/>));
 try{
  await render(-1,1);
  const head=host.querySelector('g[transform="translate(307 8)"]');
  expect(head).toBeTruthy();
  for(const [selected,pulse] of [[-1,undefined],[-1,2],[0,2],[-1,3]] as const){
   await render(selected,pulse);
   expect(host.querySelector('g[transform="translate(307 8)"]')).toBe(head);
   expect(host.querySelector('svg')?.getAttribute('aria-valuenow')).toBe(selected===0?'0':'1');
  }
 }finally{await act(async()=>root.unmount());}
});
