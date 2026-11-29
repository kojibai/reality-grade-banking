import {useEffect, useState} from 'react';
import type {NativeAssetReceipt} from '../../receiz/native-asset-protocol';
import type {OpenIdentity} from '../../receiz/native-identity';

const noReceipts: readonly NativeAssetReceipt[] = [];

export function useHeldCurrencyReceipts(identity: OpenIdentity, active: boolean) {
  const source = identity.connectedCurrencyReceipts;
  const [view,setView] = useState(() => ({source, receipts: source?.known() ?? null, settled: false}));
  useEffect(() => {
    if (!active || !source) return;
    let open = true;
    const read = () => {
      void source.read().then(receipts => {
        if (open) setView(previous => previous.source === source && previous.receipts === receipts && previous.settled
          ? previous : {source, receipts, settled: true});
      }).catch(() => {
        if (open) setView(previous => ({source, receipts: previous.source === source ? previous.receipts : source.known(), settled: true}));
      });
    };
    read();
    addEventListener('bankeiz:currency-receipts', read);
    return () => {
      open = false;
      removeEventListener('bankeiz:currency-receipts', read);
    };
  }, [active, source]);
  const receipts = view.source === source ? view.receipts : source?.known();
  return {receipts: receipts ?? noReceipts, ready: !source || receipts != null || view.source === source && view.settled};
}
