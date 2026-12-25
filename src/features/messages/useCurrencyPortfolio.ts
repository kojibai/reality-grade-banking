import {useEffect,useMemo,useSyncExternalStore} from 'react';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {formatCurrencyUnits} from '../../core/money';
import {useNeuronMarket,useDisplayedPulses} from './neuron-pulse';
import {usePriceTimeline} from "./NeuronTimeline";
import type {OpenIdentity} from '../../receiz/native-identity';
import type {PublicMarketItem} from '../../receiz/public-market';
import {readDays,utcDay} from "./neuron-days";
import {movement,neuronDisplay,neuronValue,useNeuronBalance} from './useNeuronBalance';
import {currencyRows,currencyPrice,type CurrencyRow} from '../assets/currency-rows';
import {currencyQuoteRevision,subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import {shareCapitalizationUsdCents} from '../../receiz/market-share-inventory';
import type {CurrencySnapshot} from '../../receiz/currency-observations';
import {balancePreview} from '../../receiz/currency-display';
import {observedKaiMicro} from '../../receiz/display-kai';

const idle=()=>()=>{};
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
  const others=useMemo<CurrencyRow[]>(()=>{
    const hasSources=view.sources.some(s=>s.nativeAsset?.currency&&s.nativeAsset.assetId!==id)||receipts.some(r=>r.assetAfter.id!==id);
    const rows=hasSources?currencyRows(null,items,[],view.sources,receipts):new Map<string,CurrencyRow>();
    // One local reader may be slow or unavailable. Keep missing rows visible
    // without hiding a newly admitted successor from the other reader.
    if(!walletReady&&saved){
      for(const {id:assetId,title,symbol,quantity,kai,price,basis} of saved.rows){
        const current=rows.get(assetId)?.balance;
        if(current&&BigInt(current.kai)>=BigInt(kai))continue;
        rows.set(assetId,{id:assetId,title,symbol,issued:false,balance:{quantity,kai,price,lastConfirmed:true},displayBasis:basis});
      }
    }
    return [...rows.values()].filter(row=>row.id!==id&&row.balance&&BigInt(row.balance.quantity)>0n&&
      (row.displayBasis!==undefined||(row.receipt?.assetAfter??row.holding?.nativeAsset)?.status==='active'));
  },[view.sources,receipts,items,id,walletReady,walletReady?undefined:saved]);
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
      const cost=(receipts as CurrencySnapshot).observations?.get(row.id)?.at(-1);
      const basis=cost?.kai===kai&&cost.quantity===BigInt(quantity)?cost.basis?.toString()??null:null;
      return {id:row.id,title:row.title,symbol:row.symbol,quantity,kai,price,basis};
    });
    const plot=balancePreview(observations,walletKai,walletUnits,previous?.ownerUid===owner?previous.plot:undefined,
      settledView?displayed:undefined,mark,observedKaiMicro);
    const currencies={ownerUid:owner,plot,walletUnits:String(walletUnits),mark:held?mark??previous?.mark:undefined,
      basis:balance.walletBasis?.toString()??null,rows};
    if(previous?.ownerUid===owner&&previous.plot===plot&&previous.walletUnits===currencies.walletUnits&&(previous.mark!==undefined)===(currencies.mark!==undefined)
      &&previous.basis===currencies.basis&&previous.rows.length===rows.length&&rows.every((row,i)=>{
        const prior=previous.rows[i];
        return row.id===prior.id&&row.quantity===prior.quantity&&row.kai===prior.kai&&row.price===prior.price
          &&row.title===prior.title&&row.symbol===prior.symbol&&row.basis===prior.basis;
      }))return;
    identity.retainTwinHistory(owner,{currencies});
  },[identity,owner,watching,walletReady,others,receipts,walletUnits,held,balance.walletBasis,mark!==undefined,observations,walletKai,settledView,displayed]);
  const count=others.length+Number(held);
  const hasOthers=others.length>0;
  const revision=useSyncExternalStore(watching&&(market||hasOthers)?subscribeCurrencyPriceHistory:idle,currencyQuoteRevision,currencyQuoteRevision);
  const otherTotal=useMemo(()=>{
    if(!hasOthers)return;
    let total=0n,basis=0n,marked=0n,complete=true;
    for(const row of others){
      const price=currencyPrice(row),quantity=row.balance!.quantity;
      if(!price)return;
      const cents=BigInt(shareCapitalizationUsdCents(price,quantity));
      total+=cents;
      const cost=(receipts as CurrencySnapshot).observations?.get(row.id)?.at(-1);
      const confirmed=row.displayBasis!=null?BigInt(row.displayBasis):
        cost&&cost.kai===row.balance!.kai&&cost.quantity===BigInt(quantity)?cost.basis:null;
      if(confirmed!==null&&confirmed>0n){
        basis+=confirmed;
        marked+=cents;
      }else complete=false;
    }
    return {total,basis,marked,complete};
  },[hasOthers,others,receipts,revision]);
  const total=held&&!value||hasOthers&&!otherTotal?null:(otherTotal?.total??0n)+(held?value!.cents:0n);
  // Compare only the same units on both sides. Allocations and transfers
  // without a purchase cost stay in the headline, never in the profit.
  const {walletBasis,returnUnits}=balance;
  const combined=useMemo(()=>{
    if(total===null)return null;
    const basis=(otherTotal?.basis??0n)+(held&&returnUnits>0n?walletBasis!:0n);
    if(!basis)return null;
    const complete=otherTotal?.complete!==false&&(!held||returnUnits===displayed);
    const marked=complete?total:(otherTotal?.marked??0n)+(held&&returnUnits>0n?neuronValue(returnUnits,mark!):0n);
    return {...movement(basis,marked),complete};
  },[total,otherTotal,held,returnUnits,walletBasis,mark,displayed]);
  const single=others[0];
  const detail=count>1?count+' currencies':held?displayed.toLocaleString()+' NEU':
    single?.balance?formatCurrencyUnits(single.balance.quantity)+' '+single.symbol:'';
  return {others,id,series,live,pulse,unavailable,offline,prices,timeline,held,balance,value,count,detail,total,combined};
}
