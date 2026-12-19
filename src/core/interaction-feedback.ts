import { KAI_PULSE_MOTION_MS } from '../components/kai-klok-motion';

// Event-driven proportions from the Kai breath. Never advance or wait for a clock
// to decide whether an action happened. Only the caller knows the actual result.
const phi = (1 + Math.sqrt(5)) / 2;
const unit = KAI_PULSE_MOTION_MS / phi ** 10; // ~43 ms
// Consecutive Fibonacci numbers in Hz. Keep the breath proportions for
// timing only. A pitch ramp would pass through pitches outside this set.
type Pitch = 233 | 377 | 610;
type Outcome = 'settled' | 'credited' | 'sealed';
type Touch = 'tap' | 'amount' | 'open' | 'close' | 'receive' | 'approve';
type Voice = {hz: Pitch; units: number; next?: Pitch; last?: Pitch; harmony?: Pitch};
const voices: Record<Touch | Outcome, Voice> = {
  tap:      {hz: 610, units: 1},
  amount:   {hz: 377, units: 1},
  open:     {hz: 377, units: 1.6, next: 610},
  close:    {hz: 610, units: 1.6, next: 377},
  receive:  {hz: 233, units: 2.6, next: 377, last: 610},
  approve:  {hz: 233, units: 2},
  settled:  {hz: 377, units: 5, harmony: 610},
  credited: {hz: 233, units: 5, harmony: 377},
  sealed:   {hz: 233, units: 6, harmony: 610},
};
type Channel = 'sound' | 'haptics';
type Preferences = Readonly<Record<Channel, boolean>>;
const key = 'bankeiz.interaction-feedback.v1';
export const silent: Preferences = {sound: false, haptics: false};
const listeners = new Set<() => void>();
let choices: Partial<Record<Channel, boolean>> = {};
let settings: Preferences | undefined;
let motion: MediaQueryList | undefined;
let audio: AudioContext | undefined;
let routing: Promise<void> | undefined;
let generation = 0;
let quietUntil = 0;
let playing = 0;
let retireTap: (() => void) | undefined;
// Keep one idle deadline for a burst of taps, never one per oscillator.
// This is power management only. A press never waits for the deadline.
const idleMs = unit * phi ** 8;
let idle: number | undefined;

function cancelIdleSuspend() {
  if (idle !== undefined) window.clearTimeout(idle);
  idle = undefined;
}

function suspendWhenIdle(ctx: AudioContext) {
  if (idle !== undefined || playing || audio !== ctx) return;
  idle = window.setTimeout(() => {
    idle = undefined;
    if (audio !== ctx || playing || resuming) return;
    try { void ctx.suspend().catch(() => { if (audio === ctx) release(); }); }
    catch { release(); }
  }, idleMs);
}
let coldCue: {kind: Touch | Outcome; result: boolean; at: number} | undefined;
let cancelSetup: (() => void) | undefined;
let resuming: typeof coldCue;

function release() {
  cancelIdleSuspend();
  resuming = undefined;
  cancelSetup?.();
  cancelSetup = undefined;
  coldCue = undefined;
  routing = undefined;
  const old = audio;
  audio = undefined;
  playing = 0;
  retireTap = undefined;
  try { void old?.close().catch(() => {}); } catch { /* Optional device output. */ }
}

function deactivate() {
  generation++;
  quietUntil = 0;
  release();
}

function update() {
  const enabled = !motion?.matches;
  const sound = choices.sound ?? enabled, haptics = choices.haptics ?? enabled;
  if (settings?.sound === sound && settings.haptics === haptics) return;
  if (!sound) release();
  settings = {sound, haptics};
  listeners.forEach(notify => notify());
}

function read() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) || '{}');
    choices = {};
    if (typeof saved?.sound === 'boolean') choices.sound = saved.sound;
    if (typeof saved?.haptics === 'boolean') choices.haptics = saved.haptics;
  } catch { /* Keep in-memory choices when storage is unavailable. */ }
  update();
}

export function feedbackPreferences(): Preferences {
  if (typeof window === 'undefined') return silent;
  if (!settings) {
    motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    motion?.addEventListener?.('change', update);
    window.addEventListener('storage', event => { if (event.key === key || event.key === null) read(); });
    window.addEventListener('pagehide', deactivate);
    document.addEventListener('visibilitychange', () => { if (document.hidden) deactivate(); });
    read();
  }
  return settings!;
}

export function subscribeFeedback(notify: () => void) {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}

export function setFeedback(channel: Channel, enabled: boolean) {
  feedbackPreferences();
  choices = {...choices, [channel]: enabled};
  try { window.localStorage.setItem(key, JSON.stringify(choices)); } catch { /* Session only. */ }
  update();
  if (enabled) play('tap', false, channel);
}

