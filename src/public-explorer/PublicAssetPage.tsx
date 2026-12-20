import {InlineOpening} from '../components/InlineOpening';
import {lazy,Suspense,useEffect,useLayoutEffect,useState} from 'react';
import {ArrowLeft,ArrowUpRight,ChevronDown,ChevronRight,Play} from 'lucide-react';
import type {PublicMarketItem} from '../receiz/public-market';
import {AssetPageLinks} from '../components/AssetPageLinks';
import {PublicAssetDetail} from '../features/market/PublicAssetDetail';
import {marketContentLabel} from '../receiz/market-categories';
import './asset-page.css';
// These styles belong to the retained public surface even while its evidence
// reader remains lazy. A cached reader must not depend on disabled Bank CSS.
import '../features/ledger/ledger-inspector.css';
import '../styles/source-links.css';
import {currencyGovernancePath,retainPublicAsset,retainPublicAssetShares} from '../receiz/public-asset-page';
import {beginPublicAssetTrade,beginPublicCurrencyGovernance} from '../receiz/public-asset-trade';
import {PublicAssetTradeHost} from './PublicAssetTradeHost';
import {assetReturnDestination,filmReturnDestination,standaloneFilmReturn} from '../core/asset-return';
const AssetEvidence=lazy(()=>import('./PublicAssetEvidence').then(module=>({default:module.PublicAssetEvidence})));
export function PublicAssetPage({item,returnPath='/explore/'}:{item:PublicMarketItem;returnPath?:string}){
 const [depth,setDepth]=useState(false);
 const [standalone,setStandalone]=useState<ReturnType<typeof standaloneFilmReturn>>(null);
 useLayoutEffect(()=>{setStandalone(standaloneFilmReturn());},[item.id]);
 const state=typeof history==='undefined'?null:history.state;
 const film=filmReturnDestination(state)??standalone;
 const destination=film??assetReturnDestination(state,returnPath);
 useLayoutEffect(()=>{retainPublicAsset(item);},[item.id,item.title,item.summary,item.assetId,item.mediaKind,item.sourceUrl,item.playback?.url,item.playback?.mimeType,item.hasPbiSignature,item.pbiReceiptHash]);
 useLayoutEffect(()=>{retainPublicAssetShares(item);},[item.id,item.assetId,item.originalDigest,item.shareInventory?.observedAtKaiUPulse]);
 useEffect(()=>{
  if(!item.nativeAsset?.currency||!location.search)return;
  const url=new URL(location.href),side=url.searchParams.get('trade');
  if(side!=='buy'&&side!=='sell')return;
  url.searchParams.delete('trade');
  history.replaceState(history.state,'',url);
  retainPublicAsset(item);
  beginPublicAssetTrade({itemId:item.id,title:item.title,side,fromCurrencyLink:true});
 },[item]);
 return <article className="public-asset-page"><nav className="public-asset-top" aria-label="Asset navigation"><a href={destination.path} onClick={film?event=>{
  if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||history.length<2)return;
  event.preventDefault();history.back();
 }:undefined}><ArrowLeft size={15}/>{destination.label}</a><AssetPageLinks item={item} standalone/></nav><div className="public-asset-category">{marketContentLabel(item)} · Public original{item.nativeAsset?.currency&&
   <a className="public-currency-voting" href={currencyGovernancePath(item.nativeAsset.id)}>Public voting <ArrowUpRight size={14}/></a>}</div><PublicAssetDetail item={item} standalone onTrade={side=>beginPublicAssetTrade({itemId:item.id,side,title:item.title})} onCurrencyGovernance={item.nativeAsset?.currency?.issuerControls?charterArtwork=>beginPublicCurrencyGovernance({currencyAssetId:item.nativeAsset!.id,title:item.title,charterArtwork}):undefined}/><details className="public-asset-evidence" onToggle={event=>setDepth(event.currentTarget.open)}><summary>History &amp; original evidence<ChevronDown size={17}/></summary>{depth&&<Suspense fallback={<p className="body-copy small-copy"><InlineOpening label="Preparing the evidence reader"/></p>}><AssetEvidence item={item}/></Suspense>}</details>
  <nav className="public-asset-bottom" aria-label="Understand this asset">
   <h2>Understand this asset</h2>
   <div className="public-asset-guide-links">
    <a href="/learn/ownership/"><span>Ownership</span><ChevronRight size={14} aria-hidden="true"/></a>
    <a href="/learn/how-value-works/"><span>Valuation method</span><ChevronRight size={14} aria-hidden="true"/></a>
    <a href="/learn/asset-rights-and-backing/"><span>Rights &amp; backing</span><ChevronRight size={14} aria-hidden="true"/></a>
    <a className="public-asset-guide-film" href="/guide/#original-walkthrough"><span>Original walkthrough</span><Play size={14} aria-hidden="true"/></a>
   </div>
  </nav><PublicAssetTradeHost/></article>;
}
