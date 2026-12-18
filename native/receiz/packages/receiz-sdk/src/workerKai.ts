import { microPulsesFromElapsedUsV124 } from "./v124KaiBridge.generated.js";
import { sha256Hex } from "./verifier/crypto.js";

// The caller has already verified the exact signed head. Only the Receiz
// controller can extend its observed interval. Never ask a host application's
// service worker to choose the time, or carry a worker epoch across restarts.
function controller() {
  if (typeof window === "undefined" || window.location.origin !== "https://receiz.com") return;
  const worker = window.navigator.serviceWorker?.controller;
  if (worker?.state !== "activated") return;
  const url = new URL(worker.scriptURL);
  if (url.origin === window.location.origin && url.pathname === "/sw.js") return worker;
}

const type = "RECEIZ_KAI_ELAPSED_V1";

// The worker observes the capture before proving begins. Bind its own reading
// to a digest only after that exact local append succeeds. No client time
// crosses this boundary, and an interrupted proof cannot publish a head.
export function beginSealObservation() {
  try {
    const worker = controller();
    if (!worker) return;
    const token = crypto.randomUUID();
    worker.postMessage({ type: "RECEIZ_KAI_CAPTURE_V1", token });
    return (digest: string) => {
      try {
        if (controller() === worker) worker.postMessage({ type: "RECEIZ_KAI_COMMIT_V1", token, digest });
      } catch { /* An optional observation cannot undo the append. */ }
    };
  } catch { return; }
}

export function observeSealCommitment(digest: string) {
  try { controller()?.postMessage({ type, digest }); } catch { /* Optional, even during controller replacement. */ }
}

type Source = { commitmentDigest: string } | { enrollmentSignature: string };

// Only a capture-aware controller can distinguish zero elapsed from a miss.
// A legacy miss cannot establish continuity for a new GPU reader.
export function observedSealKai(micro: bigint, source: { commitmentDigest: string }) {
  return queryWorker(micro, source, "RECEIZ_KAI_CAPTURE_ELAPSED_V1");
}

export async function resumeVerifiedKai(micro: bigint, source: Source): Promise<bigint> {
  return await queryWorker(micro, source, type) ?? micro;
}

async function queryWorker(micro: bigint, source: Source, request: string): Promise<bigint | undefined> {
  try {
    const worker = controller();
    if (!worker) return;
    const digest = "commitmentDigest" in source ? source.commitmentDigest : await sha256Hex(source.enrollmentSignature);
    if ("enrollmentSignature" in source) observeSealCommitment(digest);
    const { port1, port2 } = new MessageChannel();
    const elapsedUs = await new Promise<unknown>((resolve) => {
      // An older controller can ignore this message. Never require a reply.
      const finish = (value?: unknown) => {
        clearTimeout(timeout);
        port1.close();
        resolve(value);
      };
      const timeout = setTimeout(finish, 50);
      port1.onmessageerror = () => finish();
      port1.onmessage = event => finish(event.data);
      try { worker.postMessage({ type: request, digest }, [port2]); } catch { finish(); }
    });
    if (typeof elapsedUs === "number" && Number.isSafeInteger(elapsedUs) && elapsedUs >= 0 && controller() === worker) {
      const advanced = micro + microPulsesFromElapsedUsV124(BigInt(elapsedUs));
      if (advanced < BigInt(Number.MAX_SAFE_INTEGER)) return advanced;
    }
  } catch { /* Keep the admitted predecessor when worker access is unavailable. */ }
}
