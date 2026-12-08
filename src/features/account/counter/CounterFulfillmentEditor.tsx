import {useEffect,useState,type FormEvent} from 'react';
import type {CounterRegisterController} from '../../../receiz/counter/controller';
import {fulfillmentStatuses,type CounterFulfillment,type FulfillmentStatus} from '../../../receiz/counter/fulfillment';
import type {FixedSale} from '../../../receiz/fixed-checkout';

const labels:Record<FulfillmentStatus,string>={pending:'Needs fulfillment',preparing:'Preparing',ready:'Ready for pickup or delivery',fulfilled:'Fulfilled'};

export function CounterFulfillmentEditor({register,request}:{register:CounterRegisterController;request:FixedSale}){
 const [current,setCurrent]=useState<CounterFulfillment|null>(null);
 const [status,setStatus]=useState<FulfillmentStatus>('pending'),[note,setNote]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);

 useEffect(()=>{
  let active=true;
  void register.readFulfillment(request).then(next=>{
   if(!active||!next)return;
   setCurrent(next);setStatus(next.status);setNote(next.note);
  },()=>{if(active)setError('Fulfillment could not be opened.');});
  return()=>{active=false;};
 },[register,request]);

 async function save(event:FormEvent){
  event.preventDefault();
  if(!current||status==='pending'||busy)return;
  setBusy(true);setSaved(false);setError('');
  try{
   const next=await register.saveFulfillment(request,current.revision,{status,note:note.trim()});
   setCurrent(next);setStatus(next.status);setNote(next.note);setSaved(true);
  }catch(cause){setError(cause instanceof Error?cause.message:'Fulfillment could not be saved.');}
  finally{setBusy(false);}
 }

 if(!current)return error?<p className="register-error" role="alert">{error}</p>:null;
 return <form className="store-settings register-fulfillment" aria-label="Order fulfillment" onSubmit={event=>void save(event)}>
  <fieldset disabled={busy}>
   <legend>Fulfillment</legend>
   <label>Order status<select value={status} onChange={event=>{setStatus(event.target.value as FulfillmentStatus);setSaved(false);}}>
    {fulfillmentStatuses.filter(option=>current.status==='fulfilled'?option==='fulfilled':option!=='pending'||current.status==='pending').map(option=>
     <option key={option} value={option} disabled={option==='pending'}>{labels[option]}</option>)}
   </select></label>
   <label>Private fulfillment note<textarea value={note} maxLength={400} rows={2} placeholder="Pickup details or shipment tracking reference" onChange={event=>{setNote(event.target.value);setSaved(false);}}/></label>
   <button type="submit" className="secondary-button" disabled={status==='pending'||status===current.status&&note.trim()===current.note}>{busy?'Saving…':'Save fulfillment'}</button>
  </fieldset>
  {saved&&<p role="status">Fulfillment saved.</p>}
  {error&&<p className="register-error" role="alert">{error}</p>}
 </form>;
}
