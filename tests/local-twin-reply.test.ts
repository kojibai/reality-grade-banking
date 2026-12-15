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
