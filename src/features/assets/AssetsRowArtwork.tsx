import { useEffect, useRef, useState } from 'react';
import type { PublicMarketItem } from '../../receiz/public-market';
import type { HeldDeposit } from '../../receiz/deposit-source';
import { PublicObjectArtwork } from '../market/PublicObjectRow';
import { CurrencyMark } from '../../components/CurrencyMark';
import { FileCheck2 } from 'lucide-react';
import { useHeldBaseballArtwork } from '../collectibles/useHeldBaseballArtwork';

const visibility = new WeakMap<Element, (near: boolean) => void>();
let observer: IntersectionObserver | undefined;
let observedCount = 0;

function observeArtwork(element: Element, update: (near: boolean) => void) {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      // A hidden tab reports zero geometry. Keep its last visible artwork for return.
      if (entry.boundingClientRect.width > 0) visibility.get(entry.target)?.(entry.isIntersecting);
    }
  }, { rootMargin: '600px 0px' });
  visibility.set(element, update);
  observer.observe(element);
  observedCount++;
  return () => {
    observer?.unobserve(element);
    visibility.delete(element);
    if(--observedCount===0){
      observer?.disconnect();
      observer=undefined;
    }
  };
}

type AssetsRowArtworkProps = { item: PublicMarketItem; initiallyNear: boolean; heldCard?: HeldDeposit }
  | { item?: undefined; initiallyNear: boolean; heldCard: HeldDeposit };

function HeldCardArtwork({ source }: { source: HeldDeposit }) {
  const url = useHeldBaseballArtwork(source.sportsCardKey ?? null, null, null, source.bytes);
  return url
    ? <span className="asset-mark market-object-artwork"><img src={url} alt="" decoding="async" draggable={false} /></span>
    : <FileCheck2 size={23} />;
}

/** Keep the row and its controls in place while releasing distant media. */
export function AssetsRowArtwork({ item, initiallyNear, heldCard }: AssetsRowArtworkProps) {
  const frame = useRef<HTMLSpanElement>(null);
  const canObserve = typeof IntersectionObserver === 'function';
  const [near, setNear] = useState(initiallyNear);
  useEffect(() => {
    if (!canObserve) {
      setNear(true);
      return;
    }
    const node=frame.current;
    if(node)return observeArtwork(node.closest('.original-unlock-row')??node.closest('.asset-row')??node,setNear);
  }, [canObserve]);

  const currency = item?.nativeAsset?.currency;
  return <span ref={frame} className={currency ? undefined : 'asset-mark proof'} aria-hidden="true">
    {near ? heldCard?.sportsCardKey ? <HeldCardArtwork source={heldCard} />
      : item ? <PublicObjectArtwork item={item} artworkUrl={item.artworkUrl} eager={canObserve || initiallyNear} />
      : <FileCheck2 size={23} />
      : currency && <CurrencyMark symbol={currency.symbol} />}
  </span>;
}
