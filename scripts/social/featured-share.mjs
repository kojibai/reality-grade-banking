import {Resvg} from '@resvg/resvg-js';
import {readFile} from 'node:fs/promises';
import {bankMarkPaths} from '../../branding/bank-mark.mjs';

const scene=(topic,lines,caption,image,alt,theme='navy')=>({topic,lines,caption,image,alt,theme});
export const featuredShareScenes=Object.freeze({
 'solution-agent':scene('Your agent',['Your agent.','Still with you.'],'Spend less time bringing Intelligence up to speed.','proof-network','Three glass frames stay connected around a cobalt crystal.'),
 learn:scene('The foundations',['Your value.','Connected.'],'Explore how Bankeiz works.','proof-transfer','An electric blue connection joins two glass Originals.','paper'),
 business:scene('Bankeiz Business',['Less money admin.','More control.'],'Clients, work, and payments in one place.','business-glass','Blue current moves through layers of precise optical glass.'),
 vaults:scene('Your Vaults',['Yours to hold.','Yours to unlock.'],'Keep your money, assets, and their proof.','proof-vault','A glass vault shelters its Original, with a key outside.'),
 'solution-proof':scene('Proof objects',['Open the proof.','See the source.'],'Evidence you can carry and inspect.','proof-record','A glass record and a clear inspection lens.','paper'),
 payments:scene('Payments',['Make the payment.','Keep the receipt.'],'See who was paid, how much, and when.','proof-money','A cobalt bank mark and connected financial records.','paper'),
 guides:scene('Bankeiz guides',['The complete','picture.'],'Banking, assets, markets, history, and standards.','proof-assets','A collection of assets connected to a glass Original.','paper'),
});
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export async function featuredShareCard(scene,font){
 const dark=scene.theme==='navy',ink=dark?'#f1f5ff':'#122641',accent=dark?'#aabaff':'#234dc8',copy=dark?'#b6c8e9':'#425879';
 // Compose the same prepared PNG layer on every host.
 const image=await readFile(new URL('./featured/'+scene.image+'.png',import.meta.url));
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1730" height="909" viewBox="0 0 1730 909">
  <defs><radialGradient id="room" cx="76%" cy="48%" r="69%">
    <stop stop-color="${dark?'#17325e':'#e3edff'}"/><stop offset="100%" stop-color="${dark?'#081527':'#f8faff'}"/>
  </radialGradient></defs><rect width="1730" height="909" fill="url(#room)"/>
  <image x="943" y="70" width="764" height="764" href="data:image/png;base64,${image.toString('base64')}"/>
  <svg x="94" y="102" width="67" height="67" viewBox="112 112 288 288" fill="${ink}">${bankMarkPaths}</svg>
  <text x="94" y="258" fill="${accent}" font-family="Inter" font-weight="600" font-size="28" letter-spacing="3.4">${escape(scene.topic.toUpperCase())}</text>
  <g font-family="Inter" font-weight="600" letter-spacing="-5.8">
    <text x="86" y="424" font-size="104" fill="${ink}">${escape(scene.lines[0])}</text>
    <text x="86" y="540" font-size="104" fill="${accent}">${escape(scene.lines[1])}</text>
  </g>
  <text x="94" y="666" fill="${copy}" font-family="Inter" font-size="34">${escape(scene.caption)}</text>
 </svg>`;
 return new Resvg(svg,{font}).render().asPng();
}

// A wide, branded social composition for the transparent intelligence sculptures.
export function crystalShareSvg({topic, lines, caption}, image){
 const headlineSize = Math.min(103, Math.floor(905 / (Math.max(...lines.map(line=>line.length)) * .48)));
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1730" height="909" viewBox="0 0 1730 909">
  <defs><radialGradient id="light" cx="79%" cy="50%" r="63%">
    <stop stop-color="#182f5d"/><stop offset="100%" stop-color="#081527"/>
  </radialGradient></defs>
  <rect width="1730" height="909" fill="url(#light)"/>
  <image x="829" y="51" width="900" height="807" href="data:image/png;base64,${image.toString('base64')}"/>
  <g font-family="Inter" font-weight="600">
    <svg x="96" y="108" width="51" height="51" viewBox="112 112 288 288" fill="#eef4ff">${bankMarkPaths}</svg>
    <text x="165" y="146" fill="#eef4ff" font-size="39" letter-spacing="-1.5">Bankeiz</text>
    <text x="96" y="315" fill="#b5c3ff" font-size="25" letter-spacing="3.5">${escape(topic.toUpperCase())}</text>
    <g font-size="${headlineSize}" letter-spacing="-4.4">
      <text x="91" y="438" fill="#f1f5ff">${escape(lines[0])}</text>
      <text x="91" y="553" fill="#aebfff">${escape(lines[1])}</text>
    </g>
  </g>
  <text x="96" y="671" fill="#c1d0e7" font-family="Inter" font-size="32">${escape(caption)}</text>
 </svg>`;
}
