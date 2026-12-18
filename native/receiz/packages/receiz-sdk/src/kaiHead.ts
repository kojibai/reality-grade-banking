import { base64UrlDecode, base64UrlEncode, isRecord, jcsCanonicalize, toArrayBuffer } from "./verifier/crypto.js";
import { receizCurrentPinnedSignatureV4Roots } from "./verifier/roots.js";
import { installedPublicLedger } from "./installedPublicLedger.generated.js";

type Head = Readonly<{ ledgerId: string; sourceHead: string; kaiUpulse: string }>;
export function kaiHeadPayload(challenge: string, head: Head) {
  const { ledgerId, sourceHead, kaiUpulse } = head;
  return new TextEncoder().encode(jcsCanonicalize({
    domain: "receiz.signature-v4.kai-head.v1", challenge, ledgerId, sourceHead, kaiUpulse,
  }));
}

export async function verifyKaiHead(value: unknown, challenge: string) {
  if (!isRecord(value)) return;
  const { kid, ledgerId, sourceHead, kaiUpulse, sig } = value;
  if (typeof kid !== "string" || typeof ledgerId !== "string" || !/^[a-f0-9]{64}$/.test(ledgerId)
    || typeof sourceHead !== "string" || !/^[a-f0-9]{64}$/.test(sourceHead)
    || typeof kaiUpulse !== "string" || !/^[1-9][0-9]{0,15}$/.test(kaiUpulse)
    || typeof sig !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(sig)) return;
  const micro = BigInt(kaiUpulse);
  const root = receizCurrentPinnedSignatureV4Roots().get(kid);
  const pulse = micro / 1_000_000n;
  if (micro >= BigInt(Number.MAX_SAFE_INTEGER) || (installedPublicLedger &&
    (ledgerId !== installedPublicLedger.ledgerId || micro < BigInt(installedPublicLedger.kaiUpulse)))
    || !root || root.status !== "active" || root.alg !== "Ed25519" || !kid.startsWith("receiz.v4.")
    || (root.activeFromPulse && pulse < BigInt(root.activeFromPulse))
    || (root.retiredAtPulse && pulse > BigInt(root.retiredAtPulse))) return;
  const signature = base64UrlDecode(sig);
  if (base64UrlEncode(signature) !== sig) return;
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(base64UrlDecode(root.publicKeyRawB64u)), "Ed25519", false, ["verify"]);
  if (await crypto.subtle.verify("Ed25519", key, toArrayBuffer(signature),
    kaiHeadPayload(challenge, { ledgerId, sourceHead, kaiUpulse }))) return micro;
}
