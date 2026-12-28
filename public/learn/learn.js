// Presentation only: no identity reads, requests, account changes, or third-party runtime.
(() => {
  const root = document.documentElement,has=selector=>document.querySelector(selector);


  const filmDisclosure = '[data-learn-film]';
  const activateFilm = disclosure => {
    const template = disclosure.querySelector('template');
    template?.replaceWith(template.content);
    const video = disclosure.querySelector('video');
    const media = video?.dataset.filmSrc;
    if (media && !video.src) {
      const captions = video.querySelector('track');
      captions.src = media + '.en.vtt';
      captions.track.mode = 'showing';
      video.src = media + '.mp4';
    }
    return video;
  };
  // Open and play in the same user gesture, including native keyboard activation.
  // The asynchronous toggle event is too late for iOS to authorize audible playback.
  document.addEventListener('click', event => {
    const control = event.target.closest?.('summary,[data-watch-guide-film]');
    if (!control || event.defaultPrevented) return;
    const disclosure = control.parentElement;
    let video;
    if (disclosure.matches(filmDisclosure)) {
      if (disclosure.open) {
        disclosure.querySelector('video')?.pause();
        return;
      }
      event.preventDefault();
      disclosure.open = true;
      video = activateFilm(disclosure);
    } else if (control.hash && !(event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)) {
      const section = document.getElementById(control.hash.slice(1));
      const film = section?.querySelector(filmDisclosure);
      if (film) film.open = true;
      if (section) video = activateFilm(film ?? section);
    }
    void video?.play().catch(() => {});
  });

  let activeFilm;
  document.addEventListener('play', event => {
    const video = event.target;
    if (!video.matches?.('[data-guide-film-player]') || activeFilm === video) return;
    activeFilm?.pause();
    activeFilm = video;
  }, true);
  addEventListener('receiz-bank:surface', () => {
    if (activeFilm?.isConnected && !activeFilm.closest('[hidden]')) return;
    activeFilm?.pause();
    activeFilm = null;
  });

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let revealObserver;
  let motionObserver;
  const configureMotion = event => {
    revealObserver?.disconnect();
    motionObserver?.disconnect();
    root.classList.remove('motion-ready');
    if (reducedMotion.matches || !window.IntersectionObserver) return;
    const regions = document.querySelectorAll('.motion-region');
    const reveals = document.querySelectorAll('.reveal');
    // User navigation paints already-carried public content immediately.
    // A second entrance animation must not make the next page look unloaded.
    if (event?.type === 'receiz-learn:page') reveals.forEach(node => node.classList.add('visible'));
    // Anchor navigation must never depend on an observer firing to reveal its destination.

    revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -30px 0px', threshold: .08 });
    motionObserver = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
    }, { rootMargin: '100px', threshold: 0 });
    regions.forEach(node => motionObserver.observe(node));
    reveals.forEach(node => revealObserver.observe(node));
    root.classList.add('motion-ready');

    revealHash();
  };
  function revealHash(){
      // Restrict selectors to a DOM id, including malformed hashes.
      let id; try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
      const target = document.getElementById(id);
      target?.querySelectorAll('.reveal').forEach(node => node.classList.add('visible'));
      target?.classList.add('visible');
  }
  configureMotion();
  window.addEventListener('receiz-learn:page', configureMotion);
  const economyControls='[data-learning-step],[data-example-input]', artwork='[data-af-charge]:not([data-af-ready])';
  let learningReady=false;
  const loadPublic=file=>file&&import('/learn/'+file+'.js').then(module=>{module.init();if(file==='economy')learningReady=true;return true;}).catch(()=>{});
  const fit=()=>{
    loadPublic(has('[data-public-script]')?.dataset.publicScript||(has('.meet-public')?'meet':has('[data-coop]')?'cooperatives':has('.moments-page')?'moments':''));
    if(has('[data-economy-interfaces],[data-economy-circle],[data-economy-numbers],'+economyControls))loadPublic('economy');
    if(has('.film-origin'))loadPublic('film-feed');
    if(has('[data-bank-tour]'))loadPublic('bank-tour');
    if(has('[data-bank-tour],[data-film-library]'))loadPublic('film-routes');
    if(has('[data-client-work-root]'))loadPublic('client-work-demo');
    if(has(artwork))loadPublic('charged-artwork');
  };
  fit();addEventListener('receiz-learn:page',fit);
  const learnFirst=event=>{
    const target=event.target;
    const file=event.isTrusted&&target.closest?.('[data-open-circle-film]')&&!has('.film-circle [data-film-feed]')
      ?'film-feed':!learningReady&&target.closest?.(economyControls)?'economy':target.closest?.(artwork)&&'charged-artwork';
    // Preserve the original pointer coordinates when an action beats its module.
    if(file)void loadPublic(file).then(ready=>{if(ready&&target.isConnected)target.dispatchEvent(new event.constructor(event.type,event));});
  };
  document.addEventListener('click',learnFirst);document.addEventListener('input',learnFirst);
  reducedMotion.addEventListener?.('change', configureMotion);
  addEventListener('hashchange',revealHash);
  const visibility = () => root.classList.toggle('document-hidden', document.hidden);
  visibility();
  document.addEventListener('visibilitychange', visibility);
  let scheduled = false;
  const readProgress = () => {
    scheduled = false;
    const header = has('.learn-header'), progress = has('.reading-progress');
    header?.classList.toggle('scrolled', scrollY > 12);
    if (progress) {
      const range = root.scrollHeight - innerHeight;
      progress.style.transform = `scaleX(${range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 0})`;
    }
  };
  const schedule = () => { if (!scheduled) { scheduled = true; requestAnimationFrame(readProgress); } };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  addEventListener('receiz-learn:page', schedule);
  readProgress();
})();

