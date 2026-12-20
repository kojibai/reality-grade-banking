import { useEffect, useMemo, useState } from 'react';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { HeldDeposit } from '../../receiz/deposit-source';

const emptySources: readonly HeldDeposit[] = [];

function heldFrame(identity: OpenIdentity | undefined) {
  const known = identity?.knownDeposits?.();
  return { identity, sources: known ?? emptySources, error: '', busy: known == null };
}

export type HeldAssetView = Omit<ReturnType<typeof heldFrame>, 'identity'>;

export function useHeldAssetSources(identity: OpenIdentity | undefined, active = true, revision = 0,
  readSources: OpenIdentity['listDeposits'] | null | undefined = identity?.listDeposits): HeldAssetView {
  // A sibling sheet may have advanced the shared reader while this view
  // was inactive. Use its current frame on the very first returning render.
  const frame=useMemo(()=>({}),[identity,active]);
  const [view, setView] = useState(() => ({...heldFrame(identity),frame}));
  useEffect(() => {
    if (!active || !identity) return;
    let alive = true;
    const read = () => {
      if (!readSources) {
        setView({ ...heldFrame(identity), frame, busy: false });
        return;
      }
      void readSources().then(sources => {
        if (alive) setView(previous => previous.frame === frame && previous.sources === sources && !previous.busy && !previous.error
          ? previous : { identity, frame, sources, error: '', busy: false });
      }).catch(() => {
        if (alive) setView(previous => ({
          identity,frame,
          sources: identity.knownDeposits?.() ?? (previous.identity === identity ? previous.sources : emptySources),
          error: 'Your held proof sources could not be opened.',
          busy: false,
        }));
      });
    };
    read();
    addEventListener('bankeiz:asset-sources', read);
    return () => {
      alive = false;
      removeEventListener('bankeiz:asset-sources', read);
    };
  }, [identity, active, revision, readSources, frame]);

  if(view.frame===frame)return view;
  const current=heldFrame(identity);
  return view.identity===identity&&current.busy?view:current;
}
