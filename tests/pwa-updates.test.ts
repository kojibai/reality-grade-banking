import {expect,it,vi} from 'vitest';
import {createBankAppUpdates,registerBankWorker} from '../src/pwa/updates';

function setup(){
 const visible=new EventTarget() as EventTarget&{visibilityState:string};visible.visibilityState='visible';
 const page=new EventTarget();let now=0,online=true,checks=0,finish:(()=>void)|undefined;
 const registration={update:()=>{checks++;return new Promise<void>(resolve=>{finish=resolve;});}};
 const register=vi.fn(async()=>registration);
 const stop=registerBankWorker({register}, {page,document:visible,online:()=>online,now:()=>now,warn:vi.fn()});
 return{visible,page,register,stop,checks:()=>checks,advance:()=>{now+=61_000;},offline:()=>{online=false;},online:()=>{online=true;},finish:()=>finish?.()};
}
it('checks for a new public build on foreground return without overlapping or repeating the registration check',async()=>{
 const f=setup();await Promise.resolve();
 expect(f.register).toHaveBeenCalledWith('/sw.js',{updateViaCache:'none'});
 f.page.dispatchEvent(new Event('pageshow'));expect(f.checks()).toBe(0);
 f.advance();f.visible.visibilityState='hidden';f.visible.dispatchEvent(new Event('visibilitychange'));expect(f.checks()).toBe(0);
 f.visible.visibilityState='visible';f.visible.dispatchEvent(new Event('visibilitychange'));expect(f.checks()).toBe(1);
 f.advance();f.page.dispatchEvent(new Event('pageshow'));expect(f.checks()).toBe(1);
 f.finish();await Promise.resolve();await Promise.resolve();
 f.page.dispatchEvent(new Event('pageshow'));expect(f.checks()).toBe(2);f.stop();
});
it('checks on a foreground return before the ordinary interval and deduplicates the paired pageshow',async()=>{
 const f=setup();await Promise.resolve();
 f.visible.visibilityState='hidden';f.visible.dispatchEvent(new Event('visibilitychange'));
 f.visible.visibilityState='visible';f.visible.dispatchEvent(new Event('visibilitychange'));
 f.page.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
 expect(f.checks()).toBe(1);
 f.finish();f.stop();
});
it('leaves offline launches alone and releases foreground listeners on teardown',async()=>{
 const f=setup();await Promise.resolve();f.advance();f.offline();f.page.dispatchEvent(new Event('online'));expect(f.checks()).toBe(0);
 f.online();f.page.dispatchEvent(new Event('online'));expect(f.checks()).toBe(1);f.finish();await Promise.resolve();await Promise.resolve();
 f.stop();f.advance();f.page.dispatchEvent(new Event('pageshow'));f.visible.dispatchEvent(new Event('visibilitychange'));expect(f.checks()).toBe(1);
});
it('keeps registration failure optional and never takes over an existing app session',async()=>{
 const warn=vi.fn(),page=new EventTarget(),document=Object.assign(new EventTarget(),{visibilityState:'visible'});
 const stop=registerBankWorker({controller:{},register:async()=>{throw Error('offline');}}, {page,document,online:()=>true,now:()=>0,warn});
 await Promise.resolve();await Promise.resolve();expect(warn).not.toHaveBeenCalled();stop();
});
it('can discover updates after an offline registration failure without reinstalling the app',async()=>{
 const page=new EventTarget(),document=Object.assign(new EventTarget(),{visibilityState:'visible'});let now=0,attempts=0,checks=0;
 const register=async()=>{if(++attempts===1)throw Error('offline');return{update:async()=>{checks++;}};};
 const stop=registerBankWorker({controller:{},register},{page,document,online:()=>true,now:()=>now,warn:vi.fn()});
 await new Promise(resolve=>setImmediate(resolve));now=61_000;page.dispatchEvent(new Event('online'));
 await new Promise(resolve=>setImmediate(resolve));expect(attempts).toBe(2);
 now=122_000;document.dispatchEvent(new Event('visibilitychange'));await new Promise(resolve=>setImmediate(resolve));expect(checks).toBe(1);stop();
});

function lifecycle(controlled = true, canRefreshLaunch?: () => boolean) {
  class Worker extends EventTarget {
    state: ServiceWorkerState = 'installing';
    postMessage = vi.fn();
    installed() { this.state = 'installed'; this.dispatchEvent(new Event('statechange')); }
  }
  const registration = Object.assign(new EventTarget(), {
    installing: null as Worker | null,
    waiting: null as Worker | null,
    update: async () => {},
  });
  const container = Object.assign(new EventTarget(), {
    controller: (controlled ? new Worker() : null) as Worker | null,
    register: async () => registration,
  });
  const page = new EventTarget();
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const reload = vi.fn();
  const updates = createBankAppUpdates();
  const stop = registerBankWorker(container, { page, document, online: () => true, now: () => 0, warn: vi.fn(), reload }, updates, canRefreshLaunch);
  const start = () => {
    const worker = new Worker();
    registration.installing = worker;
    registration.dispatchEvent(new Event('updatefound'));
    return worker;
  };
  const finish = (worker: Worker) => {
    registration.installing = null;
    registration.waiting = worker;
    worker.installed();
  };
  const switchController = (worker: Worker) => {
    registration.waiting = null;
    worker.state = 'activated';
    container.controller = worker;
    container.dispatchEvent(new Event('controllerchange'));
  };
  return { container, registration, document, reload, updates, stop, start, finish, switchController };
}

