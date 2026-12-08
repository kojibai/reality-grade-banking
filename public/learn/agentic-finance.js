import { mountChargedArtwork } from './charged-artwork.js';
import { init as initCooperativePage } from './cooperatives.js';
import { mountConversation } from './cooperative-twin.js';
import { init as initProductWalkthrough } from './product-walkthrough.js';

const mounted = new WeakSet();
export function init() {
  const root = document.querySelector('[data-agentic-surface]');
  if (!root || mounted.has(root)) return;
  mounted.add(root);
  mountChargedArtwork(root.querySelector('[data-af-charge]'));
  if (root.hasAttribute('data-coop')) initCooperativePage();
  else {
    initProductWalkthrough();
    root.querySelectorAll('[data-coop-twin]').forEach(mountConversation);
  }
}
