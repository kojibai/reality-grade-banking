import {useMemo,useState,useSyncExternalStore} from 'react';
import {marketUPulseTime} from '../../receiz/market-projection/coordinates';
import {epochMsFromPulse} from '../../../native/receiz/app/utils/kai_pulse';
import {ValueChart,Periods,type ChartPeriod} from '../../components/ValueChart';
import {chartDateLabel,chartPeriodBounds} from '../../core/chart-history';
import {formatMoney} from '../../core/money';
import {chartPositions} from '../../receiz/currency-display';
import type {CurrencyObservation} from '../../receiz/currency-observations';
import {neuronValue,type NeuronBalance} from './useNeuronBalance';
import {heldCurrencyPriceHistory,subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import type {Point} from './neuron-pulse';

type Reading={at:number;units:bigint;price?:number;current?:boolean};
const stamp=(pulse:number)=>Number(epochMsFromPulse(pulse));
const pulseOf=(kai:string)=>Number(BigInt(kai)/1000000n);
const empty:readonly CurrencyObservation[]=[];

// One packed timestamp per immutable snapshot row. Only the display labels
// survive remounts, never a second balance, price history or SVG tree.
type History = readonly Pick<CurrencyObservation,'kai'|'quantity'|'priceMicros'>[];
const labels=new WeakMap<History,Float64Array>();
function historyLabels(history:History){
 const held=labels.get(history);
 if(held?.length===history.length)return held;
 const times=new Float64Array(history.length);
 for(let i=0;i<history.length;i++)times[i]=marketUPulseTime(history[i].kai);
 labels.set(history,times);
 return times;
}

// Use actual post-operation quantities. Never multiply historical prices
// by today's balance, or backdate a prepaid allocation to a Wallet receipt.
export function holdingSeries(history:History,wallet:bigint,kai:string|undefined,
 prices:readonly [number,number][],head?:Point,mark?:number,displayed=wallet){
 const rows:Reading[]=[];
 let units:bigint|undefined,price:number|undefined;
 let cursor=0;
 function add(at:number){
   if(units===undefined)return;
   if(rows.length&&rows[rows.length-1].at===at)rows.pop();
   rows.push({at,units,price});
 }
 function through(pulse:number){
   while(cursor<prices.length&&prices[cursor][0]<=pulse){
     const [p,v]=prices[cursor++];
     price=v;
     if(units!==undefined)add(stamp(p));
   }
 }
 function position(kai:string,at:number,quantity:bigint,execution?:number){
   if(cursor<prices.length)through(pulseOf(kai));
   units=quantity;
   if(execution)price=execution;
   add(at);
 }
 // A single held position may have no receipt row. It still precedes a
 // later observed total, even when that total is already on the device.
 // The signed wallet position normally coincides with the last observation.
 // Resolve that case once, without reparsing every earlier Kai coordinate.
 let pending=kai===history.at(-1)?.kai?undefined:kai;
 const pendingPulse=pending?BigInt(pending):undefined;
 const times=historyLabels(history);
 for(let i=0;i<history.length;i++){
   const point=history[i];
   if(pending){
     if(pending===point.kai)pending=undefined;
     else if(pendingPulse!==undefined&&pendingPulse<BigInt(point.kai)){
       position(pending,marketUPulseTime(pending),wallet);
       pending=undefined;
     }
   }
   position(point.kai,times[i],point.quantity/1000000n,point.priceMicros);
 }
 if(pending)position(pending,marketUPulseTime(pending),wallet);
 through(Infinity);
 // The terminal value uses the same total and mark as the headline.
 // Keep the last dated source point intact when no later Kai is available.
 const last=rows.at(-1);
 const at=head&&stamp(head.pulse);
 if(at&&(!last||at>=last.at)){
   // A price sample at the live head already reserved this timestamp.
   if(last?.at===at&&last.units===displayed)rows.pop();
   rows.push({at,units:displayed,price:mark??price});
 }else if(last&&(last.units!==displayed||mark!==undefined&&last.price!==mark)){
   rows.push({at:last.at,units:displayed,price:mark??price,current:true});
 }
 return rows;
}

export function NeuronHoldings({balance,prices,head,mark}:{
 balance:NeuronBalance;prices:readonly [number,number][];head?:Point;mark?:number;
}){
 const [period,choose]=useState<ChartPeriod>('ALL');
 const [usd,setUsd]=useState(true);
 const {position,observations,walletUnits,displayed,usePrevious,walletKai,walletReady,saved}=balance;
 const history=useMemo(()=>chartPositions(observations??empty,saved?.plot,walletReady),
   [observations,saved?.plot,walletReady]);
 const quotes=useSyncExternalStore(subscribeCurrencyPriceHistory,
   ()=>heldCurrencyPriceHistory(position?.id??balance.official??'','NEU'),()=>heldCurrencyPriceHistory('','NEU'));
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
 const rows=useMemo(()=>holdingSeries(history,walletUnits,walletKai,readings,head,mark,displayed),
   [history,walletUnits,walletKai,readings,head,mark,displayed]);
 const series=useMemo(()=>{
   const first=usd?rows.findIndex(row=>row.price!==undefined):0;
   const points=first<0?[]:first?rows.slice(first):rows;
   return {points,times:points.map(row=>row.at),
     values:points.map(row=>usd?Number(neuronValue(row.units,row.price!))/100:Number(row.units))};
 },[rows,usd]);
 const {range:shown,points,values,times}=useMemo(()=>{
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

 const label=usd?'Holdings in dollars':'Holdings in Neurons';
 const current=usePrevious?'Last confirmed balance':'Current balance';
 const single=shown?undefined:!usd?displayed:mark?neuronValue(displayed,mark):undefined;
 return <section className="neuron-holdings" aria-label="Neuron holdings history">
   <header><strong>Holdings</strong>
     <div role="group" aria-label="Holding units">{['NEU','USD'].map(unit=>
       <button key={unit} type="button" aria-pressed={usd===(unit==='USD')} onClick={()=>setUsd(unit==='USD')}>{unit}</button>)}</div>
   </header>
   {shown?<><ValueChart key={period+usd} values={values} times={times} timeRange={shown} minimumSpan={usd ? .01 : 1} interpolation="step"
     label={label}
     tooltip={i=>({value:usd?formatMoney(String(neuronValue(points[i].units,points[i].price!))):points[i].units.toLocaleString()+' NEU',
       label:points[i].current?current:chartDateLabel(times[i],'1D',shown)})}/>
     <Periods value={period} onChange={choose}/>
     <div className="chart-date-range"><span>{chartDateLabel(shown.start,period,shown)}</span>
       {shown.end>shown.start&&<span>{chartDateLabel(shown.end,period,shown)}</span>}</div>
   </>:single!==undefined?<ValueChart label={label} values={[Number(single)/(usd?100:1)]}
     tooltip={()=>({value:usd?formatMoney(String(single)):single.toLocaleString()+' NEU',label:current})}/>:
     <p className="small-copy">No recorded price for these holdings yet.</p>}

 </section>;
}
