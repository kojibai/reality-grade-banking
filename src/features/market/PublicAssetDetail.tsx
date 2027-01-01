import {currencyPresets} from '../../receiz/currency-presets';
import {CurrencyMarketDetails} from './CurrencyMarketDetails';
import {publicOriginalCheckoutUrl} from '../../receiz/public-original-purchase';
import {OriginalPurchase} from './OriginalPurchase';
import {PublicDocumentFormatContext,PublicDocumentPulseContext} from '../../core/public-document-format';
import {profileUsernameLabel} from '../../receiz/account-name';
import {retainPublicAsset} from '../../receiz/public-asset-page';
import {lazy, Suspense, useContext,useEffect,useRef,useState,useSyncExternalStore,type CSSProperties} from 'react';
import { ExternalLink, FileCheck2 } from 'lucide-react';
import {PublicObjectArtwork} from './PublicObjectRow';
import {OpenInvestment} from '../assets/OpenInvestment';
import {formatMoney} from '../../core/money';
import {compatibleShareInventory,marketCapitalizationQuantity,shareCapitalizationUsdCents} from '../../receiz/market-share-inventory';
import {ShareInventory} from './ShareInventory';
import {PublicAssetChart} from './PublicAssetChart';
import {usePublicAssetPeriods} from '../../receiz/market-projection/usePublicAssetPeriods';
import { formatPublicPrice,publicAssetImagePreviewUrl,safeReceizArtworkUrl, type PublicMarketItem } from '../../receiz/public-market';
import {ProofMedia,PublicImageDialog,PublicCarriedTextReader} from '../media/ProofMedia';
import {ProofImageCanvas} from '../media/ProofImageCanvas';
import {ProofCaption} from '../media/ProofCaption';
import {MomentCard} from '../media/MomentCard';
import {fetchPublicCardDetails,type PublicCardDetails} from '../../receiz/public-card-details';
import {AssetPageLinks} from '../../components/AssetPageLinks';
import {AssetObject} from '../media/AssetObject';
import {AssetProofBack} from '../media/AssetProofBack';
import {marketContentLabel} from '../../receiz/market-categories';
import {profilePagePath,profileUsername,retainedPublicProfile,subscribePublicProfiles} from '../../receiz/public-profile';
import {AccountProfileLink} from '../../components/AccountProfileLink';
import {PublicOwnerAvatar} from '../../public-explorer/PublicOwnerAvatar';
import {PublicCollectibleArtwork} from '../collectibles/PublicCollectibleArtwork';
import {OriginalEngagementContext,useOriginalEngagement} from '../../receiz/usePublicEngagement';
import {admittedAssetPublicationItem,assetShareLaunchPending,subscribeAssetShareLaunch} from '../../receiz/asset-publication-adoption';
import {InlineOpening} from '../../components/InlineOpening';

const noShareLaunchSubscription=()=>()=>{};
const preparingBuyStyle:CSSProperties={
 display:'flex',alignItems:'center',justifyContent:'center',gap:3,paddingInline:6,opacity:1,
 background:'var(--bank-surface-subtle,#edf2f8)',color:'var(--bank-text-secondary,#596e88)',
 boxShadow:'inset 0 0 0 1px var(--bank-line-subtle,#dce5f1)',
};
import type {HeldDeposit} from '../../receiz/deposit-source';

export type CurrencyManagementContext={identity:import('../../receiz/native-identity').OpenIdentity;accountUid:string|null;onRefresh():void};
const CurrencySettings=lazy(()=>import('../assets/CurrencySettings').then(module=>({default:module.CurrencySettings})));
const CurrencyPlacement=lazy(()=>import('./CurrencyPlacement').then(module=>({default:module.CurrencyPlacement})));

