export type TwinCreditFunding={quote:{schema:'receiz.usage.reserve-purchase.quote.v1'|'receiz.usage.balance-purchase.quote.v1';fundingPolicy?:'reserve-settlement-card';reserveContributionUsdCents?:string;settlementContributionUsdCents?:string;ownerUserId:string;clientOperationId:string;neuronPriceMicros?:number;neuronPulse?:number;credits:string;amountUsdCents:string;expiresAt:string;bankContributionUsdCents:string;cardShortfallUsdCents:string;minimumCardDepositUsdCents:'50';exactCardDepositAvailable:boolean};purchase?:{status:'ready'|'awaiting_funding'|'quote_expired'|'completed';purchasedCredits?:string;amountUsdCents?:string;walletDebitId?:string;bucketId?:string;cardShortfallUsdCents?:string}};
export function validNeuronQuantity(q:{credits:string;amountUsdCents:string;neuronPriceMicros?:number;neuronPulse?:number}){
 if(q.neuronPulse===undefined&&q.neuronPriceMicros===undefined)return q.credits===q.amountUsdCents;
 const price=q.neuronPriceMicros;
 return typeof price==='number'&&Number.isSafeInteger(price)&&price>=2000&&Number.isSafeInteger(q.neuronPulse)&&Number(q.neuronPulse)>0&&
   /^[1-9]\d{0,5}$/.test(q.credits)&&/^[1-9]\d{0,5}$/.test(q.amountUsdCents)&&
   BigInt(q.credits)===BigInt(q.amountUsdCents)*10000n/BigInt(price);
}
export function readTwinCreditFunding(raw:unknown,owner:string,operationId:string):TwinCreditFunding{
 const value=raw as TwinCreditFunding,q=value?.quote,p=value?.purchase;
 if(!q||!['receiz.usage.reserve-purchase.quote.v1','receiz.usage.balance-purchase.quote.v1'].includes(q.schema)||q.ownerUserId!==owner||q.clientOperationId!==operationId||!Number.isFinite(Date.parse(q.expiresAt))||![q.credits,q.amountUsdCents,q.bankContributionUsdCents,q.cardShortfallUsdCents].every(v=>typeof v==='string'&&/^(0|[1-9]\d{0,6})$/.test(v))||!validNeuronQuantity(q)||BigInt(q.amountUsdCents)<1000n||BigInt(q.amountUsdCents)>100000n||BigInt(q.bankContributionUsdCents)+BigInt(q.cardShortfallUsdCents)!==BigInt(q.amountUsdCents)||q.minimumCardDepositUsdCents!=='50'||q.exactCardDepositAvailable!==(q.cardShortfallUsdCents==='0'||BigInt(q.cardShortfallUsdCents)>=50n))throw Error('CREDIT_FUNDING_INVALID');
 if(q.schema==='receiz.usage.balance-purchase.quote.v1'&&(q.fundingPolicy!=='reserve-settlement-card'||![q.reserveContributionUsdCents,q.settlementContributionUsdCents].every(v=>typeof v==='string'&&/^(0|[1-9]\d{0,6})$/.test(v))||BigInt(q.reserveContributionUsdCents!)+BigInt(q.settlementContributionUsdCents!)!==BigInt(q.bankContributionUsdCents)))throw Error('CREDIT_FUNDING_INVALID');
 if(p&&(!['ready','awaiting_funding','quote_expired','completed'].includes(p.status)||p.status==='completed'&&(p.amountUsdCents!==q.amountUsdCents||p.purchasedCredits!==q.credits||typeof p.walletDebitId!=='string'||typeof p.bucketId!=='string')))throw Error('CREDIT_PURCHASE_UNCONFIRMED');return value;
}
export const creditFundingDollars=(cents:string)=>`${BigInt(cents)/100n}.${(BigInt(cents)%100n).toString().padStart(2,'0')}`;

export function creditFundingCents(amount:string){if(!/^\d{1,4}(?:\.\d{1,2})?$/.test(amount))throw Error('CREDIT_AMOUNT_INVALID');const [whole,fraction='']=amount.split('.');return String(BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0')));}
