import { preconnect } from 'react-dom';

// Called only from an active card review. React shares this one origin hint
// across surfaces. No request, credential, checkout or hidden document.
export function preparePaymentConnection() {
  // Node also exposes navigator. Static product examples have no live payer.
  if (typeof document === 'undefined' || document.hidden ||
      typeof navigator === 'undefined' || navigator.onLine === false ||
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  preconnect('https://receiz.com', { crossOrigin: 'anonymous' });
}
