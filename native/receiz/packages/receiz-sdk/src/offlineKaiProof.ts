import { admitReceizKksV1ProofCoordinate, prepareLiveKaiProofCoordinate, type ReceizKksV1ProofCoordinate } from "./v125KaiAuthority.js";
import { createPinnedKaiProver, validateOfflineKaiProofInput } from "./offlineKaiProver.js";
export { RECEIZ_OFFLINE_KAI_PROOF_RESOURCES } from "./offlineKaiProver.js";

export type ReceizOfflineKaiProofFactory = (input?: Readonly<{
  /** Continue the SDK-admitted Identity Seal when supplied. */
  ownerIdentityAdmission?: unknown;
  /** The consumer must verify this head against its admitted predecessor. */
  previousKaiSigilProofHead?: string | null;
}>) => Promise<ReceizKksV1ProofCoordinate>;

/** Browser-compatible local resource composition. Callers supply already
 * available bytes, never a URL, clock, pulse, verification key or prover. */
export async function createReceizOfflineKaiProofFactory(resources: Readonly<{
  wasm: Uint8Array;
  zkey: Uint8Array;
}>): Promise<ReceizOfflineKaiProofFactory> {
  const prove = await createPinnedKaiProver(resources);
  return Object.freeze(async (input: NonNullable<Parameters<ReceizOfflineKaiProofFactory>[0]> = {}) => {
    validateOfflineKaiProofInput(input);
    // snarkjs may unref worker handles in Node. A bounded execution watchdog
    // keeps the pending proof/admission alive; elapsed time is never proof data.
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        prepareLiveKaiProofCoordinate({ prove, ownerIdentityAdmission: input.ownerIdentityAdmission,
          ...(input.previousKaiSigilProofHead === undefined ? {} : { previousKaiSigilProofHead: input.previousKaiSigilProofHead }),
        }).then(coordinate => admitReceizKksV1ProofCoordinate(coordinate)),
        new Promise<never>((_, reject) => {
          watchdog = setTimeout(() => reject(new Error("OFFLINE_KAI_PROOF_EXECUTION_TIMEOUT")), 30_000);
        }),
      ]);
    } finally { if (watchdog !== undefined) clearTimeout(watchdog); }
  });
}
