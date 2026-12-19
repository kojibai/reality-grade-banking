import { crystalInterval, forgetReset } from "./crystalInterval.js";
import { prepareSealKai, recoverKaiAfter, unobservedSealInterval } from "./kaiRecovery.js";
import { appendReceizCarriedProofHistoryHeadV114, createReceizCarriedProofHistoryHeadV114,
  parseReceizCarriedProofHistoryHeadV114 } from "./compositeProofTransport.js";
import { appendReceizCompositeMerkleLeaf, createEmptyReceizCompositeMerkleState } from "./compositeProofKernel.js";
import { createReceizProofHistoryNode } from "./proofHistory.js";
import { RECEIZ_CURRENT_REGISTRY_DIGEST } from "./releaseIdentity.js";
import { base64UrlDecode, base64UrlEncode, isRecord, toArrayBuffer } from "./verifier/crypto.js";
import { recognizeReceizSignatureV4Structure } from "./verifier/signatureV4.js";
import { beginSealObservation, observedSealKai } from "./workerKai.js";
import { retainLedgerIssuer } from "./heldLedgerKai.js";
import { installedKaiUpulse } from "./v124KaiElapsed.js";
import type { SealAppend, SealCrystalStore } from "./sealCrystalStore.js";

type Certificate = Readonly<{ certId: string; subjectPublicKeyRawB64u: string }>;
type Verify = (bundle: Record<string, unknown>) => Promise<boolean>;
type Sign = (bytes: Uint8Array) => Promise<Uint8Array | null>;
const idFor = (cert: Certificate) => "receiz.intelligence.memory:" + cert.certId;
// V4 signs the whole pulse. The same key binds the exact local capture and
// predecessor to the V114 commitment. This never changes exported proof bytes
// or authorizes a different pulse, issuer or account.
const binding = (digest: string) => new TextEncoder().encode("receiz.carried-proof-history-head.v114:" + digest);

async function verifiedSeal(bundle: Record<string, unknown>, cert: Certificate, micro: bigint, verify: Verify) {
  const signature = recognizeReceizSignatureV4Structure(bundle.signatureV4);
  if (!signature || signature.cert.certId !== cert.certId || signature.cert.subjectPublicKeyRawB64u !== cert.subjectPublicKeyRawB64u
    || bundle.kind !== "receiz.proof_bundle" || bundle.kaiPulseEternal !== String(micro / 1_000_000n)
    || !await verify(bundle)) throw Error("SEAL_CRYSTAL_SOURCE_INVALID");
  return signature.payloadHashSha256;
}

async function open(value: SealAppend, cert: Certificate, verify: Verify) {
  const history = await parseReceizCarriedProofHistoryHeadV114(value.history);
  const node = history.currentNode;
  const state = node.event.type === "state.append" && node.event.state;
  if (history.artifactId !== idFor(cert) || !isRecord(state) || typeof state.kaiUpulse !== "string"
    || !/^(0|[1-9][0-9]{0,15})$/u.test(state.kaiUpulse)) throw Error("SEAL_CRYSTAL_HEAD_INVALID");
  const micro = BigInt(state.kaiUpulse);
  const digest = await verifiedSeal(value.bundle, cert, micro, verify);
  if (micro >= BigInt(Number.MAX_SAFE_INTEGER) || state.payloadHashSha256 !== digest
    || node.kaiPulse !== value.bundle.kaiPulseEternal) throw Error("SEAL_CRYSTAL_BINDING_INVALID");
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(base64UrlDecode(cert.subjectPublicKeyRawB64u)), "Ed25519", false, ["verify"]);
  if (!await crypto.subtle.verify("Ed25519", key, toArrayBuffer(base64UrlDecode(value.signature)), binding(history.commitmentDigest))) {
    throw Error("SEAL_CRYSTAL_SIGNATURE_INVALID");
  }
  return { history, micro, digest, reference: state.kaiInterval, observedTick: state.kaiObservedTickNs };
}

