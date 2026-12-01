import {useEffect,useState,type ReactNode} from 'react';
import {HostedCheckout} from '../../checkout/HostedCheckout';
import {checkoutIdentitySession,type CheckoutIdentitySession} from '../../checkout/checkout-identity';
import {parseCheckoutRequest} from '../../receiz/checkout-request';

export default function OriginalPurchaseCheckout({checkout,displayPriceCents,opening}:{checkout:string;displayPriceCents:number;opening:ReactNode}){
 const [request]=useState(()=>parseCheckoutRequest(checkout));
 const [session,setSession]=useState<CheckoutIdentitySession|null>(null);
 const [unavailable,setUnavailable]=useState(false);
 useEffect(()=>{
  if(!request?.originalId)return;
  let active=true,owned:CheckoutIdentitySession|undefined;
  void checkoutIdentitySession().then(value=>{
   owned=value;
   if(active)setSession(value);
   else value.close();
  }).catch(()=>{if(active)setUnavailable(true);});
  return()=>{active=false;owned?.close();};
 },[request]);
 if(unavailable||!request?.originalId)return <p className="checkout-error" role="alert">The Original could not be opened. Close this sheet and try again.</p>;
 if(!session)return opening;
 return <HostedCheckout request={request} identitySession={session} embeddedOriginalPriceCents={displayPriceCents}/>;
}
