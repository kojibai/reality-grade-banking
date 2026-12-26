import {useEffect,useMemo,useSyncExternalStore} from 'react';
import {heldNeuronPosition,useHeldCurrencyReceipts} from '../assets/useHeldCurrencyReceipts';
import {useHeldAssetSources} from '../assets/useHeldAssetSources';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {twinCreditsSession} from '../../receiz/twin-credits-session';
import type {OpenIdentity} from '../../receiz/native-identity';
import {positionBasis,positionHistory,type CurrencySnapshot} from '../../receiz/currency-observations';
import {chartChange} from '../../core/chart-history';
import {formatMoney} from '../../core/money';
import {baseMicros, dollars, type Point} from './neuron-pulse';

export function useNeuronBalance(identity:OpenIdentity,active:boolean,offline=navigator.onLine===false,poolId?:string){
 const session=twinCreditsSession(identity);
 const state=useSyncExternalStore(session.subscribe,session.known,session.known);
 const view=useHeldAssetSources(identity,active,0,identity.readHeldDeposits??null);
 const {receipts,ready}=useHeldCurrencyReceipts(identity,active);
 // All visible balance surfaces use the same owner-scoped portfolio flight.
 // A quiet delivery stream does not imply an empty restored portfolio.
 useEffect(()=>{
   if(active&&!offline)void identity.refreshHeldCurrencyPositions?.().catch(()=>{});
 },[identity,active,offline]);
 const official=identity.operations?neuronAssetId:undefined;
 const id=official??poolId;
 const position=useMemo(()=>heldNeuronPosition(view.sources,receipts,id),[view.sources,receipts,id]);
 const walletUnits=BigInt(position?.quantity??'0')/1000000n;
 const personal=BigInt(session.personalUnits()??'0');
 // A move can land in Wallet before the new allocation. Never count it twice.
 const showWalletOnly=state.awaitingBalance||state.readError&&!state.balance;
 const total=walletUnits+(showWalletOnly?0n:personal);
 const previous=session.lastTotal();
 const owner=identity.walletReceivingAddress?.()??identity.knownWallet?.()?.wallet.userId;
 const display=identity.knownMessagingDisplay?.();
 const saved=owner&&display?.accountUid===owner&&display.twinHistory?.currencies?.ownerUid===owner
   ?display.twinHistory.currencies:undefined;
 const source=position?.source;
 const kai=source&&('receipt'in source?source.receipt.kaiUPulse:source.nativeAsset.sourceKaiUPulse);
 const pairedWallet=session.lastWallet();
 const priorKai=session.lastWalletKai();
 const olderPosition=!!priorKai&&!!kai&&BigInt(kai)<BigInt(priorKai);
 // Absence from a restored device is not a sale. Only an admitted position
 // (including an explicit zero) replaces the wallet part of a retained total.
 const missingHeldPosition=!position&&BigInt(pairedWallet??saved?.walletUnits??'0')>0n;
 const walletReady=!olderPosition&&!missingHeldPosition&&!view.busy&&!view.error&&ready&&(!identity.connectedCurrencyReceipts||identity.connectedCurrencyReceipts.known()!=null);
 const settledView=walletReady&&!!state.balance&&!state.awaitingBalance&&!state.readError;
 const usePrevious=!settledView&&(previous!==undefined||!walletReady&&!!saved?.walletUnits&&saved.walletUnits!=='0');
 // A retained wallet component is only presentation while custody opens.
 // A newly admitted wallet position stays visible even if personal allocation
 // is unavailable. Never count a cached total as a second position.
 const retainedWallet=BigInt(pairedWallet??saved?.walletUnits??'0');
 const useCurrentWallet=walletReady&&!state.awaitingBalance&&pairedWallet!==undefined;
 const displayed=!usePrevious?total:previous===undefined?retainedWallet+personal:
   useCurrentWallet
     ?BigInt(previous)-BigInt(pairedWallet)+walletUnits:BigInt(previous);
 useEffect(()=>{
   if(active&&settledView)session.rememberTotal(total,walletUnits,kai);
 },[active,settledView,total,walletUnits,kai,session]);
 const history=(receipts as CurrencySnapshot).observations?.get(position?.id??id??neuronAssetId);
 const holding=position?.historySource;
 const observations=useMemo(()=>positionHistory(history,holding),[history,holding]);
 const latest=observations?.at(-1);
 // A receive or send carries a quantity, not necessarily a new quote.
 const lastPriced=useMemo(()=>{
   if(history)for(let i=history.length-1;i>=0;i--)if(history[i].priceMicros)return history[i];
 },[history]);
 // Personal allocations have separate purchase records. They never erase
 // wallet acquisition cost or become part of its unrealized return.
 const walletCost=positionBasis(latest,kai,walletUnits*1000000n,holding);
 const walletBasis=!walletReady&&saved?(saved.basis!=null?BigInt(saved.basis):null):
   latest?.partial?null:walletCost;
 const walletPartial=useMemo(()=>!walletReady&&saved?saved.partial:
   walletCost!==null&&latest?.partial?{quantity:String(latest.partial.quantity),cost:String(walletCost)}:undefined,
   [walletReady,saved,latest,walletCost]);
 const shownWallet=walletReady?walletUnits:retainedWallet;
 const basis=displayed===shownWallet?walletBasis:null;
 // Only pair the recorded purchase with its own wallet component, even
 // when the displayed total also includes personal allocations.
 const paired=walletReady
   ?!usePrevious||useCurrentWallet||pairedWallet===String(walletUnits)&&priorKai===kai
   :saved?.walletUnits===String(retainedWallet);
 const returnBasis=walletPartial?BigInt(walletPartial.cost):walletBasis;
 const returnMicro=paired&&returnBasis!==null&&returnBasis>0n&&shownWallet<=displayed?
   walletPartial?BigInt(walletPartial.quantity):shownWallet*1000000n:0n;
 return {session,state,view,receipts,ready,walletReady,settledView,walletKai:kai,saved,owner,official,position,walletUnits,personal,showWalletOnly,usePrevious,displayed,observations,lastPriced,basis,walletBasis,walletPartial,returnBasis,returnMicro};
}

