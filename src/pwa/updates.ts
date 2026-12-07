type Worker = Pick<ServiceWorker, 'state' | 'postMessage' | 'addEventListener' | 'removeEventListener'>;
type Events = Partial<Pick<EventTarget, 'addEventListener' | 'removeEventListener'>>;
type Registration = Events & {
  readonly installing?: Worker | null;
  readonly waiting?: Worker | null;
  update(): Promise<unknown>;
};
type WorkerContainer = Events & {
  readonly controller?: object | null;
  register(path: string, options: {updateViaCache: 'none'}): Promise<Registration>;
};
type UpdateEnvironment = {
  page: EventTarget;
  document: EventTarget & {readonly visibilityState: string};
  online(): boolean;
  now(): number;
  warn(message: string, cause: unknown): void;
  reload?(): void;
};
type UpdateState = 'idle' | 'ready' | 'applying' | 'retry';

export function createBankAppUpdates() {
  let state: UpdateState = 'idle';
  let apply: ((canReload: () => boolean) => void) | undefined;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    apply(canReload: () => boolean = () => true) { apply?.(canReload); },
    setApply(action?: typeof apply) { apply = action; },
    publish(next: UpdateState) {
      if (next === state) return;
      state = next;
      for (const listener of listeners) listener();
    },
  };
}

export const bankAppUpdates = createBankAppUpdates();
const CHECK_INTERVAL = 60_000;
const ACTIVATION_DEADLINE = 15_000;

export function registerBankWorker(
  container: WorkerContainer,
  environment: UpdateEnvironment = {page: window, document, online: () => navigator.onLine, now: Date.now, warn: console.warn, reload: () => location.reload()},
  updates = bankAppUpdates,
) {
  let closed = false;
  let registering = false;
  let reloading = false;
  let registration: Registration | undefined;
  let trackedWorker: Worker | null | undefined;
  let documentWorker = container.controller;
  let checkInFlight: Promise<unknown> | undefined;
  let lastCheck = environment.now();
  let request: {worker: Worker; canReload: () => boolean; timer: ReturnType<typeof setTimeout>} | undefined;
  let failedWorker: Worker | undefined;

  const waiting = () => {
    const worker = registration?.waiting;
    return container.controller && worker?.state === 'installed' ? worker : undefined;
  };
  const hasNewController = () => Boolean(documentWorker && container.controller && container.controller !== documentWorker);
  const sync = () => {
    if (reloading) return;
    if (request) { updates.publish('applying'); return; }
    const worker = waiting();
    updates.publish(hasNewController() || worker ? (worker && worker === failedWorker ? 'retry' : 'ready') : 'idle');
  };
  const clearRequest = () => {
    if (request) clearTimeout(request.timer);
    request = undefined;
  };
  const reload = (canReload: () => boolean) => {
    if (!canReload()) { sync(); return; }
    reloading = true;
    updates.publish('applying');
    environment.reload?.();
  };
  const controllerChanged = () => {
    documentWorker ??= container.controller;
    const requested = request;
    if (requested && hasNewController()) {
      clearRequest();
      if (container.controller === requested.worker) {
        reload(requested.canReload);
        return;
      }
    }
    sync();
  };
  const track = () => {
    const current = registration?.installing ?? registration?.waiting;
    if (current !== trackedWorker) {
      trackedWorker?.removeEventListener('statechange', track);
      trackedWorker = current;
      trackedWorker?.addEventListener('statechange', track);
    }
    sync();
  };
  updates.setApply(canReload => {
    if (closed || reloading || request || !canReload()) return;
    if (hasNewController()) { reload(canReload); return; }
    const worker = waiting();
    if (!worker) { sync(); return; }
    const fail = () => {
      clearRequest();
      failedWorker = worker;
      sync();
    };
    request = {worker, canReload, timer: setTimeout(fail, ACTIVATION_DEADLINE)};
    sync();
    try { worker.postMessage({type: 'BANK_APPLY_UPDATE', version: 1}); }
    catch { fail(); }
  });

  const register = async () => {
    registering = true;
    try {
      const value = await container.register('/sw.js', {updateViaCache: 'none'});
      if (closed) return;
      registration = value;
      registration.addEventListener?.('updatefound', track);
      controllerChanged();
      track();
    } catch (cause) {
      if (!closed && !container.controller) environment.warn('Offline shell registration unavailable:', cause);
    } finally { registering = false; }
  };
  const check = (foreground = false) => {
    if (!closed) track();
    if (closed || registering || checkInFlight || environment.document.visibilityState !== 'visible' || !environment.online() || (!foreground && environment.now() - lastCheck < CHECK_INTERVAL)) return;
    lastCheck = environment.now();
    if (!registration) { void register(); return; }
    // Discovery failure leaves the current installed build available.
    try {
      checkInFlight = registration.update();
      void checkInFlight.finally(() => { checkInFlight = undefined; if (!closed) track(); }).catch(() => {});
    } catch { /* The registration may no longer be attached. */ }
  };
  container.addEventListener?.('controllerchange', controllerChanged);
  void register();
  const scheduledCheck = () => check();
  const fromCache = (event: Event) => check((event as PageTransitionEvent).persisted === true);
  let hidden = environment.document.visibilityState === 'hidden';
  const onVisibility = () => {
    const wasHidden = hidden;
    hidden = environment.document.visibilityState === 'hidden';
    if (!hidden) check(wasHidden);
  };
  const interval = setInterval(scheduledCheck, CHECK_INTERVAL);
  environment.page.addEventListener('pageshow', fromCache);
  environment.page.addEventListener('online', scheduledCheck);
  environment.document.addEventListener('visibilitychange', onVisibility);

  return () => {
    closed = true;
    clearRequest();
    clearInterval(interval);
    trackedWorker?.removeEventListener('statechange', track);
    registration?.removeEventListener?.('updatefound', track);
    container.removeEventListener?.('controllerchange', controllerChanged);
    environment.page.removeEventListener('pageshow', fromCache);
    environment.page.removeEventListener('online', scheduledCheck);
    environment.document.removeEventListener('visibilitychange', onVisibility);
    updates.setApply();
    updates.publish('idle');
  };
}
