import {N_DAY_MICRO, PULSES_BEAT, PULSES_STEP} from "../../../native/receiz/app/utils/kai_pulse";
import {useDeviceOffline} from '../../core/useDeviceOffline';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {useKaiKlok} from '../../components/useKaiKlok';

export type NeuronPool={assetId:string;units:string;poolCents:string;paused:boolean;allocated?:string;planUnits?:string;topUpCents?:string;topUpUnits?:string;settlementCents?:string};
export type Point={samplePulse?:number;incomplete?:number;savingsMicrosMs?:string;pool?:NeuronPool;pulse:number;price:number;cost:string;units:string;messages:number;attempts:number};
export function baseMicros(point:Point){
 const pool=point.pool;
 return pool&&pool.units!=='0'?Math.max(point.price,Number(pool.poolCents)*10000/Number(pool.units)):point.price;
}
// Proportional sales may leave a fractional share of the paid units.
export function neuronMicroValue(micro:bigint,priceMicros:number|string){
 return (micro*BigInt(priceMicros)+5000000000n)/10000000000n;
}
export function neuronMark(point:Point|undefined,id?:string){
 if(!point||point.pool&&id&&point.pool.assetId!==id)return;
 return Math.round(baseMicros(point));
}
export const dollars=(micros:number)=>'$'+(micros/1e6).toFixed(6);
function priceFor(cost:bigint,units:bigint,savingsMicrosMs?:string){
  let price=units?Math.max(2000,Number((5n*cost+units-1n)/units)):10000;
  if(savingsMicrosMs!==undefined){
    if(typeof savingsMicrosMs!=='string'||!/^(0|[1-9]\d{0,37})$/.test(savingsMicrosMs))throw Error('PRICE_INVALID');
    const savings=BigInt(savingsMicrosMs);
    if(savings>(2000n*units-cost)*86400000n)throw Error('PRICE_INVALID');
    if(units)price=Math.max(price,10000-Number(5n*savings/(86400000n*units)));
  }
  return price;
}
function savingsAtPulse(cost:bigint,units:bigint,samplePulse:number,pulse:number,messages:number,held?:string){
  const age = BigInt(pulse - samplePulse);
  const capacity = (2000n * units - cost) * 86400000n;
  const aged = capacity * N_DAY_MICRO / (N_DAY_MICRO + age * 1000000n);
  // Partial samples and previously issued observations use the original curve.
  if (messages !== 64 || !units || capacity <= 0n || held === String(aged)) return String(aged);

  // One chargeable microdollar in the carried savings scale. Only the discount
  // above the cost floor can move. No synthetic usage or trade is recorded.
  const tick = 86400000n * units / 5n;
  const available = capacity / tick;
  const room = available > 8000n ? 8000n : available;
  if (!room) return String(aged);
  if (room < 3n) return String((room - age % 2n) * tick);
  const beat = BigInt(PULSES_BEAT);
  const perPulse = (room + beat - 1n) / beat;
  // Aging can consume one tick on a return pulse. Leave room for that rounding.
  const stride = perPulse < 2n ? 2n : perPulse;
  const span = BigInt(PULSES_STEP);
  const width = (room - 1n) / stride;
  const step = width < span ? width : span;
  const phase = age % (2n * step);
  const distance = phase <= step ? phase : 2n * step - phase;
  // Withdraw a portion of the measured discount over a Kai step, restore it
  // over the next. Keep that portion available even after long quiet periods.
  const minimum = (step * stride + 1n) * tick;
  const base = aged < minimum ? minimum : aged > 8000n * tick ? 8000n * tick : aged;
  return String(base - distance * stride * tick);
}
function series(value:unknown,prior:readonly Point[]=[]):Point[]{
 if(!Array.isArray(value)||!value.length||value.length>60)throw Error('PRICE_UNAVAILABLE');
 let previous=0, cursor=0;
 for(let i=0;i<value.length;i++){
  const p=value[i];
  // Only unchanged, already checked historical points can bypass the math.
  // Never carry a pool or an executable head across responses.
  while(cursor<prior.length&&prior[cursor].pulse<p?.pulse)cursor++;
  const held=prior[cursor];
  if(i<value.length-1&&cursor<prior.length-1&&held&&p?.pulse===held.pulse&&p.pulse>previous&&
    !held.pool&&p.pool===undefined&&p.price===held.price&&p.cost===held.cost&&
    p.units===held.units&&p.messages===held.messages&&p.attempts===held.attempts&&
    p.savingsMicrosMs===held.savingsMicrosMs&&p.samplePulse===held.samplePulse&&
    p.incomplete===held.incomplete){
    value[i]=held;
    previous=p.pulse;
    cursor++;
    continue;
  }
  if(![p?.pulse,p?.price,p?.messages,p?.attempts].every(Number.isSafeInteger)||p.pulse<=previous||
    p.messages<0||p.attempts<p.messages||!/^\d{1,19}$/.test(p.cost)||!/^\d{1,19}$/.test(p.units))throw Error('PRICE_INVALID');
  const units=BigInt(p.units),cost=BigInt(p.cost);
  const price=priceFor(cost,units,p.savingsMicrosMs);
  if((units===0n)!==(p.messages===0)||(!units&&cost)||p.price!==price)throw Error('PRICE_INVALID');
  // The admitted sample stays fixed across quiet pulses. The old savings
  // field remains a fixed-point wire scale for compatibility with held quotes.
  if(p.samplePulse!==undefined){
    if(!Number.isSafeInteger(p.samplePulse)||p.samplePulse<1||p.samplePulse>p.pulse||!p.messages)
      throw Error("invalid_neuron_sample");
    if(p.savingsMicrosMs!==savingsAtPulse(cost,units,p.samplePulse,p.pulse,p.messages,p.savingsMicrosMs))throw Error("invalid_neuron_sample");
  }
  if(p.pool!==undefined&&(!p.pool||!/^[a-f0-9]{64}$/.test(p.pool.assetId)||typeof p.pool.paused!=='boolean'||
    (p.pool.allocated!==undefined && (typeof p.pool.allocated!=='string'||!/^(0|[1-9]\d{0,18})$/.test(p.pool.allocated)))||
    ![p.pool.units,p.pool.poolCents].every(x=>typeof x==='string'&&/^(0|[1-9]\d{0,18})$/.test(x))||
    (p.pool.topUpCents!==undefined&&(![p.pool.topUpCents,p.pool.topUpUnits,p.pool.settlementCents,p.pool.planUnits].every(x=>typeof x==='string'&&/^(0|[1-9]\d{0,18})$/.test(x))||
      BigInt(p.pool.topUpUnits!)+BigInt(p.pool.planUnits!)>BigInt(p.pool.allocated??'0')||
      BigInt(p.pool.settlementCents!)>BigInt(p.pool.topUpCents)+BigInt(p.pool.poolCents)))))throw Error('PRICE_INVALID');
  if(i<value.length-1)Object.freeze(p);
  previous=p.pulse;
 }
 return value;
}

