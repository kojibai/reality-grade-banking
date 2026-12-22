import type { ReceizIdentityPublicBinding, ReceizPortableSealedArtifactV124 } from '@receiz/sdk';
import { loadReceiz } from './client';
import {openCanonicalProofFile} from './proof-capture';
import { BANK_APPLICATION_ID, isBankNativeApplicationId } from './config';
import { ACCOUNT_PROOF_EXPORT_AGE_PULSES, ACCOUNT_PROOF_MAX_BYTES, ACCOUNT_PROOF_WRITERS, ACCOUNT_PROOF_PATH } from './account-proof-policy';

import {inspectAccountStatement as inspectNativeAccountStatement,type AccountStatement} from './account-proof-statement';
export type {AccountStatement,AccountProofTransaction} from './account-proof-statement';
export interface VerifiedAccountProof { readonly statement: AccountStatement; readonly sourceDigest: string; readonly writer: string; }
const held = new WeakMap<VerifiedAccountProof, Uint8Array>();
const originals = new WeakMap<VerifiedAccountProof, {bytes:Uint8Array;filename:string;mimeType:string}>();
export function isVerifiedAccountProof(value: unknown): value is VerifiedAccountProof { return !!value && typeof value === 'object' && held.has(value as VerifiedAccountProof); }
/** Exact original custody for local historical restoration. Public export
 * freshness remains separately enforced by exportAccountProof. */
export function heldAccountProofBytes(proof:VerifiedAccountProof):Uint8Array {const bytes=held.get(proof);if(!bytes)throw Error('ACCOUNT_PROOF_VERIFIED_SOURCE_REQUIRED');return new Uint8Array(bytes);}
/** Standalone canonical Original, distinct from the compatible Bank backup wire.
 * Its exact bytes were opened by the existing verifier before custody issued. */
export function heldAccountProofOriginal(proof:VerifiedAccountProof):{bytes:Uint8Array;filename:string;mimeType:string}{const source=originals.get(proof);if(!source)fail('VERIFIED_SOURCE_REQUIRED');return{...source,bytes:new Uint8Array(source.bytes)};}
const digest = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/u.test(v);
const text = (v: unknown, limit = 512): v is string => typeof v === 'string' && v.length > 0 && v.length <= limit && !/[\x00-\x1f\x7f]/u.test(v);
function fail(code = 'INVALID'): never { throw Error(`ACCOUNT_PROOF_${code}`); }
function record(v: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length !== keys.length || !keys.every(key => Object.hasOwn(v, key))) fail('PRIVATE_OR_UNSUPPORTED_FIELDS');
  return v as Record<string, unknown>;
}

/** Public projection inspection only, beneath original v129 source admission. */
export function inspectAccountStatement(input:unknown):AccountStatement {const applicationId=(input as {applicationId?:unknown}|null)?.applicationId;if(!isBankNativeApplicationId(applicationId))fail('APPLICATION_MISMATCH');return inspectNativeAccountStatement(input,applicationId);}
function parseWire(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > ACCOUNT_PROOF_MAX_BYTES) fail('CAPACITY');
  let value: unknown; try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { fail(); }
  const wire = record(value, ['schema', 'sdkVersion', 'source']);
  if (wire.schema !== 'bankeiz.account-proof.v1' || wire.sdkVersion !== '129.0.0') fail('UNSUPPORTED');
  const s = record(wire.source, ['schema', 'exactBytesB64u', 'filename', 'mimeType', 'artifactSha256', 'payloadSha256']);
  if (s.schema !== 'receiz.sealed-artifact-bytes.v124' || !text(s.filename, 240) || /[/\\]/u.test(s.filename) || !text(s.mimeType, 160) || !digest(s.artifactSha256) || !digest(s.payloadSha256) || typeof s.exactBytesB64u !== 'string' || !/^[A-Za-z0-9_-]+$/u.test(s.exactBytesB64u) || s.exactBytesB64u.length > ACCOUNT_PROOF_MAX_BYTES) fail();
  return s as unknown as ReceizPortableSealedArtifactV124;
}
/** Actual v129 canonical native opening. No custom verifier, trust roots, owner,
 * cached balance, or verified:true field can be supplied by the source. */
