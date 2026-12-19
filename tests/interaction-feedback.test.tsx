// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach, expect, it, vi} from 'vitest';
import {beginFeedback, feedback, feedbackPreferences, prepareNavigationAudio, setFeedback} from '../src/core/interaction-feedback';
import {AppearanceSettings} from '../src/features/account/AppearanceSettings';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const vibrate=vi.fn();
const started=vi.fn(), ended=vi.fn(), close=vi.fn(), suspend=vi.fn();
const waves:Array<{onended:()=>void;frequency:ReturnType<typeof param>}>=[];
const create=vi.fn();
const param=()=>({setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn()});
class TestAudio {
 constructor(){create();}
 currentTime=0;
 state='running';
 createGain(){return {gain:param(),connect:vi.fn(),disconnect:vi.fn()};}
 createOscillator(){
  const wave={frequency:param(),start:started,stop:ended,connect:vi.fn(),disconnect:vi.fn(),onended:()=>{}};
  waves.push(wave);
  return wave;
 }
 async resume(){}
 async suspend(){suspend();}
 async close(){close();}
}

async function flushAudio(){
 // The post-paint setup task and the device resume promise.
 await Promise.resolve();
 await new Promise<void>(resolve=>window.setTimeout(resolve,0));
}
function setup(){
 vi.stubGlobal('AudioContext',TestAudio);
 vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{queueMicrotask(()=>callback(performance.now()));return 1;});
 Object.defineProperty(navigator,'vibrate',{configurable:true,value:vibrate});
}
afterEach(()=>{
 window.dispatchEvent(new Event('pagehide'));
 localStorage.removeItem('bankeiz.interaction-feedback.v1');
 window.dispatchEvent(new StorageEvent('storage',{key:null}));
 Reflect.deleteProperty(navigator,'vibrate');
 vi.useRealTimers();
 vi.unstubAllGlobals();
 vi.restoreAllMocks();
 vi.clearAllMocks();
 waves.length=0;
});

it('uses a single lazy context, bounds repeated taps and disconnects after the last note',async()=>{
 setup();
 expect(feedbackPreferences()).toEqual({sound:true,haptics:true});
 expect(create).not.toHaveBeenCalled();
 for(let i=0;i<50;i++)feedback('tap');
 expect(create).not.toHaveBeenCalled();
 await flushAudio();
 expect(create).toHaveBeenCalledOnce();
 expect(vibrate).toHaveBeenCalledOnce();
 expect(started).toHaveBeenCalledOnce();
 expect(ended).toHaveBeenCalledOnce();
 vi.useFakeTimers();
 waves[0].onended();
 expect(suspend).not.toHaveBeenCalled();
 vi.advanceTimersByTime(2500);
 expect(suspend).toHaveBeenCalledOnce();
 window.dispatchEvent(new Event('pagehide'));
 expect(close).toHaveBeenCalledOnce();
});

it('plays the resolution once, and drops delayed results on backgrounding',async()=>{
 setup();
 const confirm=beginFeedback('approve','settled');
 await flushAudio();
 expect(started).toHaveBeenCalledOnce();
 confirm();confirm();
 expect(started).toHaveBeenCalledTimes(3);
 expect(vibrate).toHaveBeenCalledTimes(2);
 const stale=beginFeedback('open','credited');
 window.dispatchEvent(new Event('pagehide'));
 stale();
 expect(vibrate).toHaveBeenCalledTimes(2);
});

it('keeps sound and touch independent and silences active output when muted',async()=>{
 setup();
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<AppearanceSettings/>));
  const [sound,touch]=host.querySelectorAll<HTMLButtonElement>('[role=switch]');
  feedback('receive');
  await flushAudio();
  await act(async()=>sound.click());
  expect(close).toHaveBeenCalledOnce();
  expect(sound.getAttribute('aria-checked')).toBe('false');
  expect(touch.getAttribute('aria-checked')).toBe('true');
  await act(async()=>touch.click());
  beginFeedback('approve','settled')();
  expect(vibrate).toHaveBeenCalledOnce();
  await act(async()=>sound.click());
  await flushAudio();
  expect(vibrate).toHaveBeenCalledOnce();
  expect(create).toHaveBeenCalledTimes(2);
  expect(JSON.parse(localStorage.getItem('bankeiz.interaction-feedback.v1')!)).toEqual({sound:true,haptics:false});
 }finally{act(()=>root.unmount());}
});

it('keeps actions usable with unavailable storage and rejected device output',async()=>{
 setup();
 vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('denied');});
 vibrate.mockImplementationOnce(()=>{throw Error('denied');});
 vi.spyOn(TestAudio.prototype,'resume').mockRejectedValueOnce(Error('blocked'));
 setFeedback('sound',true);
 await flushAudio();
 expect(started).not.toHaveBeenCalled();
 expect(()=>feedback('close')).not.toThrow();
});

