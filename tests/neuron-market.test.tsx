// @vitest-environment happy-dom
import {readFileSync} from 'node:fs';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {it, expect, vi} from 'vitest';
import {IssueCurrency} from '../src/features/assets/IssueCurrency';
import {neuronCharter} from '../src/features/voting/neuron-charter';
import {LedgerCurrencyDetails} from '../src/features/ledger/LedgerCurrency';
import {readGovernanceTerms} from '../src/receiz/governance-documents';
import {executedUnitMicros,unitDollars,readPublicCurrencyActivity,retainCurrencyPriceHistory} from '../src/receiz/currency-ledger-view';
import {publicNativeAssetBinding} from '../src/receiz/native-asset-public-binding';
import type {OpenIdentity} from '../src/receiz/native-identity';
import type {BankOperationInput} from '../src/receiz/bank-operations';

const review=vi.hoisted(()=>({input:undefined as undefined|(()=>BankOperationInput)}));
vi.mock('../src/features/account/NativeOperation',()=>({NativeOperation:(props:{input:()=>BankOperationInput;children:unknown})=>{
  review.input=props.input;
  return props.children;
}}));
const assetId='3a'.repeat(32);
const signer={keyId:'fa88b59e8aff5213f06712e81583578adfd10c807db8544bd2f44a558e802060',artifactOwnerReceizId:'bjklock.receiz.id'};
it('offers a founder draft only on explicit choice and keeps actual signing behind native review',async()=>{
  const host=document.createElement('div'),root=createRoot(host);
  const identity={binding:signer} as OpenIdentity;
  const fetchMark=vi.fn(async()=>new Response(new Uint8Array(readFileSync('public/neuron.png')),{headers:{'content-type':'image/png'}}));
  vi.stubGlobal('fetch',fetchMark);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const render=(actor:OpenIdentity)=>act(async()=>root.render(<IssueCurrency identity={actor} onRefresh={()=>{}}/>));
  try{
    await render({binding:{...signer,keyId:assetId}} as OpenIdentity);
    expect(host.textContent).not.toContain('Prepare Neuron');
    await render(identity);
    expect(fetchMark).not.toHaveBeenCalled();
    await act(async()=>{
      [...host.querySelectorAll('button')].find(el=>el.textContent?.includes('Prepare Neuron'))!.click();
      await vi.waitFor(()=>expect(fetchMark).toHaveBeenCalledOnce());
    });
    await vi.waitFor(()=>expect(host.textContent).toContain('Issued on purchase'));
    expect(host.textContent).toContain('0 NEU');
    expect(host.querySelector('input[aria-label="Supply cap"]')).toBeNull();
    expect(review.input?.()).toMatchObject({kind:'issue-currency',definition:{name:'Neuron',symbol:'NEU',units:'1'},
      policy:{kind:'fixed-reserve-pool',preset:'currency',issuerControls:true,issueOnPurchase:true,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}});
    await render({binding:{...signer,keyId:assetId}} as OpenIdentity);
    expect(host.textContent).toContain('original identity');
  }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});

