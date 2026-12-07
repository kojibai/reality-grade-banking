import {useCallback,useEffect,useLayoutEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {peekHeldBaseballArtwork,reopenHeldBaseballArtwork,subscribeHeldBaseballArtwork} from '../../receiz/held-baseball-artwork';

export function useHeldBaseballArtwork(key: string | null, digest?: string | null, originalUrl?: string | null, ownedBytes?: Uint8Array) {
  const publicKey = ownedBytes ? null : key;
  const subscribe = useCallback((listener: () => void) => subscribeHeldBaseballArtwork(publicKey,listener),[publicKey]);
  const current = useCallback(()=>peekHeldBaseballArtwork(publicKey),[publicKey]);
  const published = useSyncExternalStore(subscribe,current,()=>null);
  const owned = useMemo(() => ownedBytes ? new Blob([new Uint8Array(ownedBytes)],{type:'image/png'}) : null,[ownedBytes]);
  const file = owned ?? published;
  const [view,setView] = useState<{file: Blob; url: string} | null>(null);

  useEffect(()=>{if(publicKey&&digest)void reopenHeldBaseballArtwork(publicKey,digest,originalUrl??null);},[publicKey,digest,originalUrl]);
  useLayoutEffect(()=>{
    if(!file)return;
    const url = URL.createObjectURL(file);
    setView({file,url});
    return ()=>URL.revokeObjectURL(url);
  },[file]);

  return view && view.file === file ? view.url : null;
}
