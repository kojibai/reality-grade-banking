export type ActionLedgerKaiAdmissionRow = Readonly<{
  kai_upulse?: string | number | null;
  kai_pulse?: string | number | null;
  kai_basis?: string | null;
  payload?: Record<string, unknown> | null;
}>;

/**
 * Admit only the KKS coordinate carried by the persisted append's own
 * temporal-authority payload. The database columns are an index of that
 * stronger proof-bearing coordinate, never an independent authority.
 */
export function admittedActionLedgerKaiUpulse(row: ActionLedgerKaiAdmissionRow | null): string | null {
  if (!row || row.kai_basis !== "KKSv1.0") return null;
  const stored = String(row.kai_upulse ?? "").trim();
  if (!/^(0|[1-9][0-9]*)$/u.test(stored)) return null;
  const authority = row.payload?.receizTemporalAuthority;
  if (!authority || typeof authority !== "object" || Array.isArray(authority)) return null;
  const carried = authority as Record<string, unknown>;
  if (
    carried.schema !== "receiz.kks-v1.proof-coordinate.v1"
    || carried.kksVersion !== "KKSv1.0"
    || carried.kaiUpulse !== stored
    || carried.temporalAuthority !== "kai-pulse-monotonic-frequency-from-genesis"
    || carried.chronosRole !== "descriptive-projection-only"
    || carried.createdAtAuthority !== false
    || carried.networkRequired !== false
  ) return null;
  const storedPulse = String(row.kai_pulse ?? "").trim();
  if (storedPulse && !/^(0|[1-9][0-9]*)$/u.test(storedPulse)) return null;
  if (storedPulse && BigInt(stored) / 1_000_000n !== BigInt(storedPulse)) return null;
  return stored;
}