function tone(ctx: AudioContext, at: number, hz: Pitch, duration: number, level: number, next?: Pitch, last?: Pitch) {
  const wave = ctx.createOscillator(), gain = ctx.createGain();
  const end = at + duration;
  wave.frequency.setValueAtTime(hz, at);
  // One phase-continuous oscillator. Change pitch near a sine peak,
  // where the slope is zero, to keep the step light.
  if (next) {
    const change = (Math.round(duration / phi ** 2 * hz - 0.25) + 0.25) / hz;
    wave.frequency.setValueAtTime(next, at + change);
    if (last) {
      const span = Math.round((duration / phi - change) * next) / next;
      wave.frequency.setValueAtTime(last, at + change + span);
    }
  }
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + duration / phi ** 5);
  gain.gain.exponentialRampToValueAtTime(0.00001, end);
  wave.connect(gain);
  gain.connect(ctx.destination);
  let connected = true;
  const disconnect = () => {
    if (!connected) return;
    connected = false;
    wave.onended = null;
    wave.disconnect();
    gain.disconnect();
    if (retireTap === disconnect) retireTap = undefined;
    if (audio === ctx) playing--;
  };
  wave.onended = () => {
    disconnect();
    if (audio === ctx && !playing) suspendWhenIdle(ctx);
  };
  wave.start(at);
  wave.stop(end);
  playing++;
  return disconnect;
}

function audioConstructor() {
  return window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
}

function openAudio(prepare = false) {
  const Audio = audioConstructor();
  if (!Audio) return;
  // Browsers with output routing can connect the default speaker
  // asynchronously. Leave the sample rate and device choice to the browser.
  if (prepare && typeof (Audio.prototype as RoutedAudio).setSinkId === 'function') {
    const options = {latencyHint:'interactive',sinkId:{type:'none'}} as const;
    return new Audio(options);
  }
  return new Audio({latencyHint:'interactive'});
}

type RoutedAudio = AudioContext & {setSinkId?: (id: string) => Promise<void>};

// Prepare the same context after navigation has painted. No oscillator
// or resume until an actual gesture. A press wins over queued work.
export function prepareNavigationAudio() {
  if (typeof requestAnimationFrame !== 'function' || !audioConstructor()) return;
  let cancel: (() => void) | undefined;
  const prepare = () => {
    if (document.hidden || audio || cancelSetup || !feedbackPreferences().sound) return;
    const open = () => {
      if (cancelSetup !== cancel) return;
      cancelSetup = undefined;
      if (document.hidden || audio || !settings?.sound) return;
      try {
        const ctx: RoutedAudio | undefined = openAudio(true);
        audio = ctx;
        if (!ctx) return;
        void ctx.suspend().catch(() => { if (audio === ctx && !resuming && !playing) release(); });
        // A routing failure must never leave later gestures on a silent sink.
        if (ctx.setSinkId) {
          routing = ctx.setSinkId('');
          void routing.then(
            () => { if (audio === ctx) routing = undefined; },
            () => { if (audio === ctx) release(); },
          );
        }
      } catch { release(); }
    };
    const paint = requestAnimationFrame(() => {
      if (cancelSetup !== cancel) return;
      if (typeof requestIdleCallback === 'function' && typeof cancelIdleCallback === 'function') {
        const work = requestIdleCallback(open);
        cancel = () => cancelIdleCallback(work);
      } else {
        const task = window.setTimeout(open, 0);
        cancel = () => window.clearTimeout(task);
      }
      cancelSetup = cancel;
    });
    cancel = () => cancelAnimationFrame(paint);
    cancelSetup = cancel;
  };
  prepare();
  document.addEventListener('visibilitychange', prepare);
  return () => {
    document.removeEventListener('visibilitychange', prepare);
    if (cancel && cancelSetup === cancel) { cancel(); cancelSetup = undefined; }
  };
}

// Opening a hardware audio device can synchronously block for many frames.
// Let the initiating UI paint first. Coalesce a fast result into that same
// first cue and discard late audio rather than replaying it on a later touch.
function sound(kind: Touch | Outcome, result: boolean, at: number) {
  if (audio) { resumeCue(audio,kind,result,at,true); return; }
  if (result && !coldCue) return;
  if (!audioConstructor()) return;
  if (coldCue) { coldCue = {kind,result,at}; return; }
  cancelSetup?.();
  coldCue = {kind,result,at};
  const setup = () => {
    cancelSetup = undefined;
    const cue = coldCue;
    coldCue = undefined;
    if (!cue || document.hidden || !settings?.sound) return;
    try {
      audio = openAudio();
      if (audio) resumeCue(audio,cue.kind,cue.result,cue.at);
    } catch { release(); }
  };
  const paint = requestAnimationFrame(() => {
    // Yield the first paint without waiting for a second frame or an idle slot.
    const task = window.setTimeout(setup, 0);
    cancelSetup = () => window.clearTimeout(task);
  });
  cancelSetup = () => cancelAnimationFrame(paint);
}

