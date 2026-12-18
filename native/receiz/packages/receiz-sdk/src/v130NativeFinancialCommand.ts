import { canonicalizeReceizV122, digestReceizCanonicalV122 } from "./v122Canonical.js";
import { applicationId, canonicalBytes, closedRecord, digest, freeze, text, validateReceizOperationPlanV124, type ReceizOperationPlanV124 } from "./v124Contracts.js";
import { planAtomicOperationV124, type ReceizAtomicOperationInputV124, type ReceizDurableExecutionHandleV124 } from "./v124Execution.js";
import { inspectReceizDurableExecutionHandleV124 } from "./v124ExecutionHandle.js";
import { deriveReceizNativeValueExecutionIdV123 } from "./v123ValueExecution.js";
import { validateReceizValueIntentV122, type ReceizWorldValueIntentV122 } from "./v122Value.js";
import { RECEIZ_CURRENT_REGISTRY_DIGEST } from "./releaseIdentity.js";
import { RECEIZ_LIVING_SUBJECT_REDUCER_DIGEST } from "./livingSubjects.js";

export type ReceizNativeFinancialCommandV130 = Readonly<{
  schema: "receiz.native-financial-command.v130";
  handle: ReceizDurableExecutionHandleV124;
  plan: ReceizOperationPlanV124;
  nativeExecution: Readonly<{ accountId: string; applicationId: string; executionId: string; idempotencyKey: string; valueIntentDigest: string }>;
}>;
const code = "V130_NATIVE_FINANCIAL_COMMAND_INVALID";
function fail(): never { throw new TypeError(code); }

/** A subordinate command projection, never Source/funding/transport admission.
 * Snapshot canonical data before awaiting; accessors, private extra fields and
 * later caller mutation cannot change the inspected command. */
export async function inspectReceizNativeFinancialCommandV130(value: unknown): Promise<ReceizNativeFinancialCommandV130> {
  const snapshot: unknown = JSON.parse(canonicalizeReceizV122(value));
  const record = closedRecord(snapshot, ["schema", "handle", "plan", "nativeExecution"], code);
  if (record.schema !== "receiz.native-financial-command.v130") fail();
  const native = closedRecord(record.nativeExecution, ["accountId", "applicationId", "executionId", "idempotencyKey", "valueIntentDigest"], code);
  const accountId = text(native.accountId, code);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(accountId)) fail();
  const app = applicationId(native.applicationId, code), nativeExecutionId = text(native.executionId, code);
  const idempotencyKey = text(native.idempotencyKey, code), valueIntentDigest = digest(native.valueIntentDigest, code);
  const plan = await validateReceizOperationPlanV124(record.plan);
  const handle = await inspectReceizDurableExecutionHandleV124(record.handle);
  const { value: payload } = await canonicalBytes(plan.exactPlanBytesB64u, plan.exactPlanDigest, code);
  const atomic = closedRecord(payload, ["schema", "atomicOperationId", "applicationId", "domainId", "operations", "participants", "expectedParticipantHeads", "semanticIdempotencyKey", "attemptId"], code);
  if (atomic.schema !== "receiz.atomic-operation.v124" || !Array.isArray(atomic.operations) || atomic.operations.length !== 1) fail();
  const operation = closedRecord(atomic.operations[0], ["operationId", "category", "domainId", "registryDigest", "reducerDigest", "participants", "payload"], code);
  if (operation.category !== "reserve" && operation.category !== "settlement") fail();
  // Native effects already use these exact registry/reducer coordinates.
  // Generic V124 domains remain valid; no domain allowlist or identity mapping.
  if (operation.registryDigest !== RECEIZ_CURRENT_REGISTRY_DIGEST || operation.reducerDigest !== RECEIZ_LIVING_SUBJECT_REDUCER_DIGEST) fail();
  const intent = closedRecord(operation.payload, ["schema", "rail", "amountPhiMicro", "usdPerPhiMicrocents", "quotedUsdCents", "priceBasisDigest", "sourceProofObjectId", "sourceValueHead", "destinationSubjectId", "expectedDestinationHead", "idempotencyKey", "valueIntentDigest"], code) as unknown as ReceizWorldValueIntentV122;
  if (Object.values(intent).some(value => typeof value !== "string")) fail();
  if (intent.schema !== "receiz.world.value-intent.v122" || intent.rail !== operation.category || !await validateReceizValueIntentV122(intent)
    || !/^[0-9a-f]{64}$/.test(intent.sourceValueHead) || !/^[0-9a-f]{64}$/.test(intent.expectedDestinationHead)) fail();
  const reconstructed = await planAtomicOperationV124({ applicationId: atomic.applicationId, operations: atomic.operations, participants: atomic.participants,
    expectedParticipantHeads: atomic.expectedParticipantHeads, semanticIdempotencyKey: atomic.semanticIdempotencyKey, attemptId: atomic.attemptId } as ReceizAtomicOperationInputV124);
  if (canonicalizeReceizV122(reconstructed) !== canonicalizeReceizV122(plan) || Object.keys(plan.expectedParticipantHeads).length !== 2) fail();
  if (app !== plan.applicationId || valueIntentDigest !== intent.valueIntentDigest || idempotencyKey !== intent.idempotencyKey
    || nativeExecutionId !== await deriveReceizNativeValueExecutionIdV123({ applicationId: app, userId: accountId, idempotencyKey })) fail();
  for (const key of ["applicationId", "domainId", "operationKind", "exactPlanDigest", "semanticIdempotencyKey", "attemptId"] as const) if (handle[key] !== plan[key]) fail();
  const sdkExecutionId = `receiz:execution:${await digestReceizCanonicalV122({ schema: "receiz.execution-coordinate.v124", applicationId: plan.applicationId, domainId: plan.domainId, operationKind: plan.operationKind, semanticIdempotencyKey: plan.semanticIdempotencyKey })}`;
  if (handle.executionId !== sdkExecutionId) fail();
  return freeze({ schema: "receiz.native-financial-command.v130", handle, plan, nativeExecution: { accountId, applicationId: app, executionId: nativeExecutionId, idempotencyKey, valueIntentDigest } });
}

/** Revalidate transported input; its TypeScript annotation carries no authority. */
export async function readReceizNativeFinancialCommandIntentV130(command: ReceizNativeFinancialCommandV130): Promise<ReceizWorldValueIntentV122> {
  const checked = await inspectReceizNativeFinancialCommandV130(command);
  const { value } = await canonicalBytes(checked.plan.exactPlanBytesB64u, checked.plan.exactPlanDigest, code);
  return freeze((value as { operations: { payload: ReceizWorldValueIntentV122 }[] }).operations[0]!.payload);
}
