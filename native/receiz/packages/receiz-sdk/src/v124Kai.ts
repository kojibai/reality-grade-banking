import { bindKaiElapsedUs, installedKaiUpulse } from "./v124KaiElapsed.js";
import {
  kaiRecoveryStatus, subscribeKaiRecovery,
  prepareReceizKai as prepareLocalKai,
  prepareServerLedgerKai,
  recoveredKai,
  localKaiProjection,
  recoveredServerHead,
  restoreOfflineKai as restoreLocalKai,
} from "./kaiRecovery.js";
import { microPulsesFromElapsedUsV124 } from "./v124KaiBridge.generated.js";

export type ReceizKaiNow = Readonly<{
  pulse: number;
  uPulse: number;
}>;

export type ReceizKaiSealedMoment = Readonly<{
  pulse: number;
  beat: number;
  stepIndex: number;
  stepPctAcrossBeat: number;
  weekday: "Solhara" | "Aquaris" | "Flamora" | "Verdari" | "Sonari" | "Kaelith";
  chakraDay: "Root" | "Sacral" | "Solar Plexus" | "Heart" | "Throat" | "Crown";
  authority: Readonly<{
    deviceClockIsAuthority: false;
    strongerTruth: "sealed-kai-creation-pulse";
  }>;
}>;

export type ReceizKaiSealedUpulseMoment = Readonly<{
  uPulse: number;
  pulse: number;
  beat: number;
  stepIndex: number;
  stepPctAcrossBeat: number;
  weekday: "Solhara" | "Aquaris" | "Flamora" | "Verdari" | "Sonari" | "Kaelith";
  chakraDay: "Root" | "Sacral" | "Solar Plexus" | "Heart" | "Throat" | "Crown";
  authority: Readonly<{
    deviceClockIsAuthority: false;
    strongerTruth: "sealed-kai-creation-upulse";
  }>;
}>;

const N_DAY_MICRO = 17_491_270_421n;
const BASE_DAY_MICRO = 17_424_000_000n;
const PULSES_PER_STEP_MICRO = 11_000_000n;
const PULSES_PER_BEAT_MICRO = 484_000_000n;
const STEPS_PER_BEAT = 44;
const WEEKDAYS = Object.freeze(["Solhara", "Aquaris", "Flamora", "Verdari", "Sonari", "Kaelith"] as const);
const CHAKRA_DAYS = Object.freeze(["Root", "Sacral", "Solar Plexus", "Heart", "Throat", "Crown"] as const);

const modE = (value: bigint, modulus: bigint): bigint => {
  const remainder = value % modulus;
  return remainder >= 0n ? remainder : remainder + modulus;
};

const floorDivE = (value: bigint, divisor: bigint): bigint => {
  const quotient = value / divisor;
  const remainder = value % divisor;
  return remainder === 0n || value >= 0n ? quotient : quotient - 1n;
};

function fail(code: string): never {
  throw new TypeError(code);
}

// ESM SDK and CommonJS server bundles can load this module independently in
// one worker. Their sampled time must extend the same already retained causal
// head; a module boundary cannot rewind it within a clock quantum.
let resetLocalHeadForTests: (() => void) | undefined;

