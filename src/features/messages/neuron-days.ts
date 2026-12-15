// Public, completed UTC days only. One bounded display copy, never wallet data.
export type Day={day:string;cost:string;units:string;messages:number;attempts:number;incomplete:number};
type History={day:string;rows:Day[]};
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
  return {day:h.day,rows:rows.sort((a,b)=>a.day.localeCompare(b.day))};
}

let restored=false,held:History|undefined;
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
      if(raw&&raw.length<=16384)held=parse(JSON.parse(raw));
    }catch{/* Missing or invalid display data can be fetched normally. */}
  }
  return held;
}

// The wallet preview and the panel share the same read, even across a close.
export function readDays(day:string){
  const known=knownDays();
  if(known&&known.day>=day)return Promise.resolve(known);
  if(pending?.day===day)return pending.read;
  const read:Promise<History>=fetch("https://receiz.com/api/usage/neurons/history?day="+day,{
    credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:AbortSignal.timeout(8000)
  }).then(async response=>{
    if(!response.ok)throw Error("History unavailable");
    const next=parse(await response.json());
    if(next.day!==day)throw Error("History boundary changed");
    if(held&&held.day>=next.day)return held;
    held=next;
    try{localStorage.setItem(key,JSON.stringify(next));}catch{/* Keep the in-memory display. */}
    for(const notify of listeners)notify();
    return next;
  }).finally(()=>{if(pending?.read===read)pending=undefined;});
  pending={day,read};
  return read;
}
