import {appendOlderWalletRecords,mergePublicRecords} from '../src/receiz/public-network';
import { expect, it, vi } from 'vitest';
import { parsePrivateHistoryPage, privateHistoryPath, validatePrivateLedgerPages } from '../src/receiz/private-history';
import { permittedNativePath } from '../src/receiz/native-transport';
it('accepts only a history page bound to the already-confirmed account', () => {
  const response = { ok: true, accountUserId: 'current', nextCursor: 'older_cursor', events: [{ id: 'credit:1', kind: 'reserve_credit', createdAt: '2026-10-14T12:00:00Z', amountUsdCents: '25000', actor: { userId: 'current', username: 'me' } }] };
  expect(parsePrivateHistoryPage(response, 'current')).toMatchObject({ nextCursor: 'older_cursor', records: [{ amountUsdCents: '25000' }], origin: 'private-account' });
  expect(() => parsePrivateHistoryPage(response, 'foreign')).toThrow('ACCOUNT_MISMATCH');
  expect(() => parsePrivateHistoryPage({ ...response, accountUserId: undefined }, 'current')).toThrow('ACCOUNT_MISMATCH');
});
it('restricts private reads to fixed bounded pagination without account selectors or anchor creation', () => {
  expect(permittedNativePath(privateHistoryPath('older_cursor'), 'GET')).toBe(true);
  expect(permittedNativePath('/api/wallet/ledger?limit=100&includeReceiz=0&userId=foreign', 'GET')).toBe(false);
  expect(permittedNativePath('/api/wallet/ledger?limit=100&includeReceiz=1', 'GET')).toBe(false);
  expect(permittedNativePath(privateHistoryPath(), 'POST')).toBe(false);
  expect(() => privateHistoryPath('../foreign')).toThrow();
});
it('exports only bounded failure diagnostics, never private response payloads or messages', async () => {
  const { privateHistoryFailureCode } = await import('../src/receiz/private-history');
  expect(privateHistoryFailureCode({ status: 401, payload: { bearer: 'do-not-export' } })).toBe('HTTP_401');
  expect(privateHistoryFailureCode(new Error('private account and arbitrary secret'))).toBe('PRIVATE_HISTORY_READ_UNAVAILABLE');
});
it('retains the complete bound Ledger response beneath its display rows',()=>{
 const original={ok:true,accountUserId:'current',nextCursor:null,events:[{id:'debit:1',kind:'wallet_ledger_entry',direction:'debit',amountPhiMicro:'1250000',amountUsdCents:'250',valueReceipt:{settledUsdCents:'0',phiUsdCents:'250',fundingSource:'sovereign'},proofBundle:{bundleHash:'a'.repeat(64)}}],rollup:{totalPhiCreditMicro:'2000000',totalPhiDebitMicro:'1250000'},accountSource:{head:'b'.repeat(64)}};
 const page=parsePrivateHistoryPage(original,'current');expect(JSON.parse(page.sourceJson)).toEqual(original);original.events[0].amountPhiMicro='999';expect(JSON.parse(page.sourceJson).events[0].amountPhiMicro).toBe('1250000');
});

it('projects held source text once without serializing it again and checks changed pages',()=>{
  const page={cursor:null,json:JSON.stringify({ok:true,accountUserId:'current',events:[],nextCursor:null})};
  const stringify=vi.spyOn(JSON,'stringify'),parse=vi.spyOn(JSON,'parse');
  try {
    for(let i=0;i<30;i++)validatePrivateLedgerPages([page],'current');
    expect(parse.mock.calls.filter(([input])=>input===page.json)).toHaveLength(1);
    expect(stringify.mock.calls.filter(([value])=>value?.accountUserId==='current')).toHaveLength(0);
  } finally { stringify.mockRestore();parse.mockRestore(); }
  page.json=page.json.replace('current','other');
  expect(()=>validatePrivateLedgerPages([page],'current')).toThrow('ACCOUNT_MISMATCH');
  const wide=JSON.stringify({ok:true,accountUserId:'current',events:[],nextCursor:null,data:'界'.repeat(2800000)});
  expect(()=>validatePrivateLedgerPages([{cursor:null,json:wide}],'current')).toThrow('CAPACITY_EXCEEDED');
});

it('appends disjoint older wallet pages without reprojecting held rows and delegates overlaps and late arrivals',()=>{
 const batch=(top:number)=>parsePrivateHistoryPage({ok:true,accountUserId:'mine',nextCursor:null,
  events:Array.from({length:100},(_,i)=>({id:'row'+(top-i),kind:'reserve_credit',pulse:String(top-i),amountUsdCents:'500'}))},'mine').records;
 const known=mergePublicRecords([],Array.from({length:6},(_,i)=>batch(1000-i*100)).flat());
 const page=batch(400);
 const expected=mergePublicRecords(known,page);
 let reads=0;
 const held=known[0];
 known[0]=new Proxy(held,{get(target,key,receiver){if(key==='pulse'||key==='kaiUpulse')reads++;return Reflect.get(target,key,receiver);}});
 const combined=appendOlderWalletRecords(known,page);
 expect(reads).toBe(0);
 expect(combined).toEqual(expected);
 expect(combined[0]).toBe(known[0]);
 expect(known).toHaveLength(600);
 known[0]=held;
 for(const next of [batch(450),batch(1200),page.slice().reverse(),[...page,page[0]],
   [{...page[0],kind:'market.share.import'}],batch(400).map(r=>({...r,pulse:null}))]){
  expect(appendOlderWalletRecords(known,next)).toEqual(mergePublicRecords(known,next));
 }
});
