// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {Ledger} from '../src/features/ledger/Ledger';
import {parsePrivateHistoryPage} from '../src/receiz/private-history';
vi.mock('../src/receiz/usePublicNetwork',()=>({usePublicNetwork:()=>({records:[],sources:{},bootstrap:false,refresh:vi.fn(),loadMore:vi.fn()})}));
vi.mock('../src/features/ledger/useLedgerValueSource',()=>({useLedgerValueSource:()=>null}));
it('makes received and sent amounts explicit in My history while keeping their underlying payment witnesses together',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 const records=parsePrivateHistoryPage({ok:true,accountUserId:'me',nextCursor:null,events:[
  {id:'in',kind:'chat_transfer',transferId:'in',amountUsdCents:'1250',sender:{userId:'other'},recipient:{userId:'me'}},
  {id:'out',kind:'chat_transfer',transferId:'out',amountUsdCents:'2500',sender:{userId:'me'},recipient:{userId:'other'}},
  {id:'unknown',kind:'chat_transfer',amountUsdCents:'500'},
 ]},'me').records;
 const host=document.createElement('div'),root=createRoot(host),fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 try{
  await act(async()=>root.render(<Ledger active={false} personalHistory={{records,available:true,completeAtSealedHead:true}}/>));
  await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='My history')!.click());
  const rows=[...host.querySelectorAll('.ledger-event')];
  expect(rows[0].querySelector('.row-copy strong')?.textContent).toBe('Money Received');
  expect(rows[0].querySelector('.ledger-value strong')?.textContent).toBe('+$12.50');
  expect(rows[0].querySelector('.asset-mark.deposit')).not.toBeNull();
  expect(rows[1].querySelector('.row-copy strong')?.textContent).toBe('Money Sent');
  expect(rows[1].querySelector('.ledger-value strong')?.textContent).toBe('−$25.00');
  expect(rows[1].querySelector('.asset-mark.send')).not.toBeNull();
  expect(rows[2].querySelector('.ledger-value strong')?.textContent).toBe('$5.00');
  const filters=host.querySelector('nav[aria-label="Your activity direction"]')!;
  const filter=(label:string)=>[...filters.querySelectorAll('button')].find(button=>button.textContent===label)!;
  await act(async()=>filter('Received').click());
  expect(host.querySelectorAll('.ledger-event')).toHaveLength(1);
  expect(host.querySelector('.row-copy strong')?.textContent).toBe('Money Received');
  expect(filter('Received').getAttribute('aria-pressed')).toBe('true');
  await act(async()=>filter('Sent').click());
  expect(host.querySelectorAll('.ledger-event')).toHaveLength(1);
  expect(host.querySelector('.row-copy strong')?.textContent).toBe('Money Sent');
  await act(async()=>filter('All').click());
  expect(host.querySelectorAll('.ledger-event')).toHaveLength(3);
  expect(fetch).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());vi.unstubAllGlobals();}
});

it('shows a personal debit once under Currencies with the original rate, pulse and Neuron mark',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 const records=parsePrivateHistoryPage({ok:true,accountUserId:'me',nextCursor:null,events:[
  {id:'wallet_ledger:1',kind:'wallet_ledger_entry',ledgerEntryKind:'ai_credit_purchase',amountUsdCents:'2500',direction:'debit',
   neuronPurchase:{credits:'3125',amountUsdCents:'2500',neuronPriceMicros:8000,neuronPulse:123}},
  {id:'other',kind:'chat_transfer',amountUsdCents:'100'}
 ]},'me').records;
 const host=document.createElement('div'),root=createRoot(host);
 try{
   await act(async()=>root.render(<Ledger initialTab="mine" active={false} personalHistory={{records,available:true,completeAtSealedHead:true}}/>));
   await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Currencies')!.click());
   expect(host.querySelectorAll('.ledger-event')).toHaveLength(1);
   expect(host.textContent).toContain('Neurons purchased');
   expect(host.querySelector('.ledger-event .asset-row .asset-mark img')?.getAttribute('src')).toBe('/neuron.png');
   await act(async()=>host.querySelector<HTMLButtonElement>('button.asset-row')!.click());
   expect(host.textContent).toContain('$0.008000 each');
   expect(host.textContent).toContain('Pulse 123');
 }finally{await act(async()=>root.unmount());}
});

