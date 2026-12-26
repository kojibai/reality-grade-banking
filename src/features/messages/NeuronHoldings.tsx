import {useMemo,useState,useSyncExternalStore} from 'react';
import {marketUPulseTime} from '../../receiz/market-projection/coordinates';
import {epochMsFromPulse} from '../../../native/receiz/app/utils/kai_pulse';
import {ValueChart,Periods,type ChartPeriod} from '../../components/ValueChart';
import {chartDateLabel,chartPeriodBounds} from '../../core/chart-history';
import {formatCurrencyUnits,formatMoney} from '../../core/money';
import {chartPositions,historyLabels} from '../../receiz/currency-display';
import {shareCapitalizationUsdCents} from '../../receiz/market-share-inventory';
import {useCurrencyLedger} from '../market/CurrencyPriceHistory';
import type {CurrencyRow} from '../assets/currency-rows';
import {positionHistory,type CurrencyObservation} from '../../receiz/currency-observations';
import {neuronValue,type NeuronBalance} from './useNeuronBalance';
import {heldCurrencyPriceHistory,subscribeCurrencyPriceHistory} from '../../receiz/currency-ledger-view';
import type {Point} from './neuron-pulse';

type Reading<P=number>={at:number;units:bigint;price?:P;current?:boolean};
const stamp=(pulse:number)=>Number(epochMsFromPulse(pulse));
const pulseOf=(kai:string)=>Number(BigInt(kai)/1000000n);
const empty:readonly CurrencyObservation[]=[];

type History = readonly Pick<CurrencyObservation,'kai'|'quantity'|'priceMicros'>[];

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
 return <HoldingsChart rows={rows} displayed={displayed} mark={mark} usePrevious={usePrevious} cents={neuronValue}/>;
}

const currencyValue=(units:bigint,price:string)=>BigInt(shareCapitalizationUsdCents(price,String(units)));

export function CurrencyHoldings({row,observations}:{
 row:CurrencyRow;observations?:readonly CurrencyObservation[];
}){
 const balance=row.balance!;
 const source=row.holding??row.historySource;
 const history=useMemo(()=>positionHistory(observations,source)??empty,[observations,source]);
 // The portfolio already observes Ledger revisions. Only project the selected
 // currency, preserving micro-units and the exact order of its Kai coordinates.
 useCurrencyLedger(row.id,row.symbol,'held');
 const quotes=heldCurrencyPriceHistory(row.id,row.symbol);
 const rows=useMemo(()=>{
   const result:Reading<string>[]=[];
   let cursor=0,units:bigint|undefined,price:string|undefined;
   function add(at:number){
     if(units!==undefined)result.push({at,units,price});
   }
   function through(kai?:string){
     while(cursor<quotes.length){
       const q=quotes[cursor];
       if(kai&&BigInt(q.kaiUPulse)>BigInt(kai))break;
       cursor++;
       price=q.usdCents;
       if(units!==undefined&&q.kaiUPulse!==kai)add(marketUPulseTime(q.kaiUPulse));
     }
   }
   const times=historyLabels(history);
   for(let i=0;i<history.length;i++){
     const point=history[i];
     if(BigInt(point.kai)>=BigInt(balance.kai))break;
     through(point.kai);
     units=point.quantity;
     price=point.unitCents??price;
     add(times[i]);
   }
   through(balance.kai);
   units=BigInt(balance.quantity);
   price=balance.price;
   add(history.at(-1)?.kai===balance.kai?times[history.length-1]:marketUPulseTime(balance.kai));
   through();
   return result;
 },[history,quotes,balance]);
 return <HoldingsChart rows={rows} displayed={BigInt(balance.quantity)} mark={balance.price}
   symbol={row.symbol} cents={currencyValue} usePrevious={!!balance.lastConfirmed}/>;
}

function HoldingsChart<P>({rows,displayed,mark,usePrevious,cents,symbol}:{
 rows:readonly Reading<P>[];displayed:bigint;mark?:P;usePrevious:boolean;cents:(units:bigint,price:P)=>bigint;symbol?:string;
}){
 const [period,choose]=useState<ChartPeriod>('ALL');
 const [usd,setUsd]=useState(true);
 const scale=symbol?1000000:1;
 const quantity=(units:bigint)=>symbol?formatCurrencyUnits(String(units))+' '+symbol:units.toLocaleString()+' NEU';
 const series=useMemo(()=>{
   const first=usd?rows.findIndex(row=>row.price!==undefined):0;
   const points=first<0?[]:first?rows.slice(first):rows;
   return {points,times:points.map(row=>row.at),
     values:points.map(row=>usd?Number(cents(row.units,row.price!))/100:Number(row.units)/scale)};
 },[rows,usd,cents,scale]);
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

 const label=usd?'Holdings in dollars':'Holdings in '+(symbol??'Neurons');
 const current=usePrevious?'Last confirmed balance':'Current balance';
 const single=shown?undefined:!usd?displayed:mark?cents(displayed,mark):undefined;
 return <section className="neuron-holdings" aria-label={(symbol??'Neuron')+' holdings history'}>
   <header><strong>Holdings</strong>
     <div role="group" aria-label="Holding units">{[symbol??'NEU','USD'].map((unit,index)=>
       <button key={index} type="button" aria-pressed={usd===(index===1)} onClick={()=>setUsd(index===1)}>{unit}</button>)}</div>
   </header>
   {shown?<><ValueChart key={period+usd} values={values} times={times} timeRange={shown} minimumSpan={usd ? .01 : 1/scale} interpolation="step"
     label={label}
     tooltip={i=>({value:usd?formatMoney(String(cents(points[i].units,points[i].price!))):quantity(points[i].units),
       label:points[i].current?current:chartDateLabel(times[i],'1D',shown)})}/>
     <Periods value={period} onChange={choose}/>
     <div className="chart-date-range"><span>{chartDateLabel(shown.start,period,shown)}</span>
       {shown.end>shown.start&&<span>{chartDateLabel(shown.end,period,shown)}</span>}</div>
   </>:single!==undefined?<ValueChart label={label} values={[Number(single)/(usd?100:scale)]}
     tooltip={()=>({value:usd?formatMoney(String(single)):quantity(single),label:current})}/>:
     <p className="small-copy">No recorded price for these holdings yet.</p>}

 </section>;
}
