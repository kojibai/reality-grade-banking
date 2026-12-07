import {expect,it} from 'vitest';
import {sportsCardArtworkKey} from '../src/receiz/held-baseball-artwork';
import {readSealedSportsCardIdentity} from '../src/receiz/sealed-sports-card';
import {insertPngTextChunks} from '../native/receiz/app/utils/pngChunks';

const id='rsc_0123456789abcdef',claimHash='a'.repeat(64);
const png=new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQI12P4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64'));
const chunk='receiz.sports_arena.card_seal_manifest';
const card={collectibleId:id,claimHash};
const manifest={schema:'receiz.sports_arena.card_seal.v1',sport:'baseball',card,claim:{...card,sport:'baseball'},integrity:{renderedPngSha256Hex:'b'.repeat(64)}};

it('binds a baseball image to the exact collectible and its claim, not to the athlete URL',()=>{
 expect(sportsCardArtworkKey({category:'sports',summary:'baseball · Gold',assetId:id,cardClaimHash:claimHash,artworkUrl:null})).toBe(id+':'+claimHash);
 expect(sportsCardArtworkKey({category:'sports',summary:'soccer · Gold',assetId:id,cardClaimHash:claimHash,artworkUrl:null})).toBe(id+':'+claimHash);
});
it('reads sports identity only from the provided PNG payload and rejects conflicting identities',()=>{
 const withManifest=(value:unknown)=>insertPngTextChunks(png,[{keyword:chunk,text:JSON.stringify(value)}]);
 expect(readSealedSportsCardIdentity(withManifest(manifest))).toBe(id+':'+claimHash);
 expect(readSealedSportsCardIdentity(png)).toBeNull();
 expect(readSealedSportsCardIdentity(withManifest({...manifest,claim:{...manifest.claim,claimHash:'c'.repeat(64)}}))).toBeNull();
});