// Plot the forecast to nanodollars. Wallet and checkout always use the
// verified whole-microdollar price. Legacy observations keep their actual price.
export function forecastMicros(p:Point):number {
  if(p.savingsMicrosMs===undefined||!p.messages)return p.price;
  const discount=5000n*BigInt(p.savingsMicrosMs)/(86400000n*BigInt(p.units));
  return Math.max(2000000,10000000-Number(discount))/1000;
}


// Passive consumers observe only market readings already accepted by the
// shared feed. Subscribing never starts a request or a pulse timer.
const observers=new Set<()=>void>();
export function subscribeNeuronPoint(listener:()=>void){
 observers.add(listener);
 return ()=>{observers.delete(listener);};
}
let retained:Point[]=[];
export const knownNeuronPoint=()=>retained.at(-1);
// This last plot is display-only. Never restore pool membership or checkout terms.
const plotKey="receiz.neurons.plot.v1";
const empty:Point[]=[];
const serverPlot=()=>empty;
const idle=()=>()=>{};
let restored:Point[]|undefined;
function savedPlot(){
  if(retained.length)return retained;
  if(restored)return restored;
  try{
    const raw=localStorage.getItem(plotKey);
    if(raw&&raw.length<=24576){
      const points=series(JSON.parse(raw));
      if(points.every(p=>!p.pool))return restored=points;
    }
  }catch{/* Live readings still work without storage. */}
  return restored=empty;
}
// One temporary head per held plot. Never persist a forecast or use it as
// an observed quote. A newer sample replaces it, including on the same pulse.
const displayed=new WeakMap<Point[],Point[]>();
export function displayedNeuronPlot(held:Point[],pulse?:number|null){
  const last=held.at(-1);
  if(!last?.samplePulse||!pulse||!Number.isSafeInteger(pulse)||pulse<=last.pulse)return held;
  const prior=displayed.get(held);
  if(prior&&prior.at(-1)!.pulse===pulse)return prior;
  const {samplePulse,messages,attempts}=last;
  const cost=BigInt(last.cost),units=BigInt(last.units);
  const savingsMicrosMs=savingsAtPulse(cost,units,samplePulse,pulse,messages);
  const point={pulse,samplePulse,cost:last.cost,units:last.units,messages,attempts,savingsMicrosMs,
    price:priceFor(cost,units,savingsMicrosMs)};
  const plot=joinReading([point],held);
  displayed.set(held,plot);
  return plot;
}
export function useDisplayedPulses(live:Point[],active=true,pulse?:number|null){
  const previous=useSyncExternalStore(idle,!active||live.length?serverPlot:savedPlot,serverPlot);
  return displayedNeuronPlot(live.length?live:previous,active?pulse:null);
}
let savedPulse=0;
function savePlot(){
  const pulse=retained.at(-1)?.pulse;
  if(!pulse||savedPulse===pulse)return;
  savedPulse=pulse;
  try{localStorage.setItem(plotKey,JSON.stringify(retained,["pulse","cost","units","messages","attempts","price","savingsMicrosMs","samplePulse"]));}
  catch{/* Optional public display retention. */}
}
// A native reading carries just the new measurement. Retain the checked
// plot, never checkout terms from an earlier pulse or from storage.
function joinReading(points:Point[],prior=savedPlot()){
  if(points.length!==1||points[0].samplePulse===undefined)return points;
  let end=prior.length;
  while(end&&prior[end-1].pulse>=points[0].pulse)end--;
  if(!end)return points;
  const plot=prior.slice(Math.max(0,end-59),end);
  const tail=plot[plot.length-1];
  if(tail.pool){
    const {pool:_,...display}=tail;
    plot[plot.length-1]=display;
  }
  plot.push(points[0]);
  return plot;
}
function retainPlot(points:Point[]){
  const first=!retained.length;
  retained=points;
  restored=empty;
  for(const notify of observers)notify();
  if(first&&typeof document!=="undefined"){
    savePlot();
    document.addEventListener("visibilitychange",()=>{if(document.hidden)savePlot();});
  }
}

