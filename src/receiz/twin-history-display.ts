import type {NativeTwinMemory} from './native-twin';
import {isOwnerTwinThreadKey,type TwinConversation} from './twin-conversations';
import type {TwinSettings} from './twin-workspace';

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
  selectedThreadKey?:string;threads:HeldTwinTranscript[];directory:TwinConversation[];settings?:TwinSettings;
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
  return result;
}
