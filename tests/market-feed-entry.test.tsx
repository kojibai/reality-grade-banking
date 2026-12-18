// @vitest-environment happy-dom
import{act}from'react';import{createRoot}from'react-dom/client';import{expect,it,vi}from'vitest';
vi.mock('../src/features/market/MarketOverview',()=>({MarketOverview:()=>null}));
vi.mock('../src/features/market/PublicObjectRow',()=>({PublicObjectRow:()=>null}));
vi.mock('../src/features/market/MarketFeedPopover',()=>({MarketFeedPopover:(p:any)=><div data-feed-test hidden={!p.active}><button onClick={p.onClose}>Close feed</button><button onClick={()=>p.onBuy(p.items[0])}>Own</button><button onClick={()=>p.onPay(p.items[0])}>Pay creator</button></div>}));
import{Market}from'../src/features/market/Market';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
it('opens the feed from one icon and retains the exact Market while handing actions to its existing account',async()=>{const host=document.createElement('div'),root=createRoot(host),open=vi.fn(),fetcher=vi.fn(),source={catalog:{items:[{id:'asset',assetId:'asset',title:'Work',summary:'Words',category:'proof',mediaKind:'moment',hasPbiSignature:true,ownerUsername:'creator'}]},historyCatalog:null,status:'live',quoteStatus:'live',refresh:vi.fn()};document.body.append(host);vi.stubGlobal('fetch',fetcher);try{await act(async()=>root.render(<Market source={source as any} onAction={open}/>));const input=host.querySelector('input')!;
 const search=async(value:string)=>act(async()=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value);
  input.dispatchEvent(new Event('input',{bubbles:true}));
 });
 await search('Work');
 expect(host.querySelector('.market-source-status')?.textContent).toMatch(/^1 asset · /);
 expect(host.querySelector('.result-count')?.textContent).toBe('1 asset');
 await search('nothing matches');
 expect(host.querySelector('.market-source-status')?.textContent).toMatch(/^0 assets · /);
 await search('');
 expect(source.refresh).not.toHaveBeenCalled();
 const feed=()=>host.querySelector<HTMLButtonElement>('[aria-label="Open feed"]')!;expect(feed()).not.toBeNull();await act(async()=>feed().click());const retained=host.querySelector('[data-feed-test]');expect(retained).not.toBeNull();expect(host.querySelector('input')).toBe(input);await act(async()=>[...host.querySelectorAll('button')].find(x=>x.textContent==='Close feed')!.click());expect((host.querySelector('[data-feed-test]') as HTMLElement).hidden).toBe(true);expect(host.querySelector('input')).toBe(input);await act(async()=>feed().click());expect(host.querySelector('[data-feed-test]')).toBe(retained);await act(async()=>[...host.querySelectorAll('button')].find(x=>x.textContent==='Own')!.click());expect(open).toHaveBeenLastCalledWith({kind:'market-trade',marketItemId:'asset',side:'buy'});await act(async()=>feed().click());await act(async()=>[...host.querySelectorAll('button')].find(x=>x.textContent==='Pay creator')!.click());expect(open).toHaveBeenLastCalledWith({kind:'send',paymentRequest:{recipient:'creator'}});expect(fetcher).not.toHaveBeenCalled();}finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}});
