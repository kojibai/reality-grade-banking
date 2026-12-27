import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {transformSync} from 'esbuild';
import {APP_APPEARANCE_CHANGE,APP_APPEARANCE_COLORS,APP_APPEARANCE_KEY,installAppAppearance,setAppAppearance} from '../src/core/app-appearance.mjs';

// These are Node filesystem inputs even when Vite loads the plugin in a DOM test.
const projectFile=path=>resolve(import.meta.dirname,'..',path);
const cssPath=projectFile('src/styles/appearance.css');
const conformanceEntry=projectFile('conformance/index.html');
const conformanceCssPath=projectFile('src/styles/conformance-appearance.css');
const appearanceStyles=new Map();
const cssOptions={loader:'css',minify:true,target:['safari16','chrome100']};
const statusBarCss=transformSync(readFileSync(projectFile('src/styles/status-bar-surface.css'),'utf8'),cssOptions).code.trim();
const statusBarSurface='<div class="bank-status-bar-surface" aria-hidden="true"></div>';
const parameters=[APP_APPEARANCE_KEY,APP_APPEARANCE_CHANGE,APP_APPEARANCE_COLORS].map(value=>JSON.stringify(value)).join(',');
const script=transformSync('('+installAppAppearance.toString()+')(window,'+parameters+','+setAppAppearance.toString()+');',{minify:true,target:'es2022'}).code.trim();

function appearanceCss(path){
 const dark=readFileSync(path,'utf8');
 const cached=appearanceStyles.get(path);
 if(cached?.source===dark)return cached.css;
 const system=dark.replaceAll(':root[data-bank-appearance="dark"]',':root:not([data-bank-appearance])');
 const css=transformSync(dark+'\n@media(prefers-color-scheme:dark){'+system+'}',cssOptions).code.trim();
 appearanceStyles.set(path,{source:dark,css});
 return css;
}
const entries=new Set([
 'index.html','explore/index.html','discover/index.html','feed/index.html','ledger/index.html',
 'receipt/index.html','pay/checkout.html','pay/shop.html','invoice/view.html','vault/index.html','drive/index.html','verify/index.html',
 'conformance/index.html','booking/index.html','meet/room.html','vote/index.html','vote/record.html',
].map(projectFile));

export function bankAppearanceHead(){
 const css=appearanceCss(cssPath);
 return '<style id="bankeiz-appearance">'+css+statusBarCss+'</style><script>'+script+'</script>';
}

/** Keep the status-bar surface outside the roots replaced by the retained router. */
export function withBankStatusBarSurface(html){
 return html.replace(/<body\b[^>]*>/i,(body,offset)=>html.startsWith(statusBarSurface,offset+body.length)?body:body+statusBarSurface);
}

/** Attach the same local appearance before the first stylesheet can paint. */
export function withAppAppearance(html){
 html=withBankStatusBarSurface(html);
 const theme=/<meta name="theme-color"[^>]*>/;
 if(theme.test(html))return html.replace(theme,tag=>tag+bankAppearanceHead());
 return html.replace('<head>',()=>'<head><meta name="theme-color" content="'+APP_APPEARANCE_COLORS.light+'">'+bankAppearanceHead());
}

export function appAppearancePlugin(){
 return {
  name:'bankeiz-app-appearance',
  transformIndexHtml(html,context){
   if(!entries.has(context.filename))return html;
   // The retained page router installs this exact page-owned style in its head.
   const pageStyle=context.filename===conformanceEntry
    ? '<style data-public-page-style="conformance-appearance">'+appearanceCss(conformanceCssPath)+'</style>'
    : '';
   return withBankStatusBarSurface(html.replace('</head>',bankAppearanceHead()+pageStyle+'</head>'));
  },
 };
}
