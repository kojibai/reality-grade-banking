import { digestReceizCanonicalV122 } from "./v122Canonical.js";
import { applicationId, closedRecord, digest, domainId, freeze, text } from "./v124Contracts.js";
import type { ReceizDurableExecutionHandleV124 } from "./v124Execution.js";

type HandleAuthority = ReceizDurableExecutionHandleV124["authority"];
function fail(code: string): never { throw new TypeError(code); }
function upulse(value: unknown, code: string): number { if (!Number.isSafeInteger(value) || (value as number) < 0) fail(code); return value as number; }
function authority(value: unknown, field: "handleIsProofAuthority", code: string): HandleAuthority {
  const record = closedRecord(value, [field, "strongerTruth"], code);
  if (record[field] !== false || record.strongerTruth !== "sealed-receiz-proof-object") fail(code);
  return freeze({ [field]: false, strongerTruth: "sealed-receiz-proof-object" }) as HandleAuthority;
}
function coordinates(record: Readonly<Record<string, unknown>>, prefix: string) {
  return freeze({ applicationId: applicationId(record.applicationId, `${prefix}_APPLICATION_INVALID`), domainId: domainId(record.domainId, `${prefix}_DOMAIN_INVALID`), operationKind: text(record.operationKind, `${prefix}_OPERATION_INVALID`), exactPlanDigest: digest(record.exactPlanDigest, `${prefix}_PLAN_DIGEST_INVALID`), semanticIdempotencyKey: text(record.semanticIdempotencyKey, `${prefix}_IDEMPOTENCY_INVALID`), attemptId: text(record.attemptId, `${prefix}_ATTEMPT_INVALID`) });
}
async function receiptDigest(value: Readonly<Record<string, unknown>>): Promise<string> {
  const { schema: _schema, receiptDigest: _receiptDigest, ...basis } = value;
  return digestReceizCanonicalV122({ schema: "receiz.execution-receipt.v124", ...basis });
}

/** Pure coordinate inspection only. It neither authenticates transport nor grants execution custody. */
export async function inspectReceizDurableExecutionHandleV124(value: unknown): Promise<ReceizDurableExecutionHandleV124> {
  const record = closedRecord(value, ["schema", "executionId", "applicationId", "domainId", "operationKind", "exactPlanDigest", "semanticIdempotencyKey", "attemptId", "stagedAtKaiUPulse", "handleDigest", "authority", "receiptDigest"], "V124_EXECUTION_HANDLE_CLOSED_SHAPE_INVALID");
  if (record.schema !== "receiz.durable-execution-handle.v124") fail("V124_EXECUTION_HANDLE_SCHEMA_INVALID");
  const base = { schema: "receiz.durable-execution-handle.v124" as const, executionId: text(record.executionId, "V124_EXECUTION_HANDLE_INVALID"), ...coordinates(record, "V124_EXECUTION_HANDLE"), stagedAtKaiUPulse: upulse(record.stagedAtKaiUPulse, "V124_EXECUTION_HANDLE_UPULSE_INVALID"), handleDigest: digest(record.handleDigest, "V124_EXECUTION_HANDLE_INVALID"), authority: authority(record.authority, "handleIsProofAuthority", "V124_EXECUTION_HANDLE_AUTHORITY_INVALID") as HandleAuthority, receiptDigest: digest(record.receiptDigest, "V124_EXECUTION_HANDLE_INVALID") };
  if (base.handleDigest !== await digestReceizCanonicalV122({ schema: "receiz.execution-handle.v124", executionId: base.executionId, exactPlanDigest: base.exactPlanDigest, attemptId: base.attemptId }) || base.receiptDigest !== await receiptDigest(base)) fail("V124_EXECUTION_HANDLE_RECEIPT_INVALID");
  return freeze(base);
}
