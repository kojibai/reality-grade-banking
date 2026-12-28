import {readPublicProofPresentation,type PublicMarketItem} from './public-market';
import {neuronAssetId,retainedPublicCurrencyAsset} from './public-asset-page';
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

export function ledgerRelatedCurrencyArtwork(currency:CurrencyIdentity,relations:CurrencyRelations|undefined){
  const identity=relations?.currencies?.get(currency.assetId);
  if(identity?.symbol===currency.symbol)return identity.item;
  const related=relations?.get(currencyLedgerKey(currency.assetId,currency.symbol));
  for(const record of related??[]){
    const listing=ledgerCurrencyListing(record);
    if(listing?.item.artworkUrl)return listing.item;
  }
  return undefined;
}

export type CurrencyIdentity = Pick<PublicCurrencyActivity,'assetId'|'symbol'> & {item?:PublicMarketItem};
export type CurrencyRelations = ReadonlyMap<string,readonly PublicRecord[]> & {
  currencies?: Map<string,CurrencyIdentity|null>;
};

export function currencyName({assetId,symbol}:CurrencyIdentity,item?:PublicMarketItem){
  return item?.title||(assetId===neuronAssetId&&symbol==='NEU'?'Neurons':symbol);
}

// This is a display join only. A listing identifies the instrument, never
// how many units moved or what they were worth at another event.
export function ledgerCurrencyTransfer(record:PublicRecord,currency:PublicCurrencyActivity|null,relations?:CurrencyRelations){
  if(record.source!=='actions'||record.kind!=='asset.send-ownership')return null;
  const assetId=currency?.assetId??record.valueOperands?.assetId??record.details?.assetId;
  if(typeof assetId!=='string'||!assetId||record.details?.assetId&&record.details.assetId!==assetId||
     record.valueOperands?.assetId&&record.valueOperands.assetId!==assetId)return null;
  const known=relations?.currencies?.get(assetId);
  const item=known?.item??retainedPublicCurrencyAsset(assetId);
  const symbol=currency?.symbol??(known===null?undefined:known?.symbol??item?.nativeAsset?.currency?.symbol??(assetId===neuronAssetId?'NEU':undefined));
  if(!symbol)return null;
  const listing=item?.nativeAsset?.currency?.symbol===symbol?item:undefined;
  const name=currencyName({assetId,symbol},listing);
  const text=(key:string)=>typeof record.details?.[key]==='string'?record.details[key]:undefined;
  const flow=record.authority==='account-source-projection'&&!record.accountFlowConflict?record.accountFlow:undefined;
  const title=flow==='in'?'Received '+symbol:flow==='out'?'Sent '+symbol:
    currency?'Currency transferred':name+' transfer';
  return {assetId,symbol,item:listing,name,title,
    from:flow==='out'||flow==='self'?'You':record.sender??text('actorUserId')??record.actor,
    to:flow==='in'||flow==='self'?'You':record.recipient??text('subjectUserId')};
}
export type CurrencyTransfer=NonNullable<ReturnType<typeof ledgerCurrencyTransfer>>;
