// @vitest-environment happy-dom
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,test} from 'vitest';
import {AppearanceSettings} from '../src/features/account/AppearanceSettings';
import {APP_APPEARANCE_KEY, installAppAppearance} from '../src/core/app-appearance.mjs';

test('Identity appearance follows System, remembers overrides, and clears them on a second tap',async()=>{
 const root=document.documentElement;
 const host=document.createElement('div');
 const view=createRoot(host);
 const meta=document.createElement('meta');
 meta.name='theme-color';
 document.head.append(meta);
 document.body.append(host);
 localStorage.removeItem(APP_APPEARANCE_KEY);
 installAppAppearance(window);
 try{
  await act(async()=>view.render(<AppearanceSettings/>));
  expect(host.textContent).toBe('');
  expect(host.querySelectorAll('button svg')).toHaveLength(2);
  expect(host.querySelector('[aria-pressed=true]')).toBeNull();
  expect(root.hasAttribute('data-bank-appearance')).toBe(false);
  const select=async(label:string)=>{
   const button=[...host.querySelectorAll('button')].find(button=>button.getAttribute("aria-label")===label)!;
   expect(button).toBeDefined();
   await act(async()=>button.click());
   expect(button.getAttribute('aria-pressed')).toBe('true');
  };
  await select('Dark');
  expect(root.dataset.bankAppearance).toBe('dark');
  expect(localStorage.getItem(APP_APPEARANCE_KEY)).toBe('dark');
  expect(meta.content).toBe('#081527');
  delete root.dataset.bankAppearance;
  installAppAppearance(window);
  expect(root.dataset.bankAppearance).toBe('dark');
  await select('Light');
  expect(root.dataset.bankAppearance).toBe('light');
  await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label=Light]')!.click());
  expect(host.querySelector('[aria-pressed=true]')).toBeNull();
  expect(root.hasAttribute('data-bank-appearance')).toBe(false);
  expect(localStorage.getItem(APP_APPEARANCE_KEY)).toBeNull();
 }finally{
  await act(async()=>view.unmount());
  host.remove();
  meta.remove();
  localStorage.removeItem(APP_APPEARANCE_KEY);
  window.dispatchEvent(new StorageEvent('storage',{key:APP_APPEARANCE_KEY}));
 }
});

test('every bank color used by public and app styles resolves in the shared dark theme',()=>{
 const theme=readFileSync('src/styles/appearance.css','utf8').split('@media print')[0];
 const defined=new Set(Array.from(theme.matchAll(/(--bank-[\w-]+)\s*:/g),match=>match[1]));
 const missing=new Set<string>();
 for(const root of ['src','public']){
  for(const file of readdirSync(root,{recursive:true,encoding:'utf8'})){
   if(!file.endsWith('.css'))continue;
   const css=readFileSync(join(root,file),'utf8');
   for(const [,name] of css.matchAll(/var\(\s*(--bank-[\w-]+)\s*,\s*(?:#|white\b|black\b|transparent\b|rgba?\(|hsla?\()/gi)){
    if(!defined.has(name))missing.add(file+' uses '+name);
   }
  }
 }
 expect([...missing]).toEqual([]);
});
