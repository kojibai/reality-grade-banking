const mountedArt = new WeakSet();
const illustrationEffects = `<svg viewBox="0 0 1000 667" preserveAspectRatio="none" fill="none" aria-hidden="true" class="af-energy">
 <path pathLength="100" d="M238 408C319 481 675 475 764 361"/><path pathLength="100" d="M275 381C345 256 647 208 735 299"/>
 <g class="af-branches"><path d="M502 333l45-20 15 7 38-20 14 7 34-15"/><path d="M502 333l-32 22-17-7-30 18-18-3-30 24"/></g>
 <path class="af-grab-bolt" stroke-linecap="round" stroke-linejoin="round"/>
</svg><span class="af-spark"></span>`;

export function mountChargedArtwork(button) {
  if (!button || mountedArt.has(button)) return;
  mountedArt.add(button);
  const frame=button.querySelector('.af-glass-frame');
  if (!frame.querySelector('.af-spark')) frame.insertAdjacentHTML('beforeend',illustrationEffects);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const spark = button.querySelector('.af-spark');
  const bolt = button.querySelector('.af-grab-bolt');
  const paths = [...button.querySelectorAll('.af-energy path[pathLength]')];
  let pulses = [];
  let drag;
  const clamp = (value, limit = 1) => Math.max(-limit, Math.min(limit, value));
  function point(x, y, rect = button.getBoundingClientRect()) {
    return { x: clamp((x - rect.left) / rect.width - .5,.5) + .5, y: clamp((y - rect.top) / rect.height - .5,.5) + .5 };
  }
  function tilt(x, y) {
    button.style.setProperty('--af-tilt-x', `${x}deg`);
    button.style.setProperty('--af-tilt-y', `${y}deg`);
  }
  function clearTilt() {
    button.style.removeProperty('--af-tilt-x');
    button.style.removeProperty('--af-tilt-y');
  }
  function aim(x, y) {
    button.style.setProperty('--af-touch-x', `${x * 100}%`);
    button.style.setProperty('--af-touch-y', `${y * 100}%`);
    const dx = x * 1000 - 502, dy = y * 667 - 333;
    const bend = Math.min(29, Math.hypot(dx, dy) * .16);
    bolt.setAttribute('d', `M502 333l${dx * .24} ${dy * .24 - bend} ${dx * .11} ${dy * .11 + bend * 1.7} ${dx * .18} ${dy * .18 - bend * 1.3} ${dx * .2} ${dy * .2 + bend} ${dx * .27} ${dy * .27 - bend * .4}`);
  }
  function pulse({x,y}) {
    aim(x,y);
    pulses.forEach(pulse => pulse.cancel());
    pulses = [spark.animate(reduced.matches ? [{opacity:.55},{opacity:.55}] : [{opacity:1},{opacity:0}], {duration:reduced.matches ? 450 : 850})];
    if (reduced.matches) return;
    pulses.push(bolt.animate([{opacity:.9},{opacity:.6,offset:.32},{opacity:0}],{duration:610}));
    for (const [index, path] of paths.entries()) {
      pulses.push(path.animate([
        {strokeDasharray:'19 81',strokeDashoffset:100,strokeWidth:5,opacity:0},
        {strokeDasharray:'19 81',strokeWidth:5,opacity:1,offset:.17},
        {strokeDasharray:'16 84',strokeWidth:3,opacity:1,offset:.7},
        {strokeDasharray:'15 85',strokeDashoffset:-100,strokeWidth:2,opacity:0},
      ], {duration:1100, delay:(index%4)*65, easing:'cubic-bezier(.19,.65,.32,1)'}));
    }
  }
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    const rect = button.getBoundingClientRect();
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, rect };
    button.setPointerCapture(event.pointerId);
    button.dataset.afGrabbed = '';
    pulse(point(event.clientX,event.clientY,rect));
  });
  button.addEventListener('pointermove', event => {
    if (drag?.id === event.pointerId) {
      const dx = clamp((event.clientX - drag.x) * .85, Math.min(105, drag.rect.width * .20));
      const dy = clamp((event.clientY - drag.y) * .85, Math.min(86, drag.rect.height * .23));
      button.style.setProperty('--af-drag-x', `${dx}px`);
      button.style.setProperty('--af-drag-y', `${dy}px`);
      if (!reduced.matches) tilt(dx * .17,-dy * .17);
      const {x,y} = point(event.clientX - dx,event.clientY - dy,drag.rect);
      aim(x,y);
    } else if (!drag && event.pointerType === 'mouse' && !reduced.matches) {
      const {x,y} = point(event.clientX,event.clientY);
      tilt((x - .5) * 11,(.5 - y) * 11);
    }
  });
  function release(event) {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    delete button.dataset.afGrabbed;
    button.style.removeProperty('--af-drag-x');
    button.style.removeProperty('--af-drag-y');
    clearTilt();
  }
  button.addEventListener('pointerup',release);
  button.addEventListener('pointercancel',release);
  button.addEventListener('lostpointercapture',release);
  button.addEventListener('pointerleave',() => { if (!drag) clearTilt(); });
  button.addEventListener('click',event => { if (!event.detail) pulse({x:.5,y:.5}); });
}

export function init() {
  document.querySelectorAll('[data-public-imagery] [data-af-charge]').forEach(mountChargedArtwork);
}
