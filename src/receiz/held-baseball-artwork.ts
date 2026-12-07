import {readPngTextChunks} from '../../native/receiz/app/utils/pngChunks';
import type {PublicMarketItem} from './public-market';
import {retainedAssetPublicationSource} from './asset-publication-adoption';
import {safeImportedSourceUrl} from './imported-source-url';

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

export function baseballCardArtworkKey(item: ArtworkIdentity | undefined): string | null {
  if (!item || !isBaseballCollectible(item)) return null;
  const {assetId,cardClaimHash} = item;
  return assetId && cardClaimHash && collectible.test(assetId) && hash.test(cardClaimHash) ? `${assetId}:${cardClaimHash}` : null;
}

/** Supply only the verified payload of the exact PNG. The manifest binds the
 * selected presentation to its own collectible and claim. */
export function readSealedBaseballCardIdentity(payload: Uint8Array): string | null {
  try {
    const chunks = readPngTextChunks(payload,{keyword:manifestKey,maxCompressedBytes:2*1024*1024,maxTextBytes:2*1024*1024});
    if (chunks.length !== 1) return null;
    const value = JSON.parse(chunks[0].text);
    if (value?.schema !== 'receiz.sports_arena.card_seal.v1' || value.sport !== 'baseball' || value.claim?.sport !== 'baseball') return null;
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

/** Both coordinates are addresses into existing custody. Opening artwork
 * never starts an Original download or tries the athlete media URL. */
async function readRetainedCardPng(digest: string, originalUrl: string | null): Promise<Blob | null> {
  const coordinate = typeof indexedDB === 'undefined' ? null : safeImportedSourceUrl(originalUrl,'artifact');
  if (coordinate) {
    const reference = JSON.parse(new URL(coordinate).searchParams.get('reference')!);
    if (reference.artifactSha256 !== digest) return null;
    const {loadAssetPublicationRuntime} = await import('./asset-publication-runtime');
    const native = await loadAssetPublicationRuntime();
    const held = await native.readHeldImportedProfileOriginalMaterial(reference,coordinate);
    if (held) {
      const source = held.source;
      return source?.descriptor.artifactSha256 === digest && source.projection.payloadMimeType === 'image/png' ? source.payload : null;
    }
  }
  const file = retainedAssetPublicationSource(digest);
  if (!file) return null;
  const {loadOfflineProofVerifier} = await import('./ledger-offline-proof');
  const verifier = await loadOfflineProofVerifier();
  const opened = await verifier.readArtifact(new Uint8Array(await file.arrayBuffer()),file.name);
  if (opened.report.artifactSha256 !== digest || opened.payload.mimeType !== 'image/png') return null;
  return new Blob([new Uint8Array(opened.payload.bytes)],{type:'image/png'});
}

export function reopenHeldBaseballArtwork(key: string, digest: string, originalUrl: string | null) {
  if (held.has(key) || !hash.test(digest)) return Promise.resolve();
  // Missing custody for one candidate must not prevent another complete
  // local Original for the same card from being opened.
  const selection = JSON.stringify([key,digest,originalUrl]);
  const reading = pending.get(selection);
  if (reading) return reading;
  const opening = readRetainedCardPng(digest,originalUrl).then(async png=>{
    if (!png || held.has(key)) return;
    const payload = new Uint8Array(await png.arrayBuffer());
    if (readSealedBaseballCardIdentity(payload)===key && !held.has(key)) showHeldArtwork(key,png);
  }).catch(()=>{}).finally(()=>{pending.delete(selection);});
  pending.set(selection,opening);
  return opening;
}
