import type {TwinAccessQuestion} from './messaging-retention';
import type {TwinSettings} from './twin-workspace';
import {formatMoney} from '../core/money';

type History=readonly TwinAccessQuestion[];
const clean=(text:string)=>text.trim().replace(/[.?!]+$/,'').trim();
const short=(text:string)=>clean(text).slice(0,180);
const name=/^(?:my name is|call me|i go by)\s+([\p{L}][\p{L}'’-]{0,39})(?:[.!?]|$)/iu;
const fact=/^(?:remember(?: that)?|note(?: that)?|keep in mind(?: that)?)\s+([\s\S]+)/i;
const taskList=/^(?:(?:i have|i've got) (\d{1,3}) (?:min(?:ute)?s?)\b[. ,:;-]*)?(?:i (?:need|have|want) to|my tasks(?: are)?|help me (?:plan|prioriti[sz]e|organize)(?: my day)?|my to-?do list)\s*[:,-]?\s*([^\n?]+(?:\n[^?]+)*)/i;
const minutes=/\b(\d{1,3})\s*(?:minutes?|mins?)\b/i;
const followPlan=/^(?:and |ok,? )?(?:what(?:'s| is| should i do) (?:first|next)|what if i (?:only )?have|(?:what|how) about (?=\d)|i (?:only )?have (?=\d)|i (?:finished|did)|done|next|which one first|make (?:it|that) (?:a |into a )?(?:plan|checklist)|prioriti[sz]e (?:them|that)|what can (?:i|we) fit)\b/i;
const listItems=(s:string)=>s.split(/(?:[,;\n]+|\s+\band\b\s+)/i).map(part=>short(part.replace(/^\s*(?:and |then |[-•] )/i,''))).filter(Boolean);
const keyTerms=(s:string)=>new Set((s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])
 .filter(word=>!/^(?:i|the|a|an|you|your|is|what|are|do|about|tell|me|can|how|to|of|it|on|and|in|for|my|did|when|does|was|who|which|we|remember|that)$/.test(word)));

export function preferredName(previous:History){
 for(let i=previous.length-1;i>=0;i--){
  const hit=name.exec(previous[i].question);
  if(hit)return hit[1];
 }
}

// Use the same published "Topic | answer" lines and 5:1 label weighting as
// Receiz deviceGuide. Owner instructions and private tools are never answers.
export function guideReply(settings:TwinSettings|null|undefined,uid:string,text:string){
 const agent=settings?.agent,policy=agent?.policy;
 if(!uid||settings?.profile.userId!==uid||agent?.ownerUserId!==uid||!agent?.capabilities?.includes('converse')||
    policy?.configuredByOwner!==true||policy.allowAutonomousReplies===false||typeof policy.publishedGuide!=='string')return;
 const keys=keyTerms(text);
 if(!keys.size)return;
 let best=0,answer='';
 for(const line of policy.publishedGuide.slice(0,4000).split('\n')){
  const split=line.indexOf('|');
  if(split<1)continue;
  const label=keyTerms(line.slice(0,split)),body=line.slice(split+1).trim(),content=keyTerms(body);
  if(!body)continue;
  let score=0;
  for(const word of keys)score+=label.has(word)?5:content.has(word)?1:0;
  if(score>best){best=score;answer=body;}
 }
 return answer||undefined;
}

function plan(text:string,previous:History){
 const direct=taskList.exec(text);
 if(!direct&&!followPlan.test(text))return;
 let source=direct;
 const updates:string[]=[];
 for(let i=previous.length-1;!source&&i>=0;i--){
  const q=previous[i].question;
  source=taskList.exec(q);
  if(!source&&!followPlan.test(q))return;
  if(!source)updates.push(q);
 }
 if(!source)return;
 if(!direct)updates.unshift(text);
 const items=listItems(source[2].replace(/\.\s*(?:what|how|which)\b.*$/i,''));
 if(items.length<2)return;
 const limit=Number(updates.find(q=>minutes.test(q))?.match(minutes)?.[1]??source[1]);
 const rank=(item:string)=>/\b(?:overdue|urgent|asap|today|now)\b/i.test(item)?2:/\btomorrow\b/i.test(item)?1:0;
 const tasks=items.map(item=>({item,duration:Number(item.match(minutes)?.[1]),rank:rank(item)})).sort((a,b)=>b.rank-a.rank);
 const done=updates.filter(q=>/^(?:done|i finished|i did)(?:[!. ]*|[,. ]+what(?:'s| is) next[? ]*)$/i.test(q)).length;
 if(done>=tasks.length)return 'That’s the last item on your list. Want to draft an update about what you finished?';
 const remaining=tasks.slice(done);
 if(limit>0&&remaining.every(t=>t.duration>0)){
  let spare=limit;
  const now:string[]=[],later:string[]=[];
  for(const {item,duration} of remaining){
   if(duration>spare){later.push(item);continue;}
   spare-=duration;now.push(item);
  }
  if(!now.length)return 'None of those tasks fits in '+limit+' minutes. What’s the smallest part of “'+remaining[0].item+'” you could finish now?';
  return 'With '+limit+' minutes, '+now.join(', then ')+'. '+(spare?'You’ll have '+spare+(spare===1?' minute':' minutes')+' left.':'That fills the time.')+
    (later.length?'\nSave for later · '+later.join(', '):'');
 }
 const [first,...rest]=remaining;
 return (done?'Next, ':'Start here · ')+first.item+'.'+(first.rank===2?' You flagged it as time-sensitive.':'')+
  (rest.length?'\n'+rest.map((t,i)=>(i===0?'Then · ':'After that · ')+t.item).join('\n'):'');
}

const usd=(n:bigint)=>formatMoney(n.toString());
function budget(text:string,previous:History){
 const base=/\b(?:i have|i earn|my budget is|my income is|budget:)\s*\$([\d,]{1,15}(?:\.\d\d?)?)\b/i;
 const extra=/^(?:(?:and|then) )?(?:(?:what if |if )?i )?(?:also |just )?(?:(?:spend|spent|pay|paid|save|set aside) (?:another |an extra )?|another )\$/i;
 const remaining=/^(?:what(?:'s| is) left|how much (?:is )?left|what do i have left)(?: now)?[?!. ]*$/i;
 if(!base.test(text)&&!extra.test(text)&&!remaining.test(text))return;
 const list=[...previous.map(row=>row.question.trim()),text];
 const i=list.map(item=>base.test(item)).lastIndexOf(true);
 if(i<0||!list.slice(i+1,-1).every(s=>extra.test(s)||remaining.test(s)))return;
 const description=list.slice(i).join(' ');
 // Only subtract explicit expenses from one starting amount. Never treat
 // arbitrary amounts, incoming money or hypothetical alternatives as costs.
 if(!/\b(?:costs?|expenses?|spend|spent|save|set aside|pay|paid|rent|bills?|budgeted)\b/i.test(description)||
    /\b(?:or|plus income|received|refund|deposit|instead|paid me|earn more|reimbursed|cash back|income of)\b|[-+]\s*\$|%/i.test(description))return;
 const amounts=description.match(/\$(?:\d{1,3}(?:,\d{3})+|\d{1,15})(?:\.\d{1,2})?(?!\d|[,.]\d|[a-z])/gi);
 if(amounts?.length!==description.split('$').length-1||amounts?.[0]!=='$'+base.exec(list[i])![1])return;
 if(!amounts||amounts.length<2)return;
 const [total,...costs]=amounts.map(a=>{const [v,dec='']=a.slice(1).replaceAll(',','').split('.');return BigInt(v)*100n+BigInt(dec.padEnd(2,'0'));});
 const spent=costs.reduce((sum,a)=>sum+a,0n),left=total-spent;
 return (left>=0n?usd(left)+' left.':usd(-left)+' over budget.')+'\n'+usd(total)+' − '+costs.map(usd).join(' − ')+' = '+usd(left);
}

export function conversationalReply(question:string,previous:History){
 const text=question.trim().replaceAll('’',"'");
 const intro=name.exec(text);
 if(intro)return 'Good to meet you, '+intro[1]+'. What would you like to get done today?';
 const remembered=fact.exec(text);
 if(remembered)return 'Got it. I’ll keep “'+short(remembered[1])+'” in mind for this conversation.';
 const preferred=preferredName(previous);
 if(preferred&&/^(?:what(?:'s| is) my name|who am i|do you remember my name)\b/i.test(text))return 'You asked me to call you '+preferred+'.';
 if(/^(?:hi|hey|hello)[, !]+(?:twin[, !]+)?how are you|^how (?:are you|is it going)\b/i.test(text))
  return 'I’m here'+(preferred?', '+preferred:'')+'. What’s taking up most of your attention today?';
 if(/^(?:what|when|who|where|how|which|do you remember)\b/i.test(text)){
  const terms=keyTerms(text);
  for(const row of previous.slice().reverse()){
   const detail=fact.exec(row.question)?.[1];
   if(detail&&[...keyTerms(detail)].some(key=>terms.has(key)))return 'You told me “'+short(detail)+'”.';
  }
 }
 return plan(text,previous)??budget(text,previous);
}
