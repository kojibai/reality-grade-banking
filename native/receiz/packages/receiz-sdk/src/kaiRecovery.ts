import { crystalInterval } from "./crystalInterval.js";
import { verifyKaiHead } from "./kaiHead.js";
import { beginSealObservation, observedSealKai } from "./workerKai.js";
import { installedPublicLedger } from "./installedPublicLedger.generated.js";
import { microPulsesFromElapsedUsV124 } from "./v124KaiBridge.generated.js";
import { base64UrlDecode, base64UrlEncode, isRecord, sha256Hex, toArrayBuffer } from "./verifier/crypto.js";

// A transport moves signed bytes only. Select it once per JS realm, including
// SDK copies inside workers' bundles. The policy never contains proof state.
type Recovery = "local-only" | ((challenge: string, signal: AbortSignal) => Promise<unknown>);
export type ReceizKaiPreparation = Readonly<{
  recovery?: Recovery;
  /** Exact bytes of a public Ledger Original for scoped offline use. */
  ledgerOriginal?: Uint8Array;
}>;
const transportKey = Symbol.for("receiz.kai.recovery.transport.v1");
function policy(): Recovery | undefined {
  return Object.getOwnPropertyDescriptor(globalThis, transportKey)?.value;
}
/** @internal Explicit recovery selection also binds the app's server reader.
 * A missing live observation never grants it permission to sample an epoch. */
export function hasSelectedKaiRecovery() {
  return policy() !== undefined;
}
function selectRecovery(requested: Recovery) {
  if (requested !== "local-only" && typeof requested !== "function") throw Error("KAI_RECOVERY_INVALID");
  if (policy() === requested) return;
  if (policy() !== undefined || pending) throw Error("KAI_RECOVERY_CONFLICT");
  Object.defineProperty(globalThis, transportKey, { value: requested });
}

const key = "receiz.kai.resumption.v1";
const installed = BigInt(installedPublicLedger?.kaiUpulse ?? "0");
const higher = (a: bigint, b: bigint) => a > b ? a : b;
const challengeFor = (nonce: string, tick: string, version: 1 | 2 | 3) =>
  sha256Hex("receiz.kai.head.v" + version + ":" + nonce + ":" + tick);
// The signed challenge commits to a one-use public key as the nonce. Its
// private half never leaves this request. It binds only the receipt reading
// to the verified response, and cannot choose or authenticate a Kai head.
const receiptBytes = (signature: string, tick: string) =>
  new TextEncoder().encode("receiz.kai.receipt.v1:" + signature + ":" + tick);

async function validReceipt(nonce: string, response: unknown, tick: string, receipt: unknown) {
  if (!isRecord(response) || typeof response.sig !== "string" ||
      typeof receipt !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(receipt)) return false;
  const bytes = base64UrlDecode(receipt);
  if (base64UrlEncode(bytes) !== receipt) return false;
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(base64UrlDecode(nonce)), "Ed25519", false, ["verify"]);
  return crypto.subtle.verify("Ed25519", key, toArrayBuffer(bytes), receiptBytes(response.sig, tick));
}
const validTick = (tick: unknown): tick is string => typeof tick === "string" && /^[1-9][0-9]{0,19}$/.test(tick);
type VerifiedSource = Readonly<{ ledgerId: string; sourceHead: string }>;
type Observation = { signed: bigint; read: () => bigint; source?: VerifiedSource };
let active: Observation | undefined;
let pending: Promise<void> | undefined;
const listeners = new Set<() => void>();
let queued = false;
let recoveries = 0, joined = 0;
export function kaiRecoveryStatus() {
  return { refreshing: !!(pending || reopening), recoveries, joined };
}
export function subscribeKaiRecovery(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function changed() {
  if (!listeners.size || queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    for (const listener of [...listeners]) {
      try { listener(); } catch { /* UI callbacks cannot affect recovery. */ }
    }
  });
}
// A lost reader can still carry the authenticated predecessor for a local
// projection. Never use this observation for issuance or execution bounds.
let local: Observation | undefined;
export function localKaiProjection() {
  // Counterless receipts also reopen at their signed predecessor. Report
  // that scope only until a live observation supersedes it.
  return active ? (active === unobserved ? active.read() : undefined) : local?.read();
}
// A counterless receipt proves a lower bound only. Keep that signed
// predecessor usable immediately while a live request runs independently.
let unobserved: Observation | undefined;
let refreshAfter = 0;

export function recoveredKai() {
  return active?.read();
}

/** @internal Server composition only. Read the same frozen global history
 * admitted by isVerifiedActionLedgerHistory. A serialized projection, an
 * account statement, or a caller-supplied coordinate has no such custody. */
