import type {PublicMarketItem} from './public-market';
/** Content navigation over the already-held Receiz showcase projection. The
 * internal proof/sports valuation families remain separate from these labels. */
export const MARKET_CONTENT_FILTERS=['All','Music','Images','Videos','Books','Essays','Moments','Collectibles','Documents','Currencies']as const;
export type MarketContentFilter=typeof MARKET_CONTENT_FILTERS[number];
// Presentation only. The Source catalog, pricing models and ownership keep all rows.
export const SHOW_SPORTS_CARDS=false;
export const hiddenSportsId=(id:string)=>!SHOW_SPORTS_CARDS&&id.startsWith('sports:');
export const DISPLAY_CONTENT_FILTERS=MARKET_CONTENT_FILTERS.filter(label=>SHOW_SPORTS_CARDS||label!=='Collectibles');
export const displayAsset=(item:PublicMarketItem)=>SHOW_SPORTS_CARDS||item.category!=='sports';
export function displayedAssets(items:PublicMarketItem[]):PublicMarketItem[];
export function displayedAssets(items:readonly PublicMarketItem[]):readonly PublicMarketItem[];
export function displayedAssets(items:readonly PublicMarketItem[]){
 return items.every(displayAsset)?items:items.filter(displayAsset);
}
export function marketContentLabel(item:PublicMarketItem):string {
 if(item.nativeAsset?.currency)return `Currency · ${item.nativeAsset.currency.symbol}`;
 if(item.category==='sports')return 'Collectible';
 switch(item.mediaKind){
  case'audio':return 'Music';case'image':return 'Image';case'video':return 'Video';case'epub':return 'Book';case'pdf':case'file':return 'Document';
  default:return item.hasLongForm?'Essay':item.mediaKind==='moment'?'Moment':'Sealed original';
 }
}
export function matchesMarketContent(item:PublicMarketItem,filter:MarketContentFilter):boolean {
 if(filter==='All')return true;
 if(item.nativeAsset?.currency)return filter==='Currencies';
 if(item.category==='sports')return filter==='Collectibles';
 switch(filter){
  case'Music':return item.mediaKind==='audio';case'Images':return item.mediaKind==='image';case'Videos':return item.mediaKind==='video';case'Books':return item.mediaKind==='epub';
  case'Essays':return item.hasLongForm===true&&item.mediaKind!=='epub';
  case'Moments':return item.mediaKind==='moment'&&!item.hasLongForm;
  case'Documents':return item.mediaKind==='pdf'||item.mediaKind==='file';
  default:return false;
 }
}
