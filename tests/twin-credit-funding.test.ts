import{expect,it,vi}from'vitest';import{twinCreditsSession}from'../src/receiz/twin-credits-session';import type{OpenIdentity}from'../src/receiz/native-identity';import type{TwinUpgradeInput}from'../src/receiz/twin-upgrade';
function fixture(balance:string){let quote:any;const upgradeTwin=vi.fn(async(i:TwinUpgradeInput)=>{if(i.action==='credits-quote'){quote={schema:'receiz.usage.reserve-purchase.quote.v1',ownerUserId:'owner',clientOperationId:i.operationId,credits:'2500',amountUsdCents:'2500',expiresAt:new Date(Date.now()+60000).toISOString(),bankContributionUsdCents:balance,cardShortfallUsdCents:String(2500n-BigInt(balance)),minimumCardDepositUsdCents:'50',exactCardDepositAvailable:2500n-BigInt(balance)>=50n||balance==='2500'};return{accountUid:'owner',twinAccess:true,creditFunding:{quote}};}if(i.action==='credits-purchase-status')return{accountUid:'owner',twinAccess:true,creditFunding:{quote,purchase:{status:'ready'}}};if(i.action==='credits-purchase')return{accountUid:'owner',twinAccess:true,creditFunding:{quote,purchase:{status:'completed',amountUsdCents:'2500',purchasedCredits:'2500',walletDebitId:'debit',bucketId:'bucket'}}};if(i.action==='credits-checkout')return{accountUid:'owner',twinAccess:true,creditsCheckout:{sessionId:'cs_test_credits12345678',clientSecret:'cs_test_credits12345678_secret_fixture',credits:'2500',amountUsdCents:'2500'}};return{accountUid:'owner',twinAccess:true,creditsBalance:{grantRemaining:'0',purchasedRemaining:'2500',totalRemaining:'2500'}};}),beginCardDeposit=vi.fn(async(amount:string)=>({sessionId:'cs_test_funding12345678',clientSecret:'cs_test_funding12345678_secret_fixture',amountUsdCents:String(Math.round(Number(amount)*100))})),checkCardDeposit=vi.fn(async()=>({status:'credited'}));return{session:twinCreditsSession({upgradeTwin,beginCardDeposit,checkCardDeposit}as unknown as OpenIdentity),upgradeTwin,beginCardDeposit,checkCardDeposit};}
it('quotes without spending, then uses sufficient Reserve once after approval',async()=>{const f=fixture('2500');await f.session.prepare('25');expect(f.upgradeTwin.mock.calls.map(c=>c[0].action)).toEqual(['credits-quote']);await f.session.approve();expect(f.beginCardDeposit).not.toHaveBeenCalled();expect(f.session.known().settled).toBe(true);await f.session.approve();expect(f.upgradeTwin.mock.calls.filter(c=>c[0].action==='credits-purchase')).toHaveLength(1);});
it('funds only the reviewed card shortfall and waits for native deposit settlement before granting credits',async()=>{const f=fixture('1800');await f.session.prepare('25');await f.session.approve();expect(f.beginCardDeposit).toHaveBeenCalledWith('7.00',true);expect(f.session.known().settled).toBe(false);f.checkCardDeposit.mockResolvedValueOnce({status:'open'});await f.session.check();expect(f.upgradeTwin.mock.calls.filter(c=>c[0].action==='credits-purchase')).toHaveLength(0);await f.session.check();expect(f.session.known().settled).toBe(true);expect(f.beginCardDeposit).toHaveBeenCalledTimes(1);});
it('uses the direct credit card checkout when no Reserve is available',async()=>{const f=fixture('0');await f.session.prepare('25');await f.session.approve();expect(f.beginCardDeposit).not.toHaveBeenCalled();expect(f.session.known().checkout?.amountUsdCents).toBe('2500');expect(f.upgradeTwin.mock.calls.at(-1)![0].action).toBe('credits-checkout');});
it('retries the exact approved Reserve purchase after a lost response rather than getting stuck in ready status',async()=>{const f=fixture('2500');await f.session.prepare('25');f.upgradeTwin.mockRejectedValueOnce(Error('lost'));await f.session.approve();expect(f.session.known().uncertain).toBe(true);await f.session.check();expect(f.session.known().settled).toBe(true);const purchases=f.upgradeTwin.mock.calls.map(c=>c[0]).filter(i=>i.action==='credits-purchase');expect(purchases).toHaveLength(2);expect(purchases[1]).toEqual(purchases[0]);});
it('remembers confirmed card funding when the following credit purchase needs recovery',async()=>{const f=fixture('1800');await f.session.prepare('25');await f.session.approve();f.upgradeTwin.mockRejectedValueOnce(Error('purchase response lost'));await f.session.check();expect(f.checkCardDeposit).toHaveBeenCalledTimes(1);await f.session.check();expect(f.checkCardDeposit).toHaveBeenCalledTimes(1);expect(f.beginCardDeposit).toHaveBeenCalledTimes(1);expect(f.session.known().settled).toBe(true);});
it('refreshes an expired unused quote for the same selected amount without charging',async()=>{const f=fixture('2500');await f.session.prepare('25');f.session.known().funding!.quote.expiresAt='2020-01-01T00:00:00.000Z';await f.session.prepare('25');expect(f.upgradeTwin.mock.calls.map(c=>c[0].action)).toEqual(['credits-quote','credits-quote']);expect(f.beginCardDeposit).not.toHaveBeenCalled();});
it('uses full direct card checkout when the held account source does not qualify native Reserve execution',async()=>{const f=fixture('2500'),original=f.upgradeTwin.getMockImplementation()!;f.upgradeTwin.mockImplementationOnce(async input=>({...await original(input),creditsReserveEligible:false}));await f.session.prepare('25');expect(f.session.known().reserveEligible).toBe(false);await f.session.approve();expect(f.beginCardDeposit).not.toHaveBeenCalled();expect(f.upgradeTwin.mock.calls.at(-1)![0].action).toBe('credits-checkout');expect(f.upgradeTwin.mock.calls.filter(c=>c[0].action==='credits-purchase')).toHaveLength(0);});
it('recovers an encrypted pending native purchase before allowing a new quote or card checkout',async()=>{
 const f=fixture('2500');await f.session.prepare('25');const held=f.session.known().funding!,upgradeTwin=f.upgradeTwin;const recoverTwinCreditPurchase=vi.fn(async()=>({operationId:held.quote.clientOperationId,amountUsd:'25',funding:{...held,purchase:{status:'ready' as const}}}));const session=twinCreditsSession({upgradeTwin,recoverTwinCreditPurchase} as unknown as OpenIdentity);const before=upgradeTwin.mock.calls.length;await session.prepare('100');expect(session.known().amountUsd).toBe('25');expect(session.known().uncertain).toBe(true);expect(upgradeTwin.mock.calls).toHaveLength(before);await session.check();expect(session.known().settled).toBe(true);expect(upgradeTwin.mock.calls.slice(before).map(c=>c[0].action)).toEqual(['credits-purchase-status','credits-purchase','credits-balance']);expect(recoverTwinCreditPurchase).toHaveBeenCalledTimes(1);
});
it('accepts explicit balance funding terms and refuses a split that drops or duplicates either source',async()=>{
 const {readTwinCreditFunding}=await import('../src/receiz/twin-credit-funding');const quote={schema:'receiz.usage.balance-purchase.quote.v1',fundingPolicy:'reserve-settlement-card',ownerUserId:'owner',clientOperationId:'balance-funding-test',credits:'1000',amountUsdCents:'1000',expiresAt:'2099-01-01T00:00:00Z',bankContributionUsdCents:'975',reserveContributionUsdCents:'600',settlementContributionUsdCents:'375',cardShortfallUsdCents:'25',minimumCardDepositUsdCents:'50',exactCardDepositAvailable:false};
 expect(readTwinCreditFunding({quote},'owner','balance-funding-test').quote).toEqual(quote);
 expect(()=>readTwinCreditFunding({quote:{...quote,settlementContributionUsdCents:'400'}},'owner','balance-funding-test')).toThrow();
});
it('keeps the new balance policy through minimum-card shortfall funding and the exact native purchase',async()=>{
 const f=fixture('2475'),original=f.upgradeTwin.getMockImplementation()!;
 f.upgradeTwin.mockImplementation(async input=>{const result=await original(input);if(result.creditFunding?.quote)Object.assign(result.creditFunding.quote,{schema:'receiz.usage.balance-purchase.quote.v1',fundingPolicy:'reserve-settlement-card',reserveContributionUsdCents:'1000',settlementContributionUsdCents:'1475'});return result;});
 await f.session.prepare('25');expect(f.upgradeTwin.mock.calls[0][0]).toMatchObject({action:'credits-quote',fundingMode:'balance'});
 await f.session.approve();expect(f.beginCardDeposit).toHaveBeenCalledExactlyOnceWith('0.50',true);expect(f.session.known().funding?.quote.cardShortfallUsdCents).toBe('25');
 await f.session.check();expect(f.session.known().settled).toBe(true);expect(f.beginCardDeposit).toHaveBeenCalledOnce();for(const [input] of f.upgradeTwin.mock.calls)if(input.action==='credits-purchase'||input.action==='credits-purchase-status')expect(input.fundingMode).toBe('balance');
});

