import {neuronAssetId} from '../../receiz/public-asset-page';
import {lazy,Suspense,useContext,useState,type ReactNode} from 'react';
import {PublicDocumentPulseContext} from '../../core/public-document-format';
import {formatUnits} from '../../core/money';
import type {CurrencyMarket} from './CurrencyMarketPrice';
import {CurrencySalesDates} from '../assets/CurrencySalesDates';
import {CurrencyPriceHistory} from './CurrencyPriceHistory';

const NeuronPrice=lazy(()=>import('../messages/NeuronPrice').then(m=>({default:m.NeuronPrice})));

// Only the open detail mounts the live plot. The independent record of
// settled trades remains available without starting a second feed.
export function NeuronMarketChart({children}:{children?:ReactNode}){
  const [expanded,expand]=useState(false);
  // The carried asset frame has no live feed. Match it through hydration
  // without asking the server to suspend on a browser-only price module.
  const firstFrame=useContext(PublicDocumentPulseContext)!==undefined;
  return <>
    {!firstFrame&&<Suspense fallback={null}><NeuronPrice active assetId={neuronAssetId}/></Suspense>}
    {children&&<details className="transaction-proof-details" onToggle={event=>expand(event.currentTarget.open)}>
      <summary>Settled trades and volume</summary>{expanded&&children}
    </details>}
  </>;
}

export function CurrencyMarketDetails({assetId,currency,sealedAt,openLedger=false,liveNeuron=openLedger===true,discoverTraffic=false}:CurrencyMarket&{
  openLedger?:boolean|'held';liveNeuron?:boolean;discoverTraffic?:boolean;
}){
  const {adaptiveSupply,poolPricing,quantityIncrementMicro,salesWindow,supplyMicro,symbol,priceUsdCentsPerUnit}=currency;
  const live=assetId===neuronAssetId&&symbol==='NEU'&&currency.issueOnPurchase&&liveNeuron;
  const trades=<CurrencyPriceHistory key={assetId} assetId={assetId} symbol={symbol} openLedger={openLedger} discoverTraffic={discoverTraffic}
      opening={currency.issueOnPurchase&&symbol==="NEU"?undefined:{priceUsdCentsPerUnit,at:sealedAt}}/>;
  return <>
    {live?<NeuronMarketChart>{trades}</NeuronMarketChart>:trades}
    <div className="detail-list">
      {currency.issueOnPurchase && <div><span>Issuance</span><strong>On purchase · No cap</strong></div>}
      {!live&&<div><span>{currency.issueOnPurchase?'At publication':adaptiveSupply?'Current supply':'Supply cap'}</span><strong>{formatUnits(supplyMicro)} {symbol}</strong></div>}
      {poolPricing&&<div><span>Pricing</span><strong>Market pool</strong></div>}
      {quantityIncrementMicro&&<div><span>Unit increment</span><strong>{formatUnits(quantityIncrementMicro)} {symbol}</strong></div>}
      <CurrencySalesDates window={salesWindow}/>
    </div>
  </>;
}
