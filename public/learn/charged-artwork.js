// Adapt Kojib's live-glass filaments to each sculpture's authored channels.
function mountGlassFilaments(button, paths, reduced) {
  const svg = paths[0]?.ownerSVGElement;
  if (!svg?.classList.contains('af-energy--filaments') || !window.IntersectionObserver || !window.ResizeObserver) return;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'af-filaments';
  canvas.setAttribute('aria-hidden', 'true');
  svg.after(canvas);

  const traces = paths.map(path => {
    const length = path.getTotalLength();
    const segments = Math.max(12, Math.min(70, Math.ceil(length / 5)));
    return Array.from({ length: segments + 1 }, (_, index) => {
      const progress = index / segments;
      const { x, y } = path.getPointAtLength(length * progress);
      return { x, y, progress };
    });
  });
  const { width: viewWidth, height: viewHeight } = svg.viewBox.baseVal;
  const controller = new AbortController();
  const { signal } = controller;
  let width = 0, height = 0, scale = 1, left = 0, top = 0;
  let onscreen = false, request = 0, lastFrame = 0, chargedAt = -Infinity;
  let contact;

  function resize() {
    width = button.clientWidth;
    height = button.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    scale = Math.min(width / viewWidth, height / viewHeight);
    left = (width - viewWidth * scale) / 2;
    top = (height - viewHeight * scale) / 2;
  }

  function draw(now) {
    const time = now / 1000;
    const charge = Math.max(0, 1 - (now - chargedAt) / 1100);
    const thickness = Math.min(1.45, Math.max(.7, width / 350));
    ctx.clearRect(0, 0, width, height);

    for (const [index, points] of traces.entries()) {
      const speed = time * (.54 + index * .045);
      const wave = Math.sin(speed * 2 + Math.sin(time * .39 + index));
      const cycle = speed + wave * .11 + index * .23 + charge * .12;
      const surge = cycle - Math.floor(cycle);
      const echo = (surge + .27 + .05 * Math.sin(time + index)) % 1;
      let previous;
      for (const point of points) {
        const phase = point.progress * 16 - time * 5.2 + index;
        const drift = (.9 + charge * .8) * Math.sin(phase) * Math.sin(point.progress * Math.PI);
        const x = left + point.x * scale + drift * .65;
        const y = top + point.y * scale + drift;
        const first = Math.abs(point.progress - surge);
        const tail = Math.abs(point.progress - echo) * 1.45;
        const traveling = Math.max(0, 1 - Math.min(first, tail) / (.145 + charge * .065)) ** 2;
        const local = contact
          ? Math.max(0, 1 - Math.hypot(x / width - contact.x, y / height - contact.y) / .19) ** 2
            * contact.pressure * (.77 + .23 * Math.sin(phase * 2.4 + time * 35))
          : 0;
        const strength = Math.min(1, traveling + local);
        if (previous && strength > .035) {
          ctx.beginPath();
          ctx.moveTo(previous.x, previous.y);
          ctx.lineTo(x, y);
          ctx.lineWidth = thickness * (4.2 + charge * 1.2 + local * 2.5);
          ctx.strokeStyle = '#226bff';
          ctx.globalAlpha = strength * .36;
          ctx.stroke();
          ctx.lineWidth = thickness * 2.2;
          ctx.strokeStyle = '#41bcff';
          ctx.globalAlpha = strength * .44;
          ctx.stroke();
          ctx.lineWidth = thickness;
          ctx.strokeStyle = '#e4f9ff';
          ctx.globalAlpha = strength * .88;
          ctx.stroke();
          if ((first < .019 && strength > .55) || (local > .55 && Math.sin(phase * 3) > .74)) {
            const radius = thickness * (4.8 + charge * 3 + local * 4);
            const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
            light.addColorStop(0, '#f0fcff');
            light.addColorStop(.24, '#74dfffad');
            light.addColorStop(1, '#298bff00');
            ctx.globalAlpha = strength * .64;
            ctx.fillStyle = light;
            ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
          }
        }
        previous = { x, y };
      }
    }
    ctx.globalAlpha = 1;
    if (!button.hasAttribute('data-af-live')) button.setAttribute('data-af-live', '');
  }

  function stop() {
    cancelAnimationFrame(request);
    request = 0;
    button.removeAttribute('data-af-live');
    ctx.clearRect(0, 0, width, height);
  }
  function available() {
    return onscreen && button.isConnected && !document.hidden && !reduced.matches;
  }
  function frame(now) {
    request = 0;
    if (!available()) return stop();
    if (width && height && now - lastFrame >= 28) {
      draw(now);
      lastFrame = now;
    }
    request = requestAnimationFrame(frame);
  }
  function sync() {
    if (!available()) return stop();
    if (!request) request = requestAnimationFrame(frame);
  }

  const sizing = new ResizeObserver(resize);
  const visibility = new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    sync();
  }, { threshold: .12 });
  sizing.observe(button);
  visibility.observe(button);
  document.addEventListener('visibilitychange', sync, { signal });
  reduced.addEventListener('change', sync, { signal });
  window.addEventListener('receiz-learn:page', () => {
    if (!button.isConnected) controller.abort();
  }, { signal });
  signal.addEventListener('abort', () => {
    sizing.disconnect();
    visibility.disconnect();
    stop();
    canvas.remove();
    button.removeAttribute('data-af-ready');
  }, { once: true });

  return {
    signal,
    charge() { chargedAt = performance.now(); sync(); },
    setContact(next) { contact = next; },
  };
}

