import { prepareSealKai } from "./kaiRecovery.js";
import { verifyReceizArtifactAdmission } from "./artifactAdmission.js";
import { carriedLedgerHead, restoredAccountSealIssuer, retainLedgerIssuer } from "./heldLedgerKai.js";
import { prepareReceizKai, restoreOfflineKai, readKaiExecutionBound, issueFreshSealKai, type ReceizKaiNow } from "./v124Kai.js";
import { committedKaiIssuer } from "./v125KaiAuthority.js";

// Only the SDK binds an exact sealer to its private verified custody.
// A copied sealer or caller-supplied coordinate conveys no authority.
export const localSealKai = new WeakMap<object, () => Promise<ReceizKaiNow | undefined>>();

async function accountIssuer(custody: object) {
  const admission = await verifyReceizArtifactAdmission(custody);
  if ("code" in admission || admission.profile !== "identity") throw new TypeError("IDENTITY_ADMISSION_CUSTODY_REQUIRED");
  const { portableStateVerified, verifiedState } = admission.recoveredState;
  if (portableStateVerified !== true) return;
  const head = await carriedLedgerHead(verifiedState);
  return head;
}
const held = new WeakMap<object, ReturnType<typeof accountIssuer>>();
const histories = new WeakMap<object, ReturnType<typeof retainLedgerIssuer>>();

/** @internal Share a verified append only within its original admission.
 * The app checks the portable signature, key and linked account first. */
export function retainAdmittedAccountHead(admission: object, head: NonNullable<Awaited<ReturnType<typeof carriedLedgerHead>>>) {
  const retain = histories.get(admission) ?? retainLedgerIssuer();
  histories.set(admission, retain);
  return retain(head.micro);
}

/** @internal The browser and SDK must share the issuer of the very same
 * admitted Identity Seal. Reopening its public report grants no custody. */
export async function admittedAccountIssuer(input: object) {
  const pending = held.get(input) ?? accountIssuer(input);
  held.set(input, pending);
  const verified = await pending;
  return verified && retainAdmittedAccountHead(input, verified);
}

export async function admittedSealIssuer(input: object, refreshAccount = false) {
  const account = await admittedAccountIssuer(input);
  // The host may restore its Memory Crystal after opening the signer.
  const crystal = committedKaiIssuer(input);
  if (crystal && (!account || crystal("head") >= account("head"))) return crystal;
  return account && refreshAccount ? restoredAccountSealIssuer(account) : account;
}

export async function offlineSealKai(input: unknown, mode: "issue" | "head" = "issue", localOnly = false): Promise<ReceizKaiNow> {
  if (input !== undefined) {
    if (!input || typeof input !== "object") throw new TypeError("IDENTITY_ADMISSION_CUSTODY_REQUIRED");
    const issue = await admittedSealIssuer(input, !localOnly);
    if (issue) {
      const micro = issue(mode);
      return Object.freeze({ pulse: Number(micro / 1_000_000n), uPulse: Number(micro) });
    }
  }
  // A V4 enrollment exists independently of an account. Observing signer
  // validity must not consume the next issuance coordinate.
  if (localOnly) await restoreOfflineKai();
  else await prepareSealKai(prepareReceizKai);
  if (mode === "issue") return issueFreshSealKai();
  const micro = readKaiExecutionBound("head");
  return Object.freeze({ pulse: Number(micro / 1_000_000n), uPulse: Number(micro) });
}
