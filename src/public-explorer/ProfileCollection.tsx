import { feedback } from '../core/interaction-feedback';
import {PublicObjectArtwork} from '../features/market/PublicObjectRow';
import {InlineOpening} from '../components/InlineOpening';
import {AssetObject} from '../features/media/AssetObject';
import {AssetProofBack} from '../features/media/AssetProofBack';
import {PublicImageDialog} from '../features/media/ProofMedia';
import {useContext,useEffect,useMemo,useState,useRef} from 'react';
import {PublicDocumentFormatContext} from '../core/public-document-format';
import {ArrowDownRight,ArrowUpRight,BookOpen,FileText,Grid2X2,GalleryVerticalEnd,Image,Music2,Play,Plus,RectangleHorizontal,Search,Video} from 'lucide-react';
import type {PublicProfile} from '../receiz/public-profile';
import {formatPublicPrice,publicAssetImagePreviewUrl,type PublicMarketItem} from '../receiz/public-market';
import {assetPagePath,retainPublicAsset} from '../receiz/public-asset-page';
import {DISPLAY_CONTENT_FILTERS,displayAsset,matchesMarketContent,marketContentLabel,type MarketContentFilter} from '../receiz/market-categories';
import {PublicCarriedTextReader,ProofMedia} from '../features/media/ProofMedia';
import {cardPreview} from '../features/media/CardPreview';
import {ProofPdfPreview} from '../features/media/ProofPdfPreview';
import {publicDocumentReaderUrl} from '../receiz/public-document';
import {MomentCard} from '../features/media/MomentCard';
import {useProfileFeed} from './useProfileFeed';
import {MarketFeedPopover} from '../features/market/MarketFeedPopover';
import {beginPublicAssetTrade} from '../receiz/public-asset-trade';
import {OriginalEngagementContext,useOriginalEngagement} from '../receiz/usePublicEngagement';
import {observeOriginalImpression,publicOriginalEngagement,trackPublicEngagement} from '../receiz/public-engagement';
import {ProfileValuePeek} from './ProfileValuePeek';
import {formatMoney} from '../core/money';
import {useCurrencyQuote} from '../features/market/CurrencyMarketPrice';
const preferences=new Map<string,{columns:1|2;filter:MarketContentFilter;query:string;count:number}>();