export function prepareServerLedgerKai(history: Readonly<{ headKaiUpulse: string }>) {
  if (installed || active) return;
  if (typeof window !== "undefined" || typeof process === "undefined" || !process.versions?.node) return;
  const custody = Symbol.for("receiz.action-ledger.verified-object-custody.v1");
  const histories = (globalThis as typeof globalThis & { [custody]?: WeakSet<object> })[custody];
  if (!(histories instanceof WeakSet) || !histories.has(history) || !Object.isFrozen(history)) return;
  const micro = BigInt(history.headKaiUpulse);
  if (micro <= 0n || micro >= BigInt(Number.MAX_SAFE_INTEGER)) return;
  resume(micro, micro);
  // Only the caller that actually bound this verified history can associate
  // execution with it. A different recovery cannot inherit that association.
  const registered = active;
  return () => active === registered;
}

/** @internal Only a live V4 reply verified under this server's fresh challenge
 * carries a public source identity. Neither a restored receipt nor a numeric
 * predecessor can supply that identity to a signing host. */
export function recoveredServerHead() {
  if (typeof window !== "undefined" || !active?.source) return;
  return { ...active.source, kaiUpulse: String(active.read()) };
}

function observation(signed: bigint, current: bigint, source?: VerifiedSource): Observation {
  const now = performance.now.bind(performance);
  const start = now();
  return { signed, ...(source ? { source } : {}), read() {
    const us = Math.round((now() - start) * 1000);
    if (!Number.isSafeInteger(us) || us < 0) throw Error("KAI_RECONNECT_REQUIRED");
    return current + microPulsesFromElapsedUsV124(BigInt(us));
  } };
}

function resume(signed: bigint, current: bigint, source?: VerifiedSource) {
  active = observation(signed, current, source);
  local = undefined;
  changed();
}

async function restore(interval: ReturnType<typeof crystalInterval>, floor: bigint, heldIssuer?: (micro: bigint) => void) {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (!isRecord(saved) || typeof saved.nonce !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(saved.nonce)
      || typeof saved.tick !== "string") return floor;
    // V1 had only one tick. A distinct challenge domain prevents stripping
    // the request bound from a new record and treating it as a V1 record.
    const legacy = saved.requestTick === undefined;
    const requestTick = legacy ? saved.tick : saved.requestTick;
    const version = legacy ? 1 : saved.receipt === undefined ? 2 : 3;
    // A V3 challenge and receipt can both bind absence of a counter. Zero
    // is never an interval origin and cannot be mixed with a sampled tick.
    const noCounter = version === 3 && requestTick === "0" && saved.tick === "0";
    if (typeof requestTick !== "string" || (!noCounter && (!validTick(requestTick) || !validTick(saved.tick)))) return floor;
    const micro = await verifyKaiHead(saved.response, await challengeFor(saved.nonce, requestTick, version));
    if (!micro) return floor;
    // V1 directly signed its only tick. V2's unsigned receipt can preserve
    // the verified lower bound, never supply elapsed time after a restart.
    if (version === 2 || (version === 3 &&
        !await validReceipt(saved.nonce, saved.response, saved.tick, saved.receipt))) return higher(floor, micro);
    if (BigInt(saved.tick) < BigInt(requestTick)) return higher(floor, micro);
    // A verified receipt remains a predecessor for an enrolled issuer
    // even if its counter cannot be correlated on this launch. This alone
    // never establishes a live observation for the global reader.
    if (micro > floor) heldIssuer?.(micro);
    const sampled = version === 3 && !noCounter && !heldIssuer && !active;
    if (micro > floor && (saved.invalidated !== true || sampled)) {
      if (noCounter) {
        // Continue only from the signed predecessor. A replacement reader
        // cannot measure any time between receipt and this launch.
        if (!active || active.signed < micro && micro >= active.read()) {
          resume(micro, micro);
          unobserved = active;
        }
        return micro;
      }
      if (!isRecord(saved.response) || typeof saved.response.sig !== "string") return higher(floor, micro);
      const digest = await sha256Hex(saved.response.sig);
      const observed = await observedSealKai(micro, { commitmentDigest: digest });
      // A held issuer need not wait for a new GPU reader. Its absence
      // cannot invalidate the saved correlation for another reader.
      if (heldIssuer && observed === undefined && interval.tick() === undefined) return higher(floor, micro);
      const advanced = interval.resume({ tickNs: saved.tick, kaiUpulse: String(micro) }, micro,
        observed, digest, saved.tick);
      // A new reader can measure only this session. Recheck the regression
      // marker even on later launches with an already invalidated interval.
      // Neither its ticks nor a historical projection can restart global Kai.
      if (sampled && !active && interval.resetDetected()) {
        if (interval.counterRegressed()) local = undefined;
        else if (!local || micro > local.read()) local = observation(micro, micro);
      }
      changed();
      if (saved.invalidated === true) return higher(floor, micro);
      if (advanced !== undefined) {
        if (!active || active.signed < micro && advanced >= active.read()) resume(micro, advanced);
      } else if (interval.resetDetected()) {
        // Remember the signed minimum even after the new counter overtakes the old one.
        try {
          const raw = window.localStorage.getItem(key);
          if (raw === JSON.stringify(saved)) window.localStorage.setItem(key, JSON.stringify({ ...saved, invalidated: true }));
        } catch { /* A storage failure cannot lower the verified minimum. */ }
      }
    }
    return higher(floor, micro);
  } catch { return floor; }
}

