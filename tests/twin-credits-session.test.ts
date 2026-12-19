import {expect,it,vi} from 'vitest';
import {createHeldSourceView} from '../src/receiz/held-source-view';
import {prepareNeuronBalance,twinCreditsSession} from '../src/receiz/twin-credits-session';
import type {OpenIdentity} from '../src/receiz/native-identity';
import type {TwinUpgradeInput} from '../src/receiz/twin-upgrade';
it('retains one chosen top-up across chat navigation and retries the exact operation after an uncertain response',async()=>{
 const calls:TwinUpgradeInput[]=[],upgradeTwin=vi.fn(async(input:TwinUpgradeInput)=>{calls.push(input);if(calls.length===1)throw Error('response lost');return{accountUid:'owner',twinAccess:true,creditsCheckout:{sessionId:'cs_test_credits12345678',clientSecret:'cs_test_credits12345678_secret_fixture',credits:'2500',amountUsdCents:'2500'}};}),identity={upgradeTwin} as unknown as OpenIdentity;
 const a=twinCreditsSession(identity);await a.start('25');expect(a.known().uncertain).toBe(true);const b=twinCreditsSession(identity);expect(b).toBe(a);await b.start('100');expect(upgradeTwin).toHaveBeenCalledTimes(1);await b.retry();expect(calls[1]).toEqual(calls[0]);expect(b.known().checkout?.credits).toBe('2500');
});
it('shows added credits only after native settlement and keeps an unpaid checkout recoverable',async()=>{
 let paid=false;const identity={upgradeTwin:vi.fn(async(input:TwinUpgradeInput)=>input.action==='credits-checkout'?{accountUid:'owner',twinAccess:true,creditsCheckout:{sessionId:'cs_test_credits12345678',clientSecret:'cs_test_credits12345678_secret_fixture',credits:'1000',amountUsdCents:'1000'}}:{accountUid:'owner',twinAccess:true,creditsStatus:{sessionId:'cs_test_credits12345678',state:paid?'paid':'open',settled:paid},...(paid?{creditsBalance:{grantRemaining:'0',purchasedRemaining:'1000',totalRemaining:'1000'}}:{})})} as unknown as OpenIdentity;
 const session=twinCreditsSession(identity);await session.start('10');await session.check();expect(session.known().settled).toBe(false);expect(session.known().checkout).not.toBeNull();paid=true;await session.check();expect(session.known().settled).toBe(true);expect(session.known().balance?.totalRemaining).toBe('1000');
});
it('honors a top-up click while a balance read is finishing without losing its purchase intent',async()=>{
 let release!:()=>void;const waiting=new Promise<void>(resolve=>{release=resolve;});const upgradeTwin=vi.fn(async(input:TwinUpgradeInput)=>{if(input.action==='credits-balance'){await waiting;return{accountUid:'owner',twinAccess:true,creditsBalance:{grantRemaining:'0',purchasedRemaining:'0',totalRemaining:'0'}};}return{accountUid:'owner',twinAccess:true,creditsCheckout:{sessionId:'cs_test_credits12345678',clientSecret:'cs_test_credits12345678_secret_fixture',credits:'2500',amountUsdCents:'2500'}};});
 const session=twinCreditsSession({upgradeTwin} as unknown as OpenIdentity),balance=session.balance(),purchase=session.start('25');release();await balance;await purchase;expect(upgradeTwin).toHaveBeenCalledTimes(2);expect(session.known().checkout?.credits).toBe('2500');
});
it('allows a new intentional top-up only after native confirmation of the prior one',async()=>{
 const upgradeTwin=vi.fn(async(input:TwinUpgradeInput)=>input.action==='credits-checkout'?{accountUid:'owner',twinAccess:true,creditsCheckout:{sessionId:'cs_test_credits12345678',clientSecret:'cs_test_credits12345678_secret_fixture',credits:'1000',amountUsdCents:'1000'}}:{accountUid:'owner',twinAccess:true,creditsStatus:{sessionId:'cs_test_credits12345678',state:'paid',settled:true}});
 const s=twinCreditsSession({upgradeTwin} as unknown as OpenIdentity);await s.start('10');s.newTopUp();await s.start('25');expect(upgradeTwin).toHaveBeenCalledTimes(1);await s.check();s.newTopUp();await s.start('25');expect(upgradeTwin).toHaveBeenCalledTimes(3);expect(upgradeTwin.mock.calls[2][0]).not.toEqual(upgradeTwin.mock.calls[0][0]);
});

