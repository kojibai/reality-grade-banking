// @vitest-environment happy-dom
import {act} from 'react';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRoot} from 'react-dom/client';
import {it,expect,vi,afterEach} from 'vitest';
import Connections from '../src/features/account/Connections';
import {listenForConnection} from '../src/features/account/connection-return';
import {authorizationURL,providerClient} from '../src/receiz/connections';
import {chooseMerchantRail,readProviderMode} from '../src/receiz/merchant-checkout';
import type {OpenIdentity} from '../src/receiz/native-identity';
import {HostedCheckout} from '../src/checkout/HostedCheckout';
import {createFixedSale} from '../src/receiz/fixed-checkout';

const vault=vi.hoisted(()=>({loadConnectionDisplay:vi.fn(async():Promise<unknown>=>null),saveConnectionDisplay:vi.fn()}));
vi.mock('../src/receiz/identity-vault',()=>vault);
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const owner='10000000-0000-4000-8000-000000000002';
const source={provider:'stripe' as const,id:'one',revision:'v1',permissions:{read:'ask',counter:'both',store:'provider'}};
const entry={digest:'a'.repeat(64),title:'Studio order',provider:'stripe' as const,reference:'receipt',project:null,seq:1};
const snapshot={links:[source],records:[entry],owner,actions:[],canOperate:true};
function fixture(connections=vi.fn(async(_input:Record<string,unknown>):Promise<Record<string,unknown>>=>snapshot)){
 return {walletReceivingAddress:()=>owner,binding:{artifactSha256:'1'.repeat(64)},twinWorkspace:async()=>({accountUid:owner,connections})} as unknown as OpenIdentity;
}
afterEach(()=>{vi.unstubAllGlobals();vi.resetAllMocks()});

