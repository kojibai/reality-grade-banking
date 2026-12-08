export {publicIllustration} from '../src/content/public-imagery.mjs';
import {publicIllustration, publicIllustrations} from '../src/content/public-imagery.mjs';
import {chargedArtworkFeedback} from './charged-artwork.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function endOfElement(html,start,tag){const tokens=new RegExp('<\\/?'+tag+'\\b[^>]*>','gi');tokens.lastIndex=start;let depth=0,match;while((match=tokens.exec(html))){depth+=match[0][1]==='/'?-1:1;if(depth===0)return tokens.lastIndex;}throw Error('PUBLIC_ILLUSTRATION_SLOT_UNCLOSED');}
export function publicIllustrationButton(image,sizes='(max-width: 650px) 100vw, 760px'){
 return `<button class="af-glass public-imagery-charge" type="button" data-af-charge aria-label="Pulse the illustration">
   <span class="af-glass-frame"><img src="${image.src}" srcset="${image.src.replace('.webp','-384.webp')} 384w, ${image.src.replace('.webp','-640.webp')} 640w, ${image.src} 1024w" sizes="${sizes}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async" fetchpriority="low" alt="${esc(image.alt)}">
   ${chargedArtworkFeedback(image.key)}</span>
  </button>`;
}

function illustrationFigure(image,article){
 return `<figure class="public-imagery motion-region${article?' public-imagery-article':''}" data-public-imagery="${image.key}">
  ${publicIllustrationButton(image)}
 </figure>`;
}

export function withPublicIllustration(html,page){
 const image=publicIllustration(page);if(!image||html.includes('data-public-imagery'))return html;
 const main=html.indexOf('<main');if(main<0)throw Error('PUBLIC_ILLUSTRATION_MAIN_REQUIRED');
 const heading=/<div\b[^>]*class="[^"]*\barticle-heading\b[^"]*"[^>]*>/g;heading.lastIndex=main;const article=heading.exec(html);
 const section=html.indexOf('<section',main),start=article?.index??section;if(start<0)throw Error('PUBLIC_ILLUSTRATION_SLOT_REQUIRED');
 const at=endOfElement(html,start,article?'div':'section');
 const primary=html.slice(0,at)+illustrationFigure(image,article)+html.slice(at);
 if(page.slug!=='memory-crystals')return primary;
 const reopen=primary.indexOf('<section id="reopen-and-inspect">',at);
 if(reopen<0)return primary;
 const end=endOfElement(primary,reopen,'section');
 const companion=publicIllustrations.find(scene=>scene.key==='guide-memory-crystals-reopen');
 return primary.slice(0,end)+illustrationFigure(companion,true)+primary.slice(end);
}
