import { inspectNativeCurrency } from '../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import {inspectNativeAssetFundingComponents} from './native-asset-components.ts';
export {inspectNativeAssetFundingComponents,type NativeAssetFundingComponent} from './native-asset-components.ts';

const fail=():never=>{throw Error('BANK_ASSET_BACKING_INVALID');};
export function inspectNativeAssetBacking(input:unknown):void{
 if(!input||typeof input!=='object'||Array.isArray(input))fail();const v=input as Record<string,unknown>;
 // The primary liquidity is separately conserved and grants no legacy
 // whole-supply redemption right or backed-asset claim.
 if(Object.hasOwn(v,'currency')){
  if(v.status!=='active'||v.backingRail!=='reserve'||v.backingUsdCents!=='0'||v.backingPhiMicro!=='0'||Object.hasOwn(v,'backingComponents'))fail();
  inspectNativeCurrency(v.currency,v.supplyMicro);return;
 }
 // Historical encodings are inspected by their original reader; do not add
 // fields or impose the new component encoding on a retained signed record.
 if(!Object.hasOwn(v,'backingComponents')){if(v.backingRail!=='reserve'&&v.backingRail!=='settlement')fail();return;}
 if(!['reserve','settlement','composite'].includes(String(v.backingRail))||!['active','redeemed'].includes(String(v.status)))fail();
 const components=inspectNativeAssetFundingComponents(v.backingComponents,{amountUsdCents:v.backingUsdCents as string,amountPhiMicro:v.backingPhiMicro as string},v.status==='redeemed');
 if(v.status==='redeemed'){if(components.length||v.backingUsdCents!=='0'||v.backingPhiMicro!=='0')fail();}
 else if(v.backingRail!==(components.length===2?'composite':components[0]?.rail))fail();
}
