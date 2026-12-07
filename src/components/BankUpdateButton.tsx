import {useLayoutEffect, useRef, useSyncExternalStore} from 'react';
import {RefreshCw} from 'lucide-react';
import {bankAppUpdates} from '../pwa/updates';

export function BankUpdateButton({allowed}: {allowed: boolean}) {
  const state = useSyncExternalStore(bankAppUpdates.subscribe, bankAppUpdates.getSnapshot, () => 'idle');
  const settled = useRef(false);
  useLayoutEffect(() => {
    settled.current = allowed;
    return () => { settled.current = false; };
  }, [allowed]);

  if (!allowed || state === 'idle') return null;
  const applying = state === 'applying';
  return <button
    type="button"
    className="bank-app-update"
    disabled={applying}
    aria-busy={applying || undefined}
    onClick={() => bankAppUpdates.apply(() => settled.current && location.pathname === '/')}
  >
    <span><RefreshCw size={15} strokeWidth={1.8} aria-hidden="true"/>{applying ? 'Updating…' : state === 'retry' ? 'Retry update' : 'Update app'}</span>
  </button>;
}