export function PublicAssetDetail({ item, onTrade,readOnly=false,standalone=false,currencyManagement,onCurrencyGovernance,currencyHolding,heldAudio }: { item: PublicMarketItem;currencyManagement?:CurrencyManagementContext;currencyHolding?:import('react').ReactNode; onTrade?: (mode: 'buy' | 'sell', digest: string) => void;readOnly?:boolean;standalone?:boolean;onCurrencyGovernance?:(artwork:HTMLImageElement|null)=>void;heldAudio?:HeldDeposit }) {
  const [placementOpen,setPlacementOpen]=useState(false);
  const currencyArtwork=useRef<HTMLImageElement>(null);
  const mediaRoot=useRef<HTMLElement>(null);
  const engagement=useOriginalEngagement(item,!readOnly,'bankeiz_asset_detail',mediaRoot);
  const format=useContext(PublicDocumentFormatContext),firstFrame=useContext(PublicDocumentPulseContext)!==undefined;
  const owner=profileUsername(item.ownerUsername),profile=useSyncExternalStore(subscribePublicProfiles,()=>owner?retainedPublicProfile(owner):null,()=>null);
  // A selected local row may predate its owner's carried public metadata.
  // Reuse that same admission's current display without resolving it again.
  const canonicalOwnerUid=item.ownerIdentity?.userId,ownerUid=canonicalOwnerUid??item.admittedOwnerUserId,ownerProfile=!ownerUid||profile?.userId===ownerUid?profile:null;
  const carried=ownerUid?ownerProfile?.items.find(value=>value.id===item.id&&value.assetId===item.assetId&&value.originalDigest===item.originalDigest)??null:null;
  const admission=owner&&item.originalDigest?admittedAssetPublicationItem(item.originalDigest,owner,ownerUid):null;
  const local=admission?.id===item.id&&admission.assetId===item.assetId?admission:item.admittedOwnerUserId?carried:null;
  const ownerAvatar=canonicalOwnerUid&&item.ownerAvatarUrl!==undefined?item.ownerAvatarUrl
    :local&&ownerProfile?ownerProfile.avatarUrl:local?.ownerAvatarUrl?local.ownerAvatarUrl:item.ownerAvatarUrl===undefined?ownerProfile?.avatarUrl:item.ownerAvatarUrl;
  const verifyUrl=local?.verifyUrl&&(!item.verifyUrl||new URL(local.verifyUrl).searchParams.has('c'))?local.verifyUrl:item.verifyUrl;
  const readingUrl=local&&verifyUrl===local.verifyUrl?local.readingUrl:item.readingUrl;
  const [publicDetails,setPublicDetails]=useState<{source:string;details:PublicCardDetails}|null>(null);
  useEffect(()=>{if(item.category!=='sports'||!item.sourceUrl||item.sealedCopies?.length)return;const controller=new AbortController();void fetchPublicCardDetails(item,controller.signal).then(details=>{if(!controller.signal.aborted)setPublicDetails({source:item.sourceUrl!,details});}).catch(()=>{});return()=>controller.abort();},[item.category,item.assetId,item.sourceUrl,item.sealedCopies]);
  const currency=item.nativeAsset?.currency;
  const [settingsOpen,setSettingsOpen]=useState(false);
  const canOpenCurrencySettings=!!(currency?.issuerControls&&currencyManagement?.accountUid);
  const canReviewTrade=!!onTrade&&!item.id.startsWith('sports:');
  const canHavePendingLaunch=canReviewTrade&&!readOnly&&item.category==='proof'&&!item.nativeAsset&&!!item.admittedOwnerUserId;
  const preparingShares=useSyncExternalStore(canHavePendingLaunch?subscribeAssetShareLaunch:noShareLaunchSubscription,()=>canHavePendingLaunch&&assetShareLaunchPending(item),()=>false);
  const details=!item.sealedCopies?.length&&publicDetails?.source===item.sourceUrl?publicDetails.details:item;
  const multipleCopies=item.category==='sports'&&(item.circulationCount??1)>1;
  const periods=usePublicAssetPeriods(item,!currency),[metric,setMetric]=useState<'value'|'cap'>('value');
  const current=periods?.ALL.at(-1),price=current?Number(current.usdCents)/100:item.priceUsd;
  const inventory=compatibleShareInventory(item,item.shareInventory),quantity=inventory?marketCapitalizationQuantity(inventory):null,cap=quantity!==null&&price!==null&&Number.isSafeInteger(Math.round(price*100))?shareCapitalizationUsdCents(String(Math.round(price*100)),quantity):null,showCap=metric==='cap'&&!!inventory,headline=showCap?(cap===null?'—':formatMoney(cap)):formatPublicPrice(price);
  const [publicImageOpen,setPublicImageOpen]=useState(false),publicImage=publicAssetImagePreviewUrl(item);
  const terms=local?.originalOffer??item.originalOffer;
  const offer=terms?.locked&&item.mediaKind==='pdf'&&item.documentUrl&&item.originalOffer?.locked===false
    ?{...terms,locked:false}:terms;
  const checkout=offer?publicOriginalCheckoutUrl(item.sourceUrl,item.assetId):null;
  const purchase=offer&&checkout?<OriginalPurchase item={item} checkout={checkout} price={offer.amountCents} locked={offer.locked}/>:null;
  const heldAudioSource=item.mediaKind==='audio'&&item.playback&&heldAudio?.composerOriginal&&heldAudio.digest===item.originalDigest
    ? {kind:'held' as const,digest:heldAudio.digest,bytes:heldAudio.bytes,filename:heldAudio.filename} : null;
  const media=offer?.locked&&purchase?purchase:item.originalUrl&&item.originalDigest?<ProofMedia imageProof={item} carriedText={item.carriedText} publicBook={item.book} allowMediaDownload={item.mediaKind!=='epub'&&!(offer&&item.mediaKind==='pdf')} publicDocument={item.documentUrl?{url:item.documentUrl,assetId:item.assetId}:null} publicAudio={item.mediaKind==='audio'&&item.playback?{...item.playback,assetId:item.assetId}:null} publicVideo={item.mediaKind==='video'&&item.playback?{...item.playback,assetId:item.assetId,itemId:item.id}:null} artworkUrl={item.artworkUrl} publicImageUrl={publicImage} holdImageCover={standalone&&item.mediaKind==='image'} autoOpen={!!heldAudioSource||standalone&&!firstFrame} key={[item.originalDigest,item.originalUrl,readingUrl??verifyUrl].join(':')} title={item.title} source={heldAudioSource??{kind:"public",url:item.originalUrl,digest:item.originalDigest,...(verifyUrl?{postUrl:readingUrl??verifyUrl,hasLongForm:item.hasLongForm}:{})}}/>:publicImage?<section className="proof-media"><div className="proof-media-topline"><span>Image</span><span>Public image</span></div><div className="proof-object-stage has-depth"><div className="proof-object-face"><ProofImageCanvas url={publicImage} label={item.title} expanded={false} prioritize={standalone} onExpand={()=>setPublicImageOpen(true)}/></div></div></section>:null;
  const collectibleArtwork=item.category==='sports'?safeReceizArtworkUrl(item.artworkUrl):null;
  const creator=item.originalCreator,carriedCreatorUsername=profileUsernameLabel(creator?.username);
  // A thin legacy record may carry only an incomplete generated locator.
  // Keep its source facts, but never render an empty or unresolved creator row.
  const creatorUsername=/^receiz_[a-z0-9]{17}$/.test(carriedCreatorUsername)?'':carriedCreatorUsername;
  const creatorName=creator?.displayName?.trim()&&creator.displayName!==carriedCreatorUsername?creator.displayName.trim():!carriedCreatorUsername?creator?.userId?.trim():undefined;
  const object=<OriginalEngagementContext.Provider value={engagement}><AssetObject rootRef={mediaRoot} key={item.id} label={item.title} front={media??(collectibleArtwork?<PublicCollectibleArtwork item={item} eager/>:item.mediaKind==='moment'?<div className="public-collectible-moment"><MomentCard item={item}/></div>:<div className="public-collectible-face"><span>{marketContentLabel(item)}</span><h2>{item.title}</h2><p>{item.summary}</p><code>{item.assetId}</code><small>Public source presentation</small></div>)} renderBack={()=> <AssetProofBack item={item}/>}/></OriginalEngagementContext.Provider>;
  const carriedReading=!media&&item.mediaKind==='moment'&&item.carriedText&&<PublicCarriedTextReader key={item.id+':'+item.carriedText.sha256Hex} title={item.title} carriedText={item.carriedText}/>;
  const objectView=carriedReading?<>{object}{carriedReading}</>:object;
  const placementAction=!readOnly&&currency?.adaptiveSupply&&currencyManagement?.accountUid&&<details className="transaction-proof-details" onToggle={event=>setPlacementOpen(event.currentTarget.open)}>
      <summary>Book a placement</summary>
      {placementOpen&&<Suspense fallback={<p role="status">Opening placements…</p>}><CurrencyPlacement key={item.nativeAsset!.id}
        assetId={item.nativeAsset!.id} identity={currencyManagement.identity} symbol={currency.symbol} onRefresh={currencyManagement.onRefresh}/></Suspense>}
    </details>;
  const settingsAction=canOpenCurrencySettings&&currencyManagement?.accountUid&&<details className="transaction-proof-details" onToggle={event=>setSettingsOpen(event.currentTarget.open)}>
      <summary>{currencyManagement.accountUid===ownerUid?'Manage currency':'Currency governance'}</summary>
      {settingsOpen&&<Suspense fallback={<p role="status">Opening currency settings…</p>}><CurrencySettings
        identity={currencyManagement.identity} accountUid={currencyManagement.accountUid} assetId={item.nativeAsset!.id}
        onRefresh={currencyManagement.onRefresh} charterArtwork={currencyArtwork.current} /></Suspense>}
    </details>;
  const neuron=currency?.issueOnPurchase&&currency.symbol==='NEU';
  const tradeActions=!readOnly&&<div className="dual-actions"><button className="primary-button" style={preparingShares?preparingBuyStyle:undefined} disabled={!canReviewTrade||preparingShares} aria-busy={preparingShares||undefined} onClick={() => { retainPublicAsset(item);onTrade?.('buy', item.id); }}>{preparingShares?<><span>Shares are preparing</span><span aria-hidden="true"><InlineOpening compact/></span></>:currency?`Buy ${currency.symbol}`:'Buy ownership'}</button><button className="secondary-button" disabled={!canReviewTrade} onClick={() => { retainPublicAsset(item);onTrade?.('sell', item.id); }}>{currency?`Sell ${currency.symbol}`:'Take cash'}</button></div>;
  const currencyMarket=currency&&<CurrencyMarketDetails assetId={item.nativeAsset!.id} currency={currency} sealedAt={item.sealedAt}
    openLedger={!readOnly} discoverTraffic={currency.symbol==='SPT'&&currency.adaptiveSupply===true}/>;
  return <><div className="asset-detail-heading"><PublicObjectArtwork item={item} artworkUrl={item.artworkUrl} imageRef={currencyArtwork}/><div><h1>{item.title}</h1><p>{currency?`${currency.symbol} · ${currencyPresets[currency.preset ?? "currency"].label}`:standalone?'Source. Ownership. Continuity.':'Public source'}</p></div></div>
    {publicImageOpen&&publicImage&&<PublicImageDialog item={item} title={item.title} url={publicImage} onClose={()=>setPublicImageOpen(false)}/>}
    {standalone&&owner&&profileUsernameLabel(owner,profile?.receivingUsername??item.ownerReceivingUsername)&&<a className="asset-profile-byline" href={profilePagePath(profileUsernameLabel(owner,profile?.receivingUsername??item.ownerReceivingUsername))}><PublicOwnerAvatar item={admission?item:carried??item} src={ownerAvatar} name={item.ownerDisplayName??owner} eager/><span>Owner<span>@{profileUsernameLabel(owner,profile?.receivingUsername??item.ownerReceivingUsername)}</span></span><ExternalLink size={13}/></a>}
    {!standalone&&<AssetPageLinks item={item}/>}
    {standalone&&<div className="public-asset-media">{objectView}</div>}
    {neuron&&tradeActions}
    {currency ? (currencyHolding ? <>{currencyHolding}{settingsAction}{currencyMarket}</> : currencyMarket) : <>
    <div className="asset-price public-asset-price"><strong className="asset-price-amount" style={{fontSize:`min(35px, calc((100cqw - 92px) / ${Math.max(1,headline.length*.55)}))`}}>{headline}</strong><span>{showCap?'Market cap':'Market Value'}</span></div>
    {!periods&&item.changePct !== null && <div className={`price-change ${item.changePct >= 0 ? 'positive' : 'negative'}`}>{item.changePct > 0 ? '+' : ''}{item.changePct}%</div>}
    <PublicAssetChart periods={periods} fallback={item.chart} item={item} inventory={item.category==='sports'?undefined:inventory} metric={metric} onMetricChange={setMetric}/><ShareInventory item={item} priceUsd={price}/>
    </>}
    {!neuron&&tradeActions}
    {!currencyHolding&&placementAction}
    {!currencyHolding&&settingsAction}
    {!currency&&<OpenInvestment item={item}/>}
    {!readOnly&&<details className="transaction-proof-details asset-trade-terms"><summary>{currency?'Currency terms':'Ownership & payment'}</summary><p className="body-copy small-copy">{currency?currency.issueOnPurchase?'New units are issued on purchase. The signed review shows your exact cost or sale proceeds. Selling returns a share of the pool and retires those units.':currency.poolPricing?'Buy and sell quotes depend on the funds and units in the pool. Review the exact quote before trading.':currency.issuerControls?'The supply cap is fixed. The issuer or its ratified charter controls purchase terms. Review the current terms before buying.':'The purchase price and supply cap are fixed. Purchases use your available balance and fund the pool. Sell-back returns the units for a share of that pool.':'Inspect the Original for what is included and any use or delivery terms. Your approved trade records the ownership units bought or sold. A completed sale credits the seller’s proceeds to their account; the source and ownership history stay connected.'}</p></details>}
    {!standalone&&objectView}
    {purchase&&!offer?.locked&&purchase}
    <div className="asset-actions asset-source-links">{item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} strokeWidth={1.5} />Open public source</a>}{verifyUrl && <a href={verifyUrl} target="_blank" rel="noreferrer"><FileCheck2 size={15} strokeWidth={1.5} />Inspect proof</a>}</div>
    {item.summary&&<ProofCaption caption={item.summary}/>}
    {(creatorUsername||creatorName)&&<div className="detail-list"><div><span>Creator</span><strong>{creatorUsername?<AccountProfileLink username={creator!.username}>@{creatorUsername}</AccountProfileLink>:creatorName}</strong></div></div>}
    <div className="detail-list"><div><span>Owner</span><strong>{multipleCopies ? 'Varies by copy · open public source' : details.ownerUsername ? <AccountProfileLink username={details.ownerUsername} receivingUsername={details.ownerUsername===item.ownerUsername?item.ownerReceivingUsername:undefined}>@{profileUsernameLabel(details.ownerUsername,details.ownerUsername===item.ownerUsername?item.ownerReceivingUsername:undefined)}</AccountProfileLink> : details.ownerDisplayName ?? 'Not supplied by the public source'}</strong></div><div><span>Object</span><strong className="proof-coordinate">{item.assetId}</strong></div><div><span>Sealed</span><strong>{multipleCopies ? 'Varies by copy' : details.sealedAt ? new Date(details.sealedAt).toLocaleString(format?.locale,{timeZone:format?.timeZone}) : 'Not supplied'}</strong></div>{item.pulse && <div><span>☤KAI</span><strong>{item.pulse}</strong></div>}</div>
    {multipleCopies&&item.sealedCopies?.length&&<details className="market-copy-details"><summary>{item.sealedCopies.length.toLocaleString()} sealed copies · owners and times</summary>{item.sealedCopies.map(copy=><div className="detail-list" key={`${copy.collectibleId}:${copy.claimHash}`}><div><span>Owner</span><strong>{copy.ownerUsername?<AccountProfileLink username={copy.ownerUsername}>@{profileUsernameLabel(copy.ownerUsername)}</AccountProfileLink>:copy.ownerDisplayName??'Not supplied'}</strong></div><div><span>Sealed</span><strong>{new Date(copy.sealedAt).toLocaleString(format?.locale,{timeZone:format?.timeZone})}</strong></div><div><span>Copy</span><strong className="proof-coordinate">{copy.collectibleId}</strong></div></div>)}</details>}
    {!currency&&<p className="body-copy small-copy">{readOnly?'Values follow the public object’s pricing inputs. Open its original source to inspect the carried evidence.':'Explore public asset values here. Review the current quote, budget or quantity before approving a live Market trade.'}</p>}
    {currency?.issuerControls&&onCurrencyGovernance&&<button className="secondary-button" onClick={()=>onCurrencyGovernance(currencyArtwork.current)}>Currency governance</button>}
  </>;
}
