const financeLight = [
  'M500 155v354',
  'M217 277C240 222 715 205 780 279C825 352 234 361 217 277Z',
  'M205 491C175 392 535 24 753 49C931 68 652 408 401 500C305 543 228 546 205 491Z',
  'M222 119C266 53 642 208 649 315C652 349 468 302 325 228C232 180 201 151 222 119Z',
];
const financeDark = [
  'M503 150v358',
  'M242 172C303 103 723 265 788 335C877 480 419 397 268 275C225 240 215 208 242 172Z',
  'M314 528C225 445 338 197 460 78C567 -16 675 52 660 183C647 292 519 502 407 552C363 570 329 553 314 528Z',
];
const financeArcs = [
  'M501 334l-48-34-16 9-27-27-24 2-18-28-33-7-27-23',
  'M504 331l42-26 16 7 45-24 16 8 31-17 26 3 28-16 25 5',
  'M504 335l19 34-14 14 29 28-5 18 33 33 6 32',
];
const agentTraces = [
  'M219 390l133-7 74-29 73-5 66-24 128-28',
  'M379 406l66-38 54-19 57 3 168-2',
  'M446 321l53 28 43-54 82-4',
];
const guideTraces = ['M362 364q116 51 265-26', 'M385 322q103-57 230-7'];
const brokenCircuit = [
  'M479 336l10 4 5-9 8 9 7-7 5 5 8-2',
  'M479 336l10-5 9 4 7-7 7 8 10 0',
  'M490 339l5 9 8-2 6 7m-6-15 4-8 7-2 4-6',
];

const traces = paths => paths.map(path => `<path d="${path}" pathLength="100"/>`).join('');
const branches = paths => `<g class="af-branches">${paths.map(path => `<path d="${path}"/>`).join('')}</g>`;

export function chargedArtworkEnergy(scene) {
  const art = scene === 'finance'
    ? `<g class="af-light-rays">${traces(financeLight)}</g><g class="af-dark-rays">${traces(financeDark)}</g>${branches(financeArcs)}`
    : scene === 'not-found'
      ? traces(brokenCircuit.slice(0, 2)) + branches(brokenCircuit)
      : traces(scene === 'agent' ? agentTraces : guideTraces);
  return `<svg class="af-energy" viewBox="0 0 1000 667" fill="none" aria-hidden="true">${art}</svg>`;
}

export function chargedArtworkFeedback(scene) {
  return `${chargedArtworkEnergy(scene)}<span class="af-spark" aria-hidden="true"></span>`;
}
