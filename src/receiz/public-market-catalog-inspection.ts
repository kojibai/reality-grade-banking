import type {PublicMarketCatalog} from './public-market.js';
/** Existing carried display guard. No proof, ownership or freshness verdict. */
export function inspectPublicMarketCatalog(value:unknown):PublicMarketCatalog|null{
 try{const catalog=value as PublicMarketCatalog,items=catalog?.items;
  if(catalog.complete!==true||!Array.isArray(items))return null;
  const seen=new Set<string>();
  for(const item of items){
   if(typeof item.id!=='string'||item.authority!=='projection-only'||item.canTrade!==false||seen.has(item.id))return null;
   seen.add(item.id);
  }
  return catalog;
 }catch{return null;}
}
