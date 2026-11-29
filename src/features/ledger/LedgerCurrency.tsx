import { useSyncExternalStore } from 'react';
import { CurrencyMark } from '../../components/CurrencyMark';
import { formatMoney, formatUnits } from '../../core/money';
import { retainedDiscoveredPublicCatalog, subscribeAssetPublicationAdmissions } from '../../receiz/asset-publication-adoption';
import {ledgerRelatedCurrencyArtwork} from '../../receiz/ledger-currency';
import type {PublicRecord} from '../../receiz/public-network';
import type {PublicMarketItem} from '../../receiz/public-market';
import {usePublicObjectArtwork} from '../media/usePublicObjectArtwork';
import type { PublicCurrencyActivity } from '../../receiz/currency-ledger-view';
import { CurrencyPriceHistory } from '../market/CurrencyPriceHistory';

export function LedgerCurrencyArtwork({currency,item,relations}:{
  currency:PublicCurrencyActivity;item?:PublicMarketItem;relations?:ReadonlyMap<string,readonly PublicRecord[]>;
}){
  const held=item??ledgerRelatedCurrencyArtwork(currency,relations);
  const catalog = useSyncExternalStore(subscribeAssetPublicationAdmissions,retainedDiscoveredPublicCatalog,()=>null);
  const listing = held ?? catalog?.items.find(entry=>entry.nativeAsset?.id===currency.assetId && entry.nativeAsset.currency?.symbol===currency.symbol);
  const artwork=usePublicObjectArtwork(listing?.artworkUrl,listing);
  return <CurrencyMark symbol={currency.symbol} artwork={artwork} size={40} eager={false}/>;
}

export function LedgerCurrencyAmount({currency,className,kind}:{currency:PublicCurrencyActivity;className:string;kind:string}){
  if(kind==='asset.send-ownership'&&currency.quantityMicro)
    return <strong className={className}>{formatUnits(currency.quantityMicro)} {currency.symbol}</strong>;
  const title=currency.tradeUsdCents===undefined?`Purchase price per ${currency.symbol} at this event`:undefined;
  return <strong className={className} title={title}>{formatMoney(currency.tradeUsdCents??currency.priceUsdCentsPerUnit)}</strong>;
}

export function LedgerCurrencyDetails({ currency, at, kind }: {currency: PublicCurrencyActivity; at:string|null; kind:string}) {
  return <section aria-label={`${currency.symbol} details`}>
    <div className="detail-list">
      {currency.quantityMicro&&<div><span>Units recorded</span><strong>{formatUnits(currency.quantityMicro)} {currency.symbol}</strong></div>}
      {currency.tradeUsdCents!==undefined&&<div><span>{kind==='asset.sell-currency'?'Sale proceeds':'Amount paid'}</span><strong>{formatMoney(currency.tradeUsdCents)}</strong></div>}
      <div><span>Purchase price at this event</span><strong>{formatMoney(currency.priceUsdCentsPerUnit)} per {currency.symbol}</strong></div>
    </div>
    <CurrencyPriceHistory assetId={currency.assetId} symbol={currency.symbol}
      opening={{priceUsdCentsPerUnit:currency.priceUsdCentsPerUnit,at}}/>
  </section>;
}
