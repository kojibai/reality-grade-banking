// @vitest-environment happy-dom
import {readFileSync} from 'node:fs';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {renderAssetFirstFrame} from '../server/public-first-frames';
import {it, expect, vi} from 'vitest';
import {IssueCurrency} from '../src/features/assets/IssueCurrency';
import {CharterCurrency} from '../src/features/voting/CharterCurrency';
import {PublicAssetDetail} from '../src/features/market/PublicAssetDetail';
import {LiveMarketTrade} from '../src/features/market/LiveMarketTrade';
import {TwinCreditsPanel} from '../src/features/messages/TwinCreditsPanel';
import type {PublicMarketItem} from '../src/receiz/public-market';
import {neuronListing,neuronAssetId} from '../src/receiz/public-asset-page';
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
  const direct={...review,request:{schema:request.schema,applicationId:request.applicationId,requestId:request.requestId,
    actorReceizId:request.actorReceizId,assetId,kind:'send-ownership',recipient:'@receiver',quantityMicro:'250000000',prepaidMicro:'249000000'},
    terms:{...noQuote,recipient:'@receiver'}};
  const signedSend=nativeAssetChallenge(inspectNativeAssetReview(direct));
  expect(nativeAssetReviewFromChallenge(signedSend)).toEqual(direct);
  const withPrepaid=(prepaidMicro:string)=>inspectNativeAssetReview({...direct,request:{...direct.request,prepaidMicro}});
  expect(nativeAssetChallenge(withPrepaid('248000000'))).not.toBe(signedSend);
  for(const amount of ['0','1000001','251000000'])expect(()=>withPrepaid(amount)).toThrow();
  const allocate={...review,terms:noQuote,request:{...request,kind:'sell-share',rail:'reserve',buyer:'currency-pool'}};
  expect(nativeAssetChallenge(inspectNativeAssetReview(allocate))).not.toBe(signed);
  expect(()=>inspectNativeAssetReview({...allocate,terms:{...noQuote,creditPhiMicro:'1'}})).toThrow();
});

