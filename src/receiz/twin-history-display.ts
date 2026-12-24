import {readCurrencyDisplay,type CurrencyDisplay} from './currency-display';
import type {NativeTwinMemory} from './native-twin';
import {isOwnerTwinThreadKey,type TwinConversation} from './twin-conversations';
import {projectHeldTwinWork} from './twin-work-display';
import type {TwinWork,TwinSettings} from './twin-workspace';

export const TWIN_DISPLAY_MAX_BYTES=512*1024;
export const TWIN_DISPLAY_MAX_THREADS=12;
export const TWIN_DISPLAY_MAX_MESSAGES=72;
const encoder=new TextEncoder();
const bytes=(value:unknown)=>encoder.encode(JSON.stringify(value)).byteLength;
const record=(value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const text=(value:unknown,max:number):value is string=>typeof value==='string'&&value.length<=max;
const date=(value:unknown):value is string=>text(value,48)&&Number.isFinite(Date.parse(value));
const validCursor=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,2048}$/.test(value);

export type HeldTwinTranscript={
  threadKey:string;title:string;entries:NativeTwinMemory[];nextCursor:string|null;hasMore:boolean;
};
export type TwinHistoryDisplay={
  /** Last displayed combined units. Never a spendable allocation or a receipt. */
  currencies?:CurrencyDisplay;
  neuronTotal?:{ownerUid:string;units:string;walletUnits?:string;walletKai?:string};
  selectedThreadKey?:string;threads:HeldTwinTranscript[];directory:TwinConversation[];neurons?:{ownerUid:string;totalRemaining:string;purchasedRemaining:string;grantRemaining:string;expiresAt?:string};settings?:TwinSettings;work?:TwinWork&{ownerUid:string};
};

/** Preserve the full admitted paragraphs and the identity linking transport and
 * stored IDs. No pending requests, tool arguments or authority are retained. */
export function mergeTwinTranscript(...groups:ReadonlyArray<readonly NativeTwinMemory[]>):NativeTwinMemory[]{
  const rows=new Map<string,NativeTwinMemory>();
  for(const group of groups)for(const entry of group){
    const key=entry.persistedId??entry.id;
    const old=rows.get(key);
    if(!old)rows.set(key,entry);
    else if(old.role===entry.role&&entry.body.includes('\n')&&!old.body.includes('\n')&&old.body.trim().replace(/\s+/g,' ')===entry.body.trim().replace(/\s+/g,' ')){
      rows.set(key,{...old,body:entry.body});
    }
  }
  return [...rows.values()].sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt));
}
function memory(value:unknown):NativeTwinMemory|null {
  const v=record(value);
  if(!text(v.id,256)||!v.id||!text(v.body,64000)||!v.body.trim()||!date(v.createdAt)||
    !['user','assistant'].includes(String(v.role))||!['session','relationship','venture'].includes(String(v.scope))||
    !['profile','world','chat'].includes(String(v.channel)))return null;
  return {id:v.id,body:v.body,createdAt:v.createdAt,role:v.role as NativeTwinMemory['role'],scope:v.scope as NativeTwinMemory['scope'],channel:v.channel as NativeTwinMemory['channel'],
    ...(text(v.persistedId,256)&&v.persistedId?{persistedId:v.persistedId}:{}),...(text(v.transportId,256)&&v.transportId?{transportId:v.transportId}:{})};
}
export function projectTwinHistoryDisplay(value:unknown,owner:string,settings?:TwinSettings):TwinHistoryDisplay {
  const input=record(value);
  const directory:TwinConversation[]=[];
  for(const raw of (Array.isArray(input.directory)?input.directory:[]).slice(0,60)){
    const row=record(raw);
    if(!isOwnerTwinThreadKey(row.threadKey,owner)||!text(row.title,100)||!text(row.preview,180)||!date(row.updatedAt)||directory.some(existing=>existing.threadKey===row.threadKey))continue;
    directory.push({threadKey:row.threadKey,title:row.title,preview:row.preview,updatedAt:row.updatedAt});
  }
  const result:TwinHistoryDisplay={threads:[],directory,...(settings?{settings}:{})};
  if(isOwnerTwinThreadKey(input.selectedThreadKey,owner))result.selectedThreadKey=input.selectedThreadKey;
  let remaining=TWIN_DISPLAY_MAX_BYTES-bytes(result)-64;
  for(const raw of (Array.isArray(input.threads)?input.threads:[]).slice(0,TWIN_DISPLAY_MAX_THREADS)){
    const row=record(raw);
    if(!isOwnerTwinThreadKey(row.threadKey,owner)||!text(row.title,100)||!Array.isArray(row.entries)||result.threads.some(existing=>existing.threadKey===row.threadKey))continue;
    const thread:HeldTwinTranscript={threadKey:row.threadKey,title:row.title,entries:[],nextCursor:validCursor(row.nextCursor)?row.nextCursor:null,hasMore:row.hasMore===true};
    const overhead=bytes(thread)+2;
    if(overhead>remaining)continue;
    remaining-=overhead;
    const selected=row.entries.slice(-TWIN_DISPLAY_MAX_MESSAGES).map(memory).filter((entry):entry is NativeTwinMemory=>entry!==null);
    for(const entry of mergeTwinTranscript(selected).reverse()){
      const cost=bytes(entry)+1;
      if(cost>remaining)break;
      thread.entries.unshift(entry);
      remaining-=cost;
    }
    if(thread.entries.length<row.entries.length){
      thread.hasMore=true;
      // A cursor from an earlier discarded page must not skip the gap.
      thread.nextCursor=null;
    }
    if(thread.entries.length)result.threads.push(thread);
  }
  const n=record(input.neurons);
  const units=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9]\d{0,18})$/.test(v);
  if(n.ownerUid===owner&&units(n.totalRemaining)&&units(n.purchasedRemaining)&&units(n.grantRemaining)&&
     BigInt(n.totalRemaining)===BigInt(n.purchasedRemaining)+BigInt(n.grantRemaining)&&
     (n.grantRemaining==='0'||date(n.expiresAt)&&Date.parse(n.expiresAt)>Date.now())){
    const neurons={ownerUid:owner,totalRemaining:n.totalRemaining,purchasedRemaining:n.purchasedRemaining,grantRemaining:n.grantRemaining,
      ...(date(n.expiresAt)?{expiresAt:n.expiresAt}:{})};
    const cost=bytes(neurons)+12;
    if(cost<=remaining){result.neurons=neurons;remaining-=cost;}
  }
  const work=projectHeldTwinWork(input.work,owner);
  if(work&&bytes(work)+8<=Math.min(remaining,128*1024)){result.work=work;remaining-=bytes(work)+8;}
  const total=record(input.neuronTotal);
  if(total.ownerUid===owner&&typeof total.units==='string'&&/^(0|[1-9]\d{0,39})$/.test(total.units)){
    const held={ownerUid:owner,units:total.units,
      ...(typeof total.walletUnits==='string'&&/^(0|[1-9]\d{0,39})$/.test(total.walletUnits)&&BigInt(total.walletUnits)<=BigInt(total.units)
        ?{walletUnits:total.walletUnits,...(typeof total.walletKai==='string'&&/^[1-9]\d{0,29}$/.test(total.walletKai)
           ?{walletKai:total.walletKai}:{})}:{})};
    if(bytes(held)+16<=remaining){result.neuronTotal=held;remaining-=bytes(held)+16;}
  }
  const currencies=readCurrencyDisplay(input.currencies,owner);
  if(currencies){
    const cost=bytes(currencies)+16;
    if(cost<=remaining){result.currencies=currencies;remaining-=cost;}
  }
  return result;
}
