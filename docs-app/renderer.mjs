import {docsArticles,docsGroups,docsPaths,docsOrigin,docsEdition,articleText} from './content.mjs';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const find=slug=>{const page=docsArticles.find(p=>p.slug===slug);if(!page)throw Error('DOCS_UNKNOWN_ARTICLE:'+slug);return page;};
export const sectionId=(title,index)=>`section-${index+1}`;
function destination(href,base){if(/^https:\/\//.test(href))return href;if(href.startsWith('/examples/'))return base+href.slice(1);if(href.startsWith('#'))return href;return base+find(href).slug+'/';}
function nav(base,current){return docsGroups.map(group=>`<div class="docs-nav-group"><h2>${esc(group)}</h2>${docsArticles.filter(p=>p.group===group).map(p=>`<a data-doc-row data-doc-id="${p.slug}" href="${base+p.slug}/"${current===p.slug?' aria-current="page"':''}>${esc(p.title)}</a>`).join('')}</div>`).join('');}
function block(block,base){switch(block.type){
 case 'paragraph':return `<p>${esc(block.text)}</p>`;
 case 'list':return `<ul class="docs-list">${block.items.map(text=>`<li>${esc(text)}</li>`).join('')}</ul>`;
 case 'steps':return `<ol class="docs-steps">${block.items.map(([title,text])=>`<li><strong>${esc(title)}</strong><p>${esc(text)}</p></li>`).join('')}</ol>`;
 case 'table':return `<div class="docs-table-wrap" role="region" aria-label="${esc(block.caption)}" tabindex="0"><table><caption>${esc(block.caption)}</caption><thead><tr>${block.columns.map(text=>`<th scope="col">${esc(text)}</th>`).join('')}</tr></thead><tbody>${block.rows.map(row=>`<tr>${row.map((cell,i)=>i===0?`<th scope="row">${esc(cell)}</th>`:`<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 case 'note':return `<aside class="docs-note"><strong>${esc(block.title)}</strong><p>${esc(block.text)}</p></aside>`;
 case 'code':return `<figure class="docs-code"><figcaption>${esc(block.caption??block.language)}</figcaption><pre><code data-language="${esc(block.language)}">${esc(block.text)}</code></pre></figure>`;
 case 'flow':return `<figure class="docs-flow"><figcaption>${esc(block.caption)}</figcaption><ol>${block.items.map(([title,text])=>`<li><strong>${esc(title)}</strong><span>${esc(text)}</span></li>`).join('')}</ol></figure>`;
 case 'links':return `<ul class="docs-links">${block.items.map(([label,href])=>`<li><a href="${esc(destination(href,base))}">${esc(label)} <span aria-hidden="true">↗</span></a></li>`).join('')}</ul>`;
 default:throw Error('DOCS_BLOCK_UNKNOWN:'+block.type);
}}
function index(base){return `<nav class="docs-architecture" aria-label="The three foundations"><a href="${base}economy/"><strong>Proof-native economy</strong><span>The economic system.</span><i aria-hidden="true">↗</i></a><a href="${base}banking/"><strong>Reality-grade banking</strong><span>How you interact with it.</span><i aria-hidden="true">↗</i></a><a href="${base}infrastructure/"><strong>Reality-grade infrastructure</strong><span>Receiz SDK, MCP and agent skills.</span><i aria-hidden="true">↗</i></a></nav><section class="docs-reading-paths"><h2>Start with what you need to do.</h2><div>${docsPaths.map(path=>`<article><h3>${esc(path.title)}</h3><p>${esc(path.summary)}</p><ol>${path.slugs.map(slug=>`<li><a href="${base+slug}/">${esc(find(slug).title)}</a></li>`).join('')}</ol></article>`).join('')}</div></section><div class="docs-catalogue">${docsGroups.map(group=>`<section class="docs-topic-group" data-doc-group><h2>${esc(group)}</h2><div class="docs-index">${docsArticles.filter(p=>p.group===group).map(p=>`<a class="docs-index-card" data-doc-row data-doc-id="${p.slug}" href="${base+p.slug}/"><h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p><span aria-hidden="true">↗</span></a>`).join('')}</div></section>`).join('')}</div>`;}
const themeBootstrap = `(()=>{try{const theme=localStorage.getItem('bankeiz.docs.theme');if(theme==='light'||theme==='dark')document.documentElement.dataset.docTheme=theme;}catch{}})();`;
function themeControl(){
 return `<button type="button" class="docs-theme-toggle" data-doc-theme-toggle aria-label="Change color mode" hidden>
  <svg data-doc-theme-icon="light" aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41m0-14.14-1.41 1.41M6.34 17.66l-1.41 1.41"/></svg>
  <svg data-doc-theme-icon="dark" aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20.95 13.35A9 9 0 0 1 10.65 3.05a9 9 0 1 0 10.3 10.3Z"/></svg>
 </button>`;
}
function docsFooter(base){
 return `<footer class="docs-footer">
  <a class="docs-footer-brand" href="${base}" aria-label="Bankeiz documentation home"><img src="${base}assets/icon.svg" width="24" height="24" alt="">Bankeiz <span>Documentation</span></a>
  <div class="docs-footer-utilities">
   <a href="https://bankeiz.com/help/">Help</a>
   <details class="docs-footer-menu"><summary>Resources<span class="docs-footer-caret" aria-hidden="true"></span></summary>
    <div class="docs-footer-menu-panel">
     <nav aria-label="Reference">
      <h2>Reference</h2>
      <ul>
       <li><a href="https://bankeiz.com/standards/">Receiving standard</a></li>
       <li><a href="https://bankeiz.com/legal/">License &amp; source</a></li>
       <li><a href="${base}llms.txt">Machine-readable docs</a></li>
      </ul>
     </nav>
     <nav aria-label="Policies">
      <h2>Policies</h2>
      <ul>
       <li><a href="https://bankeiz.com/privacy/">Privacy</a></li>
       <li><a href="https://bankeiz.com/terms/">Terms</a></li>
      </ul>
     </nav>
    </div>
   </details>
   <a class="docs-back-top" href="#docs-top" aria-label="Back to top" title="Back to top"><span aria-hidden="true">↑</span></a>
  </div>
 </footer>`;
}
export function docsDocument(page=null,{base='/'}={}){
 const title=page?.title??'Reality-grade banking documentation',summary=page?.summary??'The operating manual for the proof-native economy: use your account, preserve source and ownership, exchange value, build integrations and assess the standard.',canonical=docsOrigin+(page?'/'+page.slug+'/':'/'),image=docsOrigin+'/assets/docs-share.png',navigation=nav(base,page?.slug);
 const structured=page?{'@context':'https://schema.org','@type':'TechArticle',headline:title,description:summary,url:canonical,inLanguage:'en',dateModified:page.reviewed??docsEdition.reviewed,version:docsEdition.packages,isPartOf:{'@type':'CollectionPage',name:'Reality-grade banking documentation',url:docsOrigin+'/'},citation:page.sources.map(([,url])=>url)}:{'@context':'https://schema.org','@type':'CollectionPage',name:title,description:summary,url:canonical,inLanguage:'en',hasPart:docsArticles.map(p=>({'@type':'TechArticle',headline:p.title,url:docsOrigin+'/'+p.slug+'/'}))};
 const searchIndex=Object.fromEntries(docsArticles.map(p=>[p.slug,[...new Set(articleText(p).toLowerCase().split(/\s+/))].join(' ')]));
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fbfcfe" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#101722" media="(prefers-color-scheme:dark)"><script>${themeBootstrap}</script><title>${esc(page?title+' | Reality-grade banking documentation':title)}</title><meta name="description" content="${esc(summary)}"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="${canonical}"><link rel="alternate" type="text/markdown" href="${canonical}index.md" title="Read Markdown"><link rel="icon" href="${base}assets/icon.svg"><link rel="icon" type="image/png" sizes="192x192" href="${base}assets/icon-192.png"><link rel="apple-touch-icon" sizes="180x180" href="${base}assets/apple-touch-icon.png"><link rel="stylesheet" href="${base}assets/docs.css"><meta property="og:type" content="${page?'article':'website'}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(summary)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${image}"><meta property="og:image:alt" content="Source, authority and connected history. Reality-grade banking documentation."><meta property="og:image:width" content="1730"><meta property="og:image:height" content="909"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(summary)}"><meta name="twitter:image" content="${image}"><meta name="twitter:image:alt" content="Source, authority and connected history. Reality-grade banking documentation."><script type="application/ld+json">${json(structured)}</script><script src="${base}assets/docs.js" defer></script></head><body id="docs-top"><a class="docs-skip" href="#main">Skip to documentation</a><header class="docs-header"><a class="docs-mark" href="${base}" aria-label="Documentation home"><img src="${base}assets/icon.svg" width="37" height="37" alt=""><span>Reality-grade banking<small>Documentation</small></span></a><div class="docs-search"><label for="docs-search">Find a topic</label><input id="docs-search" data-doc-search type="search" placeholder="Search the documentation" autocomplete="off"><p class="docs-search-status" data-doc-search-status role="status" aria-live="polite"></p></div><div class="docs-header-actions">${themeControl()}<a class="docs-enter" href="https://bankeiz.com/">Open implementation <span aria-hidden="true">↗</span></a></div></header><details class="docs-mobile-nav" data-doc-mobile-nav><summary>Documentation contents</summary><nav aria-label="Mobile documentation">${navigation}</nav><p class="docs-empty" data-doc-empty hidden>No matching topics. Try source, payment, market or recovery.</p></details><div class="docs-layout"><aside class="docs-sidebar"><nav aria-label="Documentation">${navigation}</nav><p class="docs-empty" data-doc-empty hidden>No matching topics. Try source, payment, market or recovery.</p></aside><main id="main"><p class="docs-eyebrow">${page?esc(page.group):'The standard of the proof-native economy'}</p><h1>${esc(title)}</h1><p class="docs-lead">${esc(summary)}</p><div class="docs-edition"><span>Reviewed ${esc(page?.reviewed??docsEdition.reviewed)} · SDK ${docsEdition.packages}</span><a href="${base+(page?page.slug+'/':'')}index.md">Read Markdown ↗</a></div>${page?`<nav class="docs-on-page" aria-label="On this page">${page.sections.map((s,i)=>`<a href="#${sectionId(s.title,i)}">${esc(s.title)}</a>`).join('')}</nav>${page.sections.map((s,i)=>`<section id="${sectionId(s.title,i)}"><h2>${esc(s.title)}</h2>${s.blocks.map(b=>block(b,base)).join('')}</section>`).join('')}<section class="docs-sources"><p class="docs-eyebrow">Implementation sources</p><h2>Inspect the exact path.</h2><p>Source links retain revision ${esc(page.sourceRevision??docsEdition.sourceRevision)}. Read the documented operation and assessment scope alongside its code.</p><ul>${page.sources.map(([label,href])=>`<li><a href="${esc(href)}">${esc(label)} <span aria-hidden="true">↗</span></a></li>`).join('')}</ul></section><nav class="docs-related" aria-label="Related documentation">${page.related.map(slug=>`<a href="${base+slug}/">${esc(find(slug).title)} <span aria-hidden="true">→</span></a>`).join('')}</nav>`:index(base)}</main></div>${docsFooter(base)}<script type="application/json" id="docs-search-index">${json(searchIndex)}</script></body></html>`;
}
