import {buildFixedSaleUrl,type FixedSale} from './fixed-checkout';
import {buildPaymentRequest,publicReceizId} from './payment-request';
import {buildCheckoutRequest} from './checkout-request';
import {counterProductEmbedUrl,counterProductUrl,counterStoreEmbedUrl,counterStoreUrl} from './counter/product-links';

const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
const checkoutButton=(url:string,label:string)=>`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 24px;border-radius:12px;background:#172b45;color:#fff;font:600 16px/1.4 system-ui,sans-serif;text-decoration:none">${escapeHtml(label)}</a>`;

/** Installation text only. No checkout, identity access, or financial execution. */
export function buildPaymentTools(coordinate:string,dollars?:string){
 const id=publicReceizId(coordinate);
 if(!id)throw Error('Use your confirmed public Receiz username.');
 const username=id.slice(0,-10),accountLink=buildPaymentRequest(username,dollars),hostedCheckoutLink=buildCheckoutRequest(username,dollars);
 return {
  username,accountLink,sendLink:accountLink,hostedCheckoutLink,
  externalCheckoutLink:`https://receiz.com/payments/${username}`,
  buttonHtml:checkoutButton(hostedCheckoutLink,`Pay @${username}`),
  // The current Receiz widget takes a username, not a fixed amount. Do not
  // invent data attributes or relabel its legacy token claim as native Notes.
  externalWidgetHtml:`<div class="receiz-pay-embed" data-username="${username}"></div>\n<script src="https://receiz.com/receiz-pay-embed.js" async></script>`,
 };
}

export function buildFixedPaymentTools(sale:FixedSale,options?:{counter?:boolean}){const hostedCheckoutLink=buildFixedSaleUrl(sale,options);return{hostedCheckoutLink,buttonHtml:checkoutButton(hostedCheckoutLink,`Pay @${sale.username}`)};}

export function buildProductPaymentTools(linkId:string,name:string){
 const hostedCheckoutLink=counterProductUrl(linkId);
 return {hostedCheckoutLink,buttonHtml:checkoutButton(hostedCheckoutLink,`Buy ${name}`),embedHtml:publicStoreEmbed(counterProductEmbedUrl(linkId),name,760)};
}

function publicStoreEmbed(url:string,title:string,height:number){
 return `<iframe src="${escapeHtml(url)}" title="${escapeHtml(title)}" width="100%" height="${height}" style="border:0" loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>`;
}

export function buildCounterStoreTools(username:string){
 const url=counterStoreUrl(username);
 return {url,embedHtml:publicStoreEmbed(counterStoreEmbedUrl(username),`@${username} on Bankeiz`,840)};
}
