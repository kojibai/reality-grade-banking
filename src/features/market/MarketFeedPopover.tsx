import { feedback } from '../../core/interaction-feedback';
import {PublicObjectArtwork} from './PublicObjectRow';
import {useEffect,useState} from 'react';
import {X} from 'lucide-react';
import {Sheet} from '../../components/Sheet';
import {InlineOpening} from '../../components/InlineOpening';
import {feedSequenceItems,orderFeedItems} from '../../public-feed/feed-items';
import type {PublicMarketItem} from '../../receiz/public-market';
import './market-feed.css';

/** Presentation over the held Market. Its existing account still executes actions. */
export function MarketFeedPopover({items,active,paused=false,onClose,onAsset,onBuy,onPay,onMore,hasMore=false,continuationKey,moreBusy=false,selectedItemId,onDiscover,initialFilter,musicContinuation}:{items:readonly PublicMarketItem[];musicContinuation?:()=>Promise<readonly PublicMarketItem[]>;initialFilter?:'audio';selectedItemId?:string;onDiscover?():void;active:boolean;paused?:boolean;onClose():void;onAsset?(item:PublicMarketItem):void;onBuy?(item:PublicMarketItem):void;onPay?(item:PublicMarketItem):void;onMore?():void;hasMore?:boolean;continuationKey?:string;moreBusy?:boolean}){
 const [Feed,setFeed]=useState<typeof import('../../public-feed/PublicFeed').PublicFeed>();
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  if(Feed||!active)return;
  let live=true;
  setFailed(false);
  void import('../../public-feed/PublicFeed').then(module=>{
   if(live)setFeed(()=>module.PublicFeed);
  },()=>{if(live)setFailed(true);});
  return ()=>{live=false;};
 },[Feed,active]);
 const [seed]=useState(()=>{const rows=orderFeedItems(feedSequenceItems(items,selectedItemId)),selected=rows.find(item=>item.id===selectedItemId);return selected?[selected,...rows.filter(item=>item!==selected)]:rows;}),first=seed[0];
 return <Sheet title="Feed" active={active} className="market-feed-popover" onClose={onClose}>{!Feed?<div className="market-feed-opening"><button aria-label="Close feed" onClick={()=>{feedback('close');onClose();}}><X size={21}/></button>{failed?<p>Feed unavailable. Close and reopen to retry.</p>:first?.artworkUrl?<PublicObjectArtwork item={first} artworkUrl={first.artworkUrl}>{url=><img src={url??undefined} alt={first.title}/>}</PublicObjectArtwork>:first?<blockquote>{first.summary||first.title}</blockquote>:<InlineOpening compact label="Preparing feed"/>}</div>:<Feed seed={seed} musicContinuation={musicContinuation} initialFilter={initialFilter} selectedItemId={selectedItemId} active={active&&!paused} discover={false} onClose={()=>{feedback('close');onClose();}} onDiscover={onDiscover} onViewAsset={onAsset} onBuy={onBuy} onPay={onPay} discoveries={items} onMore={onMore} hasMore={hasMore} continuationKey={continuationKey} moreBusy={moreBusy}/>}</Sheet>;
}
