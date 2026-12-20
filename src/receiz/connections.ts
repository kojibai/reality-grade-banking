import type {OpenIdentity} from './native-identity';
import {loadConnectionDisplay,saveConnectionDisplay} from './identity-vault';

export const names={gmail:'Gmail',calendar:'Google Calendar',hubspot:'HubSpot',salesforce:'Salesforce',stripe:'Stripe',square:'Square',paypal:'PayPal',shopify:'Shopify',quickbooks:'QuickBooks',openai:'OpenAI',anthropic:'Anthropic',gemini:'Gemini',custom:'Custom API',webhook:'Signed webhook',file:'File import'};
export type Provider=keyof typeof names;
export const capabilities:Record<Provider,string[]>={
 gmail:['read','draft','send'],calendar:['read','schedule'],hubspot:['read','create','update'],salesforce:['read','create','update'],stripe:['read','checkout'],square:['read'],paypal:['read'],shopify:['read'],quickbooks:['read'],openai:['ask'],anthropic:['ask'],gemini:['ask'],custom:['read','write'],webhook:['receive'],file:['import']
};
export type Readiness={googleApproved?:boolean;hostedBookings?:boolean;unavailable:Provider[];stripeCheckout:boolean};
// Older deployments know which credentials exist but not Google review status.
export function comingSoon(p:Provider,readiness?:Readiness){
 if((p==='gmail'||p==='calendar')&&readiness?.googleApproved!==true)return true;
 return readiness?readiness.unavailable.includes(p):p==='stripe'||p==='quickbooks'||p==='custom';
}
export type Link={id:string;label?:string;sync_error?:string|null;provider:Provider;revision:string;permissions:Record<string,string>};
export type Entry={digest:string;channel?:string;provider:Provider;seq:number;project:string|null;title:string;reference:string};
export type Action={id:string;action:string;channel:string;status:string;external_reference?:string};
export type Kept={entry:Entry;descriptor:import('./record-proof-export').RecordProofExportDescriptor};
export type Snapshot={head?:string;readiness?:Readiness;kept?:Kept[];owner:string;links:Link[];records:Entry[];actions:Action[];canOperate:boolean};
export type Command=Record<string,unknown>;
const clients=new WeakMap<OpenIdentity,ReturnType<typeof createClient>>();
export const channel=(link:Link)=>({channel:link.id,revision:link.revision});
export function providerClient(identity:OpenIdentity){
 let held=clients.get(identity);
 if(!held){held=createClient(identity);clients.set(identity,held)}
 return held;
}
function createClient(identity:OpenIdentity){
 const listeners=new Set<()=>void>();
 let owner=identity.walletReceivingAddress?.();
 let value:Snapshot|null=null,saved:unknown=null,load:Promise<void>|undefined,pending:Promise<Snapshot>|undefined;
 let write=Promise.resolve();
 function publish(next:Snapshot){value=next;listeners.forEach(fn=>fn())}
 async function restore(){
  if(!owner)return;
  saved=await loadConnectionDisplay(identity.binding).catch(()=>null);
  const prior=saved as Snapshot|null;
  if(prior?.owner===owner&&Array.isArray(prior.links)&&Array.isArray(prior.actions)&&Array.isArray(prior.records))publish(prior);
 }
 async function command(input:Command){
  const api=await identity.twinWorkspace?.();
  if(!api||owner&&api.accountUid!==owner)throw Error('connection_owner_mismatch');
  owner??=api.accountUid;
  const data=await api.connections(input);
  if(data.owner!==api.accountUid)throw Error('connection_owner_mismatch');
  return data;
 }
 function remember(next:Snapshot){
  publish(next);
  if(owner===next.owner&&(next.links.length||next.records.length||next.kept?.length||saved)){
   write=write.then(async()=>{
    if(value!==next)return;
    await saveConnectionDisplay(identity.binding,next,saved);saved=next;
   }).catch(()=>{ /* Keep the newer encrypted display on a conflicting write. */ });
  }
  return write;
 }
 async function keep(entry:Entry,descriptor:Kept['descriptor']){
  if(value)await remember({...value,kept:[{entry,descriptor},...(value.kept??[]).filter(k=>k.entry.digest!==entry.digest)].slice(0,24)});
 }
 async function refresh(){
  await (load??=restore());
  const prior=value;
  const response=await command({op:'list',version:2,...prior?.head?{head:prior.head,known:prior.records.map(r=>r.digest)}:{}});
  const {owner:uid,links,records,actions,canOperate,readiness,head}=response;
  if(typeof uid!=='string')throw Error('connection_unavailable');
  const meta={...(typeof head==='string'?{head}:{}),...(readiness?{readiness:readiness as Readiness}:{}),canOperate:canOperate===true};
  if(response.unchanged===true){
   if(!value||!value.head||value.head!==head)throw Error('connection_changed');
   if(value.canOperate===meta.canOperate&&JSON.stringify(value.readiness)===JSON.stringify(meta.readiness))return value;
   const next={...value,...meta};void remember(next);return next;
  }
  if(!Array.isArray(links)||!Array.isArray(records)||!Array.isArray(actions))throw Error('connection_unavailable');
  const held=new Map(prior?.records.map(row=>[row.digest,row]));
  const rows=records.map((r:Entry)=>{
   if(typeof r.title==='string')return r;
   const saved=held.get(r.digest);
   if(!saved||saved.provider!==r.provider||saved.channel!==r.channel||saved.seq!==r.seq)throw Error('connection_changed');
   return saved.project===r.project?saved:{...saved,project:r.project};
  });
  const next:Snapshot={owner:uid,links,records:rows,actions,...meta};
  if(value?.kept)next.kept=value.kept;
  if(JSON.stringify(value)!==JSON.stringify(next))void remember(next);
  return next;
 }
 // Burst refreshes share one read and at most one trailing reconciliation.
 let again=false,requested='',settled=false;
 function list(force=false,revision=''){
  if(pending){
   if(force)again=true;
   if(revision)requested=revision;
   return pending;
  }
  const job=(async()=>{
   let next:Snapshot;
   do{
    again=false;requested='';
    next=await refresh();
   }while(again||requested&&requested!==next.head);
   settled=true;return next;
  })();
  pending=job;
  const clear=()=>{if(pending===job)pending=undefined};
  void job.then(clear,clear);
  return job;
 }
 let views=0,controller:AbortController|undefined;
 function watch(){
  views++;
  if(!controller){
   const active=controller=new AbortController();
   void (async()=>{
    const api=await identity.twinWorkspace?.();
    if(!api?.watchConnections||active.signal.aborted||owner&&api.accountUid!==owner)return;
    owner??=api.accountUid;
    const {observeCurrencyDelivery}=await import('./currency-delivery');
    observeCurrencyDelivery({lifetime:active.signal,open:signal=>api.watchConnections(signal),
     async reconcile(revision){if(revision!==value?.head)await list(false,revision)},
     async fallback(){if(!pending)await list()}});
   })().catch(()=>{});
  }
  let closed=false;
  return ()=>{if(!closed&&!--views){controller?.abort();controller=undefined}closed=true;};
 }
 async function prime(){
  await (load??=restore());
  // A new identity has no remote settings to recover. Opening Twin,
  // Counter or Invoices must not initiate an unrelated provider read.
  // Explicit Connections opens still list, and publish to all subscribers.
  if(identity.freshAccount&&!value&&!pending)return null;
  if(typeof navigator!=='undefined'&&navigator.onLine!==false){
   if(pending)await pending;
   else if(!settled)await list();
  }
  return value;
 }
 return {keep,command,list,prime,watch,settings:()=>pending??value??prime(),restore:()=>load??=restore(),current:()=>value,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn)}}};
}
const origins:Partial<Record<Provider,string>>={gmail:'https://accounts.google.com',calendar:'https://accounts.google.com',hubspot:'https://app.hubspot.com',salesforce:'https://login.salesforce.com',stripe:'https://connect.stripe.com',quickbooks:'https://appcenter.intuit.com',square:'https://connect.squareup.com'};
export const oauth=(p:Provider)=>!!origins[p];
export function authorizationURL(p:Provider,url:unknown){
 const target=new URL(String(url));if(target.origin!==origins[p]||target.username||target.password)throw Error('invalid_provider_origin');return target.href;
}

/** Flags name the checkout route only. The held Original supplies every
 * invoice field and Receiz binds payment options to that exact sale. */
export async function invoiceCollection(identity:OpenIdentity,sale:import('./fixed-checkout').FixedSale){
 const client=providerClient(identity);
 await client.restore();
 // Sharing from a restored device can precede the first Connections visit.
 // Reuse the in-flight composer read; never infer provider terms from a URL.
 const held=await client.settings();
 const link=held?.links.find(g=>g.provider==='stripe'&&g.permissions.checkout==='allow'&&['provider','both'].includes(g.permissions.invoice));
 if(!link)return false;
 if(held?.owner!==sale.recipientUserId)throw Error('connection_owner_mismatch');
 const result=await client.command({op:'invoice',...channel(link),sale});
 if(result.digest!==sale.digest)throw Error('invoice_connection_unavailable');
 return true;
}
