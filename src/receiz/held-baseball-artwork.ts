import {readPngTextChunks} from '../../native/receiz/app/utils/pngChunks';
import type {PublicMarketItem} from './public-market';
import {retainedAssetPublicationSource} from './asset-publication-adoption';
import {safeImportedSourceUrl} from './imported-source-url';
import {retainedProofInspection} from './proof-inspection';

type ArtworkIdentity = Partial<Pick<PublicMarketItem,'category'|'summary'|'assetId'|'cardClaimHash'|'artworkUrl'>>;
const collectible = /^rsc_[a-f0-9]{16}$/;
const hash = /^[a-f0-9]{64}$/;
const manifestKey = 'receiz.sports_arena.card_seal_manifest';

export function isBaseballCollectible(item: ArtworkIdentity | undefined) {
  return item?.category === 'sports' && (
    /^baseball\b/i.test(item.summary ?? '') ||
    /^(?:https:\/\/receiz\.com)?\/api\/game\/sports\/baseball\/player-image\//.test(item.artworkUrl ?? '')
  );
}

export function sportsCardArtworkKey(item: ArtworkIdentity | undefined): string | null {
  if (item?.category !== 'sports') return null;
  const {assetId,cardClaimHash} = item;
  return assetId && cardClaimHash && collectible.test(assetId) && hash.test(cardClaimHash) ? `${assetId}:${cardClaimHash}` : null;
}

/** Read the already verified enclosing PNG. The manifest binds the
 * selected presentation to its own collectible and claim. */
export function readSealedSportsCardIdentity(payload: Uint8Array): string | null {
  try {
    const chunks = readPngTextChunks(payload,{keyword:manifestKey,maxCompressedBytes:2*1024*1024,maxTextBytes:2*1024*1024});
    if (chunks.length !== 1) return null;
    const value = JSON.parse(chunks[0].text);
    if (value?.schema !== 'receiz.sports_arena.card_seal.v1' || !['baseball','soccer','fight'].includes(value.sport) || value.claim?.sport !== value.sport) return null;
    const {collectibleId,claimHash} = value.card ?? {};
    if (typeof collectibleId !== 'string' || !collectible.test(collectibleId) || typeof claimHash !== 'string' || !hash.test(claimHash)
      || value.claim.collectibleId !== collectibleId || value.claim.claimHash !== claimHash
      || typeof value.integrity?.renderedPngSha256Hex !== 'string' || !hash.test(value.integrity.renderedPngSha256Hex)) return null;
    return `${collectibleId}:${claimHash}`;
  } catch { return null; }
}

const held = new Map<string,Blob>();
const pending = new Map<string,Promise<void>>();
const listeners = new Map<string,Set<() => void>>();
export const peekHeldBaseballArtwork = (key: string | null) => key ? held.get(key) ?? null : null;

export function subscribeHeldBaseballArtwork(key: string | null, listener: () => void) {
  if (!key) return () => {};
  const active = listeners.get(key) ?? new Set();
  active.add(listener);
  listeners.set(key,active);
  return () => {
    active.delete(listener);
    if (!active.size) listeners.delete(key);
  };
}

function showHeldArtwork(key: string, original: Blob) {
  held.set(key,original);
  for (const listener of listeners.get(key) ?? []) listener();
}

/** Use only existing local custody and bind the decoded PNG to the selected card. */
async function readRetainedCardPng(key: string, digest: string, originalUrl: string | null): Promise<Blob | null> {
  const inspected = retainedProofInspection(digest);
  if (inspected?.publiclyAvailable && inspected.report.payloadMimeType === 'image/png'
    && readSealedSportsCardIdentity(inspected.bytes) === key) {
    return new Blob([new Uint8Array(inspected.bytes)],{type:'image/png'});
  }

  const file = retainedAssetPublicationSource(digest);
  if (file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (readSealedSportsCardIdentity(bytes) === key) {
      const {loadOfflineProofVerifier} = await import('./ledger-offline-proof');
      const verifier = await loadOfflineProofVerifier();
      const opened = await verifier.readArtifact(bytes,file.name);
      if (opened.report.artifactSha256 === digest && opened.payload.mimeType === 'image/png') {
        return file.type === 'image/png' ? file : file.slice(0,file.size,'image/png');
      }
    }
  }

  const coordinate = typeof indexedDB === 'undefined' ? null : safeImportedSourceUrl(originalUrl,'artifact');
  if (!coordinate) return null;
  const reference = JSON.parse(new URL(coordinate).searchParams.get('reference')!);
  if (reference.artifactSha256 !== digest) return null;
  const {loadAssetPublicationRuntime} = await import('./asset-publication-runtime');
  const native = await loadAssetPublicationRuntime();
  const held = await native.readHeldImportedProfileOriginalMaterial(reference,coordinate);
  const source = held?.source;
  if (source?.descriptor.artifactSha256 !== digest || source.projection.payloadMimeType !== 'image/png') return null;
  // A verified placement can carry the Original under its enclosing proof.
  let original = source;
  while (original.referencedSources?.[0]) original = original.referencedSources[0];
  const artifact = original.exactArtifact;
  if (readSealedSportsCardIdentity(new Uint8Array(await artifact.arrayBuffer())) !== key) return null;
  return artifact.type === 'image/png' ? artifact : artifact.slice(0,artifact.size,'image/png');
}

export function reopenHeldBaseballArtwork(key: string, digest: string, originalUrl: string | null) {
  if (held.has(key) || !hash.test(digest)) return Promise.resolve();
  // Missing custody for one candidate must not prevent another complete
  // local Original for the same card from being opened.
  const selection = JSON.stringify([key,digest,originalUrl]);
  const reading = pending.get(selection);
  if (reading) return reading;
  const opening = readRetainedCardPng(key,digest,originalUrl).then(png=>{
    if (png && !held.has(key)) showHeldArtwork(key,png);
  }).catch(()=>{}).finally(()=>{pending.delete(selection);});
  pending.set(selection,opening);
  return opening;
}
