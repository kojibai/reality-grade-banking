import type {CurrencyActivityTarget} from '../ledger/CurrencyActivityDetail';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {ChevronRight,ArrowUpRight,Plus,Minus} from 'lucide-react';
import {Sheet} from '../../components/Sheet';
import {CurrencyMark} from '../../components/CurrencyMark';
import {feedback} from '../../core/interaction-feedback';
import {formatMoney,formatCurrencyUnits} from '../../core/money';
import type {OpenIdentity} from '../../receiz/native-identity';
import type {PublicMarketItem} from '../../receiz/public-market';
import type {PublicCurrencyTerms} from '../../receiz/native-asset-public-binding';
import {currencyActions,currencyPrice,type CurrencyRow} from './currency-rows';
import {shareCapitalizationUsdCents} from '../../receiz/market-share-inventory';
import {AssetsRowArtwork} from './AssetsRowArtwork';
import {NeuronGlyph} from '../messages/NeuronGlyph';
import {NeuronHoldings} from '../messages/NeuronHoldings';
import {movement} from '../messages/useNeuronBalance';
import type {CurrencySnapshot} from '../../receiz/currency-observations';
import {useCurrencyPortfolio} from '../messages/useCurrencyPortfolio';
import {LiveOwnership} from './LiveOwnership';
import {CurrencySend,type CurrencySendSource} from './CurrencySend';
import './currency-sheet.css';

type Choice={id:string;title:string;symbol:string;listing?:PublicMarketItem;row?:CurrencyRow;neuron?:boolean};
type Review={choice:Choice;terms:PublicCurrencyTerms;side:'buy'|'sell'|'send';source?:CurrencySendSource};
function Mark({choice}:{choice:Choice}){
 return choice.neuron?<span className="asset-mark"><NeuronGlyph/></span>:choice.listing?
   <AssetsRowArtwork item={choice.listing} initiallyNear={false}/>:<CurrencyMark symbol={choice.symbol}/>;
}

