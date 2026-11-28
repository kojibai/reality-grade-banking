import { useEffect, useState } from 'react';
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
  const [view, setView] = useState(() => heldFrame(identity));
  useEffect(() => {
    if (!active || !identity) return;
    let alive = true;
    const read = () => {
      if (!readSources) {
        setView({ ...heldFrame(identity), busy: false });
        return;
      }
      void readSources().then(sources => {
        if (alive) setView(previous => previous.identity === identity && previous.sources === sources && !previous.busy && !previous.error
          ? previous : { identity, sources, error: '', busy: false });
      }).catch(() => {
        if (alive) setView(previous => ({
          identity,
          sources: previous.identity === identity ? previous.sources : identity.knownDeposits?.() ?? emptySources,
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
  }, [identity, active, revision, readSources]);

  return view.identity === identity ? view : heldFrame(identity);
}
