import {displayAsset} from '../receiz/market-categories';
import type {PublicMarketItem} from '../receiz/public-market';
import type {MarketHistorySnapshot} from '../receiz/market-projection/history';
import {PublicCertificateShell,CertificateOpening} from '../features/certificates/PublicCertificateShell';
import {certificatePageToken} from '../receiz/share-certificates';
import {lazy,Suspense} from 'react';
const CertificatePage=lazy(()=>import('../features/certificates/PublicCertificatePage').then(m=>({default:m.PublicCertificateContent})));
import {SiteFooter} from '../components/SiteFooter';
import {ProfileFooter} from './ProfileFooter';
import {ArrowUpRight,Search} from 'lucide-react';
import {BankMark} from '../components/BankMark';
import {PublicNavigation} from '../components/PublicNavigation';
import {KaiKlok} from '../components/KaiKlok';
import {Market} from '../features/market/Market';
import {useLayoutEffect,useRef,useSyncExternalStore} from 'react';
import {ProfileAvatar} from '../components/ProfileAvatar';
import {readAccountAppearance,subscribeAccountAppearance} from '../receiz/account-appearance';
import {usePublicRuntimePath} from '../core/public-runtime';
import {assetCategories,learningPages} from '../content/learning-pages.mjs';
import {usePublicMarket} from '../receiz/usePublicMarket';
import {assetPageId,assetPageSeed,retainedPublicAsset,retainAssetOwnerPortrait,selectPublicAsset,publicAssetUnavailable} from '../receiz/public-asset-page';
import {retainPublicMomentManifest} from '../receiz/public-asset-manifest';
import {PublicAssetPage} from './PublicAssetPage';
import './explorer.css';
import {profilePageUsername,type PublicProfile} from '../receiz/public-profile';
import {PublicProfilePage} from './PublicProfilePage';
import '../styles/source-links.css';
/** Public browsing stays separate. An explicit trade opens the existing bank
 * account owner in place; rendering public assets never opens custody. */
