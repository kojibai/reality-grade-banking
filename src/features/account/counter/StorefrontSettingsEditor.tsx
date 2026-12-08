import {useEffect,useState,type FormEvent} from 'react';
import type {CounterRegisterController} from '../../../receiz/counter/controller';
import {defaultStorefrontSettings,storefrontLayouts,type StorefrontSettings,type StorefrontSettingsState} from '../../../receiz/counter/storefront-settings';

const labels={retail:'Retail',appointments:'Appointments',food:'Food and local pickup',digital:'Digital products'};

export function StorefrontSettingsEditor({register,onSaved}:{register:CounterRegisterController;onSaved():void}){
 const [current,setCurrent]=useState<StorefrontSettingsState|undefined>(()=>register.snapshot().storefront);
 const [draft,setDraft]=useState<StorefrontSettingsState|null>(null);
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState('');
 const settings=draft?.settings??current?.settings??defaultStorefrontSettings;

 useEffect(()=>{
  let active=true;
  void register.readStorefront().then(confirmed=>{if(active)setCurrent(confirmed);},()=>{
   if(active)setError('Store settings could not be refreshed.');
  });
  return()=>{active=false;};
 },[register]);

 function edit<K extends keyof StorefrontSettings>(key:K,value:StorefrontSettings[K]){
  if(current)setDraft({revision:draft?.revision??current.revision,settings:{...settings,[key]:value}});
  setStatus('');
 }

 async function save(event:FormEvent){
  event.preventDefault();
  if(!current||!draft||busy)return;
  setBusy(true);setError('');setStatus('');
  try{
   setCurrent(await register.saveStorefront({...settings,headline:settings.headline.trim(),details:settings.details.trim()},draft.revision));
   setDraft(null);setStatus('Storefront saved.');onSaved();
  }catch(cause){setError(cause instanceof Error?cause.message:'Store settings could not be saved.');}
  finally{setBusy(false);}
 }

 return <form className="store-settings" aria-label="Storefront settings" onSubmit={event=>void save(event)}>
  <fieldset disabled={!current||busy}>
   <legend>Layout and sections</legend>
   <label>Store layout<select value={settings.layout} onChange={event=>edit('layout',event.target.value as StorefrontSettings['layout'])}>
    {storefrontLayouts.map(layout=><option key={layout} value={layout}>{labels[layout]}</option>)}
   </select></label>
   <label>Headline<input value={settings.headline} maxLength={100} onChange={event=>edit('headline',event.target.value)}/></label>
   <label>Customer information<textarea value={settings.details} maxLength={600} rows={3} placeholder="Pickup hours, shipping, or what to expect when booking" onChange={event=>edit('details',event.target.value)}/></label>
   <div className="store-accent"><label>Accent color<input type="color" value={settings.accent??'#3869ab'} onChange={event=>edit('accent',event.target.value)}/></label>
    {settings.accent&&<button type="button" className="register-text" onClick={()=>edit('accent',null)}>Use default</button>}
   </div>
   <label><input type="checkbox" checked={settings.products} onChange={event=>edit('products',event.target.checked)}/>Show products</label>
   <label><input type="checkbox" checked={settings.bookings} onChange={event=>edit('bookings',event.target.checked)}/>Show public booking</label>
   <label><input type="checkbox" checked={settings.twin} onChange={event=>edit('twin',event.target.checked)}/>Show my public Receiz Twin</label>
   <button className="primary-button" type="submit" disabled={!draft}>{busy?'Saving…':'Save storefront'}</button>
  </fieldset>
  {status&&<p role="status">{status}</p>}
  {error&&<p role="alert" className="register-error">{error}</p>}
 </form>;
}
