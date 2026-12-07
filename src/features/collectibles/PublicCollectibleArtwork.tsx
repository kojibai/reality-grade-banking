import type {PublicMarketItem} from '../../receiz/public-market';
import {useMemo} from 'react';
import {isBaseballCollectible} from '../../receiz/held-baseball-artwork';
import {usePublicObjectArtwork} from '../media/usePublicObjectArtwork';
import {readPublicCollectiblePresentation} from '../../receiz/public-collectible-presentation';
import './public-collectible-artwork.css';

/** Show baseball artwork from the verified PNG and reuse carried card fields. */
export function PublicCollectibleArtwork({item,eager=false}:{item:PublicMarketItem;eager?:boolean}){
 const baseball=isBaseballCollectible(item),artwork=usePublicObjectArtwork(item.artworkUrl,item),facts=useMemo(()=>new Map(readPublicCollectiblePresentation(item.collectiblePresentation,item.assetId,item.cardClaimHash)?.facts.map(fact=>[fact.label,fact.value])),[item.collectiblePresentation,item.assetId,item.cardClaimHash]);
 const rarity=facts.get('Rarity'),issue=facts.get('Issue'),rating=facts.get('Rating'),team=facts.get('Team code'),position=facts.get('Position');
 const stats=[['Projected score','proj'],['Live score','live'],['Recorded events','history']].filter(([key])=>facts.has(key));
 if(baseball&&artwork)return <div className="public-collectible-artwork"><img style={{display:'block',width:'100%',height:'100%',objectFit:'contain',borderRadius:10}} src={artwork} alt={item.title} loading={eager?'eager':'lazy'} decoding="async" draggable={false}/></div>;
 return <div className="public-collectible-artwork" data-rarity={rarity}>
  <div className="public-collectible-card-face">
   {(rating||team)&&<span className="public-collectible-card-top">{rating&&<b>{rating}</b>}{team&&<strong>{team}</strong>}</span>}
   <div className="public-collectible-portrait">{artwork&&<img src={artwork} alt={item.title} loading={eager?'eager':'lazy'} decoding="async" referrerPolicy="no-referrer" draggable={false}/>}</div>
   <div className="public-collectible-card-copy">{(issue||rarity)&&<span className="public-collectible-card-badges">{issue&&<small>{issue}</small>}{rarity&&<small>{rarity}</small>}</span>}
    <strong className="public-collectible-card-name">{item.title}</strong>{(position||team)&&<span className="public-collectible-card-meta">{[position,team].filter(Boolean).join(' · ')}</span>}
    {stats.length>0&&<span className="public-collectible-card-stats">{stats.map(([key,label])=><span key={key}><b>{facts.get(key)}</b><small>{label}</small></span>)}</span>}
   </div>
  </div>
 </div>;
}