type InitialPublicMarket={openingProfile?:PublicProfile;initialAsset?:PublicMarketItem;unavailableAssetId?:string;initialPath?:string;mountedBeforeNavigationFrom?:string;initialSource?:ReturnType<typeof usePublicMarket>;initialVisibleCount?:number;initialAsOfPulse?:number;initialHistory?:MarketHistorySnapshot};
function ExplorerContents({active=true,path,openingProfile,initialSource,initialVisibleCount,initialAsOfPulse,initialHistory,initialAsset,unavailableAssetId}:{active?:boolean;path:string}&InitialPublicMarket){
 const appearance=useSyncExternalStore(subscribeAccountAppearance,readAccountAppearance,()=>null);
 const id=assetPageId(path),profile=profilePageUsername(path),collectionPath=(path.replace(/\/$/,'')+'/').replace(/^\/explorer\//,'/explore/'),collection=collectionPath==='/explore/'||collectionPath==='/market-cap/'||assetCategories.some(category=>category.path===collectionPath);
 const profilePages=useRef<string[]>([]),retainMarket=useRef(collection),returnPath=useRef('/explore/');if(profile&&!profilePages.current.includes(profile)){profilePages.current.push(profile);if(profilePages.current.length>4)profilePages.current.shift();}if(collection)retainMarket.current=true;if(!id)returnPath.current=path;
 const marketPath=useRef(id?'/explore/':collectionPath);if(collection)marketPath.current=collectionPath;
 const category=assetCategories.find(item=>item.path===marketPath.current),cap=collectionPath==='/market-cap/',guide=learningPages.find(page=>page.slug==='global-market-cap')!;
 const held=id?(initialAsset?.id===id?selectPublicAsset(initialAsset,retainedPublicAsset(id),false):assetPageSeed(id)):null;
 const standaloneProof=held?.category==='proof'&&!retainMarket.current;
 const readSource=usePublicMarket(active&&!profile,active,id,!!profile,!!openingProfile,standaloneProof),source=initialSource??readSource;
 const refreshed=id?source.catalog?.items.find(item=>item.id===id):null;
 // A retained Original survives failed or partial reads. Only a later
 // complete selection that previously included this exact Original can
 // withdraw its public presentation. Quote status is independent.
 const selection=source.catalog?.complete?source.catalog.selection:undefined;
 const displayed=useRef<{id:string;digest:string;provider:string;sequence:string}|null>(null);
 useLayoutEffect(()=>{
  if(!selection||refreshed?.category!=='proof'||!refreshed.originalDigest)return;
  displayed.current={id:refreshed.id,digest:refreshed.originalDigest,...selection};
 },[selection,refreshed?.id,refreshed?.category,refreshed?.originalDigest]);
 const prior=displayed.current;
 const withdrawn=!!(prior&&selection&&!refreshed&&prior.id===id&&(!held||held.originalDigest===prior.digest)
  &&prior.provider===selection.provider&&prior.sequence<selection.sequence);
 const candidate=withdrawn?null:selectPublicAsset(held,refreshed,source.status==='live');
 const item=candidate&&displayAsset(candidate)?retainPublicMomentManifest(retainAssetOwnerPortrait(candidate,held),held??undefined):null;
 const unavailable=!!id&&(withdrawn||id===unavailableAssetId||source.status==='live'&&source.catalog?.complete);
 return <div className={"console public-explorer"+(profile?" is-profile":"")}><a className="explorer-skip" href="#explorer-main">Skip to explorer</a>{id&&<div className="bank-status-bar-surface" aria-hidden="true"/>}<header className="app-header"><a className="bank-home-mark" href="/" aria-label="Bankeiz home"><BankMark/></a>{!profile&&<KaiKlok active={active} initialPulse={initialAsOfPulse}/>}<div className="header-tools">{profile&&<a href="/discover/" className="icon-button" aria-label="Discover people and their work" title="Discover"><Search size={20} strokeWidth={1.5}/></a>}<a className="avatar explorer-account" href={appearance?'/#account/profile':'/'} aria-label="Open your account"><ProfileAvatar src={appearance?.avatarUrl} name={appearance?.name??'ID'} fallback="ID" eager/></a></div></header><main className="main-panel" id="explorer-main">{!profile&&<PublicNavigation className="public-market-nav" current={id||cap?undefined:'/explore/'} omitCurrent>{!id&&!cap&&<a href="/market-cap/">Global Market Cap</a>}</PublicNavigation>}{profilePages.current.map(name=><div key={name} hidden={profile!==name}><PublicProfilePage username={name} source={source} active={active&&profile===name} initialProfile={name===openingProfile?.username&&source.status!=='live'?openingProfile:undefined} openingValuationPulse={initialSource?.pulse}/></div>)} {id?(item?<PublicAssetPage key={item.id} item={item} returnPath={returnPath.current}/>:<section className="public-asset-unavailable" aria-labelledby="public-asset-unavailable-title"><h1 id="public-asset-unavailable-title">{unavailable?publicAssetUnavailable.title:'Asset'}</h1>{unavailable&&<p>{publicAssetUnavailable.body}</p>}<a href="/explore/">{publicAssetUnavailable.link}</a></section>):null}{retainMarket.current&&<div hidden={!!id||!!profile}><Market active={active&&!id&&!profile} sourceActive={active&&!profile} source={source} initialVisibleCount={initialVisibleCount} initialHistory={initialHistory} mode="explorer" publicCategory={category} overviewOnly={marketPath.current==='/market-cap/'}/></div>} {cap&&<article className="public-cap-guide"><p className="page-subtitle">{guide.intro}</p>{guide.sections.map(([heading,copy])=><section key={heading}><h2>{heading}</h2><p>{copy}</p></section>)}<a className="source-link" href="/explore/" data-cap-explore><span>Explore the included assets</span><ArrowUpRight size={16} aria-hidden="true"/></a><a className="source-link" href="/learn/how-value-works/"><span>Inspect the exact valuation method</span><ArrowUpRight size={16} aria-hidden="true"/></a></article>}{profile||id?<ProfileFooter/>:<SiteFooter/>}</main></div>;
}

export function PublicExplorer({active=true,openingProfile,initialPath,mountedBeforeNavigationFrom,initialSource,initialVisibleCount,initialAsOfPulse,initialHistory,initialAsset,unavailableAssetId}:{active?:boolean}&InitialPublicMarket){
 const path=usePublicRuntimePath(initialPath,mountedBeforeNavigationFrom);
 const token=certificatePageToken(path);return token?<PublicCertificateShell><Suspense fallback={<CertificateOpening/>}><CertificatePage key={token} token={token} active={active}/></Suspense></PublicCertificateShell>:<ExplorerContents active={active} path={path} openingProfile={openingProfile} initialSource={initialSource} initialVisibleCount={initialVisibleCount} initialAsOfPulse={initialAsOfPulse} initialHistory={initialHistory} initialAsset={initialAsset} unavailableAssetId={unavailableAssetId}/>;
}
