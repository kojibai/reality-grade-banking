import type {HeldDeposit} from '../../receiz/deposit-source';
import type {CurrencySendSource} from './CurrencySend';
import {spotlightGovernance} from '../../receiz/public-asset-page';
import {useEffect, useState, useMemo} from 'react';
import type {NativeAssetReceipt} from '../../receiz/native-asset-protocol';
import type {PublicMarketItem} from '../../receiz/public-market';
import type {OpenIdentity} from '../../receiz/native-identity';

// A name is optional presentation. Only an admitted receipt supplies the
// asset ID, quantity and source for review, even when no catalog is available.
export function receiptCurrencyLabel(receipt:NativeAssetReceipt){
  const {id,currency}=receipt.assetAfter;
  if(receipt.review.request.kind==='issue-currency')return receipt.review.request.definition;
  if(id===spotlightGovernance.assetId)return {symbol:'SPT',name:'Spotlight Credit'};
  if(currency?.policy.kind==='fixed-reserve-pool'&&currency.policy.neuronSpreadBps===50)return {symbol:'NEU',name:'Neuron'};
  return {symbol:'units',name:'Currency · '+id.slice(0,8)+'…'+id.slice(-6)};
}

const noReceipts: readonly NativeAssetReceipt[] = [];

export function useHeldCurrencyReceipts(identity: OpenIdentity|undefined, active: boolean) {
  const source = identity?.connectedCurrencyReceipts;
  // Snapshot once per activation, including when another panel advanced it.
  const frame=useMemo(()=>({}),[source,active]);
  const [view,setView] = useState(()=>({source,receipts:source?.known()??null,settled:false,frame}));
  useEffect(() => {
    if (!active || !source) return;
    let open = true;
    const read = () => {
      void source.read().then(receipts => {
        if (open) setView(previous => previous.frame===frame && previous.receipts === receipts && previous.settled
          ? previous : {source, frame, receipts, settled: true});
      }).catch(() => {
        if (open) setView(previous => ({source, frame, receipts: previous.source === source ? previous.receipts : source.known(), settled: true}));
      });
    };
    read();
    addEventListener('bankeiz:currency-receipts', read);
    return () => {
      open = false;
      removeEventListener('bankeiz:currency-receipts', read);
    };
  }, [active, source, frame]);
  const receipts = view.frame===frame ? view.receipts : source?.known() ?? (view.source===source ? view.receipts : null);
  return {receipts: receipts ?? noReceipts, ready: !source || receipts != null || view.source === source && view.settled};
}

// Discovery is not a holding. A creator can open the verified listing to
// acquire units, but only the custody reader can supply a sendable quantity.
export function issuedCurrencyListings(accountUid:string|null|undefined,market:readonly PublicMarketItem[],showcase:readonly PublicMarketItem[]){
 const issued=new Map<string,PublicMarketItem>();
 if(accountUid)for(const items of [market,showcase])for(const item of items){
  const asset=item.nativeAsset;
  if(!asset?.currency||issued.has(asset.id))continue;
  const owner=item.ownerIdentity?.userId,admitted=item.admittedOwnerUserId;
  if((owner??admitted)===accountUid&&(!admitted||admitted===accountUid))issued.set(asset.id,item);
 }
 return issued;
}

// A feed can identify the market, never the owner's units. With no feed,
// only an unambiguous held instrument can open a transfer or sale review.
export function heldNeuronPosition(sources:readonly HeldDeposit[],receipts:readonly NativeAssetReceipt[],marketId?:string){
 let id=marketId;
 if(!id){
  for(const source of sources){
   const asset=source.nativeAsset,policy=asset?.currency?.policy;
   if(asset?.symbol!=='NEU'||policy?.kind!=='fixed-reserve-pool'||policy.neuronSpreadBps!==50)continue;
   if(id&&id!==asset.assetId)return;
   id=asset.assetId;
  }
  for(const {assetAfter:asset} of receipts){
   const policy=asset.currency?.policy;
   if(policy?.kind!=='fixed-reserve-pool'||policy.neuronSpreadBps!==50)continue;
   if(id&&id!==asset.id)return;
   id=asset.id;
  }
 }
 if(!id)return;
 const held=sources.find(s=>s.nativeAsset?.assetId===id);
 const asset=held?.nativeAsset;
 let receipt:NativeAssetReceipt|undefined;
 for(const r of receipts)if(r.assetAfter.id===id&&(!receipt||BigInt(r.kaiUPulse)>BigInt(receipt.kaiUPulse)))receipt=r;
 let source:CurrencySendSource;
 if(receipt&&(!asset||BigInt(receipt.kaiUPulse)>BigInt(asset.sourceKaiUPulse))){
  if(receiptCurrencyLabel(receipt).symbol!=='NEU')return;
  source={receipt,symbol:'NEU',title:'Neuron'};
 }else{
  if(!held?.executionDigest||!asset||asset.symbol!=='NEU')return;
  source={...held,executionDigest:held.executionDigest,nativeAsset:asset};
 }
 const current='receipt'in source?source.receipt.assetAfter:source.nativeAsset;
 const policy=current.currency?.policy;
 if(current.status!=='active'||policy?.kind!=='fixed-reserve-pool'||policy.neuronSpreadBps!==50)return;
 const quantity='ownerQuantityMicro'in current?current.ownerQuantityMicro:current.quantityMicro;
 // A newer receipt selects the current spendable position. The prior
 // connected holding still carries this Wallet's earlier quantity changes.
 const historySource=asset?.custody==='connected-wallet'&&asset.symbol==='NEU'?held:undefined;
 return {id,quantity,supplyMicro:current.supplyMicro,source,historySource};
}