it('uses one pricing feed and the same native NEU review across Market and Add, including a cold Wallet',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const onTrade=vi.fn(),operations=vi.fn();
 const identity={operations,knownDeposits:()=>[],binding:signer,walletReceivingAddress:()=>'holder'} as unknown as OpenIdentity;
 const item={id:neuronListing,title:'Neuron',category:'proof',summary:'',assetId:assetId,ownerUsername:'bjklock',
   sealedAt:null,priceUsd:.01,changePct:null,chart:[],sourceUrl:null,verifyUrl:null,artworkUrl:null,
   nativeAsset:{id:neuronAssetId,headSourceSha256:assetId,currency:{symbol:'NEU',supplyMicro:'0',
   priceUsdCentsPerUnit:'1',preset:'currency',issuerControls:true,issueOnPurchase:true}}} as unknown as PublicMarketItem;
 // This assertion spans several mounts within ONE quote pulse. Fix the
 // display coordinate so host scheduling cannot introduce the next pulse.
 const clock=vi.spyOn(await import('../src/receiz/display-kai'),'observedKaiMicro').mockReturnValue(100000000n);
 const elapsed=vi.spyOn(performance,'now').mockReturnValue(0);
 const feed=vi.fn(async(url:string)=>String(url).endsWith('/usage/neurons')?Response.json([{
  pulse:100,price:8000,cost:'16000',units:'10',attempts:2,messages:2,
  pool:{assetId:neuronAssetId,poolCents:'125',units:'100',allocated:'600',paused:false,topUpUnits:'250',topUpCents:'250',settlementCents:'250',planUnits:'350'}
 }]):new Response(null,{status:503}));
 vi.stubGlobal('fetch',feed);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===label)!.click());
 try{
   const frame=renderAssetFirstFrame(item,{locale:'en-US',timeZone:'UTC',pulse:100});
   expect(frame).toContain('Buy NEU');
   expect(frame).toContain('Sell NEU');
   expect(frame).not.toContain('<!--$!-->');
   expect(feed).not.toHaveBeenCalled();
   await act(async()=>root.render(<PublicAssetDetail item={item} onTrade={onTrade}/>));
   await vi.waitFor(()=>expect(host.textContent).toContain('700 Neurons'));
   expect(host.textContent).toContain('$0.012500 base per NEU');
   expect(host.textContent).toContain('100 NEU in Wallets');
   expect(host.textContent).toContain('600 allocated to Twins');
   expect(host.textContent).toContain('Verified backing$3.75');
   expect(host.textContent).toContain('Subscription allocations350 NEU');
   const reads=feed.mock.calls.length;
   for(const range of ['Live','1D','1W','1M','3M','1Y','ALL']){
     const control=[...host.querySelectorAll<HTMLButtonElement>('section[aria-label="Neuron price history"] button')].find(b=>b.textContent===range)!;
     await act(async()=>control.click());
     expect(control.getAttribute('aria-pressed')).toBe('true');
   }
   expect(feed.mock.calls.length).toBe(reads);
   expect(host.textContent).not.toContain('supply cap is fixed');
   await click('Buy NEU');await click('Sell NEU');
   expect(onTrade.mock.calls).toEqual([['buy',neuronListing],['sell',neuronListing]]);
   const chart=()=>expect(host.querySelectorAll('section[aria-label="Neuron price"]')).toHaveLength(1);
   chart();
   const recorded=readPublicCurrencyActivity({assetId:neuronAssetId,symbol:'NEU',priceUsdCentsPerUnit:'2',quantityMicro:'7000000',tradeUsdCents:'7',neuronEvent:'sell'});
   await act(async()=>root.render(<LedgerCurrencyDetails liveNeuron currency={recorded!} at={null} kind="asset.sell-currency"/>));
   chart();
   expect(host.textContent).toContain('$0.012500 base per NEU');
   expect(host.textContent).toContain('Trade price');
   await act(async()=>root.render(<CharterCurrency charterDigest={assetId} scope={{assetId:neuronAssetId,minimumPriceUsdCents:'1',maximumPriceUsdCents:'1',allowSalesPause:true}}/>));
   chart();
   expect(host.textContent).toContain('Maximum reference price');
   const order={assetId:neuronAssetId,quantityMicro:'1000000'};
   for(const side of ['buy','sell'] as const){
     await act(async()=>root.render(<LiveMarketTrade key={side} identity={identity} marketItemId={neuronListing} side={side} onRefresh={()=>{}}/>));
     chart();
     expect(review.input?.()).toEqual(side==='buy'?{...order,kind:'buy-currency'}:{...order,kind:'sell-share',buyer:'currency-pool',rail:'reserve'});
   }
   await act(async()=>root.render(<TwinCreditsPanel identity={identity} account onBack={()=>{}}/>));
   await click('Add Neurons');
   await vi.waitFor(()=>expect(host.textContent).toContain('Buy NEU'));
   expect(review.input?.()).toEqual({...order,kind:'buy-currency'});
   expect(operations).not.toHaveBeenCalled();
   expect(feed.mock.calls.filter(([url])=>String(url).endsWith('/usage/neurons'))).toHaveLength(1);
 }finally{await act(async()=>root.unmount());elapsed.mockRestore();clock.mockRestore();vi.unstubAllGlobals();}
});

it('distinguishes the NEU charter reference from its live market even without a catalog',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 try{
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(null,{status:503})));
  await act(async()=>root.render(<CharterCurrency charterDigest={assetId} scope={{
   assetId:neuronAssetId,minimumPriceUsdCents:'1',maximumPriceUsdCents:'1',allowSalesPause:true}}/>));
  expect(host.textContent).toContain('Live pulse or backing per NEU');
  expect(host.textContent).toContain('Maximum reference price');
  expect(host.querySelector('img')?.getAttribute('src')).toBe('/neuron.png');
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});
