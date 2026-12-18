import { createReceizIdIdentity, serializeReceizIdentityArtifact } from "./identity.js";
import { verifyReceizArtifact } from "./artifactVerification.js";
import { createReceizArtifactAdmissionEngine, readReceizIdentityPublicBinding } from "./artifactAdmission.js";
import {
  coerceReceizSignatureV4DeviceCert, maybeSignReceizBundleV4,
  DOCUMENT_SEAL_GROTH16_PROOF_MANIFEST, generateDocumentSealGroth16ProofWithResources,
  projectKaiReading, receizeDocumentBytesCore, receizedContentType,
} from "./offlineSealImplementation.js";
import { base64UrlEncode, sha256Hex, toArrayBuffer } from "./verifier/crypto.js";
import { verifyReceizSignatureV4 } from "./verifier/signatureV4.js";
import { receizCurrentPinnedSignatureV4Roots } from "./verifier/roots.js";
import { verifyReceizDocumentBytesCanonical } from "./verifier/canonical.js";
import { type ReceizKaiNow } from "./v124Kai.js";
import { indexedSealCrystal, sealCrystalFor, withSealCrystal } from "./sealCrystalStore.js";
import { createEnrollmentKaiReader, newerSealIssuer } from "./enrollmentKai.js";
import { admittedSealIssuer, offlineSealKai, localSealKai } from "./offlineSealKai.js";
import { createProofAuthorityChallengeForClock, type CreateReceizProofAuthorityChallengeInput,
  type CreatedReceizProofAuthorityChallenge } from "./v124ProofAuthorityChallenge.js";

type ReceizOfflineSealInput = Readonly<{ bytes: Uint8Array; filename: string; mimeType?: string }>;
export type ReceizOfflineReplaySealCapture = Readonly<{
  kai: ReceizKaiNow;
  createProofAuthorityChallenge(input: CreateReceizProofAuthorityChallengeInput): CreatedReceizProofAuthorityChallenge;
}>;

export type ReceizOfflineSealCertificate = Readonly<{
  version: 1; certType: "receiz.device.v1"; certId: string; issuerKid: string;
  alg: "Ed25519"; subjectPublicKeyRawB64u: string; issuedAtMs: number; expiresAtMs: number; sig: string;
}>;
export type ReceizOfflineSealEnrollment = Readonly<{
  privateKey: CryptoKey; cert: ReceizOfflineSealCertificate; enrollmentKai?: unknown;
}>;
export interface ReceizOfflineSealStore {
  load(): Promise<ReceizOfflineSealEnrollment | null>;
  save(value: ReceizOfflineSealEnrollment): Promise<void>;
}
export type ReceizOfflineSealResources = Readonly<{ wasm: Uint8Array; zkey: Uint8Array }>;

export function verifyReceizOfflineSealedFile(input: Readonly<{ bytes: Uint8Array; filename: string; mimeType?: string }>) {
  return verifyReceizDocumentBytesCanonical({ fileBytes: input.bytes, filename: input.filename,
    ...(input.mimeType ? { mime: input.mimeType } : {}), signatureV4RootPublicKeys: receizCurrentPinnedSignatureV4Roots() });
}

/** Ephemeral custody for tests or a single session. Use durable custody for restart. */
export function createReceizMemorySealStore(): ReceizOfflineSealStore {
  let held: ReceizOfflineSealEnrollment | null = null;
  const appends = new Map<string, import("./sealCrystalStore.js").SealAppend>();
  return withSealCrystal<ReceizOfflineSealStore>({ load: async () => held, save: async value => { held = value; } }, {
    async load(id) { return appends.get(id) ?? null; },
    async compareAndSet(id, previous, next) {
      if ((appends.get(id)?.history.commitmentDigest ?? null) !== previous) return false;
      appends.set(id + ":" + next.history.commitmentDigest, next);
      appends.set(id, next);
      return true;
    },
  });
}

