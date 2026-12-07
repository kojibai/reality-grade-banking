import {useCallback,useEffect,useLayoutEffect,useState,useSyncExternalStore} from 'react';
import {peekHeldBaseballArtwork,reopenHeldBaseballArtwork,subscribeHeldBaseballArtwork} from '../../receiz/held-baseball-artwork';

export function useHeldBaseballArtwork(key: string | null, digest?: string | null, originalUrl?: string | null) {
  const subscribe = useCallback((listener: () => void) => subscribeHeldBaseballArtwork(key,listener),[key]);
  const current = useCallback(()=>peekHeldBaseballArtwork(key),[key]);
  const file = useSyncExternalStore(subscribe,current,()=>null);
  const [view,setView] = useState<{file: Blob; url: string} | null>(null);

  useEffect(()=>{if(key&&digest)void reopenHeldBaseballArtwork(key,digest,originalUrl??null);},[key,digest,originalUrl]);
  useLayoutEffect(()=>{
    if(!file)return;
    const url = URL.createObjectURL(file);
    setView({file,url});
    return ()=>URL.revokeObjectURL(url);
  },[file]);

  return view && view.file === file ? view.url : null;
}
