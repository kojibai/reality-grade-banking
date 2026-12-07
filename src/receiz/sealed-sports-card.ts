import {readPngTextChunks} from '../../native/receiz/app/utils/pngChunks';

const collectible = /^rsc_[a-f0-9]{16}$/;
const hash = /^[a-f0-9]{64}$/;
const manifestKey = 'receiz.sports_arena.card_seal_manifest';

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
