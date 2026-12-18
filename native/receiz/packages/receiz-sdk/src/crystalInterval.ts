import { browserTick } from "./browserTick.js";
import { microPulsesFromElapsedNsV124 } from "./v124KaiBridge.generated.js";
import { isRecord } from "./verifier/crypto.js";

type Reference = Readonly<{ tickNs: string; kaiUpulse: string }>;
const limit = BigInt(Number.MAX_SAFE_INTEGER);
type Reader = () => bigint | undefined;
// browserTick shares a single sampling closure within a live runtime. Never
// serialize this association. Equal or increasing ticks cannot re-create it.
const observations = new WeakMap<Reader, Set<string>>();

// A reset invalidates an interval only. This flag carries no Kai coordinate
// and can never replace the verified predecessor or authorize issuance.
const invalidKey = (digest: string) => "receiz.kai.invalid-interval.v1:" + digest;
export function forgetReset(digest: string) {
  try { window.localStorage.removeItem(invalidKey(digest)); } catch { /* Storage unavailable. */ }
}

export function crystalInterval() {
  let read: Reader | undefined;
  let fixed: Reference | undefined;
  let last = -1n;
  let lastTick: bigint | undefined;
  const pending = browserTick()?.then((sample: typeof read) => { read = sample; });
  let readiness: Promise<void> | undefined;
  let reset = false;
  let regressed = false;
  function tick() {
    try { return read?.(); } catch { return undefined; }
  }
  function project(origin: Reference, at: bigint) {
    const delta = at - BigInt(origin.tickNs);
    if (delta < 0n) return;
    const result = BigInt(origin.kaiUpulse) + microPulsesFromElapsedNsV124(delta);
    if (result < limit) return result;
  }
  return {
    // A lost observation invalidates elapsed time for every reader. Only
    // a measured rollback requires recovery for a retained local signer.
    resetDetected: () => reset,
    counterRegressed: () => regressed,
    tick,
    // Called only for a capture committed by this reader or a freshly
    // verified response received on it. Loading stored data cannot bind it.
    remember(digest: string) {
      if (!read) return;
      const held = observations.get(read) ?? new Set<string>();
      if (held.size >= 256) held.delete(held.values().next().value!);
      held.add(digest);
      observations.set(read, held);
    },
    async prepare(checkInterval = false) {
      if (!pending || read) return;
      // Only the first capture can start without a previous measurement.
      // All readers of a signed interval must share the full startup wait.
      if (checkInterval && readiness) return readiness;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const wait = Promise.race([pending, new Promise<void>(resolve => {
        timeout = setTimeout(resolve, checkInterval ? 5000 : 150);
      })]).finally(() => clearTimeout(timeout));
      if (checkInterval) readiness = wait;
      return wait;
    },
    // The caller has already verified the exact certificate, sealed payload,
    // predecessor digest and signature over this carried history commitment.
    resume(value: unknown, held: bigint, witnessed?: bigint, digest?: string, observedTick?: unknown) {
      reset = false;
      regressed = false;
      // A worker that observed this exact capture spans both launches. A
      // recreated GPU can have a different origin in either direction.
      if (witnessed !== undefined && witnessed >= held && witnessed < limit) {
        const current = tick();
        lastTick = current;
        last = held;
        fixed = current === undefined ? undefined : { tickNs: String(current), kaiUpulse: String(witnessed) };
        return witnessed;
      }
      if (!isRecord(value) || typeof value.tickNs !== "string" ||
        !/^[1-9][0-9]{0,19}$/.test(value.tickNs) || typeof value.kaiUpulse !== "string" ||
        !/^[1-9][0-9]{0,15}$/.test(value.kaiUpulse) || BigInt(value.kaiUpulse) > held) return;
      const observedHere = read && observations.get(read);
      const continuous = digest && observedHere?.has(digest);
      // A missing observer in a different tab cannot veto this reader's
      // own measurement. Legacy "1" markers did not establish rollback.
      if (digest && !continuous) {
        try { regressed = window.localStorage.getItem(invalidKey(digest)) === "regressed"; } catch { /* Memory only. */ }
      }
      const current = tick();
      const reference = { tickNs: value.tickNs, kaiUpulse: value.kaiUpulse };
      // The first pair measures elapsed pulses. The last signed observation
      // detects counter regression independently of same-tick causal appends.
      const observed = typeof observedTick === "string" && /^[1-9][0-9]{0,19}$/.test(observedTick)
        && BigInt(observedTick) >= BigInt(reference.tickNs) ? BigInt(observedTick) : undefined;
      if (!regressed && current === undefined && observed === undefined) {
        // Keep the verified correlation through a runtime without timestamp support.
        fixed = reference;
        lastTick = observed;
        return;
      }
      const advanced = current === undefined || !continuous ? undefined : project(reference, current);
      if (regressed || current === undefined || advanced === undefined || (observed === undefined ? advanced < held : current < observed)) {
        reset = true;
        regressed ||= current !== undefined && current < (observed ?? BigInt(reference.tickNs));
        if (digest && regressed) {
          observedHere?.delete(digest);
          try { window.localStorage.setItem(invalidKey(digest), "regressed"); } catch { /* Memory only. */ }
        }
        fixed = undefined;
        lastTick = undefined;
        return;
      }
      fixed = reference;
      lastTick = observed;
      last = held;
      return advanced < held ? held : advanced;
    },
    // Keep only the first correlation, never sum the worker and GPU intervals.
    capture(issued: bigint, held?: bigint) {
      const current = tick();
      if (current === undefined) return issued;
      // Consecutive appends at one observation advance causal order only.
      // A different predecessor or counter reading still needs the reset check.
      const continuous = lastTick !== undefined && current >= lastTick && held === last;
      if (fixed && lastTick === undefined) fixed = undefined;
      if (!continuous && fixed && held !== undefined && (project(fixed, current) ?? -1n) < held) fixed = undefined;
      lastTick = current;
      fixed ??= { tickNs: String(current), kaiUpulse: String(issued) };
      const projected = project(fixed, current);
      const next = projected !== undefined && projected > issued ? projected : issued;
      const predecessor = held !== undefined && held > last ? held : last;
      last = next <= predecessor ? predecessor + 1n : next;
      return last;
    },
    observedTick: () => lastTick?.toString(),
    state(): { kaiInterval?: Reference } {
      return fixed ? { kaiInterval: fixed } : {};
    },
  };
}
