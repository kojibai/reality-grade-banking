import {useCallback,useLayoutEffect,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,Check,ChevronRight,ClipboardList,Download,Package,Plus,Search,ShoppingBag,SlidersHorizontal,Star,Upload,X} from 'lucide-react';
import {BankMark} from '../../../components/BankMark';
import {formatMoney} from '../../../core/money';
import {calculateCart,lineAmount,parsePrice,parseQuantity,priceText,quantityText,type CounterOffering} from '../../../receiz/counter/domain';
import type {MerchantCounterController} from '../../../receiz/merchant-counter';
import type {CounterRegisterController} from '../../../receiz/counter/controller';
import {CounterItemEditor} from './CounterItemEditor';
import {CounterProductImage} from './CounterProductImage';
import {CounterImport} from './CounterImport';
import {CounterSaleDetail,CounterActivity} from './CounterActivity';
import './counter-register.css';
import type {RecordProofExportInput} from '../../../receiz/record-proof-export';
type Page='items'|'cart'|'custom'|'edit'|'options'|'import'|'drafts'|'sale';
type Props={initialView?:'activity';sealRecordExport?:(input:RecordProofExportInput)=>Promise<File>;counter:MerchantCounterController;onBack():void;onCheckout():void;visible?:boolean;};
const money=(cents:string)=>formatMoney(cents);
export default function CounterRegister({counter,onBack,onCheckout,visible=true,sealRecordExport,initialView}:Props){
 const[api,setApi]=useState<CounterRegisterController|null>(null),[state,setState]=useState<ReturnType<CounterRegisterController['snapshot']>|null>(null),[tab,setTab]=useState<'sell'|'items'|'activity'>(initialView??'sell'),[page,setPage]=useState<Page>('items'),[query,setQuery]=useState(''),[category,setCategory]=useState('all:'),[limit,setLimit]=useState(60),[error,setError]=useState(''),[busy,setBusy]=useState(false),[selected,setSelected]=useState<CounterOffering|null>(null),[selectedVariant,setSelectedVariant]=useState(''),[selectedOptions,setSelectedOptions]=useState<string[]>([]),[saleId,setSaleId]=useState(''),[retry,setRetry]=useState(0);
 const [blocked,setBlocked]=useState<ReadonlySet<symbol>>(()=>new Set());
 const block=useCallback((field:symbol,invalid:boolean)=>setBlocked(previous=>{
  if(previous.has(field)===invalid)return previous;
  const next=new Set(previous);
  if(invalid)next.add(field);else next.delete(field);
  return next;
 }),[]);
 const guard=useRef(false),active=useRef(true),generation=useRef(0),region=useRef<HTMLElement>(null),positions=useRef(new Map<string,number>());
 useLayoutEffect(()=>{if(!visible)return;const dialog=region.current?.closest('dialog');if(!dialog)return;const key=page==='items'?tab:page;dialog.scrollTop=page==='items'?positions.current.get(key)??0:0;return()=>{positions.current.set(key,dialog.scrollTop);};},[page,tab,visible,!!api]);
 useEffect(()=>{let live=true,unsubscribe:(()=>void)|undefined;generation.current++;active.current=true;guard.current=false;setBusy(false);setError('');void counter.register().then(async c=>{await c.ready;if(!live)return;setApi(c);setState(c.snapshot());unsubscribe=c.subscribe(()=>{if(live)setState(c.snapshot());});if(!initialView)await c.sync();}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Your saved register could not be opened.');});return()=>{live=false;generation.current++;active.current=false;unsubscribe?.();};},[counter,retry,initialView]);
 async function refreshActivity(signal:AbortSignal){
  if(!api)return;
  await api.sync(true,true);
  const view=counter.snapshot();
  const unresolved=view.sales.filter(sale=>sale.requestStatus!=='cancelled'&&!sale.receipts.length).map(sale=>sale.request.saleId);
  if(unresolved.length)await counter.check(signal,unresolved);
 }
 useEffect(()=>{
  if(!api||!visible||tab!=='activity'||page!=='items')return;
  const abort=new AbortController();
  void refreshActivity(abort.signal).catch(()=>{});
  return()=>abort.abort();
 },[api,counter,visible,tab,page]);
 const items=state?.items??[],cart=state?.cart,amounts=useMemo(()=>cart?calculateCart(cart):null,[cart]);
 const indexed=useMemo(()=>items.map(item=>({item,text:[item.name,item.category,...(item.details?.tags??[]),...(item.details?.categories??[]),item.details?.brand??'',...item.variants.flatMap(v=>[v.name,v.sku,v.barcode])].join(' ').toLowerCase()})),[items]),categories=useMemo(()=>[...new Set(items.filter(i=>!i.archived).flatMap(i=>[i.category,...i.details?.categories??[]]))],[items]);
 const filtered=useMemo(()=>{const q=query.toLowerCase().trim();return indexed.filter(({item,text})=>(tab==='items'||!item.archived)&&(!q||text.includes(q))&&(category==='all:'||category==='starred:'&&item.favorite||category.startsWith('category:')&&(item.category===category.slice(9)||item.details?.categories?.includes(category.slice(9))))).map(r=>r.item);},[indexed,query,category,tab]);
 async function act(work:()=>Promise<unknown>){if(guard.current)return;const ticket=generation.current;guard.current=true;setBusy(true);setError('');try{await work();}catch(e){if(active.current&&ticket===generation.current)setError(e instanceof Error?e.message:'Your changes are kept. Please try again.');}finally{if(ticket===generation.current){guard.current=false;if(active.current)setBusy(false);}}}
 function go(next:Page){setPage(next);setError('');}
 function pick(item:CounterOffering){if(tab==='items'){setSelected(item);go('edit');return;}if(item.variants.length>1||item.modifiers.length){setSelected(item);setSelectedVariant(item.variants[0].id);setSelectedOptions([]);go('options');return;}void act(()=>api!.add(item.id,item.variants[0].id,[]));}
 const back=()=>{if(page!=='items'){go('items');return;}void act(async()=>{const ticket=generation.current;if(api?.canExit?.()!==true)await api?.flush();if(active.current&&ticket===generation.current)onBack();});};
 if(!state||!api||tab!=='activity'&&!state.synced&&!state.items.length&&!state.catalogRevision)return <section ref={region} className="counter-register"><button className="register-back" onClick={onBack}><ArrowLeft size={18}/>Counter</button><div className="register-empty"><BankMark/><h2>Your register</h2><p>{error||'Opening your saved offerings…'}</p>{error&&<button className="secondary-button" onClick={()=>{setError('');setRetry(n=>n+1);}}>Try again</button>}</div></section>;
 return <section ref={region} className="counter-register" aria-label="Counter register" hidden={!visible}>
  <header className="register-heading"><button type="button" className="register-icon" aria-label={page==='items'?'Back to Counter':'Back to register'} onClick={back}><ArrowLeft size={20}/></button><div><small>YOUR COUNTER</small><h2>{page==='cart'?'Current sale':page==='custom'?'Custom item':page==='edit'?'Offering':page==='options'?selected?.name:page==='import'?'Import offerings':page==='drafts'?'Saved carts':page==='sale'?'Sale details':'Your register'}</h2></div><span className="register-bank"><BankMark/></span></header>
  {page==='items'&&<nav className="register-tabs" aria-label="Register views">{(['sell','items','activity']as const).map(value=><button type="button" key={value} aria-current={tab===value?'page':undefined} onClick={()=>{setTab(value);setLimit(60);setQuery('');setCategory('all:');setError('');}}>{value==='sell'?'Sell':value==='items'?'Items':'Activity'}</button>)}</nav>}
  {page==='items'&&tab!=='activity'&&<><div className="register-section-head"><div><h3>{tab==='sell'?'Start a sale.':'Your offerings'}</h3><p>{tab==='sell'?'Tap an item to add it.':`${items.filter(i=>!i.archived).length.toLocaleString()} active offerings`}</p></div><button className="register-icon" aria-label="Import offerings" onClick={()=>go('import')}><Upload size={19}/></button><button className="register-icon" aria-label="Add offering" onClick={()=>{setSelected(null);go('edit');}}><Plus size={21}/></button></div><label className="register-search"><Search size={18}/><input aria-label="Find an offering or scan a barcode" placeholder="Find an item or scan a barcode" value={query} onChange={e=>{setQuery(e.target.value);setLimit(60);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();const exact=items.filter(i=>!i.archived).flatMap(i=>i.variants.filter(v=>v.barcode===query||v.sku===query).map(v=>({i,v})));if(exact.length===1){const match=exact[0];if(match.i.modifiers.length)pick(match.i);else void act(async()=>{await api.add(match.i.id,match.v.id,[]);setQuery('');});}}}}/></label><div className="register-categories">{[{id:'all:',label:'All items'},{id:'starred:',label:'Starred'},...categories.map(label=>({id:'category:'+label,label}))].map(c=><button key={c.id} aria-pressed={category===c.id} onClick={()=>{setCategory(c.id);setLimit(60);}}>{c.id==='starred:'&&<Star size={12}/>} {c.label}</button>)}</div>
  {!filtered.length?<div className="register-empty"><Package size={32}/><h3>{items.length?'Nothing matches yet.':'Make it your own.'}</h3><p>{items.length?'Try another name, SKU or category.':'Add what you sell, or bring an export from your existing system.'}</p><button className="primary-button" onClick={()=>{setSelected(null);go('edit');}}>Add an offering<Plus size={16}/></button><button className="register-text" onClick={()=>go('import')}><Upload size={15}/>Import CSV, Excel or JSON</button></div>:tab==='sell'?<div className="register-grid">{filtered.slice(0,limit).map(item=>{const available=item.variants.some(v=>v.stockMicros===null||BigInt(v.stockMicros)>0n),low=item.variants.some(v=>v.stockMicros!==null&&BigInt(v.stockMicros)<=BigInt(v.lowStockMicros));return <button type="button" key={item.id} className="register-tile" aria-label={`Add ${item.name} to sale`} disabled={busy||!!state.pendingCheckout||!available} onClick={()=>pick(item)}><span className="register-tile-mark" data-kind={item.kind} data-image={!!item.details?.images?.[0]}>{item.details?.images?.[0]?<CounterProductImage api={api} source={item.details.images[0].source} alt={item.details.images[0].alt||item.name}/>:item.kind==='service'?<SlidersHorizontal size={23}/>:<ShoppingBag size={23}/>}</span><strong>{item.name}</strong><span>{item.variants.length>1?'From ':''}{money(item.variants.reduce((min,v)=>BigInt(v.priceUsdCents)<BigInt(min)?v.priceUsdCents:min,item.variants[0].priceUsdCents))}</span>{!available?<small className="register-low">Out of stock</small>:low?<small className="register-low">Low stock</small>:<small>{item.category}</small>}</button>;})}</div>:<div className="register-item-list">{filtered.slice(0,limit).map(item=><button type="button" key={item.id} onClick={()=>pick(item)}><span className="register-list-mark"><Package size={19}/></span><span><strong>{item.name}</strong><small>{item.archived?'Archived':item.category} · {item.variants.length>1?`${item.variants.length} variants`:item.variants[0].stockMicros===null?'Stock not tracked':`${quantityText(item.variants[0].stockMicros)} ${item.unit} available`}</small></span><span>{money(item.variants[0].priceUsdCents)}</span><ChevronRight size={15}/></button>)}</div>}
  {filtered.length>limit&&<button className="register-text" onClick={()=>setLimit(n=>n+60)}>Show more offerings</button>}
  <div className="register-shortcuts"><button onClick={()=>go('custom')}><Plus size={16}/>Custom item</button><button onClick={()=>go('drafts')}><ClipboardList size={16}/>Saved carts{state.drafts.length>0?` · ${state.drafts.length}`:''}</button><button onClick={()=>{void import('../../../receiz/counter/import').then(({catalogCsv})=>download('offerings.csv',catalogCsv(items),'text/csv'));}} aria-label="Export offerings"><Download size={16}/></button></div>
  {!!cart?.lines.length&&<button className="register-checkout-bar" aria-label="Review current sale" onClick={()=>go('cart')}><span><ShoppingBag size={18}/>{cart.lines.length} {cart.lines.length===1?'item':'items'}</span><strong>Review sale · {money(amounts!.totalUsdCents)}<ArrowUpRight size={17}/></strong></button>}</>}
  {page==='items'&&tab==='activity'&&<CounterActivity counter={counter} sales={state.sales} busy={busy} onRefresh={()=>void act(()=>refreshActivity(AbortSignal.timeout(15000)))} onOpen={id=>{setSaleId(id);go('sale');}}/>}
  {page==='cart'&&cart&&<><fieldset className="register-cart-fields" disabled={busy||!!state.pendingCheckout}><div className="register-cart-lines">{cart.lines.map(line=><article key={line.id}><div><strong>{line.name}</strong><small>{[line.variantName,...line.modifiers.map(m=>m.name)].filter(v=>v&&v!=='Standard').join(' · ')}</small><span>{money(lineAmount(line))}</span></div><QuantityInput label={`Quantity of ${line.name}`} value={line.quantityMicros} block={block} onCommit={quantity=>api.quantity(line.id,quantity)}/><button className="register-icon" aria-label={`Remove ${line.name}`} onClick={()=>void act(()=>api.quantity(line.id,'0'))}><X size={16}/></button></article>)}</div><div className="register-cart-notes"><label>Customer, table or reference<input value={cart.customer} maxLength={200} placeholder="Optional" onChange={e=>api.updateCart({...cart,customer:e.target.value})}/></label><label>Order type<select value={cart.fulfillment} onChange={e=>api.updateCart({...cart,fulfillment:e.target.value as typeof cart.fulfillment})}><option value="takeaway">Takeaway</option><option value="dine-in">Dine in</option><option value="delivery">Delivery</option><option value="service">Service</option></select></label><details className="register-details"><summary>Discount, tax, tip and notes<ChevronRight size={15}/></summary><CounterAdjustments api={api} block={block}/></details></div><CounterTotals amounts={amounts!}/></fieldset>{state.pendingCheckout&&<p className="register-muted">This checkout is saved. Resume it to confirm the same sale before changing its items.</p>}<button className="primary-button register-wide" disabled={busy||!cart.lines.length||blocked.size>0} onClick={()=>void act(async()=>{await api.checkout();go('items');onCheckout();})}>{busy?'Saving checkout…':state.pendingCheckout?'Resume saved checkout':`Create checkout · ${money(amounts!.totalUsdCents)}`}<ArrowUpRight size={18}/></button>{state.pendingCheckout&&<button className="register-text" disabled={busy} onClick={()=>void act(async()=>{const status=await api.cancelPending();if(status==='paid'){go('items');onCheckout();}})}>Cancel saved checkout</button>}<div className="register-shortcuts"><button disabled={busy||!!state.pendingCheckout||blocked.size>0} onClick={()=>void act(async()=>{await api.saveDraft(cart.customer);go('items');})}>Save cart for later</button><button disabled={busy||!!state.pendingCheckout} onClick={()=>{api.clearCart();go('items');}}>Clear cart</button></div></>}
  {page==='custom'&&<CustomLine busy={busy} onSave={(name,price,save)=>void act(async()=>{await api.custom(name,price,save);go('items');})}/>}
  {page==='edit'&&<CounterItemEditor item={selected} busy={busy} categories={categories} api={api} onSave={(item,reason)=>void act(async()=>{await api.saveItem(item,reason,selected);go('items');})}/>}
  {page==='import'&&<CounterImport items={items} busy={busy} onApply={plan=>act(async()=>{await api.import(plan);go('items');})}/>}
  {page==='options'&&selected&&<><p className="register-muted">Choose their options.</p><div className="register-option-list">{selected.variants.map(v=><button key={v.id} aria-pressed={selectedVariant===v.id} onClick={()=>setSelectedVariant(v.id)} disabled={v.stockMicros==='0'}><span>{v.name}</span><strong>{money(v.priceUsdCents)}</strong>{selectedVariant===v.id&&<Check size={18}/>}</button>)}</div>{selected.modifiers.map(group=><fieldset className="register-modifiers" key={group.id}><legend>{group.name}<small>{group.required?'Choose at least one':'Optional'} · up to {group.max}</small></legend>{group.options.map(o=><label key={o.id}><input type="checkbox" checked={selectedOptions.includes(o.id)} onChange={e=>setSelectedOptions(s=>e.target.checked?group.max===1?[...s.filter(id=>!group.options.some(x=>x.id===id)),o.id]:[...s,o.id]:s.filter(id=>id!==o.id))}/><span>{o.name}</span><strong>{BigInt(o.priceUsdCents)>0n?`+${money(o.priceUsdCents)}`:'Included'}</strong></label>)}</fieldset>)}<button className="primary-button register-wide" disabled={busy} onClick={()=>void act(async()=>{await api.add(selected.id,selectedVariant,selectedOptions);go('items');})}>Add to sale<Plus size={18}/></button></>}
  {page==='drafts'&&<>{state.drafts.length?state.drafts.map(d=><article className="register-draft" key={d.id}><button onClick={()=>void act(async()=>{await api.restoreDraft(d.id);go('cart');})}><strong>{d.name}</strong><small>{d.cart.lines.length} items · {money(calculateCart(d.cart).totalUsdCents)}</small></button><button className="register-icon" aria-label={`Remove ${d.name}`} onClick={()=>void act(()=>api.removeDraft(d.id))}><X size={16}/></button></article>):<div className="register-empty"><ClipboardList size={30}/><h3>A place for the next order.</h3><p>Save a cart while you help someone else. Its details stay together.</p></div>}</>}
  {page==='sale'&&<CounterSaleDetail key={saleId} counter={counter} sealRecordExport={sealRecordExport} register={api} sale={state.sales.find(s=>s.request.saleId===saleId)} saleId={saleId} onShowCheckout={()=>void act(async()=>{await counter.select(saleId);onCheckout();})}/>}
  {(error||state.notice||state.needsSync)&&<p className="register-error" role="status">{error||state.notice||'Update stock before creating another checkout.'}{(state.needsSync||error.includes('changed'))&&<button className="register-text" onClick={()=>void act(()=>api.sync(true))}>Update catalog</button>}</p>}
 </section>;
}
function CustomLine({busy,onSave}:{busy:boolean;onSave(name:string,price:string,save:boolean):void}){const[name,setName]=useState(''),[price,setPrice]=useState(''),[save,setSave]=useState(false),[error,setError]=useState('');return <form className="register-form" onSubmit={e=>{e.preventDefault();try{onSave(name,parsePrice(price),save);}catch(e){setError((e as Error).message);}}}><label>What are you selling?<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)} placeholder="Item or service name"/></label><label>Price (USD)<input required inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)} placeholder="0.00"/></label><label className="register-check"><input type="checkbox" checked={save} onChange={e=>setSave(e.target.checked)}/>Save for next time</label>{error&&<p role="alert">{error}</p>}<button className="primary-button" disabled={busy}>Add to sale<Plus size={17}/></button></form>;}
type BlockField=(field:symbol,invalid:boolean)=>void;