// Reopen a verified interval or a signed predecessor without a transport.
// A missing or invalid receipt cannot establish a reading.
let reopening: Promise<void> | undefined;
export async function restoreOfflineKai() {
  if (installed || active || typeof window === "undefined") return;
  reopening ??= (async () => {
    const interval = crystalInterval();
    await interval.prepare(true);
    await restore(interval, 0n);
  })().finally(() => { reopening = undefined; changed(); });
  changed();
  await reopening;
}

// Retry only the preparation read for a foreground seal. A signature,
// history append or payment must never be replayed. The marker survives
// separate bundles sharing the same verified Kai reader.
const transientHead = "KAI_HEAD_TRANSPORT_TRANSIENT";
const transientTransport = new Error(transientHead);
export async function prepareSealKai<T>(prepare: () => Promise<T>): Promise<T> {
  try { return await prepare(); }
  catch (error) {
    if (!(error instanceof Error) || error.cause !== transientHead || globalThis.navigator?.onLine !== true) throw error;
    return prepare();
  }
}

async function recover(floor: bigint) {
  const required = floor;
  const interval = crystalInterval();
  await interval.prepare(true);
  floor = await restore(interval, floor);
  if (active && active.signed >= floor && active.signed > required) return;
  const transport = policy();
  if (transport === "local-only" || (!transport && globalThis.navigator?.onLine === false)) throw Error("KAI_RECONNECT_REQUIRED");
  const pair = await crypto.subtle.generateKey("Ed25519", false, ["sign", "verify"]) as CryptoKeyPair;
  const nonce = base64UrlEncode(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
  // Bind the private counter correlation to the challenge. Only its hash
  // leaves this device. The remote signer chooses the entire coordinate.
  const requestTick = interval.tick();
  const challenge = await challengeFor(nonce, String(requestTick ?? 0n), 3);
  let response: unknown;
  try {
    const signal = AbortSignal.timeout(10000);
    let body: unknown;
    if (transport) {
      body = await Promise.race([transport(challenge, signal), new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(transientTransport), { once: true }))]);
    } else {
      const result = await fetch("https://receiz.com/api/kai/head?challenge=" + challenge, {
        credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer", signal,
      });
      if (!result.ok) {
        if ([408, 502, 503, 504].includes(result.status) && !result.headers?.has("Retry-After")) throw transientTransport;
        throw Error("KAI_RECONNECT_REQUIRED");
      }
      body = await result.json();
    }
    // Keep the same scalar values across the asynchronous signature check
    // and admission, even with a caller-supplied fetch implementation.
    response = isRecord(body) ? { ...body } : body;
  } catch (error) {
    if (error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError")) throw transientTransport;
    throw error;
  }
  // The signer selected the head during the request. Count only from
  // receipt of the complete body, including subsequent verification time.
  const receiptTick = interval.tick();
  const finish = receiptTick && requestTick ? beginSealObservation() : undefined;
  const micro = await verifyKaiHead(response, challenge);
  // Another verified reader can advance while the request is in flight.
  // A higher signature alone cannot replace a later live coordinate.
  if (!micro || micro <= floor || (active && micro < active.read()) || !isRecord(response) || typeof response.sig !== "string") throw Error("KAI_HEAD_INVALID");
  if (typeof window === "undefined" && typeof process !== "undefined" && process.versions?.node &&
      typeof response.ledgerId === "string" && typeof response.sourceHead === "string") {
    // Bind both verified identifiers to this exact interval. No browser
    // receipt, selected history or previous observation is promoted here.
    return resume(micro, micro, { ledgerId: response.ledgerId, sourceHead: response.sourceHead });
  }
  if (requestTick && (!receiptTick || receiptTick < requestTick)) return resume(micro, micro);
  const tick = requestTick ? String(receiptTick) : "0";
  let digest: string | undefined;
  if (requestTick) {
    digest = await sha256Hex(response.sig);
    interval.remember(digest);
    const current = interval.resume({ tickNs: tick, kaiUpulse: String(micro) }, micro, undefined, digest, tick);
    resume(micro, current ?? micro);
    if (current === undefined) return;
  } else {
    resume(micro, micro);
  }
  try {
    const receipt = base64UrlEncode(new Uint8Array(await crypto.subtle.sign("Ed25519", pair.privateKey, receiptBytes(response.sig, tick))));
    window.localStorage.setItem(key, JSON.stringify({ nonce, requestTick: String(requestTick ?? 0n), tick, response, receipt }));
    if (digest) finish?.(digest);
  }
  catch { /* The current process can still continue from the verified response. */ }
}

