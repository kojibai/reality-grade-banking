import {build} from 'esbuild';
import {resolve} from 'node:path';
import {access,readFile,mkdir,readdir,unlink} from 'node:fs/promises';
await (await import('./build-profile-share-history.mjs')).buildProfileShareHistory();
const outdir='server/profile-runtime';await mkdir(outdir,{recursive:true});
for(const name of await readdir(outdir))if(name.endsWith('.mjs'))await unlink(`${outdir}/${name}`);
// Feed opens only after user intent; profile first paint carries its icon, not
// the browser-only feed, payments or decoder runtime.
const entryPoints=['server/counter-shop-document.tsx','server/receipt-document.tsx','server/profile-document.tsx','server/public-market-document.tsx','server/public-page-preparation.ts','server/profile-share-art.ts','server/prepared-asset-document.ts'];try{await access('server/prepared-dependent-documents.tsx');entryPoints.push('server/prepared-dependent-documents.tsx');}catch{}
// Import only the icons each server renderer uses. The CommonJS barrel
// copies its full namespace at every import site on a cold worker.
const {metafile}=await build({
  alias:{'lucide-react':'lucide-react/dist/esm/lucide-react.js'},
  metafile:true,
  entryPoints,outdir,entryNames:'[name]',chunkNames:'[name]-[hash]',outExtension:{'.js':'.mjs'},bundle:true,splitting:true,external:['@resvg/resvg-js','sharp'],format:'esm',platform:'node',target:'node24',define:{'process.env.NODE_ENV':'"production"'},banner:{js:"import {createRequire as profileCreateRequire} from 'node:module'; const require=profileCreateRequire(import.meta.url);"},loader:{'.css':'empty','.ttf':'dataurl'},plugins:[{name:'browser-only-profile-panels',setup(build){
    // Page rasterization runs only in the interactive creation studio.
    build.onResolve({filter:/\/pdf-reading-copy$/},args=>({path:args.path,namespace:'browser-pdf-creation'}));
    build.onLoad({filter:/.*/,namespace:'browser-pdf-creation'},()=>({contents:'export function preparePdfReadingCopy(){throw Error("PDF_CREATION_REQUIRES_BROWSER");}',loader:'js'}));
    build.onResolve({filter:/\?raw$/},args=>({path:resolve(args.resolveDir,args.path.replace(/\?raw$/,'')),namespace:'public-source-text'}));build.onLoad({filter:/.*/,namespace:'public-source-text'},async args=>({contents:await readFile(args.path,'utf8'),loader:'text'}));build.onResolve({filter:/(?:^|\/)MarketFeedPopover$/},args=>({path:args.path,namespace:'browser-feed-placeholder'}));build.onLoad({filter:/.*/,namespace:'browser-feed-placeholder'},()=>({contents:'export function MarketFeedPopover(){return null;}',loader:'js'}));build.onResolve({filter:/(?:^|\/)ProofPdfReader$/},args=>({path:args.path,namespace:'browser-pdf-placeholder'}));build.onLoad({filter:/.*/,namespace:'browser-pdf-placeholder'},()=>({contents:'export default function BrowserPdfReader(){return null;}',loader:'js'}));}}],jsx:'automatic',logLevel:'warning'});
if(Object.keys(metafile.inputs).some(path=>path.endsWith('/lucide-react/dist/cjs/lucide-react.js')))throw Error('PROFILE_RENDERER_FULL_ICON_NAMESPACE');
console.log('Built the shared profile components for settled document first paint.');
