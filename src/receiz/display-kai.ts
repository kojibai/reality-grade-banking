import {prepareReceizKai,readKaiExecutionBound,receizKaiNow,restoreOfflineKai} from '../../node_modules/@receiz/sdk/dist/v124Kai.js';

const reconnect=(error:unknown)=>error instanceof Error && error.message==='KAI_RECONNECT_REQUIRED';

// Controls that depend on a deadline retain the strict execution boundary.
export function executionPulse(carried:number) {
  try { return Math.max(carried,Number(readKaiExecutionBound('head')/1_000_000n)); }
  catch (error) { if (!reconnect(error)) throw error; return carried; }
}

// Never issue a tick on repaint. A restarted reader with a verified receipt
// can project this session locally even when the execution head is unavailable.
export function observedKaiMicro():bigint|undefined {
  try { return readKaiExecutionBound('head'); }
  catch (error) { if (!reconnect(error)) throw error; }
  try { return BigInt(receizKaiNow({scope:'local'}).uPulse); }
  catch (error) { if (!reconnect(error)) throw error; }
}

export function displayPulse(carried:number) {
  const micro=observedKaiMicro();
  return micro===undefined ? carried : Math.max(carried,Number(micro/1_000_000n));
}

// Reuse the SDK's admitted observation and its single in-flight cold restore.
// Only a view that requires a coordinate and has none asks for a fresh head.
export async function restoreDisplayKai() {
  if (observedKaiMicro()===undefined) await restoreOfflineKai();
}
export async function prepareDisplayKai() {
  await restoreDisplayKai();
  if (observedKaiMicro()===undefined) await prepareReceizKai();
}

export function displayCoordinate() {
  const uPulse=observedKaiMicro();
  if (uPulse===undefined) throw Error('KAI_RECONNECT_REQUIRED');
  return {pulse:Number(uPulse/1_000_000n),uPulse};
}
