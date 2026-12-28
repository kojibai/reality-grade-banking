import {receiptCurrencyLabel} from '../assets/useHeldCurrencyReceipts';
import type {CurrencySnapshot} from '../../receiz/currency-observations';
import type {HeldDeposit} from '../../receiz/deposit-source';
import {walletPointTime} from '../../receiz/wallet-series';
import {mergePublicRecords,type PublicRecord} from '../../receiz/public-network';
import {readPublicCurrencyActivity} from '../../receiz/currency-ledger-view';
import {ledgerRecordTitle} from '../../receiz/ledger-payment-records';

// Only the private view consumes these compact fields from the already
// admitted receipts. No proof bytes, private payloads or balance guesses.
export function includeCurrencyReceipts(records:PublicRecord[],receipts:CurrencySnapshot,sources:readonly HeldDeposit[]){
 const histories=receipts.observations;
 if(!histories?.size)return records;
 const symbols=new Map<string,string>();
 for(const {nativeAsset:a} of sources)if(a?.currency)symbols.set(a.assetId,a.symbol);
 for(const receipt of receipts){
   const id=receipt.assetAfter.id;
   if(!symbols.has(id))symbols.set(id,receiptCurrencyLabel(receipt).symbol);
 }
 const existing=new Map<string,PublicRecord>();
 for(const r of records)if(r.authority==='account-source-projection'&&r.kind.startsWith('asset.')){
   existing.set(r.sourceId,r);
   if(r.evidence.nativeAssetSourceSha256)existing.set(r.evidence.nativeAssetSourceSha256,r);
   if(r.evidence.entryHash)existing.set(r.evidence.entryHash,r);
 }
 const additions:PublicRecord[]=[];
 for(const [assetId,history] of histories){
   for(const point of history){
     const {transactionId:sourceId,kind,unitCents,amount,side,kai,moved,allocation}=point;
     if(!sourceId||!kind||!unitCents)continue;
     const known=existing.get(sourceId)??(point.sourceDigest?existing.get(point.sourceDigest):undefined);
     const previous=readPublicCurrencyActivity(known?.details?.currency);
     if(previous&&(previous.assetId!==assetId||previous.quantityMicro&&
       (previous.tradeUsdCents!==undefined||!amount)))continue;
     const symbol=point.symbol??previous?.symbol??symbols.get(assetId);
     const event=allocation??(symbol==='NEU'&&(side==='buy'||side==='sell')?side:undefined);
     if(previous&&!moved)continue;
     const instrument=readPublicCurrencyActivity({assetId,symbol,priceUsdCentsPerUnit:unitCents,
       ...(event?{neuronEvent:event}:{}),...(moved?{quantityMicro:String(moved)}:{}),
       ...(amount!=null?{tradeUsdCents:amount}:{})});
     if(known&&(known.kind!==kind||known.accountFlowConflict||
       known.evidence.nativeAssetSourceSha256&&point.sourceDigest&&known.evidence.nativeAssetSourceSha256!==point.sourceDigest||
       previous&&(!instrument||previous.symbol!==instrument.symbol||previous.priceUsdCentsPerUnit!==instrument.priceUsdCentsPerUnit||
        previous.quantityMicro&&previous.quantityMicro!==instrument.quantityMicro||
        previous.tradeUsdCents&&previous.tradeUsdCents!==instrument.tradeUsdCents||
        previous.neuronEvent&&previous.neuronEvent!==instrument.neuronEvent||previous.pulsesPerUnit)||
       side==='send'&&known.accountFlow==='in'||
       known.kaiUpulse&&known.kaiUpulse!==kai&&(!point.sourceDigest||known.evidence.nativeAssetSourceSha256!==point.sourceDigest)||known.details?.assetId&&known.details.assetId!==assetId))continue;
     const details={...known?.details,assetId,...(instrument?{currency:instrument}:{})};
     if(known){
       additions.push({...known,details,...(side==='send'&&!known.accountFlow?{accountFlow:'out' as const}:{})});
       continue;
     }
     let time=null;
     try{time=walletPointTime(kai);}catch{ /* The exact coordinate is still carried. */ }
     const record:PublicRecord={id:'actions:'+sourceId,source:'actions',sourceId,kind,kaiUpulse:kai,
       title:kind,detail:'Wallet receipt',actor:null,amountUsdCents:amount??null,pulse:String(BigInt(kai)/1000000n),
       time,sourceUrl:null,authority:'account-source-projection',details,
       evidence:point.sourceDigest?{nativeAssetSourceSha256:point.sourceDigest}:{},
       ...(side==='send'?{accountFlow:'out',recipient:point.recipient}:{})};
     record.title=ledgerRecordTitle(record);
     additions.push(record);
   }
 }
 return additions.length?mergePublicRecords(records,additions):records;
}