function mountReactiveContact(button, filaments, reduced) {
  let pointer, frame = 0, latest;
  const options = { passive: true, signal: filaments?.signal };

  function applyContact() {
    frame = 0;
    const box = button.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = Math.max(0, Math.min(1, (latest.clientX - box.left) / box.width));
    const y = Math.max(0, Math.min(1, (latest.clientY - box.top) / box.height));
    const horizontal = x * 2 - 1;
    const vertical = y * 2 - 1;
    const pressure = Math.max(.72, Math.min(1, latest.pressure * 1.28));
    filaments?.setContact({ x, y, pressure });
    button.style.setProperty('--af-contact-pose',
      `perspective(650px) translate3d(${horizontal * 4}px, ${vertical * 4}px, 5px) rotateX(${-vertical * 6}deg) rotateY(${horizontal * 7}deg)`);
  }
  function release(event) {
    if (event.pointerId !== pointer) return;
    pointer = undefined;
    cancelAnimationFrame(frame);
    frame = 0;
    button.removeAttribute('data-af-contact');
    button.style.removeProperty('--af-contact-pose');
    filaments?.setContact(undefined);
  }

  // The button keeps its stationary hit area and native swipe behavior.
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || reduced.matches) return;
    pointer = event.pointerId;
    latest = event;
    button.setAttribute('data-af-contact', '');
    applyContact();
    filaments?.charge();
  }, options);
  button.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    latest = event;
    if (!frame) frame = requestAnimationFrame(applyContact);
  }, options);
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, release, options);
}

function mountChargedArtwork(button) {
  if (button.hasAttribute('data-af-ready')) return;
  const spark = button.querySelector('.af-spark');
  if (!spark) return;
  const paths = [...button.querySelectorAll('.af-energy path[pathLength]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const filaments = mountGlassFilaments(button, paths, reduced);
  if (button.hasAttribute('data-af-reactive')) mountReactiveContact(button, filaments, reduced);
  let feedback = [];

  button.addEventListener('click', event => {
    const rect = button.getBoundingClientRect();
    const channel = button.closest('[data-public-imagery], [data-af-channel-spark]') && paths[0];
    if (channel && rect.width && rect.height) {
      const {width, height} = channel.ownerSVGElement.viewBox.baseVal;
      const point = channel.getPointAtLength(channel.getTotalLength() / 2);
      const scale = Math.min(rect.width / width, rect.height / height);
      // The image, canvas and SVG use the same centered contain geometry.
      button.style.setProperty('--af-touch-x', `${50 + 100 * (point.x - width / 2) * scale / rect.width}%`);
      button.style.setProperty('--af-touch-y', `${50 + 100 * (point.y - height / 2) * scale / rect.height}%`);
    } else {
      // Keep feedback on the sculpture when someone taps its surrounding space.
      const x = event.detail && rect.width ? (event.clientX - rect.left) / rect.width : .5;
      const y = event.detail && rect.height ? (event.clientY - rect.top) / rect.height : .5;
      button.style.setProperty('--af-touch-x', `${100 * Math.max(.34, Math.min(.66, x))}%`);
      button.style.setProperty('--af-touch-y', `${100 * Math.max(.32, Math.min(.68, y))}%`);
    }

    feedback.forEach(animation => animation.cancel());
    feedback = [spark.animate(
      reduced.matches ? [{opacity:.55},{opacity:.55}] : [{opacity:.86},{opacity:0}],
      {duration:reduced.matches ? 240 : 660, easing:'ease-out'},
    )];
    filaments?.charge();
    if (reduced.matches || filaments) return;
    for (const [index, path] of paths.entries()) {
      feedback.push(path.animate([
        {strokeDasharray:'16 84',strokeDashoffset:95,opacity:.35},
        {strokeDasharray:'16 84',opacity:1,offset:.22},
        {strokeDasharray:'12 88',strokeDashoffset:-5,opacity:0},
      ], {duration:760, delay:(index%4)*34, easing:'ease-out'}));
    }
  }, { signal: filaments?.signal });
  button.dataset.afReady = '';
}

export function init() {
  document.querySelectorAll('[data-af-charge]').forEach(mountChargedArtwork);
}
