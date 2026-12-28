import {LatestTransferValue} from './LatestTransferValue';
import {knownHistoryLabels} from '../../receiz/currency-display';
import {useMemo} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {ValueChart} from '../../components/ValueChart';
import {formatCurrencyUnits,formatMoney} from '../../core/money';
import {positionHistory,type CurrencyObservation,type CurrencySnapshot} from '../../receiz/currency-observations';
import type {HeldDeposit} from '../../receiz/deposit-source';
import type {PublicRecord} from '../../receiz/public-network';
import {unitDollars,type PublicCurrencyActivity} from '../../receiz/currency-ledger-view';
import {marketUPulseTime} from '../../receiz/market-projection/coordinates';
import {ledgerRecordedTime} from '../../receiz/ledger-inspection';

export type CurrencyActivityTarget={node:HTMLDivElement;receipts:CurrencySnapshot;sources:readonly HeldDeposit[];historyFor?:(id:string)=>readonly CurrencyObservation[]|undefined};
type Point={at:number;quantity:bigint};
function walletHistory(target:Omit<CurrencyActivityTarget,'node'>,id:string){
 const held=target.sources.find(row=>row.kind==='proof'&&row.nativeAsset?.currency&&row.nativeAsset.assetId===id);
 const source=held?.nativeAsset;
 const history=target.historyFor?.(id)??positionHistory(target.receipts.observations?.get(id),held);
 const points:Point[]=[];
 function add(kai:string,quantity:bigint,label?:number){
   try{const at=label??marketUPulseTime(kai);if(Math.abs(at)<=8.64e15)points.push({at,quantity});}catch{ /* A coordinate outside the chart remains in Ledger. */ }
 }
 // Activity alone never retains a second set of timestamps. Reuse only
 // the exact snapshot already projected by Holdings, including its length.
 if(history){
   const labels=knownHistoryLabels(history);
   for(let i=0;i<history.length;i++)add(history[i].kai,history[i].quantity,labels?.[i]);
 }
 if(source&&(!history?.length||BigInt(source.sourceKaiUPulse)>BigInt(history.at(-1)!.kai)))
   add(source.sourceKaiUPulse,BigInt(source.quantityMicro));
 return {points,history};
}

const units=(quantity:bigint)=>formatCurrencyUnits(String(quantity));
const date=(at:number)=>new Date(at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
export function CurrencyActivityDetail({record,currency,cents,title,target,onLedger}:{
 record:PublicRecord;currency:PublicCurrencyActivity|null;cents?:string|null;title:string;target:CurrencyActivityTarget;onLedger():void;
}){
 const id=currency?.assetId;
 const symbol=currency?.symbol;
 const {sources,receipts,historyFor}=target;
 const chart=useMemo(()=>{
   const {points,history}=id?walletHistory({sources,receipts,historyFor},id):{points:[],history:undefined};
   return {points,history,values:points.map(p=>Number(p.quantity)/1e6),times:points.map(p=>p.at)};
 },[sources,receipts,historyFor,id]);
 const quantity=currency?.quantityMicro?BigInt(currency.quantityMicro):undefined;
 const transfer=record.kind==='asset.send-ownership';
 const paid=transfer?undefined:currency?.tradeUsdCents;
 const trade=title==='Bought'||title==='Sold';
 const rate=trade&&paid&&quantity?unitDollars(String((BigInt(paid)*10000000000n+quantity/2n)/quantity)):undefined;
 const purchase=record.details?.neuronPurchase;
 const topUp=purchase&&typeof purchase==='object'&&!Array.isArray(purchase)?purchase:null;
 const when=ledgerRecordedTime(record);
 const side=title==='Bought'?'buy':title==='Sold'?'sell':title==='Sent'?'send':undefined;
 const events=chart.history;
 // Overlapping symbols or time alone never tie a Ledger line to custody.
 const index=side&&quantity&&!record.accountFlowConflict?events?.findIndex(p=>
   p.transactionId===record.sourceId&&p.side===side&&p.moved===quantity&&
   (!record.kaiUpulse||p.kai===record.kaiUpulse)&&(paid===undefined||p.amount===paid))??-1:-1;
 const match=index>=0?events?.[index]:undefined;
 const prior=index>0?events?.[index-1]:undefined;
 const before=match&&prior&&quantity&&prior.quantity+(side==='buy'?quantity:-quantity)===match.quantity?prior:undefined;
 const last=chart.points.at(-1);
 return <section className="currency-event-detail" aria-label="Transaction details">
   <dl>
     {when&&<><dt>Recorded</dt><dd>{new Date(when).toLocaleString()}</dd></>}
     {quantity&&<><dt>Quantity</dt><dd>{units(quantity)} {symbol}</dd></>}
     {transfer&&cents!=null&&<><dt>Transfer value</dt><dd>{formatMoney(cents)}</dd></>}
     {transfer&&currency&&<><dt>Recorded rate</dt><dd>{formatMoney(currency.priceUsdCentsPerUnit)} / {symbol}</dd></>}
     {transfer&&currency&&!!quantity&&<LatestTransferValue inline currency={currency} kai={record.kaiUpulse}/>}
     {rate&&<><dt>Average price</dt><dd>{rate} / {symbol}</dd></>}
     {paid!=null&&<><dt>{title==='Sold'?'Proceeds':'Amount paid'}</dt><dd>{formatMoney(paid)}</dd></>}
     {typeof topUp?.neuronPriceMicros==='number'&&<><dt>Purchase price</dt><dd>{unitDollars(String(topUp.neuronPriceMicros))} / NEU</dd></>}
     {record.sender&&<><dt>From</dt><dd>{record.sender}</dd></>}
     {record.recipient&&<><dt>To</dt><dd>{record.recipient}</dd></>}
     {before&&<><dt>Balance before</dt><dd>{units(before.quantity)} {symbol}</dd></>}
     {match&&<><dt>Balance after</dt><dd>{units(match.quantity)} {symbol}</dd></>}
     {match&&match.basis!==null&&<><dt>Cost basis after</dt><dd>{formatMoney(String(match.basis))}</dd></>}
     {match?.partial&&<><dt>Recorded cost after</dt><dd>{formatMoney(String(match.partial.cost))} · {units(match.partial.quantity)} {symbol}</dd></>}
   </dl>
   {last&&<><header><strong>Wallet history</strong><span>{units(last.quantity)} {symbol}</span></header>
     {chart.points.length>1?<><ValueChart values={chart.values} times={chart.times}
       interpolation="step" label={symbol+' ownership history'}
       tooltip={i=>({value:units(chart.points[i].quantity)+' '+symbol,label:new Date(chart.points[i].at).toLocaleString()})}/>
       <div className="chart-date-range"><span>{date(chart.points[0].at)}</span><span>{date(last.at)}</span></div></>:
       <p>One confirmed balance · {date(last.at)}</p>}</>}
   <button type="button" className="subtle-link" onClick={onLedger}>View in Ledger <ArrowUpRight size={13}/></button>
 </section>;
}
