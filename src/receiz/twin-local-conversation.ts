import type {TwinAccessQuestion} from './messaging-retention';
import type {TwinSettings} from './twin-workspace';
import {formatMoney} from '../core/money';

type History=readonly TwinAccessQuestion[];
const clean=(text:string)=>text.trim().replace(/[.?!]+$/,'').trim();
const short=(text:string)=>clean(text).slice(0,180);
const name=/^(?:(?:hey|hi|hello)(?: twin)?[,.! ]+)?(?:my name is|call me|i go by)\s+([\p{L}][\p{L}'’-]{0,39})(?:[.!?]|$)/iu;
const introduction=/^(?:Hey|Hi|Hello|hey|hi|hello)[,! ]+I['’]m (\p{Lu}[\p{L}'’-]{0,39})(?:[.!?]|$)/u;
const introduced=(text:string)=>name.exec(text)??introduction.exec(text);
const fact=/^(?:remember(?: that)?|note(?: that)?|keep in mind(?: that)?)\s+([\s\S]+)/i;
const taskList=/^(?:(?:i have|i've got) (\d{1,3}) (?:min(?:ute)?s?)\b[. ,:;-]*)?(?:i (?:need|have|want) to|my tasks(?: are)?|help me (?:plan|prioriti[sz]e|organize)(?: my day)?|my to-?do list)\s*[:,-]?\s*([^\n?]+(?:\n[^?]+)*)/i;
const minutes=/\b(\d{1,3})\s*(?:minutes?|mins?)\b/i;
const followPlan=/^(?:(?:and|ok|actually|now|then),? )?(?:what(?:'s| is| should i do) (?:first|next)|what if i (?:only )?have|(?:what|how) about (?=\d)|i (?:only )?have (?=\d)|i (?:already )?(?:finished|did|completed)|done|i mean|next|which one (?:should i do )?first|what(?:'s| is) (?:still on my list|left to do)|make (?:it|that) (?:a |into a )?(?:plan|checklist)|prioriti[sz]e (?:them|that)|what can (?:i|we) fit)\b/i;
const listItems=(s:string)=>s.split(/(?:[,;\n]+|\s+\band\b\s+)/i).map(part=>short(part.replace(/^\s*(?:and |then |[-•] )/i,''))).filter(Boolean);
const keyTerms=(s:string)=>new Set((s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])
 .filter(word=>!/^(?:i|the|a|an|you|your|is|what|are|do|about|tell|me|can|how|to|of|it|on|and|in|for|my|did|when|does|was|who|which|we|remember|that)$/.test(word)));

export function preferredName(previous:History){
 for(let i=previous.length-1;i>=0;i--){
  const hit=introduced(previous[i].question);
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

function tasksFrom(text:string,prior?:TwinAccessQuestion){
 if(/\b(?:draft|write|compose)\b.*\b(?:message|text|email|reply)\b/i.test(text))return;
 const explicit=taskList.exec(text);
 if(explicit)return explicit;
 // Accept a bare list only in response to a planning prompt.
 if(prior?.answer&&/Give me two or three things|Name one thing that’s due|What needs to get done|which tasks are still open|What’s on your list|Give me your list/.test(prior.answer)&&
    !/[?$]/.test(text)&&/[,;\n]|\band\b/i.test(text))return taskList.exec('My tasks: '+text);
}
const resumePlan=/^(?:back to (?:my |the )?(?:tasks|list|plan)|what(?:'s| is) (?:still )?(?:left )?on my (?:to-do )?list)\b/i;
function taskFollowUp(text:string,prior?:TwinAccessQuestion){
 if(followPlan.test(text)||resumePlan.test(text))return text;
 if(prior?.answer?.startsWith('Which task did you finish?')&&/^[\p{L}’'\- ]{1,50}[.!]?$/u.test(text)&&
    !/^(?:what|when|how|where|remember|draft|send|no|thanks|hi|hey|open|can|please|help|i)\b/i.test(text))return 'I mean '+text;
}
function plan(text:string,previous:History){
 const direct=tasksFrom(text,previous.at(-1));
 const next=direct?undefined:taskFollowUp(text,previous.at(-1));
 if(!direct&&!next)return;
 let source=direct;
 const updates:string[]=next?[next]:[];
 let resuming=resumePlan.test(text);
 for(let i=previous.length-1;!source&&i>=0;i--){
  const row=previous[i],prior=previous[i-1];
  source=tasksFrom(row.question,prior);
  if(source)break;
  const update=taskFollowUp(row.question,prior);
  if(!resuming&&!update)return;
  // On an explicit return, ignore unrelated turns (including a stray “done”).
  if(update&&(!resuming||/^(?:Next, |Start here · |With \d+ minutes|Which task|None of those tasks|That’s the last item)/.test(row.answer??'')))updates.push(update);
  if(resumePlan.test(row.question))resuming=true;
 }
 if(!source)return;
 const items=listItems(source[2].replace(/\.\s*(?:what|how|which)\b.*$/i,''));
 if(items.length<2)return;
 let limit=Number(source[1]);
 const rank=(item:string)=>/\b(?:overdue|urgent|asap|today|now)\b/i.test(item)?2:/\btomorrow\b/i.test(item)?1:0;
 const taskKeys=(s:string)=>keyTerms(s.replace(/\bwith\b/ig,'').replace(/\b(pay|call|send|review|pack|read|check|text|email|contact)(?:ing|ed)\b/ig,'$1'));
 const tasks=items.map(item=>({item,keys:taskKeys(item),duration:Number(item.match(minutes)?.[1]),rank:rank(item)})).sort((a,b)=>b.rank-a.rank);
 let remaining=tasks;
 let clarifying=false;
 for(const update of updates.reverse()){
  const duration=update.match(minutes);
  if(duration)limit=Number(duration[1]);
  const completed=update.match(/^(?:(?:and|then|ok),? )?(?:done(?: with)?|i mean|i (?:already )?(?:finished|completed|did))\b([^.!?,]*)/i);
  if(!completed)continue;
  if(/^i mean/i.test(update)&&!clarifying)return;
  clarifying=false;
  const label=completed[1].trim().replace(/^(?:with |the )/i,'');
  const terms=[...taskKeys(label)];
  const matches=remaining.filter(t=>terms.every(term=>t.keys.has(term)));
  if(label&&!/^(?:it|that|this)$/i.test(label)&&matches.length!==1){
   clarifying=true;
   if(update===next)return 'Which task did you finish? '+remaining.map(t=>t.item).join(' · ');
   continue;
  }
  const finished=label&&!/^(?:it|that|this)$/i.test(label)?matches[0]:remaining.find(t=>!limit||!t.duration||t.duration<=limit);
  if(!finished)return 'Which task did you finish?';
  remaining=remaining.filter(t=>t!==finished);
 }
 if(!remaining.length)return 'That’s the last item on your list. Want to draft an update about what you finished?';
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
 return (remaining.length<tasks.length?'Next, ':'Start here · ')+first.item+'.'+(first.rank===2?' You flagged it as time-sensitive.':'')+
  (rest.length?'\n'+rest.map((t,i)=>(i===0?'Then · ':'After that · ')+t.item).join('\n'):'');
}

const usd=(n:bigint)=>formatMoney(n.toString());
const moneyToken=/\$(?:\d{1,3}(?:,\d{3})+|\d{1,15})(?:\.\d{1,2})?(?!\d|[,.]\d|[a-z])/gi;
const base=/^(?:i have|i earn|my budget is|my income is|budget:)\s*\$([\d,]{1,15}(?:\.\d\d?)?)\b/i;
const expense=/^(?:(?:and|then) )?(?:i )?(?:also |just )?(?:(?:spend|spent|pay|paid|save|set aside|add) (?:another |an extra )?|another )\$/i;
const scenario=/^(?:and )?(?:(?:what )?if i (?:spend|pay|save|set aside)|can i afford|what about|how about)\s+(?:another )?\$/i;
const remaining=/^(?:what(?:'s| is) left|how much (?:is )?left|(?:how much|what) do i (?:really )?have left)(?: now| without .+)?[?!. ]*$/i;
const reviseCost=/^(?:actually[ ,]+|correction[ ,:]+)?(?:the )?([\p{L} -]{1,50}?) (?:was|were|cost|costs|is|should be) \$/iu;
const refund=/^(?:i (?:got|received) (?:a )?\$[\d,.]+ refund|refund(?: of|ed)? \$[\d,.]+)[.! ]*$/i;
const daily=/\b(?:each day|per day|a day|daily)\b.*?\b(\d{1,4}) days?\b/i;
const returning=/^(?:back to (?:my |the )?budget|(?:how much|what)(?: is|'s) left in my budget)\b/i;
function amountList(line:string){
 const hits=[...line.matchAll(moneyToken)];
 if(hits.length!==line.split('$').length-1||/[-+]\s*\$|%|\b(?:or|plus income|received|got|refund|deposit|paid me|earned|earn more|reimbursed|cash back|income of|owe me)\b/i.test(line))return [];
 return hits.map((hit,i)=>{
  const [v,dec='']=hit[0].slice(1).replaceAll(',','').split('.');
  const end=hit.index!+hit[0].length;
  const before=line.slice(i?hits[i-1].index!+hits[i-1][0].length:0,hit.index).split(/[,.;]|\band\b/i).at(-1)!;
  const after=line.slice(end,hits[i+1]?.index).match(/^\s*(?:for|on)\s+(.+?)(?:[.;,?!]|\band\b|$)/i)?.[1];
  return {label:(after??before.replace(/\s+(?:is|are|was|were|costs?)\s*$/i,'')).trim().toLowerCase(),value:BigInt(v)*100n+BigInt(dec.padEnd(2,'0'))};
 });
}

// Recompute a working budget only from the user's explicit inputs. What-if
// branches never become expenses and can never change the held wallet.
function budget(text:string,previous:History){
 const days=daily.exec(text);
 const direct=base.exec(text);
 if(!direct&&!refund.test(text)&&!expense.test(text)&&!scenario.test(text)&&!remaining.test(text)&&!reviseCost.test(text)&&!returning.test(text)&&!days)return;
 const list=[...previous.map(row=>row.question.trim().replaceAll('’',"'")),text];
 let i=list.length-1;while(i>=0&&!base.test(list[i]))i--;
 if(i<0)return;
 const source=list[i];
 const period=/^i have \$[\d,.]+ for (?:the |this |next )?(?:day|week|month|weekend|trip|event)[.!]?$/i.test(source);
 if((!period&&!/\b(?:costs?|expenses?|spend|spent|save|set aside|pay|paid|rent|bills?|budgeted|budget)\b/i.test(source))||/\b(?:instead|if|would)\b/i.test(source))return;
 const [total,...costs]=amountList(source);
 if(!total)return;
 if(costs.length&&!/\b(?:costs?|expenses?|spend|spent|save|set aside|pay|paid|rent|bills?|budgeted|for|on)\b/i.test(source.replace(base,'')))return;
 if(!costs.length&&!period&&!/\bbudget\b/i.test(source))return;
 if(!costs.length&&direct)return 'Starting budget · '+usd(total.value)+'. Tell me an expense and I’ll keep a running total.';
 let active=true;
 for(let j=i+1;j<list.length;j++){
  const line=list[j];
  if(returning.test(line)){active=true;continue;}
  if(!active)continue;
  if(refund.test(line)){
   const entries=amountList(line.replace(/got|received|refund(?:ed)?/ig,''));
   if(entries.length!==1)return;
   costs.push({value:-entries[0].value,label:'refund'});
   continue;
  }
  if(remaining.test(line)||daily.test(line)||scenario.test(line))continue;
  if(/\b(?:what if|if i|instead|might|would|could|maybe|not going to)\b/i.test(line)){active=false;continue;}
  const correction=reviseCost.exec(line);
  if(!expense.test(line)&&!correction){active=false;continue;}
  const amounts=amountList(line);
  if(!amounts.length)return;
  if(correction){
   const [replacement,old]=amounts;
   const matches=costs.filter(c=>c.label===correction[1].trim().toLowerCase()&&(!old||c.value===old.value));
   if(matches.length!==1||amounts.length>2||old&&!/\bnot \$/i.test(line)){
    if(j===list.length-1)return 'Which expense should I change? Give me its name and both amounts, like “Parking was $12, not $15.”';
    continue;
   }
   matches[0].value=replacement.value;
  }else costs.push(...amounts);
 }
 if(!active)return;
 const actual=total.value-costs.reduce((sum,a)=>sum+a.value,0n);
 if(days){
  if(!/^(?:what|how|can i|divide|split)\b/i.test(text)||text.includes('$'))return;
  const n=BigInt(days[1]);
  if(!n||actual<=0n)return 'There’s no daily amount to divide yet. Check the days and the remaining budget.';
  return usd(actual/n)+' per day for '+n+' days from '+usd(actual)+'.'+(actual%n?' That leaves '+usd(actual%n)+' over.':'');
 }
 if(remaining.test(text)&&/\bwithout\b/i.test(text)){
  // A series of "instead" previews can refer to the same named expense.
  let index=list.length-2;
  if(!scenario.test(list[index]))return;
  while(index>i&&/\binstead\b/i.test(list[index])&&scenario.test(list[index-1]))index--;
  const labels=keyTerms(list.slice(index,-1).join(' '));
  const omitted=[...keyTerms(text.split(/\bwithout\b/i)[1])];
  if(!omitted.every(key=>labels.has(key)))return;
 }
 const preview=scenario.test(text);
 const extra=preview?amountList(text):[];
 if(preview&&!extra.length)return;
 const left=actual-extra.reduce((sum,a)=>sum+a.value,0n);
 const balance=(n:bigint)=>n>=0n?usd(n)+' left':usd(-n)+' over budget';
 const expression=[...costs,...extra].map(({value})=>value<0n?' + '+usd(-value):' − '+usd(value)).join('');
 return (preview?'That would put you at ':'')+balance(left)+'.'+
  (expression?'\n'+usd(total.value)+expression+' = '+usd(left):'')+
  (preview?'\nCurrent budget · '+balance(actual)+'.':'');
}

// Notes are conversation only. Resolve corrections against a matching
// remembered subject, never against a wallet record or a calendar event.
function recall(text:string,previous:History){
 const correction=/^(?:actually|correction|update)[,:]?\s+(.+)/i;
 const summary=/^(?:what (?:have i told you|do you know about me)|recap (?:our|this) chat)\b/i.test(text);
 if(!summary&&!correction.test(text)&&!/^(?:what|when|who|where|how|which|do you remember|remind me|would you mind reminding me|can you remind me)\b/i.test(text))return;
 const notes:{detail:string;subject:string;terms:Set<string>}[]=[];
 const terms=(s:string)=>keyTerms(s.replace(/\b(?:opens?|starts?|ends?|did|have|still|now|our|pm|am|they|we|about|does|me|been)\b/gi,' '));
 function match(query:string){
  const words=terms(query);
  const location=/\b(?:where|venue|location|address|place)\b/i.test(query);
  const timing=/\b(?:when|time|day|date|opens?|starts?|noon|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(query);
  let best=0,hit:typeof notes[number]|undefined;
  for(const note of notes){
   let score=0;
   for(const key of words)if(note.terms.has(key))score++;
   if(!score&&/\b(?:remember|tell you about|told you about)\b/i.test(query)){
    const detail=terms(note.detail);
    for(const key of words)if(detail.has(key))score++;
   }
   if(!score)continue;
   const place=/\b(?:venue|location|address|place)\b/i.test(note.subject);
   const scheduled=/\b(?:at \d|opens?|starts?|noon|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(note.detail);
   if(location&&place||timing&&scheduled)score++;
   if(score>best){best=score;hit=note;}
   else if(score&&score===best)hit=undefined;
  }
  return hit;
 }
 for(let i=0;i<=previous.length;i++){
  const q=previous[i]?.question??text;
  const detail=fact.exec(q)?.[1];
  if(detail){
   const subject=short(detail).split(/\s+(?:is|are|opens?|starts?|ends?|will be|at|on)\s+/i)[0];
   const prior=notes.findIndex(n=>n.subject.toLowerCase()===subject.toLowerCase());
   if(prior>=0)notes.splice(prior,1);
   notes.push({detail:short(detail),subject,terms:terms(subject)});
   continue;
  }
  const revised=correction.exec(q)?.[1];
  if(!revised||!notes.length||revised.includes('$'))continue;
  const it=/^(?:it(?:['’]s| is)|that(?:['’]s| is))\s+/i;
  const note=it.test(revised)?match(previous[i-1]?.question??''):match(revised);
  if(!note)continue;
  note.detail=short(it.test(revised)?note.subject+' is '+revised.replace(it,''):revised);
  if(i===previous.length)return 'Got it. I’ll use “'+note.detail+'” in this conversation.';
 }
 if(summary){
  const who=preferredName(previous);
  const lines=[...(who?['You go by '+who+'.']:[]),...notes.slice(-4).map(n=>'You told me “'+n.detail+'”.')];
  return lines.length?lines.join('\n'):undefined;
 }
 if(/\b(?:balance|wallet|ledger|payments?|transactions?|receipts?|spent|calendar|appointments?)\b/i.test(text))return;
 if(/^(?:how (?:do|can) i|where (?:do|can) i|what are neurons|what can i do|can i (?:send|sell|buy))\b/i.test(text))return;
 const topic=/^(?:what (?:do you remember|did i tell you|have i told you)|remind me) about (.+)/i.exec(text)?.[1];
 if(topic){
  const keys=[...terms(topic)];
  if(keys.length){
   const related=notes.filter(n=>keys.every(key=>terms(n.detail).has(key)));
   if(related.length)return related.map(n=>'You told me “'+n.detail+'”.').join('\n');
   return 'I don’t have a note about that yet. What would you like me to remember?';
  }
 }
 const note=match(text);
 if(!note&&/^where (?:are we|is it|should we)\b/i.test(text)){
  const latest=notes.at(-1);
  if(latest&&/\b(?:venue|location|address|place)\b/i.test(latest.subject))
   return 'The last location you mentioned was “'+latest.detail+'”. Is that the one you mean?';
 }
 if(note)return 'You told me “'+note.detail+'”.';
 if(notes.length&&/^what about my\b/i.test(text)&&previous.at(-1)?.answer?.startsWith('You told me “'))
  return 'I don’t have a note about that yet. What would you like me to remember?';
}

export function conversationalReply(question:string,previous:History){
 const text=question.trim().replaceAll('’',"'");
 const prior=previous.at(-1);
 if(prior?.answer?.startsWith('I don’t have a note about that')&&/^(?:no|i don't|never mind|forget it)\b/i.test(text))
  return 'Understood. I’ll stick to what you’ve told me.';
 const intro=introduced(text);
 if(intro&&intro[1]===preferredName(previous))return 'Got it, '+intro[1]+'. What should we tackle first?';
 if(intro)return 'Good to meet you, '+intro[1]+'. '+(/busy|overwhelmed/i.test(text)?'What’s on your list this week? I can help you sort out what comes first.':'What would you like to get done today?');
 const remembered=fact.exec(text);
 if(remembered)return 'Got it. I’ll keep “'+short(remembered[1])+'” in mind for this conversation.';
 if(/^(?:what(?:'s| is) my name|who am i|do you remember my name|what did i ask you to call me)\b/i.test(text)){
  const preferred=preferredName(previous);
  if(preferred)return 'You asked me to call you '+preferred+'.';
 }
 if(/^(?:hi|hey|hello)[, !]+(?:twin[, !]+)?how are you|^how (?:are you|is it going)\b/i.test(text))
 {
  const preferred=preferredName(previous);
  return 'I’m here'+(preferred?', '+preferred:'')+'. What’s taking up most of your attention today?';
 }
 if(/^(?:hi|hey|hello)[, !]+(?:can you |could you )?help me (?:get organi[sz]ed|plan my day)/i.test(text))
  return 'Of course. What needs to get done, and how much time do you have? Give me rough minutes for each task and I’ll work out what fits.';
 return plan(text,previous)??budget(text,previous)??recall(text,previous);
}
