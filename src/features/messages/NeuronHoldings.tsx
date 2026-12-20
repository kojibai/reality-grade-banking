import {useMemo,useState,useSyncExternalStore} from 'react';
import {walletPointTime} from '../../receiz/wallet-series';
import {epochMsFromPulse} from '../../../native/receiz/app/utils/kai_pulse';
import {ValueChart,Periods,type ChartPeriod} from '../../components/ValueChart';
import {chartDateLabel,chartPeriodBounds} from '../../core/chart-history';
import {formatMoney} from '../../core/money';
import type {CurrencyObservation} from '../../receiz/currency-observations';
import {neuronValue,type NeuronBalance} from './useNeuronBalance';
import {heldCurrencyPriceHistory,subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import type {Point} from './neuron-pulse';

type Reading={at:string;units:bigint;price?:number};
const stamp=(pulse:number)=>new Date(Number(epochMsFromPulse(pulse))).toISOString();
const pulseOf=(kai:string)=>Number(BigInt(kai)/1000000n);
const empty:readonly CurrencyObservation[]=[];

// Use actual post-operation quantities. Never multiply historical prices
// by today's balance, or backdate a prepaid allocation to a Wallet receipt.
export function holdingSeries(history:readonly CurrencyObservation[],wallet:bigint,kai:string|undefined,
 prices:readonly [number,number][],head?:Point,mark?:number){
 const rows:Reading[]=[];
 let units:bigint|undefined,price:number|undefined;
 let cursor=0;
 function add(pulse:number,coordinate?:string){
   if(units===undefined)return;
   const at=coordinate?walletPointTime(coordinate):stamp(pulse);
   if(rows.at(-1)?.at===at)rows.pop();
   rows.push({at,units,price});
 }
 function through(pulse:number){
   while(cursor<prices.length&&prices[cursor][0]<=pulse){
     const [p,v]=prices[cursor++];
     price=v;
     if(units!==undefined)add(p);
   }
 }
 for(const point of history){
   const p=pulseOf(point.kai);
   through(p);
   units=point.quantity/1000000n;
   if(point.priceMicros)price=point.priceMicros;
   add(p,point.kai);
 }
 if(kai&&(!history.length||BigInt(kai)>=BigInt(history.at(-1)!.kai))){
   const p=pulseOf(kai);
   through(p);
   units=wallet;
   add(p,kai);
 }
 through(Infinity);
 if(head&&mark&&units===wallet&&(!rows.length||stamp(head.pulse)>=rows.at(-1)!.at)){
   price=mark;
   add(head.pulse);
 }
 return rows;
}

export function NeuronHoldings({balance,prices,head,mark}:{
 balance:NeuronBalance;prices:readonly [number,number][];head?:Point;mark?:number;
}){
 const [period,choose]=useState<ChartPeriod>('ALL');
 const [usd,setUsd]=useState(true);
 const {position,observations,walletUnits,displayed,usePrevious}=balance;
 const source=position?.source;
 const kai=source&&('receipt'in source?source.receipt.kaiUPulse:'nativeAsset'in source?source.nativeAsset.sourceKaiUPulse:undefined);
 const quotes=useSyncExternalStore(subscribeCurrencyPriceHistory,
   ()=>heldCurrencyPriceHistory(position?.id??'','NEU'),()=>heldCurrencyPriceHistory('','NEU'));
 // Fill gaps with actual sub-cent executions already held by the Ledger.
 // A rounded cents-per-unit reference isn't an execution price.
 const readings=useMemo(()=>{
   if(!quotes.length)return prices;
   const merged:[number,number][]=[];
   let i=0;
   for(const quote of quotes){
     if(!quote.unitMicros)continue;
     const price=Number(quote.unitMicros),pulse=pulseOf(quote.kaiUPulse);
     if(!Number.isSafeInteger(price)||price<=0||!Number.isSafeInteger(pulse))continue;
     while(i<prices.length&&prices[i][0]<pulse)merged.push(prices[i++]);
     if(prices[i]?.[0]!==pulse)merged.push([pulse,price]);
   }
   if(!merged.length)return prices;
   while(i<prices.length)merged.push(prices[i++]);
   return merged;
 },[quotes,prices]);
 const rows=useMemo(()=>holdingSeries(observations??empty,walletUnits,kai,readings,head,mark),
   [observations,walletUnits,kai,readings,head,mark]);
 const series=useMemo(()=>{
   const first=usd?rows.findIndex(row=>row.price!==undefined):0;
   const points=first<0?[]:first?rows.slice(first):rows;
   return {points,times:points.map(row=>Date.parse(row.at)),
     values:points.map(row=>usd?Number(neuronValue(row.units,row.price!))/100:Number(row.units))};
 },[rows,usd]);
 const {range,points,values,times}=useMemo(()=>{
   const range=chartPeriodBounds(series.points,period);
   if(!range||series.times[0]>=range.start)return {...series,range};
   let lo=0,hi=series.times.length;
   while(lo+1<hi){
     const mid=(lo+hi)>>>1;
     if(series.times[mid]<=range.start)lo=mid;else hi=mid;
   }
   const times=series.times.slice(lo);
   times[0]=range.start;
   return {range,times,points:series.points.slice(lo),values:series.values.slice(lo)};
 },[series,period]);
 const shown=!position||walletUnits===0n?undefined:range;
 return <section className="neuron-holdings" aria-label="Neuron holdings history">
   <header><strong>{displayed!==walletUnits?'Wallet holdings':'Holdings'}</strong>
     <div role="group" aria-label="Holding units">{['NEU','USD'].map(unit=>
       <button key={unit} type="button" aria-pressed={usd===(unit==='USD')} onClick={()=>setUsd(unit==='USD')}>{unit}</button>)}</div>
   </header>
   {shown?<><ValueChart key={period+usd} values={values} times={times} timeRange={shown} minimumSpan={usd ? .01 : 1} interpolation="step"
     label={usd?'Wallet holdings in dollars':'Wallet holdings in Neurons'}
     tooltip={i=>({value:usd?formatMoney(String(neuronValue(points[i].units,points[i].price!))):points[i].units.toLocaleString()+' NEU',
       label:chartDateLabel(times[i],'1D',shown)})}/>
     <Periods value={period} onChange={choose}/>
     <div className="chart-date-range"><span>{chartDateLabel(shown.start,period,shown)}</span>
       {shown.end>shown.start&&<span>{chartDateLabel(shown.end,period,shown)}</span>}</div>
   </>:<p className="small-copy">{usePrevious?'Last confirmed balance':!walletUnits?'No Wallet holdings history yet.':'No recorded price for these holdings yet.'}</p>}

 </section>;
}
