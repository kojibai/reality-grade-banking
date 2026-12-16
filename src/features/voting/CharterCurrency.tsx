import '../messages/neurons.css';
import '../messages/NeuronHistory.module.css';
import {useSyncExternalStore} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {CurrencyMark} from '../../components/CurrencyMark';
import {formatMoney} from '../../core/money';
import {retainedDiscoveredPublicCatalog,subscribeAssetPublicationAdmissions} from '../../receiz/asset-publication-adoption';
import {assetPagePath,retainedPublicCurrencyAsset,retainPublicAsset,neuronAssetId,spotlightGovernance} from '../../receiz/public-asset-page';
import type {GovernanceTerms} from '../../receiz/governance-documents';
import {currencyPresets} from '../../receiz/currency-presets';
import type {PublicMarketItem} from '../../receiz/public-market';
import {CurrencyMarketDetails,NeuronMarketChart} from '../market/CurrencyMarketDetails';
import spotlightListing from './spotlight-currency.json';

type Charter = Extract<GovernanceTerms,{kind:'charter'}>;
type Scope = NonNullable<NonNullable<Charter['rules']['execution']>['currency']>;

// Public page seed of the existing Spotlight Original. This is display only.
const spotlight = spotlightListing as PublicMarketItem;

export function CharterCurrency({scope,charterDigest,artwork}:{scope:Scope;charterDigest:string;artwork?:string}){
  const catalog=useSyncExternalStore(subscribeAssetPublicationAdmissions,retainedDiscoveredPublicCatalog,()=>null);
  const isSpotlight=scope.assetId===spotlightGovernance.assetId&&charterDigest===spotlightGovernance.charter;
  const listing=catalog?.items.find(item=>item.nativeAsset?.id===scope.assetId&&item.nativeAsset.currency)
    ??retainedPublicCurrencyAsset(scope.assetId)??(isSpotlight?spotlight:null);
  const terms=listing?.nativeAsset?.id===scope.assetId?listing.nativeAsset.currency:undefined;
  const market=listing&&terms?{assetId:scope.assetId,currency:terms,sealedAt:listing.sealedAt}:null;
  const neuron=scope.assetId===neuronAssetId;
  const title=listing?.title??(neuron?'Neuron · NEU':'Currency terms');
  const pricing=scope.servicePricing?.pricingBasis;
  return <section className="gov-box gov-currency-market" aria-label="Currency details">
    <div className="gov-currency-title">
      {neuron?<CurrencyMark symbol="NEU" artwork="/neuron.png"/>:market&&<CurrencyMark symbol={market.currency.symbol} artwork={artwork}/>}
      <div><h3>{title}</h3>{market&&<span>{market.currency.symbol} · {currencyPresets[market.currency.preset??'currency'].label}</span>}</div>
      {market&&listing&&<a className="gov-link" href={assetPagePath(listing.id)}
        onClick={()=>retainPublicAsset(listing)}>View currency<ArrowUpRight size={16}/></a>}
    </div>
    {market?<CurrencyMarketDetails {...market} liveNeuron={neuron}/>:neuron&&<NeuronMarketChart/>}
    <dl className="gov-currency-rules">
      {scope.servicePricing&&<div><dt>Pricing basis</dt><dd>{pricing==='funded-booking-requests'?'Verified funded booking requests':pricing==='paid-bookings'?'Verified paid bookings':'Verified venue observations'}</dd></div>}
       {neuron&&<div className="gov-neuron-pricing"><dt>Purchase price</dt><dd>Live pulse or backing per NEU, whichever is higher, plus 0.5% to the pool.</dd></div>}
      <div><dt>{neuron?'Minimum reference price':'Minimum price'}</dt><dd>{formatMoney(scope.minimumPriceUsdCents)}</dd></div>
      {scope.maximumPriceUsdCents&&<div><dt>{neuron?'Maximum reference price':'Maximum price'}</dt><dd>{formatMoney(scope.maximumPriceUsdCents)}</dd></div>}
      <div><dt>Votes can pause new sales</dt><dd>{scope.allowSalesPause?'Yes':'No'}</dd></div>
    </dl>
  </section>;
}
