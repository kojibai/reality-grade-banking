import {publicCatalogAtPulse} from '../../receiz/market-projection/catalog-prices';
import { feedback } from '../../core/interaction-feedback';
import {pushRouteEntry} from '../../core/route-history';
import {CollectionPages} from '../../components/CollectionPages';
import {publicOriginalEngagement,trackPublicEngagement} from '../../receiz/public-engagement';
import type {MarketHistorySnapshot} from '../../receiz/market-projection/history';
import {PublicDocumentCapabilitiesContext} from '../../core/public-document-format';
import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Plus, Search, RefreshCw,GalleryVerticalEnd } from 'lucide-react';
import {flushSync} from 'react-dom';
import { BankContext, type UIAction } from '../../core/useBank';
import {useScrollReveal} from '../../core/useScrollReveal';
import { Sheet } from '../../components/Sheet';
import { usePublicMarket } from '../../receiz/usePublicMarket';
import { type PublicMarketItem } from '../../receiz/public-market';
import {PublicObjectRow} from './PublicObjectRow';
import {AssetsRowArtwork} from '../assets/AssetsRowArtwork';
import { MarketOverview } from './MarketOverview';
import { PublicAssetDetail, type CurrencyManagementContext } from './PublicAssetDetail';
import {DISPLAY_CONTENT_FILTERS,hiddenSportsId,displayedAssets,matchesMarketContent,type MarketContentFilter} from '../../receiz/market-categories';
import {beginPublicAssetTrade} from '../../receiz/public-asset-trade';
import {PublicAssetTradeHost} from '../../public-explorer/PublicAssetTradeHost';
import './market.css';
import {MarketFeedPopover as MarketFeed} from './MarketFeedPopover';