function ProfileCurrencyValue({item,active,open,onOpen,onClose}:{item:PublicMarketItem;active:boolean;open:boolean;onOpen():void;onClose():void}){
 const asset=item.nativeAsset!,currency=asset.currency!;
 const price=useCurrencyQuote({assetId:asset.id,currency,sealedAt:item.sealedAt});
 return <>
  <button type="button" className="profile-asset-price" aria-label={'View price history for '+item.title} onClick={onOpen}>{formatMoney(price)}</button>
  {open&&<ProfileValuePeek item={item} active={active} onClose={onClose} currencyPrice={price}/>}
 </>;
}
// Square grid slots reserve their geometry for native lazy covers. Natural-height
// single-column images retain eager loading so unloaded rows do not collapse.
export function ProfileCollection({profile,items,active,onMore,onCreate,busy=false}:{profile:PublicProfile;items:PublicMarketItem[];active:boolean;onMore?:()=>void;onCreate?:()=>void;busy?:boolean}){
 const format=useContext(PublicDocumentFormatContext),percent=useMemo(()=>new Intl.NumberFormat(format?.locale,{maximumFractionDigits:2}),[format?.locale]);
 const [feedOpen,setFeedOpen]=useState(false),feedMounted=useRef(false);
 useEffect(()=>{if(!active)setFeedOpen(false);},[active]);
 const [saved]=useState(()=>preferences.get(profile.userId)),[columns,setColumns]=useState<1|2>(saved?.columns??2),[filter,setFilter]=useState<MarketContentFilter>(saved?.filter??'All'),[query,setQuery]=useState(saved?.query??''),[opened,setOpened]=useState<string|null>(null),[preview,setPreview]=useState<PublicMarketItem|null>(null);
 const mediaRoot=useRef<HTMLDivElement>(null),grid=useRef<HTMLDivElement>(null),collection=useRef<HTMLElement>(null);
 const selected=preview??(opened?items.find(item=>item.id===opened):undefined);
 const engagement=useOriginalEngagement(selected,active,'bankeiz_profile_original',preview?collection:mediaRoot);
 function open(item:PublicMarketItem){
  trackPublicEngagement(publicOriginalEngagement(item),'original_open','bankeiz_profile_original');
  if(item.originalUrl&&item.originalDigest||item.mediaKind==='moment')setOpened(item.id);
  else setPreview(item);
 }
 const [priceId,setPriceId]=useState<string|null>(null),priceItem=priceId?items.find(item=>item.id===priceId):null;
 const normalized=query.trim().toLocaleLowerCase(),shown=items.filter(item=>displayAsset(item)&&matchesMarketContent(item,filter)&&(!normalized||(item.title+' '+item.summary).toLocaleLowerCase().includes(normalized)));
 const feed=useProfileFeed({length:shown.length,boundary:profile.userId+':'+items.length+':'+profile.nextCursor,hasMore:!!profile.nextCursor,active:active&&!feedOpen,busy,onMore,initialCount:saved?.count,view:filter+':'+normalized});
 useEffect(()=>{
  if(!active||feedOpen||columns!==2||!grid.current||typeof IntersectionObserver==='undefined')return;
  let observer:IntersectionObserver|undefined;
  const warmNearViewport=()=>{
   const container=grid.current;
   if(!container)return;
   const artworkObserver=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
     if(!isIntersecting)continue;
     (target as HTMLImageElement).loading='eager';
     artworkObserver.unobserve(target);
    }
   },{rootMargin:'2400px 0px'});
   observer=artworkObserver;
   for(const cover of container.querySelectorAll('.profile-asset-cover img[loading="lazy"]'))artworkObserver.observe(cover);
  };
  // The document already loads its visible covers. Keep the wider scroll
  // lookahead from promoting off-screen images into the document load.
  if(document.readyState==='complete')warmNearViewport();
  else window.addEventListener('load',warmNearViewport,{once:true});
  return()=>{
   window.removeEventListener('load',warmNearViewport);
   observer?.disconnect();
  };
 },[active,feedOpen,columns,items,filter,normalized,feed.count,opened]);
 useEffect(()=>{preferences.set(profile.userId,{columns,filter,query,count:feed.count});if(preferences.size>24)preferences.delete(preferences.keys().next().value!);},[profile.userId,columns,filter,query,feed.count]);
 useEffect(()=>{
  if(!active||!grid.current)return;
  const stops=Array.from(grid.current.children,(node,index)=>observeOriginalImpression(node,publicOriginalEngagement(shown[index]),'bankeiz_profile_collection'));
  return()=>{for(const stop of stops)stop?.();};
 },[active,items,normalized,filter,feed.count,columns]);
 return <section ref={collection} className="profile-collection" aria-label="Public assets"><div className="profile-collection-toolbar"><label className="profile-search"><Search size={15}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search assets" aria-label="Search this collection"/></label><div className="profile-view-switch" role="group" aria-label={onCreate?'Collection controls':'Collection view'}><button type="button" aria-label="Single-column view" aria-pressed={columns===1} onClick={()=>setColumns(1)}><RectangleHorizontal size={18}/></button><button type="button" aria-label="Double-column view" aria-pressed={columns===2} onClick={()=>setColumns(2)}><Grid2X2 size={18}/></button><button type="button" aria-label="Open feed" aria-haspopup="dialog" title="Open feed" onClick={event=>{event.currentTarget.closest('.profile-collection')?.querySelectorAll<HTMLMediaElement>('audio,video').forEach(media=>media.pause());feedback('tap');feedMounted.current=true;setFeedOpen(true);}}><GalleryVerticalEnd size={18} strokeWidth={1.5}/></button>{onCreate&&<button type="button" className="profile-create-asset" aria-label="Create an asset" aria-haspopup="dialog" title="Create an asset" onClick={onCreate}><Plus size={19} strokeWidth={1.6}/></button>}</div></div>
 {feedMounted.current&&<MarketFeedPopover items={items} active={active&&feedOpen} onClose={()=>setFeedOpen(false)} onBuy={item=>{setFeedOpen(false);beginPublicAssetTrade({itemId:item.id,side:'buy',title:item.title});}} onMore={onMore} hasMore={!!profile.nextCursor} continuationKey={profile.nextCursor??undefined} moreBusy={busy}/>}
 <div className="profile-categories" role="group" aria-label="Collection categories">{DISPLAY_CONTENT_FILTERS.filter(label=>label==='All'||items.some(item=>matchesMarketContent(item,label))).map(label=><button type="button" key={label} aria-pressed={filter===label} onClick={()=>setFilter(label)}>{label}</button>)}</div>
 <div ref={grid} className="profile-collection-grid" data-columns={columns}>{shown.slice(0,feed.count).map((item,index)=>{
  const hasSource=!!item.originalUrl&&!!item.originalDigest,mediaOpen=opened===item.id,Icon=item.mediaKind==='audio'?Music2:item.mediaKind==='epub'?BookOpen:item.mediaKind==='video'?Video:item.mediaKind==='image'?Image:FileText;
  return <article key={item.id} className={'profile-asset'+(mediaOpen?' is-experiencing':'')}>
   {mediaOpen&&item.mediaKind==='moment'&&active?<div ref={mediaRoot} className="profile-inline-media"><AssetObject front={<MomentCard item={item}/>} renderBack={()=> <AssetProofBack item={item}/>}/>{item.carriedText&&<PublicCarriedTextReader key={item.carriedText.sha256Hex} title={item.title} carriedText={item.carriedText}/>}<button type="button" className="text-button" onClick={()=>setOpened(null)}>Close moment</button></div>:item.mediaKind==='moment'?<button type="button" className="profile-asset-cover is-moment" aria-label={'Experience '+item.title} onClick={()=>open(item)}><MomentCard item={item} compact={columns===2}/></button>:mediaOpen&&hasSource&&active?<div ref={mediaRoot} className="profile-inline-media"><OriginalEngagementContext.Provider value={engagement}><ProofMedia carriedText={item.carriedText} key={item.id} title={item.title} source={{kind:'public',url:item.originalUrl!,digest:item.originalDigest!,postUrl:item.readingUrl??item.verifyUrl??undefined,hasLongForm:item.hasLongForm}} publicBook={item.book} allowMediaDownload={item.mediaKind!=='epub'} publicDocument={item.documentUrl?{url:item.documentUrl,assetId:item.assetId}:null} publicAudio={item.mediaKind==='audio'&&item.playback?{...item.playback,assetId:item.assetId}:null} publicVideo={item.mediaKind==='video'&&item.playback?{...item.playback,assetId:item.assetId,itemId:item.id}:null} playVideoOnOpen artworkUrl={item.artworkUrl} publicImageUrl={publicAssetImagePreviewUrl(item)} autoOpen/></OriginalEngagementContext.Provider><button type="button" className="text-button" onClick={()=>setOpened(null)}>Close media</button></div>:<button className={'profile-asset-cover'+(item.documentUrl?' is-document':'')} type="button" aria-label={'Experience '+item.title} disabled={!hasSource&&!item.artworkUrl} onClick={()=>open(item)}>{item.documentUrl&&(!item.artworkUrl||item.artworkUrl.startsWith('https://receiz.com/api/receiz/download?'))&&publicDocumentReaderUrl(item.documentUrl,item.assetId)?<ProofPdfPreview prepared={cardPreview(item,item.documentUrl)} eager={columns===1||index<2} url={publicDocumentReaderUrl(item.documentUrl,item.assetId)!} title={item.title}/>:item.artworkUrl?<PublicObjectArtwork item={item} artworkUrl={item.artworkUrl} thumbnail={columns===2}>{(url,onError,check)=><img ref={check} onError={onError} src={url??undefined} alt={item.title+' artwork'} loading={columns===1||index<2?'eager':'lazy'} decoding="async" referrerPolicy="no-referrer" crossOrigin={url?.includes('/api/proof-material/packages/')?'anonymous':undefined}/>}</PublicObjectArtwork>:<span className="profile-asset-cover-fallback"><Icon size={30} strokeWidth={1}/><span>{item.title}</span></span>}{hasSource&&<span className="profile-asset-experience">{item.mediaKind==='audio'||item.mediaKind==='video'?<Play size={17}/>:<BookOpen size={17}/>}</span>}</button>}
   <div className="profile-asset-caption"><a href={assetPagePath(item.id)} onClick={()=>retainPublicAsset(item)}>{item.title}</a><span>{marketContentLabel(item)}</span>
    {item.nativeAsset?.currency?<ProfileCurrencyValue item={item} active={active} open={priceId===item.id} onOpen={()=>setPriceId(item.id)} onClose={()=>setPriceId(null)}/>:<>
     <button className="profile-asset-price" aria-label={'View price history for '+item.title} onClick={()=>setPriceId(item.id)}>{formatPublicPrice(item.priceUsd)}</button>
     {item.changePct!==null&&<span className={item.changePct>=0?'positive':'negative'} title="Change over the past day, or since creation for a newer asset">{item.changePct>0?<ArrowUpRight size={13}/>:item.changePct<0?<ArrowDownRight size={13}/>:null}{item.changePct>0?'+':''}{percent.format(item.changePct)}%</span>}
    </>}
   </div>
  </article>;
 })}</div>{!shown.length&&<p className="profile-empty">{items.length?'No matching assets.':'Public assets appear here when published.'}</p>}<div ref={feed.tail} aria-hidden="true"/>{feed.remaining&&<button className="secondary-button profile-load-more" disabled={busy&&feed.count>=shown.length} onClick={feed.loadMore}>{<>More assets{busy&&feed.count>=shown.length&&<InlineOpening compact label="Preparing more assets"/>}</>}</button>}{preview?.artworkUrl&&active&&<PublicImageDialog item={preview} title={preview.title} url={preview.artworkUrl} onClose={()=>setPreview(null)}/ >}{priceItem&&!priceItem.nativeAsset?.currency&&<ProfileValuePeek item={priceItem} onClose={()=>setPriceId(null)} active={active}/>}</section>;
}
