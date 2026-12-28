import {neuronAssetId} from '../../receiz/public-asset-page';
import {NeuronMarketChart} from '../market/CurrencyMarketDetails';
import { useSyncExternalStore } from 'react';
import { CurrencyMark } from '../../components/CurrencyMark';
import { formatMoney, formatUnits } from '../../core/money';
import { retainedDiscoveredPublicCatalog, subscribeAssetPublicationAdmissions } from '../../receiz/asset-publication-adoption';
import {ledgerRelatedCurrencyArtwork} from '../../receiz/ledger-currency';
import type {PublicRecord} from '../../receiz/public-network';
import type {PublicMarketItem} from '../../receiz/public-market';
import {usePublicObjectArtwork} from '../media/usePublicObjectArtwork';
import { executedUnitMicros,unitDollars,type PublicCurrencyActivity } from '../../receiz/currency-ledger-view';
import { CurrencyPriceHistory } from '../market/CurrencyPriceHistory';

export function LedgerCurrencyArtwork({currency,item,relations}:{
  currency:PublicCurrencyActivity;item?:PublicMarketItem;relations?:ReadonlyMap<string,readonly PublicRecord[]>;
}){
  const held=item??ledgerRelatedCurrencyArtwork(currency,relations);
  const catalog = useSyncExternalStore(subscribeAssetPublicationAdmissions,retainedDiscoveredPublicCatalog,()=>null);
  const listing = held ?? catalog?.items.find(entry=>entry.nativeAsset?.id===currency.assetId && entry.nativeAsset.currency?.symbol===currency.symbol);
  const artwork=usePublicObjectArtwork(listing?.artworkUrl,listing);
  const nativeMark=currency.assetId===neuronAssetId&&currency.symbol==='NEU'?'/neuron.png':undefined;
  return <CurrencyMark symbol={currency.symbol} artwork={artwork||nativeMark} size={40} eager={false}/>;
}

export function LedgerCurrencyAmount({currency,className,kind}:{currency:PublicCurrencyActivity;className:string;kind:string}){
  if((kind==='asset.send-ownership'||currency.neuronEvent==='usage'||currency.neuronEvent==='plan')&&currency.quantityMicro)
    return <strong className={className}>{formatUnits(currency.quantityMicro)} {currency.symbol}</strong>;
  const title=currency.tradeUsdCents===undefined?`Recorded price per ${currency.symbol} at this event`:undefined;
  return <strong className={className} title={title}>{formatMoney(currency.tradeUsdCents??currency.priceUsdCentsPerUnit)}</strong>;
}

export function LedgerCurrencyDetails({ currency, at, kind, liveNeuron=false }: {liveNeuron?:boolean;currency: PublicCurrencyActivity; at:string|null; kind:string}) {
  const executed=executedUnitMicros(currency);
  const trades=<CurrencyPriceHistory assetId={currency.assetId} symbol={currency.symbol}
      opening={currency.neuronEvent?undefined:{priceUsdCentsPerUnit:currency.priceUsdCentsPerUnit,at}}/>;
  return <section aria-label={`${currency.symbol} details`}>
    {currency.neuronEvent==='plan'&&<p>Funded Neurons → Wallet</p>}
    {currency.neuronEvent==='usage'&&<p>Wallet → Twin usage</p>}
    <div className="detail-list">
      <div><span>Currency</span><strong>{currency.symbol}</strong></div>
      {currency.quantityMicro&&<div><span>Units recorded</span><strong>{formatUnits(currency.quantityMicro)} {currency.symbol}</strong></div>}
      {currency.tradeUsdCents!==undefined&&<div><span>{kind==='asset.sell-currency'?'Sale proceeds':'Amount paid'}</span><strong>{formatMoney(currency.tradeUsdCents)}</strong></div>}
      {executed?<div><span>Trade price</span><strong>{unitDollars(executed)} per NEU</strong></div>:
        <div><span>{kind==='asset.buy-currency'?'Purchase price at this event':'Unit price at this event'}</span><strong>{formatMoney(currency.priceUsdCentsPerUnit)} per {currency.symbol}</strong></div>}
    </div>
    {liveNeuron&&currency.assetId===neuronAssetId&&currency.symbol==='NEU'
      ?<NeuronMarketChart>{trades}</NeuronMarketChart>:trades}
  </section>;
}
