export {publicIllustration} from '../src/content/public-imagery.mjs';
import {publicIllustration} from '../src/content/public-imagery.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function endOfElement(html,start,tag){const tokens=new RegExp('<\\/?'+tag+'\\b[^>]*>','gi');tokens.lastIndex=start;let depth=0,match;while((match=tokens.exec(html))){depth+=match[0][1]==='/'?-1:1;if(depth===0)return tokens.lastIndex;}throw Error('PUBLIC_ILLUSTRATION_SLOT_UNCLOSED');}
export function withPublicIllustration(html,page){
 const image=publicIllustration(page);if(!image||html.includes('data-public-imagery'))return html;
 const main=html.indexOf('<main');if(main<0)throw Error('PUBLIC_ILLUSTRATION_MAIN_REQUIRED');
 const heading=/<div\b[^>]*class="[^"]*\barticle-heading\b[^"]*"[^>]*>/g;heading.lastIndex=main;const article=heading.exec(html);
 const section=html.indexOf('<section',main),start=article?.index??section;if(start<0)throw Error('PUBLIC_ILLUSTRATION_SLOT_REQUIRED');
 const at=endOfElement(html,start,article?'div':'section');
 const figure=`<figure class="public-imagery motion-region${article?' public-imagery-article':''}" data-public-imagery="${image.key}">
  <button class="af-glass public-imagery-charge" type="button" data-af-charge aria-label="Pulse the illustration">
   <span class="af-glass-frame"><img src="${image.src}" srcset="${image.src.replace('.webp','-384.webp')} 384w, ${image.src.replace('.webp','-640.webp')} 640w, ${image.src} 1024w" sizes="(max-width: 650px) 100vw, 760px" width="${image.width}" height="${image.height}" loading="lazy" decoding="async" fetchpriority="low" alt="${esc(image.alt)}">
    <svg viewBox="0 0 1000 667" preserveAspectRatio="none" fill="none" aria-hidden="true" class="af-energy">
     <path pathLength="100" d="M238 408C319 481 675 475 764 361"/><path pathLength="100" d="M275 381C345 256 647 208 735 299"/>
     <g class="af-branches"><path d="M502 333l45-20 15 7 38-20 14 7 34-15"/><path d="M502 333l-32 22-17-7-30 18-18-3-30 24"/></g>
     <path class="af-grab-bolt" stroke-linecap="round" stroke-linejoin="round"/>
    </svg><span class="af-spark"></span>
   </span>
  </button>
 </figure>`;
 return html.slice(0,at)+figure+html.slice(at);
}
