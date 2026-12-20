// Tag only a failed transport. A TypeError from proof admission or storage
// never authorizes another attempt. Preserve the original SDK error.
const lost = new WeakSet<object>();
export function markTransportFailure(error: unknown): never {
  if (error instanceof TypeError || error instanceof Error && error.name === 'TimeoutError') lost.add(error);
  throw error;
}

export function interruptedPayment(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (lost.has(error)) return true;
  const {status} = error as Error & {status?: number};
  return error.name === 'ReceizHttpError' && status !== undefined &&
    (status === 408 || status === 425 || status === 429 || status >= 500 && status < 600);
}

// One wake-up per interrupted queue, scoped to the open Identity. The owning
// queue still controls admission, locking, recovery and the exact request.
export function paymentRetry(signal: AbortSignal, resume: () => Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = 5_000;
  function clear() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    delay = 5_000;
  }
  function active() {
    return !signal.aborted && typeof navigator !== 'undefined' && navigator.onLine !== false &&
      (typeof document === 'undefined' || document.visibilityState !== 'hidden');
  }
  signal.addEventListener('abort', clear, {once:true});
  return (interrupted: boolean) => {
    if (!interrupted || !active()) return clear();
    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (active()) void resume().catch(() => {});
    }, delay);
    delay = Math.min(160_000, delay * 2);
  };
}
