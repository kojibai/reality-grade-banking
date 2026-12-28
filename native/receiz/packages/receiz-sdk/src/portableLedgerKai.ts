import { readVerifiedReceizDocumentBytesCanonical } from "./verifier/canonical.js";
import { receizCurrentPinnedSignatureV4Roots } from "./verifier/roots.js";
import { PUBLIC_LEDGER_MAX_BYTES, publicLedgerContinuation, verifyPublicLedgerStatement,
  type PublicLedgerSnapshot } from "./publicLedgerStatement.js";
import { retainLedgerIssuer } from "./heldLedgerKai.js";
import { sha256Hex } from "./verifier/crypto.js";

async function unpack(bytes: Uint8Array) {
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 64 * 1024 * 1024) {
      await reader.cancel();
      throw Error("PUBLIC_LEDGER_FILE_CAPACITY");
    }
    chunks.push(value);
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

// A browser imports the same bytes for inspection and then preparation.
// Reuse only the immediately verified, frozen statement by its exact digest.
let reviewed: { digest: string; snapshot: PublicLedgerSnapshot } | undefined;

// Only the sealed Original crosses this boundary. The inner statement alone
// never supplies a coordinate. Use the same two checks as openInstallationLedger.
export async function readPortableLedgerOriginal(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > PUBLIC_LEDGER_MAX_BYTES) throw Error("PUBLIC_LEDGER_FILE_CAPACITY");
  const exact = new Uint8Array(bytes);
  return readExactLedger(exact, await sha256Hex(exact));
}

async function readExactLedger(exact: Uint8Array, digest: string) {
  if (reviewed?.digest === digest) return reviewed.snapshot;
  const roots = receizCurrentPinnedSignatureV4Roots();
  const opened = await readVerifiedReceizDocumentBytesCanonical({
    fileBytes: exact, filename: "public-ledger.receizbundle",
    mime: "application/vnd.receiz.bundle+json", signatureV4RootPublicKeys: roots,
  });
  if (!opened.ok || !opened.verification.integrity.ok ||
      !["application/json", "application/gzip"].includes(opened.payloadMimeType)) throw Error("PUBLIC_LEDGER_ORIGINAL_REQUIRED");
  const payload = opened.payloadMimeType === "application/gzip" ? await unpack(opened.payloadBytes) : opened.payloadBytes;
  const snapshot = await verifyPublicLedgerStatement(JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(payload)), roots);
  if (!snapshot || BigInt(snapshot.kaiUpulse) >= BigInt(Number.MAX_SAFE_INTEGER)
      || String(opened.verification.bundle?.kaiPulseEternal) !== String(BigInt(snapshot.kaiUpulse) / 1_000_000n)) {
    throw Error("PUBLIC_LEDGER_INSTALLATION_UNVERIFIED");
  }
  reviewed = { digest, snapshot };
  return snapshot;
}

// Account custody, signing hosts and execution readers cannot consume this
// projection. Retain one continuous interval for the selected Ledger.
const retain = retainLedgerIssuer();
let held: { digest: string; snapshot: PublicLedgerSnapshot; issue: ReturnType<typeof retain> } | undefined;
export async function openPortableLedgerKai(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > PUBLIC_LEDGER_MAX_BYTES) throw Error("PUBLIC_LEDGER_FILE_CAPACITY");
  const exact = new Uint8Array(bytes);
  const digest = await sha256Hex(exact);
  if (held?.digest === digest) return held.issue;
  const snapshot = await readExactLedger(exact, digest).catch(() => { throw Error("PUBLIC_LEDGER_INSTALLATION_UNVERIFIED"); });
  if (BigInt(snapshot.kaiUpulse) <= 0n) throw Error("PUBLIC_LEDGER_INSTALLATION_UNVERIFIED");
  // Compare after all awaits, including when two opens complete out of order.
  if (held && publicLedgerContinuation(held.snapshot, snapshot) === "older") throw Error("PUBLIC_LEDGER_INSTALLATION_ROLLBACK");
  held = { digest, snapshot, issue: retain(BigInt(snapshot.kaiUpulse)) };
  return held.issue;
}