// All public guides and legal notices are preloaded, public build output. Keep the mounted
// account DOM and device session when entering/returning from the guides.
(() => {
  const decode = text => typeof __bankNavigationEnvelope!=='undefined'
    ? __bankNavigationEnvelope.decodeNavigationEnvelope(text)
    : {navigation:JSON.parse(text),shared:''};
  const installNavigation = (element, openedNavigation) => {
  if(openedNavigation.shared&&!document.querySelector('template[data-shared-example-views]')){const template=document.createElement('template');template.innerHTML=openedNavigation.shared;document.body.append(template.content);}
  const { pages, bank={styles:[]}, aliases={}, styles:sharedStyleBlocks=[], reserved=['api','asset','assets','auth','docs','market','native','offline','source'] } = openedNavigation.navigation;
  let {learnCss} = openedNavigation.navigation;
  // The parsed catalog is retained below; do not retain a second multi-megabyte
  // serialized copy in the document throughout every public workspace.
  // Keep the empty router marker: receipt return uses it to retain this root.
  element.textContent = '';
  // Shared CSS is carried once. Expand only the visited page, retaining its
  // exact head for subsequent visits. Legacy saved documents still use strings.
  for (const page of [...Object.values(pages),bank,bank.css]) for(const field in page) if (field!=='styles'&&Array.isArray(page[field])) {
    const parts = page[field];
    Object.defineProperty(page, field, {get() {
      const value = parts.map(part => typeof part === 'number' ? sharedStyleBlocks[part] : part).join('');
      Object.defineProperty(page, field, {value, writable:true});
      return value;
    }});
  }
  let publicRoot = document.getElementById('public-learn-root'), bankRoot = document.getElementById('root');
  let bankLoaded = !!bankRoot, bankUrl = '/', bankFocus = null;
  let bankLoading = null;
  const bankAvailable=()=>bank.entry||bankLoaded;
  const pathname = path => aliases[path=path.endsWith('/')?path:path+'/']||(path==='/explorer/'?'/explore/':path==='/observatory/'?'/analytics/':path==='/creator-circle/'||path==='/circle/'?'/creators/':path);
  const assetMetadata=new Map(),assetEntries=new Map();
  const profileNames=new Set(reserved);
  const profileName=path=>{const match=/^\/(?:u\/)?([a-z0-9_]{3,24})\/?$/.exec(path);return match&&(path.startsWith('/u/')||!(pages[pathname(path)]||profileNames.has(match[1])))?match[1]:null;};
  const keepAsset=value=>{if(value&&typeof value.id==='string'&&value.id.length<=256&&typeof value.title==='string'){assetMetadata.set(value.id,{...value,description:value.description??value.summary});assetEntries.delete(value.id);if(assetMetadata.size>48){const first=assetMetadata.keys().next().value;assetMetadata.delete(first);assetEntries.delete(first);}}};
  try{keepAsset(JSON.parse(document.getElementById('public-asset-seed')?.textContent??'null'));}catch{}
  const assetAt=path=>{
    const name=profileName(path),match=/^\/(asset|shares)\/([^/]+)\/?$/.exec(path),certificate=match?.[1]==='shares',base=pages['/explore/'];if(!base||!name&&!match)return;
    let id;try{id=name?'@'+name:(certificate?'certificate:':'')+decodeURIComponent(match[2]);}catch{return;}if(!id||id.length>256||/[\x00-\x1f\x7f]/.test(id))return;
    if(assetEntries.has(id))return assetEntries.get(id);
    const meta=assetMetadata.get(id),title=(meta?.title||(name?'@'+name:certificate?'Share certificate':'Public asset'))+' | Bankeiz',description=String(meta?.description||(name?'Public assets. Original work. Connected history.':'Ownership, value, proof.')).slice(0,300),url='https://bankeiz.com'+(name||certificate?path:'/asset/'+encodeURIComponent(id)+'/'),image=certificate?null:name?meta?.image:url+'og.png';
    const template=document.createElement('template');template.innerHTML=base.head;
    template.content.querySelector('title').textContent=title;
    for(const node of template.content.querySelectorAll('meta')){const key=node.getAttribute('property')||node.name;if(/^(og:|twitter:)?description$/.test(key))node.content=description;else if(/^(og|twitter):(title|image:alt)$/.test(key))node.content=title;else if(key==='og:url')node.content=url;else if(key==='og:type'&&name)node.content='profile';else if(/^(og:image(:secure_url)?|twitter:image)$/.test(key)&&image)node.content=image;else if(key==='robots')node.content=meta?'index,follow,max-image-preview:large':'noindex,follow';}
    if(!name&&meta?.media){
      for(const key in meta.media){
        const attribute=key[0]==='o'?'property':'name',node=template.content.querySelector(`meta[${attribute}="${key}"]`)||document.createElement('meta');
        node.setAttribute(attribute,key);node.content=meta.media[key];template.content.append(node);
      }
      template.content.append(Object.assign(document.createElement('link'),{rel:'alternate',type:'application/json+oembed',href:meta.oembed}));
    }
    template.content.querySelector('link[rel="canonical"]').href=url;
    template.content.querySelectorAll('script[type="application/ld+json"]').forEach(node=>node.remove());
    const schema=document.createElement('script');schema.type='application/ld+json';schema.textContent=JSON.stringify({'@context':'https://schema.org','@type':name?'ProfilePage':'WebPage','@id':url+'#page',url,name:title,description});template.content.append(schema);
    const entry={...base,title,head:template.innerHTML,content:'',needsRuntime:true};assetEntries.set(id,entry);if(assetEntries.size>48)assetEntries.delete(assetEntries.keys().next().value);return entry;
  };
  addEventListener('bankeiz:asset-metadata',event=>{keepAsset(event.detail);if(pathname(location.pathname)==='/asset/'+encodeURIComponent(event.detail?.id)+'/'){const page=assetAt(pathname(location.pathname));if(page)restoreHead(page.head);}});
  addEventListener('bankeiz:profile-metadata',event=>{const value=event.detail;if(!value||!profileName('/u/'+value.username+'/'))return;keepAsset({...value,id:'@'+value.username});if(profileName(pathname(location.pathname))===value.username){const page=assetAt(pathname(location.pathname));if(page)restoreHead(page.head);}});
  const voteRecord = /^\/vote\/(?:charters|proposals|ballots|mandates|challenges|ratifications|candidates|closures)\/[a-f0-9]{64}\/?$/;
  const pageAt = path => pages[pathname(path)] || (voteRecord.test(path) ? pages['/vote/'] : undefined) || assetAt(pathname(path)) || (/^\/verify\/[a-f0-9]{64}\/?$/.test(path) ? pages['/verify/'] : undefined);
  // An offline deep link can be served by the retained Learn document. Its
  // canonical identifies the markup actually present, not the requested URL.
  // The current document already owns its visible runtime; initialization is
  // not a navigation and must preserve its head, focus and scroll.
  const runtimeRoots = new Map([...document.querySelectorAll('[data-public-runtime]')].map(root => [root.dataset.publicRuntime, root]));
  const loaded = new Map([...runtimeRoots.keys()].map(name=>[name,null]));
  let renderedPublicPath = pathname(new URL(document.querySelector('link[rel="canonical"]')?.href||location.href).pathname);
  const hide = root => { if (root) { root.hidden = true; root.setAttribute('inert', ''); } };
  const show = root => { root.hidden = false; root.removeAttribute('inert'); };
  const exploreFrame=document.getElementById('ledger-explore-frame');
  if(exploreFrame?.content&&pages['/explore/'])pages['/explore/'].heldFrame=exploreFrame;
  const ensurePublicRuntime = page => {
    let root=runtimeRoots.get(page.runtime);
    if(!root){root=document.createElement('div');root.id='public-'+page.runtime+'-root';root.dataset.publicRuntime=page.runtime;if(page.heldFrame)root.append(page.heldFrame.content);else root.innerHTML=page.content;const frame=page.heldFrame?.dataset??page.exploreFrame;if(frame){root.dataset.ledgerExploreFrame=frame.generation;if(frame.packet)root.dataset.explorePacket=frame.packet;}if(page.analyticsSeed&&page.content)root.analyticsSeed=page.analyticsSeed;hide(root);runtimeRoots.set(page.runtime,root);document.body.append(root);}
    return root;
  };
  const loadRuntime = (page, root) => {
    if(loaded.has(page.runtime))return loaded.get(page.runtime);
    // Markup and exact CSS paint synchronously. Execute only the selected
    // public workspace; retained workspaces never remount on return.
    const opening = import(page.entry).then(module=>module?.mountPublicDocument?.(root)).then(()=>loaded.set(page.runtime,null)).catch(() => {
      loaded.delete(page.runtime);
      const status = document.createElement('p'), retry = document.createElement('button');
      status.setAttribute('role', 'status'); status.textContent = 'This workspace could not open. ';
      retry.textContent = 'Try again'; retry.onclick = () => { status.remove(); loadRuntime(page, root); };
      status.append(retry); root.append(status);
    });
    loaded.set(page.runtime,opening);return opening;
  };
  const positions = new Map();
  // This router restores retained views after their destination DOM commits.
  // Disable native history restoration so it cannot race the same transition.
  history.scrollRestoration = 'manual';
  const currentScroll = () => document.body.style.position==='fixed' ? Math.max(0,-parseFloat(document.body.style.top)||0) : scrollY;
  // Invitation fragments are carried by their local reader, never history metadata.
  const historyUrl=value=>{const url=new URL(value,location.origin);return /^\/(?:receiving|invitation|conformance)\/?$/.test(url.pathname)&&url.hash.startsWith('#invite=')?url.pathname+url.search:value;};
  const snapshot = () => ({ url: historyUrl(location.pathname + location.search + location.hash), scroll: currentScroll() });
  let displayedUrl=snapshot().url;
  const rememberPosition = (url,scroll) => {
    const source=new URL(url,location.origin),key=source.pathname+source.search;
    const bankPanel=source.pathname==='/'&&/^#(account|market|assets|ledger)(?:\/|$)/.exec(source.hash)?.[1];
    for(const value of new Set([url,...(bankPanel?['/#'+bankPanel]:[]),...(pageAt(source.pathname)?.runtime==='explore'&&!/^\/asset\//.test(source.pathname)?[key]:[])])){positions.delete(value);positions.set(value,scroll);}
    while(positions.size>96)positions.delete(positions.keys().next().value);
  };
  const restoreHead = head => {
    const template = document.createElement('template'); template.innerHTML = head;
    const selector = 'title,meta[name="viewport"],meta[name="description"],meta[name="theme-color"],meta[name="robots"],meta[name="referrer"],meta[name^="apple-"],meta[property^="og:"],meta[name^="twitter:"],link[rel="canonical"],link[rel="alternate"],link[rel="manifest"],link[rel="icon"],link[rel="apple-touch-icon"],script[type="application/ld+json"],style[data-public-page-style]';
    // The retained Bank dock keeps the active safe-area layout across routes.
    const bankViewport = document.getElementById('retained-bank-navigation') && document.head.querySelector('meta[name="viewport"][content*="viewport-fit=cover"]');
    // Keep shared viewport, icons and other unchanged metadata attached. Replacing
    // the viewport on each guide can relayout mobile browser chrome.
    const key = node => node.tagName + ':' + (node.getAttribute('name') || node.getAttribute('property') || node.getAttribute('rel') || node.getAttribute('type') || '');
    const retained = new Map();
    document.head.querySelectorAll(selector).forEach(node => {
      const name = key(node); if (!retained.has(name)) retained.set(name, []);
      retained.get(name).push(node);
    });
    template.content.querySelectorAll(selector).forEach(next => {
      const current = retained.get(key(next))?.shift();
      if (!current) { document.head.append(next); return; }
      // The installed appearance owns the browser chrome across retained pages.
      if (current === bankViewport || current.matches('meta[name="theme-color"]') && window.__bankeizAppearanceInstalled) return;
      for (const attribute of [...current.attributes]) if (!next.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
      for (const attribute of next.attributes) if (current.getAttribute(attribute.name) !== attribute.value) current.setAttribute(attribute.name, attribute.value);
      if (current.textContent !== next.textContent) current.textContent = next.textContent;
    });
    for (const remaining of retained.values()) remaining.forEach(node => { if (node !== bankViewport) node.remove(); });
  };
  const renderPublicContent = content => {
    const template = document.createElement('template'); template.innerHTML = content;
    const header = publicRoot.querySelector(':scope > .learn-header'), nextHeader = template.content.querySelector('.learn-header');
    const skip = publicRoot.querySelector(':scope > .skip-link');
    if (!header || !nextHeader) { publicRoot.replaceChildren(template.content); return; }
    nextHeader.remove();
    if (skip) template.content.querySelector('.skip-link')?.remove();
    // Do not detach the retained header, even into a fragment: its painted
    // surface, scroll state and focused navigation remain continuous.
    for (const child of [...publicRoot.childNodes]) if (child !== header && child !== skip) child.remove();
    publicRoot.append(template.content);
  };
  const styles = on => {
    const css = bank.css;
    const critical = document.getElementById('bankeiz-opening-critical'); if (critical) critical.media = on ? 'all' : 'not all';
    for (const url of on&&css?Object.keys(css):bank.styles) {
      let embedded = [...document.head.querySelectorAll('style[data-bank-stylesheet]')].find(item => item.dataset.bankStylesheet === url);
      if (!embedded && on && css?.[url]) { embedded = document.createElement('style'); embedded.dataset.bankStylesheet = url; embedded.textContent = css[url]; document.head.append(embedded); }
      if (embedded) { embedded.media = on ? 'all' : 'not all'; continue; }
      let link = [...document.head.querySelectorAll('link[rel="stylesheet"]')].find(item => item.getAttribute('href') === url);
      if (!link && on) { link = document.createElement('link'); link.rel = 'stylesheet'; link.href = url; document.head.append(link); }
      if (link) link.disabled = !on;
    }
  };
  // Both ordinary bank navigation and an explicit public asset action use this
  // one retained root and import. Loading alone does not select a page or head.
  const ensureBankRuntime = (guest) => {
    if (!bankRoot) {
      // The existing Explorer header selects presentation only. Never open
      // the account or infer custody from an avatar or from a page link.
      bankRoot = document.createElement('div'); bankRoot.id = 'root';
      if (guest) bankRoot.dataset.publicHome = 'true';
      if (guest) bankRoot.append(guest);
      else bankRoot.innerHTML = bank.content || '';
      hide(bankRoot); document.body.append(bankRoot);
    }
    if (bankLoaded) return Promise.resolve();
    if (!bankLoading) bankLoading = import(bank.entry).then(() => { bankLoaded = true; }).finally(() => { bankLoading = null; });
    return bankLoading;
  };
  addEventListener('bankeiz:request-bank-runtime', event => {
    const request = event.detail;
    if (!bankAvailable() || !request || typeof request.resolve !== 'function' || typeof request.reject !== 'function') return;
    request.handled = true;
    void ensureBankRuntime().then(request.resolve, request.reject);
  });
  const anchorTarget = root => {
    try { return root?.querySelector('#' + CSS.escape(decodeURIComponent(location.hash.slice(1)))); } catch { return null; }
  };
  const render = async (restoring = false) => {
    const path = pathname(location.pathname);
    // Proofs shares the Ledger runtime and can lack its own navigation entry.
    const page = pageAt(path) || (restoring && path === '/ledger/proofs/' && runtimeRoots.has('ledger') ? pages['/ledger/'] : undefined);
    const learn = Boolean(page && !page.runtime);
    let focusPublic = false, destination;
    if (!page && path !== '/') return;
    // A synthetic destination has no truthful first frame. Keep the existing
    // view during its already-required code startup, then reveal the actual
    // held profile/asset. Real carried HTML and mounted roots stay synchronous.
    if(page?.needsRuntime){
      const opening=loadRuntime(page,ensurePublicRuntime(page));
      if(opening){await opening;if(pathname(location.pathname)!==path)return;}
    }
    const fromPublicHome = !page && !bankRoot && !location.hash && !location.search
      && document.querySelector('#public-explore-root:not([hidden]) .explorer-account[href="/"]')
      && document.getElementById('explore-public-home')?.content;
    if (learn && learnCss) {
      const stylesheet = document.createElement('style');
      stylesheet.dataset.learnStylesheet = '';
      stylesheet.textContent = learnCss;
      document.head.insertBefore(stylesheet, document.head.querySelector('style[data-public-page-style]'));
      learnCss = '';
    }
    document.documentElement.classList.toggle('learn-surface', learn);
    document.body.dataset.bankSurface = page?.runtime || (learn ? 'learn' : 'bank');
    for (const root of runtimeRoots.values()) hide(root);
    if (page) {
      document.documentElement.classList.add('public-navigation-instant');
      if (bankRoot?.contains(document.activeElement)) bankFocus = document.activeElement;
      hide(bankRoot);
      if (page.runtime) {
        hide(publicRoot);
        const root=ensurePublicRuntime(page);
        show(root); destination = root; focusPublic = true;
      } else {
        if (!publicRoot) { publicRoot = document.createElement('div'); publicRoot.id = 'public-learn-root'; document.body.append(publicRoot); }
        const returning = publicRoot.hidden; show(publicRoot); destination = publicRoot;
        const changed = renderedPublicPath !== path;
        if (changed) { renderPublicContent(page.content); renderedPublicPath = path; }
        focusPublic = changed || returning;
        if (changed) window.dispatchEvent(new Event('receiz-learn:page'));
      }
      // Saved Ledger documents omit the receipt head from navigation. Their
      // Ledger head already carries the ReceiptView stylesheet.
      const ledgerReceiptHead = page.runtime === 'receipt' && !page.head && history.state?.bankReceipt && runtimeRoots.has('ledger')
        ? pages['/ledger/']?.head : '';
      restoreHead(page.head || ledgerReceiptHead || ''); styles(false);
    } else {
      hide(publicRoot);
      const opening = bankLoaded ? null : ensureBankRuntime(fromPublicHome);
      show(bankRoot); destination = bankRoot; restoreHead(bank.head); styles(true);
      try { if (opening) await opening; } catch { bankRoot.textContent = 'The bank could not open. Please check your connection and try again.'; }
    }
    // Pause hidden feeds, live clocks and dialogs before destination focus and
    // scroll. Public workspaces retain their exact React state and file input.
    window.dispatchEvent(new Event('receiz-bank:surface'));
    if (focusPublic) { const main = destination.querySelector('main'); if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); } }
    if (!page) requestAnimationFrame(() => { if (document.body.dataset.bankSurface !== 'bank') return; const target = bankFocus?.isConnected ? bankFocus : bankRoot.querySelector('h1,main'); if (target) { if (!bankFocus) target.tabIndex = -1; target.focus({ preventScroll: true }); } });
    const url=snapshot().url;
    if (restoring && (positions.has(url)||history.state?.publicNavigation?.url === url)) scrollTo({top:positions.get(url)??history.state.publicNavigation.scroll,behavior:'instant'});
    else {
      const target = page ? anchorTarget(destination) : null;
      if (target) { target.classList.add('visible'); target.querySelectorAll('.reveal').forEach(node => node.classList.add('visible')); target.scrollIntoView({ behavior: 'instant' }); }
      else scrollTo({ top: 0, behavior: 'instant' });
    }
    displayedUrl=url;
    if (page?.runtime) loadRuntime(page, destination);
  };
  const navigate = target => {
    target=target.replace(/^\/observatory(?:\/index\.html|\/)?(?=[?#]|$)/,'/analytics/');
    const leavingAsset=/^\/asset\//.test(location.pathname),enteringAsset=/^\/asset\//.test(target);
    const returning = leavingAsset && (pageAt(target)?.runtime === 'explore' && !enteringAsset || /^\/#(?:account|market|assets|ledger)$/.test(target));
    const panel=location.pathname==='/'&&/^#(account|market|assets|ledger)(?:\/|$)/.exec(location.hash)?.[1];
    const assetReturnPath=enteringAsset?(leavingAsset?history.state?.assetReturnPath:panel?'/#'+panel:location.pathname):undefined;
    const current=snapshot();rememberPosition(current.url,current.scroll);history.replaceState({...history.state,publicNavigation:current},'');
    if(location.pathname==='/'&&bankRoot&&!bankRoot.hidden)bankUrl=current.url;
    history.pushState({ ...(assetReturnPath?{assetReturnPath,...(history.state?.filmReturn?.asset===target?{assetFilm:history.state.filmReturn.feed?'Feed':'Film'}:{})}:{}),publicNavigation: { url: historyUrl(target), scroll: returning ? positions.get(target) ?? 0 : 0 } }, '', target); void render(returning);
  };
  // Lazy public destinations reuse this retained router and catalog by reference.
  Object.assign(element,{pages,navigate,ensurePublicRuntime:page=>page&&(page===pages['/explore/']||page===pages['/feed/']||page===pages['/discover/']||page===pages['/ledger/'])?ensurePublicRuntime(page):undefined});
  addEventListener('bankeiz:navigate-public',event=>{const path=event.detail?.path;if(typeof path==='string'&&path.length<100&&profileName(path)){navigate(path);}});
  // Retained call controls can return from a public workspace without a
  // synthetic link, a second router, or a document navigation.
  addEventListener('bankeiz:navigate-bank', event => {
    const request = event.detail;
    if (!request || typeof request.hash !== 'string' || request.hash.length > 2048 || !/^#(?:account|market|assets|ledger)(?:\/[^\s?#]*)?$/.test(request.hash)) return;
    if (!bankAvailable() || !bankRoot && !pageAt(location.pathname) && location.pathname !== '/') return;
    request.handled = true;
    navigate('/' + request.hash);
  });
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]'); if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.download || link.target && link.target !== '_self') return;
    const url=new URL(link.href,location.href);if(url.origin!==location.origin||url.search&&!(/^\/vote\/?$/.test(url.pathname)&&/^\?original=[a-f0-9]{64}$/.test(url.search)))return;
    const path=pathname(url.pathname),currentPath=pathname(location.pathname),page=pageAt(path),current=pageAt(currentPath);
    if(path!==currentPath&&(page?!page.needsRuntime&&!page.heldFrame&&!page.content&&!runtimeRoots.has(page.runtime):/^\/(?:feed|discover)\/$/.test(path))){
      event.preventDefault();url.pathname=path;void import('/learn/discover.js').then(module=>module.init(pages,navigate)?.(url)).catch(()=>{});
      return;
    }
    if(url.pathname==='/'&&!bankAvailable()||!page&&url.pathname!=='/'||!current&&location.pathname!=='/')return;
    if (path === currentPath && page) {
      if (url.hash) {
        // An explicit repeat click must reach the existing destination even when
        // the URL anchor is unchanged. Keep the conversation and history intact.
        if (url.hash === location.hash && !publicRoot?.hidden) {
          const target = anchorTarget(publicRoot);
          if (target) { event.preventDefault(); target.scrollIntoView(); }
        }
        return;
      }
      if (!location.hash && url.search === location.search) { event.preventDefault(); scrollTo({top:0,behavior:'instant'}); return; }
    }
    const target = url.pathname === '/' && !url.hash && current && bankLoaded ? bankUrl : url.pathname + url.search + url.hash;
    event.preventDefault(); navigate(target);
  });
  // popstate already exposes the destination URL. Save the view being left
  // under its retained URL before switching, so Forward also restores it.
  window.addEventListener('popstate', () => {rememberPosition(displayedUrl,currentScroll());void render(true);});
  window.addEventListener('bankeiz:receipt', () => {if (pages['/receipt/'] && pathname(location.pathname) === '/receipt/') void render();});
  if (pageAt(location.pathname)) { styles(false); if (renderedPublicPath!==pathname(location.pathname)) void render(); }
  // Pointer/keyboard intent fetches code bytes only; no account module or
  // hidden workspace executes before navigation selects that destination.
  const preload = event => {
    const link = event.target.closest?.('a[href]'); if (!link) return;
    const url = new URL(link.href, location.href); if (url.origin !== location.origin || url.search) return;
    const page = pageAt(url.pathname), entry = page?.entry || (url.pathname === '/' ? bank.entry : null);
    if (url.pathname.replace(/\/$/,'')==='/analytics')return;
    if (!entry || page?.runtime && loaded.has(page.runtime) || url.pathname === '/' && bankLoaded) return;
    if ([...document.head.querySelectorAll('link[rel="modulepreload"]')].some(node => node.getAttribute('href') === entry)) return;
    const code = document.createElement('link'); code.rel = 'modulepreload'; code.href = entry; document.head.append(code);
  };
  document.addEventListener('pointerover', preload, { passive: true });
  document.addEventListener('focusin', preload);
  return { pages, pathname, aliases, bank, runtimeRoots, bankAvailable };
  };
  const initial = document.getElementById('receiz-navigation');
  const router = initial?.firstChild && installNavigation(initial,initial.openEnvelope?.()??decode(initial.textContent));
  if(document.documentElement.dataset.footerNavigation)void import('/learn/footer-navigation.js').then(module=>module.init(router,installNavigation,decode)).catch(()=>{});
})();
