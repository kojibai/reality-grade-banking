import { sha256Hex } from "./verifier/crypto.js";
import { RECEIZ_KAI_SIGIL_VERIFICATION_KEY_ID, type ReceizKaiSigilProofFactoryV1 } from "./v125KaiAuthority.js";

/** These are the canonical KaiSigil circuit resources. The document-seal
 * proving key is a different key and cannot substitute for this one. */
export const RECEIZ_OFFLINE_KAI_PROOF_RESOURCES = Object.freeze({
  wasm: Object.freeze({ filename: "kai_sigil_proof.wasm", sha256: "fc72dd17e30f7e9b178eeac08f1deceec8fff5b757481455e465234fbc35e696" }),
  zkey: Object.freeze({ filename: "kai_sigil_proof_final.zkey", sha256: "838d15799730189054f811e172176df804137374fa8bb6ab7bfd50630cc8986a" }),
  verificationKeyId: RECEIZ_KAI_SIGIL_VERIFICATION_KEY_ID,
});

type FullProve = (
  input: Readonly<{ secret: string; expectedHash: string }>,
  wasm: Uint8Array,
  zkey: Uint8Array,
  logger: undefined,
  witnessOptions: undefined,
  proverOptions: Readonly<{ singleThread: true }>,
) => Promise<Readonly<{ proof: unknown; publicSignals: unknown }>>;

export function validateOfflineKaiProofInput(input: object) {
  if (!input || typeof input !== "object" || Array.isArray(input)
    || ("scope" in input ? input.scope !== "local" ||
      Object.keys(input).some(key => key !== "scope" && key !== "previousCoordinate")
      : Object.keys(input).some(key => key !== "previousKaiSigilProofHead" && key !== "ownerIdentityAdmission"))) {
    throw new TypeError("OFFLINE_KAI_PROOF_INPUT_INVALID");
  }
}

/** Internal only. The isolated Node worker executes the same pinned circuit
 * as the browser without consulting its own fresh process clock. */
type PinnedProver = (input: Pick<Parameters<ReceizKaiSigilProofFactoryV1>[0], "secret" | "zkPoseidonHash">) => ReturnType<ReceizKaiSigilProofFactoryV1>;

export async function createPinnedKaiProver(resources: Readonly<{
  wasm: Uint8Array;
  zkey: Uint8Array;
}>): Promise<PinnedProver> {
  if (!resources || !(resources.wasm instanceof Uint8Array) || !(resources.zkey instanceof Uint8Array)
    || resources.wasm.byteLength === 0 || resources.zkey.byteLength === 0) {
    throw new TypeError("OFFLINE_KAI_PROOF_RESOURCE_REQUIRED");
  }
  if (Object.keys(resources).some(key => key !== "wasm" && key !== "zkey")) throw new TypeError("OFFLINE_KAI_PROOF_RESOURCE_INPUT_INVALID");
  // Retain private copies before the first await. External buffer mutation
  // cannot change the circuit that was admitted by these pinned digests.
  const wasm = new Uint8Array(resources.wasm);
  const zkey = new Uint8Array(resources.zkey);
  const [wasmHash, zkeyHash] = await Promise.all([sha256Hex(wasm), sha256Hex(zkey)]);
  if (wasmHash !== RECEIZ_OFFLINE_KAI_PROOF_RESOURCES.wasm.sha256
    || zkeyHash !== RECEIZ_OFFLINE_KAI_PROOF_RESOURCES.zkey.sha256) {
    throw new TypeError("OFFLINE_KAI_PROOF_RESOURCE_MISMATCH");
  }
  const snarkjs = await import("snarkjs") as unknown as {
    groth16?: { fullProve?: FullProve };
    default?: { groth16?: { fullProve?: FullProve } };
  };
  const groth16 = snarkjs.groth16 ?? snarkjs.default?.groth16;
  if (typeof groth16?.fullProve !== "function") throw new TypeError("OFFLINE_KAI_PROOF_RUNTIME_UNAVAILABLE");
  const fullProve = groth16.fullProve.bind(groth16);
  const prove: PinnedProver = async ({ secret, zkPoseidonHash }) => {
    const result = await fullProve({ secret, expectedHash: zkPoseidonHash }, wasm, zkey, undefined, undefined, { singleThread: true });
    if (!Array.isArray(result.publicSignals) || result.publicSignals.length !== 2
      || result.publicSignals[0] !== zkPoseidonHash || result.publicSignals[1] !== zkPoseidonHash) {
      throw new TypeError("OFFLINE_KAI_PROOF_PUBLIC_SIGNAL_MISMATCH");
    }
    // The existing live authority parses every proof field and verifies it
    // against its pinned KaiSigil verification key before returning a coordinate.
    return { proof: result.proof as Awaited<ReturnType<ReceizKaiSigilProofFactoryV1>>["proof"], publicSignals: [result.publicSignals[0], result.publicSignals[1]] };
  };
  return prove;
}
