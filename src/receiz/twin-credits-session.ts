import {kaiPulseNowBridge} from '../../native/receiz/app/utils/kai_pulse';
import type {OpenIdentity} from './native-identity';
import type {NeuronShare,TwinUpgradeInput,TwinUpgradeResult} from './twin-upgrade';
import {readTwinCreditFunding,creditFundingCents,creditFundingDollars,type TwinCreditFunding} from './twin-credit-funding';
import type{CardCheckout}from'./card-deposit';
type State={awaitingBalance?:boolean;previewRate?:number;share?:NeuronShare;readError?:boolean;checkout:(CardCheckout&{credits?:string})|null;balance:TwinUpgradeResult['creditsBalance']|null;funding:TwinCreditFunding|null;reserveEligible:boolean;fundingStarted:boolean;pending:boolean;uncertain:boolean;settled:boolean;error:string;notice:string;amountUsd:string|null};
const sessions=new WeakMap<OpenIdentity,ReturnType<typeof createSession>>();
function createSession(identity:OpenIdentity){
 let state:State={checkout:null,balance:null,funding:null,reserveEligible:true,fundingStarted:false,pending:false,uncertain:false,settled:false,error:'',notice:'',amountUsd:null},operation:Extract<TwinUpgradeInput,{action:'credits-checkout'}>|null=null,quoteIntent:{operationId:string;amountUsd:string}|null=null,deposit=false,depositCredited=false,flight:Promise<void>|null=null;
 const display=identity.knownMessagingDisplay?.();
 const uid=identity.walletReceivingAddress?.()??identity.knownWallet?.()?.wallet.userId;
 const saved=display?.twinHistory?.neurons;
 const shown=display?.twinHistory?.neuronTotal;
 let lastTotal=uid&&display?.accountUid===uid&&shown?.ownerUid===uid?shown.units:undefined;
 let lastWallet=lastTotal===undefined?undefined:shown?.walletUnits;
 let lastWalletKai=lastWallet===undefined?undefined:shown?.walletKai;
 function rememberTotal(units:bigint,walletUnits?:bigint,walletKai?:string){
   const owner=identity.walletReceivingAddress?.()??uid;
   if(!uid||owner!==uid||state.awaitingBalance||state.readError)return;
   const value=units.toString();
   const wallet=walletUnits?.toString();
   if(lastWalletKai&&walletKai&&BigInt(walletKai)<BigInt(lastWalletKai))return;
   if(lastTotal===value&&lastWallet===wallet&&lastWalletKai===walletKai)return;
   lastWalletKai=walletKai;
   lastTotal=value;lastWallet=wallet;
   identity.retainTwinHistory?.(uid,{neuronTotal:{ownerUid:uid,units:value,walletUnits:wallet,...(walletKai?{walletKai}:{})}});
 }
 if(uid&&display?.accountUid===uid&&saved?.ownerUid===uid&&(saved.grantRemaining==="0"||!!saved.expiresAt&&Date.parse(saved.expiresAt)>Date.now()))state.balance=saved;
 function keepBalance(balance:NonNullable<State['balance']>,expiresAt?:string){
   const owner=identity.walletReceivingAddress?.()??uid;
   if(!owner||!identity.retainTwinHistory)return;
   const previous=identity.knownMessagingDisplay?.()?.twinHistory?.neurons;
   if(balance.grantRemaining==='0')expiresAt=undefined;
   if(previous?.ownerUid===owner&&previous.totalRemaining===balance.totalRemaining&&
     previous.purchasedRemaining===balance.purchasedRemaining&&previous.grantRemaining===balance.grantRemaining&&previous.expiresAt===expiresAt)return;
   identity.retainTwinHistory(owner,{neurons:{...balance,ownerUid:owner,expiresAt}});
 }
 let lastRead=-1,revision=0,accountView=false;
 let hydrated=false,hydration:Promise<void>|null=null,recoveredIntent=false;
 async function hydrate(){if(hydrated)return;if(hydration)return hydration;hydration=(async()=>{const held=await identity.recoverTwinCreditPurchase?.();if(held){quoteIntent={operationId:held.operationId,amountUsd:held.amountUsd};const funding=readTwinCreditFunding(held.funding,held.funding.quote.ownerUserId,held.operationId);recoveredIntent=funding.purchase?.status!=='completed'&&funding.purchase?.status!=='quote_expired';publish({amountUsd:held.amountUsd,funding,fundingStarted:recoveredIntent,settled:funding.purchase?.status==='completed',uncertain:recoveredIntent,notice:recoveredIntent?'Your previous top-up is saved. Check this same purchase to continue.':funding.purchase?.status==='quote_expired'?'The previous quote expired without a purchase. Review your current funding.':'Your Neurons are added.'});}hydrated=true;})().finally(()=>{hydration=null;});return hydration;}
 const listeners=new Set<()=>void>(),publish=(patch:Partial<State>)=>{state={...state,...patch};for(const listener of listeners)listener();};
 const perform=(work:()=>Promise<void>,effect=false)=>{if(flight)return flight;publish({pending:true,error:'',notice:state.notice.startsWith('Expired quote')?state.notice:''});flight=(async()=>{try{await work();}catch{publish({uncertain:effect||state.uncertain,error:effect?'The result is not confirmed. Check or reopen this same top-up; I have not started another payment.':'Your funding options could not be confirmed. Try checking again.'});}finally{flight=null;publish({pending:false});}})();return flight;};
 async function request(input:TwinUpgradeInput){if(!identity.upgradeTwin)throw Error('CREDITS_UNAVAILABLE');const result=await identity.upgradeTwin(input);if(['credits-quote','credits-purchase','credits-purchase-status'].includes(input.action)&&!result.creditFunding)throw Error('CREDIT_FUNDING_UNCONFIRMED');
  if(input.action==='credits-checkout'){if(!result.creditsCheckout||state.funding&&(result.creditsCheckout.credits!==state.funding.quote.credits||result.creditsCheckout.amountUsdCents!==state.funding.quote.amountUsdCents))throw Error('CREDIT_CHECKOUT_UNCONFIRMED');publish({checkout:result.creditsCheckout,uncertain:false});}
  if(result.share)reflectBalance(result.share);
  else if(result.creditsBalance)reflectTotal(result.creditsBalance);
  if(result.creditsStatus?.state==='expired'&&!result.creditsStatus.settled){operation=null;quoteIntent=null;publish({checkout:null,funding:null,fundingStarted:false,uncertain:false,notice:'This checkout expired without a payment. Review a new top-up when you’re ready.'});}else if(result.creditsStatus){if(result.creditsStatus.settled&&!result.creditsBalance&&!result.share&&state.balance)refreshAfterSettlement();publish({settled:result.creditsStatus.settled,uncertain:false,notice:result.creditsStatus.settled?'Your Neurons are added. Continue your conversation.':'Payment is not yet confirmed. Your original checkout is still here.'});}
  if(result.creditFunding){if(!quoteIntent)throw Error('CREDIT_QUOTE_REQUIRED');const funding=readTwinCreditFunding(result.creditFunding,result.accountUid,quoteIntent.operationId);
   if(input.action==='credits-quote'&&funding.quote.amountUsdCents!==creditFundingCents(input.amountUsd))throw Error('CREDIT_AMOUNT_MISMATCH');
   publish({funding,uncertain:false,notice:"",...(input.action==='credits-quote'?{reserveEligible:result.creditsReserveEligible!==false}:{})});if(funding.purchase?.status==='completed'){recoveredIntent=false;if(!result.creditsBalance&&!result.share)refreshAfterSettlement();publish({settled:true,notice:''});}else if(funding.purchase){if(funding.purchase.status==='quote_expired'){recoveredIntent=false;}if(funding.purchase.status==='quote_expired')publish({fundingStarted:false,checkout:null});publish({notice:funding.purchase.status==='quote_expired'?'This quote expired. Your existing funds remain in your account.':funding.purchase.status==='awaiting_funding'?'The required funds are not available yet. No additional card payment has been started.':'Ready for your approval.'});}}
 }
 function run(input:TwinUpgradeInput){return perform(()=>request(input),input.action==='credits-checkout'||input.action==='credits-purchase');}
 async function start(amountUsd:string):Promise<void>{await hydrate();if(recoveredIntent)return;if(flight)return flight.then(()=>start(amountUsd));if(operation||state.checkout||state.uncertain||state.settled)return Promise.resolve();if(!/^\d{1,4}(?:\.\d{1,2})?$/.test(amountUsd)||Number(amountUsd)<10||Number(amountUsd)>1000)return Promise.resolve();operation={action:'credits-checkout',amountUsd,operationId:quoteIntent?.operationId??crypto.randomUUID()};publish({amountUsd});return run(operation);}
 async function prepare(amountUsd:string,previewRate?:number):Promise<void>{
   try{await hydrate();}catch{publish({error:'Recover your previous purchase before continuing.'});return;}
   if(flight)return flight.then(()=>prepare(amountUsd,previewRate));if(state.fundingStarted||state.checkout||state.uncertain||state.settled)return Promise.resolve();if(quoteIntent?.amountUsd===amountUsd&&state.funding&&Date.parse(state.funding.quote.expiresAt)>Date.now())return Promise.resolve();deposit=false;depositCredited=false;quoteIntent={operationId:crypto.randomUUID(),amountUsd};publish({amountUsd,previewRate,funding:null,notice:state.funding?.purchase?.status==='quote_expired'?'Expired quote · '+BigInt(state.funding.quote.credits).toLocaleString()+' Neurons':''});return run({action:'credits-quote',...quoteIntent,fundingMode:'balance'});}
 async function approve(){if(flight)return;if(!quoteIntent||!state.funding||state.fundingStarted)return;const q=state.funding.quote;if(Date.parse(q.expiresAt)<=Date.now()){publish({error:'This funding quote expired. Reopen the top-up to review current funding.'});return;}publish({fundingStarted:true});
  if(!state.reserveEligible||q.bankContributionUsdCents==='0'){await start(quoteIntent.amountUsd);return;}
  if(q.cardShortfallUsdCents==='0'){await run({action:'credits-purchase',operationId:quoteIntent.operationId,...(state.funding?.quote.schema==='receiz.usage.balance-purchase.quote.v1'?{fundingMode:'balance' as const}:{})});return;}
  deposit=true;await perform(async()=>{const cents=BigInt(q.cardShortfallUsdCents)<50n?'50':q.cardShortfallUsdCents,checkout=await identity.beginCardDeposit(creditFundingDollars(cents),true);if(checkout.amountUsdCents!==cents)throw Error('CREDIT_FUNDING_MISMATCH');publish({checkout,uncertain:false});},true);
 }
 async function resumeReserve(){if(!quoteIntent)throw Error('CREDIT_QUOTE_REQUIRED');await request({action:'credits-purchase-status',operationId:quoteIntent.operationId,...(state.funding?.quote.schema==='receiz.usage.balance-purchase.quote.v1'?{fundingMode:'balance' as const}:{})});if(state.funding?.purchase?.status==='ready')await request({action:'credits-purchase',operationId:quoteIntent.operationId,...(state.funding?.quote.schema==='receiz.usage.balance-purchase.quote.v1'?{fundingMode:'balance' as const}:{})});}
 async function check(){if(state.settled)return;if(flight)return flight;if(deposit&&state.checkout&&quoteIntent){return perform(async()=>{if(!depositCredited){const status=await identity.checkCardDeposit(state.checkout as CardCheckout);if(status.status!=='credited'){publish({notice:'Your card funding is not confirmed yet. Your conversation stays available.'});return;}depositCredited=true;}await resumeReserve();},true);}if(state.checkout)return run({action:'credits-status',sessionId:state.checkout.sessionId});if(quoteIntent&&state.fundingStarted)return perform(resumeReserve,true);return run({action:'credits-balance'});}
 // A confirmed debit and a balance observation have independent lifetimes.
 // Never turn a delayed display read into a second approval or an uncertain debit.
 let reading:Promise<void>|undefined,readingShare=false;
 function reflectTotal(balance:NonNullable<State['balance']>,share?:NeuronShare){
   revision++;lastRead=kaiPulseNowBridge();
   const prior=state.balance,split=state.share;
   if(!state.readError&&!state.awaitingBalance&&prior?.totalRemaining===balance.totalRemaining&&
     prior.grantRemaining===balance.grantRemaining&&prior.purchasedRemaining===balance.purchasedRemaining&&
     (split===share||split&&share&&split.period===share.period&&split.expiresAt===share.expiresAt&&
       split.personal===share.personal&&split.visitors===share.visitors))return;
   publish({balance,share,readError:false,awaitingBalance:false});
   keepBalance(balance,share?.expiresAt);
 }
 function reflectBalance(share:NeuronShare){
   reflectTotal({totalRemaining:share.totalRemaining,purchasedRemaining:share.purchased,grantRemaining:share.grantRemaining},share);
 }
 function readBalance(account:boolean,force=false):Promise<void>{
   if(reading)return account&&!readingShare?reading.then(()=>readBalance(true)):reading;
   const elapsed=kaiPulseNowBridge()-lastRead;
   if(!force&&!state.awaitingBalance&&!state.readError&&state.balance&&(!account||state.share)&&elapsed>=0&&elapsed<1)return Promise.resolve();
   const ticket=revision;
   readingShare=account;
   const attempt=(async()=>{
     try{
       const result=await identity.upgradeTwin?.({action:account?'visitor-share':'credits-balance'});
       if(ticket!==revision)return;
       const owner=identity.walletReceivingAddress?.()??uid;
       if(owner&&result?.accountUid!==owner){publish({readError:true});return;}
       if(result?.share)reflectBalance(result.share);
       else if(result?.creditsBalance){reflectTotal(result.creditsBalance);if(account)publish({readError:true});}
       else publish({readError:true});
     }catch{if(ticket===revision)publish({readError:true});}
   })();
   reading=attempt.finally(()=>{if(reading===current)reading=undefined;});
   const current=reading;
   return reading;
 }
 function refreshAfterSettlement(){
   ++revision;reading=undefined;lastRead=-1;
   // Preserve the last confirmed display until this owner's next observation.
   // A completed purchase proves its own units, not the new aggregate.
   publish({awaitingBalance:true,share:undefined});
   void readBalance(accountView);
 }
 async function open(account:boolean,offline=false){
   accountView=account;
   await Promise.all([hydrate().catch(()=>publish({error:'Reopen to recover your previous purchase.'})),offline?undefined:readBalance(account)]);
 }
 function select(amountUsd:string){
   if(flight||state.fundingStarted||state.checkout||state.uncertain||state.settled||state.amountUsd===amountUsd)return;
   quoteIntent=null;
   publish({amountUsd,previewRate:undefined,funding:null,notice:'',error:''});
 }
 return{known:()=>state,subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},start,prepare,approve,check,
  newTopUp(){if(!state.settled)return;operation=null;quoteIntent=null;recoveredIntent=false;deposit=false;depositCredited=false;publish({checkout:null,funding:null,reserveEligible:true,fundingStarted:false,settled:false,uncertain:false,previewRate:undefined,amountUsd:null,error:'',notice:''});},
  retry(){if(deposit&&!state.checkout&&quoteIntent){const q=state.funding!.quote;return perform(async()=>{const cents=BigInt(q.cardShortfallUsdCents)<50n?'50':q.cardShortfallUsdCents,checkout=await identity.beginCardDeposit(creditFundingDollars(cents),true);if(checkout.amountUsdCents!==cents)throw Error('CREDIT_FUNDING_MISMATCH');publish({checkout,uncertain:false});},true);}return operation&&!state.checkout?run(operation):check();},
  reflectBalance,open,select,refreshAfterSettlement,rememberTotal,lastTotal:()=>lastTotal,lastWallet:()=>lastWallet,lastWalletKai:()=>lastWalletKai,
  prepareAccountBalance(offline:boolean){
    if(!offline&&identity.upgradeTwin&&!state.balance&&!state.awaitingBalance&&!state.readError&&!reading)
      void readBalance(true);
  },
  ensurePersonal(){
    if(identity.upgradeTwin&&!state.balance&&!state.awaitingBalance&&navigator.onLine!==false)void readBalance(false);
  },
  // Never add the pre-settlement allocation to a new signed position.
  personalUnits:()=>state.awaitingBalance?undefined:state.balance?.totalRemaining,
  balance(){return readBalance(accountView,true);},
 };
}
/** Reopening this display retains the same native quote and purchase operation.
 * Choosing an amount never charges; exact approval precedes Reserve/card use. */
export function twinCreditsSession(identity:OpenIdentity){let session=sessions.get(identity);if(!session){session=createSession(identity);sessions.set(identity,session);}return session;}

/** Only for a visible Account preview. Reuse the panel's owner-scoped readers,
 * never the purchase recovery, quote, live holdings refresh or a second cache. */
export function prepareNeuronBalance(identity:OpenIdentity,offline:boolean){
 if(!identity.walletReceivingAddress?.()&&!identity.knownWallet?.()?.wallet.userId)return;
 const session=twinCreditsSession(identity);
 if(session.lastTotal()!==undefined)return;
 session.prepareAccountBalance(offline);
 const receipts=identity.connectedCurrencyReceipts;
 if(receipts&&!receipts.known())void receipts.read().catch(()=>{});
 if(!identity.knownDeposits?.())void identity.readHeldDeposits?.().catch(()=>{});
}
