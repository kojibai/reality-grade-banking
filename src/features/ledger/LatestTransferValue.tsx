import {useSyncExternalStore} from 'react';
import {formatMoney} from '../../core/money';
import {heldCurrencyPriceHistory,subscribeCurrencyPriceHistory,type PublicCurrencyActivity} from '../../receiz/currency-ledger-view';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {shareCapitalizationUsdCents} from '../../receiz/market-share-inventory';
import {knownNeuronPoint,neuronMark,neuronMicroValue,subscribeNeuronPoint} from '../messages/neuron-pulse';

const idle=()=>()=>{};
const empty=()=>undefined;

// Compare the original quantity at a later observation, never the owner's
// current balance. Keep this projection out of receipts and exports.
export function LatestTransferValue({currency,kai,inline=false}:{
 currency:PublicCurrencyActivity;kai:string|null;inline?:boolean;
}){
 const {assetId,symbol,quantityMicro}=currency;
 const neu=assetId===neuronAssetId&&symbol==='NEU';
 const point=useSyncExternalStore(neu?subscribeNeuronPoint:idle,neu?knownNeuronPoint:empty,empty);
 const quote=useSyncExternalStore(subscribeCurrencyPriceHistory,
   ()=>heldCurrencyPriceHistory(assetId,symbol).at(-1),empty);
 if(!kai||!quantityMicro||quantityMicro.length>39)return null;
 const at=BigInt(kai);
 const newer=quote&&BigInt(quote.kaiUPulse)>at?quote:undefined;
 const market=point&&BigInt(point.pulse)*1000000n>at?neuronMark(point,assetId):undefined;
 // A rounded NEU reference in cents cannot stand in for a measured price.
 const micros=market??newer?.unitMicros;
 const cents=micros!==undefined?String(neuronMicroValue(BigInt(quantityMicro),micros)):
   !neu&&newer&&newer.usdCents.length<=39?shareCapitalizationUsdCents(newer.usdCents,quantityMicro):undefined;
 if(cents===undefined)return null;
 const fields=<><dt>{market?'At latest market price':micros?'At last trade':'At latest quote'}</dt><dd>{formatMoney(cents)}</dd></>;
 return inline?fields:<div>{fields}</div>;
}
