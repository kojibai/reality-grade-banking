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
import {KaiKlok} from '../components/KaiKlok';
import {Market} from '../features/market/Market';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {ProfileAvatar} from '../components/ProfileAvatar';
import {readAccountAppearance,subscribeAccountAppearance} from '../receiz/account-appearance';
import {flushSync} from 'react-dom';
import {assetCategories,learningPages} from '../content/learning-pages.mjs';
import {usePublicMarket} from '../receiz/usePublicMarket';
import {assetPageId,assetPageSeed,retainedPublicAsset,retainAssetOwnerPortrait,selectPublicAsset} from '../receiz/public-asset-page';
import {retainPublicMomentManifest} from '../receiz/public-asset-manifest';
import {PublicAssetPage} from './PublicAssetPage';
import './explorer.css';
import {profilePageUsername,type PublicProfile} from '../receiz/public-profile';
import {PublicProfilePage} from './PublicProfilePage';
import '../styles/source-links.css';
/** Public browsing stays separate. An explicit trade opens the existing bank
 * account owner in place; rendering public assets never opens custody. */
type InitialPublicMarket={openingProfile?:PublicProfile;initialAsset?:PublicMarketItem;initialPath?:string;initialSource?:ReturnType<typeof usePublicMarket>;initialVisibleCount?:number;initialAsOfPulse?:number;initialHistory?:MarketHistorySnapshot};
function ExplorerContents({active=true,openingProfile,initialPath,initialSource,initialVisibleCount,initialAsOfPulse,initialHistory,initialAsset}:{active?:boolean}&InitialPublicMarket){
 const appearance=useSyncExternalStore(subscribeAccountAppearance,readAccountAppearance,()=>null);
 const [path,setPath]=useState(()=>initialPath??location.pathname);
 // Commit the destination before the public router restores scroll. Otherwise
 // browser scroll anchoring can follow the old catalog into the asset's footer.
 useEffect(()=>{const change=()=>flushSync(()=>setPath(location.pathname));addEventListener('popstate',change);addEventListener('receiz-bank:surface',change);return()=>{removeEventListener('popstate',change);removeEventListener('receiz-bank:surface',change);};},[]);
 const id=assetPageId(path),profile=profilePageUsername(path),collectionPath=(path.replace(/\/$/,'')+'/').replace(/^\/explorer\//,'/explore/'),collection=collectionPath==='/explore/'||collectionPath==='/market-cap/'||assetCategories.some(category=>category.path===collectionPath);
 const profilePages=useRef<string[]>([]),retainMarket=useRef(collection),returnPath=useRef('/explore/');if(profile&&!profilePages.current.includes(profile)){profilePages.current.push(profile);if(profilePages.current.length>4)profilePages.current.shift();}if(collection)retainMarket.current=true;if(!id)returnPath.current=path;
 const marketPath=useRef(id?'/explore/':collectionPath);if(collection)marketPath.current=collectionPath;
 const category=assetCategories.find(item=>item.path===marketPath.current),cap=collectionPath==='/market-cap/',guide=learningPages.find(page=>page.slug==='global-market-cap')!;
 const held=id?(initialAsset?.id===id?selectPublicAsset(initialAsset,retainedPublicAsset(id),false):assetPageSeed(id)):null;
 const readSource=usePublicMarket(active&&!profile,active,id,!!profile,!!openingProfile),source=initialSource??readSource;
 const refreshed=id?source.catalog?.items.find(item=>item.id===id):null,candidate=selectPublicAsset(held,refreshed,source.status==='live');
 const item=candidate?retainPublicMomentManifest(retainAssetOwnerPortrait(candidate,held),held??undefined):null;
 return <div className={"console public-explorer"+(profile?" is-profile":"")}><a className="explorer-skip" href="#explorer-main">Skip to explorer</a>{id&&<div className="bank-status-bar-surface" aria-hidden="true"/>}<header className="app-header"><a className="bank-home-mark" href="/" aria-label="Bankeiz home"><BankMark/></a>{!profile&&<KaiKlok active={active} initialPulse={initialAsOfPulse}/>}<div className="header-tools"><a href="/discover/" className="icon-button" aria-label="Discover people and their work" title="Discover"><Search size={20} strokeWidth={1.5}/></a><a className="avatar explorer-account" href={appearance?'/#account/profile':'/'} aria-label="Open your account"><ProfileAvatar src={appearance?.avatarUrl} name={appearance?.name??'ID'} fallback="ID" eager/></a></div></header><main className="main-panel" id="explorer-main">{!profile&&<nav className="public-market-nav" aria-label="Market navigation"><a href="/learn/">Learn</a>{(id||cap)&&<a href="/explore/">Explore</a>}{!cap&&<a href="/market-cap/">Global Market Cap</a>}<a href="/analytics/">Analytics</a><a href="/ledger/">Ledger</a></nav>}{profilePages.current.map(name=><div key={name} hidden={profile!==name}><PublicProfilePage username={name} source={source} active={active&&profile===name} initialProfile={name===openingProfile?.username&&source.status!=='live'?openingProfile:undefined}/></div>)} {id?(item?<PublicAssetPage key={item.id} item={item} returnPath={returnPath.current}/>:<section><h1>Asset</h1>{source.status==='live'&&source.catalog?.complete&&<p className="body-copy">This asset is not in the available public collection. Its original source remains authoritative.</p>}<a href="/explore/">Explore public assets</a></section>):null}{retainMarket.current&&<div hidden={!!id||!!profile}><Market active={active&&!id&&!profile} sourceActive={active&&!profile} source={source} initialVisibleCount={initialVisibleCount} initialHistory={initialHistory} mode="explorer" publicCategory={category} overviewOnly={marketPath.current==='/market-cap/'}/></div>} {cap&&<article className="public-cap-guide"><p className="page-subtitle">{guide.intro}</p>{guide.sections.map(([heading,copy])=><section key={heading}><h2>{heading}</h2><p>{copy}</p></section>)}<a className="source-link" href="/explore/" data-cap-explore><span>Explore the included assets</span><ArrowUpRight size={16} aria-hidden="true"/></a><a className="source-link" href="/learn/how-value-works/"><span>Inspect the exact valuation method</span><ArrowUpRight size={16} aria-hidden="true"/></a></article>}{profile||id?<ProfileFooter/>:<SiteFooter/>}</main></div>;
}

export function PublicExplorer({active=true,openingProfile,initialPath,initialSource,initialVisibleCount,initialAsOfPulse,initialHistory,initialAsset}:{active?:boolean}&InitialPublicMarket){
 const[path,setPath]=useState(()=>initialPath??location.pathname);useEffect(()=>{const change=()=>setPath(location.pathname);addEventListener('popstate',change);addEventListener('receiz-bank:surface',change);return()=>{removeEventListener('popstate',change);removeEventListener('receiz-bank:surface',change);};},[]);
 const token=certificatePageToken(path);return token?<PublicCertificateShell><Suspense fallback={<CertificateOpening/>}><CertificatePage key={token} token={token} active={active}/></Suspense></PublicCertificateShell>:<ExplorerContents active={active} openingProfile={openingProfile} initialPath={initialPath} initialSource={initialSource} initialVisibleCount={initialVisibleCount} initialAsOfPulse={initialAsOfPulse} initialHistory={initialHistory} initialAsset={initialAsset}/>;
}
