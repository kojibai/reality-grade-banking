import {lazy,Suspense,useEffect,useState} from 'react';
import {ArrowLeft,ArrowUpRight,Code2,Link2,Package,Plus,Receipt,Search,ShoppingBag,Store} from 'lucide-react';
import {CopyFeedbackIcon,useCopyFeedback} from '../../../components/CopyFeedback';
import type {OpenIdentity} from '../../../receiz/native-identity';
import {counterStoreUsername} from '../../../receiz/counter/product-links';
import {buildCounterStoreTools} from '../../../receiz/payment-tools';
import {profilePagePath,retainedPublicProfile,type PublicProfile} from '../../../receiz/public-profile';
import {readVerifiedOwnerProfileHeader} from '../../../receiz/profile-owner-header';
import {refreshPublishedStorefront} from '../../../checkout/shop-first-frame';
import type {CounterRegisterController} from '../../../receiz/counter/controller';
import type {CounterOffering} from '../../../receiz/counter/domain';
import {CounterItemEditor} from './CounterItemEditor';
import {CounterProductImage} from './CounterProductImage';
import {CounterProductShare} from './CounterProductShare';
import {StorefrontSettingsEditor} from './StorefrontSettingsEditor';
import './counter-register.css';
import './store-management.css';

const Orders=lazy(()=>import('../MerchantCounter').then(module=>({default:module.MerchantCounter})));
const ProfileEditor=lazy(()=>import('../ProfileEditor').then(module=>({default:module.ProfileEditor})));
const storeViews=[{id:'products',label:'Products',icon:Package},{id:'orders',label:'Orders',icon:Receipt},
 {id:'storefront',label:'Storefront',icon:Store}] as const;
type StoreView=(typeof storeViews)[number]['id'];
type StoreManagementProps={identity:OpenIdentity;username:string;onBack():void;backLabel?:string};

export default function StoreManagement(props:StoreManagementProps){
 return <StoreSession key={props.identity.binding.artifactSha256} {...props}/>;
}

