import {build} from 'esbuild';
import {copyFile, mkdir, readFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const source=resolve('scripts/coherent');
const out=resolve('public/coherent-v2');
await mkdir(out,{recursive:true});
// Build the same isolated client and worker as Receiz Mind. Expose the
// existing runtime release so closing Messages can give the GPU back.
await build({
 stdin:{contents:await readFile(source+'/coherent.js','utf8')+'\nexport {releaseRuntime};',resolveDir:source,sourcefile:'coherent.js'},
 alias:{'@receiz/local-ai':source+'/local-ai.js'},
 bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,
 supported:{'async-generator':false},external:['fs','path','perf_hooks','ws'],
 outfile:out+'/mind-coherent.js'
});
await copyFile(source+'/coherent-worker.js',out+'/mind-coherent-worker.js');
for(const name of ['NOTICE-Coherent.txt','LICENSE'])await copyFile(source+'/coherent-model/'+name,out+'/'+name);
