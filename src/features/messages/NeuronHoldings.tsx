import {useMemo,useState} from 'react';
import {epochMsFromPulse} from '../../../native/receiz/app/utils/kai_pulse';
import {ValueChart,Periods,type ChartPeriod} from '../../components/ValueChart';
import {chartDateLabel,chartPeriodBounds} from '../../core/chart-history';
import {formatMoney} from '../../core/money';
import type {CurrencyObservation} from '../../receiz/currency-observations';
import {neuronValue,type NeuronBalance} from './useNeuronBalance';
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
 function add(pulse:number){
   if(units===undefined)return;
   const at=stamp(pulse);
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
   add(p);
 }
 if(kai&&(!history.length||BigInt(kai)>=BigInt(history.at(-1)!.kai))){
   const p=pulseOf(kai);
   through(p);
   units=wallet;
   add(p);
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
 const [usd,setUsd]=useState(false);
 const {position,observations,walletUnits,displayed,usePrevious}=balance;
 const source=position?.source;
 const kai=source&&('receipt'in source?source.receipt.kaiUPulse:'nativeAsset'in source?source.nativeAsset.sourceKaiUPulse:undefined);
 const rows=useMemo(()=>holdingSeries(observations??empty,walletUnits,kai,prices,head,mark),
   [observations,walletUnits,kai,prices,head,mark]);
 const {range,points,values,times}=useMemo(()=>{
   const series=rows.filter((row,i)=>usd?row.price!==undefined:!i||row.units!==rows[i-1].units||i===rows.length-1);
   const range=chartPeriodBounds(series,period);
   let start=0;
   if(range)while(start+1<series.length&&Date.parse(series[start+1].at)<=range.start)start++;
   const points=series.slice(start);
   return {range,points,values:points.map(r=>usd?Number(neuronValue(r.units,r.price!))/100:Number(r.units)),
     times:points.map(r=>Math.max(range?.start??0,Date.parse(r.at)))};
 },[rows,period,usd]);
 const shown=usePrevious||!position||walletUnits===0n?undefined:range;
 return <section className="neuron-holdings" aria-label="Neuron holdings history">
   <header><strong>{displayed!==walletUnits?'Wallet holdings':'Holdings'}</strong>
     <div role="group" aria-label="Holding units">{['NEU','USD'].map(unit=>
       <button key={unit} type="button" aria-pressed={usd===(unit==='USD')} onClick={()=>setUsd(unit==='USD')}>{unit}</button>)}</div>
   </header>
   {shown?<><ValueChart key={period+usd} values={values} times={times} timeRange={shown} interpolation="step"
     label={usd?'Wallet holdings in dollars':'Wallet holdings in Neurons'}
     tooltip={i=>({value:usd?formatMoney(String(neuronValue(points[i].units,points[i].price!))):points[i].units.toLocaleString()+' NEU',
       label:chartDateLabel(times[i],'1D',shown)})}/>
     <Periods value={period} onChange={choose}/>
     <div className="chart-date-range"><span>{chartDateLabel(shown.start,period,shown)}</span>
       {shown.end>shown.start&&<span>{chartDateLabel(shown.end,period,shown)}</span>}</div>
   </>:<p className="small-copy">{usePrevious?'Last confirmed balance':!walletUnits?'No Wallet holdings history yet.':'No recorded price for these holdings yet.'}</p>}

 </section>;
}
