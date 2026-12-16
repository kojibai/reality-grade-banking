import {neuronAssetId} from '../../receiz/public-asset-page';
import {dollars,useDisplayedPulses,useNeuronMarket} from '../messages/neuron-pulse';
import {neuronWindow,usePriceTimeline} from '../messages/NeuronTimeline';
import {readDays,utcDay} from '../messages/neuron-days';
import {ArrowDownRight,ArrowUpRight} from 'lucide-react';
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

// Only visible listing rows follow the pulse. Settled event amounts stay historical.
function NeuronListingPrice({className}:{className?:string}){

  const ref=useRef<HTMLElement>(null);
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    if(!ref.current)return;
    if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return ()=>observer.disconnect();
  },[]);
  const {series,pulse,unavailable,offline}=useNeuronMarket(visible);
  const recent=useDisplayedPulses(series,true,visible?pulse:null);
  const timeline=usePriceTimeline(recent);
  const day=utcDay();
  useEffect(()=>{
    if(visible&&!offline)void readDays(day,true,true).catch(()=>{});
  },[visible,offline,day]);
  const last=timeline.at(-1)??null;
  const price=last?.[1]??recent.at(-1)?.price;
  const opening=last?timeline[neuronWindow(timeline,'1D').lo]:undefined;
  const delta=opening&&last&&opening[0]<last[0]?100*(last[1]/opening[1]-1):null;
  const stale=unavailable||!series.length||(last?.[0]??recent.at(-1)?.pulse)!==pulse;
  const label=recent.at(-1)?.samplePulse&&recent.at(-1)!==series.at(-1)?'NEU Kai forecast':stale?'Last recorded NEU rate':'NEU usage rate';
  return <span className={className?`${className} price-stack`:undefined} style={className?undefined:{display:"contents"}} title={label+' · 1D change'}>
    <strong ref={ref}>{price===undefined?'—':dollars(price)}</strong>
    {delta!==null&&<span className={delta>0?'positive':delta<0?'negative':undefined} style={{display:'inline-flex',alignItems:'center',gap:2}}>
      {delta>0?<ArrowUpRight size={12}/>:delta<0?<ArrowDownRight size={12}/>:null}
      {delta>0?'+':''}{delta.toFixed(Math.abs(delta)<0.01&&delta!==0?4:2)}%
    </span>}
    {series.at(-1)?.pool?.paused&&<small>Buys paused</small>}
  </span>;
}

export function CurrencyMarketPrice({className,...market}:CurrencyMarket&{className?:string;listing?:boolean}){
  if(market.assetId===neuronAssetId&&market.currency.issueOnPurchase&&market.currency.symbol==='NEU')return <NeuronListingPrice className={className}/>;
  return <HeldCurrencyPrice {...market} className={className}/>;
}

function HeldCurrencyPrice({className,...market}:CurrencyMarket&{className?:string}){
  const quote=useCurrencyQuote(market);
  const micros=useSyncExternalStore(subscribeCurrencyPriceHistory,
    ()=>heldCurrencyPriceHistory(market.assetId,market.currency.symbol).at(-1)?.unitMicros,()=>undefined);
  if(micros)return <strong className={className} title="Last settled trade">{unitDollars(micros)}</strong>;
  return <strong className={className} title={`Market price per ${market.currency.symbol}`}>{formatMoney(quote)}</strong>;
}