export function createReceizOfflineSealer(options: Readonly<{
  store: ReceizOfflineSealStore;
  resources: ReceizOfflineSealResources;
  enrollmentUrl?: string;
  /** Genuine admitted identity custody; never an owner string or signing certificate. */
  ownerIdentityAdmission?: unknown;
  fetch?: typeof globalThis.fetch;
}>) {
  const ownerAdmission = options.ownerIdentityAdmission;
  // Snapshot resource bytes so a caller cannot mutate them after qualification.
  const resources = { wasm: new Uint8Array(options.resources.wasm), zkey: new Uint8Array(options.resources.zkey) };
  let resourcesReady: Promise<void> | undefined;
  let enrolling: Promise<void> | undefined;
  const signerFor = (state: ReceizOfflineSealEnrollment) => ({
    cert: state.cert,
    sign: async (bytes: Uint8Array) => new Uint8Array(await crypto.subtle.sign("Ed25519", state.privateKey, toArrayBuffer(bytes))),
  });
  const local = ownerAdmission === undefined ? sealCrystalFor(options.store) : undefined;
  const crystals = new Map<string, ReturnType<typeof openCrystal>>();
  async function openCrystal() {
    if (!local) return;
    const { createSealCrystalKai } = await import("./sealCrystalKai.js");
    return createSealCrystalKai(local, async bundle =>
      await verifyReceizSignatureV4(bundle, receizCurrentPinnedSignatureV4Roots()) === null);
  }
  function crystal(cert: ReceizOfflineSealCertificate) {
    if (!local) return;
    const pending = crystals.get(cert.certId) ?? openCrystal().catch(() => {
      crystals.delete(cert.certId);
      return undefined;
    });
    crystals.set(cert.certId, pending);
    return pending;
  }
  const enrollmentIssuer = createEnrollmentKaiReader();
  async function captureKai(state: ReceizOfflineSealEnrollment, mode: "head" | "issue", localOnly = false) {
    const enrolled = await enrollmentIssuer(state.cert, state.enrollmentKai, receizCurrentPinnedSignatureV4Roots());
    if (ownerAdmission !== undefined && (!ownerAdmission || typeof ownerAdmission !== "object")) {
      throw new TypeError("IDENTITY_ADMISSION_CUSTODY_REQUIRED");
    }
    const localCrystal = ownerAdmission === undefined ? await crystal(state.cert) : undefined;
    const held = ownerAdmission === undefined
      ? await localCrystal?.issuer(state.cert, localOnly)
      : await admittedSealIssuer(ownerAdmission, !localOnly);
    const issue = newerSealIssuer(held, enrolled);
    if (!issue) {
      const first = await offlineSealKai(undefined, mode, localOnly);
      if (mode !== "issue" || !localCrystal) return first;
      const micro = localCrystal.capture(BigInt(first.uPulse));
      return Object.freeze({ pulse: Number(micro / 1_000_000n), uPulse: Number(micro) });
    }
    const issued = issue(mode);
    const micro = mode === "issue" && localCrystal ? localCrystal.capture(issued) : issued;
    return Object.freeze({ pulse: Number(micro / 1_000_000n), uPulse: Number(micro) });
  }
  async function checkEnrollment(state: ReceizOfflineSealEnrollment, localOnly = false) {
    if (!coerceReceizSignatureV4DeviceCert(state.cert)) throw new Error("offline_seal_certificate_invalid");
    const { pulse, epochMs } = projectKaiReading(BigInt((await captureKai(state, "head", localOnly)).uPulse));
    const bundle: Record<string, unknown> = { createdAtMs: epochMs, kaiPulseEternal: String(pulse) };
    const signatureV4 = await maybeSignReceizBundleV4(bundle, signerFor(state), epochMs);
    if (!signatureV4 || await verifyReceizSignatureV4({ ...bundle, signatureV4 }, receizCurrentPinnedSignatureV4Roots())) {
      throw new Error("offline_seal_certificate_invalid");
    }
  }
  async function qualifyResources() {
    resourcesReady ??= (async () => {
      if (await sha256Hex(resources.wasm) !== DOCUMENT_SEAL_GROTH16_PROOF_MANIFEST.wasmSha256
        || await sha256Hex(resources.zkey) !== DOCUMENT_SEAL_GROTH16_PROOF_MANIFEST.zkeySha256) {
        throw new Error("offline_seal_resources_invalid");
      }
    })();
    return resourcesReady;
  }
  async function enrollOnce() {
    const existing = await options.store.load();
    if (existing) { await checkEnrollment(existing); return; }
    const keys = await crypto.subtle.generateKey("Ed25519", false, ["sign", "verify"]) as CryptoKeyPair;
    const publicKeyRawB64u = base64UrlEncode(new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey)));
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const response = await (options.fetch ?? globalThis.fetch)(options.enrollmentUrl ?? "https://receiz.com/api/signer/v4/receiz/enroll", {
      method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicKeyRawB64u, challengeB64u: base64UrlEncode(challenge),
        challengeSigB64u: base64UrlEncode(new Uint8Array(await crypto.subtle.sign("Ed25519", keys.privateKey, challenge))) }),
    });
    if (!response.ok) throw new Error(`offline_seal_enrollment_failed:${response.status}`);
    const payload = await response.json() as { cert?: unknown; enrollmentKai?: unknown };
    const cert = coerceReceizSignatureV4DeviceCert(payload.cert);
    if (!cert || cert.subjectPublicKeyRawB64u !== publicKeyRawB64u) throw new Error("offline_seal_certificate_invalid");
    const state = { cert, privateKey: keys.privateKey,
      ...(await enrollmentIssuer(cert, payload.enrollmentKai, receizCurrentPinnedSignatureV4Roots())
        ? { enrollmentKai: payload.enrollmentKai } : {}) };
    await checkEnrollment(state);
    await options.store.save(state);
  }
  async function sealWithEnrollment(source: ReceizOfflineSealInput,
    state: ReceizOfflineSealEnrollment, nativeRecordSeal?: { ownerReceizId: string; recordId: string }, capture?: ReceizKaiNow) {
    const kai = capture ?? await captureKai(state, "issue");
    const mime = source.mimeType || "application/octet-stream";
    const result = await receizeDocumentBytesCore({ fileBytes: source.bytes, filename: source.filename, mime,
      kaiUpulse: String(kai.uPulse),
      ...(nativeRecordSeal ? { options: { nativeRecordSeal } } : {}),
    }, {
      signingKey: "receiz-offline-signing-key-v2", verifyOrigin: "https://receiz.com",
      generateProof: args => generateDocumentSealGroth16ProofWithResources(args, { wasmPath: resources.wasm, zkeyPath: resources.zkey }),
      attachTrustedSignature: async bundle => {
        const signatureV4 = await maybeSignReceizBundleV4(bundle, signerFor(state), projectKaiReading(BigInt(kai.uPulse)).epochMs);
        if (!signatureV4) throw new Error("offline_seal_signature_failed");
        return { ...bundle, signatureV4 };
      },
    });
    const contentType = result.kind === "trailer" ? "application/octet-stream" : receizedContentType(result.kind, mime);
    const verification = await verifyReceizOfflineSealedFile({ filename: result.downloadName, bytes: result.artifactBytes, mimeType: contentType });
    if (!verification.ok) throw new Error("offline_seal_output_verification_failed", { cause: verification });
    if (local && verification.bundle) {
      // A failed storage write must not turn a verified sealed file into a failed seal.
      try {
        await (await crystal(state.cert))?.commit(state.cert, signerFor(state).sign, verification.bundle, BigInt(kai.uPulse));
      } catch { /* Preserve the prior committed head. */ }
    }
    return Object.freeze({ artifactBytes: result.artifactBytes, filename: result.downloadName, mimeType: contentType, verification });
  }
  function snapshotSealInput(input: ReceizOfflineSealInput) {
    // Public file inputs cannot override the live proof coordinate.
    if (!input || typeof input !== "object" || Object.keys(input).some(key => !["bytes", "filename", "mimeType"].includes(key))) {
      throw new TypeError("offline_seal_input_fields_invalid");
    }
    if (!(input.bytes instanceof Uint8Array) || !input.bytes.length || typeof input.filename !== "string" || !input.filename.trim()) {
      throw new Error("offline_seal_input_invalid");
    }
    return { bytes: new Uint8Array(input.bytes), filename: input.filename, ...(input.mimeType === undefined ? {} : { mimeType: input.mimeType }) };
  }
  async function loadQualifiedEnrollment() {
    const state = await options.store.load();
    if (!state) throw new Error("offline_seal_enrollment_required");
    await checkEnrollment(state);
    await qualifyResources();
    return state;
  }
  async function readOwner() {
    const identity = await readReceizIdentityPublicBinding(ownerAdmission);
    if (!identity.signatureVerified || !identity.artifactOwnerReceizId) {
      throw new TypeError("offline_seal_identity_owner_mismatch");
    }
    return identity.artifactOwnerReceizId;
  }
  async function nativeRecordFor(source: ReceizOfflineSealInput, ownerReceizId: string) {
    return { ownerReceizId, recordId: `record:${await sha256Hex(source.bytes)}` };
  }
  const sealer = Object.freeze({
    /** Explicit one-time network operation. Never called implicitly by seal. */
    async enroll() {
      enrolling ??= enrollOnce().finally(() => { enrolling = undefined; });
      await enrolling;
    },
    async ready() {
      const state = await options.store.load();
      if (!state) return false;
      await checkEnrollment(state, true);
      await qualifyResources();
      return true;
    },
    /** Host-side onboarding. Produces an encrypted Identity Seal; never an MCP response. */
    async createIdentity(input: Readonly<{ passphrase: string }>) {
      if (!input || typeof input !== "object" || Object.keys(input).some(key => key !== "passphrase")
        || typeof input.passphrase !== "string" || input.passphrase.length < 16) {
        throw new TypeError("offline_identity_private_passphrase_required");
      }
      if (ownerAdmission !== undefined) throw new TypeError("offline_identity_already_bound");
      const passphrase = input.passphrase;
      const state = await options.store.load();
      if (!state) throw new Error("offline_seal_enrollment_required");
      await checkEnrollment(state);
      await qualifyResources();
      const identity = await createReceizIdIdentity({ passphrase });
      const source = { bytes: new TextEncoder().encode(serializeReceizIdentityArtifact(identity.keyFile)),
        filename: "identity.receizkey", mimeType: "application/json" };
      const artifact = await sealWithEnrollment(source, state, {
        ownerReceizId: `${identity.username}.receiz.id`, recordId: `identity-record:${identity.keyFile.keyId}`,
      });
      const verification = await verifyReceizArtifact(new File([new Uint8Array(artifact.artifactBytes)], artifact.filename, { type: artifact.mimeType }));
      const admission = await createReceizArtifactAdmissionEngine()(verification, { profile: "identity", identityPassphrase: passphrase });
      await readReceizIdentityPublicBinding(admission);
      return artifact;
    },
    async seal(input: ReceizOfflineSealInput) {
      const source = snapshotSealInput(input);
      const state = await loadQualifiedEnrollment();
      const nativeRecordSeal = ownerAdmission === undefined
        ? undefined : await nativeRecordFor(source, await readOwner());
      return sealWithEnrollment(source, state, nativeRecordSeal);
    },
    /** Prepare an identity-bound replay against the same live Kai capture used by its seal. */
    async sealPreparedReplay(prepare: (capture: ReceizOfflineReplaySealCapture) => Promise<ReceizOfflineSealInput>) {
      if (typeof prepare !== "function" || arguments.length !== 1) throw new TypeError("offline_seal_preparation_required");
      const state = await loadQualifiedEnrollment();
      const ownerReceizId = await readOwner();
      const kai = await captureKai(state, "issue");
      let preparing = true;
      const capture = Object.freeze<ReceizOfflineReplaySealCapture>({
        kai,
        createProofAuthorityChallenge(input) {
          if (!preparing) throw new Error("offline_seal_preparation_closed");
          return createProofAuthorityChallengeForClock(input, () => kai.pulse);
        },
      });
      let prepared: ReceizOfflineSealInput;
      try { prepared = await prepare(capture); }
      finally { preparing = false; }
      const source = snapshotSealInput(prepared);
      return sealWithEnrollment(source, state, await nativeRecordFor(source, ownerReceizId), kai);
    },
  });
  localSealKai.set(sealer, async () => {
    const state = await options.store.load();
    if (!state) {
      if (ownerAdmission === undefined) return;
      return offlineSealKai(ownerAdmission, "issue", true);
    }
    await checkEnrollment(state, true);
    return captureKai(state, "issue", true);
  });
  return sealer;
}

/** Browser-origin custody: IndexedDB retains the non-exportable private CryptoKey. */
export function createReceizIndexedDbSealStore(name = "receiz-sdk-offline-seal"): ReceizOfflineSealStore {
  async function database(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => { request.result.createObjectStore("signer"); };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }
  return withSealCrystal<ReceizOfflineSealStore>({
    async load() {
      const db = await database();
      try { return await new Promise<ReceizOfflineSealEnrollment | null>((resolve, reject) => {
        const request = db.transaction("signer").objectStore("signer").get("active");
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => reject(request.error);
      }); } finally { db.close(); }
    },
    async save(value) {
      const db = await database();
      try { await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("signer", "readwrite");
        const request = tx.objectStore("signer").add(value, "active");
        request.onerror = () => reject(request.error);
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
      }); } finally { db.close(); }
    },
  }, indexedSealCrystal(database, "signer", true));
}

export { readReceizDomainReplaySegmentSourceV124, verifyAndReadReceizDomainReplayProofObjectV124 } from "./v124ReplayProofObject.js";
