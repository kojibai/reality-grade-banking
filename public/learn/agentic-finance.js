import { init as initCooperativePage } from './cooperatives.js';
import { mountConversation } from './cooperative-twin.js';
import { init as initProductWalkthrough } from './product-walkthrough.js';

const mounted = new WeakSet();
function mountGlass(button) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const spark = button.querySelector('.af-spark');
  const paths = [...button.querySelectorAll('.af-energy path')];
  let pulses = [];
  function point(event) {
    const rect = button.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    return { x, y };
  }
  button.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduced.matches) return;
    const { x, y } = point(event);
    button.style.setProperty('--af-tilt-x', `${(x - .5) * 9}deg`);
    button.style.setProperty('--af-tilt-y', `${(.5 - y) * 9}deg`);
  });
  button.addEventListener('pointerleave', () => {
    button.style.removeProperty('--af-tilt-x');
    button.style.removeProperty('--af-tilt-y');
  });
  button.addEventListener('click', event => {
    const { x, y } = event.detail ? point(event) : {x:.5, y:.5};
    button.style.setProperty('--af-touch-x', `${x * 100}%`);
    button.style.setProperty('--af-touch-y', `${y * 100}%`);
    pulses.forEach(pulse => pulse.cancel());
    pulses = [spark.animate(reduced.matches ? [{opacity:.6},{opacity:.6}] : [{opacity:.9},{opacity:0}], {duration:reduced.matches ? 450 : 800})];
    if (reduced.matches) return;
    for (const [index, path] of paths.entries()) {
      pulses.push(path.animate([
        {strokeDasharray:'15 85',strokeDashoffset:100,strokeWidth:4,opacity:0},
        {strokeDasharray:'15 85',strokeWidth:4,opacity:1,offset:.17},
        {strokeDasharray:'15 85',strokeWidth:3,opacity:1,offset:.7},
        {strokeDasharray:'15 85',strokeDashoffset:-100,strokeWidth:2,opacity:0},
      ], {duration:1100, delay:(index%4)*65, easing:'cubic-bezier(.19,.65,.32,1)'}));
    }
  });
}

export function init() {
  const root = document.querySelector('[data-agentic-surface]');
  if (!root || mounted.has(root)) return;
  mounted.add(root);
  mountGlass(root.querySelector('[data-af-charge]'));
  if (root.hasAttribute('data-coop')) initCooperativePage();
  else {
    initProductWalkthrough();
    root.querySelectorAll('[data-coop-twin]').forEach(mountConversation);
  }
}
