// Public, completed UTC days and sampled historical prices. One bounded display copy, never wallet data.
import {sampleChartIndices} from '../../core/chart-history';
export type Day={day:string;cost:string;units:string;messages:number;attempts:number;incomplete:number};
export type Price=[pulse:number,price:number];
type History={day:string;rows:Day[];prices?:Price[]};
export function priceTimeline(archive:Price[]|undefined, recent:readonly {pulse:number;price:number}[]){
  if(!archive?.length)return [];
  if(!recent.length)return archive;
  // Reconnects produce sparse recent readings. Overwrite only the same pulse.
  const prices:Price[]=[];
  let i=0;
  for(const p of recent){
    while(i<archive.length&&archive[i][0]<p.pulse)prices.push(archive[i++]);
    if(archive[i]?.[0]===p.pulse)i++;
    prices.push([p.pulse,p.price]);
  }
  while(i<archive.length)prices.push(archive[i++]);
  return prices;
}
const key="receiz.neurons.days.v1";
export const dayMs=86400000;
export const iso=(time:number)=>new Date(time).toISOString().slice(0,10);
export const utcDay=()=>iso(Date.now());

function validDay(day:string){
  return typeof day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&
    Number.isFinite(Date.parse(day))&&iso(Date.parse(day))===day;
}
function parse(h:History):History{
  if(!validDay(h.day)||h.day>utcDay()||!Array.isArray(h.rows)||h.rows.length>90)throw Error("Invalid history");
  const start=iso(Date.parse(h.day)-90*dayMs);
  const seen=new Set<string>();
  const rows=h.rows.map(({day,cost,units,messages,attempts,incomplete})=>{
    if(!validDay(day)||day<start||day>=h.day||seen.has(day)||
      ![cost,units].every(n=>typeof n==="string"&&/^\d{1,19}$/.test(n))||
      ![messages,attempts,incomplete].every(n=>Number.isSafeInteger(n)&&n>=0)||
      attempts<messages||(messages===0)!==(Number(units)===0)||(!messages&&Number(cost)))throw Error("Invalid day");
    seen.add(day);
    return {day,cost,units,messages,attempts,incomplete};
  });
  let previous=0;
  if(h.prices!==undefined&&(!Array.isArray(h.prices)||h.prices.length>481||!h.prices.every(pair=>{
    if(!Array.isArray(pair)||pair.length!==2)return false;
    const [pulse,price]=pair;
    if(!Number.isSafeInteger(pulse)||pulse<=previous||!Number.isSafeInteger(price)||price<2000)return false;
    previous=pulse;
    return true;
  })))throw Error("Invalid price history");
  return {day:h.day,...(h.prices?{prices:h.prices}:{}),rows:rows.sort((a,b)=>a.day.localeCompare(b.day))};
}

let restored=false,held:History|undefined;
let refreshed=0;
let pending:{day:string;read:Promise<History>}|undefined;
const listeners=new Set<()=>void>();
export function subscribeDays(listener:()=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
export function knownDays(){
  if(!restored&&typeof window!=="undefined"){
    restored=true;
    try{
      const raw=localStorage.getItem(key);
      if(raw&&raw.length<=32768){
        const cached=JSON.parse(raw);
        held=parse(cached);
        if(Number.isSafeInteger(cached.refreshed)&&cached.refreshed<=Date.now())refreshed=cached.refreshed;
      }
    }catch{/* Missing or invalid display data can be fetched normally. */}
  }
  return held;
}

// The wallet preview and the panel share the same read, even across a close.
let failure:{day:string;until:number;read:Promise<History>}|undefined;
export function readDays(day:string,includePrices=false,automatic=false){
  const known=knownDays();
  if(known&&(known.day>day||known.day===day&&(!includePrices&&!known.prices||refreshed>Date.now()-240000)))return Promise.resolve(known);
  if(pending?.day===day)return pending.read;
  // A failed day is shared across panel remounts too. An explicit Retry
  // always runs immediately and all concurrent callers join that read.
  if(automatic&&failure?.day===day&&Date.now()<failure.until)return failure.read;
  const read:Promise<History>=fetch("https://receiz.com/api/usage/neurons/history?day="+day,{
    credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:AbortSignal.timeout(8000)
  }).then(async response=>{
    if(!response.ok)throw Error("History unavailable");
    const next=parse(await response.json());
    if(next.day!==day)throw Error("History boundary changed");
    if(held&&held.day>next.day)return held;
    failure=undefined;
    refreshed=Date.now();
    const prior=held?.prices;
    // A rolling day or a sparse refresh can overlap only part of the
    // retained series. Keep both ends and replace only matching pulses.
    if(prior?.length){
      if(!next.prices?.length)next.prices=prior;
      else {
        const joined=priceTimeline(prior,next.prices.map(([pulse,price])=>({pulse,price})));
        next.prices=joined.length<=481?joined:sampleChartIndices(
          joined.map(p=>p[1]),481,joined.map(p=>p[0])).map(i=>joined[i]);
      }
    }
    held=next;
    try{localStorage.setItem(key,JSON.stringify(next.prices?{...next,refreshed}:next));}catch{/* Keep the in-memory display. */}
    for(const notify of listeners)notify();
    return next;
  }).catch(error=>{
    if(pending?.read===read)failure={day,until:Date.now()+30000,read};
    throw error;
  }).finally(()=>{if(pending?.read===read)pending=undefined;});
  pending={day,read};
  return read;
}
