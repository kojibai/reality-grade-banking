import {formatUnits} from '../../core/money';
import type {CurrencyMarket} from './CurrencyMarketPrice';
import {CurrencySalesDates} from '../assets/CurrencySalesDates';
import {CurrencyPriceHistory} from './CurrencyPriceHistory';

export function CurrencyMarketDetails({assetId,currency,sealedAt,openLedger=false,discoverTraffic=false}:CurrencyMarket&{
  openLedger?:boolean|'held';discoverTraffic?:boolean;
}){
  const {adaptiveSupply,poolPricing,quantityIncrementMicro,salesWindow,supplyMicro,symbol,priceUsdCentsPerUnit}=currency;
  return <>
    <CurrencyPriceHistory key={assetId} assetId={assetId} symbol={symbol} openLedger={openLedger} discoverTraffic={discoverTraffic}
      opening={currency.issueOnPurchase&&symbol==="NEU"?undefined:{priceUsdCentsPerUnit,at:sealedAt}}/>
    <div className="detail-list">
      {currency.issueOnPurchase && <div><span>Issuance</span><strong>On purchase · No cap</strong></div>}
      <div><span>{currency.issueOnPurchase?'At publication':adaptiveSupply?'Current supply':'Supply cap'}</span><strong>{formatUnits(supplyMicro)} {symbol}</strong></div>
      {poolPricing&&<div><span>Pricing</span><strong>Market pool</strong></div>}
      {quantityIncrementMicro&&<div><span>Unit increment</span><strong>{formatUnits(quantityIncrementMicro)} {symbol}</strong></div>}
      <CurrencySalesDates window={salesWindow}/>
    </div>
  </>;
}