it('uses the same personal currency groups for Activity and the Ledger, including received ownership and sold-out positions',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 const {projectAccountHistoryRecords}=await import('../src/receiz/account-history-direction');
 const assetId='c'.repeat(64);
 const currency={assetId,symbol:'FIELD',priceUsdCentsPerUnit:'25',quantityMicro:'2000000'};
 const records=projectAccountHistoryRecords('actions',[
   {id:'purchase',actionKind:'asset.buy-currency',currency:{...currency,tradeUsdCents:'50'}},
   {id:'sale',actionKind:'asset.sell-currency',currency:{...currency,tradeUsdCents:'45'}},
   {id:'sent',actionKind:'asset.send-ownership',actorUserId:'me',subjectUserId:'other',currency},
   {id:'received',actionKind:'asset.send-ownership',actorUserId:'other',subjectUserId:'me',currency},
   {id:'unknown',actionKind:'asset.send-ownership',currency},
   {id:'other',actionKind:'asset.send-ownership',actorUserId:'me',subjectUserId:'other'},
 ],'me');
 const host=document.createElement('div'),portal=document.createElement('div'),root=createRoot(host);
 const open=vi.fn(),fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 const click=(label:string)=>act(async()=>{
   const selector=portal.querySelector<HTMLSelectElement>('[aria-label="Filter by activity"]')!;
   selector.value=label;
   selector.dispatchEvent(new Event('change',{bubbles:true}));
 });
 try{
   const receipts=Object.assign([],{observations:new Map([[assetId,[
     {transactionId:'first',kai:'1000000',quantity:1000000n,basis:25n},
     {transactionId:'purchase',kai:'2000000',quantity:3000000n,basis:75n,side:'buy' as const,moved:2000000n,amount:'50'},
   ]]])});
   await act(async()=>root.render(<Ledger active={false} currencyActivity={{node:portal,receipts,sources:[]}} onCurrencyLedger={open}
     personalHistory={{records,available:true,completeAtSealedHead:true}}/>));
   expect(portal.querySelectorAll('.asset-row')).toHaveLength(5);
   // Opening one receipt must not reformat its siblings. A changed
   // source with the very same ID still updates its visible quantity.
   const time=vi.spyOn(await import('../src/receiz/ledger-inspection'),'ledgerRecordedTime');
   try{
     const toggle=()=>act(async()=>portal.querySelector<HTMLButtonElement>('.asset-row')!.click());
     await toggle();await toggle();
     expect(time.mock.calls.filter(([r])=>r.sourceId==='sale'||r.sourceId==='sent')).toHaveLength(0);
     const changed=records.map(r=>r.sourceId==='sale'?{...r,details:{...r.details,currency:{...currency,quantityMicro:'7000000',tradeUsdCents:'45'}}}:r);
     await act(async()=>root.render(<Ledger active={false} currencyActivity={{node:portal,receipts,sources:[]}} onCurrencyLedger={open}
       personalHistory={{records:changed,available:true,completeAtSealedHead:true}}/>));
     expect(portal.textContent).toContain('7 FIELD');
     expect(time.mock.calls.some(([r])=>r.sourceId==='sale')).toBe(true);
   }finally{time.mockRestore();}
   await click('Bought');
   await act(async()=>portal.querySelector<HTMLButtonElement>('.asset-row')!.click());
   const detail=portal.querySelector('.currency-event-detail')!;
   expect(detail.textContent).toContain('Balance before1 FIELD');
   expect(detail.textContent).toContain('Balance after3 FIELD');
   expect(detail.textContent).toContain('Cost basis after$0.75');
   expect(detail.querySelector('.value-chart svg')).toBeTruthy();
   for(const label of ['Bought','Sold','Sent','Received']){
     await click(label);
     expect(portal.querySelectorAll('.asset-row')).toHaveLength(1);
     expect(portal.querySelector('.asset-row')?.textContent).toContain(label+' FIELD');
   }
   await act(async()=>portal.querySelector<HTMLButtonElement>('.asset-row')!.click());
   expect(open).not.toHaveBeenCalled();
   expect(portal.querySelector('.currency-event-detail')?.textContent).toContain('2 FIELD');
   expect(portal.querySelector('.currency-event-detail')?.textContent).toContain('Transfer value$0.50');
   expect(portal.querySelector('.currency-event-detail')?.textContent).not.toContain('Balance after');
   await act(async()=>portal.querySelector<HTMLButtonElement>('.currency-event-detail button')!.click());
   expect(open).toHaveBeenCalledOnce();
   expect(host.querySelector('input')?.value).toBe('actions:received');
   expect(host.querySelectorAll('.ledger-event')).toHaveLength(1);
   expect(host.querySelector('.ledger-event [aria-expanded=true]')).toBeTruthy();
   expect(host.querySelector('.ledger-event')?.textContent).toContain('Received');
   await act(async()=>portal.querySelector<HTMLButtonElement>('.currency-activity>.subtle-link')!.click());
   expect(host.querySelectorAll('.ledger-event')).toHaveLength(5);
   expect(fetch).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});

