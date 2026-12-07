import {fileURLToPath} from 'node:url';
import {expect,test} from 'vitest';
import {appAppearancePlugin,withAppAppearance,withBankStatusBarSurface} from '../scripts/app-appearance.mjs';

const document='<html><head></head><body data-bank-surface="public"><div id="root"></div></body></html>';

function expectSingleSurface(html:string){
 expect(html.match(/<div class="bank-status-bar-surface"/g)??[]).toHaveLength(1);
 expect(html).toContain('<body data-bank-surface="public"><div class="bank-status-bar-surface" aria-hidden="true"></div><div id="root"></div>');
 const style=html.match(/<style id="bankeiz-appearance">[^<]*(\.bank-status-bar-surface\{display:none\}[^<]*)<\/style>/)?.[1];
 expect(style?.match(/\.bank-status-bar-surface\{/g)??[]).toHaveLength(2);
 expect(style).toMatch(/@media\s*\(display-mode:\s*standalone\)\s*and\s*\(max-width:\s*719px\)\s*\{\s*@supports\s*\(-webkit-touch-callout:\s*none\)/);
}

test('the app entrances get a single first-frame, standalone-only status-bar surface',()=>{
 const transform=appAppearancePlugin().transformIndexHtml;
 if(typeof transform!=='function')throw new Error('App appearance HTML transform is missing');
 for(const path of ['index.html','explore/index.html','discover/index.html','feed/index.html','ledger/index.html']){
  const filename=fileURLToPath(new URL('../'+path,import.meta.url));
  const page=transform.call({} as ThisParameterType<typeof transform>,document,{filename,path:'/'+path});
  expect(typeof page).toBe('string');
  expectSingleSurface(String(page));
 }
});

test('static and reconstructed pages keep the same shell outside the replaceable root',()=>{
 const page=withAppAppearance(document);
 expectSingleSurface(page);
 expect(withBankStatusBarSurface(page)).toBe(page);
 const reconstructed=page.replace(/<div class="bank-status-bar-surface"[^>]*><\/div>/,'');
 expect(withBankStatusBarSurface(reconstructed)).toBe(page);
});