it('coalesces a fast result and cancels setup when the app closes before first paint',async()=>{
 setup();
 beginFeedback('approve','settled')();
 await flushAudio();
 expect(started).toHaveBeenCalledTimes(2);
 window.dispatchEvent(new Event('pagehide'));
 feedback('receive');
 window.dispatchEvent(new Event('pagehide'));
 await flushAudio();
 expect(create).toHaveBeenCalledOnce();
 expect(close).toHaveBeenCalledOnce();
});

it('bounds pending audio work even when the device never finishes resuming',async()=>{
 setup();
 let finish!:()=>void;
 const resume=vi.spyOn(TestAudio.prototype,'resume').mockImplementation(()=>new Promise<void>(resolve=>{finish=resolve;}));
 feedback('open');
 await flushAudio();
 for(let i=0;i<1000;i++)beginFeedback('approve','settled')();
 expect(resume).toHaveBeenCalledOnce();
 expect(started).not.toHaveBeenCalled();
 window.dispatchEvent(new Event('pagehide'));
 finish();
 await flushAudio();
 expect(started).not.toHaveBeenCalled();
 expect(close).toHaveBeenCalledOnce();
});

it('keeps distinct dock taps warm with one idle suspend and no extra resume until idle',async()=>{
 setup();
 const resume=vi.spyOn(TestAudio.prototype,'resume');
 feedback('tap');
 await flushAudio();
 const first=performance.now();
 vi.useFakeTimers();
 vi.spyOn(performance,'now').mockReturnValue(first);
 waves[0].onended();
 for(let i=1;i<=24;i++){
  vi.advanceTimersByTime(80);
  vi.mocked(performance.now).mockReturnValue(first+i*80);
  feedback('tap');
  feedback('tap');
  expect(started).toHaveBeenCalledTimes(i+1);
  waves[i].onended();
 }
 expect(create).toHaveBeenCalledOnce();
 expect(resume).toHaveBeenCalledOnce();
 expect(suspend).not.toHaveBeenCalled();
 expect(vibrate).toHaveBeenCalledTimes(25);
 vi.advanceTimersByTime(2500);
 expect(suspend).toHaveBeenCalledOnce();
 vi.mocked(performance.now).mockReturnValue(first+5000);
 feedback('open');
 await Promise.resolve();
 expect(resume).toHaveBeenCalledTimes(2);
 expect(started).toHaveBeenCalledTimes(26);
 waves[25].onended();
 window.dispatchEvent(new Event('pagehide'));
 vi.advanceTimersByTime(3000);
 expect(suspend).toHaveBeenCalledOnce();
 expect(close).toHaveBeenCalledOnce();
});

it('does not lose navigation ticks when the browser delays ended callbacks',async()=>{
 setup();
 feedback('tap');
 await flushAudio();
 const first=performance.now();
 vi.useFakeTimers();
 vi.spyOn(performance,'now').mockReturnValue(first);
 const late=waves[0].onended;
 for(let i=1;i<=12;i++){
  vi.mocked(performance.now).mockReturnValue(first+i*80);
  feedback('tap');
  expect(waves[i-1].onended).toBeNull();
  expect(started).toHaveBeenCalledTimes(i+1);
 }
 late();
 vi.advanceTimersByTime(2500);
 expect(suspend).not.toHaveBeenCalled();
 waves[12].onended();
 vi.advanceTimersByTime(2500);
 expect(suspend).toHaveBeenCalledOnce();
});

it('prepares one silent context after paint and schedules the first tap before a busy render',async()=>{
 setup();
 const resume=vi.spyOn(TestAudio.prototype,'resume');
 vi.stubGlobal('requestIdleCallback',undefined);
 const dispose=prepareNavigationAudio();
 try{
  expect(create).not.toHaveBeenCalled();
  await flushAudio();
  expect(create).toHaveBeenCalledOnce();expect(suspend).toHaveBeenCalledOnce();
  expect(resume).not.toHaveBeenCalled();expect(started).not.toHaveBeenCalled();
  document.dispatchEvent(new Event('visibilitychange'));
  feedback('tap');
  expect(started).toHaveBeenCalledOnce();expect(resume).toHaveBeenCalledOnce();
  await flushAudio();
  expect(started).toHaveBeenCalledOnce();expect(create).toHaveBeenCalledOnce();
  window.dispatchEvent(new Event('pagehide'));
  expect(close).toHaveBeenCalledOnce();
 }finally{dispose?.();}
});

it('lets the gesture take over pending preparation and never opens after mute or unmount',async()=>{
 setup();
 let idle!:()=>void;
 vi.stubGlobal('requestIdleCallback',(callback:()=>void)=>{idle=callback;return 42;});
 const cancel=vi.fn();vi.stubGlobal('cancelIdleCallback',cancel);
 const dispose=prepareNavigationAudio();
 await Promise.resolve();dispose?.();idle();
 expect(create).not.toHaveBeenCalled();
 const stop=prepareNavigationAudio();
 try{
  await Promise.resolve();setFeedback('sound',false);idle();
  expect(create).not.toHaveBeenCalled();
 }finally{stop?.();}
 localStorage.removeItem('bankeiz.interaction-feedback.v1');
 window.dispatchEvent(new StorageEvent('storage',{key:null}));
 const finish=prepareNavigationAudio();
 try{
  await Promise.resolve();feedback('tap');idle();
  expect(cancel).toHaveBeenCalledTimes(3);
  await flushAudio();
  expect(create).toHaveBeenCalledOnce();expect(started).toHaveBeenCalledOnce();
 }finally{finish?.();}
});

