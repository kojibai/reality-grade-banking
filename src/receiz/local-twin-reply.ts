import {conversationalReply,guideReply,preferredName} from './twin-local-conversation';
import type {TwinSettings} from './twin-workspace';
import {localProductivity} from './local-twin-productivity';
import {formatMoney} from '../core/money';
import {calendarEventTitle} from './calendar-labels';
import {ledgerPaymentRole,ledgerRecordTitle} from './ledger-payment-records';
import type {TwinAccessQuestion} from './messaging-retention';
import type {OpenIdentity} from './native-identity';
import type {ChatPage} from './native-messaging';
import {visibleOrganizerEvents} from './organizer-types';
import {peekPrivateHistory} from './private-history-restore';
import {relationshipWork} from './relationship-workspace';
import {bankTwinContextRecords} from './twin-bank-context';
import type {HeldMindLedger} from './twin-mind-display';
import type {PublicRecord} from './public-network';
import {isWalletQuoteHeld} from './wallet-observation';

type Input={
 identity:OpenIdentity; uid:string; question:string; previous:readonly TwinAccessQuestion[];
 settings?:TwinSettings|null; ledger?:HeldMindLedger; relationship?:ChatPage|null; // null means a selected workspace without its page
};
const clip=(value:string)=>value.length>300?value.slice(0,299)+'…':value;
const local=(answer:string)=>({answer:answer.slice(0,1200)});
const advanced=(answer:string)=>({...local(answer),offer:true as const});
const date=(ms:number)=>new Date(ms).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const note=/^(?:remember(?: that)?|note(?: that)?|my name is)\s+(.+)/i;

