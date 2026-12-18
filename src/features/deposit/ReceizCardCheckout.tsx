import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CardCheckout } from '../../receiz/card-deposit';
const ORIGIN = 'https://receiz.com';
// Receiz owns the card runtime. The bank never collects card details or calls Stripe.
export function ReceizCardCheckout({ checkout, onCheck, onComplete=onCheck, purpose='deposit',loading }: { checkout: Pick<CardCheckout,'sessionId'|'clientSecret'|'cardFields'> & {amountUsdCents?:string}; onCheck: () => Promise<void>;onComplete?:()=>Promise<void>;loading?:ReactNode;purpose?:'deposit'|'upgrade'|'payment'|'credits' }) {
  const statusLabel=purpose==='credits'?'top-up':purpose==='upgrade'?'upgrade':purpose==='payment'?'payment':'deposit';
  const frame = useRef<HTMLIFrameElement>(null), complete = useRef(onComplete); complete.current = onComplete;
  const [error, setError] = useState(''), [ready, setReady] = useState(false), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setReady(false); setError('');
    let notified = false;
    const timeout = setTimeout(() => setError(`Secure checkout did not load. Check ${statusLabel} status before trying again.`), 20_000);
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !event.data || typeof event.data !== 'object') return;
      const data = event.data;
      const native = event.origin === ORIGIN && data.source === 'receiz-pay-embed';
      const returned = event.origin === location.origin && data.source === 'receiz-bank-card-return';
      if (!native && !returned) return;
      if (native && data.type === 'checkout-error' && data.sessionId === null) { setError(`This checkout could not be opened. Check ${statusLabel} status before trying again.`); clearTimeout(timeout); return; }
      if (data.sessionId !== checkout.sessionId) return;
      if (native && checkout.cardFields && data.type === 'checkout-resize' && frame.current && Number.isSafeInteger(data.height) && data.height > 0) {
        frame.current.style.height = Math.min(1600, Math.max(100, data.height))+'px';
      }
      if (native && data.type === 'checkout-ready') { setReady(true); setError(''); clearTimeout(timeout); }
      if (native && data.type === 'checkout-complete' || returned && data.type === 'checkout-returned') {setReady(true);setError('');clearTimeout(timeout);if(!notified){notified=true;void complete.current();}}
      if (data.type === 'checkout-error') setError(`Secure checkout needs attention. Check ${statusLabel} status before trying again.`);
    };
    addEventListener('message', receive); return () => { clearTimeout(timeout); removeEventListener('message', receive); };
  }, [checkout.sessionId, checkout.cardFields, attempt,statusLabel]);
  // Receiz accepts its bootstrap in the fragment as well as window.name.
  // A fragment never reaches the HTTP request or Referrer; Safari may clear
  // window.name across origins. The short-lived secret stays inside this frame.
  // A saved session keeps its original presentation. Only use the fields
  // runtime when Receiz created this particular session for it.
  const fields = checkout.cardFields === true;
  const dark = fields && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const name = JSON.stringify({ source: 'receiz-pay-embed-bootstrap', clientSecret: checkout.clientSecret, sessionId: checkout.sessionId, amountUsdCents: checkout.amountUsdCents, ...(fields?{cardFields:true,dark}:{}) });
  const fragment = new URLSearchParams({ ...(fields?{card_fields:'1',theme:dark?'dark':'light'}:{}), client_secret: checkout.clientSecret, session_id: checkout.sessionId, ...(checkout.amountUsdCents?{amount_usd_cents:checkout.amountUsdCents}:{}) });
  return <>{!ready && !error && (loading??<p className="body-copy" role="status">Loading secure checkout…</p>)}{error && <div className="note-box" role="status"><p>{error}</p></div>}<iframe key={checkout.sessionId+':'+attempt} style={fields?{minHeight:0,height:'440px',background:'transparent'}:undefined} ref={frame} title={purpose==='credits'?'Secure credit top-up':purpose==='upgrade'?'Secure account upgrade':purpose==='payment'?'Secure payment':'Secure deposit payment'} className="receiz-card-frame" hidden={Boolean(error)} src={`${ORIGIN}/payments/embed/checkout#${fragment}`} name={name} referrerPolicy="no-referrer" allow={fields?'payment *':'payment'} />{error && <button className="secondary-button" onClick={() => setAttempt(value => value + 1)}>Reload secure form</button>}<button className="secondary-button" onClick={() => void onCheck()}>Check {statusLabel} status</button></>;
}
