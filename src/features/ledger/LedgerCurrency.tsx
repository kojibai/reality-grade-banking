import {LatestTransferValue} from './LatestTransferValue';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {NeuronMarketChart} from '../market/CurrencyMarketDetails';
import { useMemo,useState,useSyncExternalStore } from 'react';
import { CurrencyMark } from '../../components/CurrencyMark';
import { formatMoney, formatUnits } from '../../core/money';
import { retainedDiscoveredPublicCatalog, subscribeAssetPublicationAdmissions } from '../../receiz/asset-publication-adoption';
import type {LedgerValueDisplay} from '../../receiz/ledger-value';
import {ledgerRelatedCurrencyArtwork,type CurrencyIdentity,type CurrencyTransfer} from '../../receiz/ledger-currency';
import type {PublicRecord} from '../../receiz/public-network';
import type {PublicMarketItem} from '../../receiz/public-market';
import {usePublicObjectArtwork} from '../media/usePublicObjectArtwork';
import { executedUnitMicros,unitDollars,type PublicCurrencyActivity } from '../../receiz/currency-ledger-view';
import { CurrencyPriceHistory } from '../market/CurrencyPriceHistory';

type ArtworkProps={
  currency:CurrencyIdentity;item?:PublicMarketItem;relations?:ReadonlyMap<string,readonly PublicRecord[]>;
};
export function LedgerCurrencyArtwork(props:ArtworkProps){
  const {currency}=props;
  // The canonical NEU logo ships with the offline shell. A catalog arrival
  // must never replace it with a remote media URL.
  if(currency.assetId===neuronAssetId&&currency.symbol==='NEU')
    return <CurrencyMark symbol="NEU" artwork="/neuron.png" size={40} eager={false}/>;
  return <ListedCurrencyArtwork {...props}/>;
}
function ListedCurrencyArtwork({currency,item,relations}:ArtworkProps){
  const held=item??ledgerRelatedCurrencyArtwork(currency,relations);
  const catalog = useSyncExternalStore(subscribeAssetPublicationAdmissions,retainedDiscoveredPublicCatalog,()=>null);
  const listing = useMemo(()=>held?.artworkUrl ? held :
    catalog?.items.find(entry=>entry.nativeAsset?.id===currency.assetId && entry.nativeAsset.currency?.symbol===currency.symbol)??held,
    [held,catalog,currency.assetId,currency.symbol]);
  const artwork=usePublicObjectArtwork(listing?.artworkUrl,listing);
  const [failed,setFailed]=useState<string>();
  return <CurrencyMark symbol={currency.symbol} artwork={artwork&&artwork!==failed?artwork:undefined}
    onArtworkError={()=>setFailed(artwork??undefined)} size={40} eager={false}/>;
}

export function LedgerCurrencyAmount({currency,className,kind}:{currency:PublicCurrencyActivity;className:string;kind:string}){
  if((kind==='asset.send-ownership'||currency.neuronEvent==='usage'||currency.neuronEvent==='plan')&&currency.quantityMicro)
    return <strong className={className}>{formatUnits(currency.quantityMicro)} {currency.symbol}</strong>;
  const title=currency.tradeUsdCents===undefined?`Recorded price per ${currency.symbol} at this event`:undefined;
  return <strong className={className} title={title}>{formatMoney(currency.tradeUsdCents??currency.priceUsdCentsPerUnit)}</strong>;
}

