import type {PublicMarketItem} from './public-market.js';

// Portfolio and publication share the same selected list. An accepted change
// supplies a successor array, even when the revision or asset ID is unchanged.
const indices=new WeakMap<PublicMarketItem[],{ids:Map<string,{item:PublicMarketItem;position:number}>;assets:Map<string,PublicMarketItem|null>}>();
export function catalogIndex(items:PublicMarketItem[]){
 let index=indices.get(items);
 if(!index){
  const ids=new Map<string,{item:PublicMarketItem;position:number}>(),assets=new Map<string,PublicMarketItem|null>();
  for(const [position,item] of items.entries()){
   ids.set(item.id,{item,position});
   assets.set(item.assetId,assets.has(item.assetId)?null:item);
  }
  index={ids,assets};
  indices.set(items,index);
 }
 return index;
}
