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

// Display projection only. Never install a display value into the SDK.
// Across a suspended or missing counter, only a newer observation can fill the gap.
export function liveDisplaySource(initialPulse?:number) {
  let start=performance.now();
  const held=initialPulse!==undefined&&Number.isSafeInteger(initialPulse)&&initialPulse>=0
    ? BigInt(initialPulse)*1_000_000n : undefined;
  if(typeof window==='undefined') {
    const snapshot=held??publicHistoryDisplayMicro();
    return () => snapshot;
  }
  // Currency charts use zero for identical static and hydration frames.
  // Once active, start them at the shared reading or the shipped history.
  let anchor=held===undefined||held===0n ? observedKaiMicro()??publicHistoryDisplayMicro() : held;
  return (carried?:number) => {
    const now=performance.now();
    const elapsed=microPulsesFromElapsedUsV124(BigInt(Math.round(Math.max(0,now-start)*1000)));
    const local=anchor+elapsed, observed=observedKaiMicro();
    const next=carried!==undefined&&Number.isSafeInteger(carried)&&carried>=0
      ? BigInt(carried)*1_000_000n : undefined;
    const latest=next!==undefined&&(observed===undefined||next>observed)?next:observed;
    if(latest!==undefined&&latest>local){
      anchor=latest;
      start=now;
      return latest;
    }
    return local;
  };
}