// A rejected draft still appears in its input. Never sell or save the older
// amount behind it, even when another field succeeds in the meantime.
function useCartField(block:BlockField){
 const [field]=useState(()=>Symbol()),[error,setError]=useState('');
 useLayoutEffect(()=>()=>block(field,false),[block,field]);
 function apply(change:()=>void){
  try{change();setError('');block(field,false);}
  catch(cause){setError((cause as Error).message);block(field,true);}
 }
 return {apply,error};
}

function CounterAdjustments({api,block}:{api:CounterRegisterController;block:BlockField}){
 const cart=api.snapshot().cart;
 const [discount,setDiscount]=useState(priceText(cart.discount.value)),[kind,setKind]=useState(cart.discount.kind);
 const [tip,setTip]=useState(priceText(cart.tipUsdCents)),[tax,setTax]=useState(priceText(cart.taxRateBps));
 const reduction=useCartField(block),rate=useCartField(block),gratuity=useCartField(block);
 function applyDiscount(nextKind:typeof kind){
  reduction.apply(()=>{
   const current=api.snapshot().cart,value=parsePrice(discount||'0');
   if(current.discount.value!==value||current.discount.kind!==nextKind)api.updateCart({...current,discount:{kind:nextKind,value}});
  });
 }
 function applyAmount(key:'taxRateBps'|'tipUsdCents',raw:string){
  const current=api.snapshot().cart,value=parsePrice(raw||'0');
  if(current[key]!==value)api.updateCart({...current,[key]:value});
 }
 return <div className="register-form">
  <label>Discount<select value={kind} onChange={e=>{const next=e.target.value as typeof kind;setKind(next);applyDiscount(next);}}>
   <option value="amount">Amount (USD)</option><option value="percent">Percentage</option>
  </select><input inputMode="decimal" aria-invalid={!!reduction.error} value={discount} onChange={e=>setDiscount(e.target.value)} onBlur={()=>applyDiscount(kind)}/></label>
  {reduction.error&&<p className="register-error" role="alert">{reduction.error}</p>}
  <label>Tax (%)<input inputMode="decimal" aria-invalid={!!rate.error} value={tax} onChange={e=>setTax(e.target.value)} onBlur={()=>rate.apply(()=>applyAmount('taxRateBps',tax))}/></label>
  {rate.error&&<p className="register-error" role="alert">{rate.error}</p>}
  <label className="register-check"><input type="checkbox" checked={cart.taxIncluded} onChange={e=>api.updateCart({...api.snapshot().cart,taxIncluded:e.target.checked})}/>Prices include this tax</label>
  <label>Tip (USD)<input inputMode="decimal" aria-invalid={!!gratuity.error} value={tip} onChange={e=>setTip(e.target.value)} onBlur={()=>gratuity.apply(()=>applyAmount('tipUsdCents',tip))}/></label>
  {gratuity.error&&<p className="register-error" role="alert">{gratuity.error}</p>}
  <label>Order notes<textarea rows={2} maxLength={2000} value={cart.note} onChange={e=>api.updateCart({...api.snapshot().cart,note:e.target.value})}/></label>
 </div>;
}
export function CounterTotals({amounts}:{amounts:ReturnType<typeof calculateCart>}){return <dl className="register-totals"><div><dt>Items</dt><dd>{money(amounts.subtotalUsdCents)}</dd></div>{amounts.discountUsdCents!=='0'&&<div><dt>Discount</dt><dd>−{money(amounts.discountUsdCents)}</dd></div>}{amounts.taxUsdCents!=='0'&&<div><dt>Tax</dt><dd>{money(amounts.taxUsdCents)}</dd></div>}{amounts.tipUsdCents!=='0'&&<div><dt>Tip</dt><dd>{money(amounts.tipUsdCents)}</dd></div>}<div className="register-total"><dt>Total</dt><dd>{money(amounts.totalUsdCents)}</dd></div></dl>;}
export function download(name:string,source:string,type='application/json'){const url=URL.createObjectURL(new Blob([source],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

function QuantityInput({label,value,block,onCommit}:{label:string;value:string;block:BlockField;onCommit(v:string):Promise<void>}){
 const [draft,setDraft]=useState(quantityText(value)),[error,setError]=useState(''),[pending,setPending]=useState(false);
 const [field]=useState(()=>Symbol()),mounted=useRef(false);
 useLayoutEffect(()=>{
  mounted.current=true;
  return ()=>{mounted.current=false;block(field,false);};
 },[block,field]);
 useEffect(()=>setDraft(quantityText(value)),[value]);
 async function commit(){
  try{
   const quantity=parseQuantity(draft,true);
   if(quantity!==value){
    block(field,true);setPending(true);
    await onCommit(quantity);
   }
   setError('');block(field,false);
  }catch(cause){if(mounted.current){setError((cause as Error).message);block(field,true);}}
  finally{setPending(false);}
 }
 return <label><span className="sr-only">{label}</span>
  <input inputMode="decimal" aria-invalid={!!error} aria-label={label} value={draft} readOnly={pending} onChange={e=>setDraft(e.target.value)} onBlur={()=>void commit()}/>
  {error&&<span className="register-error" role="alert">{error}</span>}
 </label>;
}
