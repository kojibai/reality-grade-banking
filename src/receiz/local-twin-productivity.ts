import {formatMoney} from '../core/money';
import type {TwinAccessQuestion} from './messaging-retention';

const amount=String.raw`\$?(\d{1,14}(?:\.\d{1,2})?)`;
function cents(s:string){
 const [whole,fraction='']=s.split('.');
 return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
}
const money=(value:bigint)=>formatMoney(value.toString());
const percent=new RegExp('^(\\d{1,4}(?:\\.\\d{1,2})?)% (?:of|on) '+amount+'$','i');
const split=new RegExp('^split '+amount+' (?:among|between|by|into|with) (\\d{1,5})(?: people| ways| parts)?$','i');
const binary=new RegExp('^'+amount+'\\s*(plus|minus|times|divided by|[+×*/x-])\\s*'+amount+'$','i');
const normalize=(s:string)=>s.trim().replace(/^(?:what(?: is|['’]s)|calculate|please calculate|how much is)\s+/i,'').replace(/[?.!]+$/,'').replace(/(\d),(?=\d{3}\b)/g,'$1');
const round=(n:bigint,d:bigint)=>(n+d/2n)/d;
function compute(text:string,previous:readonly TwinAccessQuestion[]){
 const q=normalize(text);
 const follow=q.match(/^(?:(?:and|what about|how about) )?(\d{1,4}(?:\.\d{1,2})?)%$/i);
 const match=follow?previous.map(r=>normalize(r.question).match(percent)).reverse().find(Boolean):q.match(percent);
 if(match){
  const rate=follow?.[1]??match[1],base=cents(match[2]);
  return rate+'% of '+money(base)+' is '+money(round(base*cents(rate),10000n))+'.';
 }
 const shares=q.match(split);
 if(shares){
  const total=cents(shares[1]),count=BigInt(shares[2]);
  if(!count)return 'How many people are sharing it?';
  const share=total/count,remainder=total%count;
  return remainder?String(remainder)+(remainder===1n?' person pays ':' people pay ')+money(share+1n)+' and '+String(count-remainder)+(count-remainder===1n?' person pays ':' people pay ')+money(share)+'. That adds up to '+money(total)+'.':money(share)+' each.';
 }
 const pair=q.match(binary);
 if(pair){
  const a=cents(pair[1]),b=cents(pair[3]),op=pair[2].toLowerCase();
  if(!b&&['/','divided by'].includes(op))return 'Division by zero is undefined.';
  const result=['+','plus'].includes(op)?a+b:['-','minus'].includes(op)?a-b:['times','x','*','×'].includes(op)?round(a*b,100n):round(a*100n,b);
  return q+' = '+(q.includes('$')?money(result):money(result).replace('$','').replace(/\.00$/,''));
 }
 // Only compare two explicit pairs. Never infer missing amounts or periods.
 const change=(label:string)=>q.match(new RegExp('\\b(?:'+label+')\\s+(?:(?:went|rose|fell|changed) )?from '+amount+' to '+amount+'\\b','i'));
 const sales=change('sales|revenue'),costs=change('costs|expenses');
 if(sales&&costs){
  const before=cents(sales[1])-cents(costs[1]),after=cents(sales[2])-cents(costs[2]);
  return before===after?'Profit stayed at '+money(before)+'. Revenue and costs changed by the same amount.':
   'Profit '+(after>before?'rose':'fell')+' from '+money(before)+' to '+money(after)+', a change of '+money(after-before)+'.';
 }
}

const draft=/\b(?:write|draft|prepare|compose|help me with)\b.*\b(?:reply|message|follow.up|email|reminder|thank.you|note|text)\b/i;
const revision=/^(?:please )?(?:make (?:it|that|this)|rewrite (?:it|that)|a bit|more|shorter|warmer|less formal)\b/i;
const list=/^(?:please )?(?:summari[sz]e|recap|prioriti[sz]e|organize|turn|make|create|build)\b[^:\n]{0,75}[:\n]\s*([\s\S]+)/i;
export function localProductivity(text:string,previous:readonly TwinAccessQuestion[],contact?:string){
 const result=compute(text,previous);
 if(result)return result;
 const prior=previous.at(-1);
 const follow=revision.test(text);
 const original=follow?[...previous].reverse().find(row=>!revision.test(row.question))?.question:text;
 if(!original)return;
 const notes=original.match(list)?.[1];
 if(notes&&/checklist|action items|summari[zs]e|recap|prioriti[sz]e|plan|to.do|organize/i.test(original)){
  const items=[...new Set(notes.split(/(?:[\n;•]+|[.!?]\s+|,\s+(?!\d))/).map(s=>s.replace(/^\s*(?:[-*]|\d+\.)?\s*/,'').trim()).filter(Boolean))];
  if(!items.length)return;
  if(/prioriti[sz]e|plan/i.test(original))items.sort((a,b)=>priority(b)-priority(a));
  const summary=/summari[sz]e|recap|shorter/i.test(follow?text:original);
  return summary?items.slice(0,3).join('. ').replace(/[. ]*$/,'.'):items.slice(0,12).map((item,i)=>(i+1)+'. '+item).join('\n');
 }
 if(!draft.test(original))return;
 const name=contact||original.match(/\b(?:message|email|reply|note|text|reminder)\s+to\s+@?([\p{L}\p{N}_-]+)/iu)?.[1];
 const greeting=(/formal|professional/i.test(text)?'Hello':'Hi')+(name?' '+name:'')+', ';
 const topic=original.match(/\b(?:about|regarding|for)\s+(.+?)[.?!]*$/i)?.[1];
 // Keep the user's actual proposed time, place and topic through rewrites.
 const meeting=original.match(/\b(?:to meet|we meet|a meeting|schedule a call|to get together)\s+((?:on|at|for|next|this|today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b.+?)[.?!]*$/i);
 const context=follow?previous[previous.map(row=>row.question).lastIndexOf(original)-1]:prior;
 const facts=context?.answer?.startsWith('Profit ')?context.answer:undefined;
 const body=meeting?'can we '+(/schedule a call/i.test(meeting[0])?'schedule a call ':'meet ')+meeting[1]+'?':
  /thank/i.test(original)?'thank you for '+(topic||'taking the time to help')+'.':
  facts&&/\b(?:that|this|result)\b/i.test(original)?facts:
  /payment|invoice|overdue/.test(original.toLowerCase())?'could you confirm when I should expect '+(topic||'the payment')+'?':
  'can we follow up'+(topic?' on '+topic:'')+'?';
 return 'Here’s a draft you can edit.\n\n'+greeting+(/warm|friendly/i.test(text)?'I hope you’re doing well. '+body[0].toUpperCase()+body.slice(1):body)+
  (/short|brief|concise/i.test(text)?'':/thank/i.test(original)?' I really appreciate it.':facts?' Can we review the numbers together?':' Let me know what works for you.');
}
function priority(s:string){
 return /\b(?:urgent|today|asap|overdue)\b/i.test(s)?2:/\btomorrow\b/i.test(s)?1:0;
}
