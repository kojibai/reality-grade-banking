const BANK_CACHE_PREFIX = 'receiz-bank-';
const CACHE = 'receiz-bank-__CACHE_VERSION__';
const UPDATE_PREDECESSOR = '/__bank-update-predecessor__';
const SHELL = __SHELL_ASSETS__;
const RESOURCES = __RESOURCE_HASHES__;
const PAGES = __PAGE_ROUTES__;
// Derived by the offline builder from the actual public renderer inputs. The
// offline version and this renderer digest are different coordinates.
const PUBLIC_RENDER_BUILD = '__PUBLIC_RENDER_BUILD__';
const PUBLIC_CACHE = 'bankeiz-public-pages-__CACHE_VERSION__';
const PUBLIC_LIMIT = 32 * 1024 * 1024;
const PUBLIC_PATHS = ['explore','ledger','ledger/proofs','analytics','explore/music','explore/images','explore/videos','explore/books','explore/essays','explore/moments','explore/documents','market-cap','feed'];
const publicRequests = new Map(), publicWrites = new Map(), publicBodies = new Map();
let publicBodyBytes = 0;
function discardPublicBody(path) {
  const previous = publicBodies.get(path); if (previous) { publicBodyBytes -= previous.blob.size; publicBodies.delete(path); }
}
function retainPublicBody(path, value) {
  discardPublicBody(path);
  publicBodies.set(path, value); publicBodyBytes += value.blob.size;
  while (publicBodies.size > 2 || publicBodyBytes > PUBLIC_LIMIT) { const key = publicBodies.keys().next().value, prior = publicBodies.get(key); publicBodies.delete(key); publicBodyBytes -= prior.blob.size; }
}
let publicSequence = 0, rootRetirement = 0;
const publicDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function publicPath(url) {
  // The native Bank entrance uses its exact installed static document.
  // Public data and proof views keep their separate prepared delivery.
  if (url.pathname === '/') return null;
  const path = url.pathname.replace(/^\//, '').replace(/\/$/, '').replace(/^explorer$/, 'explore');
  if (!PUBLIC_PATHS.includes(path)) return null;
  const keys = [...url.searchParams.keys()];
  if (keys.length && (!(path === 'ledger' || path === 'ledger/proofs') || keys.length !== 1 || keys[0] !== 'source' || !publicDigest(url.searchParams.get('source')))) return null;
  return path;
}
function publicReceipt(response) {
  const header = name => response.headers.get('x-receiz-public-' + name);
  const generation = header('material-revision'), build = header('render-build'), digest = header('html-sha256'), state = header('html-state'), selected = header('state-coordinate'), pending = header('pending-state-coordinate');
  if (response.status !== 200 || !/^text\/html(?:;|$)/i.test(response.headers.get('content-type') || '') || !publicDigest(generation) || build !== PUBLIC_RENDER_BUILD || !publicDigest(digest) || !publicDigest(selected)
    || !(state === 'current' && pending === null || state === 'retained' && publicDigest(pending) && selected !== pending)) throw Error('PUBLIC_DOCUMENT_RECEIPT_INVALID');
  return { generation, build, digest };
}
function samePublicBody(a, b) { return !!a && !!b && a.generation === b.generation && a.build === b.build && a.digest === b.digest; }
function publicHeaders(response) {
  const headers = new Headers(response.headers);
  // fetch exposes decoded bytes. Wire compression/length must not be attached
  // to the newly buffered public body or a cached body's fresh HEAD receipt.
  for (const key of ['content-encoding','content-length','transfer-encoding']) headers.delete(key);
  return headers;
}
function localHistoricalPublicBody(blob) {
  // This local navigation has no HTTP response to supply the framing policy.
  // Do not copy any former delivery or currentness claims into it.
  return new Response(blob, { headers: {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', 'x-receiz-public-html-state': 'historical',
    'x-frame-options': 'SAMEORIGIN',
    'content-security-policy': "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
  } });
}
async function publicDocument(request, path, installedPath) {
  if (request.signal.aborted) throw request.signal.reason;
  const nativeNavigation = request.method === 'GET' && request.mode === 'navigate';
  const known = nativeNavigation && publicBodies.get(path);
  // This exact immutable Blob was already admitted in this worker. Opening
  // local historical display needs no disk read, hash or Source renewal.
  if (known) return localHistoricalPublicBody(known.blob);
  const controller = new AbortController(), abort = () => controller.abort(request.signal.reason);
  const timer = setTimeout(() => controller.abort(new DOMException('Public document delivery timed out.', 'TimeoutError')), 15000);
  request.signal.addEventListener('abort', abort, { once: true });
  let rejectAbort;
  const cancelled = new Promise((_, reject) => { rejectAbort = () => reject(controller.signal.reason); controller.signal.addEventListener('abort', rejectAbort, { once: true }); });
  const check = () => { if (controller.signal.aborted) throw controller.signal.reason; };
  const url = new URL('/api/explore', self.location.origin); url.searchParams.set('path', path); url.searchParams.set('build', PUBLIC_RENDER_BUILD);
  const source = new URL(request.url).searchParams.get('source'); if (path.startsWith('ledger') && source) url.searchParams.set('source', source);
  const key = new URL('/api/explore', self.location.origin); key.searchParams.set('path', path); key.searchParams.set('build', PUBLIC_RENDER_BUILD);
  const sequence = ++publicSequence; publicRequests.set(path, sequence);
  let historicalRoot, networkFailure = false;
  const get = async method => {
    check();
    let response;
    try { response = await fetch(new Request(url, { method, credentials: 'omit', cache: 'no-store', redirect: 'error', signal: controller.signal, headers: { accept: 'text/html' } })); }
    catch (error) { if (error?.name === 'TypeError' && !controller.signal.aborted) networkFailure = true; throw error; }
    if (controller.signal.aborted) { await response.body?.cancel(); check(); }
    if (response.type === 'opaque' || response.type === 'opaqueredirect' || response.redirected || response.url !== url.href) { await response.body?.cancel(); throw Error('PUBLIC_DOCUMENT_TRANSPORT_INVALID'); }
    try { publicReceipt(response); } catch (error) { await response.body?.cancel(); throw error; }
    return response;
  };
  const completeBody = async (response, expected) => {
    // Native fetch may retain compressed wire headers after exposing decoded
    // bytes. Only an unencoded length is a decoded-body size assertion.
    const length = response.headers.has('content-encoding') ? null : response.headers.get('content-length');
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > PUBLIC_LIMIT)) { await response.body?.cancel(); throw Error('PUBLIC_DOCUMENT_CAPACITY'); }
    const reader = response.body?.getReader(); if (!reader) throw Error('PUBLIC_DOCUMENT_BODY_REQUIRED');
    const parts = []; let size = 0;
    const cancelBody = () => { void reader.cancel(controller.signal.reason).catch(() => {}); };
    controller.signal.addEventListener('abort', cancelBody, { once: true });
    try { for (;;) { check(); const chunk = await reader.read(); check(); if (chunk.done) break; size += chunk.value.byteLength; if (size > PUBLIC_LIMIT) throw Error('PUBLIC_DOCUMENT_CAPACITY'); parts.push(chunk.value); } }
    finally { controller.signal.removeEventListener('abort', cancelBody); await reader.cancel().catch(() => {}); reader.releaseLock(); }
    if (!size || length !== null && Number(length) !== size) throw Error('PUBLIC_DOCUMENT_SIZE_MISMATCH');
    const bytes = new Uint8Array(size); let offset = 0; for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join(''); check();
    if (digest !== expected.digest) throw Error('PUBLIC_DOCUMENT_BODY_MISMATCH');
    return new Blob([bytes]);
  };
  const supersedeRoot = async (cache, previous) => {
    historicalRoot = undefined;
    // Local async invalidation only, not an ordering of Source generations.
    ++rootRetirement;
    // A positive new Source selection retires B before a failed C body can
    // leave B eligible for a later offline reopen. Serialize with old writes.
    // Request order cannot rank Source state. Even an older request may learn
    // that its exact B was retired, while an independently completed D stays.
    if (samePublicBody(publicBodies.get(path)?.receipt, previous)) discardPublicBody(path);
    const prior = publicWrites.get(path) || Promise.resolve();
    const writing = prior.catch(() => {}).then(async () => {
      if (samePublicBody(publicBodies.get(path)?.receipt, previous)) discardPublicBody(path);
      if (cache) {
        const cached = await cache.match(key.href); let receipt;
        try { if (cached) receipt = publicReceipt(cached); } catch { /* An invalid disk record is never historical eligibility. */ }
        if (samePublicBody(receipt, previous)) await cache.delete(key.href);
      }
    });
    publicWrites.set(path, writing);
    try { await writing; } finally { if (publicWrites.get(path) === writing) publicWrites.delete(path); }
  };
  const work = (async () => {
    // A later Root read must not restore a disk entry while its known
    // supersession is queued behind an earlier complete cache commit.
    if (path === 'bank-entry') await publicWrites.get(path)?.catch(() => {});
    check();
    let cache, cached, held = publicBodies.get(path);
    try { cache = await caches.open(PUBLIC_CACHE); if (!held) cached = await cache.match(key.href); } catch { /* An unavailable display cache does not invalidate a complete network response. */ }
    check();
    if (nativeNavigation) {
      const current = publicBodies.get(path);
      if (current) return localHistoricalPublicBody(current.blob);
      if (cached) try {
        // A restored disk body is admitted once with the same build, bounded
        // complete UTF-8 and byte digest checks. It supplies no current verdict.
        const previous = publicReceipt(cached), blob = await completeBody(cached, previous); check();
        const newer = publicBodies.get(path);
        if (newer) return localHistoricalPublicBody(newer.blob);
        if (publicRequests.get(path) === sequence) retainPublicBody(path, { blob, receipt: previous });
        return localHistoricalPublicBody(blob);
      } catch (error) {
        check();
        if (cache && publicRequests.get(path) === sequence) await cache.delete(key.href).catch(() => {});
        cached = undefined;
      }
      // Opening an installed public view needs no prepared-page renewal.
      if (installedPath && !source) {
        clearTimeout(timer);
        return publicNavigation(request, installedPath);
      }
    }
    if (path === 'bank-entry') {
      // Only the private Root may retain a previously checked local display
      // while offline. Disk bytes need their one bounded integrity check
      // before a stalled HEAD can consume the delivery deadline.
      if (!held && cached) try {
        const restoringAt = rootRetirement, previous = publicReceipt(cached), blob = await completeBody(cached, previous); check();
        if (restoringAt !== rootRetirement) { held = publicBodies.get(path); cached = undefined; }
        else { held = { blob, receipt: previous }; if (publicRequests.get(path) === sequence) retainPublicBody(path, held); }
      } catch (error) { check(); if (cache && publicRequests.get(path) === sequence) await cache.delete(key.href); cached = undefined; }
      historicalRoot = held;
    }
    if (request.method === 'HEAD') {
      const response = await get('HEAD'); await response.body?.cancel(); check();
      const current = publicReceipt(response), previous = held?.receipt;
      if (path === 'bank-entry' && previous && (previous.generation !== current.generation || previous.digest !== current.digest)) await supersedeRoot(cache, previous);
      return new Response(null, { headers: publicHeaders(response) });
    }
    if (held || cached) {
      const response = await get('HEAD'); await response.body?.cancel(); check();
      let previous = held?.receipt; try { previous ||= publicReceipt(cached); } catch { /* Only this worker's verified complete response is reusable. */ }
      const current = publicReceipt(response);
      if (previous && previous.generation === current.generation && previous.build === current.build && previous.digest === current.digest) {
        try {
          // CacheStorage is not an admission marker. Verify a restored body
          // once, then retain an immutable private Blob for this worker only.
          const blob = held?.blob || await completeBody(cached, current); check();
          if (publicRequests.get(path) === sequence) retainPublicBody(path, { blob, receipt: current });
          return new Response(blob, { headers: publicHeaders(response) });
        } catch (error) { check(); if (cache && publicRequests.get(path) === sequence) await cache.delete(key.href).catch(() => {}); }
      }
      if (path === 'bank-entry' && previous && (previous.generation !== current.generation || previous.digest !== current.digest)) await supersedeRoot(cache, previous);
    }
    const response = await get('GET'), expected = publicReceipt(response), blob = await completeBody(response, expected);
    const result = new Response(blob, { headers: publicHeaders(response) });
    if (cache) {
      // Serialize only CacheStorage commits for this visited path. A delayed
      // earlier request cannot replace a later request's completed display.
      const prior = publicWrites.get(path) || Promise.resolve();
      const writing = prior.catch(() => {}).then(async () => {
        check(); if (publicRequests.get(path) !== sequence) return;
        try { await cache.put(key.href, result.clone()); } catch { /* The verified immutable body can still be held locally. */ }
        if (controller.signal.aborted && publicRequests.get(path) === sequence) await cache.delete(key.href);
        check(); if (publicRequests.get(path) === sequence) retainPublicBody(path, { blob, receipt: expected });
      });
      publicWrites.set(path, writing);
      try { await writing; } catch (error) { check(); /* Display persistence failure cannot turn a verified body into Source authority. */ }
      finally { if (publicWrites.get(path) === writing) publicWrites.delete(path); }
    } else if (publicRequests.get(path) === sequence) { check(); retainPublicBody(path, { blob, receipt: expected }); }
    check(); return result;
  })();
  try { return await Promise.race([work, cancelled]); }
  catch (error) {
    if (request.signal.aborted) throw request.signal.reason;
    if (path === 'bank-entry' && historicalRoot && samePublicBody(historicalRoot.receipt, publicBodies.get(path)?.receipt) && (networkFailure || controller.signal.aborted && controller.signal.reason?.name === 'TimeoutError')) {
      // This is local historical display, never Source currentness or a
      // public republication. HTTP503 can mean privacy/proof denial and is
      // deliberately excluded. Keep every old qualification header out.
      return localHistoricalPublicBody(request.method === 'HEAD' ? null : historicalRoot.blob);
    }
    // Source503 is NOT retention permission. This exact installed document is
    // a historical offline closure, with no manufactured currentness receipt.
    const response = installedPath ? await fromBuild(installedPath) : new Response('Public document unavailable.', { status: 503, headers: { 'cache-control': 'no-store' } });
    if (request.signal.aborted) throw request.signal.reason;
    return request.method === 'HEAD' ? new Response(null, { status: response.status, headers: response.headers }) : response;
  } finally { clearTimeout(timer); request.signal.removeEventListener('abort', abort); controller.signal.removeEventListener('abort', rejectAbort); }
}