it('offers the fully installed successor and reloads once after the requested worker takes control', async () => {
  const app = lifecycle();
  try {
    await Promise.resolve();
    const next = app.start();
    expect(app.updates.getSnapshot()).toBe('idle');
    app.finish(next);
    expect(app.updates.getSnapshot()).toBe('ready');
    expect(next.postMessage).not.toHaveBeenCalled();
    app.updates.apply();
    app.updates.apply();
    expect(app.updates.getSnapshot()).toBe('applying');
    expect(next.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'BANK_APPLY_UPDATE', version: 1 });
    expect(app.reload).not.toHaveBeenCalled();
    app.switchController(next);
    app.switchController(next);
    expect(app.reload).toHaveBeenCalledTimes(1);
  } finally { app.stop(); }
});

it('ignores first installation and lets another open window opt in after a handoff', async () => {
  const app = lifecycle(false);
  try {
    await Promise.resolve();
    const first = app.start();
    app.finish(first);
    expect(app.updates.getSnapshot()).toBe('idle');
    app.switchController(first);
    expect(app.updates.getSnapshot()).toBe('idle');
    const next = app.start();
    app.finish(next);
    app.switchController(next);
    expect(app.reload).not.toHaveBeenCalled();
    expect(app.updates.getSnapshot()).toBe('ready');
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
  } finally { app.stop(); }
});

it('keeps a waiting build available when activation does not respond and allows a retry', async () => {
  vi.useFakeTimers();
  const app = lifecycle();
  try {
    await Promise.resolve();
    const next = app.start();
    app.finish(next);
    app.updates.apply();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(app.updates.getSnapshot()).toBe('retry');
    expect(app.reload).not.toHaveBeenCalled();
    app.updates.apply();
    app.switchController(next);
    expect(app.reload).toHaveBeenCalledTimes(1);
  } finally { app.stop(); vi.useRealTimers(); }
});

it('defers a reload if an account action opens while the update is activating', async () => {
  const app = lifecycle();
  try {
    await Promise.resolve();
    const next = app.start();
    app.finish(next);
    let settled = true;
    app.updates.apply(() => settled);
    settled = false;
    app.switchController(next);
    expect(app.reload).not.toHaveBeenCalled();
    expect(app.updates.getSnapshot()).toBe('ready');
    settled = true;
    app.updates.apply(() => settled);
    expect(app.reload).toHaveBeenCalledTimes(1);
  } finally { app.stop(); }
});

it('checks an existing registration on launch and reconnect without re-registering or overlapping', async () => {
  const page = new EventTarget();
  const document = Object.assign(new EventTarget(), {visibilityState:'visible'});
  const update = vi.fn(async () => {});
  const register = vi.fn();
  const getRegistration = vi.fn(async () => ({update}));
  const stop = registerBankWorker({controller:{}, register, getRegistration},
    {page, document, online:() => true, now:() => 0, warn:vi.fn()});
  try {
    await new Promise(resolve => setImmediate(resolve));
    expect(getRegistration).toHaveBeenCalledExactlyOnceWith('/');
    expect(register).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(1);
    page.dispatchEvent(new Event('online'));
    page.dispatchEvent(new Event('pageshow'));
    expect(update).toHaveBeenCalledTimes(2);
    await new Promise(resolve => setImmediate(resolve));
    page.dispatchEvent(new Event('pageshow'));
    expect(update).toHaveBeenCalledTimes(2);
  } finally { stop(); }
});

it('only hands off an untouched visible launch and checks again when control changes', async () => {
  let untouched = true;
  const app = lifecycle(true, () => untouched);
  try {
    await Promise.resolve();
    app.document.visibilityState = 'hidden';
    app.document.dispatchEvent(new Event('visibilitychange'));
    const next = app.start();
    app.finish(next);
    expect(next.postMessage).not.toHaveBeenCalled();
    app.document.visibilityState = 'visible';
    app.document.dispatchEvent(new Event('visibilitychange'));
    expect(next.postMessage).toHaveBeenCalledExactlyOnceWith({type:'BANK_APPLY_UPDATE',version:1});
    untouched = false;
    app.switchController(next);
    expect(app.reload).not.toHaveBeenCalled();
    expect(app.updates.getSnapshot()).toBe('ready');
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
  } finally { app.stop(); }
});

it('leaves a failed automatic activation for manual retry without a loop', async () => {
  const app = lifecycle(true, () => true);
  try {
    await Promise.resolve();
    const next = app.start();
    next.postMessage.mockImplementationOnce(() => { throw Error('terminated'); });
    app.finish(next);
    expect(app.updates.getSnapshot()).toBe('retry');
    expect(next.postMessage).toHaveBeenCalledTimes(1);
    expect(app.reload).not.toHaveBeenCalled();
    app.updates.apply();
    app.switchController(next);
    expect(app.reload).toHaveBeenCalledTimes(1);
  } finally { app.stop(); }
});