function resumeCue(ctx: AudioContext, kind: Touch | Outcome, result: boolean, at: number, prepared=false) {
  const warm = playing > 0 || idle !== undefined;
  cancelIdleSuspend();
  if (ctx.state === 'running' && warm && !resuming && !routing) {
    renderCue(ctx, kind, result);
    return;
  }
  // A mobile audio route may stay suspended indefinitely. Keep one resume
  // promise and replace the pending cue instead of retaining every tap.
  if (resuming) { resuming = {kind,result,at}; return; }
  const requested = {kind,result,at};
  resuming = requested;
  // Resume within the user gesture. If the default device is still
  // connecting, only the newest cue may play once both operations finish.
  const resume = routing ? Promise.all([ctx.resume(), routing]) : ctx.resume();
  // Schedule a fresh tap on the prepared audio clock in the gesture.
  // Waiting for the promise callback can put it behind an entire render.
  // Keep results and late cold starts on the original expiry path.
  const scheduled = prepared && !routing && kind === 'tap' && ctx.state !== 'closed';
  if (scheduled) {
    renderCue(ctx, kind, result);
    const deadline = window.setTimeout(() => {
      cancelSetup = undefined;
      if (audio === ctx && ctx.state !== 'running') retireTap?.();
    }, unit * phi ** 2);
    cancelSetup = () => window.clearTimeout(deadline);
  }
  void resume.then(() => {
    if (audio !== ctx) return;
    if (scheduled) { cancelSetup?.(); cancelSetup = undefined; }
    const cue = resuming;
    resuming = undefined;
    if (!cue || document.hidden || ctx.state !== 'running') return;
    if (scheduled && cue === requested) {
      if (!playing) suspendWhenIdle(ctx);
      return;
    }
    if (performance.now() - cue.at > unit * phi ** 2) {
      suspendWhenIdle(ctx);
      return;
    }
    renderCue(ctx, cue.kind, cue.result);
  }).catch(() => { if (audio === ctx) release(); });
}

function renderCue(ctx: AudioContext, kind: Touch | Outcome, result: boolean) {
  // A tap lasts one unit, the minimum interval between taps. Browsers can
  // deliver ended events late. Retire the previous tick on the next tap
  // so stale callbacks cannot exhaust the voice limit or stack old sounds.
  if (kind === 'tap') retireTap?.();
  if (playing + (result ? 2 : 1) > 4) return;
  const at = ctx.currentTime, {hz, units, next, last, harmony} = voices[kind];
  const duration = units * unit / 1000;
  const disconnect = tone(ctx, at, hz, duration, result ? 0.036 : 0.022, next, last);
  if (kind === 'tap') retireTap = disconnect;
  if (harmony) tone(ctx, at + duration / phi ** 2, harmony, duration, 0.028);
}

function play(kind: Touch | Outcome, result: boolean, only?: Channel) {
  try {
    if (typeof document === 'undefined' || document.hidden) return;
    if (!result && navigator.userActivation?.isActive === false) return;
    const prefs = feedbackPreferences();
    if (!prefs.sound && !prefs.haptics) return;
    const now = performance.now();
    if (!result && !only && now < quietUntil) return;
    // Deduplicate the same press without muting the next distinct navigation.
    // Preserve the longer quiet interval for a confirmation chord.
    quietUntil = now + (result ? voices[kind].units * phi : 1) * unit;
    if (prefs.haptics && only !== 'sound') {
      try { navigator.vibrate?.(Math.round(unit / phi ** (result ? 2 : kind === 'approve' ? 3 : 4))); } catch { /* Unsupported. */ }
    }
    if (prefs.sound && only !== 'haptics') sound(kind, result, now);
  } catch { release(); }
}

export function feedback(kind: Touch) { play(kind, false); }

// Keep this callback local to the initiating operation. Restoration, background
// reconciliation and duplicate notifications cannot replay its confirmation.
export function beginFeedback(kind: Touch, result: Outcome) {
  feedback(kind);
  const started = generation;
  let pending = typeof document !== 'undefined' && !document.hidden && navigator.userActivation?.isActive !== false;
  return () => {
    if (pending && started === generation) play(result, true);
    pending = false;
  };
}
