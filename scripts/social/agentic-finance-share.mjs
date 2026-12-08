import sharp from 'sharp';
import {Resvg} from '@resvg/resvg-js';
import {readFile} from 'node:fs/promises';
import {bankMarkPaths} from '../../branding/bank-mark.mjs';

export const agenticFinanceShareAlt='Bankeiz. Agentic finance. Your money. Your call. Electric blue current travels through a crystal sculpture against a midnight navy background.';

export async function agenticFinanceShareCard(font){
 const background=await readFile(new URL('./agentic-finance-glass.webp',import.meta.url));
 const overlay=`<svg xmlns="http://www.w3.org/2000/svg" width="1730" height="909" viewBox="0 0 1730 909">
  <svg x="92" y="98" width="72" height="72" viewBox="112 112 288 288" fill="#f0f5ff">${bankMarkPaths}</svg>
  <text x="94" y="264" fill="#afc5ff" font-family="Inter" font-weight="600" font-size="29" letter-spacing="4.7">AGENTIC FINANCE</text>
  <g font-family="Inter" font-weight="600" font-size="126" letter-spacing="-7.5">
    <text x="85" y="430" fill="#f4f7ff">Your money.</text>
    <text x="85" y="558" fill="#a9c2ff">Your call.</text>
  </g>
  <text x="94" y="681" fill="#c4d2f0" font-family="Inter" font-size="35">Review payments. Keep the receipt.</text>
 </svg>`;
 const text=new Resvg(overlay,{font}).render().asPng();
 return sharp(background).composite([{input:text}]).png({palette:true,colours:256,dither:.45,compressionLevel:9}).toBuffer();
}