function createLiveKaiHead(held?: bigint) {
  let lastIssued: bigint | null = held ?? null;
  let elapsedUs: (() => bigint) | undefined;
  if (held !== undefined) {
    const read = globalThis.performance.now.bind(globalThis.performance);
    const start = read();
    elapsedUs = () => {
      const deltaUs = Math.round((read() - start) * 1000);
      if (!Number.isSafeInteger(deltaUs) || deltaUs < 0) return fail("V124_KAI_NOW_SAMPLE_INVALID");
      return BigInt(deltaUs);
    };
  }

  function issue(mode: "issue" | "next" | "head" | "seal" = "issue"): ReceizKaiNow {
    // One rounding of the full observed interval, never a sum of rounded steps.
    elapsedUs ??= bindKaiElapsedUs();
    const anchor = held ?? installedKaiUpulse;
    const sampledMicroPulses = anchor === undefined
      ? recoveredKai() ?? fail("KAI_RECONNECT_REQUIRED")
      : anchor + microPulsesFromElapsedUsV124(elapsedUs());
    if (sampledMicroPulses < 0n || sampledMicroPulses > BigInt(Number.MAX_SAFE_INTEGER)) {
      return fail("V124_KAI_NOW_RANGE_INVALID");
    }

    // A reading can observe the installed head itself. A new seal or
    // execution lower bound must be strictly after its predecessor.
    const predecessor = lastIssued ?? (mode === "seal" || mode === "next" ? installedKaiUpulse : undefined);
    let exactMicroPulses = sampledMicroPulses;
    if (predecessor !== undefined && sampledMicroPulses <= predecessor) {
      exactMicroPulses = mode === "head" ? predecessor : predecessor + 1n;
    }
    if (exactMicroPulses > BigInt(Number.MAX_SAFE_INTEGER)) {
      return fail("V124_KAI_NOW_RANGE_INVALID");
    }
    if (mode === "issue" || mode === "seal") lastIssued = exactMicroPulses;

    const uPulse = Number(exactMicroPulses);
    const pulse = Math.floor(uPulse / 1_000_000);
    if (!Number.isSafeInteger(uPulse) || !Number.isSafeInteger(pulse)) {
      return fail("V124_KAI_NOW_RANGE_INVALID");
    }

    return Object.freeze({ pulse, uPulse });
  }

  if (held === undefined) resetLocalHeadForTests = () => { lastIssued = null; elapsedUs = undefined; };
  // The process issuer can be loaded first by either ESM or CommonJS.
  // Prepare the verifier-owned recovery closure this very issuer reads.
  return Object.freeze(Object.assign(issue, { supportsKaiPreparationOptions: true, kaiRecoveryStatus, subscribeKaiRecovery, prepareServerLedgerKai, localKaiProjection, recoveredKai, recoveredServerHead, prepareLocalKai, restoreLocalKai }));
}

/** @internal Isolated causal successor of an admitted KaiSigil. This does
 * not install a new process clock or grant authority to a historical import. */
export function continueAdmittedKaiHead(held: bigint) {
  const issue = createLiveKaiHead(held);
  return (mode: "issue" | "head" | "next" = "issue") => BigInt(issue(mode).uPulse);
}

// Keep the counter, seed, and retained micro-pulse private. The previous
// mutable v1 slot may belong to an older bundle in the same process.
const liveKaiHeadKey = Symbol.for(installedKaiUpulse === undefined
  ? "receiz.v124.kai-now.verified-head.v3"
  : "receiz.v124.kai-now.installed." + installedKaiUpulse);
function sharedIssuer(): ReturnType<typeof createLiveKaiHead> {
  const slot = Object.getOwnPropertyDescriptor(globalThis, liveKaiHeadKey);
  if (slot && !slot.configurable && !slot.writable && !slot.enumerable &&
      typeof slot.value === "function" && Object.isFrozen(slot.value)) {
    return slot.value;
  }
  const issue = createLiveKaiHead();
  if (!slot || slot.configurable) {
    Object.defineProperty(globalThis, liveKaiHeadKey, {
      value: issue, writable: false, enumerable: false, configurable: false,
    });
  }
  return issue;
}
const issueLiveKai = sharedIssuer();

// Preparation and issuance must use the same private recovery state even
// when an application and a bundled SDK load separate copies of this module.
export async function prepareReceizKai(options?: import("./kaiRecovery.js").ReceizKaiPreparation) {
  // A 130.0/130.1 issuer silently ignores arguments and contacts its default
  // host. Refuse mixed runtimes before passing it a local-only policy.
  if (options !== undefined && !issueLiveKai.supportsKaiPreparationOptions) throw Error("KAI_RUNTIME_UPDATE_REQUIRED");
  const exact = await (issueLiveKai.prepareLocalKai ?? prepareLocalKai)(options);
  if (exact) {
    const { openPortableLedgerKai } = await import("./portableLedgerKai.js");
    portableOpening++;
    notifyPortable();
    try { portableIssuer = await openPortableLedgerKai(exact); }
    finally { portableOpening--; notifyPortable(); }
  } else if (options?.ledgerOriginal) throw Error("KAI_RUNTIME_UPDATE_REQUIRED");
}

// Only the public preparation entry loads the full Original reader. The
// challenge route and proof worker need no artifact parsers or rendering code.
let portableIssuer: ReturnType<typeof continueAdmittedKaiHead> | undefined;
let portableOpening = 0;
const portableListeners = new Set<() => void>();
function notifyPortable() {
  for (const listener of [...portableListeners]) queueMicrotask(listener);
}
export type ReceizKaiObservation = Readonly<
  { refreshing: boolean } & (
    { status: "unavailable"; coordinate: null } |
    { status: "verified-continuity" | "local-projection"; coordinate: ReceizKaiNow }
  )
>;

