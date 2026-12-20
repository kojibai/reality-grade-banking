import {lazy,Suspense,useEffect,useState} from 'react';
import {ChevronRight,Link2} from 'lucide-react';
import type {OpenIdentity} from '../../receiz/native-identity';
import {Sheet} from '../../components/Sheet';
import {InlineOpening} from '../../components/InlineOpening';

const Connections=lazy(()=>import('./Connections'));

export function ConnectionEntry({identity,active,twin=false}:{identity:OpenIdentity;active:boolean;twin?:boolean}){
 const [owner,show]=useState<OpenIdentity|null>(null);
 const [enabled,setEnabled]=useState<OpenIdentity|null>(null);
 useEffect(()=>{
  if(!twin||!active||!identity.twinWorkspace)return;
  let current=true,stop:(()=>void)|undefined;
  void import('../../receiz/connections').then(async({providerClient})=>{
   const client=providerClient(identity);
   await client.restore();if(!current)return;
   const update=()=>setEnabled(client.current()?.links.length?identity:null);
   stop=client.subscribe(update);update();if(identity.knownTwinWorkspace?.())void client.prime().catch(()=>{});
  }).catch(()=>{});
  return()=>{current=false;stop?.()};
 },[twin,active,identity]);
 if(!identity.twinWorkspace||twin&&enabled!==identity&&owner!==identity)return null;
 return <>
  <button className={twin?'secondary-button':'identity-vault-entry'} type="button" aria-haspopup="dialog" onClick={()=>show(identity)}>
   <Link2 size={21} strokeWidth={1.5} aria-hidden/>
   {twin?'Connected tools':<span><strong>Connections</strong><small>Providers, records &amp; Twin permissions</small></span>}
   <ChevronRight size={16} aria-hidden/>
  </button>
  {owner===identity&&<Sheet title="Connections" active={active} navigation="close" onClose={()=>show(null)}>
    <Suspense fallback={<InlineOpening label="Opening connections"/>}>
     <Connections identity={identity} active={active} initial={twin?'twin':'home'}/>
    </Suspense>
  </Sheet>}
 </>
}
