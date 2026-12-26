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
  // Only mixed positions need a separate numerator and denominator.
  partial?:Readonly<{quantity:bigint;cost:bigint}>;
  prepaid?:bigint;
  priceMicros?:number;
}>;
export type CurrencySnapshot = readonly NativeAssetReceipt[] & {
  readonly observations?: ReadonlyMap<string, readonly CurrencyObservation[]>;
};

// Fold owner-bound debits into the exact post-operation position. Use the
// same proportional reduction for the paid units and their remaining cost.
// A receipt can follow an incoming transfer absent from the local receipts.
function withPurchaseCost(prior:CurrencyObservation|undefined,point:CurrencyObservation):CurrencyObservation{
  const {quantity,side,moved,amount}=point;
  if(!quantity)return {...point,basis:0n,partial:undefined};
  const previous=prior?.quantity??0n;
  let paid=prior?.partial?.quantity??(prior?.basis!=null?previous:0n);
  let cost=prior?.partial?.cost??prior?.basis??0n;
  const buy=side==='buy'&&moved&&moved<=quantity&&amount&&BigInt(amount)>0n?moved:0n;
  const out=(side==='sell'||side==='send')&&moved?moved-(point.prepaid??0n):0n;
  // For a send, the prepaid component never left Wallet. Reconcile the
  // signed opening quantity before applying the recorded operation once.
  const before=quantity-buy+out;
  if(before<previous){
    paid=(paid*before+previous/2n)/previous;
    cost=(cost*before+previous/2n)/previous;
  }
  if(out>0n){
    paid=(paid*quantity+before/2n)/before;
    cost=(cost*quantity+before/2n)/before;
  }
  if(buy){
    paid+=buy;
    cost+=BigInt(amount!);
  }
  if(paid===quantity)return {...point,basis:cost,partial:undefined};
  return {...point,basis:null,partial:paid?{quantity:paid,cost}:undefined};
}

export function appendCurrencyObservation(histories:Map<string,CurrencyObservation[]>, receipt:NativeAssetReceipt){
  const {assetAfter:asset, kaiUPulse:kai, review:{request,terms}}=receipt;
  const rows=histories.get(asset.id)??[];
  const prior=rows.at(-1);
  if(prior&&BigInt(kai)<BigInt(prior.kai))return;
  if(prior&&prior.transactionId===receipt.transactionId&&prior.sourceDigest&&
     prior.sourceDigest===receipt.nativeAssetSourceSha256&&prior.kai===kai)return;
  const quantity=BigInt(asset.ownerQuantityMicro);
  const side=request.kind==='buy-currency'&&!request.twin?'buy':
    request.kind==='sell-share'&&!request.twin&&request.buyer==='currency-pool'?'sell':
    request.kind==='send-ownership'?'send':undefined;
  const moved='quantityMicro'in request?BigInt(request.quantityMicro):undefined;
  const prepaid='prepaidMicro'in request?BigInt(request.prepaidMicro??'0'):0n;
  const amount=side==='buy'?terms.debitUsdCents:side==='sell'?terms.creditUsdCents:undefined;
  const kind=request.kind==='sell-share'?'sell-currency':request.kind==='book-currency-service'?request.placement.kind:request.kind;
  rows.push(withPurchaseCost(prior,{transactionId:receipt.transactionId,side,moved,amount,kai,quantity,basis:null,
    ...(prepaid?{prepaid}:{}),
    kind:'asset.'+kind,sourceDigest:receipt.nativeAssetSourceSha256,
    symbol:request.kind==='issue-currency'?request.definition.symbol:prior?.symbol,
    recipient:request.kind==='send-ownership'?request.recipient:undefined,
    allocation:'twin'in request&&request.twin?request.kind==='buy-currency'?'plan':'usage':undefined,
    unitCents:asset.currency&&nativeCurrencyPrice(asset.currency),priceMicros:terms.neuronQuote?.priceMicros}));
  if(!prior)histories.set(asset.id,rows);
}

// A newer market head can leave the owner's units unchanged. Only carry
// cost through the selected holding's last recorded quantity change when
// that change binds to the purchase source. Equal balances alone do not.
export function positionBasis(last:CurrencyObservation|undefined,kai:string|undefined,quantity:bigint,holding?:HeldDeposit){
 if(!last||last.quantity!==quantity||!kai)return null;
 const cost=last.partial?.cost??last.basis;
 if(last.kai===kai)return cost;
 const asset=holding?.nativeAsset,change=holding?.currencyPositions?.at(-1);
 return asset?.custody==='connected-wallet'&&asset.sourceKaiUPulse===kai&&BigInt(last.kai)<BigInt(kai)
   &&change?.kai===last.kai&&change.head===last.sourceDigest&&BigInt(change.quantity)===quantity
   ?cost:null;
}

// A signed position is an observation, never an inferred trade or receipt.
// Use the exact quantities between locally executed operations as well.
export type CurrencyPositionPoint = Readonly<{kai:string;quantity:string;head:string}>;
export function positionHistory(history:readonly CurrencyObservation[]|undefined,source?:HeldDeposit){
 let changes=source?.currencyPositions;
 if(!changes?.length){
   // The selector omits the list for a single signed position. It can
   // precede a receipt or show a later incoming transfer.
   const asset=source?.nativeAsset,last=history?.at(-1);
   if(!last||asset?.custody!=='connected-wallet'||!asset.currency||!source?.executionDigest||
      asset.sourceKaiUPulse===last.kai||BigInt(asset.sourceKaiUPulse)>BigInt(last.kai)&&
      BigInt(asset.quantityMicro)===last.quantity)return history;
   changes=[{kai:asset.sourceKaiUPulse,quantity:asset.quantityMicro,head:source.executionDigest}];
 }
 let result:CurrencyObservation[]|undefined;
 let i=0;
 function append(point:CurrencyObservation){
   // Only replay the suffix affected by a newly observed position. The
   // original receipt snapshot stays immutable for other account views.
   if(result)result.push(point.kind?withPurchaseCost(result.at(-1),point):point);
 }
 for(const point of changes){
   while(history&&i<history.length&&BigInt(history[i].kai)<BigInt(point.kai))append(history[i++]);
   if(history?.[i]?.kai===point.kai)continue;
   const prior=result?result.at(-1):history?.[i-1];
   const quantity=BigInt(point.quantity);
   if(prior?.quantity===quantity)continue;
   result??=history?.slice(0,i)??[];
   result.push(withPurchaseCost(prior,{kai:point.kai,transactionId:point.head,sourceDigest:point.head,quantity,basis:null}));
 }
 if(!result)return history;
 if(history)while(i<history.length)append(history[i++]);
 return result;
}
