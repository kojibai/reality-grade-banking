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
function splitAmount(total:bigint,people:string){
 const count=BigInt(/^\d+$/.test(people)?people:['zero','one','two','three','four','five','six','seven','eight','nine','ten'].indexOf(people.toLowerCase()));
 if(count<1n)return 'How many people are sharing it?';
 const share=total/count,remainder=total%count;
 return remainder?String(remainder)+(remainder===1n?' person pays ':' people pay ')+money(share+1n)+' and '+String(count-remainder)+(count-remainder===1n?' person pays ':' people pay ')+money(share)+'. That adds up to '+money(total)+'.':money(share)+' each.';
}
function compute(text:string,previous:readonly TwinAccessQuestion[]){
 const q=normalize(text);
 const rateOnly=/^(?:(?:and|what about|how about) )?(\d{1,4}(?:\.\d{1,2})?)%$/i;
 const withTip=/^(?:add|include) (?:that|the) (?:tip|amount)(?: to (?:the )?(?:bill|total))?$/i;
 const prior=(back:number)=>normalize(previous.at(-back)?.question??'');
 const people=/^(?:what about|how about|and) (\d{1,5})(?: people| of us| ways| parts)?$/i;
 const divide=/^split (?:that|it|the total) (?:among|between|by|into|with) (\d{1,5}|two|three|four|five|six|seven|eight|nine|ten)(?: people| of us| ways| parts)?$/i;
 const tipped=/^(?:[^$%\d]{0,90} )?\$(\d{1,14}(?:\.\d{1,2})?) (?:plus|\+|with) (?:a )?(\d{1,3}(?:\.\d{1,2})?)% tip$/i;
 const changeCount=q.match(people)?.[1];
 let source=q,step=1;
 if(changeCount)while(people.test(source))source=prior(step++);
 const shares=source.match(split);
 if(shares)return splitAmount(cents(shares[1]),changeCount??shares[2]);
 const count=changeCount??source.match(divide)?.[1];
 if(count){
  if(!divide.test(source))return;
  source=prior(step++);
 }
 const combined=source.match(tipped);
 const tip=!!combined||withTip.test(source);
 if(count&&!tip)return;
 if(combined||tip||percent.test(source)||rateOnly.test(source)){
  if(tip&&!combined)source=prior(step++);
  const revised=source.match(rateOnly)?.[1];
  while(rateOnly.test(source))source=prior(step++);
  const match=source.match(percent);
  if(!combined&&!match)return;
  const rate=combined?.[2]??revised??match![1],base=cents(combined?.[1]??match![2]);
  const added=round(base*cents(rate),10000n);
  if(!tip)return rate+'% of '+money(base)+' is '+money(added)+'.';
  if(count)return splitAmount(base+added,count);
  return money(base+added)+' total, including the '+money(added)+' tip.';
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

const day=/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|today|tomorrow)\b/i;
const time=/\b(?:(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(?:am|pm)|noon|midnight)\b/i;
function reviseDraft(text:string,draft:string){
 const edit=cleanEdit(text);
 const greeting=/^(Here’s a draft you can edit\.\n\n)(Hi|Hello)([^,\n]*), /;
 const lead=draft.match(greeting)?.[0];
 if(!lead)return;
 const words=text.match(/^(?:just say|say|change (?:the )?(?:message|text|body) to)\s+(.+)/i)?.[1];
 if(words)return lead+words;
 const rename=edit.match(/^change ([\p{L}'-]+) to ([\p{L}'-]+)$/iu);
 if(rename&&draft.match(greeting)?.[3].trim().toLowerCase()===rename[1].toLowerCase())
  return draft.replace(greeting,'$1$2 '+rename[2]+', ');
 if(/^(?:change|move|make|switch|update|actually|instead)\b/i.test(edit)&&/\b(?:meet|schedule a call)\b/i.test(draft)){
  const when=edit.match(day)?.[0],at=edit.match(time)?.[0];
  if(when||at){
   let result=draft.slice(lead.length);
   if(when&&day.test(result))result=result.replace(day,when);
   if(at&&time.test(result))result=result.replace(time,at);
   if(lead+result!==draft)return lead+result;
  }
 }
 if(!revision.test(text)||!/\b(?:short|shorter|brief|concise|warmer|friendly|friendlier|formal|professional)\b/i.test(text))return;
 let result=draft;
 if(/short|brief|concise/i.test(edit))result=result.replace(/ Let me know what works for you\.$| I really appreciate it\.$| Can we review the numbers together\?$/,'').replace('I hope you’re doing well. Can we ','can we ').replace('I hope you’re doing well. ','');
 if(/warm|friendly|friendlier/i.test(edit)&&!result.includes('I hope you’re doing well. '))result=result.replace(greeting,(_,lead,hello,name)=>lead+hello+name+', I hope you’re doing well. ').replace(/well\. ([a-z])/,(_,c:string)=>'well. '+c.toUpperCase());
 if(/formal|professional/i.test(edit))result=result.replace(greeting,/less formal/i.test(edit)?'$1Hi$3, ':'$1Hello$3, ');
 return result;
}
function cleanEdit(s:string){return s.trim().replace(/^(?:please|can you|could you) /i,'').replace(/[.?!]+$/,'');}
const draft=/\b(?:write|draft|prepare|compose|help me with)\b.*\b(?:reply|message|follow.up|email|reminder|thank.you|note|text)\b/i;
const revision=/^(?:(?:please|can you|could you) )?(?:keep it|make (?:it|that|this)|rewrite (?:it|that)|a bit|more|shorter|warmer|less formal)\b/i;
const list=/^(?:please )?(?:summari[sz]e|recap|prioriti[sz]e|organize|turn|make|create|build)\b[^:\n]{0,75}[:\n]\s*([\s\S]+)/i;
export function localProductivity(text:string,previous:readonly TwinAccessQuestion[],contact?:string){
 const result=compute(text,previous);
 if(result)return result;
 const prior=previous.at(-1);
 const draftText=prior?.answer?.startsWith('Here’s a draft you can edit.\n\n')?prior.answer:undefined;
 if(draftText){
  if(/^(?:don['’]t|do not) send\b/i.test(text))return 'I haven’t sent anything. The draft is here if you want to come back to it.';
  const change=reviseDraft(text,draftText);
  if(change)return change;
 }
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
 const dictated=original.match(/\b(?:tell|message|email|text) (?:to )?@?([\p{L}'’-]+) (?:that|saying)\s+(.+?)(?:[.!?]\s+(?:can you |please )?(?:draft|write|compose)\b|$)/iu);
 if(dictated){
  const [,recipient,message]=dictated;
  return 'Here’s a draft you can edit.\n\nHi '+(contact||recipient)+', '+message+(/[.?!]$/.test(message)?'':'.');
 }
 const name=contact||original.match(/\b(?:message|email|reply|note|text|reminder)\s+to\s+@?([\p{L}\p{N}_-]+)/iu)?.[1];
 const greeting=(/formal|professional/i.test(text)?'Hello':'Hi')+(name?' '+name:'')+', ';
 const topic=original.match(/\b(?:about|regarding|for)\s+(.+?)[.?!]*$/i)?.[1];
 // Keep the user's actual proposed time, place and topic through rewrites.
 const meeting=original.match(/\b(?:to meet|we meet|can meet|could meet|a meeting|schedule a call|to get together)\s+((?:on|at|for|next|this|today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b.+?)[.?!]*$/i);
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
