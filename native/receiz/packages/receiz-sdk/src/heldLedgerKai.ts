import { admittedActionLedgerKaiUpulse } from "./actionLedgerKai.js";
import { buildActionLedgerHashMaterial } from "./actionLedgerHashMaterial.js";
import { isRecord, jcsCanonicalize, sha256Hex } from "./verifier/crypto.js";
import { unobservedSealInterval } from "./kaiRecovery.js";
import { continueAdmittedKaiHead } from "./v124Kai.js";

type Issuer = ReturnType<typeof continueAdmittedKaiHead>;

/** Internal projection only. The caller must open the selected, signature-verified
 * portable account first. Never search arbitrary proof history for a high number.
 * The account export is a filtered sequence, so rows need not be adjacent. */
export async function carriedLedgerHead(snapshot: unknown) {
  if (!isRecord(snapshot) || !isRecord(snapshot.account) || !isRecord(snapshot.ledger)) return;
  const uid = snapshot.account.userId;
  const { schema, entries, headHash, entryCount } = snapshot.ledger;
  if (typeof uid !== "string" || !uid || schema !== "receiz.action.ledger.v1"
    || !Array.isArray(entries) || entries.length !== entryCount || !entries.length
    || typeof headHash !== "string" || !/^[a-f0-9]{64}$/u.test(headHash)) return;
  const row: unknown = entries.at(-1);
  if (!isRecord(row) || row.entryHash !== headHash || !isRecord(row.payload)
    || (row.actorUserId !== uid && row.subjectUserId !== uid)
    || typeof row.prevHash !== "string" || !/^[a-f0-9]{64}$/u.test(row.prevHash)
    || typeof row.actionKind !== "string" || typeof row.actionScope !== "string"
    || !(typeof row.actorUserId === "string" || row.actorUserId === null)
    || !(typeof row.subjectUserId === "string" || row.subjectUserId === null)
    || typeof row.route !== "string" || typeof row.deterministicKey !== "string"
    || typeof row.occurredAt !== "string" || typeof row.payloadCanonical !== "string"
    || row.payloadCanonical !== jcsCanonicalize(row.payload) || !isRecord(row.payload.receizTemporalAuthority)) return;
  const authority = row.payload.receizTemporalAuthority;
  if (typeof authority.kaiUpulse !== "string" || authority.kaiUpulse.length > 16) return;
  const micro = admittedActionLedgerKaiUpulse({
    kai_basis: "KKSv1.0", kai_upulse: authority.kaiUpulse, payload: row.payload,
  });
  if (!micro || BigInt(micro) >= BigInt(Number.MAX_SAFE_INTEGER)
    || (row.kaiUpulse !== undefined && row.kaiUpulse !== micro)
    || (row.kaiPulse !== undefined && row.kaiPulse !== String(BigInt(micro) / 1_000_000n))) return;
  // occurredAt is part of the historical hash material only.
  const material = buildActionLedgerHashMaterial({
    prevHash: row.prevHash, actionKind: row.actionKind, actionScope: row.actionScope,
    actorUserId: row.actorUserId, subjectUserId: row.subjectUserId, route: row.route,
    deterministicKey: row.deterministicKey, occurredAtIso: row.occurredAt, payloadCanonical: row.payloadCanonical,
  });
  if (await sha256Hex(material) !== headHash) return;
  return { uid, headHash, micro: BigInt(micro) };
}

/** Scope an interval to its original owner. Re-reading the same head must
 * neither reset its elapsed interval nor consume an issuance tick. */
export function retainLedgerIssuer() {
  let held: { micro: bigint; issue: Issuer } | undefined;
  return (micro: bigint): Issuer => {
    if (!held || micro > held.micro && micro > held.issue("head")) {
      // A newer portable append can still trail this owner's live seals.
      // Carry the issuance sequence alongside the new verified predecessor.
      const prior = held && restored.get(held.issue);
      held = { micro, issue: continueAdmittedKaiHead(micro) };
      if (prior?.live && prior.live("head") >= micro) restored.set(held.issue, prior);
    }
    return held.issue;
  };
}

// A portable account carries its signed position, without an observation
// of the time since export. Scope any live continuation to this issuer only.
// Historical projections and execution/settlement readers never enter here.
const restored = new WeakMap<Issuer, { recover: ReturnType<typeof unobservedSealInterval>; live?: Issuer }>();
export async function restoredAccountSealIssuer(account: Issuer) {
  if (typeof window === "undefined") return account;
  let state = restored.get(account);
  if (!state) {
    state = { recover: unobservedSealInterval(account("head")) };
    restored.set(account, state);
  }
  const current = await state.recover();
  if (current !== undefined && current > account("head") && (!state.live || current > state.live("head"))) {
    state.live = continueAdmittedKaiHead(current);
  }
  return state.live && state.live("head") >= account("head") ? state.live : account;
}
