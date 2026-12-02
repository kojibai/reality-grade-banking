import {lazy,Suspense,useState} from 'react';
import {ArrowUpRight,ChevronRight,LockKeyhole} from 'lucide-react';
import {InlineOpening} from '../../components/InlineOpening';
import {Sheet} from '../../components/Sheet';
import {profileUsernameLabel} from '../../receiz/account-name';
import {publicOriginalSourceSeller} from '../../receiz/public-original-purchase';
import type {PublicMarketItem} from '../../receiz/public-market';
import {safeImportedSourceUrl} from '../../receiz/imported-source-url';
import {publicDocumentReaderUrl} from '../../receiz/public-document';
import {usePublicObjectArtwork} from '../media/usePublicObjectArtwork';
import './original-purchase.css';

const loadPurchaseCheckout=()=>import('./OriginalPurchaseCheckout');
const PurchaseCheckout=lazy(loadPurchaseCheckout);
const preloadPurchaseCheckout=()=>{void loadPurchaseCheckout().catch(()=>{});};

export function OriginalPurchase({item,checkout,price,locked}:{item:PublicMarketItem;checkout:string;price:number;locked:boolean}){
 const amount=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(price/100);
 const artwork=usePublicObjectArtwork(locked?item.artworkUrl:null,locked?item:undefined);
 const excerpt=locked&&['epub','pdf'].includes(item.mediaKind??'')?item.proofManifestSource?.attachments.find(file=>file.id==='collection-excerpt'):null;
 const excerptUrl=safeImportedSourceUrl(excerpt?.src,'media');
 const readExcerpt=excerptUrl&&publicDocumentReaderUrl(excerptUrl,item.assetId);
 const preview=locked&&item.playback;
 const action=locked?'Unlock Original':'Purchase Original';
 const [openCheckout,setOpenCheckout]=useState<string|null>(null);
 const seller=publicOriginalSourceSeller(item.sourceUrl,item.assetId);
 const opening=<><div className="original-checkout-price"><span>Original price</span><strong>{amount}</strong></div>
  <p className="original-checkout-status"><InlineOpening compact label="Opening secure checkout"/>Opening secure checkout…</p></>;
 return <><section className={locked?'asset-original-purchase is-locked':'asset-original-purchase'} aria-label="Original purchase">
  {preview&&<div className="asset-original-preview"><span>{item.mediaKind==='audio'?'Audio preview':'Video preview'}</span>{item.mediaKind==='audio'
   ?<audio aria-label={item.title+' audio preview'} src={preview.url} controls preload="none"/>
   :<video aria-label={item.title+' video preview'} src={preview.url} poster={artwork??undefined} controls playsInline preload="none"/>}</div>}
  {readExcerpt&&<a className="asset-original-excerpt" href={readExcerpt} target="_blank" rel="noreferrer">Read the preview <ArrowUpRight size={14}/></a>}
  <button type="button" className="asset-original-checkout" aria-haspopup="dialog" onPointerEnter={preloadPurchaseCheckout} onFocus={preloadPurchaseCheckout} onClick={()=>setOpenCheckout(checkout)}>
   {locked&&artwork&&!preview&&<img src={artwork} alt="" loading="lazy" decoding="async"/>}
   <span className="asset-original-purchase-action">
    <LockKeyhole size={17} strokeWidth={1.6}/>
    <span><strong>{action}</strong><small>{locked?'Full content with purchase':'Collect the verifiable file'}</small></span>
    <span className="asset-original-price">{amount}</span><ChevronRight size={16} strokeWidth={1.6}/>
   </span>
  </button>
 </section>
 {openCheckout===checkout&&<Sheet title={action} className="original-checkout-sheet" onClose={()=>setOpenCheckout(null)}>
  <header className="original-checkout-heading"><h3>{item.title}</h3>{seller&&<p>From @{profileUsernameLabel(seller)}</p>}</header>
  <Suspense fallback={opening}>
   <PurchaseCheckout checkout={checkout} displayPriceCents={price} opening={opening}/>
  </Suspense>
 </Sheet>}</>;
}
