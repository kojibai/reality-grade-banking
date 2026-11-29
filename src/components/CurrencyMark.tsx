import type { ReactNode, Ref } from 'react';
import './currency-mark.css';

export function CurrencyMark({ symbol, artwork, preview, placeholder, size, eager = true, onArtworkError, imageRef }: {
  symbol: string;
  artwork?: string | null;
  preview?: boolean;
  size?: number;
  placeholder?: ReactNode;
  eager?: boolean;
  onArtworkError?: () => void;
  imageRef?: Ref<HTMLImageElement>;
}) {
  return <span className={preview ? 'currency-mark currency-preview-coin' : 'asset-mark currency-mark'}
    style={size ? {width:size,height:size,maxWidth:'100%',maxHeight:'100%'} : undefined}
    aria-hidden={preview && artwork ? undefined : true}>
    {artwork
      ? <img ref={imageRef} src={artwork} alt={preview ? 'Selected currency artwork' : ''} loading={eager ? 'eager' : 'lazy'}
        decoding="async" referrerPolicy="no-referrer"
        crossOrigin={artwork.includes('/api/proof-material/packages/') ? 'anonymous' : undefined} onError={onArtworkError} />
      : <span>{(preview ? symbol : symbol.slice(0, 3)) || placeholder}</span>}
  </span>;
}