it('shows every held order across currencies once alongside the private activity and follows the exact order to Ledger',async()=>{
 const {projectAccountHistoryRecords}=await import('../src/receiz/account-history-direction');
 const first='a'.repeat(64),second='b'.repeat(64);
 const event=(transactionId:string,kind:string,side:'buy'|'sell'|'send',symbol:string,n:number)=>({
   transactionId,kind:'asset.'+kind,kai:String(n*1000000),quantity:side==='sell'?0n:1000000n,
   basis:side==='sell'?0n:25n,side,moved:1000000n,unitCents:'25',symbol,amount:side==='send'?undefined:'25'});
 const receipts=Object.assign([],{observations:new Map([
   [first,[event('t1','buy-currency','buy','GOLD',1),event('t2','sell-currency','sell','GOLD',2)]],
   [second,[event('t3','buy-currency','buy','FIELD',3),event('t4','send-ownership','send','FIELD',4)]],
 ])});
 const records=projectAccountHistoryRecords('actions',[
   {id:'t1',actionKind:'asset.buy-currency',currency:{assetId:first,symbol:'GOLD',priceUsdCentsPerUnit:'25',quantityMicro:'1000000',tradeUsdCents:'25'}},
   {id:'t5',actionKind:'asset.send-ownership',actorUserId:'other',subjectUserId:'me',
    currency:{assetId:second,symbol:'FIELD',priceUsdCentsPerUnit:'25',quantityMicro:'1000000'}},
 ],'me');
 const host=document.createElement('div'),portal=document.createElement('div'),root=createRoot(host);
 try{
   await act(async()=>root.render(<Ledger active={false} currencyActivity={{node:portal,receipts,sources:[]}}
     personalHistory={{records,available:true,completeAtSealedHead:true}}/>));
   expect(portal.querySelectorAll('.asset-row')).toHaveLength(5);
   for(const label of ['Bought GOLD','Sold GOLD','Bought FIELD','Sent FIELD','Received FIELD'])expect(portal.textContent).toContain(label);
   await act(async()=>[...portal.querySelectorAll<HTMLButtonElement>('.asset-row')].find(b=>b.textContent?.includes('Sold GOLD'))!.click());
   await act(async()=>portal.querySelector<HTMLButtonElement>('.currency-event-detail button')!.click());
   expect(host.querySelector('input')?.value).toBe('actions:t2');
   expect(host.querySelectorAll('.ledger-event')).toHaveLength(1);
 }finally{await act(async()=>root.unmount());}
});

it('keeps connected trades after restore and counts the overlapping local receipt exactly once by its source',async()=>{
 const {neuronAssetId}=await import('../src/receiz/public-asset-page');
 const {projectAccountHistoryRecords}=await import('../src/receiz/account-history-direction');
 const currency={assetId:neuronAssetId,symbol:'NEU',priceUsdCentsPerUnit:'2',quantityMicro:'1000000'};
 const buy={id:'a'.repeat(64),entryHash:'a'.repeat(64),actorUserId:'me',actionKind:'asset.buy-currency',
   nativeAssetSourceSha256:'d'.repeat(64),currency,kaiUpulse:'1000002'};
 const transfer={id:'b'.repeat(64),entryHash:'b'.repeat(64),subjectUserId:'me',actionKind:'asset.send-ownership',
   nativeAssetSourceSha256:'c'.repeat(64),currency,kaiUpulse:'2000000'};
 const wire={ok:true,accountUserId:'me',events:[],currencyActions:[buy,transfer],nextCursor:null};
 const restored=parsePrivateHistoryPage(JSON.parse(parsePrivateHistoryPage(wire,'me').sourceJson),'me');
 expect(()=>parsePrivateHistoryPage({...wire,currencyActions:[{...buy,actorUserId:'other'}]},'me')).toThrow();
 const carried=projectAccountHistoryRecords('actions',[{...buy,currency:undefined}],'me');
 const receipts=Object.assign([],{observations:new Map([[neuronAssetId,[{transactionId:'receipt-id',kind:buy.actionKind,
   sourceDigest:buy.nativeAssetSourceSha256,unitCents:'2',kai:'1000000',quantity:1000000n,basis:2n,side:'buy' as const,symbol:'NEU'}]]])});
 const portal=document.createElement('div'),root=createRoot(document.createElement('div'));
 try{
   const privateHistory={cache:{records:restored.records}} as never;
   for(const current of [[],receipts]){
     await act(async()=>root.render(<Ledger active={false} currencyActivity={{node:portal,receipts:current,sources:[]}}
       privateHistory={privateHistory} personalHistory={{records:carried,available:true,completeAtSealedHead:false}}/>));
     expect(portal.querySelectorAll('.asset-row')).toHaveLength(2);
     expect(portal.textContent).toContain('Bought NEU');
     expect(portal.textContent).toContain('Received NEU');
   }
 }finally{await act(async()=>root.unmount());}
});

