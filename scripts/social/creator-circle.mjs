// Rebuild the 1200 × 630 Creator Circle share card with the same mark and
// pinned Inter as the rest of Bankeiz's social artwork.
import {Resvg} from '@resvg/resvg-js';
import {writeFile} from 'node:fs/promises';
import {bankMarkPaths} from '../../branding/bank-mark.mjs';
const fontFiles=['Regular','SemiBold'].map(face=>new URL('./fonts/Inter-'+face+'.ttf',import.meta.url).pathname);
const curves=[];
for(let i=0;i<126;i++){
 const t=i/126,points=[];
 for(let j=0;j<=480;j++){
  const a=j*Math.PI/240;
  const wave=Math.sin(3*a+.8+t*3.6);
  const radius=150+t*102+wave*(30+13*Math.cos(2*a)) + 10*Math.sin(5*a-t*3);
  points.push((891+radius*Math.cos(a)).toFixed(1)+','+(310+radius*Math.sin(a)).toFixed(1));
 }
 curves.push('<path d="M'+points.join(' ')+'Z" fill="none" stroke="url(#light)" stroke-opacity="'+(.45+.54*Math.pow(Math.cos(t*8),4))+'" stroke-width="'+(i%9===0?1.65:.95)+'"/>');
}
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<defs>
 <radialGradient id="sky" cx="75%" cy="52%" r="60%"><stop stop-color="#142b58"/><stop offset=".32" stop-color="#133785"/><stop offset=".68" stop-color="#091933"/><stop offset="1" stop-color="#071325"/></radialGradient>
 <linearGradient id="light" x1="0" y1=".9" x2=".68" y2="0"><stop stop-color="#4262ff"/><stop offset=".24" stop-color="#73acff"/><stop offset=".39" stop-color="#d7f5ff"/><stop offset=".51" stop-color="#68f2e3"/><stop offset=".68" stop-color="#5e82ff"/><stop offset=".88" stop-color="#a7aeff"/><stop offset="1" stop-color="#e8f2ff"/></linearGradient>
</defs>
<rect width="1200" height="630" fill="url(#sky)"/>
${curves.join('')}
<g font-family="Inter" font-weight="600" fill="#f3f7ff">
<svg x="68" y="70" width="48" height="48" viewBox="112 112 288 288" fill="#fff">${bankMarkPaths}</svg>
<text x="129" y="108" font-size="39" letter-spacing="-1.6">Bankeiz</text>
<text x="60" y="291" font-size="136" letter-spacing="-8">Creator</text>
<text x="60" y="415" font-size="136" letter-spacing="-8" fill="#aabaff">Circle</text>
<text x="70" y="543" font-size="30" font-weight="400" letter-spacing="-.85">Earn from your work. And your word.</text>
</g>
</svg>`;
const png=new Resvg(svg,{font:{fontFiles,loadSystemFonts:false,defaultFontFamily:'Inter'}}).render().asPng();
await writeFile('public/creator-circle/creator-circle-v1.png',png);
