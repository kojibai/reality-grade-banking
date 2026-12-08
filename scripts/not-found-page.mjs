import {readFile} from 'node:fs/promises';
import {withAppAppearance} from './app-appearance.mjs';
import {learnHeader} from './learn-template.mjs';
import {siteFooterHtml} from './site-footer.mjs';
import {chargedArtworkEnergy} from './charged-artwork.mjs';

export async function renderNotFoundPage(learnCss,footerAppearanceCss,chargedArtworkCss){
 const styles=await readFile(new URL('../src/styles/not-found.css',import.meta.url),'utf8');
 return withAppAppearance(`<!doctype html><html lang="en" class="learn-surface not-found-surface">
 <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta name="theme-color" content="#fcfbf8"><meta name="robots" content="noindex,follow">
 <title>Page not found | Bankeiz</title><link rel="icon" href="/icon.svg">
 <style>${learnCss}${footerAppearanceCss}${chargedArtworkCss}${styles}</style></head>
 <body data-bank-surface="learn"><div id="public-learn-root">${learnHeader()}
 <main id="main" class="learn-shell not-found">
  <div class="not-found-copy">
   <p class="not-found-code">404</p>
   <h1>We couldn’t find that page.</h1>
   <p class="not-found-message">The address may have changed. Head back to the bank or find what you need in the guides.</p>
   <nav class="not-found-actions" aria-label="Where to go next">
    <a class="learn-button button-cobalt" href="/">Back to Bankeiz</a>
    <a class="text-action" href="/learn/guides/">Browse guides <span aria-hidden="true">↗</span></a>
   </nav>
  </div>
  <div class="not-found-glass" aria-hidden="true">
   <img class="af-crystal-image" src="/learn/not-found-crystal.webp" width="1200" height="800" alt="" decoding="async">
   ${chargedArtworkEnergy('not-found')}
  </div>
 </main>${siteFooterHtml('/404.html',{learningControls:true})}</div></body></html>`);
}
