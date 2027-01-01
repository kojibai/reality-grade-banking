// Compile only for a host that explicitly opts into recovery. Keep this out
// of regular login bundles, service worker precaches and public SDK exports.
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

export async function buildAppIdentityRecovery(outfile) {
  const root=fileURLToPath(new URL('../',import.meta.url));
  await build({
    absWorkingDir:root, entryPoints:['src/receiz/app-identity-recovery.ts'],
    bundle:true, format:'esm', platform:'browser', target:'es2022', minify:true,
    inject:['scripts/recovery-buffer.mjs'],
    define:{'process.env.NODE_ENV':'"production"','process.env.RECEIZ_SUBJECT_IDENTITY_PATH':'undefined'},
    outfile,
  });
}