function StoreSession({identity,username,onBack,backLabel='Receive'}:StoreManagementProps){
 const [view,setView]=useState<StoreView>('products');
 const [profile,setProfile]=useState<PublicProfile|null>(null);
 const [api,setApi]=useState<CounterRegisterController|null>(null);
 const [items,setItems]=useState<CounterOffering[]>([]);
 const [selected,setSelected]=useState<string|null>(null);
 const [editing,setEditing]=useState<CounterOffering|null|undefined>(undefined);
 const [query,setQuery]=useState(''),[limit,setLimit]=useState(50),[retry,setRetry]=useState(0);
 const [working,setWorking]=useState(false),[opening,setOpening]=useState(true),[error,setError]=useState('');
 const [copyFallback,setCopyFallback]=useState<'link'|'embed'|null>(null);
 const validUsername=counterStoreUsername(username);
 const tools=validUsername?buildCounterStoreTools(username):null;
 const feedback=useCopyFeedback(tools?.url??''),embedFeedback=useCopyFeedback(tools?.embedHtml??'');

 useEffect(()=>{
  if(!validUsername||view!=='storefront')return;
  const refresh=()=>refreshPublishedStorefront(username);
  window.addEventListener('bankeiz:profile-updated',refresh);
  return()=>window.removeEventListener('bankeiz:profile-updated',refresh);
 },[username,view,validUsername]);

 useEffect(()=>{
  let current=true,unsubscribe:(()=>void)|undefined;
  setOpening(true);setError('');
  void (async()=>{
   if(!identity.merchantCounter)throw Error('Open your Counter to manage your store.');
   const counter=await identity.merchantCounter(),register=await counter.register();
   await register.ready;
   if(!current)return;
   const update=()=>{if(current)setItems(register.snapshot().items);};
   setApi(register);update();unsubscribe=register.subscribe(update);
   if(!register.snapshot().synced)await register.sync();
  })().catch(cause=>{if(current)setError(cause instanceof Error&&cause.message.trim()&&!/^\s*\{\s*\}\s*$/.test(cause.message)?cause.message:'Your saved products could not be opened.');})
   .finally(()=>{if(current)setOpening(false);});
  return()=>{current=false;unsubscribe?.();};
 },[identity,retry]);

 const active=items.find(item=>item.id===selected),categories=[...new Set(items.map(item=>item.category))];
 const products=items.filter(item=>!item.archived&&item.name.toLowerCase().includes(query.trim().toLowerCase()));
 const back=()=>{
  if(profile){setProfile(null);return;}
  if(editing!==undefined){setEditing(undefined);return;}
  if(selected){setSelected(null);return;}
  onBack();
 };

 function openBranding(){
  const owner=identity.walletReceivingAddress?.()??null;
  const held=retainedPublicProfile(username);
  if(held&&held.userId===owner){setProfile(held);return;}
  const header=readVerifiedOwnerProfileHeader(identity,owner);
  if(header&&header.username===username){setProfile({...header,items:[],nextCursor:null});return;}
  if(tools)dispatchEvent(new CustomEvent('bankeiz:navigate-public',{detail:{path:profilePagePath(username)}}));
 }

 async function copyStore(kind:'link'|'embed'){
  if(!tools)return;
  setCopyFallback(null);
  try{await navigator.clipboard.writeText(kind==='link'?tools.url:tools.embedHtml);(kind==='link'?feedback:embedFeedback).confirm();}
  catch{setCopyFallback(kind);}
 }

 async function save(item:CounterOffering,reason?:string){
  if(!api||working)return;
  setWorking(true);setError('');
  try{
   await api.saveItem(item,reason,editing??null);
   setSelected(item.archived?null:item.id);setEditing(undefined);
  }catch(cause){setError(cause instanceof Error?cause.message:'The product could not be saved.');}
  finally{setWorking(false);}
 }

 const showNavigation=!selected&&editing===undefined&&!profile;
 return <section className="counter-register store-management" aria-label="Store">
  <button type="button" className="register-back" onClick={back}><ArrowLeft size={18}/>{showNavigation?backLabel:'Store'}</button>
  <header className="register-heading">
   <div><h2>{profile?'Store branding':editing===null?'Add product':editing?'Edit product':active?.name??'Your store'}</h2></div>
   {tools&&<a href={tools.url} className="register-icon" target="_blank" rel="noopener" aria-label="Open public store"><ArrowUpRight size={21}/></a>}
   <button type="button" className="register-icon" aria-label={feedback.copied?'Store link copied':'Copy store link'} disabled={!tools} onClick={()=>void copyStore('link')}>
    {feedback.copied?<CopyFeedbackIcon copied size={19}/>:<Link2 size={20}/>}
   </button>
   <button type="button" className="register-icon" aria-label={embedFeedback.copied?'Store embed copied':'Copy store embed'} disabled={!tools} onClick={()=>void copyStore('embed')}>
    {embedFeedback.copied?<CopyFeedbackIcon copied size={19}/>:<Code2 size={20}/>}
   </button>
  </header>
  {showNavigation&&<nav className="store-view-nav" aria-label="Store management">
   {storeViews.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={view===id} onClick={()=>setView(id)}>
    <Icon size={18} aria-hidden="true"/>{label}
   </button>)}
  </nav>}
  {copyFallback&&tools&&<label className="store-link-field">{copyFallback==='link'?'Store link':'Store embed code'}
   <textarea value={copyFallback==='link'?tools.url:tools.embedHtml} readOnly onFocus={event=>event.currentTarget.select()}/>
  </label>}
  {view==='orders'&&<Suspense fallback={<p className="register-muted" role="status">Opening orders…</p>}>
   <Orders identity={identity} initialRegisterView="activity" backLabel="Back to Store" onBack={()=>setView('products')}/>
  </Suspense>}
  {view==='storefront'&&(profile?<Suspense fallback={<p className="register-muted" role="status">Opening store branding…</p>}>
   <ProfileEditor key={profile.userId} identity={identity} profile={profile} onClose={()=>setProfile(null)}/>
  </Suspense>:<section className="store-branding" aria-labelledby="store-branding-title">
   <h3 id="store-branding-title">Store branding</h3>
   <p>Customers see your name, photo, cover image, bio, and website on your storefront.</p>
   {identity.profile&&tools&&<button type="button" className="secondary-button" onClick={openBranding}>Edit branding</button>}
   {tools&&<a href={tools.url} target="_blank" rel="noopener">Preview storefront <ArrowUpRight size={16}/></a>}
   {api&&<StorefrontSettingsEditor register={api} onSaved={()=>{if(tools)refreshPublishedStorefront(username);}}/>}
  </section>)}
  {view==='products'&&(editing!==undefined&&api?<CounterItemEditor key={editing?.id??'new'} item={editing} busy={working} categories={categories} api={api} onSave={(item,reason)=>void save(item,reason)}/>:active&&api?
   <div className="store-product-actions">
    <button className="secondary-button" type="button" onClick={()=>setEditing(active)}>Edit product</button>
    <CounterProductShare key={active.id} item={active} api={api} busy={working}/>
   </div>:<>
    <div className="register-section-head"><div><h3>Products</h3><p>Sharing a buy link adds the offering to your public store.</p></div>
     <button type="button" className="register-icon" aria-label="Add product" disabled={!api||opening} onClick={()=>setEditing(null)}><Plus size={22}/></button>
    </div>
    {!!items.length&&<label className="register-search"><Search size={18}/><input aria-label="Find a product" placeholder="Find a product" value={query} onChange={event=>{setQuery(event.target.value);setLimit(50);}}/></label>}
    <div className="register-item-list">{products.slice(0,limit).map(item=><button type="button" key={item.id} onClick={()=>setSelected(item.id)}>
     <span className="store-row-picture">{item.details?.images?.[0]&&api?<CounterProductImage api={api} source={item.details.images[0].source} alt=""/>:<ShoppingBag size={18}/>}</span>
     <span><strong>{item.name}</strong><small>{item.category}</small></span><ArrowUpRight size={16}/>
    </button>)}</div>
    {products.length>limit&&<button type="button" className="register-text" onClick={()=>setLimit(value=>value+50)}>More products</button>}
    {opening&&<p className="register-muted" role="status">Opening your products…</p>}
    {!opening&&!products.length&&!error&&<p className="register-muted">{query?'No products match your search.':'Add a product to start selling online.'}</p>}
   </>)}
  {view==='products'&&error&&<p className="register-error" role="alert">{error}{!selected&&editing===undefined&&<button type="button" className="register-text" onClick={()=>setRetry(value=>value+1)}>Try again</button>}</p>}
 </section>;
}
