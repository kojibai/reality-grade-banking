/** Closed data inspection beneath the existing native financial source.
 * This does not admit funds, identity, signatures or an execution outcome. */
export type NativeAssetFundingComponent=Readonly<{rail:'reserve'|'settlement';amountUsdCents:string;amountPhiMicro:string}>;
const fail=():never=>{throw Error('BANK_ASSET_BACKING_INVALID');};
const number=(v:unknown):bigint=>{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/u.test(v))return fail();const n=BigInt(v);if(n>9223372036854775807n)return fail();return n;};
export function inspectNativeAssetFundingComponents(input:unknown,totals:Readonly<{amountUsdCents:string;amountPhiMicro:string}>,allowEmpty=false,allowZeroSettlementQuote=false):readonly NativeAssetFundingComponent[]{
 if(!Array.isArray(input))return fail();if(input.length>2||!allowEmpty&&input.length===0)fail();
 let cents=0n,phi=0n,prior=-1;
 for(const v of input){
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='amountPhiMicro,amountUsdCents,rail')fail();
  const order=v.rail==='reserve'?0:v.rail==='settlement'?1:-1;if(order<=prior)fail();prior=order;
  const c=number(v.amountUsdCents),p=number(v.amountPhiMicro);if((c===0n&&(!allowZeroSettlementQuote||v.rail!=='settlement'))||p===0n)fail();cents+=c;phi+=p;
 }
 if(cents!==number(totals.amountUsdCents)||phi!==number(totals.amountPhiMicro))fail();
 return structuredClone(input) as NativeAssetFundingComponent[];
}
