import type {MouseEvent,ReactNode} from 'react';
export type TwinRecordLink=(id:string)=>{href:string;onClick(event:MouseEvent<HTMLAnchorElement>):void}|null;
export type BankDestination='wallet'|'ledger'|'market'|'assets'|'neurons'|'profile';
type Destination=BankDestination|'calendar'|'contacts'|'twin settings';
export type TwinDirections=Partial<Record<Destination,()=>void>>&{warm?:(target:Destination)=>void};

// The assistant can name a screen. Only the host supplies the action, never
// a URL or a command from the reply, saved record or model.
const direction=/\b(?:(?:open|check|view|visit|go to|head to) (?:the |your |my )?|from the )(calendar|contacts|wallet|ledger|market|assets|neurons|profile|twin settings)\b/gi;
const hasDirection=new RegExp(direction.source,'i');
export function hasTwinDirection(text?:string){
 return !!text&&!text.startsWith('Here’s a draft')&&hasDirection.test(text);
}
export function twinDirections(text:string,destinations?:TwinDirections){
 if(!destinations||!text||text.startsWith('Here’s a draft'))return text;
 const nodes:ReactNode[]=[];
 let cursor=0;
 for(const match of text.matchAll(direction)){
  const target=match[1].toLowerCase() as Destination;
  const visit=destinations[target];
  if(!visit)continue;
  const label=match[0].toLowerCase().startsWith('from the ')?match[1]:match[0];
  const end=match.index+match[0].length;
  const warm=()=>destinations.warm?.(target);
  nodes.push(text.slice(cursor,end-label.length),<button key={match.index} type="button" className="bank-twin-inline-link" style={{display:'inline',font:'inherit',fontWeight:600,padding:0,border:0,background:'none',cursor:'pointer'}} onPointerDown={warm} onFocus={warm} onClick={visit}>{label}</button>);
  cursor=end;
 }
 return cursor?[...nodes,text.slice(cursor)]:text;
}

/** Text stays text. Only supported links become anchors; HTML is never parsed. */
export function TwinMessageText({text,recordLink,destinations}:{text:string;recordLink?:TwinRecordLink;destinations?:TwinDirections}){
 const parts:ReactNode[]=[];let cursor=0;
 for(const match of text.matchAll(/\[([^\]\n]{1,240})\]\(([^\s)]+)\)/g)){
  parts.push(twinDirections(text.slice(cursor,match.index),destinations));const [raw,label,target]=match;let link:ReturnType<TwinRecordLink>=null;
  if(target.startsWith('bank-record:')){try{link=recordLink?.(decodeURIComponent(target.slice(12)))??null;}catch{/* Unknown coordinates remain plain text. */}}
  else try{const url=new URL(target,'https://bankeiz.com');if(['https://bankeiz.com','https://receiz.com'].includes(url.origin)&&!url.username&&!url.password)link={href:target,onClick(){}};}catch{/* Unsupported links remain plain text. */}
  parts.push(link?<a key={match.index} className="bank-twin-inline-link" href={link.href} onClick={link.onClick}>{label}</a>:target.startsWith('bank-record:')?label:raw);cursor=match.index+raw.length;
 }
 parts.push(twinDirections(text.slice(cursor),destinations));return <p>{parts}</p>;
}