it('paints only the same owner’s retained total and reuses a current share on immediate reopen',async()=>{
 const balance={ownerUid:'owner',totalRemaining:'37',grantRemaining:'0',purchasedRemaining:'37'};
 const read=vi.fn(async()=>({accountUid:'owner',twinAccess:true,share:{personal:'37',visitors:'0',totalRemaining:'37',grantRemaining:'0',purchased:'37'}}));
 const identity={walletReceivingAddress:()=> 'owner',knownMessagingDisplay:()=>({accountUid:'owner',twinHistory:{neurons:balance}}),upgradeTwin:read} as unknown as OpenIdentity;
 const session=twinCreditsSession(identity);
 expect(session.known().balance?.totalRemaining).toBe('37');expect(read).not.toHaveBeenCalled();
 await Promise.all([session.open(true),session.open(true)]);await session.open(true);
 expect(read).toHaveBeenCalledOnce();
 expect(twinCreditsSession({...identity,walletReceivingAddress:()=> 'other'}).known().balance).toBeNull();
});

it('restores the local purchase intent once and skips offline visitor reads until reconnect',async()=>{
 const recover=vi.fn(async()=>null);
 const upgradeTwin=vi.fn(async()=>({accountUid:'owner',share:{personal:'11',visitors:'0',totalRemaining:'11',grantRemaining:'0',purchased:'11'}}));
 const session=twinCreditsSession({walletReceivingAddress:()=> 'owner',upgradeTwin,recoverTwinCreditPurchase:recover} as unknown as OpenIdentity);
 for(let i=0;i<50;i++)await session.open(true,true);
 expect(recover).toHaveBeenCalledOnce();
 expect(upgradeTwin).not.toHaveBeenCalled();
 await session.open(true,false);
 expect(upgradeTwin).toHaveBeenCalledOnce();
 expect(session.known().balance?.totalRemaining).toBe('11');
});

it('keeps the encrypted owner count through cold reopening and a failed or superseded refresh',async()=>{
 const {openMessagingRetention}=await import('../src/receiz/messaging-retention');
 let saved:unknown=null;
 const save=vi.fn(async(value:unknown)=>{saved=structuredClone(value);});
 const reopen=()=>openMessagingRetention({load:async()=>saved,save,isOpen:()=>true});
 const held=await reopen();
 const share={personal:'0',visitors:'0',totalRemaining:'123',purchased:'123',grantRemaining:'0'};
 const identity={walletReceivingAddress:()=> 'owner',knownMessagingDisplay:held.known,retainTwinHistory:held.retainTwinHistory} as unknown as OpenIdentity;
 const first=twinCreditsSession(identity);
 first.reflectBalance(share);await held.flush();
 const updates=vi.fn();const stop=first.subscribe(updates);
 first.reflectBalance({...share});await held.flush();
 expect(updates).not.toHaveBeenCalled();expect(save).toHaveBeenCalledOnce();stop();
 const cold=await reopen();
 let release!:(value:unknown)=>void;
 const upgradeTwin=vi.fn().mockRejectedValueOnce(Error('offline')).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
 const session=twinCreditsSession({...identity,knownMessagingDisplay:cold.known,retainTwinHistory:cold.retainTwinHistory,upgradeTwin});
 expect(session.known().balance?.totalRemaining).toBe('123');
 await session.open(true);expect(session.known().balance?.totalRemaining).toBe('123');
 const reading=session.open(true);
 session.reflectBalance({...share,totalRemaining:'125',purchased:'125'});
 release({accountUid:'owner',share});await reading;
 expect(session.known().balance?.totalRemaining).toBe('125');
 await cold.flush();
 expect((await reopen()).known()?.twinHistory?.neurons?.totalRemaining).toBe('125');
});

