import {build} from 'esbuild';
import {copyFile, mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';

const source=resolve('scripts/coherent');
const out=resolve('public/coherent-v2');
await mkdir(out,{recursive:true});
// Keep the entire model library in the worker. The UI only sends text.
await build({
 entryPoints:[source+'/coherent-worker.js'],
 alias:{'@receiz/local-ai':source+'/local-ai.js'},
 bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,
 supported:{'async-generator':false},external:['fs','path','perf_hooks','ws'],
 outfile:out+'/twin-worker.js'
});
for(const name of ['NOTICE-Coherent.txt','LICENSE'])await copyFile(source+'/coherent-model/'+name,out+'/'+name);