it('reads only on request, coalesces opens and never saves a credential or a response for another owner',async()=>{
 const api=vi.fn(async()=>({...snapshot,credential:'never-store'}));
 const client=providerClient(fixture(api));
 expect(api).not.toHaveBeenCalled();
 await Promise.all([client.list(),client.list()]);await client.list();
 expect(api).toHaveBeenCalledTimes(2);
 expect(vault.saveConnectionDisplay).toHaveBeenCalledTimes(1);
 expect(JSON.stringify(vault.saveConnectionDisplay.mock.calls)).not.toContain('never-store');
 api.mockResolvedValueOnce({...snapshot,owner:'other',credential:''});
 await expect(client.list()).rejects.toThrow('owner_mismatch');
 expect(client.current()).toEqual(snapshot);
});
it('retains a sealed record descriptor across a cold offline reopen, without carrying the private payload',async()=>{
 const client=providerClient(fixture());await client.list();
 const descriptor={recordHash:entry.digest,payloadSha256:'2'.repeat(64),filename:'provider-record.json',mimeType:'application/json'};
 await client.keep(entry,descriptor);
 vault.loadConnectionDisplay.mockResolvedValue(vault.saveConnectionDisplay.mock.calls.at(-1)![1]);
 const offline=providerClient(fixture(vi.fn().mockRejectedValue(Error('offline'))));
 await offline.restore();await expect(offline.list()).rejects.toThrow('offline');
 expect(offline.current()?.kept).toEqual([{entry,descriptor}]);
 vault.loadConnectionDisplay.mockResolvedValue({...snapshot,owner:'other'});
 const stranger=providerClient(fixture());await stranger.restore();expect(stranger.current()).toBeNull();
});
it('separates the provider balance, merchant controls and proof from wallet activity',async()=>{
 const api=vi.fn(async(input:Record<string,unknown>)=>input.op==='sync'?{owner,added:0,balance:{available:[{amount:1000,currency:'usd'}],pending:[]}}:input.op==='record'?{owner,digest:entry.digest,provider:'stripe',row:{amount:1000}}:snapshot);
 const id=fixture(api),host=document.createElement('div'),root=createRoot(host);
 const click=async(label:string)=>act(async()=>{const button=[...host.querySelectorAll('button')].find(b=>b.textContent?.includes(label));expect(button,label).toBeTruthy();button!.click()});
 const seal=vi.fn(async()=>new File(['sealed'],'record.png'));id.sealRecordExport=seal;
 try{
  await act(async()=>root.render(<Connections identity={id} active/>));
  await click('Stripe');
  expect(host.querySelector<HTMLSelectElement>('select[name=store]')?.value).toBe('provider');
  expect(host.querySelector<HTMLSelectElement>('select[name=counter]')?.value).toBe('both');
  await click('Sync records');expect(host.textContent).toContain('$10.00');
  await click('Keep proof');await click('Studio order');expect(seal).not.toHaveBeenCalled();
  await click('Keep a sealed copy');expect(seal).toHaveBeenCalledOnce();
  expect(api.mock.calls.map(([v])=>v.op)).toEqual(['list','sync','record']);
 }finally{await act(async()=>root.unmount())}
});
const sale={schema:'bank.fixed-checkout.v1',saleId:'20000000-0000-4000-8000-000000000099',recipientUserId:owner,username:'merchant',currency:'usd',amountUsdCents:'1000'} as const;
it('a registered provider-only counter order never creates an identity or a second checkout on render',async()=>{
 const {digest}=await createFixedSale(sale);
 const api=vi.fn(async(url:RequestInfo|URL)=>!String(url).includes('/merchant-counter')?new Response(null,{status:404}):Response.json({ok:true,schema:'receiz.merchant-counter.v1',found:true,status:'open',saleDigest:digest,recipientUserId:owner,amountUsdCents:'1000',providerMode:'provider'}));
 vi.stubGlobal('fetch',api);
 const session={open:vi.fn(),restore:vi.fn(),import:vi.fn(),close:vi.fn()},host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<HostedCheckout identitySession={session} request={{username:'merchant',amount:'10.00',counter:true,fixedSale:sale}}/>));
  for(let i=0;i<60&&!host.textContent?.includes('with Stripe');i++)await act(async()=>{await new Promise(r=>setTimeout(r,10))});
  expect(host.textContent).toContain('Pay $10.00 with Stripe');expect(session.open).not.toHaveBeenCalled();
  expect(api.mock.calls.filter(([url])=>String(url).includes('/merchant-counter'))).toHaveLength(1);
 }finally{await act(async()=>root.unmount())}
});
it('keeps native checkout as the default and rejects untrusted destinations',async()=>{
 expect(readProviderMode(undefined)).toBe('bank');expect(()=>readProviderMode('custom')).toThrow();
 expect(()=>authorizationURL('gmail','https://accounts.google.com.example.org')).toThrow();
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({ok:true,rail:'stripe',url:'https://checkout.stripe.com.example.org/x'})));
 await expect(chooseMerchantRail(sale,'stripe')).rejects.toThrow('address');
});

it('registers only an explicitly configured invoice and checks the returned sale digest',async()=>{
 const {invoiceCollection}=await import('../src/receiz/connections');
 const exact=await createFixedSale(sale);
 const api=vi.fn(async()=>({owner,digest:exact.digest}));
 vault.loadConnectionDisplay.mockResolvedValue(snapshot);
 expect(await invoiceCollection(fixture(api),exact)).toBe(false);
 expect(api).not.toHaveBeenCalled();
 vault.loadConnectionDisplay.mockResolvedValue({...snapshot,links:[{...source,permissions:{invoice:'both',checkout:'allow'}}]});
 expect(await invoiceCollection(fixture(api),exact)).toBe(true);
 expect(api).toHaveBeenCalledWith({op:'invoice',channel:source.id,revision:source.revision,sale:exact});
 api.mockResolvedValue({owner,digest:'mismatch'});
 await expect(invoiceCollection(fixture(api),exact)).rejects.toThrow('invoice_connection_unavailable');
});
it('an invoice collection hint never supplies or overrides invoice terms',async()=>{
 const {invoiceLinkSource,merchantInvoiceLink}=await import('../src/receiz/invoice-sharing');
 const head='https://receiz.com/v/x/y/z#material=rmc2:'+entry.digest;
 const href='https://bankeiz.com/invoice/view/#source='+encodeURIComponent(head);
 expect(merchantInvoiceLink(href)).toBe(false);
 expect(invoiceLinkSource(href+'&collection=merchant')).toBe(head);
 for(const suffix of ['&collection=both','&collection=merchant&amount=0','&collection=merchant&collection=merchant'])expect(()=>invoiceLinkSource(href+suffix)).toThrow();
});