// Restore only the enrolled signer's own committed history. Merely inspecting
// a file, preparing a seal, or reading signer readiness cannot advance it.
export function createSealCrystalKai(store: SealCrystalStore, verify: Verify) {
  const retain = retainLedgerIssuer();
  const interval = crystalInterval();
  let missing: ReturnType<typeof unobservedSealInterval> | undefined;
  const observations = new Map<bigint, {
    finish: ReturnType<typeof beginSealObservation>;
    intervalState: ReturnType<typeof interval.state>;
    tick: string | undefined;
  }>();
  let held: Awaited<ReturnType<typeof open>> | undefined;
  async function read(cert: Certificate) {
    const value = await store.load(idFor(cert));
    if (!value) return;
    // Reuse only the previously verified object. A matching digest in
    // storage never authenticates replacement fields in the loaded value.
    if (held && held.history.artifactId === idFor(cert)
      && value.history.commitmentDigest === held.history.commitmentDigest) return held;
    const prior = await open(value, cert, verify);
    if (!held || prior.micro > held.micro) {
      const eligible = prior.micro >= (installedKaiUpulse ?? 0n);
      const worker = eligible ? await observedSealKai(prior.micro, prior.history) : undefined;
      if (eligible && prior.reference && worker === undefined) await interval.prepare(true);
      // Another verified append may have won while the controller replied.
      if (!held || prior.micro > held.micro) {
        held = prior;
        const resumed = eligible ? interval.resume(prior.reference, prior.micro, worker,
          prior.history.commitmentDigest, prior.observedTick) : undefined;
        retain(resumed ?? prior.micro);
        missing = eligible && resumed === undefined && !interval.counterRegressed()
          ? unobservedSealInterval(prior.micro) : undefined;
      }
    }
    return prior;
  }
  return {
    capture(micro: bigint) {
      const issued = interval.capture(micro, held?.micro);
      const finish = beginSealObservation();
      const tick = interval.observedTick();
      if (finish || tick) {
        if (observations.size >= 256) observations.delete(observations.keys().next().value!);
        observations.set(issued, { finish, intervalState: interval.state(), tick });
      }
      return issued;
    },
    async issuer(cert: Certificate, localOnly = false) {
      await interval.prepare();
      try { await read(cert); } catch { /* A failed read cannot erase an admitted predecessor. */ }
      if (held && held.history.artifactId === idFor(cert) && held.micro >= (installedKaiUpulse ?? 0n)) {
        // Missing observers cannot measure the gap. Keep the verified
        // predecessor and let capture start a new, independent interval.
        if (interval.counterRegressed()) {
          if (localOnly) throw Error("KAI_RECONNECT_REQUIRED");
          const predecessor = held;
          const recovered = await prepareSealKai(() => recoverKaiAfter(predecessor.micro));
          if (held === predecessor && interval.counterRegressed()) {
            interval.resume(undefined, predecessor.micro, recovered);
            retain(recovered);
          }
        } else if (missing && !localOnly) {
          const attempt = missing;
          const recovered = await attempt();
          if (missing === attempt && recovered !== undefined) {
            // A local receipt may precede a later verified response. The
            // observer hands each distinct recovery to this issuer once.
            if (recovered > retain(held.micro)("head")) {
              interval.resume(undefined, held.micro, recovered);
              retain(recovered);
            }
          }
        }
        return retain(held.micro);
      }
    },
    async commit(cert: Certificate, sign: Sign, source: Record<string, unknown>, micro: bigint) {
      const observation = observations.get(micro);
      observations.delete(micro);
      const bundle = structuredClone(source);
      const digest = await verifiedSeal(bundle, cert, micro, verify);
      const artifactId = idFor(cert);
      for (let attempt = 0; attempt < 4; attempt++) {
        const prior = await read(cert);
        if (held && held.history.commitmentDigest !== prior?.history.commitmentDigest) return;
        if (prior && micro <= prior.micro) return;
        const registryDigest = prior?.history.registryDigest ?? RECEIZ_CURRENT_REGISTRY_DIGEST;
        const node = await createReceizProofHistoryNode({
          artifactId, registryDigest, parentDigests: prior ? [prior.history.headDigest] : [],
          kaiPulse: String(micro / 1_000_000n), receipt: { payloadHashSha256: digest },
          event: { type: "state.append", state: { kaiUpulse: String(micro), payloadHashSha256: digest,
            ...(observation?.intervalState ?? interval.state()),
            ...(observation?.tick ? { kaiObservedTickNs: observation.tick } : {}) } },
          namespaceData: {},
        });
        const history = prior
          ? await appendReceizCarriedProofHistoryHeadV114({ predecessor: prior.history, predecessorArtifactDigest: prior.digest, appendNode: node })
          : await createReceizCarriedProofHistoryHeadV114({ artifactId, registryDigest,
              rootDigest: node.nodeDigest, headDigest: node.nodeDigest, nodeCount: 1,
              accumulator: appendReceizCompositeMerkleLeaf(createEmptyReceizCompositeMerkleState(), node.nodeDigest),
              currentNode: node, parentRefs: [] });
        const signature = await sign(binding(history.commitmentDigest));
        if (!signature) return;
        const next = { bundle, history, signature: base64UrlEncode(signature) };
        const admitted = await open(next, cert, verify);
        if (await store.compareAndSet(artifactId, prior?.history.commitmentDigest ?? null, next)) {
          if (prior) forgetReset(prior.history.commitmentDigest);
          if (observation?.tick) interval.remember(history.commitmentDigest);
          observation?.finish?.(history.commitmentDigest);
          if (!held || held.micro < micro) { held = admitted; retain(micro); }
          return;
        }
      }
    },
  };
}

// Internal browser composition. A draft must check the exact same signed
// history as the issuer, including the V4 payload and V114 head binding.
export { open as verifySealAppend, idFor as sealHistoryId };
