import {microPulsesFromElapsedUsV124} from '../../../node_modules/@receiz/sdk/dist/v124KaiBridge.generated.js';
import {observedKaiMicro} from '../display-kai';

declare const __BANK_HISTORY_PULSE__:number;

// Only project the existing public pricing model. On an anonymous cold open,
// advance the shipped history's endpoint by the elapsed viewing interval.
// No device date, persisted clock, proof issuance or transaction authority.
export function publicHistoryDisplayMicro() {
  if(typeof __BANK_HISTORY_PULSE__!=='number')return 0n;
  const endpoint=BigInt(__BANK_HISTORY_PULSE__)*1_000_000n;
  // Static previews have no viewing interval. Build duration must not change them.
  if(typeof window==='undefined')return endpoint;
  return endpoint+microPulsesFromElapsedUsV124(BigInt(Math.round(performance.now()*1000)));
}

export function marketDisplayPulse(previous=0) {
  const micro=observedKaiMicro()??publicHistoryDisplayMicro();
  return Math.max(previous,Number(micro/1_000_000n));
}
