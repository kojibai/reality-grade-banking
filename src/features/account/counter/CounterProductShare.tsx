import {useRef,useState} from 'react';
import {Code2,Link2} from 'lucide-react';
import {CopyFeedbackIcon,useCopyFeedback} from '../../../components/CopyFeedback';
import {formatMoney} from '../../../core/money';
import type {CounterRegisterController} from '../../../receiz/counter/controller';
import type {CounterOffering} from '../../../receiz/counter/domain';
import {buildProductPaymentTools} from '../../../receiz/payment-tools';

export function CounterProductShare({item,api,busy}:{item:CounterOffering;api:CounterRegisterController;busy:boolean}){
 const variants=item.variants.filter(variant=>variant.priceUsdCents!=='0');
 const [selected,setSelected]=useState(variants[0]?.id??'');
 const [working,setWorking]=useState(false),[message,setMessage]=useState('');
 const [manual,setManual]=useState<{kind:'link'|'embed';value:string}|null>(null);
 const links=useRef(new Map<string,string>()),running=useRef(false);
 const linkFeedback=useCopyFeedback(selected),embedFeedback=useCopyFeedback(selected);

 async function share(kind:'link'|'embed'){
  if(running.current)return;
  running.current=true;setWorking(true);setMessage('');setManual(null);
  try{
   const linkId=links.current.get(selected)??await api.publishProduct(item.id,selected);
   links.current.set(selected,linkId);
   const {hostedCheckoutLink,embedHtml}=buildProductPaymentTools(linkId,item.name);
   const value=kind==='link'?hostedCheckoutLink:embedHtml;
   try{
    if(kind==='link'&&navigator.share){
     await navigator.share({title:item.name,url:value});
     return;
    }
    await navigator.clipboard.writeText(value);
    (kind==='link'?linkFeedback:embedFeedback).confirm();
    setMessage(kind==='link'?'Buy link copied.':'Embed copied.');
   }catch(error){
    if(error instanceof Error&&error.name==='AbortError')return;
    setManual({kind,value});
    setMessage('Select and copy the text below.');
   }
  }catch(error){
   setMessage(error instanceof Error?error.message:'This buy link could not be published.');
  }finally{running.current=false;setWorking(false);}
 }

 if(item.archived||!variants.length)return null;
 return <fieldset className="register-edit-card">
  <legend>Sell online</legend>
  {variants.length>1&&<label>Variant for buy link<select value={selected} disabled={busy||working} onChange={event=>{
   setSelected(event.target.value);setManual(null);setMessage('');
  }}>{variants.map(variant=><option key={variant.id} value={variant.id}>{variant.name} · {formatMoney(variant.priceUsdCents)}</option>)}</select></label>}
  <div className="register-shortcuts">
   <button type="button" disabled={busy||working} onClick={()=>void share('link')}>{linkFeedback.copied?<CopyFeedbackIcon copied size={16}/>:<Link2 size={16}/>}Share buy link</button>
   <button type="button" disabled={busy||working} onClick={()=>void share('embed')}>{embedFeedback.copied?<CopyFeedbackIcon copied size={16}/>:<Code2 size={16}/>}Copy embed</button>
  </div>
  {message&&<p className="register-muted" role="status">{message}</p>}
  {manual&&<label>{manual.kind==='link'?'Buy link':'Embed code'}<textarea readOnly rows={manual.kind==='link'?2:3} value={manual.value} onFocus={event=>event.currentTarget.select()}/></label>}
 </fieldset>;
}
