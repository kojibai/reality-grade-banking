// Browser-safe entry. Receiz owns the payment form and the authenticated session.
const receiz = 'https://receiz.com';
export type BankeizCheckout = Readonly<{
  sessionId: string;
  amountUsdCents: string;
  clientSecret: string;
  embedUrl: string;
}>;

export function embeddedCheckoutOptions(origin: string) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin !== origin || url.hostname.includes('*'))
    throw Error('Use your registered HTTPS app origin.');
  return {uiMode: 'embedded', embedOrigin: origin} as const;
}

/** Pass the checkout from Connect or an open session read. Project only transient form inputs. */
export function readBankeizCheckout(input: unknown, origin: string): BankeizCheckout {
  const {sessionId, amountUsdCents, clientSecret, embedUrl} = (input ?? {}) as Partial<BankeizCheckout>;
  if (typeof sessionId !== 'string' || !/^cs_[a-zA-Z0-9_]{8,200}$/.test(sessionId)
    || typeof clientSecret !== 'string' || !clientSecret.startsWith(sessionId + '_secret_')
    || !/^cs_[a-zA-Z0-9_]+_secret_[a-zA-Z0-9_]+$/.test(clientSecret)
    || typeof amountUsdCents !== 'string' || !/^[1-9]\d{0,7}$/.test(amountUsdCents)
    || typeof embedUrl !== 'string') throw Error('Invalid embedded checkout session.');
  const url = new URL(embedUrl);
  if (url.origin !== receiz || url.username || url.password || url.hash ||
      url.pathname !== '/payments/embed/checkout' || url.searchParams.size !== 2 ||
      !url.searchParams.get('client_id') ||
      url.searchParams.get('parent_origin') !== embeddedCheckoutOptions(origin).embedOrigin)
    throw Error('Checkout does not belong to this app.');
  return {sessionId, amountUsdCents, clientSecret, embedUrl};
}

export function mountBankeizCheckout(target: HTMLElement, input: BankeizCheckout, events: {
  onReady?(): void;
  onCheck(sessionId: string): void;
  onError(): void;
}) {
  const {sessionId, amountUsdCents, clientSecret, embedUrl} = readBankeizCheckout(input, window.location.origin);
  const frame = document.createElement('iframe');
  frame.title = 'Secure card checkout';
  frame.allow = 'payment';
  frame.referrerPolicy = 'no-referrer';
  frame.setAttribute('credentialless', '');
  frame.style.cssText = 'width:100%;height:100%;border:0;display:block';
  const url = new URL(embedUrl);
  url.hash = new URLSearchParams({client_secret:clientSecret, session_id:sessionId, amount_usd_cents:amountUsdCents}).toString();
  frame.src = url.href;
  let done = false;
  const timer = window.setTimeout(() => events.onError(), 20000);
  const receive = (event: MessageEvent) => {
    if (done || event.origin !== receiz || !frame.contentWindow || event.source !== frame.contentWindow ||
        event.data?.source !== 'receiz-pay-embed' || event.data.sessionId !== sessionId) return;
    switch (event.data.type) {
      case 'checkout-ready': window.clearTimeout(timer); events.onReady?.(); break;
      case 'checkout-error': window.clearTimeout(timer); events.onError(); break;
      case 'checkout-complete':
        done = true;
        window.clearTimeout(timer);
        events.onCheck(sessionId); // Notification only. Verify the saved order on the server.
        break;
    }
  };
  window.addEventListener('message', receive);
  target.appendChild(frame);
  return () => {
    done = true;
    window.clearTimeout(timer);
    window.removeEventListener('message', receive);
    frame.remove();
  };
}
