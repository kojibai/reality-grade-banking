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
 ledger?:HeldMindLedger; relationship?:ChatPage|null; // null means a selected workspace without its page
};
const clip=(value:string)=>value.length>300?value.slice(0,299)+'…':value;
const local=(answer:string)=>({answer:answer.slice(0,1200)});
const advanced=(answer:string)=>({...local(answer),offer:true as const});
const date=(ms:number)=>new Date(ms).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const note=/^(?:remember(?: that)?|note(?: that)?|my name is)\s+(.+)/i;

/** On-device display only. No session, remote execution, monetary authority or
 * changes to the owner's Mind. Read only the requested, already held view. */
export function localTwinReply({identity,uid,question,previous,ledger,relationship}:Input){
 const q=question.toLowerCase().replaceAll('’',"'").trim();
 const prior=previous.at(-1);
 if(/^(?:hi|hey|hello|good (?:morning|evening|afternoon))\b[ !,.?]*(?:twin|there)?[ !,.?]*$/.test(q)){
  const profile=relationship===undefined&&uid?identity.knownProfile?.():null;
  const name=profile?.userId===uid?profile.displayName?.trim().split(/\s+/)[0]:'';
  return local('Hey'+(name?' '+name:'')+'. '+(prior?'Want to keep going with “'+clip(prior.question)+'” or start something new?':'What’s on your mind?'));
 }
 if(/^(?:thank you|thanks|perfect|great|awesome|cool|ok(?:ay)?)[.! ]*$/.test(q))return local('Anytime. What else would you like to work through?');
 if(/^(?:what can you|who are you|how (?:can|do) you|help[?!. ]*$)/.test(q))return local(relationship!==undefined
  ?'I’m your Twin. I can find shared work in this conversation or help you draft a reply. Nothing goes to the other person until you send it.'
  :'I’m your Twin. I can look up a payment, check your saved calendar, or help you draft a message. Try “What’s next on my calendar?”');
 if(note.test(question))return local('I’ll keep that in this conversation. You can ask me what you told me while it’s in our recent messages.');
 if(/\b(?:what (?:did i (?:say|tell|ask)|do you remember)|my name|remind me what|recap our|recap this chat)\b/.test(q)){
  const notes=previous.filter(row=>note.test(row.question));
  const rows=/my name/.test(q)?notes.filter(row=>/^my name is/i.test(row.question)).slice(-1):/remember|tell/.test(q)&&notes.length?notes.slice(-3):previous.slice(-3);
  return local(rows.length?'You said “'+rows.map(row=>clip(row.question)).join('”\n“')+'”':'I don’t have that in our recent messages. Tell me here and we can pick it up together.');
 }
 if(/\b(?:automate|automatically|schedule (?:a|an|my|the)|book (?:a|an|my|the)|send (?:a |an |the )?(?:message|email|invoice|reminder)|every (?:morning|week|day|month)|connect my|research|advanced (?:analysis|intelligence))\b/.test(q))
  return advanced('I can help plan that here. Business lets your Twin work with connected tools. Your request will be here when you return. Nothing has been sent or scheduled.');
 if(/\b(?:send|pay|transfer|move|prepare)\b.*(?:\$|\b(?:money|payment|funds|to|phi|neu)\b)/.test(q))
  return advanced('You can send money yourself for free from the wallet. With Business I can prepare a supported payment for your review. Nothing has moved.');
 if(/\b(?:write|draft|prepare|compose|help me with)\b.*\b(?:reply|message|follow.up|email|reminder|thank.you)\b/.test(q)){
  const name=relationship?.conversation.title;
  const greeting=name?'Hi '+clip(name)+', ':'Hi, ';
  const topic=question.match(/\b(?:about|regarding|for)\s+(.+?)[.?!]*$/i)?.[1];
  return local('Here’s a draft you can edit.\n\n'+greeting+(/pay|invoice|overdue/.test(q)
    ?'I’m following up on '+(topic?clip(topic):'the payment')+'. Could you confirm when I should expect it? If you’ve already sent it, thank you.'
    :/thank/.test(q)?'thank you for '+(topic?clip(topic):'taking the time to help')+'. I really appreciate it.'
    :'I wanted to follow up'+(topic?' about '+clip(topic):'')+'. What would be a good next step for you?'));
 }
 if(relationship!==undefined){
  if(!relationship||!uid)return local('I don’t have the conversation on this device yet. What would you like to work on together?');
  const work=relationshipWork(relationship,uid).slice(-3).reverse();
  if(work.length&&/work|attention|agreed|shared|invoice|payment|document|summary|recap/.test(q))
   return local('Here’s the recent work I can see with '+clip(relationship.conversation.title)+'.\n'+work.map(item=>clip(item.title)+' · '+date(Date.parse(item.createdAt))).join('\n'));
  return advanced('What outcome do you want with '+clip(relationship.conversation.title)+'? I can help draft a reply here. Business can turn this conversation into a proposal for review.');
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
 if(/\b(?:calendar|today|tomorrow|meetings?|appointments?|what's next|schedule)\b/.test(q)&&!/\b(?:payment|sent|spent|paid|transaction)\b/.test(q)){
  const organizer=uid?identity.knownOrganizerDisplay?.():null,now=new Date();
  const day=new Date(now);if(q.includes('tomorrow'))day.setDate(day.getDate()+1);
  const events=organizer?.accountUid===uid?visibleOrganizerEvents(organizer.events??[]).filter(e=>e.ownerUserId===uid&&e.source!=='system'&&Date.parse(e.endAt)>=now.getTime()
    &&(!/today|tomorrow/.test(q)||new Date(e.startAt).toDateString()===day.toDateString())).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt)).slice(0,3):[];
  return local(events.length?'Coming up on your saved calendar\n'+events.map(e=>date(Date.parse(e.startAt))+' · '+clip(calendarEventTitle(e,uid))).join('\n'):'I don’t see an upcoming event for that time on this device. Open Calendar to check the full schedule.');
 }
 const followUp=/^(?:and )?(?:when|how much|what about|show me|tell me more|the one before|previous|who was|which one|more detail)/.test(q);
 const topic=followUp&&prior?prior.question+' '+question:question;
 if(followUp&&prior?.recordId||/\b(?:payments?|transfers?|transactions?|sent|received|paid|activity|receipts?|purchases?|ledger)\b/i.test(topic)){
  const rows=uid?(ledger?.accountUid===uid?ledger.records:peekPrivateHistory(identity,uid)?.records):undefined;
  const payments=/\b(?:payments?|transfers?|sent|received|paid)\b/i.test(topic);
  const person=topic.match(/\b(?:to|from|with)\s+@?([\p{L}\p{N}_-]+)/iu)?.[1]?.toLowerCase();
  const direction=/\b(received|from)\b/i.test(topic)?'in':/\b(sent|paid|to)\b/i.test(topic)?'out':null;
  const earlier=/\b(before|previous|second)\b/.test(q);
  const anchor=followUp&&prior?.recordId?rows?.find(record=>record.id===prior.recordId):undefined;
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
   if(!(time<cutoff)||record.id===latest?.id)continue;
   if(time>newest){previousMatch=latest;second=newest;latest=record;newest=time;}
   else if(time>second){previousMatch=record;second=time;}
  }
  const row=earlier&&!anchor?previousMatch:latest;
  if(!row)return advanced('I don’t see a matching '+(payments?'payment':'record')+' on this device. Check Ledger or tell me the amount and who it was for. Business can help review connected records.');
  const [event]=bankTwinContextRecords([row]);
  return {...local('From your saved Ledger\n'+event.title+'.'),recordId:row.id};
 }
 if(/what.s owed|\bdue\b|outstanding|invoice|business|client|report|proposal|contract|\bwork\b/.test(q))return advanced('I can help you outline the next step here. Business can review the records you choose and prepare work for your approval. What outcome do you need?');
 if(/\b(?:i feel|i'm feeling|stressed|overwhelmed|anxious|worried)\b/.test(q))return local('Let’s take one thing at a time. What feels most urgent right now?');
 if(/\b(?:question|understand|analysis)\b/.test(q))return advanced('What would you like to understand? I can work from a saved payment or a detail you give me here. Business adds deeper analysis across connected records.');
 if(/\b(?:can you|could you|please)\b/.test(q))return local('Which part should we tackle first? I can check your saved activity, help you write a message or look at your calendar.');
 return local('What would you like to do with that? We could turn it into a message, or you can ask me about your schedule or a payment.');
}
