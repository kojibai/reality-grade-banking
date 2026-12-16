import { formatMoney, formatUnits } from '../../core/money';

export type NeuronTransferValue = {
  compute:string; base?:string; basis?:string; replies?:string;
};

export function NeuronTransferBreakdown({value}:{value:NeuronTransferValue}){
  return <dl className="neuron-transfer-value" aria-label="Compute carried by this transfer">
    <div><dt>{value.basis??'Market estimate'}</dt><dd>{value.base??'Unavailable'}</dd></div>
    <div><dt>Twin compute</dt><dd>{value.compute}</dd></div>
    {value.replies&&<div><dt>Estimated replies · 24h avg</dt><dd>≈ {value.replies}</dd></div>}
  </dl>;
}

export type CurrencyTransferDetails = {
  neuron?:NeuronTransferValue;
  quantityMicro: string;
  estimatedUsdCents?: string;
  recipient: string | null;
  feeUsdCents: string;
  retentionWarning?: string;
};

export function CurrencyTransferAmount({quantityMicro, symbol, estimatedUsdCents, neuron}: {
  neuron?:NeuronTransferValue;
  quantityMicro: string;
  symbol: string;
  estimatedUsdCents?: string;
}) {
  const [whole, fraction] = formatUnits(quantityMicro).split('.');
  const units = new Intl.NumberFormat(undefined).format(BigInt(whole)) + (fraction ? '.' + fraction : '');
  return <div className="currency-transfer-amount">
    <div><strong>{units}</strong><span> {symbol}</span></div>
    {neuron&&<NeuronTransferBreakdown value={neuron}/>}
    {estimatedUsdCents !== undefined && <p>Estimated market value {formatMoney(estimatedUsdCents)}</p>}
  </div>;
}