export async function verifyAccountProof(file: File, expected?: Pick<ReceizIdentityPublicBinding, 'keyId' | 'artifactOwnerReceizId'>, purpose:'admission'|'retained'='admission'): Promise<VerifiedAccountProof> {
  if (!file.size || file.size > ACCOUNT_PROOF_MAX_BYTES) fail('CAPACITY');
  const bytes = new Uint8Array(await file.arrayBuffer()), sdk = await loadReceiz();
  let wrapper=false;
  try{wrapper=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))?.schema==='bankeiz.account-proof.v1';}catch{/* The canonical reader below must authenticate a non-wrapper file. */}
  let source:ReceizPortableSealedArtifactV124,exact:Uint8Array,wire:Uint8Array=bytes;
  let opened:Awaited<ReturnType<ReturnType<typeof sdk.createReceizClient>['artifacts']['verifyAndOpen']>>;
  if(wrapper){
    source=parseWire(bytes);exact=sdk.receizBase64UrlDecode(source.exactBytesB64u);
    if(sdk.receizBase64UrlEncode(exact)!==source.exactBytesB64u)fail();
    opened=await openCanonicalProofFile(new File([new Uint8Array(exact)],source.filename,{type:source.mimeType}));
  }else{
    // A downloaded canonical Original roundtrips without a second admission.
    // Naked statement JSON fails this same canonical open before projection.
    exact=bytes;opened=await openCanonicalProofFile(file);
    wire=new TextEncoder().encode(JSON.stringify({schema:'bankeiz.account-proof.v1',sdkVersion:'129.0.0',source:{schema:'receiz.sealed-artifact-bytes.v124',exactBytesB64u:sdk.receizBase64UrlEncode(exact),filename:opened.sealedArtifact.filename,mimeType:opened.sealedArtifact.mimeType,artifactSha256:opened.sealedArtifact.artifactSha256,payloadSha256:opened.verifiedPayload.sha256}}));
    source=parseWire(wire);
  }
  if (opened.sealedArtifact.kind !== 'receiz.native-record-seal' || opened.sealedArtifact.artifactSha256 !== source.artifactSha256 || opened.verifiedPayload.sha256 !== source.payloadSha256) fail('SOURCE_MISMATCH');
  const writer = opened.sealedArtifact.continuity.ownerReceizId;
  if (!writer) fail('WRITER_NOT_PINNED');
  let payload: unknown; try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(opened.verifiedPayload.bytes)); } catch { fail(); }
  const statement = inspectAccountStatement(payload);
  if(['bankeiz.public-account-statement.v2','bankeiz.public-account-statement.v3','bankeiz.public-account-statement.v4'].includes(statement.schema)){
    const {verifyBankNativeAccountStatementSignature}=await import('./account-proof-signature');
    if(writer!==statement.account.receizId || !await verifyBankNativeAccountStatementSignature(statement,statement.applicationId))fail('NATIVE_STATEMENT_UNVERIFIED');
  }else if(!ACCOUNT_PROOF_WRITERS.includes(writer))fail('WRITER_NOT_PINNED');
  if (await sdk.deriveReceizIdentityKeyIdFromPublicKeyRawB64u(statement.account.publicKeyRawB64u, statement.account.alg) !== statement.account.keyId) fail('IDENTITY_INVALID');
  if (await sdk.digestReceizCanonicalV122(statement.account) !== statement.checkpoint.identityBindingDigest) fail('IDENTITY_BINDING_MISMATCH');
  if (expected && (statement.account.keyId !== expected.keyId || statement.account.receizId !== expected.artifactOwnerReceizId)) fail('OWNER_MISMATCH');
  if (await sdk.digestReceizCanonicalV122(statement.transactions) !== statement.checkpoint.historyDigest) fail('HISTORY_DIGEST_MISMATCH');
  // Only the owner's already admitted archive uses the carried coordinate.
  // Unbound reads, new imports and time-limited exports retain their checks.
  if (purpose!=='retained'||!expected) {
    if (BigInt(statement.checkpoint.kaiUPulse) > BigInt(sdk.receizKaiNow().uPulse)) fail('FUTURE_SOURCE');
  }
  const verified = Object.freeze({ statement, sourceDigest: source.artifactSha256, writer });
  held.set(verified, new Uint8Array(wire));originals.set(verified,{bytes:new Uint8Array(exact),filename:source.filename,mimeType:source.mimeType});return verified;
}
export async function exportAccountProof(proof: VerifiedAccountProof): Promise<{ bytes: Uint8Array; filename: string }> {
  const bytes = held.get(proof); if (!bytes) fail('VERIFIED_SOURCE_REQUIRED');
  const sdk = await loadReceiz(), age = BigInt(sdk.receizKaiNow().uPulse) - BigInt(proof.statement.checkpoint.kaiUPulse);
  if (age < 0n || age > ACCOUNT_PROOF_EXPORT_AGE_PULSES * 1_000_000n) fail('REFRESH_REQUIRED');
  return { bytes: new Uint8Array(bytes), filename: `bankeiz-account-proof-${proof.sourceDigest.slice(0, 16)}.json` };
}
export const accountProofSourceConfigured = () => ACCOUNT_PROOF_WRITERS.length > 0;

/** Read transport is not financial admission. Native v2 sources authenticate
 * their financial projection against the existing pinned roots; the separate
 * legacy v1 writer allowlist must not prevent that source from being fetched. */
export async function readAccountProof(input: {
  request(path:string):Promise<unknown>;
  assertOpen():void;
  owner:Pick<ReceizIdentityPublicBinding,'keyId'|'artifactOwnerReceizId'>;
}):Promise<VerifiedAccountProof>{
  input.assertOpen();
  const response=await input.request(`${ACCOUNT_PROOF_PATH}?applicationId=${encodeURIComponent(BANK_APPLICATION_ID)}`);
  input.assertOpen();
  const bytes=new TextEncoder().encode(JSON.stringify(response));
  if(bytes.length>ACCOUNT_PROOF_MAX_BYTES)fail('CAPACITY');
  const proof=await verifyAccountProof(new File([bytes],'account-proof.json'),input.owner);
  input.assertOpen();return proof;
}
