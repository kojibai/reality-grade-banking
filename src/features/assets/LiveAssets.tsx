import {SHOW_SPORTS_CARDS,displayedAssets} from '../../receiz/market-categories';
import {InlineOpening} from '../../components/InlineOpening';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, FileCheck2, Package, ShieldCheck } from 'lucide-react';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { HeldDeposit } from '../../receiz/deposit-source';
import type { UIAction } from '../../core/useBank';
import type { PublicMarketItem } from '../../receiz/public-market';
import {hasObservedAssetPublicationSignature,readAdmittedAssetSignatureHash} from '../../receiz/asset-publication-adoption';
import { PublicAssetDetail } from '../market/PublicAssetDetail';
import { PublicObjectRow } from '../market/PublicObjectRow';
import { AssetsRowArtwork } from './AssetsRowArtwork';
import {OriginalSigning} from './OriginalSigning';
import {ProofMedia} from '../media/ProofMedia';
import {HeldOriginalDelivery} from './HeldOriginalDelivery';
import { Sheet } from '../../components/Sheet';
import {Investments} from './Investments';
import {CurrencyAssets} from './CurrencyAssets';
import type {MarketPortfolio} from '../../receiz/market-portfolio';
import type {InvestmentHistory} from '../../receiz/market-projection/investment-history';
import { LiveOwnership } from './LiveOwnership';
import {useHeldOriginalPieces} from './useHeldOriginalPieces';
import { useHeldAssetSources } from './useHeldAssetSources';
import {formatUnits,formatMoney} from '../../core/money';
import { CustodyDelivery } from '../deposit/CustodyDelivery';
import {projectHeldCollectibles} from '../../receiz/collectibles';
import {CollectiblesIcon} from '../collectibles/CollectiblesIcon';
import '../collectibles/collection-entry.css';
const SendOriginal=lazy(()=>import('./SendOriginal').then(module=>({default:module.SendOriginal})));
const CollectionPanel=lazy(()=>import('../collectibles/CollectionPanel').then(module=>({default:module.CollectionPanel})));
function useOpenedAssetSignatureRetry(identity:OpenIdentity,active:boolean,digest:string|null,source?:HeldDeposit,originalUrl?:string|null){
 const held=useRef(source);held.current=source;
 const canInspect=source?.composerOriginal===true;
 useEffect(()=>{
  if(!active||!digest)return;
  if(originalUrl)identity.retryAssetSignatureOnOpen?.(digest,held.current,originalUrl);
  else identity.retryAssetSignatureOnOpen?.(digest,held.current);
 },[identity,active,digest,canInspect,originalUrl]);
}
const IssueCurrencyNote=lazy(()=>import('../notes/CurrencyNotes').then(module=>({default:module.IssueCurrencyNote})));

const ignoreAssetRefresh=()=>{};

