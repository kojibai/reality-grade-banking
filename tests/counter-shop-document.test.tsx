import {expect,it,vi} from 'vitest';
import {handleCounterShopDocument} from '../server/counter-shop-document';
import {CounterProductError,type CounterProductPreview,type CounterStorePage} from '../src/receiz/counter/product-checkout';
import {defaultStorefrontSettings} from '../src/receiz/counter/storefront-settings';

const link='10000000-0000-4000-8000-000000000008';
const attempt='10000000-0000-4000-8000-000000000009';
const product:CounterProductPreview={
 kind:'product',linkId:link,username:'merchant',seller:'Maya Studio',name:'Archive Edition',variantName:'Glass',
 description:'A held view </script> keeps its markup.',available:true,basis:'a'.repeat(64),
 amountUsdCents:'4800',unitPriceUsdCents:'4800',taxable:false,taxRateBps:'0',taxIncluded:false,
 modifiers:[],images:[{source:'https://merchant.example/archive.webp',alt:'Archive Edition'}],
 information:{brand:'Maya Studio',ingredients:'Glass',allergens:'',prepMinutes:'',durationMinutes:'',shippingRequired:false},
};
const store:CounterStorePage={username:'merchant',seller:'Maya Studio',bio:'Objects and editions.',avatarUrl:null,
 bannerUrl:'https://merchant.example/banner.webp',offers:[{...product,itemId:'archive',category:'Editions',image:product.images[0]}],nextCursor:null};
function fixture(){
 return {
  template:vi.fn(async()=>'<html><head><title>Bankeiz</title></head><body><!-- shop-frame-start -->Opening<!-- shop-frame-end --></body></html>'),
  product:vi.fn(async()=>product),store:vi.fn(async()=>store),
 };
}

it('renders the published product and storefront in the initial document from one projection each',async()=>{
 const reads=fixture();
 const page=await handleCounterShopDocument(new Request('https://bankeiz.com/pay/product/'+link+'/?store=unrelated'),reads);
 const html=await page.text();
 expect(html).toContain('<h1>Archive Edition</h1>');
 expect(html).toMatch(/class="shop-brand"><svg[^]*?<\/svg><\/a>/);
 expect(html).toContain('Powered by Bankeiz');
 expect(html).toContain('Visit store');
 expect(html).toContain('$48.00');
 expect(html).toContain('https://merchant.example/archive.webp');
 expect(html).toContain('bank-shop-first-frame');
 expect(html).toContain('\\u003c/script>');
 expect(html).not.toContain('Opening');
 expect(reads.product).toHaveBeenCalledOnce();
 expect(reads.store).not.toHaveBeenCalled();

 const embedded=await handleCounterShopDocument(new Request('https://bankeiz.com/api/shop?store=merchant&embed=1'),reads);
 expect(embedded.headers.has('Content-Security-Policy')).toBe(false);
 const shop=await embedded.text();
 expect(shop).toContain('<h1>Maya Studio</h1>');
 expect(shop).toContain('/pay/product/'+link+'/');
 expect(shop).toContain('target="_blank"');
 expect(shop).not.toContain('Powered by Bankeiz');
 expect(reads.store).toHaveBeenCalledOnce();
 expect(reads.product).toHaveBeenCalledOnce();
});

it('keeps saved checkout entry independent of the listing and refuses ambiguous rewrite parameters',async()=>{
 const reads=fixture();
 reads.product.mockRejectedValue(new CounterProductError('merchant_counter_product_unavailable'));
 const order=await handleCounterShopDocument(new Request('https://bankeiz.com/api/shop?product='+link+'&order='+attempt),reads);
 expect(order.status).toBe(200);
 expect(order.headers.has('x-bankeiz-shop-document')).toBe(false);
 expect(await order.text()).toContain('Opening');
 expect(reads.product).not.toHaveBeenCalled();

 expect((await handleCounterShopDocument(new Request('https://bankeiz.com/api/shop?product='+link+'&store=merchant'),reads)).status).toBe(404);
 expect(reads.store).not.toHaveBeenCalled();
 expect(reads.product).not.toHaveBeenCalled();
 expect((await handleCounterShopDocument(new Request('https://bankeiz.com/api/shop?product='+link),reads)).status).toBe(404);
});

it('renders an eligible seller with an empty product area and keeps a refused profile out of the document',async()=>{
 const reads=fixture();
 reads.store.mockResolvedValueOnce({...store,offers:[],ownerUid:'10000000-0000-4000-8000-000000000002'});
 const page=await handleCounterShopDocument(new Request('https://bankeiz.com/shop/merchant/'),reads);
 expect(page.status).toBe(200);
 expect(page.headers.get('x-bankeiz-shop-document')).toBe('store:merchant');
 const html=await page.text();
 expect(html).toContain('Maya Studio');
 expect(html).toContain('Objects and editions.');
 expect(html).toContain('banner.webp');
 expect(html).toContain('No products are available yet.');
 expect(html).not.toContain('/#account/store/10000000-0000-4000-8000-000000000002');
 expect(html).not.toContain('Manage this store');
 expect(html).toContain('Powered by Bankeiz');
 expect(html).not.toContain('shop-grid');
 expect(html).not.toContain('Archive Edition');
 expect(reads.product).not.toHaveBeenCalled();

 reads.store.mockRejectedValueOnce(new CounterProductError('merchant_counter_product_unavailable'));
 const refusal=await handleCounterShopDocument(new Request('https://bankeiz.com/shop/private/'),reads);
 expect(refusal.status).toBe(404);
 expect(refusal.headers.get('x-bankeiz-shop-document')).toBe('store:private');
 expect(await refusal.text()).not.toContain('bank-shop-first-frame');
});

it('uses the chosen store layout, publication controls, and the existing booking and Twin entrances',async()=>{
 const reads=fixture(),ownerUid='10000000-0000-4000-8000-000000000002';
 const settings={...defaultStorefrontSettings,layout:'appointments' as const,headline:'Reserve a studio visit',products:false,bookings:true,twin:true};
 const profile={userId:ownerUid,createdAt:null,creationKaiMicroPulse:null,creationKaiSource:null,location:null,websiteUrl:'https://maya.example/shop',bookingEnabled:true};
 const configured={...store,ownerUid,storefront:settings,profile};
 reads.store.mockResolvedValueOnce(configured).mockResolvedValueOnce({...configured,profile:{...profile,bookingEnabled:false},storefront:{...settings,twin:false}});
 const request=new Request('https://bankeiz.com/shop/merchant/');
 const html=await (await handleCounterShopDocument(request,reads)).text();
 expect(html).toContain('data-layout="appointments"');
 expect(html).toContain('Reserve a studio visit');
 expect(html).toContain('href="/u/merchant/"');
 expect(html).not.toContain('href="https://maya.example/shop"');
 expect(html).toContain('https://bankeiz.com/book/merchant/');
 expect(html).toContain('https://receiz.com/world/embed/merchant');
 expect(html).not.toContain('class="shop-catalog"');
 const disabled=await (await handleCounterShopDocument(request,reads)).text();
 expect(disabled).not.toContain('https://bankeiz.com/book/merchant/');
 expect(disabled).not.toContain('https://receiz.com/world/embed/merchant');
});
