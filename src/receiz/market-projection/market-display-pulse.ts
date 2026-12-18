import {microPulsesFromElapsedUsV124} from '../../../node_modules/@receiz/sdk/dist/v124KaiBridge.generated.js';
import {displayPulse} from '../display-kai';

declare const __BANK_HISTORY_PULSE__:number;

// Only project the existing public pricing model. On an anonymous cold open,
// advance the shipped history's endpoint by the elapsed viewing interval.
// No device date, persisted clock, proof issuance or transaction authority.
export function marketDisplayPulse(previous=0) {
  const current=displayPulse(0);
  if(current || typeof __BANK_HISTORY_PULSE__!=='number')return Math.max(previous,current);
  const elapsedUs=BigInt(Math.round(performance.now()*1000));
  return Math.max(previous,__BANK_HISTORY_PULSE__+Number(microPulsesFromElapsedUsV124(elapsedUs)/1_000_000n));
}
