// @vitest-environment happy-dom
import './helpers/held-kai';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {createBankOperations} from '../src/receiz/bank-operations';
import {createNativeAssets} from '../src/receiz/native-asset';
import {nativeAssetChallenge,type NativeAssetRequest} from '../src/receiz/native-asset-protocol';
import {readNeuronGap} from '../src/receiz/neuron-funding';
import {NativeOperation} from '../src/features/account/NativeOperation';
import type {OpenIdentity} from '../src/receiz/native-identity';
import {neuronTradeQuote} from '../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
vi.mock('../src/features/deposit/ReceizCardCheckout',()=>({
  ReceizCardCheckout:({onCheck}:{onCheck():Promise<void>})=><button onClick={onCheck}>Check deposit</button>,
}));
const keyId='a'.repeat(64),assetId='b'.repeat(64),quantityMicro='1000000000';
const input={kind:'buy-currency' as const,assetId,quantityMicro};
const quote=neuronTradeQuote(12345,10000,0n,0n,BigInt(quantityMicro),true);
const expiresAtKaiUPulse=9000000000000000;
function shortfall(requestId:string,changes:object={}){
  return {status:409,payload:{error:'BANK_ASSET_NEURON_WALLET_SHORTFALL',funding:{keyId,assetId,requestId,
    quantityMicro,quote,reserveCents:'400',settlementCents:'300',shortfallCents:'305',expiresAtKaiUPulse,...changes}}};
}
it('requires exact operation, account, quantity, spread and positive delta',()=>{
  const request={...input,requestId:'id'} as NativeAssetRequest;
  expect(readNeuronGap(shortfall('id'),request,keyId)?.funding.shortfallCents).toBe('305');
  for(const change of [{assetId:keyId},{requestId:'new'},{quantityMicro:'1'},{keyId:assetId},
     {reserveCents:'401'},{shortfallCents:'0'},{quote:{...quote,spreadCents:'0'}}])
    expect(readNeuronGap(shortfall('id',change),request,keyId)).toBeNull();
  expect(readNeuronGap(shortfall('id'),{...request,twin:true} as NativeAssetRequest,keyId)).toBeNull();
});
async function fixture(change:object={},existing=false){
  const ownerReceizId='owner.receiz.id',execute=vi.fn(),requests:string[]=[];
  const assets=createNativeAssets({ownerReceizId,keyId,assertOpen(){},lock:async run=>run(),
    store:{read:async()=>null,write:async()=>{throw Error('Unexpected write');}},
    sign:async()=>{execute();throw Error('Unexpected consent');},
    request:async(path,body)=>{
      if(!path.includes('/prepare?'))throw Error('Unexpected execution');
      const requestId=(body as NativeAssetRequest).requestId;requests.push(requestId);
      if(requests.length===1)throw shortfall(requestId,change);
      const updated=neuronTradeQuote(12346,9900,0n,0n,BigInt(quantityMicro),true);
      const review={schema:'receiz.bank.native-asset-review.v1',request:body,keyId,planDigest:'c'.repeat(64),terms:{
        assetDigest:'e'.repeat(64),neuronQuote:updated,quantityMicro,expiresAtKaiUPulse,recipient:null,
        debitUsdCents:'995',debitPhiMicro:'9950',creditUsdCents:'0',creditPhiMicro:'0',feeUsdCents:'0',
        fundingComponents:[{rail:'reserve',amountUsdCents:'705',amountPhiMicro:'7050'},{rail:'settlement',amountUsdCents:'290',amountPhiMicro:'2900'}]}};
      return {...review,ticket:'cc1.fixture',challengeB64Url:nativeAssetChallenge(review as never)};
    }});
  const operations=createBankOperations({ownerReceizId,assertOpen(){},assets,
    store:{load:async()=>null,saveNew:async()=>{},replace:async()=>{}},context:async()=>{throw Error('No generic fallback');},lock:async run=>run()});
  const checkout={sessionId:'cs_test_funding_neuron',clientSecret:'fixture',amountUsdCents:'305'};
  const begin=vi.fn(async()=>checkout),check=vi.fn(async()=>({status:'credited'}));
  const identity={operations:async()=>operations,binding:{keyId},pendingCardDeposit:async()=>existing?checkout:null,
    beginCardDeposit:begin,checkCardDeposit:check} as unknown as OpenIdentity;
  const host=document.createElement('div'),root=createRoot(host);
  const click=async(text:string,twice=false)=>act(async()=>{
    const button=[...host.querySelectorAll('button')].find(b=>b.textContent?.includes(text));
    if(!button)throw Error(host.textContent||'Missing button');
    button.click();if(twice)button.click();
  });
  await act(async()=>root.render(<NativeOperation title="Purchase" confirmLabel="Confirm purchase"
    identity={identity} input={()=>input} inputKey="neu" onRefresh={()=>{}}>Buy NEU</NativeOperation>));
  await click('Review purchase');
  await act(async()=>{await import('../src/features/account/NeuronCardFunding');});
  return {host,begin,check,click,requests,execute,close:()=>act(async()=>root.unmount())};
}
it('funds the exact difference once, checks a settling deposit, then re-quotes without signing',async()=>{
  const f=await fixture();
  try{
    expect(f.host.textContent).toContain('$10.05');expect(f.host.textContent).toContain('$4.00');
    expect(f.host.textContent).toContain('$3.00');expect(f.begin).not.toHaveBeenCalled();
    await f.click('Add $3.05 by card',true);
    expect(f.begin).toHaveBeenCalledExactlyOnceWith('3.05',true);
    f.check.mockResolvedValueOnce({status:'settling'});await f.click('Check deposit',true);
    expect(f.requests).toHaveLength(1);
    await f.click('Check deposit');
    expect(new Set(f.requests).size).toBe(2);expect(f.execute).not.toHaveBeenCalled();
    await vi.waitFor(()=>expect(f.host.textContent).toContain('$9.95'));expect(f.host.textContent).toContain('$7.05');
    expect(f.host.querySelector<HTMLInputElement>('input[type=checkbox]')?.checked).toBe(false);
  }finally{await f.close();}
});
it('shows the deposit minimum and retained extra, and does not create a second checkout on reopen',async()=>{
  const f=await fixture({settlementCents:'600',shortfallCents:'5'},true);
  try{
    expect(f.host.textContent).toContain('$0.45 stays in Reserve');
    await f.click('Add $0.50 by card');expect(f.begin).not.toHaveBeenCalled();
    expect(f.host.textContent).toContain('Check existing deposit');
    f.check.mockRejectedValueOnce(Error('Offline'));await f.click('Check existing deposit');
    expect(f.requests).toHaveLength(1);expect(f.execute).not.toHaveBeenCalled();
  }finally{await f.close();}
});
it('leaves an expired order unsubmitted without opening a card',async()=>{
  const f=await fixture({expiresAtKaiUPulse:1});
  try{expect(f.begin).not.toHaveBeenCalled();expect(f.host.textContent).not.toContain('by card');}
  finally{await f.close();}
});

it('returns to review after an unpaid deposit without submitting or reopening checkout',async()=>{
  const f=await fixture();
  try{
    await f.click('Add $3.05 by card');
    f.check.mockResolvedValueOnce({status:'unpaid'});
    await f.click('Check deposit');
    await vi.waitFor(()=>expect(f.host.textContent).toContain('$9.95'));
    expect(f.begin).toHaveBeenCalledOnce();
    expect(f.host.textContent).not.toContain('added to Reserve');
    expect(f.execute).not.toHaveBeenCalled();
  }finally{await f.close();}
});