/** Passive status only. No preparation, tick, persistence or transport. */
export function observeReceizKai(): ReceizKaiObservation {
  let refreshing = !!portableOpening;
  try {
    refreshing ||= !!issueLiveKai.kaiRecoveryStatus?.().refreshing;
    const local = installedKaiUpulse === undefined ? issueLiveKai.localKaiProjection?.() : undefined;
    const micro = installedKaiUpulse !== undefined || issueLiveKai.recoveredKai() !== undefined
      ? local : portableKai("head") ?? local;
    if (micro !== undefined) {
      if (micro <= 0n || micro > BigInt(Number.MAX_SAFE_INTEGER)) throw Error();
      const coordinate = Object.freeze({ pulse: Number(micro / 1_000_000n), uPulse: Number(micro) });
      return Object.freeze({ status: "local-projection", coordinate, refreshing });
    }
    return Object.freeze({ status: "verified-continuity", coordinate: issueLiveKai("head"), refreshing });
  } catch {
    return Object.freeze({ status: "unavailable", coordinate: null, refreshing });
  }
}

/** Notify on recovery and availability changes, never on a polling timer. */
export function subscribeReceizKai(listener: (value: ReceizKaiObservation) => void) {
  let subscribed = true;
  const notify = () => {
    if (!subscribed) return;
    try { listener(observeReceizKai()); } catch { /* observation is independent of execution */ }
  };
  const release = issueLiveKai.subscribeKaiRecovery?.(notify);
  portableListeners.add(notify);
  return () => { subscribed = false; portableListeners.delete(notify); release?.(); };
}

export function kaiRecoveryDiagnostics() {
  return issueLiveKai.kaiRecoveryStatus?.() ?? null;
}

function portableKai(mode: "head" | "issue") {
  return portableIssuer?.(mode);
}

/** @internal Independent of the global execution clock and signer custody. */
export function readPortableKai(mode: "head" | "issue") {
  const micro = portableKai(mode);
  if (micro === undefined) throw Error("KAI_LOCAL_LEDGER_REQUIRED");
  return micro;
}
/** @internal Local verification and proof creation never initiate a request. */
export const restoreOfflineKai = issueLiveKai.restoreLocalKai ?? restoreLocalKai;

/** @internal Only the existing verified global Ledger can prepare the issuer. */
export const prepareExecutionLedgerKai = issueLiveKai.prepareServerLedgerKai ?? prepareServerLedgerKai;

/** @internal Observe the same recovery closure that received verified custody,
 * even when the package and application loaded different module formats. */
export const readRecoveredExecutionKai = issueLiveKai.recoveredKai ?? recoveredKai;

/** @internal Keep verification, source identity and elapsed reads in one closure
 * even when the SDK and Next bundle load different module formats. */
export const readRecoveredServerHead = issueLiveKai.recoveredServerHead ?? recoveredServerHead;

/** @internal Test isolation only; not exported by the package entry point. */
export function __resetReceizKaiNowHeadForTests(): void {
  resetLocalHeadForTests?.();
}

/** @internal Observe an execution boundary without issuing a proof tick. */
export function readKaiExecutionBound(edge: "next" | "head"): bigint {
  return BigInt(issueLiveKai(edge).uPulse);
}

/** @internal Issue from the same retained head as the execution bounds. */
export function issueFreshSealKai(): ReceizKaiNow {
  return issueLiveKai("seal");
}

/** Local projections may continue from a verified receipt with no credit
 * for an unobserved interval. The default execution reader stays strict. */
export function receizKaiNow(options?: Readonly<{ scope: "local" }>): ReceizKaiNow & { readonly unobserved?: true } {
  if (options?.scope === "local" && installedKaiUpulse === undefined) {
    const carried = portableKai("head");
    if (carried !== undefined && issueLiveKai.recoveredKai() === undefined) {
      return Object.freeze({ pulse: Number(carried / 1_000_000n), uPulse: Number(carried), unobserved: true as const });
    }
    const micro = issueLiveKai.localKaiProjection?.();
    if (micro === undefined) return issueLiveKai();
    if (micro <= 0n || micro > BigInt(Number.MAX_SAFE_INTEGER)) return fail("V124_KAI_NOW_RANGE_INVALID");
    return Object.freeze({ pulse: Number(micro / 1_000_000n), uPulse: Number(micro), unobserved: true as const });
  }
  return issueLiveKai();
}

/**
 * Projects an already sealed whole-pulse coordinate without consulting UTC,
 * device time, timezone, process uptime, or a server. The sealed coordinate is
 * authority; this function is a deterministic representation only.
 */