export function LiveAssets({ identity, active, revision, showcase:allShowcase = [], showcaseBusy = false, investments, investmentHistory=null,marketItems=[],historyItems=marketItems,pulse=0,onOpen,onRefresh=ignoreAssetRefresh,accountUid=identity.walletReceivingAddress?.()??null,source }: { source?:ReturnType<typeof useHeldAssetSources>; identity: OpenIdentity; active: boolean; revision: number; showcase?: PublicMarketItem[]; showcaseBusy?: boolean; investments?:{data:MarketPortfolio|null;busy:boolean;error:boolean};investmentHistory?:InvestmentHistory|null;marketItems?:PublicMarketItem[];historyItems?:PublicMarketItem[];pulse?:number; accountUid?:string|null; onRefresh?:()=>void; onOpen: (action: UIAction) => void }) {
  const [selectedId,setSelectedId]=useState<string|null>(null),[shown, setShown] = useState(50);
  const showcase=useMemo(()=>displayedAssets(allShowcase),[allShowcase]);
  const [collectionOpen,setCollectionOpen]=useState(false);
  const heldPieces=useHeldOriginalPieces(identity,active);
  const [selectedPiece,setSelectedPiece]=useState<(typeof heldPieces)[number]|null>(null);
  const collectionMarket=SHOW_SPORTS_CARDS&&collectionOpen?marketItems:undefined,collectionUid=identity.knownWallet?.()?.wallet.userId;
  const collection=useMemo(()=>identity.localHistory&&identity.binding?projectHeldCollectibles(identity.localHistory,identity.binding,collectionMarket,collectionUid,SHOW_SPORTS_CARDS):null,[identity,collectionMarket,collectionUid]);
  const selected=useMemo(()=>selectedId?showcase.find(item=>item.id===selectedId)??null:null,[showcase,selectedId]),setSelected=(item:PublicMarketItem|null)=>setSelectedId(item?.id??null);
  const sentinel = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (!active || !sentinel.current || shown >= showcase.length || typeof IntersectionObserver === 'undefined') return; const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) setShown(count => Math.min(showcase.length, count + 50)); }, { rootMargin: '600px 0px' }); observer.observe(sentinel.current); return () => observer.disconnect(); }, [active, shown, showcase.length]);
  const heldSource = useHeldAssetSources(identity, active&&!source, revision);
  const { sources, error, busy } = source??heldSource;
  const {pending,proofs,heldByDigest,heldCount}=useMemo(()=>{
    const pending:HeldDeposit[]=[],proofs:HeldDeposit[]=[],heldByDigest=new Map<string,HeldDeposit>();
    let heldCount=0;
    for(const source of sources){
      if(source.kind==='intake')pending.push(source);
      if(source.kind==='proof'&&!source.nativeAsset?.currency)proofs.push(source);
      heldByDigest.set(source.digest,source);
      if(source.nativeAsset?.custody!=='connected-wallet'||source.nativeAsset.quantityMicro!=='0')heldCount++;
    }
    return {pending,proofs,heldByDigest,heldCount};
  },[sources]);
  const {showcaseByDigest,objectCount}=useMemo(()=>{
    const showcaseByDigest=new Map<PublicMarketItem['originalDigest'],PublicMarketItem>();
    let objectCount=heldCount;
    for(const item of showcase){
      showcaseByDigest.set(item.originalDigest,item);
      if(!item.originalDigest||!heldByDigest.has(item.originalDigest))objectCount++;
    }
    return {showcaseByDigest,objectCount};
  },[showcase,heldByDigest,heldCount]);
  let selectedDigest=selected?.originalDigest??null;
  if(selectedDigest&&selected?.hasPbiSignature){
    // A locally verified signature can already appear in this catalog while
    // its public append is still awaiting delivery. Reopen its exact receipt.
    const accountUid=identity.walletReceivingAddress?.(),identityDigest=identity.binding.artifactSha256;
    const heldSignature=accountUid?readAdmittedAssetSignatureHash(identityDigest,accountUid,selectedDigest):null;
    if(!accountUid||!heldSignature||heldSignature!==selected.pbiReceiptHash||hasObservedAssetPublicationSignature(identityDigest,accountUid,selectedDigest,heldSignature))selectedDigest=null;
  }
  useOpenedAssetSignatureRetry(identity,active,selectedDigest,selectedDigest?heldByDigest.get(selectedDigest):undefined,selectedDigest?selected?.originalUrl:null);
  return <section><h1>Your assets</h1><p className="page-subtitle">Hold it. Move ownership. Unlock value.</p><Investments identity={identity} portfolio={investments?.data??null} busy={investments?.busy} error={investments?.error} items={marketItems} historyItems={historyItems} history={investmentHistory} active={active} pulse={pulse} onTrade={(side,marketItemId)=>onOpen({kind:'market-trade',marketItemId,side})}/>
    <CurrencyAssets identity={identity} accountUid={accountUid} active={active} sources={sources} showcase={showcase}
      marketItems={marketItems} onOpen={onOpen} onRefresh={onRefresh}/>
    {collection&&collection.cards.length>0&&<button className="collection-entry" onClick={()=>setCollectionOpen(true)}><CollectiblesIcon size={22}/><strong>Collectibles</strong><small>{collection.cards.length.toLocaleString()}</small><ChevronRight size={16}/></button>}<div className="assets-summary"><ShieldCheck size={23} /><div><span>Your objects</span><strong>{objectCount.toLocaleString()} {objectCount === 1 ? 'object' : 'objects'}</strong></div></div>{pending.length > 0 && <section><div className="section-heading"><h2>Deposits</h2></div><div className="rows-surface">{pending.map(source => <button className="asset-row" key={source.digest} onClick={() => onOpen({ kind: 'pending', depositId: source.digest })}><span className="asset-mark"><Package size={23} /></span><span className="row-copy"><strong>{source.title}</strong><span>{source.delivery ? 'Awaiting verified receipt' : 'Awaiting custody instructions'}</span></span><ChevronRight size={19} /></button>)}</div></section>}
    {heldPieces.length>0&&<section aria-labelledby="held-original-pieces">
      <div className="section-heading"><h2 id="held-original-pieces">Original pieces</h2></div>
      <div className="rows-surface">{heldPieces.map(piece=><button key={piece.proofDigest} className="asset-row" onClick={()=>setSelectedPiece(piece)}>
        <span className="asset-mark"><FileCheck2 size={23}/></span><span className="row-copy"><strong>{piece.filename}</strong>
          <span>{piece.percentage} of Original · {piece.ownedBytes.toLocaleString()} bytes</span></span><ChevronRight size={18}/>
      </button>)}</div>
    </section>}
    {selectedPiece&&<Sheet active={active} title="Your Original pieces" onClose={()=>setSelectedPiece(null)}>
      <Suspense fallback={<InlineOpening label="Opening your Original"/>}><SendOriginal identity={identity} held={selectedPiece} onRefresh={()=>{}}/></Suspense>
    </Sheet>}
    <div className="section-heading"><h2>Held proof objects</h2><span className="muted result-count">{proofs.length} objects</span></div><div className="rows-surface">{proofs.map((source,index) => {const item=showcaseByDigest.get(source.digest);return <div className="original-unlock-row" key={source.digest}><button className="asset-row" onClick={() => onOpen({ kind: 'asset', assetId: source.nativeAsset?.assetId??source.digest })}>{item?<AssetsRowArtwork item={item} initiallyNear={index<8}/>:<span className="asset-mark"><FileCheck2 size={23} /></span>}<span className="row-copy"><strong>{source.title}</strong><span>{source.nativeAsset ? `${formatUnits(source.nativeAsset.quantityMicro)} ${source.nativeAsset.symbol} · verified position` : 'Original source · verified owner'}</span></span><ChevronRight size={18} /></button><OriginalSigning key={identity.binding.keyId+source.digest} identity={identity} source={source} item={item}/></div>;})}{!proofs.length && <div className="empty-state">{busy ? <InlineOpening label="Preparing your proof sources"/> : 'Your deposited proof objects will appear here.'}</div>}</div><div className="section-heading"><h2>Your showcase</h2><span className="muted result-count">{showcase.length.toLocaleString()} objects</span></div><div className="rows-surface market-rows">{showcase.slice(0, shown).map((item,index) => <div key={item.id} className="original-unlock-row"><PublicObjectRow item={item} onOpen={()=>setSelected(item)} artwork={<AssetsRowArtwork item={item} initiallyNear={index<8}/>}/><OriginalSigning key={identity.binding.keyId+item.id} identity={identity} source={item.originalDigest?heldByDigest.get(item.originalDigest):undefined} item={item}/></div>)}{!showcase.length && <div className="empty-state">{showcaseBusy ? <InlineOpening label="Preparing your public showcase"/> : 'Your public showcase objects will appear here.'}</div>}</div><div ref={sentinel} className="public-market-sentinel" aria-hidden="true" />{shown < showcase.length && typeof IntersectionObserver === 'undefined' && <button className="text-button" onClick={() => setShown(count => count + 50)}>Show more objects</button>}{selected && <Sheet active={active} title="Your showcase object" onClose={() => setSelected(null)}><PublicAssetDetail item={selected} heldAudio={selected.originalDigest?heldByDigest.get(selected.originalDigest):undefined} onTrade={(side, marketItemId) => onOpen({ kind: 'market-trade', marketItemId, side })} /></Sheet>}{collectionOpen&&collection&&<Suspense fallback={<Sheet active={active} title="Your collection" navigation="back" onClose={()=>setCollectionOpen(false)}><p role="status" className="small-copy muted"><InlineOpening label="Preparing your collection"/></p></Sheet>}><CollectionPanel active={active} collection={collection} onClose={()=>setCollectionOpen(false)}/></Suspense>}{error && <p className="error-message" role="status">{error}</p>}</section>;
}
export function LiveAssetDetail({ identity, digest, active = true, onRefresh = () => {}, marketItems = [], onTrade }: { identity: OpenIdentity; digest: string; active?: boolean; onRefresh?: () => void; marketItems?:readonly PublicMarketItem[]; onTrade?:(side:'buy'|'sell',marketItemId:string)=>void }) {
  const [action, setAction] = useState<'send' | 'sell' | 'buy' | 'redeem' | null>(null);
  const { sources, error, busy } = useHeldAssetSources(identity), source = sources.find(value => value.digest === digest || value.nativeAsset?.assetId===digest);
  useOpenedAssetSignatureRetry(identity,active,source?.kind==='proof'&&!source.nativeAsset?source.digest:null,source);
  const [saveError,setSaveError]=useState(''),savingOriginal=useRef<object|null>(null);
  const selection=useRef({identity,digest,source,open:true});
  selection.current={identity,digest,source,open:selection.current.open};
  useEffect(()=>{selection.current.open=true;return()=>{selection.current.open=false;};},[identity,digest]);
  const linked=source?.assetDefinition?.linkedProofDigest,linkedSource=linked?sources.find(value=>value.digest===linked):undefined;
  const mediaRevision=useRef({identity,source,linkedSource,version:0});
  if(mediaRevision.current.identity!==identity||mediaRevision.current.source!==source||mediaRevision.current.linkedSource!==linkedSource)mediaRevision.current={identity,source,linkedSource,version:mediaRevision.current.version+1};
  useEffect(()=>{setAction(null);setSaveError('');savingOriginal.current=null;},[identity,digest]);
  if (!source) return <div className="empty-state">{busy ? <InlineOpening label="Preparing your original proof"/> : error || 'This original source is not held by the open identity.'}</div>;
  const marketItem=source.kind==='proof'&&!source.nativeAsset?marketItems.find(item=>!item.nativeAsset&&item.originalDigest===source.digest):undefined;
  async function save(){
    if(savingOriginal.current)return;const attempt={},selected=source!;savingOriginal.current=attempt;setSaveError('');
    const isCurrent=()=>selection.current.open&&selection.current.identity===identity&&selection.current.digest===digest&&selection.current.source?.digest===selected.digest;
    const assertCurrent=()=>{if(!isCurrent())throw Error('ORIGINAL_FILE_SELECTION_CHANGED');};
    try{
      assertCurrent();
      // Composer custody holds its enclosing Source. Reuse its canonical native
      // Original reader; native positions and other proofs retain exact exports.
      const file=selected.kind==='proof'&&!selected.nativeAsset
        ?await(await import('../../receiz/created-asset-file')).createdAssetOriginalFile(identity,selected,assertCurrent)
        :new File([new Uint8Array(selected.bytes)],selected.filename);
      assertCurrent();const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(cause){if(isCurrent())setSaveError(cause instanceof Error?cause.message:'Your Original could not be saved. Its held proof is unchanged.');}
    finally{if(savingOriginal.current===attempt)savingOriginal.current=null;}
  }
  return <>{action&&<><button className="back-link" onClick={() => setAction(null)}>Back to asset</button><LiveOwnership identity={identity} marketItems={marketItems} mode={action} nativeAssetId={action==='buy'||action==='sell'?source.nativeAsset?.assetId:undefined} initialDigest={source.nativeAsset?.assetId??source.digest} onRefresh={onRefresh}/></>}<div key={mediaRevision.current.version} hidden={!!action} inert={!!action}><div className="asset-detail-heading"><span className="asset-mark">{source.kind === 'intake' ? <Package /> : <FileCheck2 />}</span><div><h1>{source.title}</h1><p>{source.kind === 'intake' ? 'Deposit request' : source.nativeAsset?.currency ? 'Verified currency position' : source.nativeAsset ? 'Verified asset position' : 'Original proof object'}</p></div></div><ProofMedia active={!action} autoOpen key={source.digest} title={source.title} source={{kind:"held",identity,bytes:source.bytes,filename:source.filename,digest:source.digest,related:sources}}/><div className="holding-panel"><span>Status</span><strong>{source.kind === 'intake' ? source.delivery ? 'Awaiting verified receipt' : 'Awaiting custody instructions' : 'Held on this device'}</strong><p>{source.kind === 'intake' ? 'Custody and transferable asset ownership begin with the verified custodian receipt.' : 'Its exact source is preserved. Spendable value and transfer rights follow verification of its source and ownership.'}</p></div><div className="detail-list">{source.nativeAsset && <><div><span>Your units</span><strong>{formatUnits(source.nativeAsset.quantityMicro)} {source.nativeAsset.symbol}</strong></div>{source.nativeAsset.lockedQuantityMicro!=='0'&&<div><span>Units committed to offers</span><strong>{formatUnits(source.nativeAsset.lockedQuantityMicro)}</strong></div>}{source.nativeAsset.currency?<div><span>Locked currency liquidity</span><strong>{formatMoney(source.nativeAsset.currency.liquidityReserveUsdCents)} Reserve · {formatUnits(source.nativeAsset.currency.liquiditySettlementPhiMicro)} Φ Settlement</strong></div>:<div><span>Total asset backing</span><strong>{source.nativeAsset.backingRail==='reserve'?formatMoney(source.nativeAsset.backingUsdCents):`${formatUnits(source.nativeAsset.backingPhiMicro)} Φ`}</strong></div>}</>}{source.intake && <div><span>Quantity</span><strong>{source.intake.quantity}</strong></div>}<div><span>Owner</span><strong>{identity.binding.artifactOwnerReceizId}</strong></div>{source.pulse && <div><span>☤KAI</span><strong>{source.pulse}</strong></div>}<div><span>Original digest</span><strong>{source.digest}</strong></div></div>{source.nativeAsset?.backingComponents&&<details className="transaction-proof-details"><summary>Backing details</summary><div className="detail-list">{source.nativeAsset.backingComponents.map(part=><div key={part.rail}><span>{part.rail==='reserve'?'Reserve':'Settlement'}</span><strong>{formatMoney(part.amountUsdCents)} at creation · {formatUnits(part.amountPhiMicro)} Φ</strong></div>)}</div></details>}{source.delivery && <CustodyDelivery instructions={source.delivery} />}{active&&source.kind==='proof'&&!source.nativeAsset&&<HeldOriginalDelivery key={identity.binding.artifactSha256+source.digest} identity={identity} source={source} onRefresh={onRefresh}/>}<button className="primary-button" onClick={()=>void save()}>Save original proof</button>{saveError&&<p className="error-message" role="alert">{saveError}</p>}{identity.originalPieces&&source.kind==='proof'&&!source.nativeAsset&&<button className="secondary-button" onClick={()=>setAction('send')}>Send Original</button>}{source.nativeAsset?.currency?<><div className="asset-actions"><button onClick={()=>setAction('buy')}>Buy currency</button><button disabled={source.nativeAsset.quantityMicro==='0'} onClick={()=>setAction('send')}>Send currency</button><button disabled={source.nativeAsset.quantityMicro==='0'} onClick={()=>setAction('sell')}>Sell to currency pool</button></div>{identity.currencyNotes&&source.nativeAsset.custody!=='connected-wallet'&&source.nativeAsset.quantityMicro!=='0'&&<details className="transaction-proof-details"><summary>Create currency note</summary><Suspense fallback={<InlineOpening label="Opening currency note"/>}><IssueCurrencyNote identity={identity} asset={source} onRefresh={onRefresh}/></Suspense></details>}</>:source.nativeAsset?.status==='active'?<><div className="asset-actions"><button disabled={source.nativeAsset.quantityMicro==='0'} onClick={() => setAction('send')}>Send ownership</button><button disabled={source.nativeAsset.quantityMicro==='0'} onClick={()=>setAction('sell')}>Sell a share</button><button onClick={()=>setAction('buy')}>Buy back ownership</button><button disabled={source.nativeAsset.lockedQuantityMicro!=='0'||source.nativeAsset.quantityMicro!==source.nativeAsset.supplyMicro} onClick={() => setAction('redeem')}>Redeem</button></div><p className="body-copy small-copy">Review your current units before approving. Redemption returns the asset’s existing backing with its funding history.</p></>:marketItem&&onTrade?<div className="asset-actions"><button onClick={()=>onTrade('buy',marketItem.id)}>Buy ownership</button><button onClick={()=>onTrade('sell',marketItem.id)}>Take cash</button></div>:null}</div></>;
}
