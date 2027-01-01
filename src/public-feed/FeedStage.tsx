import {usePublicObjectArtwork} from '../features/media/usePublicObjectArtwork';
import {profileUsernameLabel} from '../receiz/account-name';
import {useState} from 'react';
import {previewModule} from '../features/media/preview-module';
import {ArrowUpRight,Banknote,BookOpen,ChevronUp,Diamond,Eye,EyeOff,Image as ImageIcon,ListMusic,Search,Share2,UserRound,X} from 'lucide-react';
import {BankMark} from '../components/BankMark';
import {PublicOwnerAvatar} from '../public-explorer/PublicOwnerAvatar';
import {assetPagePath,retainPublicAsset} from '../receiz/public-asset-page';
import {profilePagePath} from '../receiz/public-profile';
import {publicReceizId} from '../receiz/public-receiz-id';
import {safeReceizArtworkUrl,type PublicMarketItem} from '../receiz/public-market';
import {publicAssetEmbed} from '../receiz/public-asset-embed';
import {feedKind,feedText} from './feed-items';
import {FeedAudio,FeedVideo} from './FeedPlayback';
import {cardPreview,DocumentCard} from '../features/media/CardPreview';
const useDocumentPreview=previewModule(()=>import('./FeedDocument'));
const labels={image:'Image',video:'Video',audio:'Music',book:'Book',document:'Document',essay:'Essay',moment:'Moment',collectible:'Collectible'};
function momentLines(item:PublicMarketItem){const text=feedText(item),preview=text.length>330?text.slice(0,290).replace(/\s+\S*$/,'')+'…':text,words=preview.split(/(\s+)/);return{preview,head:words.slice(0,-3).join(''),tail:words.slice(-3).join('')};}
export function FeedStage({item,current,playing,controls,muted,onMute,onToggle,onRead,onBuy,onPay,onShare,onBrowse,onClose,onDiscover,onViewAsset,onLyrics,first=false}:{item:PublicMarketItem;current:boolean;playing:boolean;controls:boolean;muted:boolean;onMute():void;onToggle():void;onRead():void;onBuy():void;onPay():void;onShare():void;onBrowse():void;onClose?():void;onDiscover?():void;onViewAsset?():void;onLyrics?():void;first?:boolean}){
 const kind=feedKind(item),paper=kind==='moment'||kind==='essay',knownImage=paper||kind==='document'&&(!item.documentUrl||item.artworkUrl===item.documentUrl||item.artworkUrl?.startsWith('https://receiz.com/api/receiz/download?'))?null:safeReceizArtworkUrl(item.artworkUrl),image=usePublicObjectArtwork(knownImage,item),[failed,setFailed]=useState<string>(),hasCover=knownImage&&image!==null&&(!image||image!==failed),text=paper?momentLines(item):null,owner=item.ownerDisplayName??item.ownerUsername??'',canPay=!!item.ownerUsername&&!!publicReceizId(item.ownerUsername),canBuy=item.category==='proof'&&item.hasPbiSignature===true,stream=publicAssetEmbed(item),activeMedia=playing&&!!stream;
 const prepared=kind==='document'&&!hasCover?cardPreview(item,item.documentUrl):null;
 const documentActive=!hasCover&&!prepared&&kind==='document'&&current&&playing;
 const Document=useDocumentPreview(documentActive);
 const action=kind==='book'?'Read book':kind==='document'?'Open document':kind==='essay'||item.hasLongForm?'Read essay':kind==='image'?'View image':'Open Original';
 return <article className={`feed-stage ${paper?'is-paper':'is-cinema'}`} data-feed-item={item.id} data-feed-kind={kind} aria-label={`${labels[kind]}: ${item.title}`} aria-hidden={!current} inert={!current} onClick={event=>{if(!(event.target instanceof Element))return;const dialog=event.target.closest('dialog');if(event.target.closest('a,button,input')||dialog&&event.currentTarget.contains(dialog)||window.getSelection()?.isCollapsed===false)return;onToggle();}}>
  {hasCover&&kind!=='video'&&<div className="feed-atmosphere" style={{backgroundImage:image?`url(${JSON.stringify(image).slice(1,-1)})`:undefined}} aria-hidden="true"/>}
  <div className="feed-work">{prepared?<DocumentCard item={item} src={prepared} eager={current}/>:documentActive?(Document?<Document item={item}/>:<div className="feed-document-paper"><h2>{item.title}</h2></div>):text?<div className={`feed-moment ${text.preview.length<55?'is-short':text.preview.length<160?'is-medium':'is-long'}`}><span className="feed-moment-label">This happened</span><blockquote>{text.head}<em>{text.tail}</em></blockquote></div>:hasCover?<img onError={()=>setFailed(image??undefined)} className={`feed-artwork ${kind==='book'?'is-book':''} ${kind==='video'?'is-video-poster':''}`} src={image??undefined} alt={item.title} draggable={false} loading="eager" fetchPriority={current?'high':'low'} decoding={current?'sync':'async'} referrerPolicy="no-referrer" crossOrigin={image?.includes('/api/proof-material/packages/')?'anonymous':undefined}/>:<div className="feed-moment is-medium"><span className="feed-moment-label">{labels[kind]}</span><blockquote>{item.title}</blockquote>{item.summary&&item.summary!==item.title&&<p>{item.summary.slice(0,240)}</p>}</div>}</div>
  {activeMedia&&kind==='video'&&<FeedVideo item={item} controls={controls} muted={muted} onMute={onMute}/>}
  {current&&stream&&kind==='audio'&&<FeedAudio item={item} controls={controls}/>}
  <div className="feed-shade" hidden={paper||!controls}/>
  <header className="feed-header" hidden={!controls}>{!onClose&&<a className="feed-bank" href="/" aria-label="Bankeiz home"><BankMark/></a>}<button className="feed-for-you" onClick={onBrowse} aria-label="Browse feed">For you<span/></button></header>
  {onClose&&<button className="feed-icon feed-close" aria-label="Close feed" title="Close feed" onClick={onClose}><X/></button>}
  <a className="feed-icon feed-discover" href="/discover/" aria-label="Search and discover" title="Discover" onClick={event=>{if(onDiscover){event.preventDefault();onDiscover();}}}><Search/></a>
  <button className="feed-icon feed-visibility" aria-label={controls?'Hide controls':'Show controls'} title={controls?'Hide controls':'Show controls'} onClick={onToggle}>{controls?<EyeOff/>:<Eye/>}</button>
  <nav className="feed-actions" aria-label="Object actions" hidden={!controls}>{profileUsernameLabel(item.ownerUsername,item.ownerReceivingUsername)&&<a className="feed-icon" href={profilePagePath(profileUsernameLabel(item.ownerUsername,item.ownerReceivingUsername))} aria-label={`View ${owner}’s profile`} title={owner}><UserRound/></a>}{canPay&&<button className="feed-icon" aria-label={`Send money to ${owner}`} title={`Send money to ${owner}`} onClick={onPay}><Banknote/></button>}{canBuy&&<button className="feed-icon" aria-label="Buy ownership" title="Buy ownership" onClick={onBuy}><Diamond/></button>}{kind==='audio'&&item.hasLongForm&&onLyrics&&<button className="feed-icon" aria-label="Read lyrics" title="Lyrics" onClick={onLyrics}><ListMusic/></button>}<a className="feed-icon" href={assetPagePath(item.id)} aria-label="View asset" title="View asset" onClick={event=>{retainPublicAsset(item);if(onViewAsset){event.preventDefault();event.stopPropagation();onViewAsset();}}}><ArrowUpRight/></a><button className="feed-icon" aria-label="Share asset" title="Share asset" onClick={onShare}><Share2/></button></nav>
  <div className="feed-caption" hidden={!controls}><div className="feed-byline">{profileUsernameLabel(item.ownerUsername,item.ownerReceivingUsername)?<a href={profilePagePath(profileUsernameLabel(item.ownerUsername,item.ownerReceivingUsername))}><PublicOwnerAvatar item={item} name={owner} eager={current}/><span>{owner}</span></a>:owner?<span>{owner}</span>:null}</div>{!paper&&<h1 title={item.title}>{item.title}</h1>}<span className="feed-kind">{labels[kind]}</span>{!(kind==='video'&&stream)&&!(kind==='audio'&&stream)&&<button className="feed-open" onClick={onRead}>{kind==='image'&&!item.hasLongForm?<ImageIcon/>:<BookOpen/>}<span>{action}</span><ArrowUpRight size={14}/></button>}</div>
  {first&&controls&&kind!=='video'&&<span className="feed-swipe-hint"><ChevronUp/>Swipe to discover</span>}
 </article>;
}
