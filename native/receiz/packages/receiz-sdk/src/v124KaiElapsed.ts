import { installedPublicLedger } from "./installedPublicLedger.generated.js";

// An installed Ledger supplies the absolute coordinate. performance.now()
// measures only the elapsed interval in this runtime, including time before
// lazy imports. Use the same origin in the app and in the packaged SDK.
export const installedKaiUpulse = installedPublicLedger && BigInt(installedPublicLedger.kaiUpulse);

// The only time operand here is displacement within this runtime.
export function bindKaiElapsedUs(): () => bigint {
  const counter = globalThis.performance.now.bind(globalThis.performance);
  return () => {
    const elapsed = counter();
    const whole = Math.trunc(elapsed);
    if (!Number.isSafeInteger(whole) || elapsed < 0) throw new TypeError("V124_KAI_NOW_SAMPLE_INVALID");
    return BigInt(whole) * 1000n + BigInt(Math.round((elapsed - whole) * 1000));
  };
}
