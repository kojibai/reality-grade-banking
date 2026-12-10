import {readFile} from 'node:fs/promises';
import {renderToString} from 'react-dom/server';
import {ProductLanding} from '../src/checkout/ProductLanding';
import {ShopJourney} from '../src/checkout/ShopJourney';
import {CounterStorefront} from '../src/checkout/CounterStorefront';
import {CounterProductError,counterProductImageUrl,readCounterProduct,readCounterStore} from '../src/receiz/counter/product-checkout';
import {counterProductEmbedRoute,counterProductId,counterProductUrl,counterStoreEmbedRoute,counterStoreRoute,counterStoreUrl} from '../src/receiz/counter/product-links';
import {publicProfileArtwork} from '../src/receiz/profile-artwork';

const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
const pageHeaders={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const upstream=new URL('https://receiz.com');
const templates=new Map<string,Promise<string>>();
function template(entry:string){
 let page=templates.get(entry);
 if(!page){page=readFile('dist/pay/'+entry+'.html','utf8');templates.set(entry,page);void page.catch(()=>templates.delete(entry));}
 return page;
}

type ShopReaders={
 template:typeof template;
 product:typeof readCounterProduct;
 store:typeof readCounterStore;
};
const readers={template,product:readCounterProduct,store:readCounterStore};
export async function handleCounterShopDocument(request:Request,source:ShopReaders=readers){
 const url=new URL(request.url),params=url.searchParams;
 const rewritten=/^\/api\/shop\/?$/.test(url.pathname);
 const storeEmbed=counterStoreEmbedRoute(url.pathname),productEmbed=counterProductEmbedRoute(url.pathname);
 const embedded=rewritten?params.get('embed')==='1':Boolean(productEmbed||storeEmbed);
 const username=rewritten?params.get('store'):storeEmbed??counterStoreRoute(url.pathname);
 const linkId=rewritten?params.get('product'):productEmbed??/^\/pay\/product\/([a-f0-9-]{36})\/?$/.exec(url.pathname)?.[1];
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 if(rewritten&&['store','product','embed'].some(key=>params.getAll(key).length>1)||username&&linkId){
  return new Response(null,{status:404,headers:pageHeaders});
 }
 if(username!==null?!/^[a-z0-9_]{3,24}$/.test(username):!counterProductId(linkId))return new Response(null,{status:404,headers:pageHeaders});
 if(request.method==='HEAD')return new Response(null,{headers:pageHeaders});
 const canonical=username?counterStoreUrl(username):counterProductUrl(linkId!);
 const page=source.template(username?'shop':'checkout');
 const opts={headers:embedded?pageHeaders:{...pageHeaders,'Content-Security-Policy':"frame-ancestors 'self'"}};
 // A buyer's order uses the existing held checkout entrance. Never read its
 // receipt, initialize an identity, or fetch its listing to render this page.
 if(!username&&!embedded&&(params.has('order')||params.has('return')||params.has('checkout')||params.has('session_id'))){
  return new Response(await page,opts);
 }
 try{
  if(username){
   const [html,listing]=await Promise.all([page,source.store(username,undefined,request.signal,upstream)]);
   const store=listing.profile?{...listing,...publicProfileArtwork({...listing.profile,username,avatarUrl:listing.avatarUrl,bannerUrl:listing.bannerUrl})}:listing;
   const art=store.bannerUrl??store.avatarUrl;
   return new Response(renderShop(html,embedded?<CounterStorefront username={username} initial={store} embedded/>:<ShopJourney initialRoute={{kind:'store',username}} firstStore={store}/>,store,
    store.seller+' · Bankeiz Store',store.bio,canonical,art),documentOptions('store:'+username,opts));
  }
  const [html,product]=await Promise.all([page,source.product({linkId:linkId!,signal:request.signal},upstream)]);
  if(product.kind!=='product')throw Error('Unexpected public checkout response.');
  const art=product.images[0]&&counterProductImageUrl(product.linkId,product.images[0]);
  return new Response(renderShop(html,embedded?<ProductLanding linkId={product.linkId} product={product} embedded/>:<ShopJourney initialRoute={{kind:'product',linkId:product.linkId}} firstProduct={product}/>,product,
   product.name+' · Bankeiz',product.description,canonical,art),documentOptions('product:'+linkId,opts));
 }catch(cause){
  const unavailable=cause instanceof CounterProductError&&['merchant_counter_product_unavailable','merchant_counter_store_unavailable'].includes(cause.code);
  const message=unavailable?(username?'This store is unavailable.':'This offering is unavailable.'):'This page could not be opened.';
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bankeiz</title><main><h1>'+message+'</h1><a href="'+escape(canonical)+'">Try again</a></main></html>',
   {...(unavailable?documentOptions((username?'store:'+username:'product:'+linkId),opts):opts),status:unavailable?404:503});
 }
}
function documentOptions(selection:string,options:ResponseInit):ResponseInit{
 const headers=new Headers(options.headers);
 headers.set('X-Bankeiz-Shop-Document',selection);
 return {...options,headers};
}
function renderShop(html:string,view:React.ReactNode,state:unknown,title:string,description:string,canonical:string,art?:string|null){
 const metadata='<title>'+escape(title)+'</title><link rel="canonical" href="'+escape(canonical)+'">'+
  '<meta property="og:title" content="'+escape(title)+'">'+
  (description?'<meta name="description" content="'+escape(description.slice(0,280))+'"><meta property="og:description" content="'+escape(description.slice(0,280))+'">':'')+
  (art?.startsWith('https:')?'<meta property="og:image" content="'+escape(art)+'">':'');
 const serialized=JSON.stringify(state).replace(/</g,'\\u003c');
 return html.replace(/<title>[^<]*<\/title>/,()=>metadata)
  .replace(/<!-- shop-frame-start -->[\s\S]*?<!-- shop-frame-end -->/,()=>renderToString(view))
  .replace('</body>',()=>'<script type="application/json" id="bank-shop-first-frame">'+serialized+'</script></body>');
}
