import {build} from 'esbuild';
/** Match the shipped inline font and image import contract using the actual local bytes. */
export function buildBrowserFixture(options){
 return build({...options,loader:{'.ttf':'dataurl','.svg':'dataurl','.webp':'dataurl',...options.loader}});
}
