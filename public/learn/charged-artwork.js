function mountChargedArtwork(button) {
  if (button.hasAttribute('data-af-ready')) return;
  const spark = button.querySelector('.af-spark');
  if (!spark) return;
  const paths = [...button.querySelectorAll('.af-energy path[pathLength]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let feedback = [];

  button.addEventListener('click', event => {
    const rect = button.getBoundingClientRect();
    // Keep feedback on the sculpture even when its surrounding space is clicked.
    const x = event.detail && rect.width ? (event.clientX - rect.left) / rect.width : .5;
    const y = event.detail && rect.height ? (event.clientY - rect.top) / rect.height : .5;
    button.style.setProperty('--af-touch-x', `${100 * Math.max(.34, Math.min(.66, x))}%`);
    button.style.setProperty('--af-touch-y', `${100 * Math.max(.32, Math.min(.68, y))}%`);

    feedback.forEach(animation => animation.cancel());
    feedback = [spark.animate(
      reduced.matches ? [{opacity:.55},{opacity:.55}] : [{opacity:.86},{opacity:0}],
      {duration:reduced.matches ? 240 : 660, easing:'ease-out'},
    )];
    if (reduced.matches) return;
    for (const [index, path] of paths.entries()) {
      feedback.push(path.animate([
        {strokeDasharray:'16 84',strokeDashoffset:95,opacity:.35},
        {strokeDasharray:'16 84',opacity:1,offset:.22},
        {strokeDasharray:'12 88',strokeDashoffset:-5,opacity:0},
      ], {duration:760, delay:(index%4)*34, easing:'ease-out'}));
    }
  });
  button.dataset.afReady = '';
}

export function init() {
  document.querySelectorAll('[data-af-charge]').forEach(mountChargedArtwork);
}
