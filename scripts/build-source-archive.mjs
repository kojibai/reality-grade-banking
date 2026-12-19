import { mkdir, writeFile, rename, rm, mkdtemp } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { createGzip } from 'node:zlib';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { execFileSync } from 'node:child_process';
import { readReceizRelease } from './receiz-release.mjs';
import { sourceFileEntries, hash } from './source-files.mjs';

execFileSync(process.execPath, ['scripts/check-native-source.mjs'], { stdio: 'inherit' });
const release = await readReceizRelease();
function* tarEntry(entry) {
  const path = `reality-grade-banking/${entry.path}`;
  const header = Buffer.alloc(512);
  let name = path, prefix = '';
  if (Buffer.byteLength(name) > 100) {
    const split = [...path.matchAll(/\//g)].map(match => match.index).reverse().find(position => Buffer.byteLength(path.slice(0, position)) <= 155 && Buffer.byteLength(path.slice(position + 1)) <= 100);
    if (split === undefined) throw Error(`USTAR path too long: ${path}`);
    prefix = path.slice(0, split); name = path.slice(split + 1);
  }
  if (Buffer.byteLength(name) > 100 || Buffer.byteLength(prefix) > 155) throw Error(`USTAR path too long: ${path}`);
  const number = (value, offset, length) => header.write(value.toString(8).padStart(length - 1, '0') + '\0', offset, length, 'ascii');
  header.write(name, 0, 100, 'utf8'); number(entry.mode ?? 0o644, 100, 8); number(0, 108, 8); number(0, 116, 8);
  number(entry.bytes.length, 124, 12); number(0, 136, 12); header.fill(32, 148, 156); header[156] = 48;
  header.write('ustar\0', 257, 6, 'ascii'); header.write('00', 263, 2, 'ascii'); header.write(prefix, 345, 155, 'utf8');
  header.write([...header].reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
  yield header;
  yield entry.bytes;
  const padding = (512 - entry.bytes.length % 512) % 512;
  if (padding) yield Buffer.alloc(padding);
}

const files = [], schema = 'bankeiz.source-archive.v1';
let sourceTreeSha256;
async function* tar() {
  for await (const entry of sourceFileEntries()) {
    const {path, bytes, sha256, mode} = entry;
    files.push({path, sha256, bytes: bytes.length, mode});
    yield* tarEntry(entry);
  }
  sourceTreeSha256 = hash(JSON.stringify(files));
  const inventory = {schema, sourceTreeSha256, files};
  yield* tarEntry({path:'SOURCE-ARCHIVE.json', bytes:Buffer.from(JSON.stringify(inventory, null, 2) + '\n')});
  yield Buffer.alloc(1024);
}

await mkdir('dist/source', {recursive:true});
const work = await mkdtemp('dist/source/.packing-');
const digest = createHash('sha256');
let bytes = 0;
try {
  await pipeline(tar(), createGzip({level:9, chunkSize:128*1024}), async function* measure(stream) {
    for await (const chunk of stream) {
      digest.update(chunk);
      bytes += chunk.length;
      yield chunk;
    }
  }, createWriteStream(work+'/archive.tgz'));
  const url = '/source/reality-grade-banking-'+sourceTreeSha256.slice(0, 20)+'.tgz';
  await rename(work+'/archive.tgz', 'dist'+url);
  const index = {schema, url, sha256:digest.digest('hex'), sourceTreeSha256, bytes, files:files.length, nativeVersion:release.version};
  await writeFile('dist/source/index.json', JSON.stringify(index, null, 2) + '\n');
} finally {
  await rm(work, {recursive:true, force:true});
}
console.log('Published content-addressed source archive: '+files.length+' files, '+(bytes / 1024 / 1024).toFixed(1)+' MiB compressed. Loaded only on download.');
