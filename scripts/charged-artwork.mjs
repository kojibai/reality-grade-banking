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
const twinGlassTraces = {
  'twin-brain': [
    'M151 302C189 278 229 276 283 312',
    'M452 191C510 157 576 160 620 189S662 212 693 211',
    'M443 506C500 486 521 463 553 434S621 384 650 386C739 391 765 357 798 333Q821 313 847 322',
  ],
  'personalized-intelligence': [
    'M160 524Q247 481 312 440T414 396',
    'M600 340Q704 283 752 238T860 153',
  ],
  'relationship-aware-intelligence': [
    'M186 274Q252 303 334 352',
    'M561 85Q541 149 509 215',
    'M593 439Q710 506 850 548',
  ],
  'personalized-showcase': [
    'M136 347Q220 287 420 350',
    'M578 341C665 334 733 254 804 264Q831 260 860 270',
  ],
  'relationship-showcase': [
    'M218 195Q260 220 294 268',
    'M379 185Q428 82 535 145',
    'M603 345Q703 338 755 294',
  ],
  'finance-showcase': [
    'M205 190C236 125 311 138 362 153',
    'M672 108C768 77 850 89 798 160',
    'M236 397C316 444 441 389 519 358',
  ],
};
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
      : traces(scene === 'agent' ? agentTraces : twinGlassTraces[scene] ?? guideTraces);
  const height = scene.endsWith('-showcase') ? 525 : 667;
  return `<svg class="af-energy" viewBox="0 0 1000 ${height}" fill="none" aria-hidden="true">${art}</svg>`;
}

export function chargedArtworkFeedback(scene) {
  return `${chargedArtworkEnergy(scene)}<span class="af-spark" aria-hidden="true"></span>`;
}
