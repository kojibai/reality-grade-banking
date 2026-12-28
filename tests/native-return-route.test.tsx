// @vitest-environment happy-dom
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import App from '../src/App';
import {beginProfileAccountAction,consumeProfileAccountAction,readProfileAccountAction} from '../src/receiz/profile-actions';
import {parsePublicProfile} from '../src/receiz/public-profile';
import {profileFixture} from './fixtures/public-profile';
import {businessCheckout,businessMobileAction} from '../scripts/business-page.mjs';
import {businessCheckoutHash} from '../src/content/business-offer.mjs';
const fixture = vi.hoisted(() => ({ market:vi.fn(), identity: { binding: { identityOwnerReceizId: 'receiz_device_fixture', artifactOwnerReceizId: 'fixture.receiz.id' }, localHistory: {}, listDeposits: async () => [], pendingCardDeposit: async () => null } }));
vi.mock('../src/receiz/useNativeAccount', () => ({ useNativeAccount: () => ({ identity: fixture.identity, wallet: null, opening: false, busy: false, error: null, observedAt: null, refresh: async () => {}, forget: async () => {} }) }));
vi.mock('../src/features/market/Market', () => ({ Market: ({active}:{active:boolean}) => <span data-market-active={String(active)}/> }));
vi.mock('../src/features/ledger/Ledger', () => ({ Ledger: () => null }));
// Route/modal tests use a local account fixture. Public discovery has its own
// tests and must not make localhost requests while exercising navigation.
vi.mock('../src/receiz/usePublicMarket', () => ({ usePublicMarket: (active:boolean,display:boolean) => {fixture.market(active,display);return { catalog: null, status: 'loading', refresh: async () => {} };} }));
vi.mock('../src/features/messages/MessagesPanel',()=>({MessagesPanel:({active,initialTwin,initialBusinessRequest,initialRecipient}:{active:boolean;initialTwin?:boolean;initialBusinessRequest?:{id:string}|null;initialRecipient?:{person:{userId:string}}|null})=><section data-messaging-active={String(active)} data-twin-entry={String(initialTwin)} data-message-recipient={initialRecipient?.person.userId??''} data-business-entry={initialBusinessRequest?.id??''}><input aria-label="Retained message draft" defaultValue=""/></section>}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
it('opens the chosen profile recipient after account admission without dropping the Message intent',async()=>{
 history.replaceState(null,'','/#account');const host=document.createElement('div'),root=createRoot(host);document.body.append(host);const profile=parsePublicProfile(profileFixture(),'alexmorgan');
 try{await act(async()=>root.render(<App/>));await act(async()=>beginProfileAccountAction('messages',profile));expect(host.querySelector('[data-messaging-active="true"]')?.getAttribute('data-message-recipient')).toBe(profile.userId);expect(location.hash).toBe('#account/messages');expect(readProfileAccountAction()).toBeNull();}
 finally{const action=readProfileAccountAction();if(action)consumeProfileAccountAction(action.id);act(()=>root.unmount());host.remove();history.replaceState(null,'','/');}
});
it('keeps Market mounted and subscribed without running pricing or chart jobs under Create an asset',async()=>{
 history.replaceState(null,'','/#market');
 const host=document.createElement('div'),root=createRoot(host);document.body.append(host);
 const route=async(hash:string)=>{history.replaceState(null,'','/'+hash);await act(async()=>window.dispatchEvent(new PopStateEvent('popstate')));};
 try{
  await act(async()=>root.render(<App/>));
  const market=host.querySelector('[data-market-active]')!;
  expect(market.getAttribute('data-market-active')).toBe('true');
  for(let i=0;i<5;i++){
   await route('#market/currency');
   expect(fixture.market).toHaveBeenLastCalledWith(false,true);
   expect(market.getAttribute('data-market-active')).toBe('false');
   await route('#market');
   expect(host.querySelector('[data-market-active]')).toBe(market);
   expect(market.getAttribute('data-market-active')).toBe('true');
   expect(fixture.market).toHaveBeenLastCalledWith(true,true);
  }
 }finally{act(()=>root.unmount());host.remove();history.replaceState(null,'','/');}
});
it('resumes the retained bank surface after returning from an in-app receipt',async()=>{
 history.replaceState(null,'','/#market');const host=document.createElement('div'),root=createRoot(host);document.body.append(host);
 try{await act(async()=>root.render(<App/>));expect(host.querySelector('[data-market-active]')?.getAttribute('data-market-active')).toBe('true');
 history.pushState({bankReceipt:true},'','/receipt/#r=invalid');await act(async()=>{window.dispatchEvent(new Event('bankeiz:receipt'));window.dispatchEvent(new Event('receiz-bank:surface'));});expect(host.querySelector('[data-market-active]')?.getAttribute('data-market-active')).toBe('false');
 history.replaceState(null,'','/#market');await act(async()=>window.dispatchEvent(new PopStateEvent('popstate')));expect(host.querySelector('[data-market-active]')?.getAttribute('data-market-active')).toBe('true');
 }finally{act(()=>root.unmount());host.remove();history.replaceState(null,'','/');}
});

it('reopens Deposit after admission when returning from card checkout', async () => {
  history.replaceState(null, '', '/#account/deposit');
  const host = document.createElement('div'), root = createRoot(host);
  try {
    await act(async () => root.render(<App />));
    expect(location.hash).toBe('#account/deposit');
    expect(host.querySelector('dialog h1')?.textContent).toBe('Add money toyour account.');
  } finally { act(() => root.unmount()); history.replaceState(null, '', '/'); }
});

it('suspends an open bank sheet on public pages and restores its retained draft on return', async () => {
  history.replaceState(null, '', '/#account');
  const host = document.createElement('div'), root = createRoot(host); document.body.append(host);
  try {
    await act(async () => root.render(<App />));
    const opener = document.querySelector<HTMLButtonElement>('#retained-bank-navigation button.nav-deposit')!; opener.focus(); act(() => opener.click());
    const dialog = host.querySelector('dialog')!;
    expect(dialog.open).toBe(true); expect(document.body.style.position).toBe('fixed');
    act(() => [...dialog.querySelectorAll('button')].find(button => button.textContent?.includes('Add money'))!.click());
    act(() => [...dialog.querySelectorAll('button')].find(button => button.textContent === '$250')!.click());
    const draft = dialog.querySelector('input')!; expect(draft.value).toBe('250');
    history.pushState(null, '', '/legal/');
    await act(async () => window.dispatchEvent(new Event('receiz-bank:surface')));
    expect(host.querySelector('dialog')).toBe(dialog); expect(dialog.open).toBe(false);
    expect(document.body.style.position).not.toBe('fixed'); expect(document.documentElement.style.overflow).not.toBe('hidden');
    const publicFocus = document.createElement('button'); document.body.append(publicFocus); publicFocus.focus();
    history.pushState(null, '', '/#account/deposit');
    await act(async () => window.dispatchEvent(new Event('receiz-bank:surface')));
    publicFocus.remove();
    expect(host.querySelector('dialog')).toBe(dialog); expect(dialog.open).toBe(true); expect(draft.isConnected).toBe(true); expect(draft.value).toBe('250');
    expect(document.body.style.position).toBe('fixed');
    history.replaceState(null, '', '/#account'); await act(async () => window.dispatchEvent(new Event('receiz-bank:surface')));
    expect(host.querySelector('dialog')).toBeNull(); expect(document.activeElement).toBe(opener);
  } finally { act(() => root.unmount()); host.remove(); history.replaceState(null, '', '/'); }
});

it('keeps one mounted Bank bar through public destinations and switches an existing Bank tab before public code loads',async()=>{
 history.replaceState(null,'','/#account');
 const host=document.createElement('div'),root=createRoot(host),data=document.createElement('script');
 host.id='root';data.id='receiz-navigation';data.type='application/json';document.body.append(host,data);
 const viewport=document.createElement('meta'),publicViewport='width=device-width,initial-scale=1',bankViewport=publicViewport+',viewport-fit=cover';
 viewport.name='viewport';viewport.content=bankViewport;document.head.append(viewport);
 const paths={'/analytics/':'ledger','/discover/':'discover','/explore/':'explore','/ledger/':'ledger','/u/heldowner/':'explore','/asset/held-original/':'explore','/feed/':'feed'};
 const pages=Object.fromEntries(Object.entries(paths).map(([path,runtime])=>[path,{runtime,entry:'/'+runtime+'.js',head:`<title>${runtime}</title>${path==='/discover/'?'':`<meta name="viewport" content="${path==='/analytics/'||path==='/feed/'?bankViewport:publicViewport}">`}`,content:'<main>Held public view</main>'}]));
 data.textContent=JSON.stringify({pages,bank:{head:`<title>Bank</title><meta name="viewport" content="${bankViewport}">`,styles:[],entry:'/private-bank.js'}});
 const pending=vi.fn((_entry:string)=>new Promise(()=>{})),scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 let y=0;const scrollY=vi.spyOn(window,'scrollY','get').mockImplementation(()=>y),frame=vi.spyOn(window,'requestAnimationFrame').mockImplementation(callback=>{callback(0);return 0;});
 const at=(position:number)=>act(()=>{y=position;dispatchEvent(new Event('scroll'));});
 try{
  await act(async()=>root.render(<App/>));
  const bar=document.querySelector('#retained-bank-navigation .bottom-nav');expect(bar).not.toBeNull();
  const router=readFileSync('public/learn/learn.js','utf8').split('// All public guides')[1].replaceAll('import(','load(');
  new Function('window','document','location','history','scrollTo','Event','URL','load','// All public guides'+router)(window,document,location,history,scroll,Event,URL,pending);
  const navigate=(data as unknown as {navigate:(path:string)=>void}).navigate;
  for(const path of Object.keys(paths)){
   act(()=>{y=0;navigate(path);});
   expect(location.pathname).toBe(path);expect(host.hidden).toBe(true);
   expect(document.querySelectorAll('.bottom-nav')).toHaveLength(1);expect(document.querySelector('.bottom-nav')).toBe(bar);
   expect(document.querySelector('meta[name="viewport"]')).toBe(viewport);expect(viewport.content).toBe(bankViewport);
   expect(bar?.closest('[hidden],[inert]')).toBeNull();
   const dock=bar!.parentElement!;expect(dock.hasAttribute('data-tucked')).toBe(false);
   if(path!=='/feed/'){
    at(220);expect(dock.hasAttribute('data-tucked')).toBe(true);
    at(202);expect(dock.hasAttribute('data-tucked')).toBe(false);
    at(220);expect(dock.hasAttribute('data-tucked')).toBe(true);
   }
  }
  const assets=[...bar!.querySelectorAll('button')].find(button=>button.textContent==='Assets')!;
  act(()=>assets.click());
  expect(location.hash).toBe('#assets');expect(host.hidden).toBe(false);expect(document.querySelector('.bottom-nav')).toBe(bar);expect(assets.getAttribute('aria-current')).toBe('page');
  history.pushState(null,'','/vault/12345678-1234-4234-8234-123456789abc/');
  act(()=>dispatchEvent(new Event('receiz-bank:surface')));
  act(()=>assets.click());
  expect(location.pathname).toBe('/');expect(location.hash).toBe('#assets');expect(document.querySelector('.bottom-nav')).toBe(bar);
  expect(pending.mock.calls.some(([entry])=>entry==='/private-bank.js')).toBe(false);
  act(()=>root.unmount());
  act(()=>navigate('/explore/'));
  expect(document.querySelector('meta[name="viewport"]')).toBe(viewport);expect(viewport.content).toBe(publicViewport);
 }finally{act(()=>root.unmount());host.remove();data.remove();viewport.remove();document.querySelectorAll('[data-public-runtime]').forEach(node=>node.remove());scroll.mockRestore();scrollY.mockRestore();frame.mockRestore();history.replaceState(null,'','/');}
});

it('releases the native modal before focusing and scrolling the public guide destination', async () => {
  history.replaceState(null, '', '/#account/balance');
  const host = document.createElement('div'), root = createRoot(host); host.id = 'root'; document.body.append(host);
  const data = document.createElement('script'); data.id = 'receiz-navigation'; data.type = 'application/json';
  data.textContent = JSON.stringify({ pages: { '/learn/reserve-and-settlement/': { head: '<title>Guide</title>', content: '<header class="learn-header">Bankeiz</header><main id="main"><section id="the-receiving-standard">Receiving standard</section></main>' } }, bank: { head: '<title>Bank</title>', styles: [], entry: '/unused.js' } }); document.body.append(data);
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  let focusedAtAnchor: Element | null = null;
  const anchorScroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => { focusedAtAnchor = document.activeElement; });
  try {
    await act(async () => root.render(<App />));
    const dialog = host.querySelector('dialog')!; expect(dialog.open).toBe(true);
    const script = '// All public guides' + readFileSync('public/learn/learn.js', 'utf8').split('// All public guides')[1];
    new Function('window', 'document', 'location', 'history', 'scrollTo', 'Event', 'URL', script)(window, document, location, history, scroll, Event, URL);
    await act(async () => (host.querySelector('a[href="/learn/reserve-and-settlement/#the-receiving-standard"]') as HTMLAnchorElement).click());
    expect(location.pathname).toBe('/learn/reserve-and-settlement/'); expect(dialog.open).toBe(false); expect(host.hidden).toBe(true);
    expect(focusedAtAnchor).toBe(document.querySelector('#public-learn-root main'));
    expect(document.body.style.position).not.toBe('fixed');
    // Scroll-lock restoration must finish before the router applies the anchor.
    expect(anchorScroll.mock.invocationCallOrder.at(-1)).toBeGreaterThan(scroll.mock.invocationCallOrder.at(-1)!);
  } finally { act(() => root.unmount()); host.remove(); data.remove(); document.getElementById('public-learn-root')?.remove(); scroll.mockRestore(); anchorScroll.mockRestore(); history.replaceState(null, '', '/'); }
});

it('retains the opened messaging session and unsent draft through close and browser back',async()=>{
 history.replaceState(null,'','/#account');const host=document.createElement('div'),root=createRoot(host);document.body.append(host);
 try{await act(async()=>root.render(<App/>));expect(host.querySelector('[data-messaging-active]')).toBeNull();await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Open your agent and messages"]')!.click());const input=host.querySelector<HTMLInputElement>('[aria-label="Retained message draft"]')!;expect(input).not.toBeNull();input.value='Keep this unsent question';history.replaceState(null,'','/#account');await act(async()=>dispatchEvent(new PopStateEvent('popstate')));expect(host.querySelector('[data-messaging-active]')?.getAttribute('data-messaging-active')).toBe('false');await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Open your agent and messages"]')!.click());expect(host.querySelector('[aria-label="Retained message draft"]')).toBe(input);expect(input.value).toBe('Keep this unsent question');}
 finally{act(()=>root.unmount());host.remove();history.replaceState(null,'','/');}
});

it('keeps the personal Twin intent through cold entry without starting a Business review',async()=>{
 history.replaceState(null,'','/#account/messages/twin');
 const host=document.createElement('div'),root=createRoot(host);
 document.body.append(host);
 try{
  await act(async()=>root.render(<App/>));
  expect(location.hash).toBe('#account/messages/twin');
  expect(host.querySelector('[data-twin-entry=true]')?.getAttribute('data-business-entry')).toBe('');
 }finally{act(()=>root.unmount());host.remove();history.replaceState(null,'','/');}
});

it('opens the same native in-Messages Business review from the hero and mobile bar',async()=>{
 history.replaceState(null,'','/business/');
 const host=document.createElement('div'),root=createRoot(host),data=document.createElement('script'),marketing=document.createElement('div');
 host.id='root';marketing.id='public-learn-root';data.id='receiz-navigation';data.type='application/json';
 const content=`<main>${businessCheckout()}</main>${businessMobileAction()}`;
 marketing.innerHTML=content;
 data.textContent=JSON.stringify({pages:{'/business/':{head:'<title>Business</title>',content}},bank:{head:'<title>Bank</title>',styles:[],entry:'/unused.js'}});
 document.body.append(host,marketing,data);
 const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 try{
  await act(async()=>root.render(<App/>));
  const router='// All public guides'+readFileSync('public/learn/learn.js','utf8').split('// All public guides')[1];
  new Function('window','document','location','history','scrollTo','Event','URL',router)(window,document,location,history,scroll,Event,URL);
  const navigate=(data as unknown as {navigate:(path:string)=>void}).navigate;
  for(const selector of ['main [data-business-checkout]','.business-mobile-action [data-business-checkout]']){
   await act(async()=>marketing.querySelector<SVGElement>(selector+' svg')!.dispatchEvent(new MouseEvent('click',{bubbles:true,button:0,cancelable:true})));
   expect(location.hash).toBe(businessCheckoutHash);
   expect(host.querySelector('[data-messaging-active]')?.getAttribute('data-messaging-active')).toBe('true');
   expect(host.querySelector('[data-business-entry]')?.getAttribute('data-business-entry')).toBeTruthy();
   expect(host.querySelector('.bank-twin-upgrade')).toBeNull();
   await act(async()=>navigate('/business/'));
  }
 }finally{act(()=>root.unmount());host.remove();marketing.remove();data.remove();scroll.mockRestore();history.replaceState(null,'','/');}
});

it('lands a restored account directly in the requested Create an asset composer',async()=>{
 history.replaceState(null,'','/#account/currency');const host=document.createElement('div'),root=createRoot(host);
 try{await act(async()=>root.render(<App/>));expect(location.hash).toBe('#account/currency');expect(host.querySelector('dialog')?.textContent).toContain('Make it yours.');const dialog=host.querySelector('dialog')!;expect(host.querySelector(`[id="${dialog.getAttribute('aria-labelledby')}"]`)?.textContent).toBe('New original');}
 finally{act(()=>root.unmount());history.replaceState(null,'','/');}
});

it('leaves the same dock unselected in Drive and restores Account without a document reload',async()=>{
 const {openDrive}=await import('../src/drive/navigation');
 history.replaceState(null,'','/#account');
 const host=document.createElement('div'),root=createRoot(host);document.body.append(host);
 try{
  await act(async()=>root.render(<App/>));
  const nav=document.querySelector('#retained-bank-navigation .bottom-nav')!;
  const current=()=>nav.querySelector('[aria-current="page"]');
  expect(current()?.textContent).toContain('Account');
  await act(async()=>openDrive());
  expect(location.pathname).toBe('/drive');
  expect(document.querySelector('.bottom-nav')).toBe(nav);
  expect(current()).toBeNull();expect(nav.querySelector('.selected')).toBeNull();
  await act(async()=>nav.querySelector('button')!.click());
  expect(location.pathname).toBe('/');expect(current()?.textContent).toContain('Account');
 }finally{await act(async()=>root.unmount());host.remove();history.replaceState(null,'','/');}
});
