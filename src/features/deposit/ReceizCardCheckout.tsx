import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { CardCheckout } from '../../receiz/card-deposit';
const ORIGIN = 'https://receiz.com';
// Receiz owns the card runtime. The bank never collects card details or calls Stripe.
export function ReceizCardCheckout({ checkout, onCheck, onComplete=onCheck, purpose='deposit',loading }: { checkout: Pick<CardCheckout,'sessionId'|'clientSecret'|'cardFields'> & {amountUsdCents?:string} | null; onCheck: () => Promise<void>;onComplete?:()=>Promise<void>;loading?:ReactNode;purpose?:'deposit'|'upgrade'|'payment'|'credits' }) {
  const statusLabel=purpose==='credits'?'top-up':purpose==='upgrade'?'upgrade':purpose==='payment'?'payment':'deposit';
  const frame = useRef<HTMLIFrameElement>(null), complete = useRef(onComplete); complete.current = onComplete;
  const [error, setError] = useState(''), [ready, setReady] = useState(false), [attempt, setAttempt] = useState(0);
  // Reuse only an acknowledged, credential-free document and only once.
  // Older Receiz deployments and rapid taps take the normal direct path.
  const [prepared, setPrepared] = useState<boolean | string>(false);
  const sessionId = checkout?.sessionId;
  if (prepared === true && sessionId) setPrepared(sessionId);
  useLayoutEffect(() => {
    if (!checkout) {
      const preparedMessage = (event: MessageEvent) => {
        if (event.origin === ORIGIN && event.source && event.source === frame.current?.contentWindow &&
            event.data?.source === 'receiz-pay-embed' && event.data.type === 'checkout-prepared') setPrepared(true);
      };
      addEventListener('message', preparedMessage);
      return () => removeEventListener('message', preparedMessage);
    }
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
        frame.current.style.height = data.height+'px';
      }
      if (native && data.type === 'checkout-ready') { setReady(true); setError(''); clearTimeout(timeout); }
      if (native && data.type === 'checkout-complete' || returned && data.type === 'checkout-returned') {setReady(true);setError('');clearTimeout(timeout);if(!notified){notified=true;void complete.current();}}
      if (data.type === 'checkout-error') setError(`Secure checkout needs attention. Check ${statusLabel} status before trying again.`);
    };
    addEventListener('message', receive); return () => { clearTimeout(timeout); removeEventListener('message', receive); };
  }, [sessionId, checkout?.cardFields, attempt,statusLabel]);
  if (!checkout) return <><iframe key="prepare" hidden style={{display:'none'}} ref={frame} title="Secure checkout"
    referrerPolicy="no-referrer" allow="payment *" src={ORIGIN+'/payments/embed/checkout#prepare'} /></>;
  // Receiz accepts its bootstrap in the fragment as well as window.name.
  // A fragment never reaches the HTTP request or Referrer; Safari may clear
  // window.name across origins. The short-lived secret stays inside this frame.
  // A saved session keeps its original presentation. Only use the fields
  // runtime when Receiz created this particular session for it.
  const fields = checkout.cardFields === true;
  const appearance = typeof document === 'undefined' ? undefined : document.documentElement.dataset.bankAppearance;
  const dark = fields && (appearance ? appearance === 'dark' : typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  const name = JSON.stringify({ source: 'receiz-pay-embed-bootstrap', clientSecret: checkout.clientSecret, sessionId: checkout.sessionId, amountUsdCents: checkout.amountUsdCents, ...(fields?{cardFields:true,dark}:{}) });
  const fragment = new URLSearchParams({ ...(fields?{card_fields:'1',theme:dark?'dark':'light'}:{}), client_secret: checkout.clientSecret, session_id: checkout.sessionId, ...(checkout.amountUsdCents?{amount_usd_cents:checkout.amountUsdCents}:{}) });
  return <>{!ready && !error && (loading??<p className="body-copy" role="status">Loading secure checkout…</p>)}{error && <div className="note-box" role="status"><p>{error}</p></div>}<iframe key={fields && prepared === checkout.sessionId && !attempt ? 'prepare' : checkout.sessionId+':'+attempt}
    style={fields?{display:error?'none':'block',minHeight:0,height:'440px',background:'transparent',borderRadius:0,margin:'14px 0',colorScheme:dark?'dark':'light'}:undefined} ref={frame} title={purpose==='credits'?'Secure credit top-up':purpose==='upgrade'?'Secure account upgrade':purpose==='payment'?'Secure payment':'Secure deposit payment'} className="receiz-card-frame" hidden={Boolean(error)} src={`${ORIGIN}/payments/embed/checkout#${fragment}`} name={name} referrerPolicy="no-referrer" allow={fields?'payment *':'payment'} />{error && <button className="secondary-button" onClick={() => setAttempt(value => value + 1)}>Reload secure form</button>}<button className="secondary-button" onClick={() => void onCheck()}>Check {statusLabel} status</button></>;
}
