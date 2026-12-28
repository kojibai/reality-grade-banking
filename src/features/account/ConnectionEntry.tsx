import {useEffect,useState} from 'react';
import {ChevronRight,Link2} from 'lucide-react';
import type {OpenIdentity} from '../../receiz/native-identity';
import {Sheet} from '../../components/Sheet';
import Connections from './Connections';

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
  <button className={twin?'twin-tools-entry':'identity-vault-entry'} type="button" aria-haspopup="dialog" onClick={()=>show(identity)}>
   <Link2 size={21} strokeWidth={1.5} aria-hidden/>
   {twin?<span><strong>Connected tools</strong><small>Chat history and provider permissions</small></span>:<span><strong>Connections</strong><small>Providers, records &amp; Twin permissions</small></span>}
   <ChevronRight size={16} aria-hidden/>
  </button>
  {owner===identity&&<Sheet className="connections-sheet" title="Connections" active={active} navigation="close" onClose={()=>show(null)}>
    <Connections identity={identity} active={active} initial={twin?'twin':'home'}/>
  </Sheet>}
 </>
}
