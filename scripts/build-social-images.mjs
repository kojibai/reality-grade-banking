import sharp from 'sharp';
import {readFile,writeFile,mkdir,readdir,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Resvg} from '@resvg/resvg-js';
import {publicPages} from './public-page-metadata.mjs';
import {analyticsMetadata} from './observatory-page.mjs';
import {bankMarkPaths} from '../branding/bank-mark.mjs';
import {shareCardSvg} from './social/share-card-art.mjs';
import {crystalShareSvg,featuredShareCard,featuredShareScenes} from './social/featured-share.mjs';
import {businessFits} from '../src/content/business-fits.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),check=process.argv.includes('--check'),root=new URL('../public/social/',import.meta.url);
const crystalRoot=new URL('./social/crystal-share/',import.meta.url);
const prepareCrystals=process.argv.includes('--prepare-crystal-art');
if(check&&prepareCrystals)throw Error('Crystal art preparation cannot run in check mode.');
await mkdir(root,{recursive:true});
const fonts={fontFiles:['Inter-Regular.ttf','Inter-SemiBold.ttf'].map(file=>new URL('./social/fonts/'+file,import.meta.url).pathname),loadSystemFonts:false,defaultFontFamily:'Inter'};
async function analyticsCard(){
 const [title,subtitle]=analyticsMetadata.lines;
 const overlay=`<svg xmlns="http://www.w3.org/2000/svg" width="1730" height="909" viewBox="0 0 1730 909">
  <rect x="75" y="122" width="109" height="109" rx="25" fill="#071d3f"/>
  <svg x="93" y="140" width="73" height="73" viewBox="112 112 288 288" fill="white">${bankMarkPaths}</svg>
  <text x="77" y="280" fill="#254363" font-family="Inter" font-weight="600" font-size="21" letter-spacing="2.8">Reality-Grade Banking</text>
  <g fill="#071d3f" font-family="Inter" font-weight="600" letter-spacing="-6">
   <text x="74" y="450" font-size="121">${title}</text>
   <text x="74" y="573" font-size="109">${subtitle}</text>
  </g>
  <text x="78" y="766" font-family="Inter" font-size="38" fill="#183452">${analyticsMetadata.caption}</text>
 </svg>`;
 const background=await readFile(new URL('./social/analytics-glass.webp',import.meta.url));
 return sharp(background).composite([{input:new Resvg(overlay,{font:fonts}).render().asPng()}]).png({palette:true,colours:256,dither:0.75,compressionLevel:9}).toBuffer();
}
const crystalShareScenes = {
  'agentic-finance': {
    topic: 'Payment review',
    art: 'learn/agentic-finance-orbit.webp',
    alt: 'Electric blue rings orbit a glass proof crystal engraved with the Bankeiz mark.',
  },
  'personalized-intelligence': {
    topic: 'Personalized Intelligence',
    art: 'learn/twin-intelligence/personalized.webp',
    alt: 'Blue current moves through the glass folds of a personalized intelligence crystal.',
  },
  'relationship-aware-intelligence': {
    topic: 'Relationship-Aware Intelligence',
    art: 'learn/twin-intelligence/relationship.webp',
    alt: 'Connected channels of electricity illuminate a crystal representing relationship context.',
  },
  'memory-crystals': {
    topic: 'Memory Crystals',
    art: 'art/guide-memory-crystals.webp',
    alt: 'Three crystal layers carry their connected records along a sapphire conduit.',
  },
  'solution-agent': {
    topic: 'Your Agent',
    art: 'learn/twin-intelligence/finance-brain.webp',
    alt: 'Neural currents illuminate a cobalt crystal brain engraved with the Bankeiz mark.',
  },
};

