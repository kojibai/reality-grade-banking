// @vitest-environment happy-dom
import {act}from'react';import{createRoot}from'react-dom/client';import{expect,it,vi}from'vitest';import{TwinCreditsPanel}from'../src/features/messages/TwinCreditsPanel';import{twinCreditsSession}from'../src/receiz/twin-credits-session';import type{OpenIdentity}from'../src/receiz/native-identity';import type{TwinUpgradeInput}from'../src/receiz/twin-upgrade';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
it('renders exact recovered decimal dollars after native expiry without crashing or changing the quoted credit amount',async()=>{
 const quote={schema:'receiz.usage.reserve-purchase.quote.v1' as const,ownerUserId:'owner',clientOperationId:'retained-operation-0001',credits:'2501',amountUsdCents:'2501',expiresAt:'2020-01-01T00:00:00.000Z',bankContributionUsdCents:'2501',cardShortfallUsdCents:'0',minimumCardDepositUsdCents:'50' as const,exactCardDepositAvailable:true};
 const identity={recoverTwinCreditPurchase:async()=>({operationId:quote.clientOperationId,amountUsd:'25.01',funding:{quote,purchase:{status:'quote_expired' as const}}}),upgradeTwin:vi.fn(async(i:TwinUpgradeInput)=>{if(i.action==='credits-quote')return new Promise<never>(()=>{});return{accountUid:'owner',twinAccess:true,creditsBalance:{grantRemaining:'0',purchasedRemaining:'0',totalRemaining:'0'}};})}as unknown as OpenIdentity;
 await twinCreditsSession(identity).balance();const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host);try{await act(async()=>root.render(<TwinCreditsPanel identity={identity} onBack={()=>{}}/>));expect(host.textContent).toContain('2,501');expect(host.textContent).not.toContain('2,500');expect(identity.upgradeTwin).not.toHaveBeenCalledWith(expect.objectContaining({action:'credits-purchase'}));}finally{await act(async()=>root.unmount());host.remove();}
});
it('reports a confirmed top-up without submitting a payment or sending the saved message',async()=>{
 const quote={schema:'receiz.usage.reserve-purchase.quote.v1' as const,ownerUserId:'owner',clientOperationId:'retained-operation-0002',credits:'2500',amountUsdCents:'2500',expiresAt:'2099-01-01T00:00:00.000Z',bankContributionUsdCents:'2500',cardShortfallUsdCents:'0',minimumCardDepositUsdCents:'50' as const,exactCardDepositAvailable:true};
 const onFunded=vi.fn(),identity={recoverTwinCreditPurchase:async()=>({operationId:quote.clientOperationId,amountUsd:'25',funding:{quote,purchase:{status:'completed' as const,amountUsdCents:'2500',purchasedCredits:'2500',walletDebitId:'debit-fixture',bucketId:'bucket-fixture'}}}),upgradeTwin:vi.fn(async()=>({accountUid:'owner',twinAccess:true,creditsBalance:{grantRemaining:'0',purchasedRemaining:'2500',totalRemaining:'2500'}}))} as unknown as OpenIdentity;
 const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host);
 try{await act(async()=>root.render(<TwinCreditsPanel identity={identity} onBack={()=>{}} onFunded={onFunded}/>));expect(onFunded).toHaveBeenCalledOnce();expect(host.textContent).toContain('Ready to keep going.');expect(identity.upgradeTwin).not.toHaveBeenCalledWith(expect.objectContaining({action:'credits-purchase'}));}finally{await act(async()=>root.unmount());host.remove();}
});

it('renders the retained total on the first frame and replaces it once both account inputs are available',async()=>{
 const {openMessagingRetention}=await import('../src/receiz/messaging-retention');
 let saved:unknown=null;
 const save=vi.fn(async(value:unknown)=>{saved=structuredClone(value);});
 const reopen=()=>openMessagingRetention({load:async()=>saved,save,isOpen:()=>true});
 const owner='fixture-holder',held=await reopen();
 const previous=twinCreditsSession({walletReceivingAddress:()=>owner,retainTwinHistory:held.retainTwinHistory} as unknown as OpenIdentity);
 previous.reflectBalance({personal:'12',totalRemaining:'12',purchased:'12',grantRemaining:'0',visitors:'0'});
 previous.rememberTotal(43n);
 await held.flush();
 const cold=await reopen();
 expect(cold.known()?.twinHistory?.neuronTotal).toEqual({ownerUid:owner,units:'43'});
 let finish!:(value:unknown)=>void;
 const pending=new Promise(resolve=>{finish=resolve;});
 const identity={walletReceivingAddress:()=>owner,knownMessagingDisplay:cold.known,retainTwinHistory:cold.retainTwinHistory,
   readHeldDeposits:()=>pending,upgradeTwin:vi.fn(async()=>({accountUid:owner,share:{personal:'18',totalRemaining:'18',purchased:'18',grantRemaining:'0',visitors:'0'}}))} as unknown as OpenIdentity;
 const session=twinCreditsSession(identity);
 expect(session.personalUnits()).toBe('12');
 expect(twinCreditsSession({...identity,walletReceivingAddress:()=> 'other'}).lastTotal()).toBeUndefined();
 const host=document.createElement('div'),root=createRoot(host);
 const total=()=>host.querySelector('.bank-credits-balance strong')?.textContent;
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 try{
  await act(async()=>root.render(<TwinCreditsPanel account active={false} identity={identity} onBack={()=>{}}/>));
  expect(total()).toBe('43');
  await act(async()=>root.render(<TwinCreditsPanel account identity={identity} onBack={()=>{}}/>));
  expect(total()).toBe('43');
  expect(session.personalUnits()).toBe('18');
  await act(async()=>{finish([]);await pending;});
  expect(total()).toBe('18');
  expect(session.lastTotal()).toBe('18');
  await cold.flush();
  expect((await reopen()).known()?.twinHistory?.neuronTotal?.units).toBe('18');
 }finally{act(()=>root.unmount());vi.unstubAllGlobals();}
});
