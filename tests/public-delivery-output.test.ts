import{it,expect}from'vitest';import{mkdtemp,mkdir,writeFile,readFile,access,rm}from'node:fs/promises';import{tmpdir}from'node:os';import{join}from'node:path';import{readFileSync}from'node:fs';
it('stages byte-identical immutable documents outside canonical prepared routes without changing private build templates',async()=>{
 const root=await mkdtemp(join(tmpdir(),'bank-delivery-')),source=join(root,'dist'),output=join(root,'dist-public');
 try{for(const[path,body]of Object.entries({'index.html':'<html>Exact bank</html>','explore/index.html':'<html>Historical explore</html>','explore/images/index.html':'<html>Historical images</html>','explore/currencies/index.html':'<html>Held currencies</html>','ledger/index.html':'<html>Historical Ledger</html>','ledger/proofs/index.html':'<html>Settled Proofs</html>','analytics/index.html':'<html>Saved Analytics</html>','feed/index.html':'<html>Historical Feed</html>','discover/index.html':'<html>Historical Discover</html>','assets/app.js':'unchanged app','learn/index.html':'unchanged guide'})){await mkdir(join(source,path,'..'),{recursive:true});await writeFile(join(source,path),body);}
 await writeFile(join(source,'404.html'),'<html>Bankeiz page not found</html>');
 const module=await import('../scripts/build-public-delivery-output.mjs');await module.buildPublicDeliveryOutput({source,output});
 expect(await readFile(join(output,'404.html'),'utf8')).toBe('<html>Bankeiz page not found</html>');
 for(const path of['index.html','explore/index.html','explore/images/index.html','explore/currencies/index.html','ledger/index.html','ledger/proofs/index.html','analytics/index.html','feed/index.html','discover/index.html']){await expect(access(join(output,path))).rejects.toThrow();const name=path==='index.html'?'bank/index.html':path;expect(await readFile(join(output,'__bank_static_entry',name),'utf8')).toBe(await readFile(join(source,path),'utf8'));}
 expect(await readFile(join(output,'assets/app.js'),'utf8')).toBe('unchanged app');expect(await readFile(join(output,'learn/index.html'),'utf8')).toBe('unchanged guide');
 await writeFile(join(source,'assets/app.js'),'next build');expect(await readFile(join(output,'assets/app.js'),'utf8')).toBe('unchanged app');await writeFile(join(output,'learn/index.html'),'delivery edit');expect(await readFile(join(source,'learn/index.html'),'utf8')).toBe('unchanged guide');
 }finally{await rm(root,{recursive:true,force:true});}
});
it('opens Bank and public views from their existing static documents without a prepared-page gate',()=>{
 const v=JSON.parse(readFileSync('vercel.json','utf8')),route=(source:string)=>v.rewrites.find((r:{source:string})=>r.source===source)?.destination;
 expect(v.outputDirectory).toBe('dist-public');expect(route('/')).toBe('/__bank_static_entry/bank/index.html');expect(route('/analytics/')).toBe('/__bank_static_entry/analytics/index.html');expect(route('/explore/')).toBe('/__bank_static_entry/explore/index.html');expect(route('/index.html')).toBe('/__bank_static_entry/bank/index.html');expect(route('/explore/index.html')).toBe('/__bank_static_entry/explore/index.html');expect(route('/receive/')).toBe('/__bank_static_entry/bank/index.html');expect(route('/auth/receiz/callback')).toBe('/__bank_static_entry/bank/index.html');expect(v.functions['api/explore.ts'].includeFiles).toContain('dist/index.html');
});
it('keeps function packaging globs within the Vercel schema length limit',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 for(const [name,entry]of Object.entries(config.functions) as Array<[string,Record<string,unknown>]>)for(const key of ['includeFiles','excludeFiles'])if(entry[key]!==undefined){expect(typeof entry[key],name+'.'+key).toBe('string');expect((entry[key] as string).length,name+'.'+key).toBeLessThanOrEqual(256);}
});
it('retains public entry and data packaging while keeping profile-only HTML out of Explore',async()=>{
 const {createRequire}=await import('node:module'),{braceExpand}=createRequire(import.meta.url)('minimatch'),config=JSON.parse(readFileSync('vercel.json','utf8'));
 expect(braceExpand(config.functions['api/explore.ts'].includeFiles).sort()).toEqual(['dist/index.html','dist/explore/**','dist/market-cap/index.html','dist/analytics/index.html','dist/ledger/**','dist/feed/index.html','dist/discover/index.html','server/profile-runtime/*','server/profile-runtime/share-history/**','public/receiz-public-market.json','public/receiz-public-capitalization.json','public/receiz-public-ledger.json.gz.bin','public/receiz-public-share-chart-history.json','public/receiz-public-sports.json'].sort());
 expect(config.functions['api/explore.ts'].excludeFiles).toBe('server/profile-runtime/profile-pages/**');expect(config.functions['api/profile.ts'].includeFiles).toContain('server/profile-runtime/**');
});

it('serves both canonical Discover links from the existing static alias without a Source gate',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 for(const path of ['/discover','/discover/'])expect(config.rewrites.find((route:{source:string})=>route.source===path).destination).toBe('/__bank_static_entry/discover/index.html');
 expect(config.functions['api/explore.ts'].includeFiles).toContain('discover');
});

it('serves the Currencies category and its saved entry through the Explorer route family',async()=>{
 const {assetCategories}=await import('../src/content/learning-pages.mjs'),{publicMarketPreparedPath}=await import('../src/receiz/prepared-public-page-path');
 expect(assetCategories.find(category=>category.slug==='currencies')?.path).toBe('/explore/currencies/');
 expect(publicMarketPreparedPath('explore/currencies')).toBe('explore/currencies');
 const v=JSON.parse(readFileSync('vercel.json','utf8'));
 for(const path of ['/explore/currencies','/explore/currencies/','/explore/currencies/index.html']){
  expect(v.rewrites.find((route:{source:string})=>route.source===path)?.destination).toBe('/__bank_static_entry/explore/currencies/index.html');
 }
});
