/** Bounded, owner-scoped presentation only. Never retains an executable
 * source, credential, receipt, history or transaction instruction. */
export type CurrencyDisplay={
  ownerUid:string;
  walletUnits:string;
  mark?:number;
  basis:string|null;
  rows:{id:string;title:string;symbol:string;quantity:string;kai:string;price:string;basis:string|null}[];
};
const digits=(value:unknown):value is string=>typeof value==='string'&&/^(0|[1-9]\d{0,59})$/.test(value);
const basis=(value:unknown)=>value===null||digits(value);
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
    rows.push({id,title,symbol,quantity,kai,price,basis:cost});
  }
  return {ownerUid:owner,walletUnits:value.walletUnits,mark:value.mark,basis:value.basis,rows};
}
