import {build} from 'esbuild';
/** Match the shipped inline font and SVG import contract using the actual local bytes. */
export function buildBrowserFixture(options){
 return build({...options,loader:{'.ttf':'dataurl','.svg':'dataurl',...options.loader}});
}
