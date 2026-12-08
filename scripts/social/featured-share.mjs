import sharp from 'sharp';
import {Resvg} from '@resvg/resvg-js';
import {bankMarkPaths} from '../../branding/bank-mark.mjs';

const scene=(topic,lines,caption,image,alt,theme='navy')=>({topic,lines,caption,image,alt,theme});
export const featuredShareScenes=Object.freeze({
 'solution-agent':scene('Your agent',['Your agent.','Still with you.'],'Spend less time bringing AI up to speed.','../../public/art/proof-network.webp','Three glass frames stay connected around a cobalt crystal.'),
 learn:scene('The foundations',['Your value.','Connected.'],'Explore how Bankeiz works.','../../public/art/proof-transfer.webp','An electric blue connection joins two glass Originals.','paper'),
 business:scene('Bankeiz Business',['Less money admin.','More control.'],'Clients, work, and payments in one place.','./business-glass.webp','Blue current moves through layers of precise optical glass.'),
 vaults:scene('Your Vaults',['Yours to hold.','Yours to unlock.'],'Keep your money, assets, and their proof.','../../public/art/proof-vault.webp','A glass vault shelters its Original, with a key outside.'),
 'solution-proof':scene('Proof objects',['Open the proof.','See the source.'],'Evidence you can carry and inspect.','../../public/art/proof-record.webp','A glass record and a clear inspection lens.','paper'),
 payments:scene('Payments',['Make the payment.','Keep the receipt.'],'See who was paid, how much, and when.','../../public/art/proof-money.webp','A cobalt bank mark and connected financial records.','paper'),
 guides:scene('Bankeiz guides',['The complete','picture.'],'Banking, assets, markets, history, and standards.','../../public/art/proof-assets.webp','A collection of assets connected to a glass Original.','paper'),
});
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export async function featuredShareCard(scene,font){
 const dark=scene.theme==='navy',ink=dark?'#f1f5ff':'#122641',accent=dark?'#aabaff':'#234dc8',copy=dark?'#b6c8e9':'#425879';
 const type=`<svg xmlns="http://www.w3.org/2000/svg" width="1730" height="909" viewBox="0 0 1730 909">
  <svg x="94" y="102" width="67" height="67" viewBox="112 112 288 288" fill="${ink}">${bankMarkPaths}</svg>
  <text x="94" y="258" fill="${accent}" font-family="Inter" font-weight="600" font-size="28" letter-spacing="3.4">${escape(scene.topic.toUpperCase())}</text>
  <g font-family="Inter" font-weight="600" letter-spacing="-5.8">
    <text x="86" y="424" font-size="104" fill="${ink}">${escape(scene.lines[0])}</text>
    <text x="86" y="540" font-size="104" fill="${accent}">${escape(scene.lines[1])}</text>
  </g>
  <text x="94" y="666" fill="${copy}" font-family="Inter" font-size="34">${escape(scene.caption)}</text>
 </svg>`;
 const background=`<svg xmlns="http://www.w3.org/2000/svg" width="1730" height="909">
  <defs><radialGradient id="room" cx="76%" cy="48%" r="69%">
    <stop stop-color="${dark?'#17325e':'#e3edff'}"/><stop offset="100%" stop-color="${dark?'#081527':'#f8faff'}"/>
  </radialGradient></defs><rect width="1730" height="909" fill="url(#room)"/>
 </svg>`;
 const image=await sharp(new URL(scene.image,import.meta.url).pathname)
  .resize(764,764,{fit:'contain',background:'#00000000'}).png().toBuffer();
 return sharp(Buffer.from(background)).composite([
  {input:image,left:943,top:70},{input:new Resvg(type,{font}).render().asPng()},
 ]).png({palette:true,colours:256,dither:.42,compressionLevel:9}).toBuffer();
}
