import {marketUPulseTime} from './market-projection/coordinates';
import {sampleChartIndices} from '../core/chart-history';
import type {CurrencyObservation} from './currency-observations';

// A small first-frame projection in the existing owner display. No receipts,
// transaction instructions or spend authority. Only totals observed at a
// real Kai coordinate survive alongside the full source when it opens.
export type BalanceDot=[kai:string,units:string,micros:number|null,observed?:true];
const limit=128;
type Position=Pick<CurrencyObservation,'kai'|'quantity'|'priceMicros'>;
// One packed timestamp per immutable snapshot row. Only the display labels
// survive remounts, never a second balance, price history or SVG tree.
type History = readonly Position[];
const labels=new WeakMap<History,Float64Array>();
export function knownHistoryLabels(history:History):Readonly<Float64Array>|undefined{
 const held=labels.get(history);
 return held?.length===history.length?held:undefined;
}
export function historyLabels(history:History):Readonly<Float64Array>{
 const held=knownHistoryLabels(history);
 if(held)return held;
 const times=new Float64Array(history.length);
 for(let i=0;i<history.length;i++)times[i]=marketUPulseTime(history[i].kai);
 labels.set(history,times);
 return times;
}

export function chartPositions(history:readonly Position[],saved:readonly BalanceDot[]|undefined,ready:boolean){
  if(!saved?.length)return history;
  const result:Position[]=[];
  let i=0;
  for(const [kai,units,price,observed] of saved){
    if(ready&&!observed)continue;
    while(i<history.length&&BigInt(history[i].kai)<BigInt(kai))result.push(history[i++]);
    if(history[i]?.kai===kai){
      if(!observed)continue;
      while(history[i]?.kai===kai)i++;
    }
    result.push({kai,quantity:BigInt(units)*1000000n,priceMicros:price??undefined});
  }
  if(!result.length)return history;
  while(i<history.length)result.push(history[i++]);
  return result;
}

// The same read-only snapshot is projected by Account and Currencies.
// Keep just the bounded selection, never another copy of the history.
const samples=new WeakMap<readonly Position[],{length:number;indices:number[]}>();
function previewIndices(rows:readonly Position[]){
 if(rows.length<=limit)return;
 const held=samples.get(rows);
 if(held?.length===rows.length)return held.indices;
 const indices=sampleChartIndices(rows.map(p=>Number(p.quantity)),limit);
 samples.set(rows,{length:rows.length,indices});
 return indices;
}

export function balancePreview(history:readonly Position[]|undefined,kai:string|undefined,wallet:bigint,
  previous:BalanceDot[]|undefined,confirmed:bigint|undefined,mark:number|undefined,now:()=>bigint|undefined){
  const dots:BalanceDot[]=[];
  const rows=history??[];
  const indices=previewIndices(rows);
  for(let i=0;i<(indices?.length??rows.length);i++){
    const p=rows[indices?.[i]??i];
    if(dots.at(-1)?.[0]===p.kai)dots.pop();
    dots.push([p.kai,String(p.quantity/1000000n),p.priceMicros??null]);
  }
  if(kai&&(!dots.length||BigInt(kai)>BigInt(dots.at(-1)![0])))dots.push([kai,String(wallet),null]);
  // Never date an allocation from a trade in another part of the balance.
  const totals=previous?.filter(p=>p[3])??[];
  const prior=totals.at(-1);
  if(confirmed!==undefined&&(confirmed!==wallet||prior)&&
     (!prior||prior[1]!==String(confirmed)||kai&&BigInt(kai)>BigInt(prior[0]))){
    const at=now();
    if(at!==undefined&&(!kai||at>=BigInt(kai))&&(!prior||at>BigInt(prior[0])))
      totals.push([String(at),String(confirmed),mark??null,true]);
  }
  if(totals.length){
    const merged=new Map(dots.map(p=>[p[0],p]));
    for(const p of totals)merged.set(p[0],p);
    dots.length=0;
    dots.push(...merged.values());
    dots.sort((a,b)=>BigInt(a[0])<BigInt(b[0])?-1:1);
  }
  if(!dots.length)return;
  const preview=dots.length>limit?sampleChartIndices(dots.map(p=>Number(p[1])),limit).map(i=>dots[i]):dots;
  if(previous?.length===preview.length&&preview.every((p,i)=>p.every((v,j)=>v===previous[i][j])&&p.length===previous[i].length))return previous;
  return preview;
}

// Older readers see a null full basis for a mixed holding. The bounded
// preview carries just its matched cost and micro-units, never trade rows.
export type PartialPurchase={quantity:string;cost:string};
export type CurrencyDisplay={
  partial?:PartialPurchase;
  ownerUid:string;
  walletUnits:string;
  mark?:number;
  plot?:BalanceDot[];
  basis:string|null;
  rows:{id:string;title:string;symbol:string;quantity:string;kai:string;price:string;basis:string|null;partial?:PartialPurchase}[];
};
const digits=(value:unknown):value is string=>typeof value==='string'&&/^(0|[1-9]\d{0,59})$/.test(value);
const basis=(value:unknown)=>value===null||digits(value);
function readPartial(p:PartialPurchase|undefined,quantity:bigint){
  if(p&&digits(p.cost)&&digits(p.quantity)&&p.quantity!=='0'&&BigInt(p.quantity)<quantity)
    return {partial:{quantity:p.quantity,cost:p.cost}};
}
export function readCurrencyDisplay(input:unknown,owner:string):CurrencyDisplay|undefined{
  const value=input as CurrencyDisplay|undefined;
  if(!value||value.ownerUid!==owner||!digits(value.walletUnits)||!basis(value.basis)
    ||value.mark!==undefined&&(!Number.isSafeInteger(value.mark)||value.mark<=0)
    ||!Array.isArray(value.rows)||value.rows.length>1000)return;
  const seen=new Set<string>(),rows:CurrencyDisplay['rows']=[];
  for(const row of value.rows){
    if(!row||typeof row.id!=='string'||!/^[a-f0-9]{64}$/.test(row.id)||seen.has(row.id)
      ||typeof row.title!=='string'||row.title.length>256||typeof row.symbol!=='string'||row.symbol.length>24
      ||!digits(row.quantity)||row.quantity==='0'||!digits(row.kai)||!digits(row.price)||!basis(row.basis))return;
    seen.add(row.id);
    const {id,title,symbol,quantity,kai,price,basis:cost}=row;
    rows.push({id,title,symbol,quantity,kai,price,basis:cost,...(cost===null&&row.partial?readPartial(row.partial,BigInt(quantity)):undefined)});
  }
  const plot=value.plot;
  const valid=Array.isArray(plot)&&plot.length>0&&plot.length<=limit&&plot.every((p,i)=>
    Array.isArray(p)&&(p.length===3||p.length===4&&p[3]===true)&&digits(p[0])&&p[0].length<=17&&
    (!i||BigInt(p[0])>BigInt(plot[i-1][0]))&&digits(p[1])&&(p[2]===null||Number.isSafeInteger(p[2])&&p[2]>0));
  return {ownerUid:owner,walletUnits:value.walletUnits,mark:value.mark,basis:value.basis,rows,
    ...(value.basis===null&&value.partial?readPartial(value.partial,BigInt(value.walletUnits)*1000000n):undefined),...(valid?{plot}:{})};
}
