import {spotlightGovernance} from '../../receiz/public-asset-page';
import {useEffect, useState, useMemo} from 'react';
import type {NativeAssetReceipt} from '../../receiz/native-asset-protocol';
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

export function useHeldCurrencyReceipts(identity: OpenIdentity, active: boolean) {
  const source = identity.connectedCurrencyReceipts;
  // Snapshot once per activation, including when another panel advanced it.
  const frame=useMemo(()=>({source,receipts:source?.known()??null,settled:false}),[source,active]);
  const [view,setView] = useState({...frame,frame});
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
  const receipts = view.frame===frame ? view.receipts : frame.receipts ?? (view.source===source ? view.receipts : null);
  return {receipts: receipts ?? noReceipts, ready: !source || receipts != null || view.source === source && view.settled};
}
