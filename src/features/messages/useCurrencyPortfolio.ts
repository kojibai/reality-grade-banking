import {useEffect,useMemo,useSyncExternalStore} from 'react';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {formatCurrencyUnits} from '../../core/money';
import {useNeuronMarket,useDisplayedPulses} from './neuron-pulse';
import {usePriceTimeline} from "./NeuronTimeline";
import type {OpenIdentity} from '../../receiz/native-identity';
import type {PublicMarketItem} from '../../receiz/public-market';
import {readDays,utcDay} from "./neuron-days";
import {movement,neuronDisplay,useNeuronBalance} from './useNeuronBalance';
import {currencyRows,currencyPrice} from '../assets/currency-rows';
import {currencyQuoteRevision,subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import {shareCapitalizationUsdCents} from '../../receiz/market-share-inventory';
import type {CurrencySnapshot} from '../../receiz/currency-observations';

const idle=()=>()=>{};
export function useCurrencyPortfolio(identity:OpenIdentity,items:readonly PublicMarketItem[],active:boolean,watching:boolean,pricing=watching,market=false){
  const {series:live,pulse,unavailable,offline}=useNeuronMarket(pricing);
  const series=useDisplayedPulses(live,active,pricing?pulse:null);
  const balance=useNeuronBalance(identity,watching,live.at(-1)?.pool?.assetId);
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
  const others=useMemo(()=>{
    if(!view.sources.some(s=>s.nativeAsset?.currency&&s.nativeAsset.assetId!==id)&&!receipts.some(r=>r.assetAfter.id!==id))return [];
    const rows=currencyRows(null,items,[],view.sources,receipts);
    return [...rows.values()].filter(row=>row.id!==id&&row.balance&&BigInt(row.balance.quantity)>0n&&(row.receipt?.assetAfter??row.holding?.nativeAsset)?.status==='active');
  },[view.sources,receipts,items,id]);
  const count=others.length+Number(held);
  const hasOthers=others.length>0;
  const revision=useSyncExternalStore(watching&&(market||hasOthers)?subscribeCurrencyPriceHistory:idle,currencyQuoteRevision,currencyQuoteRevision);
  const otherTotal=useMemo(()=>{
    if(!hasOthers)return;
    let total=0n,basis:bigint|null=0n;
    for(const row of others){
      const price=currencyPrice(row),quantity=row.balance!.quantity;
      if(!price)return;
      total+=BigInt(shareCapitalizationUsdCents(price,quantity));
      const cost=(receipts as CurrencySnapshot).observations?.get(row.id)?.at(-1);
      basis=basis!==null&&cost&&cost.kai===row.balance!.kai&&cost.quantity===BigInt(quantity)&&cost.basis!==null?basis+cost.basis:null;
    }
    return {total,basis};
  },[hasOthers,others,receipts,revision]);
  const total=held&&!value||hasOthers&&!otherTotal?null:(otherTotal?.total??0n)+(held?value!.cents:0n);
  const basis=!hasOthers?balance.basis:otherTotal?.basis!=null&&(!held||balance.basis!==null)?otherTotal.basis+(held?balance.basis!:0n):null;
  const combined=total!==null&&basis!==null&&basis>0n?movement(basis,total):null;
  const single=others[0];
  const detail=count>1?count+' currencies':held?displayed.toLocaleString()+' NEU':
    single?.balance?formatCurrencyUnits(single.balance.quantity)+' '+single.symbol:'';
  return {others,id,series,live,pulse,unavailable,offline,prices,timeline,held,balance,value,count,detail,total,combined};
}