async function renderCrystalShareCard(page, scene){
  const art = new URL('../public/'+scene.art, import.meta.url);
  const image = await sharp(await readFile(art))
    .resize({width:930,height:750,fit:'inside'})
    .png().toBuffer();
  const svg = crystalShareSvg({...scene, lines:page.lines, caption:page.caption}, image);
  return sharp(new Resvg(svg,{font:fonts}).render().asPng())
    .png({palette:true,colours:256,dither:.65,compressionLevel:9}).toBuffer();
}
async function crystalShareCard(page,scene){
 const file=new URL(page.id+'.png',crystalRoot);
 // Design exports are the source bytes. Production publishes them as-is so
 // WebP decoding and palette quantization cannot change hashes across CPUs.
 if(prepareCrystals){
  await mkdir(crystalRoot,{recursive:true});
  await writeFile(file,await renderCrystalShareCard(page,scene));
 }
 const bytes=await readFile(file);
 const {format,width,height}=await sharp(bytes).metadata();
 if(format!=='png'||width!==1730||height!==909||bytes.length>=700_000)throw Error('CRYSTAL_SHARE_SOURCE_INVALID:'+page.id);
 return bytes;
}
const images={};
const sharingPages=[...publicPages,analyticsMetadata];
for(const page of sharingPages){
 const home=page.path==='/',feature=featuredShareScenes[page.id],crystal=crystalShareScenes[page.id];
 let bytes=home?await readFile(new URL('../public/receiz-bank-share.png',import.meta.url)):page.id==='analytics'?await analyticsCard():crystal?await crystalShareCard(page,crystal):feature?await featuredShareCard(feature,fonts):new Resvg(shareCardSvg(page),{font:fonts}).render().asPng();
 // The artwork is opaque. Encode lossless RGB so CPU-specific palette
 // quantization never changes the content-addressed URL on a different host.
 if(page.id==='digital-matter')bytes=await sharp(bytes).removeAlpha().png({palette:false,adaptiveFiltering:true,compressionLevel:9}).toBuffer();
 const digest=sha(bytes),filename=`${page.id}-${digest.slice(0,16)}.png`,url='/social/'+filename;
 if(check){
  const stored=await readFile(new URL(filename,root)).catch(error=>{
   if(error.code!=='ENOENT')throw error;
   throw Error('SOCIAL_IMAGE_MISSING:'+page.id+' expected '+url+' on '+process.platform+'/'+process.arch,{cause:error});
  });
  if(!stored.equals(bytes))throw Error('SOCIAL_IMAGE_OUT_OF_DATE:'+page.id);
 }else await writeFile(new URL(filename,root),bytes);
 images[page.path]={url,width:1730,height:909,sha256:digest,bytes:bytes.length,alt:crystal?`Bankeiz. ${page.lines.join(' ')} ${crystal.alt}`:feature?feature.topic+'. '+feature.lines.join(' ')+' '+feature.caption+' '+feature.alt:page.id==='analytics'?'Reality-Grade Banking. Analytics. In the open. Market, ledger and activity. The bank mark and a chart engraved on layered cobalt and glass.':page.id==='institution-scorecard'?page.lines.join(' ')+' '+page.caption+' An engraved badge motif on layered cobalt, clear glass and navy forms.':page.id==='digital-matter'?'Digital Matter. Reality, with a body. An illustrative baseball and its measured seam geometry stay together inside glass proof layers. The object, its evidence and its continuing history.':page.id==='guide'?'Your next step. From here to done. The Bankeiz user guide connects Send money, Get paid and the Ledger receipt to practical controls and the evidence to keep.':page.id==='moments'?'Yours to originate. Ours to exchange. Four distinct glass Originals show a farmer, mechanic, musician and builder, connected through an illustrative exchange. Your moments. Your proof. Your choice.':page.id==='meet'?'Be here. Keep everything connected. The actual meeting interface shows sending money beside the conversation, with the recorded payment and meeting context together. Illustrative participant and scripted example.':page.id==='banking'||page.id==='in-action'?page.lines.join(' ')+' '+page.caption+' Actual account and agent interface with clearly labeled example data.':page.id.startsWith('portability-')?page.lines.join(' ')+' '+page.caption+' A wallet or collection, a portable proof object and compatible experiences remain connected. Illustrative source and next-use story.':page.id.startsWith('economy-')?page.lines.join(' ')+' '+page.caption+' Custom objects show what this participant already has and needs next. Illustrative exchange.':page.id.startsWith('solution-')?page.lines.join(' ')+' '+page.caption+' Custom glass and blue objects illustrate the source, authority and connected outcome. Illustrative process.':page.id==='identity-continuity'?'A different app. The same you. Two independent applications, Receiz and Bankeiz, display the same representative Receiz ID in a silver and blue illustrative continuity diagram.':page.id==='your-twin'||page.id==='in-action'?'Your Twin connects a visitor’s question and answer to the owner’s shared contact details, conversation context and confirmed calendar appointment. Illustrative workflow.':page.id==='together'||page.id.startsWith('together-')?page.lines.join(' ')+' An original, its source and willing participants remain connected through a proof-native exchange. Illustrative process.':page.id.startsWith('business-fit-')?`${page.lines.join(' ')} ${businessFits.find(fit=>page.id==='business-fit-'+fit.slug).visualLabels.join(' → ')}. Illustrative workflow.`:home?'Bankeiz. Your value. More possibilities. Layered blue and glass forms on warm white.':page.id==='protect-your-value'?'Prove it’s yours. Keep it yours. A separate passkey, private Vault and public proof illustrate keeping evidence separate from access.':page.id.startsWith('cooperatives')?`${page.title} Real goods and work connect to defined rights, original proof and the next willing participant. Illustrative exchange.`:`${page.siteName??'Bankeiz'}. ${page.lines.join(' ')} ${page.caption} An engraved ${page.motif} motif on layered cobalt, clear glass and navy forms.`};
}
const manifest=JSON.stringify({schema:'bankeiz.public-social-images.v1',images},null,2)+'\n',file=new URL('manifest.json',root);
if(check){if(await readFile(file,'utf8')!==manifest)throw Error('SOCIAL_IMAGE_MANIFEST_OUT_OF_DATE');}
else{await writeFile(file,manifest);const keep=new Set(Object.values(images).map(image=>image.url.split('/').at(-1)));for(const name of await readdir(root))if(/^[a-z-]+-[a-f0-9]{16}\.png$/.test(name)&&!keep.has(name))await unlink(new URL(name,root));}
console.log(`${check?'Verified':'Generated'} ${sharingPages.length} unique public sharing images. Public metadata only; excluded from app preload and PWA precache.`);
