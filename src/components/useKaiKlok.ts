import { useCallback, useEffect, useRef, useState } from 'react';
import {liveDisplaySource} from '../receiz/market-projection/market-display-pulse';
import { kaiBoundary, type KaiBoundary } from './kai-klok-face';
import { kaiPulseMotionFromMicro, KAI_PULSE_MOTION_MS } from './kai-klok-motion';

/** Only this small header subtree ticks; one boundary timer, no network. */
export function useKaiKlok(active = true, initialPulse?: number) {
  const sourceRef = useRef<ReturnType<typeof liveDisplaySource> | null>(null);
  if (!sourceRef.current) sourceRef.current = liveDisplaySource(initialPulse);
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
