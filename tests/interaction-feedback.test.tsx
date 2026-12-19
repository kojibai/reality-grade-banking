// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach, expect, it, vi} from 'vitest';
import {beginFeedback, feedback, feedbackPreferences, setFeedback} from '../src/core/interaction-feedback';
import {AppearanceSettings} from '../src/features/account/AppearanceSettings';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const vibrate=vi.fn();
const started=vi.fn(), ended=vi.fn(), close=vi.fn(), suspend=vi.fn();
const waves:Array<{onended:()=>void}>=[];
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
 // Two simulated frames and the device resume promise.
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
}
function setup(){
 vi.stubGlobal('AudioContext',TestAudio);
 vi.stubGlobal('requestIdleCallback',undefined);
 vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{queueMicrotask(()=>callback(performance.now()));return 1;});
 Object.defineProperty(navigator,'vibrate',{configurable:true,value:vibrate});
}
afterEach(()=>{
 window.dispatchEvent(new Event('pagehide'));
 localStorage.removeItem('bankeiz.interaction-feedback.v1');
 window.dispatchEvent(new StorageEvent('storage',{key:null}));
 Reflect.deleteProperty(navigator,'vibrate');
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
 waves[0].onended();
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
