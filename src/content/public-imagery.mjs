// Public illustration mapping only. These files are never proof or financial sources.
const scene=(key,alt)=>Object.freeze({key,src:`/art/${key}.webp`,width:1024,height:896,alt:'Illustration: '+alt});
export const publicIllustrations=Object.freeze([
 scene('audience-people','two connected crystal receipts for an everyday shared payment.'),
 scene('audience-businesses','a crystal payment terminal and the receipt it issues.'),
 scene('audience-independent-work','a finished glass document connected to its sapphire receipt.'),
 scene('audience-creators','a crystalline record and sleeve carrying an engraved original.'),
 scene('audience-communities','individual glass pieces linked to one shared seal.'),
 scene('audience-institutions','an upright sapphire original protected in a clear custody cradle.'),
 scene('audience-public-finance','an open glass ledger with a payment record connected to its receipt.'),
 scene('audience-platforms','a sapphire keystone linking the two ports of a crystal bridge.'),
 scene('guide-banking-outage','an Original note retained in a clear portable case when its outside connection is unavailable.'),
 scene('guide-receiving','a cobalt original entering a recessed glass receiving tray.'),
 scene('guide-your-account','a glass wallet holding three connected records.'),
 scene('guide-payments','one sealed note crossing the glass bridge from sender to recipient.'),
 scene('guide-get-paid','a finished-job proof connected to its retained payment receipt.'),
 scene('guide-payment-requests','a cobalt request card carried by two connected glass links.'),
 scene('guide-deposits','a held source note entering a sapphire reserve column.'),
 scene('guide-messages','two crystal conversation bubbles that keep the thread connected.'),
 scene('guide-android','a Bankeiz glass phone with a current running through its inner screen edge.'),
 scene('guide-merchant','a shop counter connecting goods, a glass register and a sale record.'),
 scene('guide-meet','two meeting windows connected to a central crystal video lens.'),
 scene('guide-book','a sapphire calendar with a selected clear appointment tile.'),
 scene('guide-email','a letter held in a cobalt envelope with an engraved seal.'),
 scene('guide-pay','three glass payment rails that meet one sealed receipt.'),
 scene('guide-matter','a physical gemstone held inside crystal rails bound to its proof.'),
 scene('guide-reality-grade-banking','a crystal bank seal whose layers remain connected at their edge.'),
 scene('guide-accept-the-money','an intact sapphire Original entering a clear receiving aperture.'),
 scene('guide-build-independent-bank','a crystal blueprint connected to its independent bank foundation.'),
 scene('guide-get-paid-direct','a sapphire payment sign connected to the kept receipt in its stand.'),
 scene('guide-proposals','a sapphire proposal folio with three options attached to its source spine.'),
 scene('guide-client-communication','a glass client brief and a related message joined by one clear binding.'),
 scene('guide-ai-documents','three faceted document pages attached to the same cobalt spine.'),
 scene('guide-sign-agreements','a sapphire seal and a glass agreement joined along an etched signing path.'),
 scene('guide-business-invoices','a crystal invoice ledger whose rows connect to a sapphire settlement tab.'),
 scene('guide-vault-protection','a sapphire shield enclosing an intact record.'),
 scene('guide-privacy','a sapphire privacy shutter surrounding a protected crystal.'),
 scene('guide-security','two crystal clasps holding one sapphire seal.'),
 scene('guide-help','a clear rescue ring with glass spokes joining a sapphire center.'),
 scene('guide-about','the Bankeiz temple cut in optical glass with sapphire columns.'),
 scene('guide-accept-payments','a sapphire payment entering a clear receiving aperture.'),
 scene('guide-deposit','a sapphire note entering its clear deposit channel.'),
 scene('guide-developers','three crystal modules joined along a sapphire circuit.'),
 scene('guide-fees','a transparent fee scale with an illuminated calibration beam.'),
 scene('guide-in-practice','three glass steps connected by a luminous inner rail.'),
 scene('guide-governance','three crystal voting weights joined to a common sapphire seal.'),
 scene('guide-glossary','an open optical-glass book with a cobalt bookmark and luminous spine.'),
 scene('guide-how-value-works','a luminous needle crossing a sapphire calibration dial.'),
 scene('guide-proof-native-economy','three glass exchange pieces connected to a sapphire core.'),
 scene('guide-questions','two crystal conversation shapes with a glowing sapphire answer.'),
 scene('guide-receipts','a glass receipt with an illuminated channel to its cobalt seal.'),
 scene('guide-source-of-funds','three glass sources with current through the selected oldest source.'),
 scene('guide-time-and-ordering','a crystal chronometer with a live track around its bezel.'),
 scene('guide-money','a cobalt Original Note resting in a clear cradle.'),
 scene('guide-releases','three distinct release milestones lighting up a sapphire rail.'),
 scene('guide-standards','a precise glass ruler passing through a sapphire standard.'),
 scene('guide-start','a crystal portal with an illuminated threshold for an approaching Original.'),
 scene('guide-terms','a rolled optical-glass agreement with an intact sapphire signature seal.'),
 scene('guide-trust','two crystal clasps holding a sapphire proof core through a clear handshake.'),
 scene('guide-memory-crystals','connected glass plates carrying a sequence of records along one sapphire conduit.'),
 scene('guide-memory-crystals-reopen','a portable sapphire record sliding out of a glass reader, with its evidence still connected.'),
 scene('deposit-source','a Bitcoin source remains connected to a glass and cobalt proof object.'),
 scene('proof-nft','a collectible original and a portable proof object keep their source relationship.'),
 scene('proof-vault','an original inside a private Vault remains separate from the passkey outside it.'),
 scene('proof-cooperative','productive goods and useful work connect to one proof object.'),
 scene('proof-identity','one sealed identity original connects across two different application portals.'),
 scene('proof-record','a source Original, its connected history layers and an inspection lens.'),
 scene('proof-assets','a shoe, property and original work connect to a sealed proof object.'),
 scene('proof-money','incoming and outgoing records connect to one native proof object and its context.'),
 scene('proof-network','one portable Original remains connected across places and experiences built to the standard.'),
 scene('proof-market','defined ownership slices remain connected to the whole and its source.'),
]);
const byKey=new Map(publicIllustrations.map(scene=>[scene.key,scene]));
const canonicalArtwork = new Map([
 ['/vaults/', 'proof-vault'],
 ['/learn/vaults/', 'proof-vault'],
 ['/protect/', 'guide-vault-protection'],
 ['/learn/protect-your-value/', 'guide-vault-protection'],
 ['/standard/', 'guide-standards'],
 ['/switch/', 'guide-start'],
 ['/customers/', 'guide-in-practice'],
 ['/learn/proof-objects/', 'proof-record'],
]);
export function publicIllustration(page){
 if(!page||page.kind==='account-notice'||page.invitation)return null;
 const path=page.path??'',slug=page.slug??'',key=page.key??'',text=(slug+' '+key+' '+(page.title??'')).toLowerCase();
 if(['/','/verify/','/ledger/','/receipt/','/explore/','/schemas/','/legal/','/fit/','/learn/guides/','/guide/'].includes(path)||/^\/(?:vault|u)\//.test(path)||['guides','fit'].includes(slug)||page.moments||page.bankingWalkthrough||page.twinSales&&key==='in-action')return null;
 const get=key=>byKey.get(key);
 const dedicated=get(canonicalArtwork.get(path)??(page.group==='For you'?page.visual:'guide-'+slug))
  ??get('guide-'+path.split('/').filter(Boolean).at(-1));
 if(dedicated)return dedicated;
 if(page.portability||/^\/(?:crypto|nfts)\//.test(path))return get(key==='nfts'||slug==='nfts'?'proof-nft':'deposit-source');
 if(slug==='vaults')return get('proof-vault');
 if(slug==='proof-objects')return get('proof-record');
 if(slug==='protect-your-value')return get('guide-vault-protection');
 if(/(?:protect|security|signing-key|vault|fraud|recover|privacy)/.test(text))return get('guide-security');
 if(/(?:receiz-id|identity|\bpbi\b|account-access)/.test(text)||page.identityContinuity)return get('proof-identity');
 if(page.fit||slug==='business'||page.twinSales||page.outcome&&key==='agent')return get('proof-money');
 if(/(?:housing|physical-assets|rights-and-backing|intellectual|creators|workers)/.test(text))return get('proof-assets');
 if(page.economy||page.cooperativeKind||page.together||/cooperative|communit|farmers|grocers|fuel|repairs/.test(text))return get('proof-cooperative');
 if(/(?:global|offline|infrastructure|platform|institution|interoper|cross-border|together)/.test(text))return get('proof-network');
 if(page.group==='History'||/receipt|provenance|source-of-funds|ordering|proof|verification|conformance/.test(text))return get('proof-network');
 if(page.group==='Markets'||/market|fraction|ownership|invest|valuation|capitalization/.test(text))return get('proof-market');
 if(page.group==='Assets'||/asset|moment|original/.test(text))return get('proof-assets');
 if(page.group==='Standards'||page.standard)return get('proof-network');
 if(!path&&!slug&&!page.group)return null;
 return get('proof-network');
}
