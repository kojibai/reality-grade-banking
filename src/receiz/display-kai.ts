import {readKaiExecutionBound} from '../../node_modules/@receiz/sdk/dist/v124Kai.js';

// Observe the shared verifier-owned head. A repaint must never issue a tick.
export function observedKaiMicro():bigint|undefined {
  try { return readKaiExecutionBound('head'); }
  catch (error) {
    if (error instanceof Error && error.message==='KAI_RECONNECT_REQUIRED') return undefined;
    throw error;
  }
}

export function displayPulse(carried:number) {
  const micro=observedKaiMicro();
  return micro===undefined ? carried : Math.max(carried,Number(micro/1_000_000n));
}
