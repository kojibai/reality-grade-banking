import {neuronAssetId} from '../../receiz/public-asset-page';
import {baseMicros,dollars,useNeuronMarket} from '../messages/neuron-pulse';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {formatMoney} from '../../core/money';
import {heldCurrencyPriceHistory,unitDollars,heldCurrencyQuote,subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import type {PublicCurrencyTerms} from '../../receiz/native-asset-public-binding';

export type CurrencyMarket = {assetId:string;currency:PublicCurrencyTerms;sealedAt:string|null};

export function useCurrencyQuote({assetId,currency,sealedAt}:CurrencyMarket){
  return useSyncExternalStore(subscribeCurrencyPriceHistory,
    ()=>heldCurrencyQuote(assetId,currency.symbol,currency.priceUsdCentsPerUnit,sealedAt),
    ()=>currency.priceUsdCentsPerUnit);
}

// Only a visible Market row follows the pulse. Ledger event prices remain held.
function NeuronListingPrice(){
  const ref=useRef<HTMLElement>(null);
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    if(!ref.current||typeof IntersectionObserver==='undefined')return;
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return ()=>observer.disconnect();
  },[]);
  const {series,pulse,unavailable}=useNeuronMarket(visible);
  const point=series.at(-1);
  const live=point?.pool?.assetId===neuronAssetId?point:undefined;
  return <strong ref={ref} title="NEU base price before the purchase spread">
    {live?<>{dollars(baseMicros(live))}<small style={{display:"block"}}>{unavailable||live.pulse!==pulse?'Last base':live.pool?.paused?'Buys paused':'Base per NEU'}</small></>:'Live quote'}
  </strong>;
}

export function CurrencyMarketPrice({className,listing,...market}:CurrencyMarket&{className?:string;listing?:boolean}){
  const quote=useCurrencyQuote(market);
  const micros=useSyncExternalStore(subscribeCurrencyPriceHistory,
    ()=>heldCurrencyPriceHistory(market.assetId,market.currency.symbol).at(-1)?.unitMicros,()=>undefined);
  if(listing&&market.assetId===neuronAssetId&&market.currency.issueOnPurchase&&market.currency.symbol==='NEU')return <NeuronListingPrice/>;
  if(micros)return <strong className={className} title="Last settled trade">{unitDollars(micros)}</strong>;
  if(market.currency.issueOnPurchase&&market.currency.symbol==='NEU')return <strong className={className}>Live quote</strong>;
  return <strong className={className} title={`Market price per ${market.currency.symbol}`}>{formatMoney(quote)}</strong>;
}
