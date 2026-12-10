import {parseCheckoutRequest,parseCheckoutReturn,parseProductCheckoutEntry} from '../receiz/checkout-request';
import {counterProductEmbedRoute} from '../receiz/counter/product-links';
export function checkoutEntry(href:string,origin:string,framed=false,sameOriginFrame=false){
 const url=new URL(href,origin),embedded=counterProductEmbedRoute(url.pathname);
 if(embedded&&url.origin===origin&&!url.search&&!url.hash)return{kind:'product-embed' as const,linkId:embedded};
 const returned=parseCheckoutReturn(href,origin);
 if(returned)return framed?{kind:'frame-return' as const,returned}:{kind:'checkout' as const,request:{username:returned.username},returned};
 const product=parseProductCheckoutEntry(href,origin);
 if(product&&(!framed||sameOriginFrame))return product;
 if(framed)throw Error('Open this payment in its own page.');
 const request=parseCheckoutRequest(href,origin);if(!request)throw Error('Open a valid Bankeiz payment link.');
 return{kind:'checkout' as const,request};
}