export function receizKaiMomentFromSealedPulse(
  sealedPulse: number | bigint,
): ReceizKaiSealedMoment {
  const pulseBig = typeof sealedPulse === "bigint"
    ? sealedPulse
    : Number.isSafeInteger(sealedPulse)
      ? BigInt(sealedPulse)
      : fail("RECEIZ_SEALED_KAI_PULSE_INVALID");
  if (pulseBig > BigInt(Number.MAX_SAFE_INTEGER) || pulseBig < BigInt(Number.MIN_SAFE_INTEGER)) {
    return fail("RECEIZ_SEALED_KAI_PULSE_RANGE_INVALID");
  }
  const uPulse = pulseBig * 1_000_000n;
  const pulsesInDay = modE(uPulse, N_DAY_MICRO);
  const pulsesInGrid = (pulsesInDay * BASE_DAY_MICRO) / N_DAY_MICRO;
  const beatBig = pulsesInGrid / PULSES_PER_BEAT_MICRO;
  const pulsesInBeat = pulsesInGrid - beatBig * PULSES_PER_BEAT_MICRO;
  const stepBig = pulsesInBeat / PULSES_PER_STEP_MICRO;
  const pulsesInStep = pulsesInBeat - stepBig * PULSES_PER_STEP_MICRO;
  const dayIndex = floorDivE(uPulse, N_DAY_MICRO);
  const weekdayIndex = Number(modE(dayIndex, BigInt(WEEKDAYS.length)));
  const stepIndex = Number(stepBig);
  const percentIntoStep = Number(pulsesInStep) / Number(PULSES_PER_STEP_MICRO);
  return Object.freeze({
    pulse: Number(pulseBig),
    beat: Number(beatBig),
    stepIndex,
    stepPctAcrossBeat: (stepIndex + percentIntoStep) / STEPS_PER_BEAT,
    weekday: WEEKDAYS[weekdayIndex]!,
    chakraDay: CHAKRA_DAYS[weekdayIndex]!,
    authority: Object.freeze({
      deviceClockIsAuthority: false as const,
      strongerTruth: "sealed-kai-creation-pulse" as const,
    }),
  });
}

/**
 * Projects an already sealed exact micro-pulse coordinate. The carried
 * coordinate remains authority; this function only derives its KKS lattice.
 */
export function receizKaiMomentFromSealedUpulse(
  sealedUpulse: number | bigint,
): ReceizKaiSealedUpulseMoment {
  const uPulse = typeof sealedUpulse === "bigint"
    ? sealedUpulse
    : Number.isSafeInteger(sealedUpulse)
      ? BigInt(sealedUpulse)
      : fail("RECEIZ_SEALED_KAI_UPULSE_INVALID");
  if (uPulse > BigInt(Number.MAX_SAFE_INTEGER) || uPulse < 0n) {
    return fail("RECEIZ_SEALED_KAI_UPULSE_RANGE_INVALID");
  }
  const pulsesInDay = modE(uPulse, N_DAY_MICRO);
  const pulsesInGrid = (pulsesInDay * BASE_DAY_MICRO) / N_DAY_MICRO;
  const beatBig = pulsesInGrid / PULSES_PER_BEAT_MICRO;
  const pulsesInBeat = pulsesInGrid - beatBig * PULSES_PER_BEAT_MICRO;
  const stepBig = pulsesInBeat / PULSES_PER_STEP_MICRO;
  const pulsesInStep = pulsesInBeat - stepBig * PULSES_PER_STEP_MICRO;
  const dayIndex = floorDivE(uPulse, N_DAY_MICRO);
  const weekdayIndex = Number(modE(dayIndex, BigInt(WEEKDAYS.length)));
  const stepIndex = Number(stepBig);
  const percentIntoStep = Number(pulsesInStep) / Number(PULSES_PER_STEP_MICRO);
  return Object.freeze({
    uPulse: Number(uPulse),
    pulse: Number(uPulse / 1_000_000n),
    beat: Number(beatBig),
    stepIndex,
    stepPctAcrossBeat: (stepIndex + percentIntoStep) / STEPS_PER_BEAT,
    weekday: WEEKDAYS[weekdayIndex]!,
    chakraDay: CHAKRA_DAYS[weekdayIndex]!,
    authority: Object.freeze({
      deviceClockIsAuthority: false as const,
      strongerTruth: "sealed-kai-creation-upulse" as const,
    }),
  });
}
