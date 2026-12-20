import { GENESIS_TS, microPulsesFromElapsedUsV124 } from "../../../packages/receiz-sdk/src/v124KaiBridge.generated";
import { readRecoveredExecutionKai } from "../../../packages/receiz-sdk/src/v124Kai";
import { hasSelectedKaiRecovery, recoveredKai } from "../../../packages/receiz-sdk/src/kaiRecovery";
import { bindKaiElapsedUs, installedKaiUpulse } from "../../../packages/receiz-sdk/src/v124KaiElapsed";

// Use the SDK projection generated from the frozen Kai-Klok arithmetic.
// Importing the full UI clock here would start its default epoch reader.
function createLiveSource() {
  const elapsedUs = bindKaiElapsedUs();
  // Preserve the existing Node application bootstrap for unrelated server
  // jobs. Neither the signed head endpoint nor the browser uses this input.
  let serverOrigin: { us: bigint; fraction: number } | undefined;
  function nowMicroPulses() {
    if (installedKaiUpulse !== undefined) return installedKaiUpulse + microPulsesFromElapsedUsV124(elapsedUs());
    // The selected, verified Ledger also prepares the server SDK. Do not
    // project a different coordinate for that same custody on the app side.
    const micro = readRecoveredExecutionKai() ?? recoveredKai();
    if (micro !== undefined) return micro;
    if (hasSelectedKaiRecovery()) throw Error("KAI_RECONNECT_REQUIRED");
    if (typeof window === "undefined" && typeof process !== "undefined" && process.versions?.node) {
      if (!serverOrigin) {
        const origin = performance.timeOrigin;
        const whole = Math.trunc(origin);
        serverOrigin = { us: (BigInt(whole) - BigInt(GENESIS_TS)) * 1000n, fraction: origin - whole };
      }
      const elapsed = performance.now();
      const whole = Math.trunc(elapsed);
      return microPulsesFromElapsedUsV124(serverOrigin.us + BigInt(whole) * 1000n
        + BigInt(Math.round((serverOrigin.fraction + (elapsed - whole)) * 1000)));
    }
    throw Error("KAI_RECONNECT_REQUIRED");
  }
  return Object.freeze({ nowMicroPulses, nowPulse: () => Number(nowMicroPulses() / 1_000_000n) });
}

// Read-only projections must not issue a proof tick.
export const liveProofKaiTimeSource = createLiveSource();

let lastIssuedKaiUpulse = installedKaiUpulse ?? -1n;

function parsedKaiUpulse(value: string | bigint | undefined): bigint | null {
  if (typeof value === "bigint") return value >= 0n ? value : null;
  if (typeof value !== "string" || !/^\d+$/u.test(value)) return null;
  const parsed = BigInt(value);
  return parsed >= 0n ? parsed : null;
}

export function nextLiveProofKaiUpulse(after?: string | bigint): string {
  const afterKai = parsedKaiUpulse(after);
  if (after !== undefined && afterKai === null) throw new TypeError("PROOF_KAI_UPULSE_INVALID");
  const sampled = liveProofKaiTimeSource.nowMicroPulses();
  const next = [sampled, lastIssuedKaiUpulse + 1n, afterKai === null ? 0n : afterKai + 1n]
    .reduce((highest, candidate) => candidate > highest ? candidate : highest, 0n);
  lastIssuedKaiUpulse = next;
  return next.toString();
}

export type LiveProofKaiCoordinate = Readonly<{
  schema: "receiz.kks-v1.proof-coordinate.v1";
  kksVersion: "KKSv1.0";
  kaiPulse: string;
  kaiUpulse: string;
  temporalAuthority: "kai-pulse-monotonic-frequency-from-genesis";
  chronosRole: "descriptive-projection-only";
  createdAtAuthority: false;
  networkRequired: false;
}>;

export function nextLiveProofKaiCoordinate(after?: string | bigint): LiveProofKaiCoordinate {
  const kaiUpulse = nextLiveProofKaiUpulse(after);
  return Object.freeze({
    schema: "receiz.kks-v1.proof-coordinate.v1",
    kksVersion: "KKSv1.0",
    kaiPulse: (BigInt(kaiUpulse) / 1_000_000n).toString(),
    kaiUpulse,
    temporalAuthority: "kai-pulse-monotonic-frequency-from-genesis",
    chronosRole: "descriptive-projection-only",
    createdAtAuthority: false,
    networkRequired: false,
  });
}

export function proofKaiUpulseAtOffset(baseKaiUpulse: string, offset: number): string {
  if (!/^\d+$/u.test(baseKaiUpulse) || !Number.isSafeInteger(offset) || offset < 0) {
    throw new TypeError("PROOF_KAI_UPULSE_INVALID");
  }
  return (BigInt(baseKaiUpulse) + BigInt(offset)).toString();
}
