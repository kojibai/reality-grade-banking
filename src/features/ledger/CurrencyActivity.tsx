import {ledgerValueForRecord} from '../../receiz/ledger-value';
import {memo,useEffect,useMemo,useRef,useState} from 'react';
import {CurrencyActivityDetail,type CurrencyActivityTarget} from './CurrencyActivityDetail';
import {ArrowUpRight,ChevronDown} from 'lucide-react';
import {formatMoney,formatCurrencyUnits} from '../../core/money';
import {feedback} from '../../core/interaction-feedback';
import {neuronAssetId} from '../../receiz/public-asset-page';
import {ledgerRecordTitle,type LedgerPaymentGroup} from '../../receiz/ledger-payment-records';
import {ledgerRecordedTime} from '../../receiz/ledger-inspection';
import {readPublicCurrencyActivity} from '../../receiz/currency-ledger-view';
import type {usePrivateHistory} from '../../receiz/usePrivateHistory';
import {LedgerCurrencyArtwork} from './LedgerCurrency';
import {NeuronGlyph} from '../messages/NeuronGlyph';
import {LedgerPages} from './LedgerPages';

const filters=['All','Bought','Sold','Sent','Received'] as const;
function describe({record}:LedgerPaymentGroup){
 const currency=readPublicCurrencyActivity(record.details?.currency);
 const topUp=record.source==='wallet'&&record.details?.ledgerEntryKind==='ai_credit_purchase';
 const purchase=topUp?record.details?.neuronPurchase:null;
 const credits=purchase&&typeof purchase==='object'&&!Array.isArray(purchase)?purchase.credits:null;
 const symbol=topUp?'NEU':currency?.symbol;
 const id=topUp?neuronAssetId:currency?.assetId;
 const flow=record.authority==='account-source-projection'&&!record.accountFlowConflict?record.accountFlow:undefined;
 const transfer=record.kind==='asset.send-ownership'||/transfer/.test(record.kind);
 const title=currency?.neuronEvent==='usage'?'Used for replies':currency?.neuronEvent==='plan'?'Moved to Wallet':
   currency?.neuronEvent==='pool'&&!transfer?'Pool update':topUp||record.kind==='asset.buy-currency'?'Bought':
   record.kind==='asset.sell-currency'?'Sold':transfer&&flow==='out'?'Sent':transfer&&flow==='in'?'Received':ledgerRecordTitle(record);
 const quantity=currency?.quantityMicro??(typeof credits==='string'&&/^\d+$/.test(credits)?credits+'000000':null);
 const cents=currency&&record.kind==='asset.send-ownership'?ledgerValueForRecord(record).amountUsdCents:currency?.tradeUsdCents??(!transfer?record.amountUsdCents:null);
 return {id,symbol,title,quantity,cents,currency};
}

// The existing private Ledger owns the merge, grouping, pagination and receipt.
// Keep a lightweight list in the sheet and hand the original row back by ID.
export function describeCurrencyGroups(groups:LedgerPaymentGroup[]){
   const labels=new Map<string,string>();
   const rows=new Map<LedgerPaymentGroup,ReturnType<typeof describe>>();
   for(const group of groups){
     const data=describe(group);
     if(data.id&&data.symbol)labels.set(data.id,data.symbol);
     rows.set(group,data);
   }
   const counts=new Map<string,number>();
   for(const label of labels.values())counts.set(label,(counts.get(label)??0)+1);
   return {labels,rows,counts};
}
// The expander owns selection and the current receipt target. A sibling
// opening or closing does not change this row's date, units or amount.
const ActivitySummary=memo(function ActivitySummary({group,row,dates}:{
 group:LedgerPaymentGroup;row:ReturnType<typeof describe>;dates:Intl.DateTimeFormat;
}){
 const {symbol,id,quantity,title,cents}=row;
 const when=ledgerRecordedTime(group.record);
 const at=when?Date.parse(when):NaN;
 return <>
   {row.currency?<LedgerCurrencyArtwork currency={row.currency}/>:id===neuronAssetId?<span className="asset-mark"><NeuronGlyph/></span>:null}
   <span className="row-copy"><strong>{title}{symbol?' '+symbol:''}</strong>
     <span>{Number.isFinite(at)?dates.format(at):'Date unavailable'}</span></span>
   <span className="currency-quote">{quantity&&symbol&&<strong>{formatCurrencyUnits(quantity)} {symbol}</strong>}
     {cents!=null&&<span>{formatMoney(cents)}</span>}</span><ChevronDown size={15}/>
 </>;
});

