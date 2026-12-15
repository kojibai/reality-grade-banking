// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {CollectionPages} from '../src/components/CollectionPages';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});

it('keeps the first page, selection and focus while releasing measured offscreen rows',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 document.body.append(host);
 const items=Array.from({length:100},(_,index)=>({id:String(index)}));
 const watching=new Set<Element>();
 let change!:(entries:Partial<IntersectionObserverEntry>[])=>void;
 vi.stubGlobal('IntersectionObserver',class {
   constructor(read:typeof change){change=read;}
   observe(node:Element){watching.add(node);}
   unobserve(node:Element){watching.delete(node);}
   disconnect(){watching.clear();}
 });
 const render=(active=true,selected?:string)=>act(async()=>root.render(
   <CollectionPages active={active} selected={selected} items={items} count={100}
    render={item=><button key={item.id}>{item.id}</button>}/>));
 const hide=()=>act(async()=>change([...watching].map(target=>({target,isIntersecting:false,boundingClientRect:new DOMRect(0,0,300,900)}))));
 try{
   await render(true,'45');expect(watching.size).toBe(3);
   const first=host.querySelector('button');
   await hide();expect(host.querySelectorAll('button')).toHaveLength(40);
   expect(host.querySelector('button')).toBe(first);
   const parked=host.querySelector<HTMLElement>('[tabindex="0"]')!;
   expect(parked.style.height).toBe('900px');
   await act(async()=>parked.focus());
   expect(document.activeElement?.textContent).toBe('20');
   await hide();expect(document.activeElement?.textContent).toBe('20');
   await render(false);expect(watching.size).toBe(0);
   await render();await act(async()=>change([...watching].map(target=>({target,isIntersecting:true}))));
   expect(host.querySelectorAll('button')).toHaveLength(100);
 }finally{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();}
 expect(watching.size).toBe(0);
});
