// Exercise projection after file verification. Canonical file checks run in public-ledger-proof.
import {expect,it,vi} from 'vitest';
import {readKaiExecutionBound} from '../node_modules/@receiz/sdk/dist/v124Kai.js';
import {publicLedgerDisplayRows,ledgerDisplayPulse} from '../src/receiz/public-ledger-continuity';

const custody=new WeakSet<object>();
vi.mock('../src/receiz/public-ledger-proof',()=>({
 heldPublicLedgerFile:(review:object)=>{if(!custody.has(review))throw Error('CUSTODY_REQUIRED');},
}));
function review(artifactSha256:string,kaiUpulse:string,sourceHistory:string[]){
 const value={artifactSha256,snapshot:{ledgerId:'a'.repeat(64),kaiUpulse,sourceHistory,records:[]}};
 custody.add(value);
 return value;
}

it('continues a selected Ledger for display offline without resetting on reread or authorizing execution',async()=>{
 let elapsed=0;
 const now=vi.spyOn(performance,'now').mockImplementation(()=>elapsed);
 const date=vi.spyOn(Date,'now').mockReturnValue(0);
 const fetcher=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('offline'));
 try{
  const selected=review('selected','500000000',['held']);
  const foreign=review('conflict','900000000',['other']);
  await expect(publicLedgerDisplayRows({...selected} as never,[])).rejects.toThrow('CUSTODY');
  expect(ledgerDisplayPulse(1)).toBe(1);
  await publicLedgerDisplayRows(selected as never,[]);
  expect(ledgerDisplayPulse(1)).toBe(500);
  date.mockReturnValue(7_000_000_000_000);
  expect(ledgerDisplayPulse(1)).toBe(500);
  elapsed=12000;
  const later=ledgerDisplayPulse(1);
  expect(later).toBeGreaterThan(500);
  await publicLedgerDisplayRows(selected as never,[]);
  expect(ledgerDisplayPulse(1)).toBe(later);
  await publicLedgerDisplayRows(foreign as never,[]);
  expect(ledgerDisplayPulse(1)).toBe(later);
  expect(ledgerDisplayPulse(900)).toBe(900);
  expect(()=>readKaiExecutionBound('head')).toThrow('KAI_RECONNECT_REQUIRED');
  expect(fetcher).not.toHaveBeenCalled();
 }finally{now.mockRestore();date.mockRestore();fetcher.mockRestore();}
});
