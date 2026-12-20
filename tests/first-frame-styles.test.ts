// @vitest-environment happy-dom
import {afterEach,expect,it} from 'vitest';
import {firstFrameStyles,openingStyles} from '../scripts/first-frame-styles.mjs';

afterEach(()=>{ document.head.innerHTML=''; document.body.innerHTML=''; });

const nav='<script id="receiz-navigation" type="application/json">{}</script>';
const root='<div id="public-explore-root"><main class="public-explorer asset-row">Original</main></div>';
const marker='<script id="public-market-seed" type="application/json">{"held":true}</script>';

it('paints the frozen entrance before the inert Bank sheets and installs the exact sheets before appearance',()=>{
  const sheets='<style data-bank-stylesheet="/one.css">.a{color:red}</style><style data-bank-stylesheet="/two.css">.a{color:blue}</style>';
  const head='<style id="bankeiz-appearance"></style><style id="bankeiz-opening-critical"></style>';
  const before='<html><head>'+sheets+head+'</head><body>'+root+nav+'</body></html>';
  const result=openingStyles(before);
  expect(result.indexOf(root)).toBeLessThan(result.indexOf(sheets));
  expect(result.indexOf(sheets)).toBeLessThan(result.indexOf(nav));
  document.head.innerHTML=head;
  document.body.innerHTML=result.split('<body>')[1].split('</body>')[0];
  const script=document.body.querySelector('script')!;
  const held=document.createElement('div');
  script.before(held);
  new Function('document',script.textContent!)({currentScript:script,getElementById:document.getElementById.bind(document)});
  expect(document.head.innerHTML).toBe(sheets+head);
  expect(held.isConnected).toBe(true);
  held.remove();
  expect(document.body.innerHTML).toBe(root+nav);
});

it('keeps every shared opening variant styled without scripts and restores the exact cascade before the held seed',()=>{
  const visible='.asset-row,.deposit-title{color:red}.ledger-badge{color:blue}.deposit-info:is(.open,.closed){opacity:1}@media(max-width:400px){.deposit-info{width:100%}}';
  const hidden='.deposit-only{color:green;content:"</script><img>"}'.repeat(600);
  const css=hidden+visible+hidden+'.asset-row{color:gold}';
  const head='<style data-public-page-style="explore">'+css+'</style>';
  const source='<html><head>'+head+'</head><body>'+root+marker+nav+'</body></html>';
  const result=firstFrameStyles(source,'/explore/',new Set(['ledger-badge']));
  expect(result.indexOf(root)).toBeLessThan(500);
  expect(result).toContain(visible);
  expect(result).toContain(root+'<script data-bank-style-tail type="application/json" id="bankeiz-later-rules">');
  expect(result).toContain('</script>'+marker+nav);
  expect(result).not.toContain('<img>');
  document.head.innerHTML=result.split('<head>')[1].split('</head>')[0];
  document.body.innerHTML=result.split('<body>')[1].split('</body>')[0];
  const script=document.body.querySelector('script[data-bank-style-tail] + script')!;
  const held=document.createElement('div');
  script.before(held);
  new Function('document',script.textContent!)({currentScript:script,head:document.head,getElementById:document.getElementById.bind(document)});
  expect(document.head.firstElementChild!.textContent).toBe(css);
  expect(held.isConnected).toBe(true);
  held.remove();
  expect(document.body.innerHTML).toBe(root+marker+nav);
});

it('leaves small sheets and pages without a safe insertion point unchanged',()=>{
  const page='<head><style data-public-page-style="ledger">.obs-note{color:red}</style></head>'+root;
  expect(firstFrameStyles(page+nav,'/ledger/')).toBe(page+nav);
  const large=page.replace('.obs-note{color:red}', '.obs-note{color:red}'.repeat(2000));
  expect(firstFrameStyles(large,'/ledger/')).toBe(large);
});