// Navigation copy only. The destination supplies availability, current
// quantities and a review. A question never creates a trade or a transfer.
function bankHelp(q:string,prior?:TwinAccessQuestion){
 if(/^(?:what can i do for free|what(?:'s| is) (?:included|free)|how (?:do|can) i use (?:my |the )?twin)\b/.test(q))
  return 'You can talk to me for free. I can build a plan from your tasks, work through expenses, draft messages and help you find saved payments. Which would help right now?';
 if(/^(?:(?:how|where) (?:do|can) i |help me )?(?:set up|create|customize|personalize) (?:a |my |the )?twin\b/.test(q))
  return 'Open Twin settings to choose a name and tell me how you want me to help. Save your changes, then come back here to try them out.';
 if(/^(?:draft|write|compose|prepare|help me (?:write|draft))\b/.test(q))return;
 if(/\boffline\b/.test(q)&&/\b(?:chat|talk|twin|use you)\b/.test(q))
  return 'Yes. I can help with plans, calculations and drafts offline, and use details saved on this device. Reconnect for live prices or new account activity.';
 if(/^(?:how (?:do|can) i |where can i )(?:send|transfer) (?:(?:her|him|them|someone) )?(?:money|funds|a payment)\b/.test(q))
  return 'Open your wallet, tap Send, and enter the amount and recipient. Check both on the review screen before you confirm.';
 if(/\b(?:pay|upgrade|paid|free)\b/.test(q)&&/\b(?:chat|talk|conversation|use my twin)\b/.test(q))
  return 'You can keep chatting here for free. I can help plan your day, work through a budget or draft a message. Advanced replies can use Neurons, and connected work may need an upgrade.';
 if(!/^(?:what|how|where|why|when|can i|do i|do they|are |is |explain|compare|tell me|help me understand|reserve\b|settlement\b|neurons?\b|neu\b)/.test(q))return;
 if(/\b(?:reserve|settlement)\b/.test(q)&&
    /\b(?:difference|compare|versus|vs|explain|mean|works?|which|what(?:'s| is| are)|used first|tell me about)\b/.test(q)&&
    !/\b(?:my|last|yesterday|transaction|payment id)\b/.test(q)){
  return 'Reserve is the part of your balance backed by funds. Bankeiz uses it first for payments. Settlement is value held in Φ and covers the remainder. Open your wallet and tap your balance to see the breakdown.';
 }
 if(/^(?:how (?:do|can) i (?:tell|check|know) if|where can i check).*\bpayment\b/.test(q))
  return 'Open Ledger and choose My history. Find the payment by name or amount, then open the receipt to check its recorded status.';
 if(/^(?:(?:where|how) (?:can|do) i (?:find|see|check) (?:my )?|where are my )(?:previous |past )?(?:purchases|payments|receipts)\b/.test(q))
  return 'Open Ledger and choose My history. Search by name or amount and expand the matching entry for its receipt.';
 if(/^(?:how (?:can|do) i (?:get paid|receive (?:money|a payment))|where (?:do|can) i find my (?:qr code|payment link))\b/.test(q))
  return 'Open your wallet and tap Receive. Show your QR code or copy the link to share it. You can enter a request amount first.';
 const named=/\b(?:neurons?|neu)\b/.test(q);
 const continued=prior?.answer?.includes('Open Neurons')&&
  (/\b(?:them|those|they)\b/.test(q)&&/\b(?:send|sending|transfer|sell|selling|receive|receiving|buy|buying|use|share|expire)\b/.test(q)||/\breceipt for that\b|^is that free\b/.test(q));
 if(!named&&!continued)return;
 if(/\b(?:spent|paid|received|sent|sold|bought|yesterday|last|who)\b/.test(q))return;
 if(continued&&/^is that free/.test(q))return 'Open Neurons to review the amount and any fees before confirming. I can’t verify a live quote from this chat.';
 if(/\bexpire\b/.test(q))return 'Personal top-ups never expire. Open Neurons to check your monthly allowance and visitor share.';
 if(/\b(?:history|purchases|receipts?|transactions?)\b/.test(q))
  return 'Open Ledger, choose My history, then Currencies. Expand a Neurons purchase to see its recorded amount and price.';
 if(/\b(?:visitors?|share)\b/.test(q))
  return 'Open Neurons and choose Visitor share to move unused monthly Neurons between you and your visitors. Top-ups stay personal.';
 if(/\b(?:send|sending|transfer)\b/.test(q))
  return 'Open Neurons and choose Send when available. Enter the recipient’s Receiz ID or public username and review the amount. One approval covers the whole transfer, including eligible Neurons from your plan or purchases.';
 if(/\b(?:receive|receiving)\b/.test(q))
  return 'Open Neurons and choose Receive when available. Share your Receiz ID with the sender.';
 if(/\b(?:sell|selling)\b/.test(q))
  return 'Open Neurons and choose Sell when available. Review your share of the pool and the Reserve and Settlement amounts before confirming. You may get back more or less than you paid.';
 if(/\b(?:buy|buying|get more|add|top up|price|cost|worth)\b/.test(q))
  return 'Open Neurons to see the current price. To add more for replies, choose an amount and review the locked price and funding before you confirm.';
 if(/\b(?:balance|how many|left|remaining)\b/.test(q))
  return 'Open Neurons to check your remaining balance for replies and any NEU held in your Wallet.';
 if(/\b(?:what|explain|tell me|work|used|use|why|need)\b/.test(q)||/^(?:neurons?|neu)[?.!]*$/.test(q))
  return 'Neurons (NEU) pay for advanced Twin replies. You can chat with me for free. Open Neurons to see your balance, the price and the options available to you.';
}

/** On-device display only. No session, remote execution, monetary authority or
 * changes to the owner's Mind. Read only the requested, already held view. */
export function localTwinReply({identity,uid,question,previous,ledger,relationship,settings}:Input){
 const q=question.toLowerCase().replaceAll('’',"'").trim();
 const prior=previous.at(-1);
 // A previous generation isn't evidence of what a real person said.
 const reported=q.match(/^(?:do you remember |can you remember )?what did ((?:my |our )?[\p{L}’'-]+(?: [\p{L}’'-]+)?) (?:say|tell (?:me|us)|write|think|decide|promise)\b/iu);
 if(reported&&reported[1]!=='i'){
  const speaker=reported[1];
  for(let i=previous.length-1;i>=0;i--){
   const line=previous[i].question.replace(/^(?:remember|note)(?: that)? /i,'');
   const lowered=line.toLowerCase().replaceAll('’',"'");
   if(lowered.startsWith(speaker+' ')&&/^(?:said|told (?:me|us)|wrote|thought|decided|promised)\b/.test(lowered.slice(speaker.length+1)))
    return local('You wrote “'+clip(line)+'”');
  }
  return local('I don’t have their words in this conversation. If you share what they said, I can help you think it through.');
 }
 const conversation=conversationalReply(question,previous);
 if(conversation)return local(conversation);
 if(/^(?:hi|hey|hello|good (?:morning|evening|afternoon))\b[ !,.?]*(?:twin|there)?[ !,.?]*$/.test(q)){
  const profile=relationship===undefined&&uid?identity.knownProfile?.():null;
  const name=preferredName(previous)||(profile?.userId===uid?profile.displayName?.trim().split(/\s+/)[0]:'');
  return local('Hey'+(name?' '+name:'')+'. '+(prior&&!/^(?:hi|hey|hello|my name is|call me)\b/i.test(prior.question)?'Want to keep going with “'+clip(prior.question)+'” or start something new?':'What do you need to get done today? Give me your list and how much time you have.'));
 }
 if(/^(?:thanks?|thank you)[,! ]+that helped[.! ]*$/.test(q))return local('You’re welcome. I’m glad that helped.');
 if(/^(?:thank you|thanks(?: for (?:(?:the|your) help|listening))?|perfect|great|awesome|cool|ok(?:ay)?)[.! ]*$/.test(q))return local('Anytime. What else would you like to work through?');
 if(relationship===undefined){
  const help=bankHelp(q.replace(/^(?:(?:please|can you|could you|would you|tell me) )+/,''),prior);
  if(help)return local(help);
 }
 if(/^(?:what can you(?: do| help(?: me)? with)?|who are you|how (?:can|do) you (?:help(?: me)?|work)|help)[?!. ]*$/.test(q))return local(relationship!==undefined
  ?'I’m your Twin. I can find shared work in this conversation or help you draft a reply. Nothing goes to the other person until you send it.'
  :'I can check your saved calendar, sort your day, look up payments, or draft a reply. Try “I have 30 minutes. I need to call Sam (10 min), review a quote (20 min) and write a report (40 min).”');
 if(note.test(question))return local('I’ll keep that in this conversation. You can ask me what you told me while it’s in our recent messages.');
 if(/\b(?:what (?:did i (?:say|tell|ask)|do you remember)|my name|remind me what|recap our|recap this chat)\b/.test(q)){
  const notes=previous.filter(row=>note.test(row.question));
  const rows=/my name/.test(q)?notes.filter(row=>/^my name is/i.test(row.question)).slice(-1):/remember|tell/.test(q)&&notes.length?notes.slice(-3):previous.slice(-3);
  return local(rows.length?'You said “'+rows.map(row=>clip(row.question)).join('”\n“')+'”':'I don’t have that in our recent messages. Tell me here and we can pick it up together.');
 }
 const request=q.replace(/^(?:(?:please|can you|could you|would you|i want you to|i need you to)\s+)+/,'');
 const screen=request.match(/^(?:open|show me|take me to|go to) (?:the |my )?(calendar|contacts|ledger|wallet|market|assets|neurons|profile|twin settings)[?!.]*$/)?.[1];
 if(screen&&relationship===undefined)return local('Open '+(screen==='wallet'?'your wallet':screen[0].toUpperCase()+screen.slice(1))+'.');
 const action=/^(?:automate|automatically (?:send|schedule|book|follow up)|schedule (?:a|an|my|the)|book (?:a|an|my|the)|send (?:a |an |the |my |this )?(?:message|email|invoice|reminder)|connect my)\b/.test(request)||
  /^(?:send|schedule) (?:it|that|this)\b/.test(request)&&!!prior?.answer?.startsWith('Here’s a draft');
 if(action)return advanced('I can write the message or plan the steps here for free. Business can prepare connected work for your review. Nothing has been sent or scheduled.');
 if(relationship===undefined&&/^(?:send|transfer)\b.*\b(?:neu|neurons?)\b/.test(request))
  return local('Nothing has moved. Open Neurons and choose Send when available. Review the recipient and amount before you confirm.');
 if(/^(?:send|pay|transfer|move|prepare (?:a |the )?(?:payment|transfer))\b.*(?:\$|\b(?:money|payment|funds|phi|neu|neurons?)\b)/.test(request))
  return advanced('You can send money yourself for free from the wallet. With Business I can prepare a supported payment for your review. Nothing has moved.');
 const result=localProductivity(question,previous,relationship?.conversation.title);
 if(result)return local(result);
 if(relationship!==undefined){
  if(!relationship||!uid)return local('I don’t have the conversation on this device yet. What would you like to work on together?');
  const work=relationshipWork(relationship,uid).slice(-3).reverse();
  if(work.length&&/work|attention|agreed|shared|invoice|payment|document|summary|recap/.test(q))
   return local('Here’s the recent work I can see with '+clip(relationship.conversation.title)+'.\n'+work.map(item=>clip(item.title)+' · '+date(Date.parse(item.createdAt))).join('\n'));
  return local('What outcome do you want with '+clip(relationship.conversation.title)+'? I can help draft a reply here.');
 }
 if(/\b(?:who am i|my (?:profile|username|receiz id))\b/.test(q)){
  const profile=uid?identity.knownProfile?.():null;
  const name=profile?.userId===uid?[profile.displayName,profile.username?'@'+profile.username:''].filter(Boolean).join(' · '):identity.accountUsername?.();
  return local(name?'Your profile here shows '+name+'.':'I don’t see a profile name on this device yet. What should I call you?');
 }
 if(/\b(?:balance|how much (?:money )?do i have|my wallet)\b/.test(q)){
  const held=identity.knownWallet?.();
  if(!uid||!held||held.wallet.userId!==uid||isWalletQuoteHeld(held))return local('I can’t confirm a balance from this device. Open your wallet to check the latest amount.');
  return local('Your last saved wallet balance was '+formatMoney(held.wallet.totalUsdCents)+' on '+date(Date.parse(held.observedAt))+'. Open your wallet for the latest available amount.');
 }
 if((/\b(?:calendar|meetings?|appointments?|what's next|schedule)\b/.test(q)||
   /^(?:today|tomorrow|what(?:'s| is| do i have| have i got)(?: on| for| happening| planned| coming up)? (?:today|tomorrow)|(?:am i|are we) (?:busy|free) (?:today|tomorrow))[?!. ]*$/.test(q))&&!/\b(?:payments?|transfers?|received|sent|spend|spent|paid|transactions?|ledger)\b/.test(q)){
  const organizer=uid?identity.knownOrganizerDisplay?.():null,now=new Date();
  const day=new Date(now);if(q.includes('tomorrow'))day.setDate(day.getDate()+1);
  const events=organizer?.accountUid===uid?visibleOrganizerEvents(organizer.events??[]).filter(e=>e.ownerUserId===uid&&e.source!=='system'&&Date.parse(e.endAt)>=now.getTime()
    &&(!/today|tomorrow/.test(q)||new Date(e.startAt).toDateString()===day.toDateString())).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt)).slice(0,3):[];
  return local(events.length?'Coming up on your saved calendar\n'+events.map(e=>date(Date.parse(e.startAt))+' · '+clip(calendarEventTitle(e,uid))).join('\n'):'I don’t see an upcoming event for that time on this device. Open Calendar to check the full schedule.');
 }
 const followUp=/^(?:and )?(?:when|how much|what about|show me|tell me more|the one before|previous|who was|which one|more detail)/.test(q);
 const topic=followUp&&prior?prior.question+' '+question:question;
 const accountActivity=/\b(?:(?:my|account|recent|wallet|payment|bank|ledger|last|saved) activity|activity (?:on|in|from) my (?:account|wallet))\b|^activity[?!. ]*$/i;
 const movements=/\b(?:payments?|transfers?|transactions?|(?:sent|received|paid|spend|spent)(?! (?:some |more |less |my )?(?:time|hours?|days?|minutes?|years?|weekends?|attention|a letter|an? (?:email|message))\b)|receipts?|purchases?|ledger)\b/i;
 if(followUp&&prior?.recordId||accountActivity.test(topic)||movements.test(topic)){
  const rows=uid?(ledger?.accountUid===uid?ledger.records:peekPrivateHistory(identity,uid)?.records):undefined;
  const payments=/\b(?:payments?|transfers?|sent|received|paid|spend|spent)\b/i.test(topic);
  const person=topic.match(/\b(?:to|from|with)\s+@?([\p{L}\p{N}_-]+)/iu)?.[1]?.toLowerCase();
  const direction=/\b(received|from)\b/i.test(topic)?'in':/\b(sent|paid|spend|spent|to)\b/i.test(topic)?'out':null;
  const aggregate=/\b(?:total|sum|average|analy[sz]e|analysis|breakdown|spend|spent|how much (?:did i|have i))\b/.test(q)||/\b(?:total|sum|average|analysis|breakdown)\b/i.test(topic)&&!prior?.recordId;
  const start=new Date();start.setHours(0,0,0,0);
  let until=Infinity;
  const period=topic.toLowerCase().match(/\b(?:today|yesterday|(?:last|this) (?:month|week))\b/g)?.at(-1);
  if(period?.endsWith('month'))start.setDate(1);
  if(period?.endsWith('week'))start.setDate(start.getDate()-(start.getDay()+6)%7);
  if(period==='yesterday'||period?.startsWith('last')){
   until=start.getTime();
   if(period==='last month')start.setMonth(start.getMonth()-1);
   else start.setDate(start.getDate()-(period==='last week'?7:1));
  }
  if(aggregate&&!period&&/\b(?:since|between|during|year|days|months|weeks|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(topic))
   return local('Which period should I use? I can total saved payments for today, yesterday, this week, last week, this month or last month.');
  const since=period?start.getTime():-Infinity;
  const seen=new Set<string>();
  let incoming=0n,outgoing=0n;
  const earlier=/\b(before|previous|second)\b/.test(q);
  const anchor=!aggregate&&followUp&&prior?.recordId?rows?.find(record=>record.id===prior.recordId):undefined;
  // Resolve a follow-up against the exact held entry. For a new lookup
  // keep only the two most recent matches, never serialize the whole Ledger.
  let latest:PublicRecord|undefined,previousMatch:PublicRecord|undefined;
  let newest=-Infinity,second=-Infinity;
  const cutoff=earlier&&anchor?Date.parse(anchor.time??''):Infinity;
  for(const record of rows??[]){
   if(anchor&&!earlier){latest=anchor;break;}
   if(payments&&!ledgerPaymentRole(record)&&!/\bpayment\b/i.test(ledgerRecordTitle(record)))continue;
   if(direction&&(record.authority!=='account-source-projection'||record.accountFlowConflict||record.accountFlow!==direction))continue;
   if(person){
    const parties=direction==='in'?[record.sender]:direction==='out'?[record.recipient]:[record.sender,record.recipient];
    if(!parties.some(name=>name?.toLowerCase().replace(/^@/,'')===person))continue;
   }
   const time=Date.parse(record.time??'');
   if(time<since||time>=until)continue;
   if(aggregate){
    if(!Number.isFinite(time)||!record.id||seen.has(record.id)||record.authority!=='account-source-projection'||
       record.accountFlowConflict||!['in','out'].includes(record.accountFlow??'')||!(/^\d{1,25}$/.test(record.amountUsdCents??''))||ledgerPaymentRole(record)!=='movement')continue;
    seen.add(record.id);
    const amount=BigInt(record.amountUsdCents!);
    if(record.accountFlow==='in')incoming+=amount;else outgoing+=amount;
    continue;
   }
   if(!(time<cutoff)||record.id===latest?.id)continue;
   if(time>newest){previousMatch=latest;second=newest;latest=record;newest=time;}
   else if(time>second){previousMatch=record;second=time;}
  }
  if(aggregate&&seen.size){
   const count=BigInt(seen.size);
   const format=(n:bigint)=>formatMoney(n.toString());
   return local('From '+seen.size+' matching saved payment'+(seen.size===1?'':'s')+'\n'+
    (direction==='out'?'Sent '+format(outgoing):direction==='in'?'Received '+format(incoming):
     'Received '+format(incoming)+' · Sent '+format(outgoing)+'\nNet '+format(incoming-outgoing))+
     '\nAverage payment '+format((incoming+outgoing+count/2n)/count));
  }
  const row=earlier&&!anchor?previousMatch:latest;
  if(!row)return local('I don’t see a matching '+(payments?'payment':'record')+' on this device. Check Ledger or tell me the amount and who it was for.');
  const [event]=bankTwinContextRecords([row]);
  return {...local('From your saved Ledger\n'+event.title+'.'),recordId:row.id};
 }
 const guide=guideReply(settings,uid,question);
 if(guide)return local(guide);
 if(/^(?:i want to |help me )?(?:keep track of|track|plan|manage) my (?:spending|expenses|budget)\b/.test(q))
  return local('How much do you want to set aside? Start with “My budget is $200” and tell me each expense as you go.');
 if(/\b(?:getting started|where (?:do i|to) start|stuck|can’t start|can't start)\b/.test(q)&&prior?.answer?.includes('most urgent'))
  return local('Start small. Name one thing that’s due soon and one thing you could finish in five minutes. We can decide between them together.');
 if(/(?:getting started|where (?:do i|to) start|(?:what|which one) (?:i |to |should i )?do first|what to do first|prioriti[sz]e my tasks)/.test(q))
  return local('Give me two or three things on your mind. Add any deadlines and how much time you have. I’ll suggest one thing to start with.');
 if(/\b(?:i feel|i'm feeling|stressed|stressing me out|overwhelmed|anxious|worried)\b/.test(q)&&
   !/\?|\b(?:help me (?:with|write|understand|think|decide)|write|suggest|give me|tell me|explain|brainstorm|create|compose|why|how|what if)\b/.test(q))return local('Let’s take one thing at a time. What feels most urgent right now?');
 const organizing=q.match(/^(?:i'm trying to |i need to |help me |can you help me )(?:put together|organi[sz]e|plan) (.{1,120}?)(?:[.?!]|$)/);
 if(organizing)return local('Let’s plan '+organizing[1]+'. When does it need to happen? Tell me what’s already decided and which tasks are still open.');
 const goal=question.match(/^(?:please\s+)?(?:help me (?:plan|start|organize)|i want to|my goal is to|make a plan (?:for|to))\s+(.+)/i)?.[1];
 const choice=question.match(/\b(?:torn between|deciding between|choose between|choosing between|debating between)\s+([^.!?]{2,90}?) and ([^.!?]{2,90})/i);
 if(choice)return {...local('What would you miss most about '+choice[1]+' if you chose '+choice[2]+'?'),compose:true as const};
 const fallback=goal?'For “'+clip(goal)+'”, what would count as done today? Send me the tasks and the minutes each one takes. I can work out what fits.':
  /\b(?:rewrite|draft|message|email|write)\b/.test(q)?'Who is this for, and what should they know? Try “Draft an email to Sam about Friday’s deadline.”':
  /\b(?:analy[sz]e|understand|compare|explain|research|summari[sz]e)\b/.test(q)?'Which part matters most to you? I can work with a passage you share here or compare numbers from your saved payments.':
  /\b(?:story|poem|lyrics?|song|brainstorm|ideas?|creative|imagery)\b/.test(q)?'What should someone picture or feel? Give me one detail you want to build around.':
  /^(?:how|why|what|when|where|who|can you|could you)\b/.test(q)?'I don’t have a reliable answer to that yet. If you share an example, we can work through it together.':
  'What’s the part you most want to figure out?';
 return {...local(fallback),compose:true as const};
}
