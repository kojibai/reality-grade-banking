import {nativeCurrencyPrice} from '../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import type {HeldDeposit} from './deposit-source';
import type {NativeAssetReceipt} from './native-asset-protocol';

// Small display points on the existing owner snapshot. No extra source reads,
// serialized proof copies or permission to spend from historical positions.
export type CurrencyObservation = Readonly<{
  transactionId:string;
  kind?:string;
  unitCents?:string;
  sourceDigest?:string;
  symbol?:string;
  recipient?:string;
  allocation?:'plan'|'usage';
  side?:'buy'|'sell'|'send';
  moved?:bigint;
  amount?:string;
  kai:string;
  quantity:bigint;
  basis:bigint|null;
  priceMicros?:number;
}>;
export type CurrencySnapshot = readonly NativeAssetReceipt[] & {
  readonly observations?: ReadonlyMap<string, readonly CurrencyObservation[]>;
};

export function appendCurrencyObservation(histories:Map<string,CurrencyObservation[]>, receipt:NativeAssetReceipt){
  const {assetAfter:asset, kaiUPulse:kai, review:{request,terms}}=receipt;
  const rows=histories.get(asset.id)??[];
  const prior=rows.at(-1);
  if(prior&&BigInt(kai)<BigInt(prior.kai))return;
  const quantity=BigInt(asset.ownerQuantityMicro);
  const before=prior?.quantity??0n;
  const side=request.kind==='buy-currency'&&!request.twin?'buy':
    request.kind==='sell-share'&&!request.twin&&request.buyer==='currency-pool'?'sell':
    request.kind==='send-ownership'?'send':undefined;
  const moved='quantityMicro'in request?BigInt(request.quantityMicro):undefined;
  const prepaid='prepaidMicro'in request?BigInt(request.prepaidMicro??'0'):0n;
  const amount=side==='buy'?terms.debitUsdCents:side==='sell'?terms.creditUsdCents:undefined;
  // Only an exact purchase explains a new cost. A transfer or missing
  // opening position never silently grants a zero basis.
  let basis:bigint|null=null;
  if(quantity===0n)basis=0n;
  else if(quantity===before)basis=prior?.basis??null;
  else if(request.kind==='buy-currency'&&!request.twin&&quantity-before===BigInt(request.quantityMicro)
    &&(!prior||prior.basis!==null)&&BigInt(terms.debitUsdCents)>0n){
    basis=(prior?.basis??0n)+BigInt(terms.debitUsdCents);
  }else if(quantity<before&&prior?.basis!=null&&side&&moved!==undefined&&before-quantity===moved-prepaid){
    basis=(prior.basis*quantity+before/2n)/before;
  }
  const kind=request.kind==='sell-share'?'sell-currency':request.kind==='book-currency-service'?request.placement.kind:request.kind;
  rows.push({transactionId:receipt.transactionId,side,moved,amount,kai,quantity,basis,
    kind:'asset.'+kind,sourceDigest:receipt.nativeAssetSourceSha256,
    symbol:request.kind==='issue-currency'?request.definition.symbol:prior?.symbol,
    recipient:request.kind==='send-ownership'?request.recipient:undefined,
    allocation:'twin'in request&&request.twin?request.kind==='buy-currency'?'plan':'usage':undefined,
    unitCents:asset.currency&&nativeCurrencyPrice(asset.currency),priceMicros:terms.neuronQuote?.priceMicros});
  if(!prior)histories.set(asset.id,rows);
}

// A newer market head can leave the owner's units unchanged. Only carry
// cost through the selected holding's last recorded quantity change when
// that change binds to the purchase source. Equal balances alone do not.
export function positionBasis(last:CurrencyObservation|undefined,kai:string|undefined,quantity:bigint,holding?:HeldDeposit){
 if(last?.basis==null||last.quantity!==quantity||!kai)return null;
 if(last.kai===kai)return last.basis;
 const asset=holding?.nativeAsset,change=holding?.currencyPositions?.at(-1);
 return asset?.custody==='connected-wallet'&&asset.sourceKaiUPulse===kai&&BigInt(last.kai)<BigInt(kai)
   &&change?.kai===last.kai&&change.head===last.sourceDigest&&BigInt(change.quantity)===quantity
   ?last.basis:null;
}

// A signed position is an observation, never an inferred trade or receipt.
// Use the exact quantities between locally executed operations as well.
export type CurrencyPositionPoint = Readonly<{kai:string;quantity:string;head:string}>;
export function positionHistory(history:readonly CurrencyObservation[]|undefined,source?:HeldDeposit){
 let changes=source?.currencyPositions;
 if(!changes?.length){
   // The selector omits the redundant list for a single position. Once
   // a later receipt arrives, the holding itself is a historical point.
   const asset=source?.nativeAsset,last=history?.at(-1);
   if(!last||asset?.custody!=='connected-wallet'||!asset.currency||!source?.executionDigest||
      BigInt(asset.sourceKaiUPulse)>=BigInt(last.kai))return history;
   changes=[{kai:asset.sourceKaiUPulse,quantity:asset.quantityMicro,head:source.executionDigest}];
 }
 const result:CurrencyObservation[]=[];
 let i=0;
 for(const point of changes){
   while(history&&i<history.length&&BigInt(history[i].kai)<BigInt(point.kai))result.push(history[i++]);
   if(history?.[i]?.kai===point.kai)continue;
   const prior=result.at(-1);
   const quantity=BigInt(point.quantity);
   if(prior?.quantity===quantity)continue;
   result.push({kai:point.kai,transactionId:point.head,quantity,basis:null});
 }
 if(history)while(i<history.length)result.push(history[i++]);
 return result;
}
