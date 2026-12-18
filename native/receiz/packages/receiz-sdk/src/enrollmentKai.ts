import { resumeVerifiedKai } from "./workerKai.js";
import { retainLedgerIssuer } from "./heldLedgerKai.js";
import { installedPublicLedger } from "./installedPublicLedger.generated.js";
import type { ReceizOfflineSealCertificate } from "./offlineSeal.js";
import { base64UrlDecode, base64UrlEncode, isRecord, jcsCanonicalize, toArrayBuffer } from "./verifier/crypto.js";
import type { ReceizSignatureV4RootPublicKey } from "./verifier/signatureV4.js";

type Head = Readonly<{ ledgerId: string; sourceHead: string; kaiUpulse: string }>;
type Issuer = ReturnType<ReturnType<typeof retainLedgerIssuer>>;

// The V4 certificate format is frozen. Bind the exact certificate and carried
// Action Ledger coordinate under its own issuer without changing proof bytes.
export function enrollmentKaiPayload(cert: ReceizOfflineSealCertificate, head: Head) {
  const { ledgerId, sourceHead, kaiUpulse } = head;
  return new TextEncoder().encode(jcsCanonicalize({
    domain: "receiz.signature-v4.enrollment-kai.v1", cert, ledgerId, sourceHead, kaiUpulse,
  }));
}

export function createEnrollmentKaiReader() {
  let known: { payload: string; sig: string; key: string; issue: Issuer } | undefined;
  function retained(payload: string, sig: string, key: string) {
    if (known && known.payload === payload && known.sig === sig && known.key === key) return known.issue;
  }
  return async function enrollmentIssuer(
    cert: ReceizOfflineSealCertificate, value: unknown, roots: ReadonlyMap<string, ReceizSignatureV4RootPublicKey>,
  ): Promise<Issuer | undefined> {
    if (!isRecord(value)) return;
    const { ledgerId, sourceHead, kaiUpulse, sig } = value;
    if (typeof ledgerId !== "string" || !/^[a-f0-9]{64}$/.test(ledgerId)
      || typeof sourceHead !== "string" || !/^[a-f0-9]{64}$/.test(sourceHead)
      || typeof kaiUpulse !== "string" || !/^[1-9][0-9]{0,15}$/.test(kaiUpulse)
      || typeof sig !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(sig)) return;
    const micro = BigInt(kaiUpulse);
    if (micro >= BigInt(Number.MAX_SAFE_INTEGER) || (installedPublicLedger &&
      (ledgerId !== installedPublicLedger.ledgerId || micro <= BigInt(installedPublicLedger.kaiUpulse)))) return;
    const root = roots.get(cert.issuerKid);
    const pulse = micro / 1_000_000n;
    if (!root || root.status !== "active" || root.alg !== "Ed25519" || root.kid !== cert.issuerKid
      || (root.activeFromPulse && pulse < BigInt(root.activeFromPulse))
      || (root.retiredAtPulse && pulse > BigInt(root.retiredAtPulse))) return;
    const bytes = enrollmentKaiPayload(cert, { ledgerId, sourceHead, kaiUpulse });
    const payload = new TextDecoder().decode(bytes);
    const existing = retained(payload, sig, root.publicKeyRawB64u);
    if (existing) return existing;
    try {
      const signature = base64UrlDecode(sig);
      if (base64UrlEncode(signature) !== sig) return;
      const key = await crypto.subtle.importKey("raw", toArrayBuffer(base64UrlDecode(root.publicKeyRawB64u)), "Ed25519", false, ["verify"]);
      if (!await crypto.subtle.verify("Ed25519", key, toArrayBuffer(signature), bytes)) return;
    } catch { return; }
    const observed = await resumeVerifiedKai(micro, { enrollmentSignature: sig });
    // Two simultaneous cold reads must share one causal successor sequence.
    const issue = retained(payload, sig, root.publicKeyRawB64u) ?? retainLedgerIssuer()(observed);
    known = { payload, sig, key: root.publicKeyRawB64u, issue };
    return issue;
  };
}

export function newerSealIssuer(held?: Issuer, enrollment?: Issuer) {
  return enrollment && (!held || enrollment("head") > held("head")) ? enrollment : held;
}