// This internal lower bound comes only from the verified predecessor.
export async function recoverKaiAfter(floor: bigint) {
  floor = higher(floor, installed);
  if (!active || active.signed <= floor) {
    if (pending) joined++;
    else {
      recoveries++;
      pending = recover(floor).finally(() => { pending = undefined; changed(); });
      changed();
    }
    try { await pending; } catch (error) {
      throw Error("KAI_RECONNECT_REQUIRED", error === transientTransport ? { cause: transientHead } : undefined);
    }
    if (!active || active.signed <= floor) throw Error("KAI_RECONNECT_REQUIRED");
  }
  return active.read();
}

// A verified predecessor can already issue. Try to measure the missing gap
// on return, without making a reachable transport a condition of local use.
// Keep the listener independent of the signer, history and account lifetime.
let waitingFloor: bigint | undefined;
function onReconnect() {
  const floor = waitingFloor;
  waitingFloor = undefined;
  if (floor !== undefined) void recoverKaiAfter(floor).catch(() => watchReconnect(floor));
}
function watchReconnect(floor: bigint) {
  if (waitingFloor === undefined) window.addEventListener?.("online", onReconnect, { once: true });
  waitingFloor = waitingFloor === undefined ? floor : higher(waitingFloor, floor);
}

/** @internal Only for a verified local issuer with an unobserved interval.
 * A measured counter rollback still uses mandatory recoverKaiAfter directly. */
export function unobservedSealInterval(floor: bigint) {
  let retryAfter = 0;
  let opening = false;
  let delivered: Observation | undefined;
  let local: Promise<bigint> | undefined;
  let predecessor: bigint | undefined;
  return async () => {
    if (typeof window === "undefined") return;
    // Reopen the signed local receipt once, including any interval the
    // controller witnessed. Only transport discovery is detached.
    if (!active || active.signed <= floor) {
      await (local ??= restore(crystalInterval(), higher(floor, installed), micro => { predecessor = micro; }));
    }
    if (active && active.signed > floor && (predecessor === undefined || active.signed >= predecessor)) {
      predecessor = undefined;
      refreshCounterlessReceipt();
      if (active === delivered) return;
      delivered = active;
      return active.read();
    }
    const held = predecessor;
    if (held !== undefined) {
      floor = held;
      predecessor = undefined;
    }
    if (policy() === "local-only") return held;
    if (globalThis.navigator?.onLine !== true) {
      watchReconnect(floor);
      return held;
    }
    // A transport can remain unavailable while the browser reports online.
    // Keep issuing locally. Only a future selection may use the response.
    if (opening || performance.now() < retryAfter) return held;
    opening = true;
    void recoverKaiAfter(floor).catch(() => {
      retryAfter = performance.now() + 3000;
      watchReconnect(floor);
    }).finally(() => { opening = false; });
    return held;
  };
}

function refreshCounterlessReceipt() {
  if (policy() === "local-only" || !active || unobserved !== active) return;
  const floor = active.signed;
  if (globalThis.navigator?.onLine !== true) {
    watchReconnect(floor);
    return;
  }
  if (pending || performance.now() < refreshAfter) return;
  void recoverKaiAfter(floor).catch(() => {
    refreshAfter = performance.now() + 3000;
    watchReconnect(floor);
  });
}

/** With a Ledger Original, prepare only the independent local projection
 * and offline prover. Do not bootstrap an execution clock from an archive. */
export async function prepareReceizKai(options?: ReceizKaiPreparation): Promise<Uint8Array | undefined> {
  if (options !== undefined && (!isRecord(options) ||
      Object.keys(options).some(k => k !== "ledgerOriginal" && k !== "recovery"))) throw Error("KAI_RECOVERY_INVALID");
  if (options && Object.hasOwn(options, "ledgerOriginal")) {
    if (options.recovery !== undefined && options.recovery !== "local-only") throw Error("KAI_RECOVERY_CONFLICT");
    selectRecovery("local-only");
    const bytes = options.ledgerOriginal;
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.byteLength > 16 * 1024 * 1024) throw Error("PUBLIC_LEDGER_ORIGINAL_REQUIRED");
    return new Uint8Array(bytes);
  }
  if (options && Object.hasOwn(options, "recovery")) selectRecovery(options.recovery!);
  if (!installed) {
    await recoverKaiAfter(0n);
    refreshCounterlessReceipt();
  }
}
