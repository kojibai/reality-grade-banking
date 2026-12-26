import {useEffect,useMemo,useSyncExternalStore} from 'react';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {formatCurrencyUnits} from '../../core/money';
import {useNeuronMarket,useDisplayedPulses} from './neuron-pulse';
import {usePriceTimeline} from "./NeuronTimeline";
import type {OpenIdentity} from '../../receiz/native-identity';
import type {PublicMarketItem} from '../../receiz/public-market';
import {readDays,utcDay} from "./neuron-days";
import {movement,priceChange,neuronDisplay,neuronMicroValue,useNeuronBalance} from './useNeuronBalance';
import {currencyRows,currencyPrice,openingPrice,type CurrencyRow} from '../assets/currency-rows';
import {heldCurrencyPriceHistory,currencyQuoteRevision,subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import {shareCapitalizationUsdCents} from '../../receiz/market-share-inventory';
import {positionBasis,positionHistory,type CurrencySnapshot} from '../../receiz/currency-observations';
import {balancePreview,type PartialPurchase} from '../../receiz/currency-display';
import {observedKaiMicro} from '../../receiz/display-kai';

const samePartial=(a?:PartialPurchase,b?:PartialPurchase)=>
  a?.quantity===b?.quantity&&a?.cost===b?.cost;
const idle=()=>()=>{};
const emptyMarket:readonly PublicMarketItem[]=[];
export function useCurrencyPortfolio(identity:OpenIdentity,items:readonly PublicMarketItem[],active:boolean,watching:boolean,pricing=watching,market=false){
  const {series:live,pulse,unavailable,offline}=useNeuronMarket(pricing);
  const series=useDisplayedPulses(live,active,pricing?pulse:null);
  const balance=useNeuronBalance(identity,watching,offline,live.at(-1)?.pool?.assetId);
  const {session,displayed,position,view,receipts,official}=balance;
  const today=utcDay();
  useEffect(()=>{
    if(!watching||document.hidden)return;
    if(identity.walletReceivingAddress?.()||identity.knownWallet?.()?.wallet.userId)session.prepareAccountBalance(offline);
    if(pricing&&!offline)void readDays(today,true,true).catch(()=>{ /* Keep the displayed readings. */ });
  },[watching,pricing,today,session,identity,offline]);
  const last=series.at(-1);
  const timeline=usePriceTimeline(series);
  const prices=useMemo(()=>timeline.length?timeline:series.map(p=>[p.pulse,p.price] as [number,number]),[timeline,series]);
  const value=neuronDisplay(balance,series,prices,!live.length||unavailable||last?.pulse!==pulse);
  const held=displayed>0n;
  const id=position?.id??official??neuronAssetId;
  const {walletReady,saved,owner,walletUnits}=balance;
  const catalog=items.length?items:emptyMarket;
  const others=useMemo<CurrencyRow[]>(()=>{
    const hasSources=view.sources.some(s=>s.nativeAsset?.currency&&s.nativeAsset.assetId!==id)||receipts.some(r=>r.assetAfter.id!==id);
    const rows=hasSources?currencyRows(null,catalog,[],view.sources,receipts):new Map<string,CurrencyRow>();
    // One local reader may be slow or unavailable. Keep missing rows visible
    // without hiding a newly admitted successor from the other reader.
    if(!walletReady&&saved){
      for(const {id:assetId,title,symbol,quantity,kai,price,basis,partial} of saved.rows){
        const current=rows.get(assetId)?.balance;
        if(current&&BigInt(current.kai)>=BigInt(kai))continue;
        rows.set(assetId,{id:assetId,title,symbol,issued:false,balance:{quantity,kai,price,lastConfirmed:true},displayBasis:basis,partial});
      }
    }
    const heldRows=[...rows.values()].filter(row=>row.id!==id&&row.balance&&BigInt(row.balance.quantity)>0n&&
      (row.displayBasis!==undefined||(row.receipt?.assetAfter??row.holding?.nativeAsset)?.status==='active'));
    for(const row of heldRows){
      if(row.displayBasis!==undefined)continue;
      const history=(receipts as CurrencySnapshot).observations?.get(row.id);
      row.history=positionHistory(history,row.holding??row.historySource);
      const last=row.history?.at(-1);
      const cost=positionBasis(last,row.balance!.kai,BigInt(row.balance!.quantity),row.holding);
      row.displayBasis=last?.partial?null:cost?.toString()??null;
      if(cost!==null&&last?.partial)row.partial={quantity:String(last.partial.quantity),cost:String(cost)};
    }
    return heldRows;
  },[view.sources,receipts,catalog,id,walletReady,walletReady?undefined:saved]);
  // Persist only on custody changes, never on market ticks. Keep the same
  // encrypted, revision-checked display write as personal Neurons.
  const mark=value?.mark;
  const {observations,walletKai,settledView}=balance;
  useEffect(()=>{
    if(!watching||!owner||!walletReady||!identity.retainTwinHistory)return;
    const previous=identity.knownMessagingDisplay?.()?.twinHistory?.currencies;
    if(!others.length&&!walletUnits&&!held&&!previous)return;
    const rows=others.map(row=>{
      const {quantity,kai,price}=row.balance!;
      const basis=row.displayBasis??null;
      return {id:row.id,title:row.title,symbol:row.symbol,quantity,kai,price,basis,...(row.partial?{partial:row.partial}:{})};
    });
    const plot=balancePreview(observations,walletKai,walletUnits,previous?.ownerUid===owner?previous.plot:undefined,
      settledView?displayed:undefined,mark,observedKaiMicro);
    const currencies={ownerUid:owner,plot,walletUnits:String(walletUnits),mark:held?mark??previous?.mark:undefined,
      basis:balance.walletBasis?.toString()??null,rows,...(balance.walletPartial?{partial:balance.walletPartial}:{})};
    if(previous?.ownerUid===owner&&previous.plot===plot&&previous.walletUnits===currencies.walletUnits&&(previous.mark!==undefined)===(currencies.mark!==undefined)
      &&previous.basis===currencies.basis&&samePartial(previous.partial,currencies.partial)&&previous.rows.length===rows.length&&rows.every((row,i)=>{
        const prior=previous.rows[i];
        return row.id===prior.id&&row.quantity===prior.quantity&&row.kai===prior.kai&&row.price===prior.price
          &&row.title===prior.title&&row.symbol===prior.symbol&&row.basis===prior.basis&&samePartial(row.partial,prior.partial);
      }))return;
    identity.retainTwinHistory(owner,{currencies});
  },[identity,owner,watching,walletReady,others,walletUnits,held,balance.walletBasis,balance.walletPartial,mark!==undefined,observations,walletKai,settledView,displayed]);
  const count=others.length+Number(held);
  const hasOthers=others.length>0;
  const revision=useSyncExternalStore(watching&&(market||hasOthers)?subscribeCurrencyPriceHistory:idle,currencyQuoteRevision,currencyQuoteRevision);
  return {others,id,series,live,pulse,unavailable,offline,prices,timeline,held,balance,value,count,revision};
}

// Only the Account card needs portfolio totals. A sheet open or period
// change must not reprice the entire portfolio behind the selected chart.
export function useCurrencySummary({held,value,others,count,revision,balance}:ReturnType<typeof useCurrencyPortfolio>){
  const {displayed,returnBasis,returnMicro}=balance;
  const mark=value?.mark;
  const histories=(balance.receipts as CurrencySnapshot).observations;
  const otherTotal=useMemo(()=>{
    if(!others.length)return;
    let total=0n,basis=0n,marked=0n,complete=true,priced=true;
    let opening=0n,current=0n,comparable=0,symbol='';
    for(const row of others){
      const quotes=heldCurrencyPriceHistory(row.id,row.symbol);
      const price=currencyPrice(row,quotes),balance=row.balance!;
      if(!price){priced=complete=false;continue;}
      const cents=BigInt(shareCapitalizationUsdCents(price,balance.quantity));
      total+=cents;
      const confirmed=BigInt(row.partial?.cost??row.displayBasis??'0');
      if(confirmed>0n){
        basis+=confirmed;
        if(row.partial){
          marked+=BigInt(shareCapitalizationUsdCents(price,row.partial.quantity));
          complete=false;
        }else marked+=cents;
      }else complete=false;
      // Reference prices describe price movement only, never acquisition cost.
      if(basis)continue;
      const before=openingPrice(row,histories?.get(row.id)?.[0],quotes);
      if(!before||BigInt(before)<=0n)continue;
      opening+=BigInt(before)*BigInt(balance.quantity);
      current+=BigInt(price)*BigInt(balance.quantity);
      comparable++;
      symbol=row.symbol;
    }
    return {total,basis,marked,complete,priced,opening,current,comparable,symbol};
  },[others,revision,histories]);
  const total=held&&!value||otherTotal?.priced===false?null:(otherTotal?.total??0n)+(held?value!.cents:0n);
  // Compare only the same units on both sides. Allocations and transfers
  // without a purchase cost stay in the headline, never in the profit.
  const opening=value?.opening;
  const combined=useMemo(()=>{
    const walletPriced=held&&mark!==undefined&&returnMicro>0n;
    const basis=(otherTotal?.basis??0n)+(walletPriced?returnBasis!:0n);
    if(basis){
      const complete=total!==null&&otherTotal?.complete!==false&&(!held||returnMicro===displayed*1000000n);
      const marked=complete?total:(otherTotal?.marked??0n)+(walletPriced?neuronMicroValue(returnMicro,mark):0n);
      return {...movement(basis,marked),complete};
    }
    // Weight price changes by current units in millionths of a cent.
    // Show exactly which holdings have two observations when coverage is partial.
    const neu=held&&!!opening&&!!mark;
    const n=(otherTotal?.comparable??0)+Number(neu);
    if(!n)return null;
    const from=(otherTotal?.opening??0n)+(neu?BigInt(opening)*displayed*100n:0n);
    const to=(otherTotal?.current??0n)+(neu?BigInt(mark)*displayed*100n:0n);
    const scope=n===count?'':n===1?(neu?'NEU':otherTotal!.symbol)+' ':n+' of '+count+' · ';
    return {...priceChange(from,to),priceLabel:scope+(scope?'price change':'Price change')};
  },[total,otherTotal,held,returnMicro,returnBasis,mark,displayed,opening,count]);
  const single=others[0];
  const detail=count>1?count+' currencies':held?displayed.toLocaleString()+' NEU':
    single?.balance?formatCurrencyUnits(single.balance.quantity)+' '+single.symbol:'';
  return {detail,total,combined};
}
