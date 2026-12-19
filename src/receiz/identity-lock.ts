import { loadReceiz } from './client';
export function identityNeedsPhrase(key: { crypto?: { privateKeyPkcs8B64u?: string | null; privateKeyPkcs8CiphertextB64u?: string } }): boolean {
  return !key.crypto?.privateKeyPkcs8B64u && Boolean(key.crypto?.privateKeyPkcs8CiphertextB64u);
}
// The picker inspects an immutable File before import. Hand the exact bytes
// to that import once, without retaining them while a phrase is requested.
// Neither the decoded key nor an admission verdict is cached.
const inspected=new WeakMap<File,WeakRef<ArrayBuffer>>();
export async function readIdentityFileOnce(file:File){
 const buffer=inspected.get(file)?.deref();
 inspected.delete(file);
 return new Uint8Array(buffer??await file.arrayBuffer());
}
export async function inspectIdentityLock(file: File): Promise<{ needsPhrase: boolean }> {
  if (file.size > 32 * 1024 * 1024) throw new Error('Identity Record exceeds the supported device capacity.');
  const [sdk,buffer]=await Promise.all([loadReceiz(),file.arrayBuffer()]);
  const key=await sdk.readReceizIdentityArtifact(new Uint8Array(buffer));
  if(typeof WeakRef==='function'&&buffer.byteLength)inspected.set(file,new WeakRef(buffer));
  return { needsPhrase: identityNeedsPhrase(key) };
}