it('opens each restored private currency movement with its own units and value without a new read',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 const {neuronAssetId}=await import('../src/receiz/public-asset-page');
 const currency={assetId:neuronAssetId,symbol:'NEU',priceUsdCentsPerUnit:'2',quantityMicro:'3000000'};
 const currencyActions=['buy-currency','sell-currency','send-ownership','send-ownership'].map((kind,i)=>{
   const id=String(i+1).repeat(64);
   return {id,entryHash:id,actionKind:'asset.'+kind,...(i===3?{subjectUserId:'me'}:{actorUserId:'me'}),
     currency:i<2?{...currency,tradeUsdCents:i?'8':'9',neuronEvent:i?'sell':'buy'}:currency};
 });
 const first=parsePrivateHistoryPage({ok:true,accountUserId:'me',events:[],currencyActions,nextCursor:null},'me');
 const records=parsePrivateHistoryPage(JSON.parse(first.sourceJson),'me').records;
 const host=document.createElement('div'),root=createRoot(host),fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 try{
  await act(async()=>root.render(<Ledger initialTab="mine" active={false} personalHistory={{records,available:true,completeAtSealedHead:true}}/>));
  const events=[...host.querySelectorAll('.ledger-event')];
  expect(events).toHaveLength(4);
  for(const [label,detail] of [['Bought NEU','Amount paid$0.09'],['Sold NEU','Sale proceeds$0.08'],['Sent NEU','Transfer value$0.06'],['Received NEU','Transfer value$0.06']]){
   const event=events.find(e=>e.querySelector('.row-copy strong')?.textContent===label)!;
   expect(event.querySelector('.currency-mark img')?.getAttribute('src')).toBe('/neuron.png');
   for(let i=0;i<2;i++){
    const toggle=()=>act(async()=>event.querySelector<HTMLButtonElement>('.asset-row')!.click());
    await toggle();
    const body=event.querySelector('.ledger-inspector')!;
    expect(body.textContent).toContain('3 NEU');
    expect(body.textContent).toContain(detail);
    expect(body.querySelector('.currency-mark img')?.getAttribute('src')).toBe('/neuron.png');
    await toggle();
   }
  }
  expect(fetch).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});

it('uses an exact private receipt to complete missing units once and refuses a different source',async()=>{
 const {includeCurrencyReceipts}=await import('../src/features/ledger/currency-records');
 const {ledgerValueForRecord}=await import('../src/receiz/ledger-value');
 const assetId='a'.repeat(64),id='b'.repeat(64),digest='c'.repeat(64);
 const kind='asset.send-ownership';
 const {records}=parsePrivateHistoryPage({ok:true,accountUserId:'me',events:[],nextCursor:null,currencyActions:[
  {id,entryHash:id,actorUserId:'me',nativeAssetSourceSha256:digest,actionKind:kind,
    currency:{assetId,symbol:'FIELD',priceUsdCentsPerUnit:'25'}}]},'me');
 const snapshot=(sourceDigest:string)=>Object.assign([],{observations:new Map([[assetId,[
  {transactionId:id,sourceDigest,kind,kai:'2000000',quantity:5000000n,basis:null,side:'send' as const,
    symbol:'FIELD',moved:2000000n,unitCents:'25'}]]])});
 expect(includeCurrencyReceipts(records,snapshot('d'.repeat(64)),[])).toBe(records);
 const local=snapshot(digest);
 const enriched=includeCurrencyReceipts(records,local,[]);
 expect(enriched).toHaveLength(1);
 expect(ledgerValueForRecord(enriched[0]).amountUsdCents).toBe('50');
 expect(includeCurrencyReceipts(enriched,local,[])).toBe(enriched);
});
