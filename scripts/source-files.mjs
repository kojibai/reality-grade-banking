import { readdir, lstat, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Deliberate release allowlist. Never archive a checkout, home directory,
// operator environment, installed dependencies or an arbitrary git status list.
const directories = ['src', 'server', 'api', 'scripts', 'tests', 'conformance', 'verify', 'receipt', 'ledger', 'explore', 'feed', 'discover', 'pay', 'invoice', 'book', 'booking', 'meet', 'vault', 'drive', 'vote', 'institution', 'branding', 'public', 'docs', 'docs-app', 'native', '.github'];
const files = ['AGENTS.md', 'package.json', 'package-lock.json', 'index.html', 'vite.config.ts', 'tsconfig.json', 'vercel.json', '.gitignore', '.gitattributes', 'README.md', 'CHANGELOG.md', 'LICENSE', 'NOTICE', 'LICENSING.md', 'LICENSE-PROPOSAL.md', 'SOURCE.md', 'THIRD_PARTY_NOTICES.md', 'TRADEMARKS.md', 'CONFORMANCE.md', 'CONTRIBUTING.md', 'GOVERNANCE.md', 'SECURITY.md', 'integrations/payments/package.json', 'integrations/payments/tsconfig.json', 'integrations/payments/build.mjs', 'integrations/payments/README.md', 'integrations/payments/LICENSE', 'integrations/payments/src/types.ts', 'integrations/payments/src/index.ts', 'integrations/payments/src/embedded.ts', 'integrations/payments/src/sqlite.ts', 'integrations/payments/src/webhook.ts', 'integrations/payments/example/server.mjs', 'integrations/payments/example/synthetic.mjs', 'integrations/payments/example/fulfillment.mjs', 'integrations/payments/example/fulfillment.d.mts', 'integrations/payments/example/store.html'];
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
// Share the exact allowlist and file checks with path-only distribution tests.
// Reading the entire archive is reserved for consumers of its bytes.
export async function sourceInventory() {
  const paths = [];
  async function visit(path) {
    // These outputs are rebuilt from the final legal navigation, which includes
    // the source-download URL. Including them would make the digest circular.
    if (path === 'server/profile-runtime/public-market-render-build.json'
      || path === 'server/asset-runtime/pages/shell.html'
      || path === 'server/profile-runtime/profile-pages/shell.txt') return;
    // Android's local Gradle outputs and machine settings are not release source.
    if (path.startsWith('native/android/') && /(?:^|\/)(?:\.gradle|build|local\.properties)$/.test(path)) return;
    const stat = await lstat(path);
    if (stat.isSymbolicLink()) throw Error(`Source archive rejects symlink: ${path}`);
    const name = path.split('/').at(-1);
    if (/^(?:\.env(?:\..*)?|\.git|\.aws|\.npmrc|id_rsa|id_ed25519)$/.test(name) && path !== '.env.example') throw Error(`Source archive rejects private/config path: ${path}`);
    if (/\.(?:pem|p12|pfx|key|jks|keystore)$/i.test(name)) throw Error(`Source archive rejects private-key container: ${path}`);
    if (stat.isDirectory()) {
      for (const entry of await readdir(path)) {
        if (entry === '.DS_Store' || path === 'docs-app' && ['dist','node_modules','.vercel'].includes(entry)) continue;
        await visit(`${path}/${entry}`);
      }
    } else if (stat.isFile()) paths.push({ path, mode: stat.mode & 0o111 ? 0o755 : 0o644 });
    else throw Error(`Source archive requires regular files: ${path}`);
  }
  for (const path of [...directories, ...files]) await visit(path);
  return paths.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}

// Preserve sorted order, but release each batch once its tar entries have
// drained. In particular, the film bytes never accumulate with all profiles.
export async function* sourceFileEntries() {
  const inventory=await sourceInventory();
  const batchSize=8;
  for(let i=0;i<inventory.length;i+=batchSize) {
    const batch=await Promise.all(inventory.slice(i,i+batchSize).map(async({path,mode})=>{
      const bytes=await readFile(path);
      return {path,bytes,sha256:hash(bytes),mode};
    }));
    yield* batch;
  }
}

export async function sourceFiles() {
  return Array.fromAsync(sourceFileEntries());
}
