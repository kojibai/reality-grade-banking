import {readPublicProofPresentation,type PublicMarketItem} from './public-market';
import type {PublicCurrencyActivity} from './currency-ledger-view';
import type {PublicRecord} from './public-network';

export function ledgerCurrencyListing(record:Pick<PublicRecord,'source'|'details'>&Partial<Pick<PublicRecord,'sourceId'>>){
  if(record.source!=='proofs')return null;
  const projection=record.details?.publicAsset as PublicMarketItem|undefined;
  if(!projection?.nativeAsset?.currency)return null;
  const item=readPublicProofPresentation(projection),asset=item?.nativeAsset;
  return item&&item.id===record.sourceId&&asset?.currency?{item,asset,currency:asset.currency}:null;
}

export function currencyLedgerKey(assetId:string,symbol:string){
  return `currency:${assetId}:${symbol}`;
}

export function ledgerRelatedCurrencyArtwork(currency:PublicCurrencyActivity,relations:ReadonlyMap<string,readonly PublicRecord[]>|undefined){
  const related=relations?.get(currencyLedgerKey(currency.assetId,currency.symbol));
  for(const record of related??[]){
    const listing=ledgerCurrencyListing(record);
    if(listing?.item.artworkUrl)return listing.item;
  }
  return undefined;
}
