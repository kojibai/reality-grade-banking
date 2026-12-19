import {expect,it} from 'vitest';
import {readFile} from 'node:fs/promises';
import {sourceInventory} from '../scripts/source-files.mjs';
it('distributes the complete hosted checkout document and maps production links ahead of profiles',async()=>{
 const inventory=await sourceInventory();
 const checkout=inventory.filter(entry=>entry.path==='pay/checkout.html');
 expect(checkout).toHaveLength(1);
 const document=await readFile(checkout[0].path,'utf8');
 expect(document).toContain('data-checkout-root');
 expect(document).toContain('src="/src/checkout/main.tsx"');
 expect(inventory.some(entry=>entry.path==='src/checkout/main.tsx')).toBe(true);
 const config=JSON.parse(await readFile('vercel.json','utf8')),routes=config.rewrites,profile=routes.findIndex((row:{source:string})=>row.source.startsWith('/u/'));
 for(const source of ['/pay','/pay/','/pay/:username','/pay/:username/']){const index=routes.findIndex((row:{source:string})=>row.source===source);expect(index).toBeGreaterThanOrEqual(0);expect(index).toBeLessThan(profile);expect(routes[index].destination).toBe(source.includes(':username')?'/pay/checkout.html':'/pay/index.html');}
});
