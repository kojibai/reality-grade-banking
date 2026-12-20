import type {NativeAssetReceipt} from './native-asset-protocol';

// Small display points on the existing owner snapshot. No extra source reads,
// serialized proof copies or permission to spend from historical positions.
export type CurrencyObservation = Readonly<{
  transactionId:string;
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
  const moved=side&&'quantityMicro'in request?BigInt(request.quantityMicro):undefined;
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
  }else if(quantity<before&&prior?.basis!=null&&moved!==undefined&&before-quantity===moved-prepaid){
    basis=(prior.basis*quantity+before/2n)/before;
  }
  rows.push({transactionId:receipt.transactionId,side,moved,amount,kai,quantity,basis,priceMicros:terms.neuronQuote?.priceMicros});
  if(!prior)histories.set(asset.id,rows);
}