it('discards the pre-move allocation if its read completes after the signed Wallet move',async()=>{
 const snapshot=(n:string)=>({accountUid:'holder',creditsBalance:{totalRemaining:n,purchasedRemaining:n,grantRemaining:'0'}});
 let release!:(value:ReturnType<typeof snapshot>)=>void;
 const pending=new Promise<ReturnType<typeof snapshot>>(resolve=>{release=resolve;});
 const upgradeTwin=vi.fn().mockReturnValueOnce(pending).mockResolvedValueOnce(snapshot('50'));
 const session=twinCreditsSession({upgradeTwin,walletReceivingAddress:()=>'holder'} as unknown as OpenIdentity);
 const before=session.balance();
 session.refreshAfterSettlement();
 expect(session.known().awaitingBalance).toBe(true);
 release(snapshot('100'));
 await before;
 expect(session.known().balance?.totalRemaining).toBe('50');
 expect(session.known().awaitingBalance).toBe(false);
 expect(upgradeTwin).toHaveBeenCalledTimes(2);
});

it('shares a visible preview read with immediate Neurons opens without preparing a purchase',async()=>{
 const local=vi.fn(async()=>[]),currency=vi.fn(async()=>[]),recover=vi.fn(async()=>null);
 const held=createHeldSourceView({assertOpen(){},read:local});
 const receipts=createHeldSourceView({assertOpen(){},read:currency});
 const read=vi.fn(async()=>({accountUid:'owner',share:{personal:'19',visitors:'0',totalRemaining:'19',grantRemaining:'0',purchased:'19'}}));
 const identity={walletReceivingAddress:()=> 'owner',knownDeposits:held.known,readHeldDeposits:held.read,connectedCurrencyReceipts:receipts,
   upgradeTwin:read,recoverTwinCreditPurchase:recover} as unknown as OpenIdentity;
 prepareNeuronBalance(identity,true);
 expect(read).not.toHaveBeenCalled();
 for(let i=0;i<50;i++)prepareNeuronBalance(identity,false);
 expect(read).toHaveBeenCalledOnce();
 expect(read).toHaveBeenCalledWith({action:'visitor-share'});
 expect(recover).not.toHaveBeenCalled();
 const session=twinCreditsSession(identity);
 await Promise.all([session.open(true),held.read(),receipts.read()]);
 expect(session.personalUnits()).toBe('19');
 expect(local).toHaveBeenCalledOnce();
 expect(currency).toHaveBeenCalledOnce();
 expect(read).toHaveBeenCalledOnce();
 expect(recover).toHaveBeenCalledOnce();
});

it('never replaces a held Neuron balance or retries a refused owner on preview rerenders',async()=>{
 const balance={ownerUid:'me',totalRemaining:'19',grantRemaining:'0',purchasedRemaining:'19'};
 const read=vi.fn(async()=>({accountUid:'other',creditsBalance:{...balance,totalRemaining:'9000'}}));
 const identity={walletReceivingAddress:()=> 'me',knownMessagingDisplay:()=>({accountUid:'me',twinHistory:{neurons:balance}}),upgradeTwin:read} as unknown as OpenIdentity;
 prepareNeuronBalance(identity,false);
 expect(twinCreditsSession(identity).personalUnits()).toBe('19');
 expect(read).not.toHaveBeenCalled();
 const next={...identity,knownMessagingDisplay:()=>null};
 prepareNeuronBalance(next,false);
 await Promise.resolve();await Promise.resolve();
 prepareNeuronBalance(next,false);
 expect(read).toHaveBeenCalledOnce();
 expect(twinCreditsSession(next).personalUnits()).toBeUndefined();
});