it('shows setup only in Identity and hides Twin options before saving and after disconnecting',async()=>{
 const {ConnectionEntry}=await import('../src/features/account/ConnectionEntry');
 let connected=false;
 const api=vi.fn(async()=>({...snapshot,links:connected?[source]:[]}));
 const identity=fixture(api),client=providerClient(identity),host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>{await client.restore();root.render(<><ConnectionEntry identity={identity} active/><ConnectionEntry identity={identity} active twin/></>)});
  expect(host.textContent).toContain('Connections');expect(host.textContent).not.toContain('Connected tools');
  expect(api).not.toHaveBeenCalled();
  connected=true;await act(async()=>{await client.list()});
  expect(host.textContent).toContain('Connected tools');
  connected=false;await act(async()=>{await client.list()});
  expect(host.textContent).not.toContain('Connected tools');
 }finally{await act(async()=>root.unmount())}
});

it('includes all 12 provider marks inside Connections with text labels and no external image requests',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<Connections identity={fixture()} active initial="directory"/>));
  const logos=[...host.querySelectorAll<HTMLImageElement>('.connect-brand img')];
  expect(logos).toHaveLength(12);
  expect(new Set(logos.map(icon=>icon.src)).size).toBe(12);
  for(const icon of logos){
   expect(icon.alt).toBe('');
   expect(icon.closest('button')?.textContent).toBeTruthy();
   expect(icon.src).toMatch(/^data:image\/svg\+xml/);
  }
  expect(host.querySelectorAll('.connect-row')).toHaveLength(15);
 }finally{await act(async()=>root.unmount())}
});

it('reuses verified display rows on changes and never accepts a mismatched channel delta',async()=>{
 const held={...entry,channel:source.id};
 const parser=vi.fn(async(_input:Record<string,unknown>):Promise<Record<string,unknown>>=>({...snapshot,records:[held],head:'one'}));
 const client=providerClient(fixture(parser));
 const first=await client.list();
 parser.mockResolvedValueOnce({owner,head:'one',canOperate:true,unchanged:true});
 expect(await client.list()).toBe(first);
 expect(parser.mock.calls[1][0]).toEqual({op:'list',version:2,head:'one',known:[held.digest]});
 const delta={seq:held.seq,provider:held.provider,channel:held.channel,digest:held.digest,project:null};
 parser.mockResolvedValueOnce({...snapshot,head:'two',records:[delta]});
 const second=await client.list();
 expect(second.records[0]).toBe(first.records[0]);
 parser.mockResolvedValueOnce({...snapshot,head:'three',records:[{...delta,channel:'another'}]});
 await expect(client.list()).rejects.toThrow('connection_changed');
 expect(client.current()).toBe(second);
});
it('keeps one in-flight read across all openers and collapses a burst to the latest head',async()=>{
 let release!:(v:Record<string,unknown>)=>void;
 const response=new Promise<Record<string,unknown>>(resolve=>{release=resolve});
 const request=vi.fn(async(_input:Record<string,unknown>):Promise<Record<string,unknown>>=>({...snapshot,head:'final'})).mockReturnValueOnce(response);
 const client=providerClient(fixture(request));
 const first=client.list();
 const burst=Array.from({length:500},(_,i)=>client.list(false,String(i)));
 const last=client.list(false,'final');
 release({...snapshot,head:'stale'});
 await Promise.all([first,...burst,last]);
 expect(request).toHaveBeenCalledTimes(2);
 expect(client.current()?.head).toBe('final');
});
it('binds an invoice on a fresh device to the selected Stripe account, sharing the first settings read',async()=>{
 const {invoiceCollection}=await import('../src/receiz/connections');
 const fixed=await createFixedSale(sale);
 const enabled={...source,id:'two',revision:'v2',label:'Studio',permissions:{checkout:'allow',invoice:'provider'}};
 const api=vi.fn(async(input:Record<string,unknown>)=>input.op==='invoice'?{owner,digest:fixed.digest}:{...snapshot,links:[source,enabled]});
 const id=fixture(api);
 const [,registered]=await Promise.all([providerClient(id).prime(),invoiceCollection(id,fixed)]);
 expect(registered).toBe(true);
 expect(api.mock.calls.map(([v])=>v.op)).toEqual(['list','invoice']);
 expect(api.mock.calls[1][0]).toMatchObject({channel:'two',revision:'v2',sale:fixed});
});
it('opens one private delivery reader per visible identity and releases it when the last view closes',async()=>{
 const id=fixture();
 const watch=vi.fn(async(_signal:AbortSignal)=>new Response(new ReadableStream({start(c){
  c.enqueue(new TextEncoder().encode('data: {"type":"changed","revision":"'+entry.digest+'"}\n\n'));
 }}),{headers:{'content-type':'text/event-stream'}}));
 const api=await id.twinWorkspace!();
 const newer=vi.fn(async()=>({...snapshot,head:entry.digest}));
 Object.assign(id,{twinWorkspace:async()=>({...api,connections:newer,watchConnections:watch})});
 const client=providerClient(id);
 const first=client.watch(),second=client.watch();
 try{
  await vi.waitFor(()=>expect(client.current()?.head).toBe(entry.digest));
  expect(watch).toHaveBeenCalledOnce();
  first();first();
  expect(watch.mock.calls[0][0].aborted).toBe(false);
 }finally{second();first()}
 expect(watch.mock.calls[0][0].aborted).toBe(true);
});