export function LedgerCurrencyDetails({ currency, at, kind, liveNeuron=false, deferMarket=false }: {deferMarket?:boolean;liveNeuron?:boolean;currency: PublicCurrencyActivity; at:string|null; kind:string}) {
  const [expanded,expand]=useState(false);
  const executed=executedUnitMicros(currency);
  const buy=kind==='asset.buy-currency',sell=kind==='asset.sell-currency';
  const trades=<CurrencyPriceHistory assetId={currency.assetId} symbol={currency.symbol}
      opening={currency.neuronEvent?undefined:{priceUsdCentsPerUnit:currency.priceUsdCentsPerUnit,at}}/>;
  const chart=liveNeuron&&currency.assetId===neuronAssetId&&currency.symbol==='NEU'
    ?<NeuronMarketChart>{trades}</NeuronMarketChart>:trades;
  return <section aria-label={`${currency.symbol} details`}>
    {currency.neuronEvent==='plan'&&<p>Funded Neurons → Wallet</p>}
    {currency.neuronEvent==='usage'&&<p>Wallet → Twin usage</p>}
    {deferMarket?<section className="ledger-currency-transfer">
      <div className="ledger-inspector-values">
        {currency.quantityMicro&&<div><span>{buy?'Units bought':'Units sold'}</span><strong>{formatUnits(currency.quantityMicro)} {currency.symbol}</strong></div>}
        {currency.tradeUsdCents!==undefined&&<div><span>{sell?'Sale proceeds':'Amount paid'}</span><strong>{formatMoney(currency.tradeUsdCents)}</strong></div>}
      </div>
      <dl><div><dt>{executed?'Trade price':'Recorded rate'}</dt><dd>{executed?unitDollars(executed):formatMoney(currency.priceUsdCentsPerUnit)} per {currency.symbol}</dd></div></dl>
    </section>:<div className="detail-list">
      <div><span>Currency</span><strong>{currency.symbol}</strong></div>
      {currency.quantityMicro&&<div><span>Units recorded</span><strong>{formatUnits(currency.quantityMicro)} {currency.symbol}</strong></div>}
      {currency.tradeUsdCents!==undefined&&<div><span>{kind==='asset.sell-currency'?'Sale proceeds':'Amount paid'}</span><strong>{formatMoney(currency.tradeUsdCents)}</strong></div>}
      {executed?<div><span>Trade price</span><strong>{unitDollars(executed)} per NEU</strong></div>:
        <div><span>{kind==='asset.buy-currency'?'Purchase price at this event':'Unit price at this event'}</span><strong>{formatMoney(currency.priceUsdCentsPerUnit)} per {currency.symbol}</strong></div>}
    </div>}
    {deferMarket?<details className="ledger-technical" onToggle={event=>expand(event.currentTarget.open)}>
      <summary>Market history</summary>{expanded&&chart}
    </details>:chart}
  </section>;
}

type TransferProps={transfer:CurrencyTransfer;currency:PublicCurrencyActivity|null;value:LedgerValueDisplay};
export function TransferAmount({transfer,currency,value,className}:TransferProps&{className:string}){
  return <strong className={className}>{value.amountUsdCents!==null?formatMoney(value.amountUsdCents):
    currency?.quantityMicro?formatUnits(currency.quantityMicro)+' '+transfer.symbol:transfer.symbol}</strong>;
}

export function TransferDetails({transfer,currency,value,compareAt}:TransferProps&{compareAt?:string|null}){
  const {symbol,from,to}=transfer;
  const quantity=currency?.quantityMicro;
  return <section aria-label={symbol+' transfer details'} className="ledger-currency-transfer">
    {(quantity||value.amountUsdCents!==null)&&<div className="ledger-inspector-values">
      {quantity&&<div><span>Units recorded</span><strong>{formatUnits(quantity)} {symbol}</strong></div>}
      {value.amountUsdCents!==null&&<div><span>Transfer value</span><strong>{formatMoney(value.amountUsdCents)}</strong></div>}
    </div>}
    <dl>
      {currency&&<div><dt>Recorded rate</dt><dd>{formatMoney(currency.priceUsdCentsPerUnit)} per {symbol}</dd></div>}
      {compareAt&&currency&&quantity&&<LatestTransferValue currency={currency} kai={compareAt}/>}
      {from&&<div><dt>From</dt><dd>{from}</dd></div>}
      {to&&<div><dt>To</dt><dd>{to}</dd></div>}
    </dl>
    {!quantity&&<p className="ledger-inspector-note">This record omits the number of units transferred.</p>}
  </section>;
}
