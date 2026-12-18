import { GENESIS_TS, KaiTimeSource, epochMsFromPulse, microPulsesSinceGenesis, msUntilNextPulseBoundary } from "@/app/utils/kai_pulse";
import { liveProofKaiTimeSource } from "./liveProofKai";

// The boundary helper evaluates its default clock even with a complete phase.
// Supply a fixed Genesis source so projection never initializes a live clock.
const projectionSource = new KaiTimeSource({ ignoreOverride: true, clock: { timeOrigin: GENESIS_TS, now: () => 0 } });

/** Descriptive millisecond projection from one reading. Retain the selected pulse
 * even when the nearest millisecond rounds across a pulse boundary. */
export function projectKaiReading(micro: bigint) {
  const phase = ((micro % 1_000_000n) + 1_000_000n) % 1_000_000n;
  const pulse = (micro - phase) / 1_000_000n;
  const remainingMs = msUntilNextPulseBoundary(Number(phase) / 1_000_000, projectionSource);
  let epochMs = epochMsFromPulse(pulse + 1n) - BigInt(remainingMs);
  const projected = microPulsesSinceGenesis(epochMs);
  if (projected < pulse * 1_000_000n) epochMs += 1n;
  if (projected >= (pulse + 1n) * 1_000_000n) epochMs -= 1n;
  return { pulse: Number(pulse), epochMs: Number(epochMs) };
}

export function liveKaiReading() {
  return projectKaiReading(liveProofKaiTimeSource.nowMicroPulses());
}