async function verifyBuildResponse(path, response) {
  const expected = RESOURCES[path];
  if (!response.ok || response.type === 'opaque') throw Error('OFFLINE_RESOURCE_UNAVAILABLE');
  const bytes = await response.clone().arrayBuffer();
  if (bytes.byteLength !== expected.bytes) throw Error('OFFLINE_RESOURCE_SIZE_MISMATCH');
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
  if (digest !== expected.sha256) throw Error('OFFLINE_RESOURCE_BUILD_MISMATCH');
  return response;
}
async function verifiedFetch(path) {
  const response = await fetch(new Request(new URL(path, self.location.origin), { cache: 'reload', credentials: 'omit', redirect: 'error' }));
  return verifyBuildResponse(path, response);
}
async function previousBuildResponse(cache, path) {
  try {
    const response = await cache?.match(path, {ignoreVary:true});
    if (response) return await verifyBuildResponse(path, response);
  } catch { /* An absent or changed resource needs this release's exact network response. */ }
}
async function install() {
  const cache = await caches.open(CACHE);
  try {
    // Bounded background work, independent of the account's first paint.
    const name = (await caches.keys()).reverse().find(key => key.startsWith(BANK_CACHE_PREFIX) && key !== CACHE);
    const previous = name ? await caches.open(name).catch(() => undefined) : undefined;
    let cursor = 0;
    const outcomes = await Promise.allSettled(Array.from({ length: Math.min(4, SHELL.length) }, async () => {
      while (cursor < SHELL.length) {
        const path = SHELL[cursor++];
        const retained = previous && await previousBuildResponse(previous, path);
        await cache.put(path, retained ?? await verifiedFetch(path));
      }
    }));
    const failed = outcomes.find(result => result.status === 'rejected'); if (failed) throw failed.reason;
  } catch (cause) { await caches.delete(CACHE); throw cause; }
}
async function fromBuild(path) {
  const cache = await caches.open(CACHE), cached = await cache.match(path, { ignoreVary: true });
  if (cached) return cached;
  // An evicted entry may be restored only from this exact build. A newer
  // deployment cannot silently replace the runtime beneath an open account.
  const response = await verifiedFetch(path); await cache.put(path, response.clone()); return response;
}
// A previous worker can still control a tab during a rollout. If its public
// document was evicted, open the ordinary online route without admitting a
// different release into the installed cache.
async function publicNavigation(request, installedPath) {
  if (request.signal.aborted) throw request.signal.reason;
  const cached = await caches.open(CACHE).then(cache => cache.match(installedPath, { ignoreVary: true })).catch(() => undefined);
  if (request.signal.aborted) throw request.signal.reason;
  if (cached) return cached;
  try { return await fetch(request); }
  catch {
    if (request.signal.aborted) throw request.signal.reason;
    return new Response('Public document unavailable offline.', { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
// A new document navigation may open the current deployment's HTML. Installed
// SDK/assets remain in their exact immutable cache; online HTML never replaces
// that custody. This is one ordinary document GET, with no Source probe.
async function navigationDocument(request, installedPath) {
  if (request.signal.aborted) throw request.signal.reason;
  const controller = new AbortController(), abort = () => controller.abort(request.signal.reason);
  const timer = setTimeout(() => controller.abort(), 1500);
  request.signal.addEventListener('abort', abort, { once: true });
  let rejectAbort;
  const cancelled = new Promise((_, reject) => { rejectAbort = () => reject(controller.signal.reason); controller.signal.addEventListener('abort', rejectAbort, { once: true }); });
  try {
    const response = await Promise.race([fetch(new Request(request, { cache: 'no-store', signal: controller.signal })), cancelled]);
    if (controller.signal.aborted || !response.ok || !/^text\/html(?:;|$)/i.test(response.headers.get('content-type') || '') || response.url && new URL(response.url).origin !== self.location.origin) {
      void response.body?.cancel().catch(() => {}); throw Error('NAVIGATION_DOCUMENT_UNAVAILABLE');
    }
    return response;
  } catch (error) {
    if (request.signal.aborted) throw request.signal.reason;
    return fromBuild(installedPath);
  } finally {
    clearTimeout(timer); request.signal.removeEventListener('abort', abort); controller.signal.removeEventListener('abort', rejectAbort);
  }
}
let predecessor;
function updatePredecessor() {
  return predecessor ??= caches.open(CACHE).then(cache => cache.match(UPDATE_PREDECESSOR)).then(response => response?.text()).catch(() => undefined);
}
async function activateRequestedUpdate() {
  // Only an explicit live handoff can leave another document running the
  // previous runtime. Keep that verified shell through this activation.
  const previous = (await caches.keys()).filter(key => key.startsWith(BANK_CACHE_PREFIX) && key !== CACHE).at(-1);
  if (previous) {
    const cache = await caches.open(CACHE);
    await cache.put(UPDATE_PREDECESSOR, new Response(previous));
  }
  await self.skipWaiting();
}
async function activate() {
  const previous = await updatePredecessor();
  const keys = await caches.keys();
  await Promise.all(keys.filter(key =>
    key.startsWith(BANK_CACHE_PREFIX) && key !== CACHE && key !== previous ||
    key.startsWith('bankeiz-public-pages-') && key !== PUBLIC_CACHE
  ).map(key => caches.delete(key)));
}
async function continuePreviousBuild(request, url, nativeDigest) {
  const previous = await updatePredecessor();
  if (previous?.startsWith(BANK_CACHE_PREFIX) && previous !== CACHE && (await caches.keys()).includes(previous)) {
    const cache = await caches.open(previous);
    const response = await cache.match(nativeDigest ? url.pathname : url.href, {ignoreVary: true});
    if (response && !nativeDigest) return response;
    if (response) {
      const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
      const hex = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
      if (hex === nativeDigest) return response;
    }
  }
  return fetch(request);
}
self.addEventListener('install', event => {
  if (typeof event.addRoutes === 'function') {
    // A held listing already makes one background refresh after it paints.
    // Keep Chromium's speculative navigation fetch out of that same path.
    const shopRoutes=['/shop/:seller{/}?','/pay/product/:product{/}?'].map(pathname=>({
      condition:{requestMethod:'GET',requestMode:'navigate',urlPattern:new URLPattern({pathname,search:''})},
      source:'fetch-event',
    }));
    event.addRoutes(shopRoutes).catch(()=>{});
  }
  event.waitUntil(install());
});
self.addEventListener('activate', event => { event.waitUntil(activate()); });
self.addEventListener('message', event => {
  if (event.data?.type === 'BANK_APPLY_UPDATE' && event.data.version === 1 && event.source?.url) {
    const source = new URL(event.source.url);
    if (source.origin === self.location.origin && source.pathname === '/') event.waitUntil(activateRequestedUpdate());
    return;
  }
  if (event.data?.type === 'BANK_VISITED_PORTRAIT' && event.source?.url && new URL(event.source.url).origin === self.location.origin) {
    const url=event.data.url, pending=pendingPortraits.get(url);
    if (!pending || pending.clientId !== event.source.id) return;
    pendingPortraits.delete(url);
    event.waitUntil(openArtworkCache().then(cache=>cache&&rememberArtwork(cache,url,pending.response,'portrait')));
    return;
  }
  if (event.data?.type === 'BANK_VISITED_SHOP_IMAGE' && event.source?.url && shopDocumentSelection(new URL(event.source.url))) {
    const url=event.data.url, clientId=event.source.id;
    const pending=pendingShopArt.get(clientId)?.get(url);
    if (!pending || !shopArtByClient.get(clientId)?.has(url)) return;
    pendingShopArt.get(clientId).delete(url);
    event.waitUntil(caches.open(SHOP_ART_CACHE).then(cache=>rememberArtwork(cache,url,pending,'shop')).catch(()=>{}));
    return;
  }
  if (event.data?.type === 'BANK_PUSH_BIND' && event.data.version === 1 && event.source?.url && new URL(event.source.url).origin === self.location.origin) {
    if (event.data.accountUid !== null && !pushUuid(event.data.accountUid)) return;
    event.waitUntil((async () => {
      const store = await caches.open('bankeiz-notification-preferences-v1');
      await store.put('/notification-account', Response.json({accountUid:event.data.accountUid}));
      event.ports?.[0]?.postMessage({ready:true});
    })());
    return;
  }
  if (event.data?.type === 'BANK_PUSH_STATUS' && event.source?.url && new URL(event.source.url).origin === self.location.origin) {
    event.ports?.[0]?.postMessage({ready:true,version:1}); return;
  }
  if (event.data?.type !== 'BANK_OFFLINE_STATUS' || event.data.version !== 1 || !event.ports[0] || !event.source?.url || new URL(event.source.url).origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE), found = await Promise.all(SHELL.map(path => cache.match(path, { ignoreVary: true })));
    const cached = found.filter(Boolean).length;
    event.ports[0].postMessage({ schema: 'bankeiz.offline-status.v1', build: CACHE.slice('receiz-bank-'.length), ready: cached === SHELL.length, required: SHELL.length, cached });
  })());
});

// Notification preferences contain only a local account selector, never tokens,
// message bodies, proof, custody or payment state. Push is a delivery hint; the
// authenticated conversation/call route remains authoritative when opened.
const pushUuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
async function pushOwner() {
  try { return (await (await (await caches.open('bankeiz-notification-preferences-v1')).match('/notification-account'))?.json())?.accountUid ?? null; } catch { return null; }
}
function pushTarget(value, owner) {
  if (!value || value.version !== 1 || value.source !== 'receiz.chat' || !['message','call'].includes(value.kind) || !pushUuid(value.conversationId) || !pushUuid(value.recipientUserId) || value.recipientUserId !== owner) return null;
  const target = {conversationId:value.conversationId,recipientUserId:value.recipientUserId};
  if (value.kind === 'call' && pushUuid(value.callId) && ['voice','video'].includes(value.mode) && Number.isFinite(value.timestamp) && Date.now()-value.timestamp < 120000 && value.timestamp <= Date.now()+30000) Object.assign(target,{callId:value.callId,mode:value.mode});
  return target;
}
const pushText = (value,limit) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,limit) : '';
self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let value; try { value = event.data?.json(); } catch { /* Show a generic visible alert for invalid payloads. */ }
    const target = pushTarget(value,await pushOwner()), incoming = !!target?.callId;
    const missed = target && value.kind === 'call' && !incoming;
    await self.registration.showNotification(target ? missed ? 'Missed call' : pushText(value.title,100) || (incoming ? 'Incoming call' : 'New message') : 'Bankeiz', {
      body:target ? missed ? 'Open your conversation to call back.' : pushText(value.body,240) || 'Open Bankeiz to view.' : 'Open Bankeiz to view your notifications.',
      icon:'/icon-192.png',badge:'/icon-192.png',tag:target ? 'bank-'+(incoming ? 'call-'+target.callId : 'message-'+target.conversationId) : 'bank-activity',
      requireInteraction:incoming,renotify:incoming,
      actions:incoming ? [{action:'open',title:'View call'},{action:'dismiss',title:'Dismiss'}] : [{action:'open',title:'Open'}],
      data:target ? {version:1,source:'receiz.chat',kind:incoming?'call':'message',timestamp:Date.now(),...target} : null,
    });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close(); if (event.action === 'dismiss') return;
  event.waitUntil((async () => {
    const target = pushTarget(event.notification.data,await pushOwner());
    const params = new URLSearchParams(target ? {bankNotification:'1',conversation:target.conversationId,recipient:target.recipientUserId,...(target.callId?{call:target.callId,mode:target.mode}:{})} : {});
    const url = new URL('/'+(params.size?'?'+params:'')+'#account/messages',self.location.origin);
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const current = windows.find(client => { try { const url=new URL(client.url);return url.origin===self.location.origin && url.pathname==='/'; } catch { return false; } });
    if (current) { current.postMessage({type:'BANK_NOTIFICATION_OPEN',target});await current.focus();return; }
    await self.clients.openWindow(url.href);
  })());
});
// This cache contains only visited public artwork. It survives a worker
// release because the Receiz media URLs are versioned by their exact bytes.
const ARTWORK_CACHE = 'bankeiz-visited-artwork-v1';
const pendingPortraits = new Map(), artworkReads = new Map();
let artworkCache, artworkWrites = Promise.resolve();
function artworkKind(url) {
  if (url.origin === self.location.origin && url.pathname === '/api/asset' && url.search.startsWith('?card=1&')
      && !url.hash && !url.username && !url.password && url.href.length <= 8192 && url.searchParams.size === 3
      && url.searchParams.has('reference') && (url.searchParams.get('payload') === '1'
      || /^[A-Za-z0-9_-]{1,100}$/.test(url.searchParams.get('file') || '') || /^[0-7]$/.test(url.searchParams.get('assetFile') || ''))) return 'card';
  if (url.origin === self.location.origin && !url.search && !url.hash && !url.username && !url.password
      && /^\/card-previews\/[a-f0-9]{64}\.webp$/.test(url.pathname)) return 'card';
  if (url.origin !== 'https://receiz.com' || url.username || url.password || url.hash) return null;
  const q = url.searchParams;
  if (url.pathname === '/api/storage/object' && q.size === 2 && q.get('bucket') === 'receiz-profile-media'
    && /^profile\/[a-f0-9-]{36}\/avatar\/\d{14}_[a-f0-9]{20}\.webp$/.test(q.get('path') || '')) return 'portrait';
  if (/^\/api\/proof-material\/packages\/[a-f0-9]{64}\/artifact$/.test(url.pathname) && !url.search) return 'immutable';
  if (url.pathname === '/api/profile/showcase/imported-source' && url.href.length <= 8192 && q.size === 2 && q.has('reference')
    && (q.get('payload') === '1' || /^[A-Za-z0-9_-]{1,100}$/.test(q.get('file') || '') || /^[0-7]$/.test(q.get('assetFile') || ''))) return 'immutable';
  return null;
}
function openArtworkCache() {
  return artworkCache ??= caches.open(ARTWORK_CACHE).catch(() => { artworkCache = undefined; return null; });
}
function rememberArtwork(cache, url, response, kind) {
  const work = artworkWrites.catch(() => {}).then(async () => {
    await cache.put(url, response);
    const matching = (await cache.keys()).filter(key => kind === 'shop' || artworkKind(new URL(key.url)) === kind);
    const limit = kind === 'portrait' ? 4 : 40;
    for (const old of matching.slice(0, Math.max(0, matching.length - limit))) await cache.delete(old);
  });
  artworkWrites = work;
  return work.catch(() => {});
}
function reuseVisitedArtwork(event, url, kind) {
  // The response and optional save have separate lifetimes. The renderer can
  // decode the one streamed response while CacheStorage commits the same bytes.
  const key = url.href;
  const existing = artworkReads.get(key);
  const result = existing ?? (async () => {
    const cache = await openArtworkCache();
    const saved = await cache?.match(url.href).catch(() => undefined);
    if (saved) return {response: saved};
    const pending = pendingPortraits.get(key);
    if (pending) return {response: pending.response};
    const request = new Request(event.request, {credentials:'omit', ...(kind === 'immutable' ? {mode:'cors',redirect:'error'} : {})});
    const response = await fetch(request);
    if (!cache) return {response};
    if (kind === 'portrait' && response.type === 'opaque') {
      // A cross-origin portrait may be opaque. Save it only after the img
      // decoder confirms success, never from an uninspectable status alone.
      pendingPortraits.set(key, {response:response.clone(),clientId:event.clientId});
      while (pendingPortraits.size > 4) pendingPortraits.delete(pendingPortraits.keys().next().value);
      return {response};
    }
    const policy = response.headers.get('cache-control') || '';
    const size = Number(response.headers.get('content-length'));
    if (response.status !== 200 || response.redirected || response.url !== url.href
      || !/\bpublic\b/i.test(policy) || /\b(?:private|no-store)\b/i.test(policy) || (kind === 'immutable' || kind === 'card') && !/\bimmutable\b/i.test(policy)
      || !/^image\/(?:png|jpe?g|gif|webp|avif)$/i.test(response.headers.get('content-type') || '')
      || !Number.isSafeInteger(size) || size <= 0 || size > 1024 * 1024) return {response};
    if (url.pathname === '/api/profile/showcase/imported-source' || kind === 'card' && url.pathname === '/api/asset') {
      try {
        const {artifactSha256} = JSON.parse(url.searchParams.get('reference'));
        if (!publicDigest(artifactSha256) || response.headers.get('x-receiz-source-sha256') !== artifactSha256) return {response};
      } catch { return {response}; }
    }
    return {response, save:rememberArtwork(cache,url.href,response.clone(),kind)};
  })();
  const completed = result.then(value => value.save).catch(() => {});
  if (!existing) {
    artworkReads.set(key, result);
    void completed.then(() => { if (artworkReads.get(key) === result) artworkReads.delete(key); });
  }
  event.respondWith(result.then(value => value.response.clone()));
  event.waitUntil(completed);
}
// Storefront and listing HTML are anonymous presentation. Saved orders and
// payment return coordinates never enter this cache.
const SHOP_CACHE = 'bankeiz-visited-shop-pages-v1';
const SHOP_ART_CACHE = 'bankeiz-visited-shop-images-v1';
const shopReads = new Map();
const shopArtByClient = new Map(), pendingShopArt = new Map();
const freshShopFrame = '<meta name="bank-shop-frame" content="fresh">';
function shopDocumentSelection(url) {
  if (url.search) return null;
  const store = /^\/shop\/([a-z0-9_]{3,24})\/?$/.exec(url.pathname);
  if (store) return 'store:' + store[1];
  const product = /^\/pay\/product\/([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})\/?$/.exec(url.pathname);
  return product ? 'product:' + product[1] : null;
}
function setShopArtwork(clientId, html) {
  if (!clientId) return;
  const images = new Set();
  const add = value => {
    try {
      const url = new URL(value);
      if ((url.protocol === 'https:' || url.origin === self.location.origin) && !url.username && !url.password && !url.hash) images.add(url.href);
    } catch { /* Inline or absent artwork needs no network retention. */ }
  };
  const offer = (link, image) => {
    const source = image?.source;
    add(typeof source === 'string' && /^sha256:[a-f0-9]{64}$/.test(source) ?
      'https://receiz.com/api/connect/merchant-counter/product?' + new URLSearchParams({link,image:source.slice(7)}) : source);
  };
  try {
    const state = JSON.parse(/<script type="application\/json" id="bank-shop-first-frame">([\s\S]*?)<\/script>/.exec(html)?.[1]);
    if (state.kind === 'product') for (const image of state.images.slice(0,12)) offer(state.linkId,image);
    else {
      add(state.avatarUrl);add(state.bannerUrl);
      for (const row of state.offers.slice(0,24)) offer(row.linkId,row.image);
    }
  } catch { return; }
  shopArtByClient.delete(clientId);shopArtByClient.set(clientId,images);
  while (shopArtByClient.size > 24) {
    const oldest=shopArtByClient.keys().next().value;
    shopArtByClient.delete(oldest);pendingShopArt.delete(oldest);
  }
}
function openShopArtwork(event, url) {
  const key = url.href, clientId = event.clientId;
  const read = (async () => {
    const cache = await caches.open(SHOP_ART_CACHE).catch(() => null);
    const held = await cache?.match(key).catch(() => null);
    if (held) return {response:held};
    const response = await fetch(new Request(event.request,{credentials:'omit'}));
    if (!cache) return {response};
    if (response.type === 'opaque') {
      let pending = pendingShopArt.get(clientId);
      if (!pending) {pending = new Map();pendingShopArt.set(clientId,pending);}
      pending.set(key,response.clone());
      while (pending.size > 26) pending.delete(pending.keys().next().value);
      return {response};
    }
    const mediaType=response.headers.get('content-type') || '',policy=response.headers.get('cache-control') || '';
    if (response.status !== 200 || response.redirected || response.url !== key || !/^image\/(?:png|jpe?g|gif|webp|avif)$/i.test(mediaType) || /\b(?:private|no-store)\b/i.test(policy)) return {response};
    return {response,save:(async () => {
      const copy=response.clone();
      const body=await copy.blob();
      if (body.size && body.size <= 2 * 1024 * 1024) await rememberArtwork(cache,key,new Response(body,{headers:publicHeaders(copy)}),'shop');
    })()};
  })();
  event.respondWith(read.then(value=>value.response));
  event.waitUntil(read.then(value=>value.save).catch(()=>{}));
}
function fetchShopDocument(event, url, selection, cache) {
  const key = url.href;
  let read = shopReads.get(key);
  if (!read) {
    const response = fetch(new Request(key, {credentials:'omit',cache:'no-store',redirect:'error',headers:{accept:'text/html'},signal:AbortSignal.timeout(12000)}));
    let pending;
    const save = response.then(async value => {
      if (!cache || value.headers.get('x-bankeiz-shop-document') !== selection || !/^text\/html(?:;|$)/i.test(value.headers.get('content-type') || '')) return;
      if (value.status === 404) await cache.delete(key);
      if (!value.ok || value.status !== 200) return;
      const html = await value.clone().text();
      if (!html.includes(freshShopFrame) || !html.includes('id="bank-shop-first-frame"')) return;
      const body = html.replace(freshShopFrame, '<meta name="bank-shop-frame" content="held">');
      await cache.put(key, new Response(body, {headers:publicHeaders(value)}));
      const keys = await cache.keys();
      for (const old of keys.slice(0, Math.max(0, keys.length - 24))) await cache.delete(old);
    }).catch(() => {}).finally(() => { if (shopReads.get(key) === pending) shopReads.delete(key); });
    pending = {response,save};
    shopReads.set(key, pending);read = pending;
  }
  event.waitUntil(read.save);
  return read.response.then(async value=>{
    if (value.ok && value.headers.get('x-bankeiz-shop-document') === selection) {
      const clientId=event.resultingClientId||event.clientId;
      if (clientId) setShopArtwork(clientId,await value.clone().text());
    }
    return value.clone();
  });
}
function openShopDocument(event, url, selection, refresh) {
  const key = new URL(url.pathname.replace(/\/$/, '') + '/', self.location.origin);
  let keepAlive;
  event.waitUntil(new Promise(resolve => {keepAlive = resolve;}));
  return (async () => {
    try {
      const cache = await caches.open(SHOP_CACHE).catch(() => null);
      const held = refresh ? null : await cache?.match(key.href).catch(() => null);
      if (held?.headers.get('x-bankeiz-shop-document') === selection) {
        if (event.resultingClientId) setShopArtwork(event.resultingClientId,await held.clone().text());
        return held;
      }
      return await fetchShopDocument(event, key, selection, cache);
    } catch {
      return new Response('This page could not be opened.', {status:503,headers:{'cache-control':'no-store'}});
    } finally { keepAlive(); }
  })();
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method === 'GET' && event.request.destination === 'image' && !event.request.headers.has('range')) {
    if (shopArtByClient.get(event.clientId)?.has(url.href)) { openShopArtwork(event,url);return; }
    const kind = artworkKind(url);
    if (kind) { reuseVisitedArtwork(event, url, kind); return; }
  }
  if (!['GET','HEAD'].includes(event.request.method) || url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  // Optional Coherent code only. Keep it out of shell installation and never
  // cache a conversation, response, model weight or arbitrary path here.
  if (event.request.method === 'GET' && !url.search &&
      (url.pathname === '/coherent-v2/twin-worker.js' || url.pathname === '/coherent-v2/mind-coherent.js' || url.pathname === '/coherent-v2/mind-coherent-worker.js')) {
    event.respondWith((async () => {
      const cache = await caches.open('bankeiz-coherent-v2').catch(() => null);
      const held = await cache?.match(url.href);
      if (held) return held;
      const response = await fetch(event.request);
      if (cache && response.ok && !response.redirected && response.headers.get('content-type')?.includes('javascript'))
        await cache.put(url.href, response.clone()).catch(() => {});
      return response;
    })());
    return;
  }
  const shop = event.request.method === 'GET' && shopDocumentSelection(url);
  if (shop) {
    const navigation = event.request.mode === 'navigate';
    const refreshShop = !navigation && event.request.headers.get('x-bankeiz-shop-refresh') === '1';
    if (navigation || refreshShop) {
      event.respondWith(openShopDocument(event, url, shop, refreshShop));
      return;
    }
  }
  if (/^\/observatory(?:\/index\.html|\/)?$/.test(url.pathname) && event.request.mode==='navigate') {
    url.pathname='/analytics/';event.respondWith(Response.redirect(url.href,308));return;
  }
  const publicPage = publicDigest(PUBLIC_RENDER_BUILD) && publicPath(url);
  if (publicPage) { event.respondWith(publicDocument(event.request, publicPage, PAGES[url.pathname])); return; }
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && url.pathname === '/app/android-launch') {
    event.respondWith(navigationDocument(event.request, PAGES['/']));
    return;
  }
  const page = event.request.mode === 'navigate' && (PAGES[url.pathname] || (/^\/vote\/(?:charters|proposals|ballots|mandates|challenges|ratifications|candidates|closures)\/[a-f0-9]{64}\/?$/.test(url.pathname) && PAGES['/vote/record.html']) || (/^\/vault\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\/?$/i.test(url.pathname) && (PAGES['/vault/index.html'] || PAGES['/'])) || (/^\/pay\/[a-z0-9_]{3,24}\/?$/.test(url.pathname) && PAGES['/pay/checkout.html']) || (/^\/verify\/[a-f0-9]{64}\/?$/.test(url.pathname) && PAGES['/verify/']) || (/^\/asset\/[^/]+\/?$/.test(url.pathname) && PAGES['/explore/']));
  const nativeBuild = (url.pathname.startsWith('/native/') || url.pathname === '/proof-verifier/v129/verifier.js') && url.searchParams.size === 1 && url.searchParams.get('build') === RESOURCES[url.pathname]?.sha256;
  const path = page || (RESOURCES[url.pathname + url.search] ? url.pathname + url.search : nativeBuild ? url.pathname : undefined);
  if (page && /^\/discover\/?$/.test(url.pathname)) { event.respondWith(publicNavigation(event.request, path)); return; }
  const heldEntry = url.pathname === '/' || url.pathname === '/index.html' || url.pathname.startsWith('/vault/') || path === '/vote/index.html' || path === '/vote/record.html';
  if (path) {
    event.respondWith(page && !heldEntry ? navigationDocument(event.request, path) : fromBuild(path));
    return;
  }
  // A running previous document can request its immutable lazy modules or an
  // exactly pinned native executable. Never select its HTML or data this way.
  if (event.clientId && event.request.mode !== 'navigate') {
    const nativeDigest = url.searchParams.get('build');
    const pinnedNative = (url.pathname.startsWith('/native/') || url.pathname === '/proof-verifier/v129/verifier.js') &&
      url.searchParams.size === 1 && publicDigest(nativeDigest);
    const hashedAsset = !url.search && /^\/assets\/[\w-]+-[\w-]{8,}\.(?:css|js|mjs|wasm|woff2)$/.test(url.pathname);
    if (pinnedNative || hashedAsset) event.respondWith(continuePreviousBuild(event.request, url, pinnedNative ? nativeDigest : null));
  }
});