it('does not hold confirmation on a balance refresh or replay the debit after that read fails',async()=>{
 const f=fixture('2500'),original=f.upgradeTwin.getMockImplementation()!;
 let reject!:(e:Error)=>void;
 const pending=new Promise<never>((_,fail)=>{reject=fail;});
 f.upgradeTwin.mockImplementation(i=>i.action==='credits-balance'?pending:original(i));
 await f.session.prepare('25');await f.session.approve();
 expect(f.session.known()).toMatchObject({settled:true,pending:false,uncertain:false});
 reject(Error('offline'));await Promise.resolve();await f.session.check();
 expect(f.session.known()).toMatchObject({settled:true,uncertain:false,readError:true});
 expect(f.upgradeTwin.mock.calls.filter(c=>c[0].action==='credits-purchase')).toHaveLength(1);
 f.session.newTopUp();
 expect(f.session.known()).toMatchObject({settled:false,funding:null,amountUsd:null});
});

it('keeps the last confirmed amount across settlement until a fresh observation replaces it',async()=>{
 const f=fixture('2500'),original=f.upgradeTwin.getMockImplementation()!;
 f.session.reflectBalance({totalRemaining:'90',personal:'90',purchased:'90',visitors:'0',grantRemaining:'0'});
 let finish!:(value:any)=>void;
 const pending=new Promise<any>(resolve=>{finish=resolve;});
 f.upgradeTwin.mockImplementation(i=>i.action==='credits-balance'?pending:original(i));
 const paints:string[]=[];
 const stop=f.session.subscribe(()=>paints.push(f.session.known().balance?.totalRemaining??'missing'));
 await f.session.prepare('25');await f.session.approve();
 expect(f.session.known()).toMatchObject({settled:true,awaitingBalance:true,balance:{totalRemaining:'90'}});
 f.session.newTopUp();
 const observation=f.session.balance();
 finish({accountUid:'owner',creditsBalance:{grantRemaining:'0',purchasedRemaining:'2580',totalRemaining:'2580'}});
 await observation;
 expect(f.session.known()).toMatchObject({awaitingBalance:false,balance:{totalRemaining:'2580'}});
 expect(paints).not.toContain('missing');
 expect(paints).not.toContain('2590');
 stop();
});
