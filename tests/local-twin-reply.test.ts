import {expect,it,vi} from 'vitest';
import {localTwinReply} from '../src/receiz/local-twin-reply';
import {readTwinQuestions} from '../src/receiz/messaging-retention';
import type {OpenIdentity} from '../src/receiz/native-identity';
import type {PublicRecord} from '../src/receiz/public-network';

const uid='held-owner';
const identity={} as OpenIdentity;
const transfer=(id:string,accountFlow:'in'|'out',recipient='@Sam')=>({
 id,accountFlow,recipient,source:'wallet',authority:'account-source-projection',kind:'chat_transfer',
 time:'2026-12-0'+id+'T12:00:00Z',amountUsdCents:id+'00',evidence:{},
} as PublicRecord);
it('uses the held direction and party, then keeps the exact linked payment through a local follow-up',()=>{
 const records=[transfer('2','out'),transfer('4','in'),transfer('1','out'),transfer('3','out','Sammy')];
 const question='What was my last payment to Sam?';
 const input={identity,uid,question,ledger:{accountUid:uid,records},previous:[]};
 const result=localTwinReply(input);
 expect(result).toMatchObject({recordId:'2',answer:expect.stringContaining('$2.00')});
 const previous=readTwinQuestions(JSON.parse(JSON.stringify([{id:'one',question,...result}])));
 records.push(transfer('5','out'));
 expect(localTwinReply({...input,question:'How much?',previous})).toEqual(result);
 expect(localTwinReply({...input,question:'The one before?',previous})).toMatchObject({recordId:'1'});
 expect(localTwinReply({...input,question:'What was the last payment I received?'})).toMatchObject({recordId:'4'});
});
it('answers from this owner’s calendar only and keeps private data out of a relationship',()=>{
 const now=Date.now(),event={metadata:{},title:'Meet Dana',source:'manual',ownerUserId:uid,startAt:new Date(now+60000).toISOString(),endAt:new Date(now+120000).toISOString()};
 const knownOrganizerDisplay=vi.fn(()=>({accountUid:uid,events:[event,{...event,ownerUserId:'other',title:'Private'}]}));
 const input={identity:{knownOrganizerDisplay} as unknown as OpenIdentity,uid,question:'What is on my calendar?',previous:[]};
 const reply=localTwinReply(input);
 expect(reply.answer).toContain('Meet Dana');expect(reply.answer).not.toContain('Private');
 expect(localTwinReply({...input,relationship:null}).answer).not.toContain('Meet Dana');
 expect(knownOrganizerDisplay).toHaveBeenCalledOnce();
});
it('never presents another account’s saved wallet as this owner’s balance',()=>{
 const account={knownWallet:()=>({wallet:{userId:'other',totalUsdCents:'2500'}})} as unknown as OpenIdentity;
 expect(localTwinReply({identity:account,uid,question:'My balance?',previous:[]}).answer).not.toContain('$25');
});

it('keeps analysis and missing evidence free even when the request mentions paid capabilities',()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 try{
  for(const question of ['Explain my last payment','My saved question','Help me understand this','Help me plan this project',
    'Help with the work I need to finish','Give me deep analysis of my business','How do I automate invoices?',
    'I send an email every week','Research these notes','Draft an email about how to send a payment']){
   const reply=localTwinReply({identity,uid,question,previous:[]});
   expect(reply.answer).toBeTruthy();expect(reply,question).not.toHaveProperty('offer');
  }
  expect(fetcher).not.toHaveBeenCalled();
 }finally{vi.unstubAllGlobals();}
});

it('keeps cents exact, including remainder shares, follow-ups and equal profit across an edit',()=>{
 const previous:ReturnType<typeof readTwinQuestions>=[];
 const ask=(question:string)=>{
  const reply=localTwinReply({identity,uid,question,previous});
  previous.push({id:String(previous.length),question,...reply});return reply;
 };
 expect(ask('What is 20% of $250?').answer).toContain('$50.00');
 expect(ask('What about 15%?').answer).toContain('$37.50');
 expect(ask('Split $100 between 3').answer).toContain('1 pay $33.34 and 2 pay $33.33');
 expect(ask('What is 0.1 + 0.2?').answer).toContain('0.30');
 expect(ask('Our sales went from $800 to $1000 and costs from $400 to $600. Did profit improve? Explain.').answer).toContain('Profit stayed at $400.00');
 expect(ask('Draft an email to Mara about that result.').answer).toContain('Mara, Profit stayed at $400.00');
 expect(ask('Make it warmer.').answer).toContain('Profit stayed at $400.00');
 expect(ask('Send it')).toMatchObject({offer:true});
 expect(ask('Prioritize: Plan lunch; Pay invoice today; Call Sam tomorrow').answer).toBe('1. Pay invoice today\n2. Call Sam tomorrow\n3. Plan lunch');
});

it('totals only actual owner movements once and never counts a second execution witness or a conflicting flow',()=>{
 const records=[transfer('2','out'),transfer('4','in'),transfer('2','out'),{...transfer('5','in'),accountFlowConflict:true as const},
   {...transfer('3','out'),kind:'wallet.transfer.connect'}];
 const input={identity,uid,question:'Analyze my payments',ledger:{accountUid:uid,records},previous:[]};
 expect(localTwinReply(input).answer).toContain('Received $4.00 · Sent $2.00\nNet $2.00\nAverage payment $3.00');
 expect(localTwinReply({...input,question:'How much have I spent?'}).answer).toContain('Sent $2.00');
 expect(localTwinReply({...input,relationship:null}).answer).not.toContain('$');
 expect(localTwinReply({...input,uid:'other'}).answer).not.toContain('$');
});
