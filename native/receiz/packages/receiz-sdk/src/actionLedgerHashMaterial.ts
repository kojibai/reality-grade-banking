export const ACTION_LEDGER_HASH_VERSION = "RECEIZ_ACTION_LEDGER_V1";

export type ActionLedgerHashInput = {
  prevHash: string;
  actionKind: string;
  actionScope: string;
  actorUserId: string | null;
  subjectUserId: string | null;
  route: string;
  deterministicKey: string;
  occurredAtIso: string;
  payloadCanonical: string;
};

export function buildActionLedgerHashMaterial(input: ActionLedgerHashInput): string {
  return [
    ACTION_LEDGER_HASH_VERSION,
    `prev=${input.prevHash}`,
    `kind=${input.actionKind}`,
    `scope=${input.actionScope}`,
    `actor=${input.actorUserId ?? ""}`,
    `subject=${input.subjectUserId ?? ""}`,
    `route=${input.route}`,
    `det=${input.deterministicKey}`,
    `occurredAt=${input.occurredAtIso}`,
    `payload=${input.payloadCanonical}`,
  ].join("\n");
}
