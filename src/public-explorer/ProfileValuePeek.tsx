import {useMemo} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {Sheet} from '../components/Sheet';
import {PublicAssetChart} from '../features/market/PublicAssetChart';
import {CurrencyPriceHistory} from '../features/market/CurrencyPriceHistory';
import {AssetProofBack} from '../features/media/AssetProofBack';
import {formatMoney} from '../core/money';
import {projectPublicAssetPeriods} from '../receiz/market-projection/asset';
import {useMarketDisplaySource} from '../receiz/market-projection/display-source';
import {formatPublicPrice,type PublicMarketItem} from '../receiz/public-market';
import {assetPagePath,retainPublicAsset} from '../receiz/public-asset-page';
import {beginPublicAssetTrade} from '../receiz/public-asset-trade';

export function ProfileValuePeek({item,onClose,active,currencyPrice}:{item:PublicMarketItem;onClose():void;active:boolean;currencyPrice?:string}){
 const currency=item.nativeAsset?.currency;
 const source=useMarketDisplaySource(),pulse=item.localValuationPulse??source?.serverPulse??Number(item.pulse);
 const periods=useMemo(()=>currency?null:projectPublicAssetPeriods(item,source,pulse),[currency,item,source,pulse]);
 const trade=(side:'buy'|'sell')=>{retainPublicAsset(item);onClose();beginPublicAssetTrade({itemId:item.id,title:item.title,side});};
 return <Sheet title="Asset value" onClose={onClose} active={active}>
  <div className="profile-value-peek">
   <h3>{item.title}</h3>
   <a className="profile-peek-link" href={assetPagePath(item.id)} onClick={()=>{retainPublicAsset(item);onClose();}}>
    {currency?'View currency':'View asset'}<ArrowUpRight size={13}/>
   </a>
   <strong>{currency?formatMoney(currencyPrice??currency.priceUsdCentsPerUnit):formatPublicPrice(item.priceUsd)}</strong>
   <span>{currency?'Market price per unit':'Market value'}</span>
   {currency?<CurrencyPriceHistory assetId={item.nativeAsset!.id} symbol={currency.symbol} hideHeadline openLedger="held"
     opening={{priceUsdCentsPerUnit:currency.priceUsdCentsPerUnit,at:item.sealedAt}}/>:<>
    <PublicAssetChart periods={periods} fallback={item.chart}/>
    {!periods&&item.chart.length<2&&<p className="body-copy small-copy">Price history is not supplied for this asset.</p>}
   </>}
   <div className="dual-actions">
    <button className="primary-button" disabled={item.id.startsWith('sports:')} onClick={()=>trade('buy')}>{currency?'Buy':'Buy ownership'}</button>
    <button className="secondary-button" disabled={item.id.startsWith('sports:')} onClick={()=>trade('sell')}>{currency?'Sell':'Take cash'}</button>
   </div>
   {currency&&<details className="transaction-proof-details"><summary>Proof details</summary><AssetProofBack item={item}/></details>}
  </div>
 </Sheet>;
}
