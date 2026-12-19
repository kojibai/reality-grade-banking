import { useCallback, useEffect, useRef, useState } from 'react';
import { observedKaiMicro } from '../receiz/display-kai';
import { publicHistoryDisplayMicro } from '../receiz/market-projection/market-display-pulse';
import { microPulsesFromElapsedUsV124 } from '../../node_modules/@receiz/sdk/dist/v124KaiBridge.generated.js';
import { kaiBoundary, type KaiBoundary } from './kai-klok-face';
import { kaiPulseMotionFromMicro, KAI_PULSE_MOTION_MS } from './kai-klok-motion';

// The Klok is a projection only. Never install a display value into the SDK.
// Across a suspended or missing counter, only a newer observation can fill the gap.
function liveSource(initialPulse?:number) {
  let start=performance.now();
  const held=initialPulse!==undefined&&Number.isSafeInteger(initialPulse)&&initialPulse>=0
    ? BigInt(initialPulse)*1_000_000n : undefined;
  if(typeof window==='undefined') {
    const snapshot=held??publicHistoryDisplayMicro();
    return () => snapshot;
  }
  // Currency charts use zero for identical static and hydration frames.
  // Once active, start them at the shared reading or the shipped history.
  let anchor=held===undefined||held===0n ? observedKaiMicro()??publicHistoryDisplayMicro() : held;
  return (carried?:number) => {
    const now=performance.now();
    const elapsed=microPulsesFromElapsedUsV124(BigInt(Math.round(Math.max(0,now-start)*1000)));
    const local=anchor+elapsed, observed=observedKaiMicro();
    const next=carried!==undefined&&Number.isSafeInteger(carried)&&carried>=0
      ? BigInt(carried)*1_000_000n : undefined;
    const latest=next!==undefined&&(observed===undefined||next>observed)?next:observed;
    if(latest!==undefined&&latest>local){
      anchor=latest;
      start=now;
      return latest;
    }
    return local;
  };
}

/** Only this small header subtree ticks; one boundary timer, no network. */
export function useKaiKlok(active = true, initialPulse?: number) {
  const sourceRef = useRef<ReturnType<typeof liveSource> | null>(null);
  if (!sourceRef.current) sourceRef.current = liveSource(initialPulse);
  const readPulseMotion = useCallback(() => {
    const before = performance.now(), micro = sourceRef.current!(), after = performance.now();
    return { ...kaiPulseMotionFromMicro(micro), sampledAt: (before + after) / 2 };
  }, []);
  const [sample, setSample] = useState(() => ({ pulse: initialPulse!==undefined&&Number.isSafeInteger(initialPulse)&&initialPulse>=0?initialPulse:Number(sourceRef.current!()/1_000_000n), boundary: 'none' as KaiBoundary, visible: typeof document === 'undefined' || document.visibilityState !== 'hidden', revision: 0 }));
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => { clearTimeout(timer); timer = undefined; };
    const tick = (resuming = false) => {
      stop();
      if (document.visibilityState === 'hidden') return;
      const micro=sourceRef.current!(resuming?initialPulse:undefined);
      const pulse=Number(micro/1_000_000n);
      setSample(previous => pulse === previous.pulse && previous.visible && !resuming ? previous : { pulse, boundary: resuming ? 'none' : kaiBoundary(previous.pulse, pulse), visible: true, revision: previous.revision + (resuming ? 1 : 0) });
      timer = setTimeout(() => tick(), Math.max(20, Number(1_000_000n-micro%1_000_000n)*KAI_PULSE_MOTION_MS/1_000_000 + 2));
    };
    const pause = () => { stop(); setSample(previous => ({ ...previous, boundary: 'none', visible: false })); };
    const resume = () => tick(true);
    const visibility = () => { if (document.visibilityState === 'hidden') pause(); else resume(); };
    tick(true);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pageshow', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('pagehide', pause);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pagehide', pause);
    };
  }, [active,initialPulse]);
  return { ...sample, readPulseMotion };
}
