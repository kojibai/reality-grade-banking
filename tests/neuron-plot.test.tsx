// @vitest-environment happy-dom
import {expect,it,vi} from 'vitest';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {NeuronPlot} from '../src/features/messages/NeuronPlot';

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