it('uses the charter reader and keeps all supply changes bound to the signed policy',()=>{
  const draft={kind:'charter',rules:{...neuronCharter,name:'Neuron · NEU',founders:['test.member'],
    execution:{rule:'unanimous-evidence-closure-v1',custodian:'test.member',registerProofObjectId:assetId,
      registerGenesisHead:assetId,treasury:null,currency:{assetId,minimumPriceUsdCents:'1',maximumPriceUsdCents:'1',allowSalesPause:true}}}};
  expect(readGovernanceTerms(draft)).toEqual(draft);
  const currency={symbol:'NEU',issuerControls:true,supplyMicro:'0',priceUsdCentsPerUnit:'1',preset:'currency',issueOnPurchase:true};
  const binding=(changes:object)=>publicNativeAssetBinding({id:assetId,issuanceSourceSha256:assetId,headSourceSha256:assetId,
    publicCertificateSha256:assetId,currency:{...currency,...changes}});
  expect(binding({})?.currency).toEqual(currency);
  for(const change of [{issueOnPurchase:false},{issuerControls:false},{adaptiveSupply:true},{poolPricing:true},{quantityIncrementMicro:'1000'}])
    expect(binding(change)).toBeUndefined();
});
it('shows the event price, sale proceeds and the held NEU chart without requesting a quote',async()=>{
  const host=document.createElement('div'),root=createRoot(host);
  const network=vi.fn(async()=>{throw Error('unnecessary request');});
  vi.stubGlobal('fetch',network);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  try{
    const at='2026-12-14T21:05:00.000Z',currency=readPublicCurrencyActivity({assetId,symbol:'NEU',priceUsdCentsPerUnit:'2',quantityMicro:'7000000',tradeUsdCents:'7'});
    expect(currency).toBeTruthy();
    retainCurrencyPriceHistory({id:assetId,artifact:assetId,history:[assetId]},new Map([[assetId+':NEU',
      [{at,usdCents:'2',kaiUPulse:'1000000'},{at:'2026-12-14T22:00:00.000Z',usdCents:'3',kaiUPulse:'2000000'}]]]));
    await act(async()=>root.render(<LedgerCurrencyDetails currency={currency!} at={at} kind="asset.sell-currency"/>));
    expect(host.textContent).toContain('7 NEU');
    expect(host.textContent).toContain('$0.02 per NEU');
    expect(host.textContent).toContain('$0.07');
    expect(host.querySelector('svg')).toBeTruthy();
    expect(network).not.toHaveBeenCalled();
  }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});

it('preserves sub-cent fills and excludes non-cash usage from trade prices',()=>{
  const event={assetId,symbol:'NEU',quantityMicro:'250000000',priceUsdCentsPerUnit:'1'};
  const buy=readPublicCurrencyActivity({...event,neuronEvent:'buy',tradeUsdCents:'102'});
  expect(unitDollars(executedUnitMicros(buy!)!)).toBe('$0.004080');
  for(const neuronEvent of ['plan','usage']){
    expect(executedUnitMicros(readPublicCurrencyActivity({...event,neuronEvent})!)).toBeUndefined();
    expect(readPublicCurrencyActivity({...event,neuronEvent,tradeUsdCents:'10'})).toBeNull();
  }
});


it('binds the measured order and Twin destination to the exact Wallet approval',async()=>{
  const {inspectNativeAssetReview,nativeAssetChallenge,nativeAssetReviewFromChallenge}=await import('../src/receiz/native-asset-protocol');
  const {neuronTradeQuote}=await import('../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency');
  const request={schema:'bankeiz.operation-request.v1',applicationId:'rc_neuron',requestId:'test-neuron-100',
    actorReceizId:'example.receiz.id',assetId,kind:'buy-currency',quantityMicro:'250000000',twin:true};
  const terms={quantityMicro:request.quantityMicro,assetDigest:assetId,recipient:null,feeUsdCents:'0',
    debitUsdCents:'0',debitPhiMicro:'0',creditUsdCents:'0',creditPhiMicro:'0',expiresAtKaiUPulse:100000,
    neuronQuote:neuronTradeQuote(77,4001,0n,0n,250000000n,false)};
  const review={schema:'receiz.bank.native-asset-review.v1',request,terms,keyId:signer.keyId,planDigest:assetId};
  const signed=nativeAssetChallenge(inspectNativeAssetReview(review));
  expect(nativeAssetReviewFromChallenge(signed)).toEqual(review);
  expect(()=>inspectNativeAssetReview({...review,terms:{...terms,debitUsdCents:'1'}})).toThrow();
  expect(()=>inspectNativeAssetReview({...review,terms:{...terms,neuronQuote:{...terms.neuronQuote,spreadCents:'1'}}})).toThrow();
  const {neuronQuote,...noQuote}=terms;
  expect(neuronQuote.totalCents).toBe('101');
  const allocate={...review,terms:noQuote,request:{...request,kind:'sell-share',rail:'reserve',buyer:'currency-pool'}};
  expect(nativeAssetChallenge(inspectNativeAssetReview(allocate))).not.toBe(signed);
  expect(()=>inspectNativeAssetReview({...allocate,terms:{...noQuote,creditPhiMicro:'1'}})).toThrow();
});