it('does not probe providers during fresh account setup and still accepts an explicit connection',async()=>{
 const api=vi.fn(async()=>snapshot);
 const id=Object.assign(fixture(api),{freshAccount:true as const});
 const client=providerClient(id);
 expect(await client.prime()).toBeNull();
 expect(api).not.toHaveBeenCalled();
 await client.list();
 expect(await client.prime()).toEqual(snapshot);
 expect(api).toHaveBeenCalledOnce();
});

it('keeps QuickBooks history across an interrupted disconnect, cold reopen and explicit retry',async()=>{
 const link={id:'invoices',provider:'quickbooks',revision:'r1',permissions:{read:'allow'}};
 const paused={...link,revision:'r2',permissions:{},sync_error:'revocation_pending'};
 const record={...entry,channel:link.id,provider:link.provider,title:'Invoice 77'};
 let stage=0;
 const api=vi.fn(async(input:Record<string,unknown>)=>{
  if(input.op==='remove'){
   expect(input.channel).toBe(link.id);
   expect(input.revision).toBe(stage?'r2':'r1');
   if(!stage++){throw Error('revocation_pending')}
   return {owner};
  }
  return {...snapshot,links:stage===2?[]:[stage?paused:link],records:[record]};
 });
 const host=document.createElement('div'),root=createRoot(host);
 const tap=async(label:string)=>act(async()=>{
  const b=[...host.querySelectorAll('button')].find(x=>x.textContent?.includes(label));expect(b,label).toBeTruthy();b!.click();
 });
 try{
  await act(async()=>root.render(<Connections identity={fixture(api)} active/>));
  await tap('QuickBooks');
  expect(host.textContent).toContain('Revoke QuickBooks access');
  await tap('Disconnect QuickBooks');
  expect(host.textContent).toContain('Retry disconnect');
  expect(host.textContent).not.toContain('Save settings');
  expect(host.textContent).not.toContain('Sync records');
  const held=vault.saveConnectionDisplay.mock.calls.at(-1)![1];
  vault.loadConnectionDisplay.mockResolvedValue(held);
  const offline=providerClient(fixture(vi.fn().mockRejectedValue(Error('offline'))));
  await offline.restore();await expect(offline.list()).rejects.toThrow('offline');
  expect(offline.current()?.links).toEqual([paused]);expect(offline.current()?.records).toEqual([record]);
  await tap('Retry disconnect');
  expect(host.textContent).not.toContain('Retry disconnect');
  await tap('Activity');expect(host.textContent).toContain(record.title);
  expect(api.mock.calls.map(([input])=>input.op)).toEqual(['list','remove','list','remove','list']);
 }finally{await act(async()=>root.unmount())}
});

