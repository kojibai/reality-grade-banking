import {heldCurrencyPriceHistory,subscribeCurrencyPriceHistory} from '../currency-ledger-view';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {PublicMarketCatalog,PublicMarketItem} from '../public-market';
import {compatibleShareInventory,mergeShareInventory} from '../market-share-inventory';
import type {MarketCapSource} from './source';
import {profileGrowthRows,type ProfileGrowthHistory,type ProfileGrowthRow} from './profile-growth';

// A chart can survive an append, never a withdrawal, owner change or
// different Original. Keep its exact calculation paired with its own rows.
export function retainsProfileCollection(before:PublicMarketItem[],after:PublicMarketItem[]){
 if(before===after)return true;
 if(!before.length||before.length>after.length)return false;
 const selected=new Map(after.map(item=>[item.id,item]));
 return before.every(item=>{
  const next=selected.get(item.id);
  return !!next&&!!item.ownerIdentity?.userId&&next.ownerIdentity?.userId===item.ownerIdentity.userId
   &&next.ownerUsername===item.ownerUsername&&next.assetId===item.assetId
   &&next.originalDigest===item.originalDigest
   &&(!!item.originalDigest||item.hasPbiSignature&&next.hasPbiSignature
    &&!!item.pbiReceiptHash&&/^[a-f0-9]{64}$/i.test(item.pbiReceiptHash)&&item.pbiReceiptHash===next.pbiReceiptHash)
   &&next.nativeAsset?.id===item.nativeAsset?.id&&next.nativeAsset?.issuanceSourceSha256===item.nativeAsset?.issuanceSourceSha256;
 });
}

export function carryProfileShares(items:PublicMarketItem[],rows:ProfileGrowthRow[],prior:{items:PublicMarketItem[];rows:ProfileGrowthRow[]},catalog:PublicMarketCatalog|null){
 if(!retainsProfileCollection(prior.items,items))return;
 const previous=new Map(prior.items.map((item,index)=>[item.id,prior.rows[index].shareInventory]));
 const offered=new Set(catalog?.items.filter(item=>item.shareInventory).map(item=>item.assetId));
 rows.forEach((row,index)=>{
  const item=items[index],held=previous.get(item.id);
  // Contradictory catalog observations stay withheld.
  if(row.currency||!held||held===row.shareInventory||!row.shareInventory&&offered.has(item.assetId))return;
  const next=mergeShareInventory(compatibleShareInventory(item,held),row.shareInventory??null);
  if(next)row.shareInventory=next;
 });
}

const pricesChanged=(rows:ProfileGrowthRow[])=>rows.some(({currency:c})=>
 !!c&&heldCurrencyPriceHistory(c.id,c.symbol)!==c.prices);

type PreparedProfile={source:MarketCapSource|null;catalog:PublicMarketCatalog|null;rows:ProfileGrowthRow[];history:ProfileGrowthHistory};
// Exactly one latest prepared view per retained immutable collection. A
// profile leaving the held source cache also releases its derived history.
const preparedProfiles=new WeakMap<PublicMarketItem[],PreparedProfile>();

/** Prepare one bounded local curve off the UI thread. No source read or clock;
 * subsequent visible updates calculate only moving window edges. */