export function CurrencySheet({identity,active,items,onClose,onRefresh,activityRef}:{
 activityRef?:(node:CurrencyActivityTarget|null)=>void;
 identity:OpenIdentity;active:boolean;items:readonly PublicMarketItem[];onClose():void;onRefresh():void;
}){
 const [tab,setTab]=useState('Holdings');
 const market=tab==='Market',activity=tab==='Activity';
 const [query,search]=useState('');
 const [selected,select]=useState<string>();
 const [review,open]=useState<Review>();
 const portfolio=useCurrencyPortfolio(identity,items,active&&!activity,active,active&&!activity&&!review,market);
 const {balance,others,id,held,value,offline}=portfolio;
 const {session,view,position,personal,displayed,walletUnits,showWalletOnly}=balance;
 useEffect(()=>{
   if(!active||offline)return;
   void identity.refreshHeldCurrencyPositions?.().catch(()=>{ /* Keep settled positions. */ });
 },[identity,active,offline]);
 const attachActivity=useCallback((node:HTMLDivElement|null)=>{
   activityRef?.(node?{node,receipts:balance.receipts,sources:view.sources}:null);
 },[activityRef,balance.receipts,view.sources]);
 const holdings=useMemo(()=>{
   const entries=new Map<string,Choice>();
   if(held)entries.set(id,{id,title:'Neurons',symbol:'NEU',neuron:true});
   for(const row of others)entries.set(row.id,{id:row.id,title:row.title,symbol:row.symbol,listing:row.listing,row});
   return entries;
 },[held,id,others]);
 const entries=useMemo(()=>{
   if(!market)return holdings;
   const available=new Map<string,Choice>();
   for(const listing of items){
     const asset=listing.nativeAsset;
     if(!asset?.currency||available.has(asset.id)||listing.id.startsWith('sports:'))continue;
     const owned=holdings.get(asset.id);
     if(owned&&owned.symbol!==asset.currency.symbol)continue;
     available.set(asset.id,{id:asset.id,title:listing.title,symbol:asset.currency.symbol,
       ...owned,listing,neuron:asset.id===id&&asset.currency.symbol==='NEU'});
   }
   return available;
 },[market,items,holdings,id]);
 const choices=useMemo(()=>{
   const term=query.trim().toLowerCase();
   return [...entries.values()].filter(c=>!term||[c.title,c.symbol,c.listing?.ownerIdentity?.username].some(t=>t?.toLowerCase().includes(term)));
 },[query,entries]);
 const detail=selected?entries.get(selected):!market&&entries.size===1?choices[0]:undefined;
 const choice=review?.choice??detail;
 const owned=choice&&holdings.get(choice.id);
 const {sendable,tradeTerms}=currencyActions(owned?.row);
 const neuron=choice?.neuron;
 const source=neuron?position?.id===choice?.id?position.source:null:sendable;
 const eligible=neuron&&id===choice?.id&&!showWalletOnly&&portfolio.live.at(-1)?.pool?.paused!==true?personal:0n;
 const terms=choice?.listing?.nativeAsset?.currency??(neuron?{
   symbol:'NEU',supplyMicro:position?.supplyMicro??'0',priceUsdCentsPerUnit:'1',preset:'currency' as const,issueOnPurchase:true as const,issuerControls:true as const
 }:tradeTerms);
 const canMove=!!owned&&(!!source||eligible>0n);
 function start(side:Review['side']){
   if(!choice||!terms||side!=='buy'&&!canMove)return;
   feedback('open');
   open({side,choice,terms,source:source??undefined});
 }
 const back=()=>open(undefined);
 const close=()=>{if(review)back();else if(selected)select(undefined);else onClose();};
 const amount=(entry:Choice)=>entry.neuron?displayed.toLocaleString():formatCurrencyUnits(entry.row!.balance!.quantity);
 const price=(entry:Choice)=>{
   if(entry.neuron)return value?.unitPrice;
   const quote=currencyPrice(entry.row??entry);
   return quote?formatMoney(quote):undefined;
 };
 const worth=(entry:Choice)=>{
   if(entry.neuron)return value?formatMoney(String(value.cents)):'—';
   const quote=currencyPrice(entry.row??entry);
   return quote&&entry.row?.balance?formatMoney(shareCapitalizationUsdCents(quote,entry.row.balance.quantity)):'—';
 };
 const detailPrice=detail&&price(detail);
 const last=owned&&(balance.receipts as CurrencySnapshot).observations?.get(owned.id)?.at(-1);
 const cost=neuron?balance.basis:owned?.row?.displayBasis!=null?BigInt(owned.row.displayBasis):last&&owned?.row?.balance&&last.kai===owned.row.balance.kai
   &&last.quantity===BigInt(owned.row.balance.quantity)?last.basis:null;
 const walletCost=neuron?balance.walletBasis:null;
 const recorded=neuron?balance.observations?.at(-1):last;
 const confirmedCost=cost??walletCost;
 const lastCost=recorded?.quantity&&recorded.basis!=null?recorded.basis:null;
 const unit=owned?.row&&currencyPrice(owned.row);
 const marked=neuron?value?.cents:unit&&owned?.row?.balance?
   BigInt(shareCapitalizationUsdCents(unit,owned.row.balance.quantity)):undefined;
 const gain=cost&&cost>0n&&marked!==undefined?movement(cost,marked):null;
 const title=review?({buy:'Buy',sell:'Sell',send:'Send'}[review.side]+' '+review.choice.symbol):'Currencies';

 return <Sheet active={active} title={title} navigation={review||selected?'back':'close'} onClose={close} className="currency-sheet">
   {!review&&<div className="currency-tabs" role="group" aria-label="Currencies">
     {(activityRef?['Holdings','Market','Activity']:['Holdings','Market']).map(label=><button key={label} type="button" aria-pressed={tab===label}
       onClick={()=>{setTab(label);select(undefined);search('');}}>{label}</button>)}
   </div>}
   {activity?<div ref={attachActivity}/>:review?review.side==='send'?
     <CurrencySend key={review.choice.id} identity={identity} selected={review.source??{neuronId:review.choice.id,title:review.choice.title}}
       holding={source} prepaidUnits={eligible} listing={review.choice.listing} onBack={back} sheetNavigation onRefresh={onRefresh}
       onPrepaid={session.refreshAfterSettlement}/>:
     <LiveOwnership key={review.choice.id+review.side} identity={identity} heldView={view} mode={review.side}
       initialDigest={review.choice.listing?.nativeAsset?.headSourceSha256??review.choice.id} nativeAssetId={review.choice.id}
       publicCurrency={review.terms} assetName={review.choice.title} onRefresh={onRefresh}
       neuronBalance={neuron&&review.side==='sell'?{held:id===review.choice.id?walletUnits:0n,personal:eligible}:undefined} onPrepaid={session.refreshAfterSettlement}/>:
    detail?<section className="currency-detail">
      <div className="currency-name"><Mark choice={detail}/><strong>{detail.title}</strong><span>{detail.symbol}</span></div>
      {owned&&<><strong className="currency-size">{amount(owned)} {detail.symbol}</strong>
        <div className="currency-worth"><strong>{worth(owned)}</strong>
          {gain?<span className={gain.color}>{gain.label} · {gain.amount} unrealized</span>:
           neuron&&value?.priceMove&&<span className={value.priceMove.color}>{value.priceMove.label} price change</span>}
        </div></>}
      {detailPrice&&<small>{neuron&&value?.prefix}{detailPrice} per {detail.symbol}{neuron&&owned?' · Estimated value':''}</small>}
      {owned&&<div className="currency-cost">
        <span>{cost!=null?'Cost basis':walletCost!=null?'Wallet cost basis':lastCost!=null?'Last recorded cost basis':'Cost basis'}</span>
        <strong>{confirmedCost!=null||lastCost!=null?formatMoney(String(confirmedCost??lastCost)):'No purchase cost recorded'}</strong>
      </div>}
      <div className="currency-actions">
       <button type="button" className="primary-button" disabled={!terms||neuron&&portfolio.live.at(-1)?.pool?.paused} onClick={()=>start('buy')}><Plus size={16}/>Buy</button>
       {owned&&<><button type="button" className="secondary-button" disabled={!canMove} onClick={()=>start('sell')}><Minus size={16}/>Sell</button>
        <button type="button" className="secondary-button" disabled={!canMove} onClick={()=>start('send')}><ArrowUpRight size={16}/>Send</button></>}
      </div>
      {neuron&&owned&&walletUnits>0n&&<NeuronHoldings balance={balance} prices={portfolio.prices} head={portfolio.series.at(-1)} mark={value?.mark}/>}

    </section>:<>
     {(market||entries.size>6)&&<input className="currency-search" type="search" aria-label="Search currencies" placeholder="Search currencies" value={query} onChange={e=>search(e.target.value)}/>}
     <div className="rows-surface">
       {choices.map(entry=><button type="button" className="asset-row" key={entry.id} onClick={()=>{feedback('open');select(entry.id);}}>
         <Mark choice={entry}/><span className="row-copy"><strong>{entry.title}</strong>
           <span>{holdings.has(entry.id)?amount(entry)+' ':''}{entry.symbol}</span></span>
         <span className="currency-quote">{market?price(entry):worth(entry)}</span><ChevronRight size={16}/>
       </button>)}
     </div>
     {!choices.length&&<p className="empty-state">{query?'No matching currencies.':market?'No currencies available.':'No currencies held.'}</p>}
    </>}
 </Sheet>;
}