function selectedObject(prefix:string): string | null { try { const id=location.hash.startsWith(prefix)?decodeURIComponent(location.hash.slice(prefix.length)):null;return id&&hiddenSportsId(id)?null:id; } catch { return null; } }
const MarketCollectionRow=memo(function MarketCollectionRow({item,firstFrame,active,onOpen}:{item:PublicMarketItem;firstFrame:boolean;active:boolean;onOpen:(item:PublicMarketItem)=>void}){
 return <PublicObjectRow item={item} onOpen={onOpen} trackImpression={active} artwork={<AssetsRowArtwork item={item} initiallyNear={firstFrame}/>}/>;
});
type MarketProps = { restoringY?:number;currencyManagement?:CurrencyManagementContext; initialVisibleCount?:number; initialHistory?:MarketHistorySnapshot; overview?:ReactNode; mode?:'market'|'explorer';active?: boolean; onAction?: (action: UIAction) => void; source?: ReturnType<typeof usePublicMarket>;publicCategory?:{label:string;description:string};overviewOnly?:boolean;sourceActive?:boolean };
export function Market(props: MarketProps) { return props.source ? <MarketView {...props} source={props.source} /> : <ConnectedMarket {...props} />; }
function ConnectedMarket(props: MarketProps) { const source = usePublicMarket(props.active); return <MarketView {...props} source={source} />; }
function MarketView({ restoringY,initialVisibleCount, initialHistory, mode='market',active = true, sourceActive=active, onAction, source,publicCategory,overviewOnly=false,overview,currencyManagement }: MarketProps & { source: ReturnType<typeof usePublicMarket> }) {
  const explorer=mode==='explorer',prefix=explorer?'#object/':'#market/public/';
  const initialCapabilities=useContext(PublicDocumentCapabilitiesContext),intersectionObserver=initialCapabilities?.intersectionObserver??typeof IntersectionObserver!=='undefined';
  const scrollTools=useScrollReveal(active&&!overviewOnly,'.market-explorer-tools .search-field',undefined,false,restoringY);
  const bank = useContext(BankContext); const open = onAction ?? bank?.open ?? (() => {}); const { catalog, historyCatalog, status, quoteStatus, error, refresh } = source;
  const [feedOpen,setFeedOpen]=useState(false),feedMounted=useRef(false);
  useEffect(()=>{if(!active)setFeedOpen(false);},[active]);
  const [query, setQuery] = useState(''), [filter, setFilter] = useState<MarketContentFilter>((publicCategory?.label as MarketContentFilter)??'All'), [shown, setShown] = useState(initialVisibleCount??50), [selectedId, setSelectedId] = useState(()=>selectedObject(prefix));
  useEffect(()=>{if(explorer){setFilter((publicCategory?.label as MarketContentFilter)??'All');setQuery('');}},[explorer,publicCategory?.label]);
  const normalizedQuery=query.trim().toLocaleLowerCase();
  const heldItems=catalog?.items;
  const items=useMemo(()=>heldItems&&!overviewOnly?displayedAssets(heldItems):undefined,[heldItems,overviewOnly]);
  const assets = useMemo(() => {
    if(!items)return [];
    if(filter==='All'&&!normalizedQuery)return items;
    // Match the public owner directly, including films without a separate PBI signature.
    if(/^@[a-z0-9_]{3,24}$/.test(normalizedQuery)){
      const username=normalizedQuery.slice(1);
      return items.filter(asset=>asset.ownerUsername===username&&matchesMarketContent(asset,filter));
    }
    return items.filter(asset => matchesMarketContent(asset,filter)&&(!normalizedQuery || asset.ownerUsername===normalizedQuery || `${asset.title} ${asset.summary} ${asset.assetId}`.toLocaleLowerCase().includes(normalizedQuery)));
  }, [items, normalizedQuery, filter]);
  // The saved HTML and its matching first React render use the same
  // deterministic price for the visible window. Keep the unpriced catalog
  // as the comparison basis when the live reader takes over.
  const openingRows=useMemo(()=>{
    if(!initialCapabilities||!catalog||!source.pulse||!assets.length||!explorer||overviewOnly)return null;
    const windowItems=assets.slice(0,shown);
    return publicCatalogAtPulse({...catalog,items:windowItems},null,source.pulse).items;
  },[initialCapabilities,catalog,source.pulse,assets,shown,explorer,overviewOnly]);
  const selected = useMemo(()=>selectedId?items?.find(item=>item.id===selectedId):undefined,[items,selectedId]);
  const loadMore = useRef<HTMLDivElement | null>(null), collection = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!active || shown >= assets.length || !loadMore.current || typeof IntersectionObserver === 'undefined') return;
    let alive = true;
    const observer = new IntersectionObserver(entries => {
      if (alive && entries.some(entry => entry.isIntersecting)) setShown(count => Math.min(assets.length, count + 50));
    }, { rootMargin: '600px 0px' });
    observer.observe(loadMore.current); return () => { alive = false; observer.disconnect(); };
  }, [active, assets.length, shown]);
  const localPricing=useMemo(()=>items?.some(item=>item.localValuationPulse!==undefined),[items]);
  const sourceLabel = !catalog ? status === 'loading' ? 'Connecting to the public Market…' : 'Public Market unavailable' : localPricing ? `Live valuation${status!=='live'?' · retained collection':''}` : status !== 'live' ? 'Public Market · cached collection' : quoteStatus === 'loading' ? 'Public Market · updating quotes' : quoteStatus === 'stale' ? 'Public Market · cached quotes' : 'Live public Market';
  // Finish closing a retained asset sheet before the public router restores
  // the feed scroll; its document unlock must not overwrite that position.
  useEffect(() => { const back = () => {if(explorer ? /^\/(?:explor(?:e|er)(?:\/[a-z]+)?|market-cap)\/?$/.test(location.pathname) : location.pathname==='/')flushSync(()=>setSelectedId(selectedObject(prefix)));}; addEventListener('popstate', back);addEventListener('receiz-bank:surface',back); return () => {removeEventListener('popstate', back);removeEventListener('receiz-bank:surface',back);}; }, [prefix,explorer]);
  const initialFilter=useRef(true);
  useEffect(() => { if(initialFilter.current){initialFilter.current=false;return;}setShown(50); }, [query, filter]);
  const localSelection=useRef<string|null>(null);
  const view = useCallback((item: PublicMarketItem) => {
    trackPublicEngagement(publicOriginalEngagement(item),'original_open','bankeiz_market_collection');
    const recorded=pushRouteEntry({ ...history.state, panel:'market', publicObjectId:item.id },prefix+encodeURIComponent(item.id));
    localSelection.current=recorded?null:item.id;
    setSelectedId(item.id);
  },[prefix]);
  const close = () => {
    if(localSelection.current===selectedId){
      localSelection.current=null;
      setSelectedId(null);
    }else if(history.state?.publicObjectId)history.back();
    else{
      history.replaceState({panel:'market',sheet:null},'',explorer?location.pathname+location.search:'#market');
      setSelectedId(null);
    }
  };
  const countLabel=assets.length.toLocaleString()+(assets.length===1?' asset':' assets');
  const controls=!overviewOnly&&<>
    <label className="search-field"><Search size={19} /><input placeholder={explorer?'Search objects or @username':'Search assets or @username'} value={query} onChange={event => setQuery(event.target.value)} aria-label={explorer?'Search proof objects':'Search assets or currencies'} /></label>
    <div className="filters" role="group" aria-label="Asset categories">{DISPLAY_CONTENT_FILTERS.map(label => explorer?<a key={label} className={filter===label?'active':''} aria-current={filter===label?'page':undefined} href={label==='All'?'/explore/':`/explore/${label.toLowerCase()}/`}>{label}</a>:<button key={label} className={filter === label ? 'active' : ''} aria-pressed={filter === label} onClick={() => setFilter(label)}>{label}</button>)}</div></>;
  return <section><h1>{overviewOnly?'Global Market Cap':publicCategory?.label??(explorer?'Explore proof objects':'Market')}</h1><p className="page-subtitle">{overviewOnly?'The public valuation universe. Connected to its sources.':publicCategory?.description??(explorer?'Sealed moments. Public value. Connected history.':'Put your value to work.')}</p>
    {!overviewOnly?<div className={'market-explorer-tools'+(scrollTools.away?' is-away':'')} onFocusCapture={scrollTools.reveal}>{controls}</div>:controls}
    <div className="market-source-status"><span role="status">{normalizedQuery&&catalog?countLabel+' · ':''}{sourceLabel}</span><button className="icon-button" onClick={() => void refresh()} aria-label="Refresh public Market"><RefreshCw size={15} /></button></div>
    {error && <p className="body-copy small-copy market-error" role="status">{error}{localPricing?' Retained pricing inputs continue at the live Kai pulse.':catalog?' Your last public collection remains available.':''}</p>}
    <div className={overviewOnly||publicCategory?'market-layout market-single':'market-layout'}><div>{!publicCategory&&(overview??<MarketOverview marketPulse={source.pulse} initialHistory={initialHistory} catalog={catalog} historyCatalog={historyCatalog} active={active} sourceActive={sourceActive} onExplore={() => overviewOnly?document.querySelector<HTMLAnchorElement>('[data-cap-explore]')?.click():collection.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />)}
    {!explorer&&<div className="market-actions"><button className="primary-button navy-button" onClick={() => open({ kind: 'currency' })}><Plus size={19} />Create an asset</button></div>}</div>
    {!overviewOnly&&<section id="market-explore" ref={collection}><div className="section-heading"><h2>{explorer?'Public collection':'Explore'}</h2><div className="market-collection-tools"><a className="market-feed-entry" href="/discover/" aria-label="Discover people and their work" title="Discover"><Search size={18} strokeWidth={1.5}/></a><span className="muted result-count">{countLabel}</span>{<button className="market-feed-entry" title="Open feed" aria-label="Open feed" disabled={!catalog} onClick={()=>{feedback('tap');feedMounted.current=true;setFeedOpen(true);}}><GalleryVerticalEnd size={18} strokeWidth={1.5}/></button>}</div></div><div className="market-rows"><CollectionPages items={assets} count={shown} active={active} selected={selectedId??undefined} render={(asset,index)=><MarketCollectionRow key={asset.id} item={openingRows?.[index]??asset} firstFrame={index<6} active={active} onOpen={view}/>}/>{!assets.length && <div className="empty-state">{catalog ? 'No matching public assets. Try another search.' : status === 'loading' ? 'Loading public proof objects…' : 'The public collection is temporarily unavailable.'}</div>}</div><div ref={loadMore} className="public-market-sentinel" aria-hidden="true" />{assets.length > shown && !intersectionObserver && <button className="text-button public-market-more" onClick={() => setShown(count => count + 50)}>Show more assets</button>}</section>}</div>
    {feedMounted.current&&items&&<MarketFeed items={items} active={active&&feedOpen} paused={!!selectedId} onClose={()=>setFeedOpen(false)} onAsset={view} onBuy={item=>{if(explorer)beginPublicAssetTrade({itemId:item.id,side:'buy',title:item.title});else open({kind:'market-trade',marketItemId:item.id,side:'buy'});}} onPay={explorer?undefined:item=>{if(item.ownerUsername){open({kind:'send',paymentRequest:{recipient:item.ownerUsername}});}}}/>}
    {active && selectedId && <Sheet title="Public asset" onClose={close}>{selected ? <PublicAssetDetail key={selected.id} item={selected} currencyManagement={currencyManagement} onTrade={(side, marketItemId) => {if(explorer)beginPublicAssetTrade({itemId:marketItemId,side,title:selected.title});else open({kind:'market-trade',marketItemId,side});}} /> : <p className="body-copy">{catalog ? 'This object is no longer in the public collection.' : 'Loading the public source…'}</p>}</Sheet>}
    {active&&explorer&&<PublicAssetTradeHost/>}
  </section>;
}