it('shows Coming soon only on unavailable additions and updates on a readiness-only response',async()=>{
 const ready={unavailable:['stripe','quickbooks','custom'],stripeCheckout:false};
 const api=vi.fn(async(_input:Record<string,unknown>):Promise<Record<string,unknown>>=>({...snapshot,head:'one',readiness:ready}));
 const id=fixture(api),host=document.createElement('div'),root=createRoot(host);
 const button=(name:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent?.trim().startsWith(name))!;
 try{
  await act(async()=>root.render(<Connections identity={id} active/>));
  expect(button('Stripe').disabled).toBe(false);
  expect(button('Stripe').textContent).toContain('Connected');
  await act(async()=>button('Add a provider').click());
  for(const name of ['Gmail','Google Calendar','Stripe','QuickBooks','Custom API']){
   expect(button(name).textContent).toContain('Coming soon');
   expect(button(name).disabled).toBe(true);
   await act(async()=>button(name).click());
  }
  expect(button('HubSpot').disabled).toBe(false);
  expect(api).toHaveBeenCalledTimes(1);
  api.mockResolvedValueOnce({owner,head:'one',unchanged:true,canOperate:true,readiness:{...ready,googleApproved:true}});
  await act(async()=>{await providerClient(id).list()});
  expect(button('Gmail').disabled).toBe(false);
  expect(button('Google Calendar').disabled).toBe(false);
  expect(button('QuickBooks').disabled).toBe(true);
  expect(api).toHaveBeenCalledTimes(2);
 }finally{await act(async()=>root.unmount())}
});

it('clears callback fragments, distinguishes errors and only signals the initiating window',()=>{
 const script=readFileSync('public/connections-return.js','utf8');
 const run=(hash:string)=>{
  const status={textContent:''},code={textContent:''},sent:string[]=[],clear=vi.fn(),closed=vi.fn();
  const listeners=new Map<string,()=>void>();
  class Bus{
   constructor(name:string){expect(name).toBe('bankeiz-connections-'+owner)}
   postMessage(message:string){expect(clear).toHaveBeenCalledOnce();sent.push(message)}
   close(){closed()}
  }
  runInNewContext(script,{location:{hash:'#'+hash,pathname:'/connections-return.html'},history:{replaceState:clear},
   document:{documentElement:{dataset:{}},getElementById:()=>status,querySelector:()=>code},window:{addEventListener:(name:string,fn:()=>void)=>listeners.set(name,fn)},requestAnimationFrame:()=>{},
   matchMedia:()=>({matches:false}),BroadcastChannel:Bus});
  expect(clear).toHaveBeenCalledWith(null,'','/connections-return.html');
  listeners.get('pagehide')?.();
  return {status:status.textContent,code:code.textContent,sent,closed};
 };
 expect(run('expired').status).toContain('expired');
 expect(run('failed').status).not.toContain('cancelled');
 expect(run('failed.'+owner).sent).toEqual(['failed']);
 expect(run('cancelled.'+owner).sent).toEqual(['cancelled']);
 expect(run('cancelled.'+owner).closed).toHaveBeenCalledOnce();
 const ticket='a'.repeat(43),result=run(ticket+'.'+owner);
 expect(result.sent).toEqual([ticket]);expect(result.code).toBe('');
 expect(result.status).not.toContain(ticket);
 expect(run(ticket).sent).toEqual([]);
 expect(run(ticket+'.'+owner+'.other').sent).toEqual([]);
 expect(run(ticket+'.invalid').code).toBe('');
});

