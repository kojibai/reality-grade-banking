import {inspectNeuronTradeQuote, type NeuronTradeQuote} from '../../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import type {NativeAssetRequest} from './native-asset-protocol';

type Gap = Readonly<{
  requestId:string; keyId:string; assetId:string; quantityMicro:string;
  reserveCents:string; settlementCents:string; shortfallCents:string;
  expiresAtKaiUPulse:number; quote:NeuronTradeQuote;
}>;

// This is only a reason to offer a Wallet deposit. A funded purchase always
// goes through native preparation, consent and receipt verification again.
export class NeuronFundingGap extends Error {
  constructor(readonly funding:Gap) { super('BANK_ASSET_NEURON_WALLET_SHORTFALL'); }
}

export function readNeuronGap(error:unknown, request:NativeAssetRequest, keyId:string):NeuronFundingGap|null {
  const response=error as {status?:number;payload?:{error?:string;funding?:Gap}}|null;
  if (request.kind!=='buy-currency'||request.twin||!('assetId' in request)||response?.status!==409||
      response.payload?.error!=='BANK_ASSET_NEURON_WALLET_SHORTFALL') return null;
  const f=response.payload.funding;
  if (!f||f.requestId!==request.requestId||f.keyId!==keyId||f.assetId!==request.assetId||
      f.quantityMicro!==request.quantityMicro||!Number.isSafeInteger(f.expiresAtKaiUPulse)||
      ![f.reserveCents,f.settlementCents,f.shortfallCents].every(v=>typeof v==='string'&&/^(0|[1-9]\d{0,24})$/.test(v))) return null;
  try {
    const quote=inspectNeuronTradeQuote(f.quote,request.quantityMicro,true);
    if (BigInt(f.shortfallCents)<=0n||
        BigInt(f.reserveCents)+BigInt(f.settlementCents)+BigInt(f.shortfallCents)!==BigInt(quote.totalCents)) return null;
    return new NeuronFundingGap(Object.freeze({...f,quote}));
  } catch { return null; }
}