export type NeuronBalance=ReturnType<typeof useNeuronBalance>;
export function neuronValue(units:bigint, priceMicros:number){
 return (units*BigInt(priceMicros)+5000n)/10000n;
}
// Proportional sales may leave a fractional share of the paid units.
export function neuronMicroValue(micro:bigint,priceMicros:number){
 return (micro*BigInt(priceMicros)+5000000000n)/10000000000n;
}
export function neuronMark(point:Point|undefined,id?:string){
 if(!point||point.pool&&id&&point.pool.assetId!==id)return;
 return Math.round(baseMicros(point));
}
function changeLabel({trend,percent}:ReturnType<typeof chartChange>){
 return {color:trend==='up'?'positive':trend==='down'?'negative':'muted',
   label:(trend==='up'?'↗ ':trend==='down'?'↘ ':'→ ')+(percent===null?'—':(percent>0?'+':'')+percent.toLocaleString(undefined,{maximumFractionDigits:percent&&Math.abs(percent)<.01?4:2})+'%')};
}
export function priceChange(from:bigint,to:bigint){
 return changeLabel(chartChange(String(from),String(to)));
}
export function movement(from:bigint,to:bigint){
 const change=chartChange(String(from),String(to));
 return {...changeLabel(change),amount:(change.trend==='up'?'+':'')+formatMoney(change.deltaCents)};
}
export function neuronDisplay(balance:NeuronBalance,series:readonly Point[],prices:readonly [number,number][],stale:boolean){
 const {displayed,position,official,usePrevious}=balance;
 const last=series.at(-1);
 const receipt=balance.lastPriced;
 // A restored public plot sometimes ends before the owner's latest
 // priced observation. A stale quote must not roll its display back.
 const retained=balance.saved?.plot?.at(-1);
 const recent=receipt?.priceMicros?{kai:receipt.kai,price:receipt.priceMicros}:undefined;
 const priced=retained?.[2]&&(!recent||BigInt(retained[0])>BigInt(recent.kai))
   ?{kai:retained[0],price:retained[2]}:recent;
 const newer=priced&&(!last||BigInt(priced.kai)/1000000n>BigInt(last.pulse));
 const mark=newer?priced.price:neuronMark(last,official??position?.id)??(!last?balance.saved?.mark:undefined);
 if(!mark)return;
 const cents=neuronValue(displayed,mark);
 const prefix=stale||usePrevious||newer||!last?'Last ':!last.messages||last.samplePulse&&!last.pool?'Est. ':'';

 // Show price movement separately when there is no complete acquisition cost.
 const first=balance.saved?.plot?.[0],purchase=balance.observations?.[0];
 const opening=prices.length>1?prices[0][1]:series.length>1?series[0].price:
   first?.[2]&&retained&&BigInt(first[0])<BigInt(retained[0])?first[2]:
   purchase?.priceMicros&&recent&&BigInt(purchase.kai)<BigInt(recent.kai)?purchase.priceMicros:undefined;
 return {mark,cents,prefix,unitPrice:dollars(mark),opening};
}
