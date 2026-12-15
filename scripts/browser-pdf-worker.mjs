import {readFile} from 'node:fs/promises';

// Match the installed application's ?url import when bundling browser fixtures with esbuild.
export const browserPdfWorker={name:'pdf-worker-url',setup(builder){
   builder.onLoad({filter:/pdf\.worker\.min\.mjs$/},async args=>args.suffix==='?url'?{contents:await readFile(args.path),loader:'dataurl'}:undefined);
  }};
