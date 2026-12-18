import {receizKaiNow} from '../../node_modules/@receiz/sdk/dist/v124Kai.js';

// A missing observation cannot move a held display or authorize an action.
// Actions use the SDK directly and require a verified coordinate.
export function displayPulse(carried: number) {
  try { return Math.max(carried,receizKaiNow().pulse); }
  catch (error) {
    if (error instanceof Error && error.message==='KAI_RECONNECT_REQUIRED') return carried;
    throw error;
  }
}
