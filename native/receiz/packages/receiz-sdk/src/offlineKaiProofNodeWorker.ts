import { createPinnedKaiProver } from "./offlineKaiProver.js";
import { admitReceizKksV1ProofCoordinate } from "./v125KaiAuthority.js";

// Keep snarkjs execution and verifier threads here. Time selection belongs
// to the host, so a new process never reads its own epoch for this proof.
if (!process.send) throw new Error("OFFLINE_KAI_PROOF_WORKER_REQUIRED");
let prover: ReturnType<typeof createPinnedKaiProver> | undefined;
let tail = Promise.resolve();
process.on("disconnect", () => process.exit(0));
type Request = { id: number; resources?: { wasm: Uint8Array; zkey: Uint8Array } } &
  ({ witness: { secret: string; zkPoseidonHash: string } } | { candidate: unknown });
process.on("message", (request: Request) => {
  tail = tail.then(async () => {
    try {
      if (!prover) {
        if (!request.resources) throw new Error("OFFLINE_KAI_PROOF_RESOURCE_REQUIRED");
        prover = createPinnedKaiProver(request.resources);
      }
      const prove = await prover;
      const result = "witness" in request
        ? await prove(request.witness)
        : await admitReceizKksV1ProofCoordinate(request.candidate);
      process.send!({ id: request.id, result });
    } catch (error) {
      process.send!({ id: request.id, error: error instanceof Error ? error.message : "OFFLINE_KAI_PROOF_EXECUTION_FAILED" });
    }
  });
});
