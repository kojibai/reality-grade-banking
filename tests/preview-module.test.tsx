// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {it,expect,vi} from 'vitest';
import {previewModule} from '../src/features/media/preview-module';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});

it('retains both cards when preview code fails and shares a single retry on reconnect',async()=>{
 const load=vi.fn(async()=>({default:()=><span>Page</span>})).mockRejectedValueOnce(Error('stylesheet unavailable'));
 const usePreview=previewModule(load);
 function Card({active}:{active:boolean}){
  const Reader=usePreview(active);
  return <article>{Reader?<Reader/>:'PDF'}</article>;
 }
 const host=document.createElement('div'),root=createRoot(host);
 const render=(active:boolean)=>act(async()=>root.render(<><Card active={active}/><Card active={active}/></>));
 try{
  await render(false);expect(load).not.toHaveBeenCalled();
  await render(true);expect(load).toHaveBeenCalledOnce();expect(host.textContent).toBe('PDFPDF');
  const first=host.firstElementChild;
  await act(async()=>{dispatchEvent(new Event('online'));dispatchEvent(new Event('online'));});
  expect(load).toHaveBeenCalledTimes(2);expect(host.textContent).toBe('PagePage');expect(host.firstElementChild).toBe(first);
  await render(false);await render(true);expect(load).toHaveBeenCalledTimes(2);
 }finally{act(()=>root.unmount());}
});
it('does not retry after a failed preview leaves the viewport',async()=>{
 const load=vi.fn(async()=>{throw Error('offline');});
 const usePreview=previewModule(load);
 function Card(){usePreview(true);return null;}
 const root=createRoot(document.createElement('div'));
 await act(async()=>root.render(<Card/>));
 act(()=>root.unmount());
 dispatchEvent(new Event('online'));
 expect(load).toHaveBeenCalledOnce();
});