export function CurrencyActivity({groups,history,onLedger,target,summary}:{
 summary:ReturnType<typeof describeCurrencyGroups>;
 target:CurrencyActivityTarget;
 groups:LedgerPaymentGroup[];history?:ReturnType<typeof usePrivateHistory>;onLedger(id?:string):void;
}){
 const [currency,setCurrency]=useState('');
 const [direction,setDirection]=useState<typeof filters[number]>('All');
 const [shown,show]=useState(20);
 const [expanded,expand]=useState<string|null>(null);
 const {labels,rows,counts}=summary;
 const [dates]=useState(()=>new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}));
 const matches=useMemo(()=>!currency&&direction==='All'?groups:groups.filter(group=>{
   const row=rows.get(group)!;
   return (!currency||row.id===currency)&&(direction==='All'||row.title===direction);
 }),[groups,rows,direction,currency]);
 const more=useRef<HTMLButtonElement>(null);
 const canPage=matches.length>shown||!!history?.canLoadMore;
 const loadMore=history?.loadMore;
 // Follow the existing private cursor only while the end is visible. A page
 // without matching activity isn't the end of the account's history.
 useEffect(()=>{
   const target=more.current;
   if(!target||!canPage||history?.busy||history?.error||typeof IntersectionObserver==='undefined')return;
   let alive=true;
   const observer=new IntersectionObserver(entries=>{
     if(!alive||!entries.some(e=>e.isIntersecting))return;
     alive=false;
     observer.disconnect();
     if(matches.length>shown)show(n=>n+20);
     else void loadMore?.();
   },{rootMargin:'180px'});
   observer.observe(target);
   return ()=>{alive=false;observer.disconnect();};
 },[canPage,history?.busy,history?.error,history?.cache?.nextCursor,loadMore,matches.length,shown]);
 const open=(id?:string)=>{feedback('open');onLedger(id);};
 return <section aria-label="Currency activity" className="currency-activity">
   <header>
     <label>
       <select aria-label="Filter by currency" value={currency} onChange={e=>{setCurrency(e.target.value);expand(null);show(20);}}>
         <option value="">All currencies</option>
         {[...labels].map(([id,label])=><option key={id} value={id}>{label}{(counts.get(label)??0)>1?' · '+id.slice(0,8):''}</option>)}
       </select>
       <ChevronDown size={15} aria-hidden="true"/>
     </label>
     <label>
       <select aria-label="Filter by activity" value={direction} onChange={e=>{
         const next=filters.find(filter=>filter===e.target.value);
         if(next){setDirection(next);expand(null);show(20);}
       }}>
         {filters.map(filter=><option key={filter} value={filter}>{filter==='All'?'All activity':filter}</option>)}
       </select>
       <ChevronDown size={15} aria-hidden="true"/>
     </label>
   </header>
   <div className="rows-surface"><LedgerPages active groups={matches} shown={shown} expanded={expanded} renderRow={group=>{
     const {record}=group;
     const row=rows.get(group)!;
     const selected=record.id===expanded;
     return <div key={record.id} className="currency-event"><button type="button" className="asset-row" aria-expanded={selected}
       onClick={()=>{feedback(selected?'close':'open');expand(selected?null:record.id);}}>
       <ActivitySummary group={group} row={row} dates={dates}/>
     </button>
     {selected&&<CurrencyActivityDetail target={target} record={record} currency={row.currency} cents={row.cents} title={row.title} onLedger={()=>open(record.id)}/>}
     </div>;
   }}/></div>
   {!matches.length&&<p className="empty-state">{history?.busy?'Reading your history…':'No matching currency activity in your loaded history.'}</p>}
   {history?.error&&<p className="small-copy" role="status">{history.error}</p>}
   {history?.error&&<button type="button" className="text-button" disabled={history.busy} onClick={()=>void history.refresh()}>Retry history</button>}
   {canPage&&<button ref={more} type="button"  className="text-button" disabled={history?.busy}
     onClick={()=>matches.length>shown?show(n=>n+20):void history?.loadMore()}>Show more activity</button>}
   <button type="button" className="subtle-link" onClick={()=>open()}>Full currency history <ArrowUpRight size={13}/></button>
 </section>;
}
