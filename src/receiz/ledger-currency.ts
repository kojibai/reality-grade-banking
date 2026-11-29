import {readPublicProofPresentation,type PublicMarketItem} from './public-market';
import type {PublicRecord} from './public-network';

export function ledgerCurrencyListing(record:Pick<PublicRecord,'source'|'details'>&Partial<Pick<PublicRecord,'sourceId'>>){
  if(record.source!=='proofs')return null;
  const projection=record.details?.publicAsset as PublicMarketItem|undefined;
  if(!projection?.nativeAsset?.currency)return null;
  const item=readPublicProofPresentation(projection),asset=item?.nativeAsset;
  return item&&item.id===record.sourceId&&asset?.currency?{item,asset,currency:asset.currency}:null;
}
