const agentTraces = [
  'M219 390l133-7 74-29 73-5 66-24 128-28',
  'M379 406l66-38 54-19 57 3 168-2',
  'M446 321l53 28 43-54 82-4',
];
const guideTraces = ['M362 364q116 51 265-26', 'M385 322q103-57 230-7'];
const authoredTraces = {
  'client-management': [
    'M411 407C455 399 479 379 501 349S544 287 566 260S635 198 698 180',
    'M413 409C452 417 479 394 507 361S550 310 582 278',
    'M470 404Q510 405 528 436',
  ],
  'proof-transfer': [
    'M370 506C431 505 478 474 509 432S560 344 600 319S677 261 724 246',
    'M370 505C418 516 480 497 522 450S566 380 611 342',
  ],
  'twin-brain': [
    'M151 302C189 278 229 276 283 312',
    'M452 191C510 157 576 160 620 189S662 212 693 211',
    'M443 506C500 486 521 463 553 434S621 384 650 386C739 391 765 357 798 333Q821 313 847 322',
  ],
  'personalized-intelligence': [
    'M315 204C351 215 351 258 373 282S413 304 434 319',
    'M670 225C644 241 609 244 586 266S570 293 554 313',
    'M300 443C331 438 358 408 392 392Q411 384 431 378',
    'M669 457C648 445 644 422 622 407S582 388 567 381',
  ],
  'relationship-aware-intelligence': [
    'M310 244C393 207 451 255 493 291S573 336 616 347',
    'M764 167C791 205 760 238 722 248S687 298 666 320Q648 340 617 349',
    'M273 563C303 516 346 483 389 472S466 464 491 431Q539 370 618 350',
  ],
  'finance-brain': [
    'M301 269C300 234 315 217 351 215S391 198 399 176Q408 151 398 127',
    'M251 369C309 379 326 335 358 316S405 299 433 306Q466 300 501 283',
    'M506 366C538 390 551 432 560 462S587 500 624 514S693 522 721 550',
  ],
  'personalized-showcase': [
    'M144 478C214 458 253 450 299 449S405 429 459 413S552 390 591 367',
    'M591 367C645 329 654 305 676 268S723 223 756 192',
    'M674 269C694 224 680 216 674 193',
  ],
  'relationship-showcase': [
    'M159 167C193 161 205 172 193 193S174 225 206 239S263 223 302 235S352 282 319 303',
    'M406 294H464',
    'M536 294H576',
    'M736 348C747 319 769 308 792 299S826 257 799 248S741 249 721 231S718 203 741 203S791 214 804 188S824 161 852 167',
  ],
  'finance-showcase': [
    'M175 144C231 147 263 172 290 198S342 251 398 252S481 229 535 262',
    'M220 361C278 368 323 361 352 343S405 295 439 283S493 272 535 263',
    'M535 261Q550 241 582 231',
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
  const glass=authoredTraces[scene];
  const art=scene==='not-found'
    ? traces(brokenCircuit.slice(0,2))+branches(brokenCircuit)
    : traces(glass??(scene==='agent'?agentTraces:guideTraces));
  const height=scene==='proof-transfer'?875:scene.endsWith('-showcase')?525:667;
  return `<svg class="af-energy af-energy--filaments" viewBox="0 0 1000 ${height}" fill="none" aria-hidden="true">${art}</svg>`;
}

export function chargedArtworkFeedback(scene) {
  return `${chargedArtworkEnergy(scene)}<span class="af-spark" aria-hidden="true"></span>`;
}
