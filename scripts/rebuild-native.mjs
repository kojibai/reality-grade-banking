import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, copyFile, cp, symlink, rm, realpath, lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { build, version } from 'esbuild';
import { verifySdkOutputInventory } from './sdk-output-inventory.mjs';

const bank = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const refreshComposition = process.argv.includes('--refresh-composition');
assert.ok(!refreshComposition || process.argv.includes('--output'), 'Refreshing composition requires an explicit output directory.');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = JSON.parse(await readFile(resolve(bank, 'native/manifest.json'), 'utf8'));
assert.equal(version, manifest.esbuildVersion, 'Use the pinned esbuild from npm ci.');
const workspace = await mkdtemp(resolve(tmpdir(), 'bankeiz-native-'));
const source = resolve(workspace, 'receiz');
async function link(target, path) { await mkdir(dirname(path), { recursive: true }); await symlink(target, path, 'dir'); }
async function materialize(prefix, destination) {
  for (const entry of manifest.files.filter(entry => entry.path.startsWith(prefix + '/'))) {
    assert.ok(!entry.path.split('/').includes('..') && !entry.path.startsWith('/'));
    const bytes = await readFile(resolve(bank, 'native', entry.path));
    assert.equal(hash(bytes), entry.sha256, `Source differs: ${entry.path}`);
    const path = resolve(destination, entry.path.slice(prefix.length + 1));
    await mkdir(dirname(path), { recursive: true }); await writeFile(path, bytes, { mode: entry.mode ?? 0o644 });
  }
}
try {
  await materialize('receiz', source);
  for (const [placement, slug] of Object.entries(manifest.placements)) {
    const target = resolve(source, placement);
    await materialize(`npm/${slug}`, target);
    const name = JSON.parse(await readFile(resolve(target, 'package.json'), 'utf8')).name;
    await link(target, resolve(source, 'node_modules', name));
  }
  // Build tools and declarations come from the public lockfile; runtime modules
  // above come only from the included source package, never a Receiz checkout.
  for (const name of ['typescript', '@types', 'react', '@receiz/ai-skills']) {
    const path = resolve(source, 'node_modules', name);
    if (!await lstat(path).catch(() => null)) await link(resolve(bank, 'node_modules', name), path);
  }
  if (process.argv.includes('--sdk')) {
    const sdk = resolve(source, 'packages/receiz-sdk-release-check');
    await cp(resolve(source, 'packages/receiz-sdk'), sdk, { recursive: true });
    await verifySdkOutputInventory(resolve(bank, 'node_modules/@receiz/sdk'), manifest.sdkOutputs);
    execFileSync(process.execPath, [resolve(bank, 'node_modules/typescript/bin/tsc'), '-p', resolve(sdk, 'tsconfig.json')], { cwd: sdk, stdio: 'pipe' });
    execFileSync(process.execPath, [resolve(sdk, 'scripts/compact-registry-projections.mjs')], { cwd: sdk, stdio: 'pipe' });
    // Owner Twin is bundled separately from the upstream browser readers.
    // Keep these inputs isolated from the Bankeiz browser composition below.
    const twin = resolve(workspace, 'owner-twin');
    await materialize('sdk-release-baselines/v132', twin);
    await materialize('sdk-release-baselines/v132-owner-twin', twin);
    await link(resolve(bank, 'node_modules'), resolve(twin, 'node_modules'));
    await link(sdk, resolve(twin, 'packages/receiz-sdk'));
    await copyFile(resolve(source, 'tsconfig.json'), resolve(twin, 'tsconfig.json'));
    const builder = resolve(twin, 'scripts/build_owner_twin.mjs');
    // Receiz resolves esbuild via tsx. Use the same pinned compiler directly.
    const original = await readFile(builder, 'utf8');
    assert.ok(original.includes('createRequire(import.meta.resolve("tsx"))'));
    await writeFile(builder, original.replace('createRequire(import.meta.resolve("tsx"))', 'createRequire(import.meta.url)'));
    execFileSync(process.execPath, [builder], { cwd: twin, stdio: 'inherit' });
    await verifySdkOutputInventory(sdk,manifest.sdkOutputs);
    console.log(`SDK preferred source reproduces all ${manifest.sdkOutputs.length} qualified JavaScript files.`);
  }
  const common = { absWorkingDir: source, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, treeShaking: true, external: ['node:*'], write: false, metafile: true, legalComments: 'inline' };
  const notes = await build({ ...common, entryPoints: ['app/lib/wallet/bankNotes/browser.ts'], alias: { '@': source }, outfile: resolve(bank, 'public/native/offline-notes.v129.mjs'), banner: { js: '/*! Receiz Bank Offline Notes — composed from Receiz v129 native primitives. Generated; do not edit. */' } });
  const notesBytes = notes.outputFiles[0].contents;
  const notesManifestPath = resolve(bank, 'public/native/offline-notes.v129.manifest.json');
  const notesManifest = JSON.parse(await readFile(notesManifestPath, 'utf8'));
  if (!refreshComposition) assert.equal(hash(notesBytes), notesManifest.moduleSha256, 'Offline Note rebuild differs.');
  const inputList = await Promise.all(Object.keys(notes.metafile.inputs).sort().map(async path => ({ path: relative(source, resolve(source, path)), sha256: hash(await readFile(resolve(source, path))) })));
  if (refreshComposition) { manifest.notesInputs = inputList; await writeFile(resolve(bank, 'native/manifest.json'), JSON.stringify(manifest, null, 2) + '\n'); }
  else assert.deepEqual(inputList, manifest.notesInputs, 'Native input closure differs.');
  if (refreshComposition) await writeFile(notesManifestPath, JSON.stringify({ ...notesManifest, version: manifest.receizVersion, moduleSha256: hash(notesBytes), sourceTreeSha256: hash(JSON.stringify(inputList)), inputs: inputList.length, bytes: notesBytes.length, applicationPatches: manifest.applicationPatches ?? [] }, null, 2) + '\n');

  // Next normally supplies these public build-time defaults. This standalone
  // browser composition uses the included pinned roots, not a Node global or
  // the build machine's environment. Proof and publication rules stay native.
  const publicationBrowserDefines = {
    'process.env.PBI_ALLOWED_ORIGINS': '""',
    'process.env.NEXT_PUBLIC_RECEIZ_SIGNING_V4_ROOT_PUBLIC_KEYS_JSON': '""',
    'process.env.NEXT_PUBLIC_RECEIZ_SIGNING_V4_PUBLIC_KEYS_JSON': '""',
    'process.env.NEXT_PUBLIC_SW_VERSION': JSON.stringify(manifest.receizVersion),
    'process.env.NEXT_PUBLIC_RECEIZ_PROFILE_RUNTIME_ID': '""',
  };
  const publication = await build({ ...common, define: publicationBrowserDefines, entryPoints: ['app/lib/profile/showcase/connectedAssetPublication.client.ts'], alias: { '@': source }, outfile: resolve(bank, 'public/native/asset-publication.v129.mjs'), banner: { js: '/*! Receiz Bank Public Originals — exact v129 Showcase source admission, custody and public projection. Generated; do not edit. */' } });
  const publicationBytes = publication.outputFiles[0].contents;
  const publicationManifestPath = resolve(bank, 'public/native/asset-publication.v129.manifest.json');
  const publicationInputs = await Promise.all(Object.keys(publication.metafile.inputs).sort().map(async path => ({ path: relative(source, resolve(source, path)), sha256: hash(await readFile(resolve(source, path))) })));
  const publicationManifest = JSON.parse(await readFile(publicationManifestPath, 'utf8').catch(() => '{}'));
  if (refreshComposition) {
    manifest.assetPublicationInputs = publicationInputs;
    await writeFile(resolve(bank, 'native/manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    await writeFile(publicationManifestPath, JSON.stringify({ ...publicationManifest, schema: 'bankeiz.native-asset-publication.v129', receizVersion: manifest.receizVersion, entry: 'app/lib/profile/showcase/connectedAssetPublication.client.ts', browserDefines: publicationBrowserDefines, moduleSha256: hash(publicationBytes), sourceTreeSha256: hash(JSON.stringify(publicationInputs)), inputs: publicationInputs.length, bytes: publicationBytes.length, applicationPatches: manifest.applicationPatches ?? [] }, null, 2) + '\n');
  } else {
    assert.equal(hash(publicationBytes), publicationManifest.moduleSha256, 'Public Original composition rebuild differs.');
    assert.deepEqual(publicationInputs, manifest.assetPublicationInputs, 'Public Original input closure differs.');
  }

  const receiver = await build({ ...common, entryPoints: [resolve(bank, 'institution/receiver-verifier.entry.mjs')], alias: { 'receiz-native-connected-note': resolve(source, 'app/lib/wallet/bankNotes/connectedNote.ts'), 'receiz-native-connected-note-image': resolve(source, 'app/lib/wallet/bankNotes/connectedNoteImage.ts'), 'receiz-native-note-account-deposit': resolve(source, 'app/lib/wallet/bankNotes/accountDeposit.ts'), 'receiz-native-note-image': resolve(source, 'app/lib/wallet/bankNotes/noteImage.ts'), 'receiz-native-note-source': resolve(source, 'app/lib/wallet/bankNotes/fundedNote.ts'), 'receiz-native-note-credit': resolve(source, 'app/lib/wallet/bankNotes/credit.ts'), 'receiz-native-note-compression': resolve(source, 'app/lib/wallet/bankNotes/compression.ts'), '@': source }, outfile: resolve(bank, 'public/native/receiver-verifier.v129.mjs'), sourcemap: 'external', sourcesContent: true, banner: { js: '/*! Reality-Grade Banking — read-only v129 receiver verifier. No funding, signing, custody consumption or credit authority. Includes GPL-3.0 snarkjs/ffjavascript components: see /native/licenses/README.md and the adjacent complete source map. Distribution licensing review remains required. */' } });
  const receiverBytes = receiver.outputFiles.find(file => file.path.endsWith('.mjs')).contents;
  const receiverManifest = JSON.parse(await readFile(resolve(bank, 'public/native/receiver-verifier.v129.manifest.json'), 'utf8'));
  if (!refreshComposition) assert.equal(hash(receiverBytes), receiverManifest.moduleSha256, 'Receiver rebuild differs.');
  const map = JSON.parse(new TextDecoder().decode(receiver.outputFiles.find(file => file.path.endsWith('.map')).contents));
  if (refreshComposition) {
    receiverManifest.version = manifest.receizVersion;
    const canonicalSource = await realpath(source), canonicalBank = await realpath(bank);
    receiverManifest.inputs = map.sources.map((name, i) => {
      const absolute = resolve(bank, 'public/native', name);
      const path = absolute.startsWith(canonicalSource + '/') ? 'receiz/' + relative(canonicalSource, absolute) : absolute.startsWith(canonicalBank + '/') ? 'bank/' + relative(canonicalBank, absolute) : null;
      assert.ok(path, `Source map escaped included source: ${name} (${absolute}; source ${source})`);
      return { path, sha256: hash(map.sourcesContent[i]) };
    });
    receiverManifest.moduleSha256 = hash(receiverBytes);
    receiverManifest.bytes = receiverBytes.length;
    receiverManifest.sourceTreeSha256 = hash(JSON.stringify(receiverManifest.inputs));
  } else assert.deepEqual(map.sourcesContent.map(hash), receiverManifest.inputs.map(entry => entry.sha256), 'Receiver source-map inputs differ.');
  map.sources = receiverManifest.inputs.map(entry => entry.path); map.file = 'receiver-verifier.v129.mjs';
  if (refreshComposition) { receiverManifest.sourceMapSha256 = hash(JSON.stringify(map)); await writeFile(resolve(bank, 'public/native/receiver-verifier.v129.manifest.json'), JSON.stringify(receiverManifest, null, 2) + '\n'); }
  else assert.equal(hash(JSON.stringify(map)), receiverManifest.sourceMapSha256, 'Normalized receiver source map differs.');

  // Scope upstream generator inputs to the isolated SDK rebuild. Bankeiz's
  // existing browser adaptations above stay in the application composition.
  await materialize('sdk-release-baselines/v132', source);
  // v132 distributes the unchanged sealing core generated at the v131 revision.
  // Replay only its original inputs after the current SDK and app builds.
  await materialize('sdk-release-baselines/v131-seal', source);
  const { sdkKaiImports } = await import('../native/receiz/scripts/sdk_kai_imports.mjs');
  const core = await build({ ...common, plugins: [sdkKaiImports], alias: { '@/app/lib/kai/sealKai': './packages/receiz-sdk/src/offlineSealCapture.ts', '@': source }, entryPoints: ['app/lib/documentSeal/offlineSdkSource.ts'], supported: { 'template-literal': false }, external: ['snarkjs', 'hash-wasm', 'fflate', '@noble/hashes/*'], legalComments: 'none' });
  assert.equal('// Generated from the canonical app seal core by scripts/build_offline_sdk_runtime.mjs.\n' + core.outputFiles[0].text, await readFile(resolve(source, 'packages/receiz-sdk/src/offlineSealImplementation.js'), 'utf8'), 'Preferred SDK sealing source differs.');
  const worker = await build({ ...common, entryPoints: ['packages/receiz-sdk/src/offlineKaiProofNodeWorker.ts'], platform: 'node', external: ['snarkjs', 'hash-wasm', '@noble/hashes/*'], legalComments: 'none' });
  assert.equal('// Generated from the SDK live KaiSigil proof composition by scripts/build_offline_sdk_runtime.mjs.\n' + worker.outputFiles[0].text, await readFile(resolve(source, 'packages/receiz-sdk/offline-resources/kai-proof-worker.mjs'), 'utf8'), 'Preferred Kai worker source differs.');
  await materialize('receiz/packages/receiz-sdk/src', resolve(source, 'packages/receiz-sdk/src'));
  for (const name of ['sync_canonical_anchor_parser.mjs', 'sync_canonical_resource_parsers.mjs', 'sync_sigil_valuation_core.mjs', 'sync_account_financial_math.mjs']) execFileSync(process.execPath, [resolve(source, 'scripts', name), '--check', ...(name==='sync_account_financial_math.mjs'?['--esbuild-from',bank]:[])], { cwd: source, stdio: 'pipe' });
  execFileSync(process.execPath,[resolve(source,'scripts/sync_canonical_resource_parsers.mjs'),'--check','--output',resolve(bank,'native/vault/packages/receiz-sdk/src/verifier/canonicalImplementation.js')],{cwd:source,stdio:'pipe'});

  if (process.argv.includes('--output')) {
    const output = resolve(process.argv[process.argv.indexOf('--output') + 1]); await mkdir(output, { recursive: true });
    await writeFile(resolve(output, 'offline-notes.v129.mjs'), notesBytes); await writeFile(resolve(output, 'asset-publication.v129.mjs'), publicationBytes); await writeFile(resolve(output, 'receiver-verifier.v129.mjs'), receiverBytes); await writeFile(resolve(output, 'receiver-verifier.v129.mjs.map'), JSON.stringify(map));
  }
  console.log('Exact native modules, normalized source map, SDK sealing core, Kai worker and canonical generated seams rebuilt from included sources. No Receiz checkout or network used.');
} catch (error) {
  if (error.stdout) process.stderr.write(error.stdout);
  if (error.stderr) process.stderr.write(error.stderr);
  throw error;
} finally { await rm(workspace, { recursive: true, force: true }); }