export function useProfileGrowth(items:PublicMarketItem[],source:MarketCapSource|null,pulse:number,active:boolean,opened:boolean,catalog:PublicMarketCatalog|null=null){
 const [priceRevision,refreshPrices]=useState(0);
 const reused=useMemo(()=>{const known=preparedProfiles.get(items);return known?.source===source&&known.catalog===catalog&&!pricesChanged(known.rows)?known:null;},[items,source,catalog,priceRevision]);
 const [inputs,setInputs]=useState<{items:PublicMarketItem[];source:MarketCapSource|null;catalog:PublicMarketCatalog|null}|null>(()=>reused?{items,source,catalog}:null);
 if(opened&&(!inputs||inputs.items!==items||inputs.source!==source||inputs.catalog!==catalog))setInputs({items,source,catalog});
 // First paint does not wait for aggregate chart preparation. The existing
 // yielding worker prepares once after that paint, rather than on the tap.
 useEffect(()=>{if(!active||!items.length||inputs?.items===items&&inputs.source===source&&inputs.catalog===catalog)return;let second=0;const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>setInputs({items,source,catalog}));});return()=>{cancelAnimationFrame(first);if(second)cancelAnimationFrame(second);};},[items,source,catalog,active,inputs]);
 const completed=useRef(reused?{items,rows:reused.rows}:null);
 const rows=useMemo(()=>{
  if(!inputs)return null;
  const known=preparedProfiles.get(inputs.items);
  if(known?.source===inputs.source&&known.catalog===inputs.catalog&&!pricesChanged(known.rows))return known.rows;
  const next=profileGrowthRows(inputs.items,inputs.source,inputs.catalog);
  if(next&&completed.current)carryProfileShares(inputs.items,next,completed.current,inputs.catalog);
  return next;
 },[inputs,priceRevision]),worker=useRef<Worker|null>(null),request=useRef(0),busy=useRef(false),queued=useRef<number|null>(null),held=useRef<ProfileGrowthHistory|null>(reused?.history??null),heldRows=useRef<ProfileGrowthRow[]|null>(reused?.rows??null),send=useRef<()=>void>(()=>{}),latest=useRef(pulse);
 useEffect(()=>{
  if(!active||!rows?.some(row=>row.currency))return;
  const update=()=>{if(pricesChanged(rows))refreshPrices(n=>n+1);};
  const unsubscribe=subscribeCurrencyPriceHistory(update);
  update();
  return unsubscribe;
 },[active,rows]);
 const processing=useRef<number|null>(null);
 latest.current=pulse;
 const [published,setPublished]=useState<{items:PublicMarketItem[];rows:ProfileGrowthRow[];history:ProfileGrowthHistory}|null>(()=>reused?{items,rows:reused.rows,history:reused.history}:null),[unavailable,setUnavailable]=useState(false);
 useEffect(()=>{
  if(!rows||!active)return;
  let instance:Worker;try{instance=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'});}catch{setUnavailable(true);return;}
  worker.current=instance;busy.current=false;setUnavailable(false);let initialized=false;
  const dispatch=()=>{if(busy.current||queued.current===null)return;const next=queued.current;queued.current=null;busy.current=true;processing.current=next;const id=++request.current;if(initialized)instance.postMessage({id,profileTick:true,pulse:next});else{instance.postMessage({id,profileRows:rows,pulse:next,profileHistory:held.current});initialized=true;}};send.current=dispatch;
  instance.onmessage=event=>{if(event.data.id!==request.current)return;busy.current=false;processing.current=null;if(event.data.growth){held.current=event.data.growth;heldRows.current=rows;if(inputs)preparedProfiles.set(inputs.items,{source:inputs.source,catalog:inputs.catalog,rows,history:event.data.growth});if(inputs){completed.current={items:inputs.items,rows};setPublished({...completed.current,history:event.data.growth});}}else if(event.data.error)setUnavailable(true);dispatch();};
  instance.onerror=()=>{instance.terminate();worker.current=null;busy.current=false;processing.current=null;queued.current=null;send.current=()=>{};setUnavailable(true);};
  queued.current=heldRows.current===rows&&held.current?.pulse===latest.current?null:latest.current;dispatch();
  return()=>{instance.terminate();worker.current=null;busy.current=false;processing.current=null;queued.current=null;send.current=()=>{};++request.current;};
 },[rows,active]);
 useEffect(()=>{if(!active||!opened||!worker.current||held.current?.pulse===pulse||processing.current===pulse||queued.current===pulse)return;queued.current=pulse;send.current();},[active,opened,pulse,rows]);
 const current=inputs?.items===items&&inputs.source===source&&inputs.catalog===catalog;
 const history=current&&published?.rows===rows?published.history:null;
 const preceding=useMemo(()=>opened&&active&&!history&&published&&retainsProfileCollection(published.items,items)?published:null,[opened,active,history,published,items]);
 return {history,preceding,rows:current?rows:null,unavailable:unavailable||!!inputs&&!rows};
}