it('retires a prepared tick when a suspended route fails to wake in time',async()=>{
 setup();
 vi.stubGlobal('requestIdleCallback',undefined);
 let wake!:()=>void;
 vi.spyOn(TestAudio.prototype,'resume').mockImplementationOnce(()=>new Promise<void>(resolve=>{wake=resolve;}));
 const dispose=prepareNavigationAudio();
 try{
  await flushAudio();vi.useFakeTimers();
  vi.spyOn(TestAudio.prototype,'createOscillator').mockImplementationOnce(function(this:TestAudio){
   this.state='suspended';
   const wave={frequency:param(),start:started,stop:ended,connect:vi.fn(),disconnect:vi.fn(),onended:()=>{}};
   waves.push(wave);return wave;
  });
  feedback('tap');expect(started).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(150);expect(waves[0].onended).toBeNull();
  wake();await Promise.resolve();
  expect(started).toHaveBeenCalledOnce();
 }finally{dispose?.();}
});

it('connects only the default output asynchronously and recovers from rejected routing',async()=>{
 setup();
 vi.stubGlobal('requestIdleCallback',undefined);
 const options:unknown[]=[],route=vi.fn().mockRejectedValue(new Error('unsupported route'));
 class Routed extends TestAudio {
  constructor(input:unknown){super();options.push(input);}
  setSinkId(id:string){return route(id);}
 }
 vi.stubGlobal('AudioContext',Routed);
 const dispose=prepareNavigationAudio();
 try{
  await flushAudio();
  expect(options).toEqual([{latencyHint:'interactive',sinkId:{type:'none'}}]);
  expect(route).toHaveBeenCalledExactlyOnceWith('');
  expect(close).toHaveBeenCalledOnce();
  feedback('tap');await flushAudio();
  expect(options[1]).toEqual({latencyHint:'interactive'});
  expect(started).toHaveBeenCalledOnce();expect(route).toHaveBeenCalledOnce();
 }finally{dispose?.();}
});

it('never spends the first tick on a silent output while the default device connects',async()=>{
 setup();
 vi.stubGlobal('requestIdleCallback',undefined);
 let connect!:()=>void;
 const route=new Promise<void>(resolve=>{connect=resolve;});
 class Routed extends TestAudio { setSinkId(){return route;} }
 vi.stubGlobal('AudioContext',Routed);
 const dispose=prepareNavigationAudio();
 try{
  await flushAudio();
  feedback('tap');await Promise.resolve();
  expect(vibrate).toHaveBeenCalledOnce();expect(started).not.toHaveBeenCalled();
  connect();await flushAudio();
  expect(started).toHaveBeenCalledOnce();expect(create).toHaveBeenCalledOnce();
 }finally{dispose?.();}
});

it.each([
 ['tap',[610]],['amount',[377]],['open',[377,610]],['close',[610,377]],
 ['receive',[233,377,610]],['approve',[233]],
] as const)('schedules only exact Fibonacci pitches for %s on one oscillator',async(kind,expected)=>{
 setup();
 feedback(kind);
 await flushAudio();
 expect(waves).toHaveLength(1);
 const frequency=waves[0].frequency;
 expect(frequency.setValueAtTime.mock.calls.map(([hz])=>hz)).toEqual(expected);
 expect(frequency.exponentialRampToValueAtTime).not.toHaveBeenCalled();
 expect(frequency.linearRampToValueAtTime).not.toHaveBeenCalled();
 const times=frequency.setValueAtTime.mock.calls.map(([,at])=>at);
 expect(times[0]).toBe(0);
 expect(times.every((at,i)=>at<ended.mock.calls[0][0]&&(!i||at>times[i-1]))).toBe(true);
});

it.each([
 ['settled',[377,610]],['credited',[233,377]],['sealed',[233,610]],
] as const)('keeps both notes of %s on exact Fibonacci frequencies',async(kind,expected)=>{
 setup();
 const finish=beginFeedback('approve',kind);
 await flushAudio();
 finish();finish();
 expect(waves).toHaveLength(3);
 const chord=waves.slice(1);
 expect(chord.map(wave=>wave.frequency.setValueAtTime.mock.calls[0][0])).toEqual(expected);
 expect(started.mock.calls[2][0]).toBeGreaterThan(started.mock.calls[1][0]);
 for(const {frequency} of chord){
  expect(frequency.setValueAtTime).toHaveBeenCalledOnce();
  expect(frequency.linearRampToValueAtTime).not.toHaveBeenCalled();
  expect(frequency.exponentialRampToValueAtTime).not.toHaveBeenCalled();
 }
});
