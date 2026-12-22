type Worker = Pick<ServiceWorker, 'state' | 'postMessage' | 'addEventListener' | 'removeEventListener'>;
type Events = Partial<Pick<EventTarget, 'addEventListener' | 'removeEventListener'>>;
type Registration = Events & {
  readonly installing?: Worker | null;
  readonly waiting?: Worker | null;
  update(): Promise<unknown>;
};
type WorkerContainer = Events & {
  readonly controller?: object | null;
  getRegistration?(path: string): Promise<Registration | undefined>;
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
  environment: UpdateEnvironment = {page: window, document, online: () => navigator.onLine, now: () => performance.now(), warn: console.warn, reload: () => location.reload()},
  updates = bankAppUpdates,
  canRefreshLaunch?: () => boolean,
  finishLaunch?: () => void,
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
    if (worker && worker === failedWorker) { updates.publish('retry'); return; }
    if (!hasNewController() && !worker) { updates.publish('idle'); return; }
    if (canRefreshLaunch?.() && environment.document.visibilityState === 'visible' && !registration?.installing) {
      updates.apply(() => canRefreshLaunch() && environment.document.visibilityState === 'visible');
      return;
    }
    updates.publish('ready');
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
  let checkedLaunch = false;
  const track = () => {
    const current = registration?.installing ?? registration?.waiting;
    if (current !== trackedWorker) {
      trackedWorker?.removeEventListener('statechange', track);
      trackedWorker = current;
      trackedWorker?.addEventListener('statechange', track);
    }
    sync();
    // Only a successor discovered during the initial check belongs to launch.
    // Once settled, reconnects and periodic checks only offer Update app.
    if (checkedLaunch && !registration?.installing && !request) finishLaunch?.();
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
      // A controlled launch already has a registration. Attach to a waiting
      // successor locally, even offline. Re-registering an unchanged script
      // URL doesn't guarantee a fresh check in this document.
      const held = container.controller && container.getRegistration
        ? await container.getRegistration('/').catch(() => undefined) : undefined;
      if (closed) return;
      const value = held ?? await container.register('/sw.js', {updateViaCache: 'none'});
      if (closed) return;
      registration = value;
      registration.addEventListener?.('updatefound', track);
      registering = false;
      if (held) check(true);
      else track();
    } catch (cause) {
      finishLaunch?.();
      if (!closed && !container.controller) environment.warn('Offline shell registration unavailable:', cause);
    } finally { registering = false; }
  };
  const check = (foreground = false) => {
    if (!closed) track();
    if (closed || registering || reloading || request || registration?.installing || checkInFlight) return;
    if (environment.document.visibilityState !== 'visible' || !environment.online() || (!foreground && environment.now() - lastCheck < CHECK_INTERVAL)) return;
    lastCheck = environment.now();
    if (!registration) { void register(); return; }
    // Discovery failure leaves the current installed build available.
    try {
      checkInFlight = registration.update();
      void checkInFlight.finally(() => {
        checkInFlight = undefined;
        checkedLaunch = true;
        if (!closed) track();
      }).catch(() => {});
    } catch { finishLaunch?.(); }
  };
  container.addEventListener?.('controllerchange', controllerChanged);
  void register();
  const reconnect = () => check(true);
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
  environment.page.addEventListener('online', reconnect);
  environment.document.addEventListener('visibilitychange', onVisibility);

  return () => {
    closed = true;
    clearRequest();
    clearInterval(interval);
    trackedWorker?.removeEventListener('statechange', track);
    registration?.removeEventListener?.('updatefound', track);
    container.removeEventListener?.('controllerchange', controllerChanged);
    environment.page.removeEventListener('pageshow', fromCache);
    environment.page.removeEventListener('online', reconnect);
    environment.document.removeEventListener('visibilitychange', onVisibility);
    updates.setApply();
    updates.publish('idle');
  };
}

// Only the Bank entry opts into hands-free activation. Once the user starts
// interacting, the existing guarded Update app action owns this document.
export function registerBankEntry(container: ServiceWorkerContainer) {
  const launch = location.href;
  if (!container.controller || location.pathname !== '/' || location.search ||
      !['', '#account', '#account/profile'].includes(location.hash)) return registerBankWorker(container);

  const interaction = new AbortController();
  const disarm = () => { if (!interaction.signal.aborted) interaction.abort(); };
  for (const event of ['pointerdown', 'keydown', 'click', 'input', 'submit', 'wheel', 'touchstart', 'popstate', 'hashchange', 'pagehide', 'online', 'offline']) {
    window.addEventListener(event, disarm, {capture:true, passive:true, signal:interaction.signal});
  }
  document.addEventListener('visibilitychange', disarm, {signal:interaction.signal});
  // A slow install must not reclaim a document that is already in use.
  const untouched = () => performance.now() < 5_000 && !interaction.signal.aborted && location.href === launch &&
    !document.activeElement?.matches('input, textarea, select, [contenteditable]') && !window.scrollY;
  const stop = registerBankWorker(container, undefined, bankAppUpdates, untouched, disarm);
  return () => { disarm(); stop(); };
}