let request:{pulse:number;data:Promise<Point[]>}|undefined;
function read(pulse:number){
  if(request?.pulse===pulse)return request.data;
  const data=fetch('https://receiz.com/api/usage/neurons',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4500)})
    .then(async response=>{
      if(!response.ok)throw Error('PRICE_UNAVAILABLE');
      const points=series(await response.json(),retained);
      if((retained.at(-1)?.pulse??0)>points.at(-1)!.pulse)throw Error('PRICE_STALE');
      // The pulse advances even when market terms are identical. Keep the
      // existing pool reference so the purchase form doesn't rerender for it.
      const old=retained.at(-1)?.pool,last=points.at(-1)!,next=last.pool;
      if(old&&next&&old.assetId===next.assetId&&old.units===next.units&&
        old.planUnits===next.planUnits&&old.topUpCents===next.topUpCents&&old.topUpUnits===next.topUpUnits&&old.settlementCents===next.settlementCents&&
        old.allocated===next.allocated&&old.poolCents===next.poolCents&&old.paused===next.paused)last.pool=old;
      const plot=joinReading(points);
      retainPlot(plot);
      return plot;
    });
  request={pulse,data};
  return data;
}

export function useNeuronMarket(active:boolean){
 const offline=useDeviceOffline(active);
 const {visible,pulse,readPulseMotion}=useKaiKlok(active&&(!offline||!!savedPlot().at(-1)?.samplePulse));
 const accepted=useRef<{local:number;observed:number}|null>(null);
 const [points,show]=useState(()=>retained);
 const [failed,fail]=useState(false);
 useEffect(()=>{
   if(!active||!visible||offline)return;
   // On resume the last painted pulse can trail the clock by many ticks.
   // Its new sample is already queued. Never displace the live shared read.
   if(pulse!==readPulseMotion().pulse)return;
   let current=true;
   void read(pulse).then(data=>{
     if(!current)return;
     const previous=accepted.current,observed=data.at(-1)!.pulse;
     if(previous&&(observed<previous.observed||
       (observed===previous.observed&&pulse>previous.local&&observed!==pulse))){
       fail(true);
       return;
     }
     if(previous?.observed!==observed)accepted.current={local:pulse,observed};
     show(data);
     fail(false);
   }).catch(()=>{if(current)fail(true);});
   return ()=>{current=false;};
 },[pulse,active,visible,offline,readPulseMotion]);
 return {series:points,pulse,visible,offline,unavailable:failed||offline};
}