it('requires the same popup, origin and handoff without BroadcastChannel, and finishes once',()=>{
 vi.stubGlobal('BroadcastChannel',undefined);
 const popup=window.open('about:blank')!,receive=vi.fn(),name='bankeiz-connections-'+owner;
 const pending=listenForConnection(popup,owner,receive);
 const result='a'.repeat(43);
 const deliver=(source:Window,origin:string,key:string)=>window.dispatchEvent(new MessageEvent('message',{source,origin,data:{name:key,result}}));
 deliver(window,location.origin,name);
 deliver(popup,'https://outside.example',name);
 deliver(popup,location.origin,name+'x');
 expect(receive).not.toHaveBeenCalled();
 deliver(popup,location.origin,name);deliver(popup,location.origin,name);
 expect(receive.mock.calls).toEqual([[result]]);
 pending.close();
});
it('automatically redeems one HubSpot return even if a different sheet temporarily covers the initiating account',async()=>{
 const ticket='x'.repeat(43),link={...source,provider:'hubspot',permissions:{read:'ask'}};
 let receiver:Bus|undefined,linked=false;
 class Bus{
  onmessage?:(e:{data:string})=>void;
  close=vi.fn();postMessage=vi.fn();
  constructor(readonly name:string){receiver=this}
 }
 vi.stubGlobal('BroadcastChannel',Bus);
 const replace=vi.fn(()=>expect(receiver?.name).toMatch(/^bankeiz-connections-/));
 const popup={location:{replace},closed:false,close:vi.fn(),opener:window};
 const open=vi.spyOn(window,'open').mockReturnValue(popup as unknown as Window);
 const api=vi.fn(async(cmd:Record<string,unknown>):Promise<Record<string,unknown>>=>{
  if(cmd.op==='begin')return {owner,url:'https://app.hubspot.com/oauth/authorize'};
  if(cmd.op==='finish'){linked=true;return {owner,connection:link}}
  return {...snapshot,links:linked?[link]:[]};
 });
 const id=fixture(api),host=document.createElement('div'),root=createRoot(host);
 const tap=async(label:string)=>act(async()=>{host.querySelectorAll('button').forEach(b=>{if(b.textContent?.startsWith(label))b.click()})});
 try{
  await act(async()=>root.render(<Connections identity={id} active initial="directory"/>));
  await tap('HubSpot');
  const form=host.querySelector('form')!;
  await act(async()=>{form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))});
  expect(replace).toHaveBeenCalledOnce();
  expect(popup.opener).toBeNull();
  expect(host.textContent).not.toMatch(/connection code|Finish connection/i);
  await act(async()=>root.render(<Connections identity={id} active={false}/>));
  await act(async()=>{receiver!.onmessage!({data:ticket});receiver!.onmessage!({data:ticket})});
  expect(api.mock.calls.map(([v])=>v.op)).toEqual(['list','begin','finish','list']);
  expect(api.mock.calls[2][0]).toEqual({op:'finish',provider:'hubspot',handoff:api.mock.calls[1][0].handoff,ticket});
  expect(receiver!.close).toHaveBeenCalledOnce();
  expect(popup.close).toHaveBeenCalledOnce();
  expect(host.textContent).toContain('Sync records');
 }finally{open.mockRestore();await act(async()=>root.unmount())}
});

it('keeps tools below the Twin form and shares the held provider read across re-renders',async()=>{
 const {TwinWorkspacePanel}=await import('../src/features/messages/TwinWorkspacePanel');
 const identity=fixture(),client=providerClient(identity);
 const api=vi.fn(async()=>snapshot);
 const settings={profile:{userId:owner,username:'studio',displayName:'Studio'},agent:null,avatar:null};
 Object.assign(identity,{knownTwinWorkspace:()=>({accountUid:owner,knownSettings:()=>settings,hasPending:()=>false}),twinWorkspace:async()=>({accountUid:owner,connections:api})});
 const host=document.createElement('div'),root=createRoot(host);
 const show=()=>root.render(<TwinWorkspacePanel identity={identity} accountUid={owner} active onBack={()=>{}}/>);
 try{
  await client.list();
  await act(async()=>show());
  await act(async()=>show());
  const row=host.querySelector<HTMLButtonElement>('.twin-tools-entry')!;
  expect(row.previousElementSibling?.matches('form')).toBe(true);
  expect(row.getAttribute('aria-haspopup')).toBe('dialog');
  expect(api).toHaveBeenCalledOnce();
  expect(vault.loadConnectionDisplay).toHaveBeenCalledOnce();
  expect(vault.saveConnectionDisplay).toHaveBeenCalledOnce();
  await act(async()=>{row.click();await vi.dynamicImportSettled()});
  expect(host.querySelector('.connections-sheet .connect-row')?.textContent).toContain('Chat history');
  expect(api).toHaveBeenCalledTimes(2);
  expect(vault.saveConnectionDisplay).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount())}
});
