import {readStorefrontSettingsState,type StorefrontSettings,type StorefrontSettingsState} from './storefront-settings';
import type {CounterFulfillment,FulfillmentUpdate} from './fulfillment';
import type {CounterRequestIndex} from './requests';
import {createFixedSale,readFixedSale,type FixedSale} from '../fixed-checkout';
import {applyCounterImport,type CounterImportPlan} from './import';
import {calculateCart,emptyCart,freezeLine,key,text,uint,validateCart,validateCatalog,type CounterAmounts,type CounterCart,type CounterOffering} from './domain';
export interface CounterCatalogDelta{revision:number;items:CounterOffering[];reserved:Record<string,string>;requests?:CounterRequestIndex[];}
export interface CounterRequestResult extends CounterCatalogDelta{status:'open'|'paid'|'cancelled';}
export interface CounterSale{request:FixedSale;cart:CounterCart;amounts:CounterAmounts;createdAt:string;status:'open'|'paid'|'cancelled';}
// A working cache, not the sale archive. Every registered cart remains in its
// exact private request; older bodies reopen on demand through savedSale().
const recentSales=(sale:CounterSale,sales:CounterSale[])=>[sale,...sales.filter(s=>s.request.digest!==sale.request.digest)].slice(0,100);
export interface CounterDraft{id:string;name:string;cart:CounterCart;updatedAt:string;}
export interface CounterRegisterState{storefront?:StorefrontSettingsState;schema:'bank.counter-register.v1';identityDigest:string;accountUid:string;revision:number;catalogRevision:number;items:CounterOffering[];reserved:Record<string,string>;cart:CounterCart;drafts:CounterDraft[];sales:CounterSale[];pendingCheckout?:CounterSale;}
export interface CounterCatalogTransport{
 read(afterRevision?:number,recoverRequests?:boolean):Promise<CounterCatalogDelta>;
 save(input:{expectedRevision:number;items:CounterOffering[];operationId:string;reason?:string}):Promise<CounterCatalogDelta>;
 open(input:{request:FixedSale;cart:CounterCart|null;expectedRevision:number}):Promise<CounterRequestResult>;
 cancel(request:FixedSale,afterRevision?:number):Promise<CounterRequestResult>;
 detail?(request:FixedSale):Promise<CounterSale|null>;
 readStorefront?():Promise<StorefrontSettingsState>;
 saveStorefront?(settings:StorefrontSettings,expectedRevision:number):Promise<StorefrontSettingsState>;
 readFulfillment?(saleDigest:string):Promise<CounterFulfillment|null>;
 saveFulfillment?(saleDigest:string,expectedRevision:number,update:FulfillmentUpdate):Promise<CounterFulfillment|null>;
 publishProduct?(itemId:string,variantId:string):Promise<string>;
 uploadImage?(file:File):Promise<{source:string;bytes:Uint8Array}>;
 image?(source:string):Promise<Uint8Array>;
}
export interface CounterRegisterDependencies{identityDigest:string;accountUid:string;username:string;assertCurrent():void;remote:CounterCatalogTransport;media?:{read(source:string):Promise<Uint8Array>;write(bytes:Uint8Array):Promise<string>};store:{read():Promise<unknown>;write(next:CounterRegisterState,expected:unknown):Promise<void>};checkout(request:FixedSale):Promise<void>;recoverRequests?(entries:CounterRequestIndex[]):Promise<void>;}
export function createCounterRegister(input:CounterRegisterDependencies){
 let state:CounterRegisterState={schema:'bank.counter-register.v1',identityDigest:input.identityDigest,accountUid:input.accountUid,revision:0,catalogRevision:0,items:[],reserved:{},cart:emptyCart(),drafts:[],sales:[]},retained:unknown=null,closed=false,notice='',synced=false,flight:Promise<void>|null=null,queuedRefresh:Promise<void>|null=null,tail=Promise.resolve(),timer:ReturnType<typeof setTimeout>|undefined,dirty=false,needsSync=false,loaded=false,pendingLocalWork=0;
 const imageBytes=new Map<string,Uint8Array>(),imageFlights=new Map<string,Promise<Uint8Array>>();let imageCacheSize=0;
 function rememberImage(source:string,bytes:Uint8Array){const old=imageBytes.get(source);imageCacheSize-=old?.byteLength??0;imageBytes.delete(source);imageBytes.set(source,bytes);imageCacheSize+=bytes.byteLength;while(imageCacheSize>8*1024*1024&&imageBytes.size>1){const first=imageBytes.keys().next().value!;imageCacheSize-=imageBytes.get(first)!.byteLength;imageBytes.delete(first);}}
 const listeners=new Set<()=>void>(),assert=()=>{input.assertCurrent();if(closed)throw Error('Counter is closed.');},publish=()=>{for(const listener of listeners)listener();};
 const snapshot=()=>({...state,notice,synced,needsSync});
 const ready=(async()=>{const raw=await input.store.read();assert();if(raw!==null&&raw!==undefined){const v=raw as CounterRegisterState;if(v.schema!=='bank.counter-register.v1'||v.identityDigest!==input.identityDigest||v.accountUid!==input.accountUid)throw Error('Counter identity does not match this account.');if(!Number.isSafeInteger(v.revision)||v.revision<0||!Number.isSafeInteger(v.catalogRevision)||v.catalogRevision<0||!Array.isArray(v.sales)||v.sales.length>10000||!Array.isArray(v.drafts)||v.drafts.length>1000)throw Error('Saved Counter is invalid.');validateCatalog(v.items);validateCart(v.cart);for(const d of v.drafts){if(!key(d.id)||!text(d.name,160)||!Number.isFinite(Date.parse(d.updatedAt)))throw Error('Saved cart is invalid.');validateCart(d.cart);}for(const sale of [...v.sales,...(v.pendingCheckout?[v.pendingCheckout]:[])]){validateCart(sale.cart);await readFixedSale(sale.request);if(sale.request.recipientUserId!==input.accountUid||!['open','paid','cancelled'].includes(sale.status)||!Number.isFinite(Date.parse(sale.createdAt))||JSON.stringify(calculateCart(sale.cart))!==JSON.stringify(sale.amounts)||sale.amounts.totalUsdCents!==sale.request.amountUsdCents)throw Error('Saved sale is invalid.');}validateReserved(v.reserved);if(v.storefront)v.storefront=readStorefrontSettingsState(v.storefront.revision,v.storefront.settings);state=v;retained=raw;}loaded=true;publish();})();void ready.catch(()=>{});
 function editableCart(){assert();if(state.pendingCheckout)throw Error('A checkout is pending. Resume it before changing this sale.');}
 function validateReserved(value:Record<string,string>){if(!value||typeof value!=='object'||Array.isArray(value)||Object.entries(value).some(([id,n])=>!key(id)||!uint(n)))throw Error('Stock response is invalid.');}
 async function persist(){assert();while(dirty){const captured=state,next={...captured,revision:captured.revision+1};await input.store.write(next,retained);assert();retained=next;if(state===captured){state=next;dirty=false;}else state={...state,revision:next.revision};notice='';publish();}}
 const local=<T,>(work:()=>Promise<T>):Promise<T>=>{pendingLocalWork++;try{return work().finally(()=>{pendingLocalWork--;});}catch(error){pendingLocalWork--;throw error;}};
 const serial=<T,>(work:()=>Promise<T>,mutation=true):Promise<T>=>{const enqueue=()=>{const run=tail.then(async()=>{await ready;assert();return work();});tail=run.then(()=>{},()=>{});return run;};return mutation?local(enqueue):enqueue();};
 function changed(next:CounterRegisterState){state=next;dirty=true;publish();}
 function soon(){clearTimeout(timer);timer=setTimeout(()=>{timer=undefined;void serial(persist).catch(()=>{notice='Your latest changes are not saved yet. Keep this Counter open and try again.';publish();});},250);}
 function applyDelta(delta:CounterCatalogDelta,full=false){if(!Number.isSafeInteger(delta.revision)||delta.revision<state.catalogRevision)throw Error('Catalog response is out of date.');validateCatalog(delta.items);validateReserved(delta.reserved);const patch=new Map(delta.items.map(item=>[item.id,item])),knownIds=new Set(state.items.map(i=>i.id)),items=full?delta.items:delta.items.length?[...state.items.map(item=>patch.get(item.id)??item),...delta.items.filter(item=>!knownIds.has(item.id))]:state.items;validateCatalog(items);changed({...state,catalogRevision:delta.revision,items,reserved:delta.reserved});}
 async function acceptStorefront(next:StorefrontSettingsState){
  if(state.storefront&&state.storefront.revision>=next.revision)return state.storefront;
  changed({...state,storefront:next});
  await persist();
  return next;
 }
 const api={ready,snapshot,
  async readFulfillment(request:FixedSale){
   await ready;assert();
   if(request.recipientUserId!==input.accountUid||!input.remote.readFulfillment)return null;
   const result=await input.remote.readFulfillment(request.digest);assert();return result;
  },
  async saveFulfillment(request:FixedSale,expectedRevision:number,update:FulfillmentUpdate){
   await ready;assert();
   if(request.recipientUserId!==input.accountUid||!input.remote.saveFulfillment)throw Error('Order fulfillment is unavailable.');
   const result=await input.remote.saveFulfillment(request.digest,expectedRevision,update);assert();
   if(!result)throw Error('Order fulfillment is unavailable.');
   return result;
  },
  async readStorefront(){
   await ready;assert();
   if(!input.remote.readStorefront)throw Error('Store settings are unavailable.');
   const next=await input.remote.readStorefront();
   return serial(()=>acceptStorefront(next),false);
  },
  saveStorefront(settings:StorefrontSettings,expectedRevision:number){
   return serial(async()=>{
    if(!input.remote.saveStorefront)throw Error('Store settings are unavailable.');
    return acceptStorefront(await input.remote.saveStorefront(settings,expectedRevision));
   });
  },
 canExit(){assert();return loaded&&!dirty&&pendingLocalWork===0&&!state.pendingCheckout;},subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},
  sync(force=false,recoverRequests=!synced):Promise<void>{if(flight){if(!force)return flight;return queuedRefresh??=(flight.catch(()=>{}).then(()=>{queuedRefresh=null;return api.sync(true,recoverRequests);}));}if(synced&&!force)return Promise.resolve();const run=serial(async()=>{const delta=await input.remote.read(synced?state.catalogRevision:state.catalogRevision||undefined,recoverRequests);assert();applyDelta(delta,state.catalogRevision===0);if(delta.requests)await input.recoverRequests?.(delta.requests);synced=true;needsSync=false;await persist();},false).catch(error=>{needsSync=true;notice='The latest stock update is unavailable. Your saved items and payments are kept.';publish();throw error;});flight=run;void run.finally(()=>{if(flight===run)flight=null;}).catch(()=>{});return run;},
  add(itemId:string,variantId:string,modifiers:string[],quantityMicros='1000000'){return serial(async()=>{editableCart();const item=state.items.find(i=>i.id===itemId);if(!item)throw Error('This item is unavailable.');const line=freezeLine(item,variantId,quantityMicros,modifiers);const matching=state.cart.lines.find(v=>v.itemId===line.itemId&&v.variantId===line.variantId&&v.unitPriceUsdCents===line.unitPriceUsdCents&&JSON.stringify(v.modifiers)===JSON.stringify(line.modifiers));let lines=matching?state.cart.lines.map(v=>v===matching?{...v,quantityMicros:(BigInt(v.quantityMicros)+BigInt(quantityMicros)).toString()}:v):[...state.cart.lines,line];const requested=lines.filter(v=>v.variantId===variantId).reduce((n,v)=>n+BigInt(v.quantityMicros),0n),variant=item.variants.find(v=>v.id===variantId)!;if(variant.stockMicros!==null&&requested>BigInt(variant.stockMicros))throw Error('There is not enough available stock for this quantity.');changed({...state,cart:validateCart({...state.cart,lines})});soon();});},
  custom(name:string,priceUsdCents:string,save=false){return serial(async()=>{editableCart();if(!text(name)||!name.trim()||!uint(priceUsdCents)||priceUsdCents==='0')throw Error('Enter a name and price.');let itemId:string|null=null,variantId:string|null=null;if(save){const item:CounterOffering={id:crypto.randomUUID(),name:name.trim(),category:'Uncategorized',kind:'item',unit:'each',favorite:false,archived:false,variants:[{id:crypto.randomUUID(),name:'Standard',priceUsdCents,sku:'',barcode:'',stockMicros:null,lowStockMicros:'0'}],modifiers:[]};applyDelta(await input.remote.save({expectedRevision:state.catalogRevision,items:[item],operationId:crypto.randomUUID()}));itemId=item.id;variantId=item.variants[0].id;}changed({...state,cart:validateCart({...state.cart,lines:[...state.cart.lines,{id:crypto.randomUUID(),itemId,variantId,name:name.trim(),variantName:'',unit:'each',unitPriceUsdCents:priceUsdCents,quantityMicros:'1000000',modifiers:[]}]})});await persist();});},
  quantity(id:string,quantityMicros:string){return serial(async()=>{editableCart();if(!uint(quantityMicros))throw Error('Enter a valid quantity.');const lines=quantityMicros==='0'?state.cart.lines.filter(l=>l.id!==id):state.cart.lines.map(l=>l.id===id?{...l,quantityMicros}:l);for(const item of state.items)for(const v of item.variants)if(v.stockMicros!==null&&lines.filter(l=>l.variantId===v.id).reduce((n,l)=>n+BigInt(l.quantityMicros),0n)>BigInt(v.stockMicros))throw Error('There is not enough available stock.');changed({...state,cart:validateCart({...state.cart,lines})});soon();});},
  updateCart(next:CounterCart){editableCart();changed({...state,cart:validateCart(next)});soon();},
  clearCart(){editableCart();changed({...state,cart:emptyCart()});soon();},
  saveItem(item:CounterOffering,reason?:string,basis?:CounterOffering|null){return serial(async()=>{if(basis!==undefined&&JSON.stringify(state.items.find(v=>v.id===item.id)??null)!==JSON.stringify(basis))throw Error('This offering changed. Reopen it to review the latest stock before saving.');validateCatalog([...state.items.filter(v=>v.id!==item.id),item]);applyDelta(await input.remote.save({expectedRevision:state.catalogRevision,items:[item],operationId:crypto.randomUUID(),reason}));await persist();});},
  publishProduct(itemId:string,variantId:string){return serial(async()=>{
   const item=state.items.find(row=>row.id===itemId);
   if(!item||item.archived||!item.variants.some(row=>row.id===variantId&&row.priceUsdCents!=='0'))throw Error('Choose a saved variant with a price.');
   if(!input.remote.publishProduct)throw Error('Buy links are temporarily unavailable.');
   const linkId=await input.remote.publishProduct(itemId,variantId);assert();return linkId;
  });},
  import(plan:CounterImportPlan){return serial(async()=>{const items=applyCounterImport(state.items,plan),before=new Map(state.items.map(i=>[i.id,JSON.stringify(i)])),changedItems=items.filter(i=>before.get(i.id)!==JSON.stringify(i));if(!changedItems.length)return;applyDelta(await input.remote.save({expectedRevision:state.catalogRevision,items:changedItems,operationId:crypto.randomUUID(),reason:'Catalog import'}));await persist();});},
  saveDraft(name:string){return serial(async()=>{editableCart();if(!state.cart.lines.length)throw Error('Add an item first.');if(state.drafts.length>=1000)throw Error('Finish or remove a saved cart first.');const draft={id:crypto.randomUUID(),name:name.trim().slice(0,160)||state.cart.customer||'Saved cart',cart:structuredClone(state.cart),updatedAt:new Date().toISOString()};changed({...state,drafts:[draft,...state.drafts],cart:emptyCart()});await persist();});},
  restoreDraft(id:string){return serial(async()=>{editableCart();const held=state.drafts.find(d=>d.id===id);if(!held)throw Error('Saved cart is unavailable.');if(state.cart.lines.length)throw Error('Save or clear this cart before opening another.');changed({...state,cart:structuredClone(held.cart),drafts:state.drafts.filter(d=>d.id!==id)});await persist();});},
  removeDraft(id:string){return serial(async()=>{changed({...state,drafts:state.drafts.filter(d=>d.id!==id)});await persist();});},
  checkout(){return local(()=>(needsSync?api.sync(true):Promise.resolve()).then(()=>serial(async()=>{const cart=structuredClone(validateCart(state.cart)),amounts=calculateCart(cart);if(!cart.lines.length||amounts.totalUsdCents==='0')throw Error('Add an item before checkout.');const sale:CounterSale=state.pendingCheckout??{request:await createFixedSale({schema:'bank.fixed-checkout.v1',saleId:crypto.randomUUID(),recipientUserId:input.accountUid,username:input.username,currency:'usd',amountUsdCents:amounts.totalUsdCents}),cart,amounts,createdAt:new Date().toISOString(),status:'open'};if(!state.pendingCheckout){changed({...state,pendingCheckout:sale});await persist();}const delta=await input.remote.open({request:sale.request,cart:sale.cart,expectedRevision:state.catalogRevision});assert();applyDelta(delta);changed({...state,sales:recentSales({...sale,status:delta.status},state.sales),cart:emptyCart(),pendingCheckout:undefined});await persist();if(delta.status!=='open')await input.recoverRequests?.([{request:sale.request,createdAt:sale.createdAt,status:delta.status}]);await input.checkout(sale.request);return sale;})));},
  cancelPending(){return serial(async()=>{const sale=state.pendingCheckout;if(!sale)throw Error('There is no pending checkout.');const delta=await input.remote.cancel(sale.request,state.catalogRevision);assert();if(delta.status!=='cancelled'&&delta.status!=='paid')throw Error('Checkout closure is unconfirmed. Your sale is kept.');applyDelta(delta);changed({...state,sales:recentSales({...sale,status:delta.status},state.sales),pendingCheckout:undefined,...(delta.status==='paid'?{cart:emptyCart()}:{})});await persist();await input.recoverRequests?.([{request:sale.request,createdAt:sale.createdAt,status:delta.status}]);if(delta.status==='paid')await input.checkout(sale.request);return delta.status;});},
  cancel(request:FixedSale){return serial(async()=>{const result=await input.remote.cancel(request,state.catalogRevision);assert();applyDelta(result);changed({...state,sales:state.sales.map(s=>s.request.digest===request.digest?{...s,status:result.status}:s)});await persist();return result.status;});},
  savedSale(request:FixedSale){return serial(async()=>{const held=state.sales.find(s=>s.request.digest===request.digest);if(held)return held;if(!input.remote.detail)return null;const sale=await input.remote.detail(request);assert();if(!sale)return null;await readFixedSale(sale.request);validateCart(sale.cart);if(sale.request.digest!==request.digest||sale.request.recipientUserId!==input.accountUid||calculateCart(sale.cart).totalUsdCents!==request.amountUsdCents)throw Error('Saved sale does not match its checkout.');changed({...state,sales:recentSales(sale,state.sales)});await persist();return sale;});},
  async uploadImage(file:File){await ready;assert();if(!input.remote.uploadImage)throw Error('Product image upload is unavailable.');const result=await input.remote.uploadImage(file);assert();const digest=await input.media?.write(result.bytes);if(digest&&result.source!==`sha256:${digest}`)throw Error('Product image fingerprint does not match.');rememberImage(result.source,result.bytes);return result.source;},
  productImage(source:string):Promise<Uint8Array>{assert();const cached=imageBytes.get(source);if(cached)return Promise.resolve(cached);const flight=imageFlights.get(source);if(flight)return flight;const digest=source.replace(/^sha256:/,'');if(!/^[a-f0-9]{64}$/.test(digest))return Promise.reject(Error('Invalid image source.'));const run=(async()=>{let bytes:Uint8Array|undefined;try{bytes=await input.media?.read(digest);}catch{/* A remote image is read only when it is not already held. */}if(!bytes){if(!input.remote.image)throw Error('Product image is unavailable.');bytes=await input.remote.image(source);assert();const stored=await input.media?.write(bytes);if(stored&&stored!==digest)throw Error('Product image fingerprint does not match.');}assert();rememberImage(source,bytes);return bytes;})();imageFlights.set(source,run);void run.finally(()=>imageFlights.delete(source)).catch(()=>{});return run;},
  flush(){clearTimeout(timer);timer=undefined;return serial(persist);},
  dispose(){clearTimeout(timer);closed=true;imageBytes.clear();imageFlights.clear();listeners.clear();},
 };
 return api;
}
export type CounterRegisterController=ReturnType<typeof createCounterRegister>;
