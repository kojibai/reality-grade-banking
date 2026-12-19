import { KAI_PULSE_MOTION_MS } from '../components/kai-klok-motion';

// Event-driven proportions from the Kai breath. Never advance or wait for a clock
// to decide whether an action happened. Only the caller knows the actual result.
const phi = (1 + Math.sqrt(5)) / 2;
const unit = KAI_PULSE_MOTION_MS / phi ** 10; // ~43 ms
const root = 233;
const voices = {
  tap: [3, 1], amount: [2.5, 1], open: [2, 1.6], close: [2, 1.6],
  receive: [2, 2.6], approve: [1.5, 2],
  settled: [2, 5], credited: [1.5, 5], sealed: [2, 6],
} as const;
type Outcome = 'settled' | 'credited' | 'sealed';
type Touch = Exclude<keyof typeof voices, Outcome>;
type Channel = 'sound' | 'haptics';
type Preferences = Readonly<Record<Channel, boolean>>;
const key = 'bankeiz.interaction-feedback.v1';
export const silent: Preferences = {sound: false, haptics: false};
const listeners = new Set<() => void>();
let choices: Partial<Record<Channel, boolean>> = {};
let settings: Preferences | undefined;
let motion: MediaQueryList | undefined;
let audio: AudioContext | undefined;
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

function tone(ctx: AudioContext, at: number, hz: number, duration: number, level: number, endHz = hz) {
  const wave = ctx.createOscillator(), gain = ctx.createGain();
  const end = at + duration;
  wave.frequency.setValueAtTime(hz, at);
  if (hz !== endHz) wave.frequency.exponentialRampToValueAtTime(endHz, end);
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

// Opening a hardware audio device can synchronously block for many frames.
// Let the initiating UI paint first. Coalesce a fast result into that same
// first cue and discard late audio rather than replaying it on a later touch.
function sound(kind: Touch | Outcome, result: boolean, at: number) {
  if (audio) { resumeCue(audio,kind,result,at); return; }
  if (result && !coldCue) return;
  const Audio = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Audio) return;
  coldCue = {kind,result,at};
  if (cancelSetup) return;
  const setup = () => {
    cancelSetup = undefined;
    const cue = coldCue;
    coldCue = undefined;
    if (!cue || document.hidden || !settings?.sound) return;
    try {
      audio = new Audio({latencyHint:'interactive'});
      resumeCue(audio,cue.kind,cue.result,cue.at);
    } catch { release(); }
  };
  const paint = requestAnimationFrame(() => {
    // Yield the first paint without waiting for a second frame or an idle slot.
    const task = window.setTimeout(setup, 0);
    cancelSetup = () => window.clearTimeout(task);
  });
  cancelSetup = () => cancelAnimationFrame(paint);
}

function resumeCue(ctx: AudioContext, kind: Touch | Outcome, result: boolean, at: number) {
  const warm = playing > 0 || idle !== undefined;
  cancelIdleSuspend();
  if (ctx.state === 'running' && warm && !resuming) {
    renderCue(ctx, kind, result);
    return;
  }
  // A mobile audio route may stay suspended indefinitely. Keep one resume
  // promise and replace the pending cue instead of retaining every tap.
  if (resuming) { resuming = {kind,result,at}; return; }
  resuming = {kind,result,at};
  void ctx.resume().then(() => {
    if (audio !== ctx) return;
    const cue = resuming;
    resuming = undefined;
    if (!cue || document.hidden || ctx.state !== 'running') return;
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
  const at = ctx.currentTime, [pitch, length] = voices[kind];
  const hz = pitch * root, duration = length * unit / 1000;
  const glide = kind === 'close' ? 0.8 : kind === 'receive' ? 1.5 : kind === 'open' ? 1.2 : 1;
  const disconnect = tone(ctx, at, hz, duration, result ? 0.036 : 0.022, hz * glide);
  if (kind === 'tap') retireTap = disconnect;
  if (result) {
    const resolution = kind === 'sealed' ? phi : kind === 'credited' ? 4/3 : 3/2;
    tone(ctx, at + duration / phi ** 2, hz * resolution, duration, 0.028);
  }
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
    quietUntil = now + (result ? voices[kind][1] * phi : 1) * unit;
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
