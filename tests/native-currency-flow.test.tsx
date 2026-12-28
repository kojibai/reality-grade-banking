// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import {CurrencySheet} from '../src/features/assets/CurrencySheet';
import {NeuronPreview} from '../src/features/messages/NeuronPreview';
import {holdingSeries} from '../src/features/messages/NeuronHoldings';
import {createHeldSourceView} from '../src/receiz/held-source-view';
import {appendCurrencyObservation,type CurrencyObservation} from '../src/receiz/currency-observations';
import type {NativeAssetReceipt} from '../src/receiz/native-asset-protocol';
import {CurrencyAssets} from '../src/features/assets/CurrencyAssets';
import {twinCreditsSession} from '../src/receiz/twin-credits-session';
import {TwinCreditsPanel} from '../src/features/messages/TwinCreditsPanel';
import { LiveReceive, LiveSend } from '../src/features/account/LivePayments';
import { openCurrencyNoteFile } from '../src/receiz/currency-notes';
import { microPulsesSinceGenesis } from '../native/receiz/app/utils/kai_pulse';
import { inspectNativeCurrency, matchesNativeCurrencySupply } from '../native/receiz/app/lib/wallet/bankNotes/nativeAssetCurrency';
import { CreateAsset } from '../src/features/assets/CreateAsset';
import { IssueCurrency } from '../src/features/assets/IssueCurrency';
import { LiveDeposit } from '../src/features/deposit/LiveDeposit';
import { CurrencySettings } from '../src/features/assets/CurrencySettings';
import { LiveOwnership } from '../src/features/assets/LiveOwnership';
import type { OpenIdentity } from '../src/receiz/native-identity';
import * as nativeAsset from '../src/receiz/native-asset';
import type { BankOperationResult, BankOperationInput } from '../src/receiz/bank-operations';
import type { AssetComposerDraft } from '../src/receiz/asset-composer';
import type { PublicMarketItem } from '../src/receiz/public-market';
import type { HeldDeposit } from '../src/receiz/deposit-source';
import { publicNativeAssetBinding } from '../src/receiz/native-asset-public-binding';
import { neuronAssetId, retainPublicAsset, spotlightGovernance } from '../src/receiz/public-asset-page';
import * as governanceDirectory from '../src/receiz/governance-directory';
import * as currencyGovernance from '../src/receiz/currency-governance';
import { governanceSchema } from '../src/receiz/governance-documents';
import * as profileImage from '../src/receiz/profile-image';
import { charterTemplates } from '../src/features/voting/governance-templates';

const review=vi.hoisted(()=>({input:undefined as (()=>BankOperationInput|Promise<BankOperationInput>)|undefined,operations:undefined as (()=>Promise<unknown>)|undefined,onResult:undefined as ((result:BankOperationResult)=>void|Promise<void>)|undefined}));
vi.mock('../src/features/account/NativeOperation',()=>({NativeOperation:(props:{input:()=>BankOperationInput;operations?:()=>Promise<unknown>;onResult?:(result:BankOperationResult)=>void;children:React.ReactNode})=>{
 review.input=props.input;review.operations=props.operations;review.onResult=props.onResult;return props.children;
}}));
vi.mock('../src/receiz/currency-notes', async importOriginal => ({
 ...(await importOriginal<typeof import('../src/receiz/currency-notes')>()), openCurrencyNoteFile:vi.fn(),
}));
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
function enter(host:HTMLElement,label:string,value:string) {
 const field=[...host.querySelectorAll('label')].find(element=>element.textContent?.startsWith(label))?.querySelector('input');
 expect(field).toBeDefined();
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,value);
 field!.dispatchEvent(new Event('input',{bubbles:true}));
}

it('reads a governed currency with all currently issued units burned', () => {
 const currency=inspectNativeCurrency({
  policy:{kind:'fixed-reserve-pool',issuerControls:true,preset:'service-credit',priceUsdCentsPerUnit:'100'},
  issuerAccountId:'33333333-3333-4333-8333-333333333333',governanceCharterSha256:'a'.repeat(64),
  availableQuantityMicro:'0',liquidityReserveUsdCents:'0',liquidityReservePhiMicro:'0',liquiditySettlementPhiMicro:'0',
  salesPaused:false,adaptiveSupply:true,
 },'0');
 expect(matchesNativeCurrencySupply(currency,'0','100000000')).toBe(true);
 expect(matchesNativeCurrencySupply({},'0','100000000')).toBe(false);
});

it('opens currency issue inside An asset, preserves the Original draft, and stages an authored draft with the selected terms',async()=>{
 const host=document.createElement('div'),root=createRoot(host),operations=vi.fn((draft:AssetComposerDraft)=>({draft}));
 const identity={backedAssetPublication:async()=>({pending:async()=>null,operations}),currencyNotes:vi.fn()} as unknown as OpenIdentity;
 document.body.append(host);
 try {
  const props={identity,onClose:()=>{},onRefresh:()=>{}};
  await act(async()=>root.render(<LiveDeposit {...props} onCreateAsset={()=>root.render(<CreateAsset {...props}/>)}/>));
  expect([...host.querySelectorAll('.deposit-options button strong')].map(label=>label.textContent)).toEqual([
   'Add money','An asset','Notes',
  ]);
  const findButton=(name:string)=>[...host.querySelectorAll('button')].find(button=>button.textContent?.trim()===name)!;
  await act(async()=>[...host.querySelectorAll<HTMLButtonElement>('.deposit-options button')].find(button=>button.querySelector('strong')?.textContent==='An asset')!.click());
  expect(host.textContent).toContain('Make it yours.');
  await act(async()=>enter(host,'Title','An Original in progress'));
  const issue=findButton('Issue a currency');
  expect(issue.closest('.asset-canvas-empty')).toBe(host.querySelector('[aria-label="Use an existing proof"]')?.closest('.asset-canvas-empty'));
  await act(async()=>{issue.click();await vi.dynamicImportSettled();});
  await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Go back"]')!.click());
  expect(host.querySelector<HTMLInputElement>('[aria-label="Title"]')?.value).toBe('An Original in progress');
  expect(host.querySelector('.currency-creation')).toBeNull();
  await act(async()=>{issue.click();await vi.dynamicImportSettled();});
  expect(host.querySelector('input[aria-label="Supply cap"]')).toBeNull();
  await act(async()=>{
   enter(host,'Name','Field credit');
   enter(host,'Currency code','field');
  });
  expect(host.querySelector('[aria-label="Your currency preview"]')?.textContent).toContain('Field credit');
  const artwork = new File(['local artwork'], 'field.png', {type:'image/png'});
  const picker = host.querySelector<HTMLInputElement>('.currency-creation input[type=file]')!;
  Object.defineProperty(picker,'files',{value:[artwork]});
  await act(async()=>picker.dispatchEvent(new Event('change',{bubbles:true})));
  const click = (name:string) => act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent?.trim()===name)!.click());
  await click('Set currency terms');
  const advanced = host.querySelector<HTMLDetailsElement>('.currency-advanced')!;
  expect(advanced.open).toBe(false);
  expect(host.textContent).toContain('Community governance');
  await act(async()=>{
   enter(host,'Supply cap','10');
   enter(host,'Purchase price per unit','0.25');
  });
  await click('Edit currency details');
  expect(host.querySelector('img[alt="Selected currency artwork"]')).not.toBeNull();
  await click('Set currency terms');
  const selected=review.input?.();
  expect(selected).toMatchObject({kind:'issue-currency',definition:{name:'Field credit',symbol:'FIELD',units:'10'},policy:{priceUsdCentsPerUnit:'25'}});
  await act(async()=>host.querySelector<HTMLElement>('.currency-advanced summary')!.click());
  expect(host.querySelector<HTMLDetailsElement>('.currency-advanced')?.open).toBe(true);
  const optIn = host.querySelector<HTMLInputElement>('input[type=radio][value=managed]')!;
  await act(async()=>optIn.click());
  expect(review.input?.()).toMatchObject({policy:{issuerControls:true}});
  const opens = '2027-05-01T09:30', closes = '2027-05-02T09:30';
  await act(async()=>{
   enter(host,'Sales start',opens);
   enter(host,'Sales end',opens);
  });
  expect(()=>review.input?.()).toThrow('Enter an end date after the sales start.');
  await act(async()=>enter(host,'Sales end',closes));
  expect(review.input?.()).toMatchObject({policy:{salesWindow:{
   opensAtKaiUPulse:microPulsesSinceGenesis(new Date(opens)).toString(),
   closesAtKaiUPulse:microPulsesSinceGenesis(new Date(closes)).toString(),
  }}});

  await review.operations?.();
  expect(operations).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({title:'Field credit',
   files:[{id:'currency-artwork',role:'primary',file:artwork}]}));
  await review.operations?.();
  expect(operations.mock.calls[1][0]).toBe(operations.mock.calls[0][0]);
 } finally {await act(async()=>root.unmount());host.remove();}
});

it('reopens a held currency draft as issuance without rebuilding its artwork', async () => {
 const host=document.createElement('div'),root=createRoot(host);
 const definition={name:'Spotlight',symbol:'SPT',units:'1',description:'Feature an Original',linkedProofDigest:null};
 const policy={kind:'fixed-reserve-pool',preset:'currency',priceUsdCentsPerUnit:'1',issuerControls:true};
 const operations=vi.fn();
 const identity={backedAssetPublication:async()=>({operations,pending:async()=>({deposit:null,state:{
  stage:'source-held',intentDigest:'a'.repeat(64),intent:{definition,currencyPolicy:policy},
 }})})} as unknown as OpenIdentity;
 document.body.append(host);
 try {
  await act(async()=>root.render(<CreateAsset identity={identity} onClose={()=>{}} onRefresh={()=>{}}/>));
  expect(host.textContent).toContain('Continue your currency.');
  expect(review.input?.()).toEqual({kind:'issue-currency',definition,policy});
  await review.operations?.();
  expect(operations).toHaveBeenCalledExactlyOnceWith();
 } finally {await act(async()=>root.unmount());host.remove();}
});

it.each(['currency','service-credit','coupon','rewards'] as const)('opts %s into thousandth-unit increments at issuance',async(preset)=>{
 const host=document.createElement('div'),root=createRoot(host),identity={} as OpenIdentity;
 const button=(label:string)=>[...host.querySelectorAll('button')].find(item=>item.textContent?.trim()===label)!;
 document.body.append(host);
 const increment=()=>[...host.querySelectorAll('select')].find(item=>item.closest('label')?.textContent?.startsWith('Smallest transferable amount'));
 try {
  await act(async()=>root.render(<IssueCurrency identity={identity} onRefresh={vi.fn()}/>));
  await act(async()=>host.querySelector<HTMLInputElement>('input[value="'+preset+'"]')!.click());
  await act(async()=>{
   enter(host,'Name','Studio time');
   enter(host,'Currency code','STUDIO');
  });
  await act(async()=>button('Set currency terms').click());
  await act(async()=>{
   enter(host,'Supply cap','10');
   enter(host,'Purchase price per unit','1.00');
  });
  expect(increment()?.value).toBe('1000000');
  expect(review.input?.()).toMatchObject({policy:{kind:'fixed-reserve-pool',preset}});
  expect(review.input?.()).not.toMatchObject({policy:{quantityIncrementMicro:expect.anything()}});
  await act(async()=>{
   const field=increment()!;
   field.value='1000';
   field.dispatchEvent(new Event('change',{bubbles:true}));
  });
  expect(review.input?.()).toMatchObject({policy:{quantityIncrementMicro:'1000'}});
  await act(async()=>host.querySelector<HTMLInputElement>('input[value=managed]')!.click());
  expect(review.input?.()).toMatchObject({policy:{issuerControls:true,quantityIncrementMicro:'1000'}});
  await act(async()=>enter(host,'Units you keep','1.001'));
  await act(async()=>enter(host,'Starting liquidity','10.00'));
  expect(review.input?.()).toMatchObject({policy:{kind:'constant-product-pool',preset,creatorQuantityMicro:'1001000',quantityIncrementMicro:'1000'}});
  expect(increment()?.value).toBe('1000');
 } finally {await act(async()=>root.unmount());host.remove();}
});

it.each(['later','founder','managed'] as const)('opens the issued currency charter editor from the admitted source without rereading Market (%s custody)', async(custodyMode)=>{
 const setUpDuringIssuance=custodyMode!=='later';
 const host=document.createElement('div'),root=createRoot(host),id='a'.repeat(64),issuer='issuer.receiz.id';
 const actor={artifactSha256:'c'.repeat(64),artifactOwnerReceizId:issuer,keyId:'e'.repeat(64)};
 const readPublicAsset=vi.fn();
 const done=vi.fn();
 const register={custodian:custodyMode==='managed'?'worker.receiz.id':issuer,registerProofObjectId:'1'.repeat(64),registerGenesisHead:'2'.repeat(64),head:'2'.repeat(64)};
 const createRegister=vi.fn(async()=>register),exportHeldRegister=vi.fn();
 const workerKey='7'.repeat(64);
 const retainCustodianRegisterGenesis=vi.fn(async()=>register);
 const currencyGovernanceRequest=vi.fn(async()=>({status:'ready',custodian:register.custodian,keyId:workerKey,register:{
  filename:'register.receizbundle',mimeType:'application/vnd.receiz.bundle+json',
  artifactSha256:'44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a',exactBytesB64u:'e30',
 }}));
 const identity={binding:actor,backedAssetPublication:async()=>({pending:async()=>null,readPublicAsset}),
  governanceExecution:async()=>({createRegister,exportHeldRegister,retainCustodianRegisterGenesis}),
  ...(custodyMode==='managed'?{currencyGovernance:currencyGovernanceRequest}:{})} as unknown as OpenIdentity;
 const packet={schema:'receiz.bank.native-asset-result.v1',status:'committed',source:{
  filename:'native-asset.receizbundle',mimeType:'application/vnd.receiz.bundle+json',artifactSha256:'f'.repeat(64),exactBytesB64u:'e30',
 }}as const;
 const receipt={schema:'receiz.bank.native-asset-receipt.v1',review:{request:{kind:'issue-currency',actorReceizId:issuer,definition:{name:'Field credit',symbol:'FIELD'}}},
  assetAfter:{id,sourceSha256:'b'.repeat(64),currency:{policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'25',issuerControls:true},issuerAccountId:'00000000-0000-4000-8000-000000000001'}}};
 const verifier=vi.spyOn(nativeAsset,'verifyNativeAssetSource').mockResolvedValue({packet,receipt} as unknown as Awaited<ReturnType<typeof nativeAsset.verifyNativeAssetSource>>);
 const artwork=new File(['currency artwork'],'field.png',{type:'image/png'});
 const prepareImage=vi.spyOn(profileImage,'prepareProfileImage').mockResolvedValue(new File(['charter artwork'],'profile.webp',{type:'image/webp'}));
 const load=vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('Public governance reads unavailable'));
 let rows:readonly governanceDirectory.GovernanceRow[]=[];
 const listeners=new Set<()=>void>();
 const readRows=vi.spyOn(governanceDirectory,'governanceRows').mockImplementation(()=>rows);
 const subscribe=vi.spyOn(governanceDirectory,'subscribeGovernance').mockImplementation(listener=>{
  listeners.add(listener);return ()=>{listeners.delete(listener);};
 });
 const digest='3'.repeat(64),changes={governanceCharterSha256:digest,governanceEvidenceSha256:'4'.repeat(64)};
 const retain=vi.spyOn(currencyGovernance,'retainRatifiedCurrencyCharter').mockResolvedValue(changes);
 const findButton=(text:string)=>[...host.querySelectorAll('button')].find(button=>button.textContent?.includes(text));
 const click=(text:string)=>act(async()=>{findButton(text)!.click();await vi.dynamicImportSettled();});
 document.body.append(host);
 try {
  await act(async()=>root.render(<CreateAsset identity={identity} onClose={done} onRefresh={()=>{}}/>));
  await click('Issue a currency');
  await act(async()=>{enter(host,'Name','Field credit');enter(host,'Currency code','FIELD');});
  const picker=host.querySelector<HTMLInputElement>('.currency-creation input[type=file]')!;
  Object.defineProperty(picker,'files',{value:[artwork]});
  await act(async()=>picker.dispatchEvent(new Event('change',{bubbles:true})));
  await click('Set currency terms');
  await act(async()=>host.querySelector<HTMLInputElement>('input[value=managed]')!.click());
  if(setUpDuringIssuance) {
   const option=[...host.querySelectorAll('label')].find(label=>label.textContent?.includes('Set up governance during issuance'));
   expect(option).toBeDefined();
   await act(async()=>option!.querySelector('input')!.click());
  }
  expect(findButton('Set up voting and governance')).toBeUndefined();
  await act(async()=>review.onResult?.({status:'committed',nativeAssetSource:packet}));
  if(!setUpDuringIssuance) await click('Set up voting and governance');
  await act(async()=>{await vi.dynamicImportSettled();});
  expect(verifier).toHaveBeenCalledExactlyOnceWith(packet);
  expect(readPublicAsset).not.toHaveBeenCalled();
  expect(host.textContent).toContain('Field credit · FIELD');
  if(!setUpDuringIssuance) await click('Create charter');
  await vi.waitFor(async()=>{
   await act(async()=>{});
   expect(host.querySelector('img[alt="Charter logo"]')?.getAttribute('src')).toBe('data:image/webp;base64,Y2hhcnRlciBhcnR3b3Jr');
  });
  expect(prepareImage).toHaveBeenCalledExactlyOnceWith(artwork,'logo');
  expect(host.textContent).toContain('Choose a separate voting membership');
  await act(async()=>enter(host,'Organization name','Field credit members'));
  await click('Continue');
  expect(host.textContent).toContain('Lowest purchase price (USD)');
  expect(host.textContent).toContain('Approval threshold (%)');
  const venuePricing = [...host.querySelectorAll('label')].find(label=>label.textContent?.includes('Set the purchase price from verified venue traffic'))!;
  expect(host.textContent).not.toContain('Observation signer’s Receiz ID');
  await act(async()=>venuePricing.querySelector('input')!.click());
  expect(host.textContent).toContain('Maximum purchase price (optional, USD)');
  expect(host.textContent).toContain('Issue new credits into Market when verified capacity is available');
  expect(host.textContent).toContain('Observation signer’s Receiz ID');
  await act(async()=>enter(host,'Venue identifier','discover'));
  expect(host.querySelector('fieldset legend')?.textContent).toBeTruthy();
  if(setUpDuringIssuance) {
   await act(async()=>{
    venuePricing.querySelector('input')!.click();
    enter(host,'Lowest purchase price (USD)','0.25');
    enter(host,'Highest purchase price (USD)','1.00');
    for (const caption of ['Open voting to currency holders',custodyMode==='managed'?'Create a managed worker':'Serve as the founding custodian']) {
     const option=[...host.querySelectorAll('label')].find(label=>label.textContent===caption);
     option!.querySelector('input')!.click();
     await Promise.resolve();
    }
   });
   if(custodyMode==='managed'){
    expect(findButton('Review Original')?.disabled).toBe(true);
    await click('Create worker');
    await vi.waitFor(()=>expect(host.textContent).toContain('Worker ready · worker.receiz.id'));
    expect(currencyGovernanceRequest).toHaveBeenCalledExactlyOnceWith({schema:'receiz.bank.managed-currency-worker.v1',assetId:id});
    expect(retainCustodianRegisterGenesis).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({name:'register.receizbundle'}),register.custodian);
   }
   await click('Review Original');
   expect(findButton('Seal and publish charter')).toBeDefined();
   expect(createRegister).toHaveBeenCalledTimes(custodyMode==='managed'?0:1);
   expect(exportHeldRegister).not.toHaveBeenCalled();
   const base={schema:governanceSchema,visibility:'public',author:issuer,accountUid:null} as const;
   const charter:governanceDirectory.GovernanceRow={digest,profileUid:null,pulse:'100',document:{...base,terms:{
    kind:'charter',rules:{...charterTemplates['Member association'],name:'Field credit members',founders:[issuer],
     execution:{...register,rule:'registered-roll-closure-v1',...(custodyMode==='founder'?{custody:'founder-custodian-v1'}:{}),custodianKeyId:custodyMode==='managed'?workerKey:actor.keyId,treasury:null,
      registrationDays:7,rollReviewDays:1,quorumPercent:20,
      currency:{assetId:id,minimumPriceUsdCents:'25',maximumPriceUsdCents:'100',allowSalesPause:true}}},
   }}};
   await act(async()=>{rows=[charter];listeners.forEach(listener=>listener());});
   expect(host.querySelector('[aria-label="Link community charter"]')).toBeNull();
   await act(async()=>{
    rows=[charter,{digest:'5'.repeat(64),profileUid:null,pulse:'101',document:{...base,terms:{kind:'ratification',charter:digest}}}];
    listeners.forEach(listener=>listener());
   });
   expect(host.querySelector('[aria-label="Link community charter"]')).not.toBeNull();
   const request=await review.input?.();
   expect(request).toEqual({kind:'manage-currency',assetDigest:receipt.assetAfter.sourceSha256,changes});
   expect(retain).toHaveBeenCalledExactlyOnceWith(identity,charter,rows,governanceDirectory.heldGovernanceOriginal);
   verifier.mockResolvedValueOnce({packet,receipt:{...receipt,review:{request},
    assetAfter:{...receipt.assetAfter,sourceSha256:'6'.repeat(64),currency:{...receipt.assetAfter.currency,governanceCharterSha256:digest}},
   }} as Awaited<ReturnType<typeof nativeAsset.verifyNativeAssetSource>>);
   await act(async()=>review.onResult?.({status:'committed',nativeAssetSource:packet}));
   expect(host.querySelector('.currency-creation-charter [role="status"]')?.textContent).toBe('Community governance is active.');
   expect(findButton('Back to issuance')).toBeUndefined();
   await click('View charter');
   expect(host.textContent).toContain('Field credit members');
   await click('Back to confirmation');
   await click('Done');
   expect(done).toHaveBeenCalledOnce();
   expect(readPublicAsset).not.toHaveBeenCalled();
  }
 } finally {
  await act(async()=>root.unmount());host.remove();
  for(const spy of [verifier,load,readRows,subscribe,retain,prepareImage])spy.mockRestore();
 }
});

it.each(['Receive','Add'] as const)('reviews a currency note through the shared %s deposit picker',async(entry)=>{
 const host=document.createElement('div'),root=createRoot(host),inspect=vi.fn();
 const identity={username:'recipient',binding:{artifactSha256:'b'.repeat(64)},offlineNotes:async()=>({receivedNotes:async()=>[],inspect}),
  currencyNotes:async()=>({files:async()=>[]})} as unknown as OpenIdentity;
 const note={assetId:'a'.repeat(64),issuedBy:'issuer.receiz.id',quantityMicro:'2000000',recipient:null,
  claimCommitment:'c'.repeat(64),claimSecret:'d'.repeat(64),artwork:null};
 vi.mocked(openCurrencyNoteFile).mockClear().mockResolvedValueOnce(note);
 try {
  await act(async()=>root.render(entry==='Receive'
    ? <LiveReceive identity={identity}/>
    : <LiveDeposit identity={identity} onClose={()=>{}} onRefresh={()=>{}}/>));
  const open = entry==='Receive'
    ? [...host.querySelectorAll('button')].find(button=>button.textContent==='Deposit note')
    : [...host.querySelectorAll<HTMLButtonElement>('.deposit-options button')].find(button=>button.querySelector('strong')?.textContent==='Notes');
  expect(open).toBeDefined();
  await act(async()=>open!.click());
  const picker=host.querySelector<HTMLInputElement>('input[type="file"]')!;
  expect(host.querySelectorAll('input[type="file"]')).toHaveLength(1);
  expect(picker.accept).toContain('.png');
  expect(picker.accept).toContain('.receizcurrency');
  expect(picker.closest('label')?.querySelector('strong')?.textContent).toBe('Choose a Note');
  expect(picker.closest('label')?.textContent).toContain('Original Note image or proof');
  expect(host.textContent).toContain('Review a Settlement or currency Note before depositing it.');
  const file=new File(['fixture'],'field.receizcurrency',{type:'application/json'});
  Object.defineProperty(picker,'files',{value:[file]});
  await act(async()=>picker.dispatchEvent(new Event('change',{bubbles:true})));
  await act(async()=>{await vi.dynamicImportSettled();});
  expect(host.querySelectorAll('input[type="file"]')).toHaveLength(1);
  expect(openCurrencyNoteFile).toHaveBeenCalledExactlyOnceWith(file);
  expect(inspect).not.toHaveBeenCalled();
  expect(review.input?.()).toEqual({kind:'redeem-currency-note',assetId:note.assetId,quantityMicro:note.quantityMicro,claimSecret:note.claimSecret});
 } finally {await act(async()=>root.unmount());}
});

it('uses one available balance when purchasing a public currency by stable asset ID',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const identity={listDeposits:async()=>[]} as unknown as OpenIdentity, id='a'.repeat(64);
 try {
  await act(async()=>root.render(<LiveOwnership identity={identity} mode="buy" nativeAssetId={id} initialDigest={'b'.repeat(64)}
    publicCurrency={{symbol:'FIELD',priceUsdCentsPerUnit:'25',supplyMicro:'10000000'}} onRefresh={()=>{}}/>));
  expect(host.textContent).toContain('Purchase whole units at $0.25 each from your available balance.');
  expect(host.querySelector('select')).toBeNull();
  expect(review.input?.()).toEqual({kind:'buy-currency',assetId:id,quantityMicro:'1000000'});
 } finally {await act(async()=>root.unmount());}
});

it.each(['currency','service-credit','coupon','rewards'] as const)('keeps fractional %s in the public Market and buys the signed minimum', async (preset) => {
 const host=document.createElement('div'),root=createRoot(host),id='a'.repeat(64);
 const identity={listDeposits:async()=>[]} as unknown as OpenIdentity;
 const binding={id,issuanceSourceSha256:'b'.repeat(64),headSourceSha256:'c'.repeat(64),publicCertificateSha256:'d'.repeat(64)};
 const currency={symbol:'FIELD',supplyMicro:'1999000',priceUsdCentsPerUnit:'25',preset} as const;
 expect(publicNativeAssetBinding({...binding,currency})).toBeUndefined();
 const admitted=publicNativeAssetBinding({...binding,currency:{...currency,quantityIncrementMicro:'1000'}});
 expect(publicNativeAssetBinding({...binding,currency:{...currency,quantityIncrementMicro:'1000',poolPricing:true}})?.currency?.poolPricing).toBe(true);
 expect(admitted?.currency?.supplyMicro).toBe('1999000');
 try {
  await act(async()=>root.render(<LiveOwnership identity={identity} mode="buy" nativeAssetId={id}
   publicCurrency={admitted!.currency} onRefresh={()=>{}}/>));
  const field=host.querySelector<HTMLInputElement>('[aria-label="Units to buy"]')!;
  const setValue=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!;
  await act(async()=>{setValue.call(field,'0.001');field.dispatchEvent(new Event('input',{bubbles:true}));});
  expect(review.input?.()).toEqual({kind:'buy-currency',assetId:id,quantityMicro:'1000'});
  await act(async()=>{setValue.call(field,'0.0005');field.dispatchEvent(new Event('input',{bubbles:true}));});
  expect(()=>review.input?.()).toThrow('Enter units in increments of 0.001.');
 } finally {await act(async()=>root.unmount());}
});

function heldCurrency():HeldDeposit {
 const assetId='a'.repeat(64),head='b'.repeat(64);
 return {digest:'c'.repeat(64),executionDigest:head,filename:'field.receizbundle',title:'Field credit',kind:'proof',status:'held-proof',bytes:new Uint8Array([1]),pulse:'100',
  nativeAsset:{assetId,quantityMicro:'2000000',lockedQuantityMicro:'0',supplyMicro:'10000000',symbol:'FIELD',backingRail:'reserve',backingUsdCents:'0',backingPhiMicro:'0',status:'active',sourceKaiUPulse:'100000000',issuedAtKaiUPulse:'100000000',
   currency:{policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'25'},availableQuantityMicro:'8000000',liquidityReserveUsdCents:'50',liquidityReservePhiMicro:'200000',liquiditySettlementPhiMicro:'0'}}};
}

it.each(['native','connected'] as const)('reviews a %s currency transfer after Send refreshes the Wallet for an empty held inventory',async custody=>{
 const host=document.createElement('div'),root=createRoot(host),held=heldCurrency();
 if(custody==='connected')held.nativeAsset!.custody='connected-wallet';
 let sources: HeldDeposit[] = [{...held,nativeAsset:{...held.nativeAsset!,quantityMicro:'0'}}];
 const readHeldDeposits=vi.fn(async()=>sources),listDeposits=vi.fn(),pendingOwnershipShare=vi.fn(async()=>false);
 let finishCheck:()=>void=()=>{};
 const refreshHeldCurrencyPositions=vi.fn(()=>new Promise<void>(resolve=>{finishCheck=resolve;}));
 const identity={binding:{artifactSha256:'d'.repeat(64)},knownDeposits:()=>sources,readHeldDeposits,listDeposits,
  refreshHeldCurrencyPositions,pendingOwnershipShare,knownMarketPortfolio:()=>({positions:[{id:'position',marketItemId:'asset:held',title:'Held Market share',shareQuantityMicro:'1000000'}]}),ownershipShares:vi.fn()} as unknown as OpenIdentity;
 const sendType=(name:string,group='Send type')=>[...host.querySelectorAll<HTMLButtonElement>(`[aria-label="${group}"] button`)]
  .find(button=>button.textContent===name);
 try{
  await act(async()=>root.render(<LiveSend identity={identity} wallet={null} onClose={()=>{}}/>));
  expect(sendType('Currencies')).toBeUndefined();
  await act(async()=>sendType('Send ownership')!.click());
  expect(Array.from(host.querySelectorAll('[aria-label="Holding type"] button'),button=>button.textContent))
    .toEqual(['Shares','Originals','Currencies']);
  expect(host.textContent).toContain('Held Market share');
  expect(refreshHeldCurrencyPositions).not.toHaveBeenCalled();
  const currencyTab=sendType('Currencies','Holding type')!;
  await act(async()=>currencyTab.click());
  expect(currencyTab.getAttribute('aria-pressed')).toBe('true');
  expect(host.textContent).toContain('Checking your Wallet for available currencies…');
  expect(refreshHeldCurrencyPositions).toHaveBeenCalledOnce();
  sources=[held];
  await act(async()=>{dispatchEvent(new Event('bankeiz:asset-sources'));finishCheck();});
  expect(host.textContent).toContain('2 FIELD available');
  expect(host.textContent).not.toContain('Held Market share');
  expect(pendingOwnershipShare).toHaveBeenCalledTimes(1);
  await act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent?.includes('Field credit'))!.click());
  await act(async()=>{enter(host,'Whole units to send','1');enter(host,'Recipient','@receiver');});
  const coordinate=custody==='connected'?{assetId:held.nativeAsset!.assetId}:{assetDigest:held.executionDigest};
  expect(review.input?.()).toEqual({kind:'send-ownership',...coordinate,quantityMicro:'1000000',recipient:'@receiver'});
  expect(readHeldDeposits).toHaveBeenCalledTimes(2);
  expect(listDeposits).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());}
});

it('starts Wallet review from a retained connected purchase until a newer verified holding arrives', async()=>{
 const host=document.createElement('div'),root=createRoot(host),held=heldCurrency(),asset=held.nativeAsset!;
 const receipt={kaiUPulse:'100000001',review:{request:{kind:'buy-currency'}},
   assetAfter:{id:asset.assetId,sourceSha256:held.executionDigest,status:'active',ownerQuantityMicro:'1000000',currency:asset.currency}};
 const listing={id:'field',title:'Field credit',nativeAsset:{id:asset.assetId,currency:{symbol:'FIELD'}}} as PublicMarketItem;
 let sources:HeldDeposit[]=[];
 const listDeposits=vi.fn(),readHeldDeposits=vi.fn(async()=>sources),read=vi.fn(async()=>[receipt]);
 const identity={binding:{artifactSha256:'d'.repeat(64)},knownDeposits:()=>sources,readHeldDeposits,listDeposits,
   connectedCurrencyReceipts:{known:()=>null,read}} as unknown as OpenIdentity;
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent?.includes(label))!.click());
 try{
  await act(async()=>root.render(<LiveSend identity={identity} wallet={null} marketItems={[listing]} onClose={()=>{}}/>));
  await click('Send ownership');
  expect(read).not.toHaveBeenCalled();
  await click('Currencies');
  expect(host.textContent).toContain('1 FIELD · Last confirmed');
  await click('Field credit');
  await act(async()=>{enter(host,'Whole units to send','1');enter(host,'Recipient','@receiver');});
  expect(review.input?.()).toEqual({kind:'send-ownership',assetId:asset.assetId,quantityMicro:'1000000',recipient:'@receiver'});
  expect(read).toHaveBeenCalledTimes(1);
  expect(listDeposits).not.toHaveBeenCalled();
  sources=[{...held,nativeAsset:{...asset,custody:'connected-wallet',sourceKaiUPulse:'100000002',quantityMicro:'0'}}];
  await act(async()=>dispatchEvent(new Event('bankeiz:asset-sources')));
  expect(()=>review.input?.()).toThrow('This currency is no longer available in your holdings.');
  await click('All holdings');
  expect(host.textContent).toContain('You have no currency units available to send.');
 }finally{await act(async()=>root.unmount());}
});

it('keeps a confirmed currency in Account Send when its selected public listing is already held',async()=>{
 const host=document.createElement('div'),root=createRoot(host),held=heldCurrency();
 const assetId='f'.repeat(64);
 const receipt={kaiUPulse:'100000001',review:{request:{kind:'buy-currency'}},
  assetAfter:{id:assetId,sourceSha256:held.executionDigest,status:'active',ownerQuantityMicro:'1000000',currency:{
   ...held.nativeAsset!.currency,policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'3'}}}};
 retainPublicAsset({id:'profile:artist:held-spotlight',title:'Spotlight Credit',summary:'',
  nativeAsset:{id:assetId,currency:{symbol:'SPT'}}} as PublicMarketItem);
 const refreshHeldCurrencyPositions=vi.fn(async()=>{}),read=vi.fn(async()=>[receipt]);
 const identity={binding:{artifactSha256:'d'.repeat(64)},knownDeposits:()=>[],readHeldDeposits:async()=>[],
  connectedCurrencyReceipts:{known:()=>[receipt],read},refreshHeldCurrencyPositions} as unknown as OpenIdentity;
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent?.includes(label))!.click());
 try{
  await act(async()=>root.render(<LiveSend identity={identity} wallet={null} onClose={()=>{}}/>));
  await click('Send ownership');await click('Currencies');
  expect(host.textContent).toContain('Spotlight Credit');
  expect(host.textContent).toContain('1 SPT · Last confirmed');
  expect(host.querySelector('.currency-holding-value')?.textContent).toBe('$0.03');
  expect(refreshHeldCurrencyPositions).not.toHaveBeenCalled();
  await click('Spotlight Credit');
  expect(host.querySelector('.currency-send-amount-top')?.textContent).toContain('$0.03');
  await act(async()=>{enter(host,'Whole units to send','1');enter(host,'Recipient','@receiver');});
  expect(review.input?.()).toEqual({kind:'send-ownership',assetId,quantityMicro:'1000000',recipient:'@receiver'});
  expect(read).toHaveBeenCalledTimes(1);
 }finally{await act(async()=>root.unmount());}
});

it('sends whole currency units from the held source while preserving the Market share picker',async()=>{
 const host=document.createElement('div'),root=createRoot(host),held=heldCurrency(),head=held.executionDigest;
 const marketPortfolio=vi.fn();
 const identity={binding:{artifactSha256:'d'.repeat(64)},knownDeposits:()=>[held],listDeposits:async()=>[held],
  knownMarketPortfolio:()=>({positions:[{id:'position',marketItemId:'asset:held',title:'Held Market share',shareQuantityMicro:'1000000'}]}),marketPortfolio,ownershipShares:vi.fn()} as unknown as OpenIdentity;
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent?.includes(label))!.click());
 try{
  await act(async()=>root.render(<LiveOwnership identity={identity} onRefresh={()=>{}}/>));
  expect(host.textContent).toContain('Held Market share');
  await click('Currencies');
  expect(host.textContent).not.toContain('Held Market share');
  await click('Field credit');
  const recipient=host.querySelector<HTMLInputElement>('input[placeholder="Receiz ID or public username"]')!;
  const amount=host.querySelector<HTMLInputElement>('input[aria-label="Whole units to send"]')!;
  await act(async()=>{
   const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!;
   set.call(recipient,'@receiver');recipient.dispatchEvent(new Event('input',{bubbles:true}));
   set.call(amount,'1.5');amount.dispatchEvent(new Event('input',{bubbles:true}));
  });
  expect(()=>review.input?.()).toThrow('Enter a positive whole number of units.');
  await act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent==='All')!.click());
  expect(review.input?.()).toEqual({kind:'send-ownership',assetDigest:head,quantityMicro:'2000000',recipient:'@receiver'});
  expect(host.textContent).toContain('Estimated market value $0.50');
  await click('USD');
  const dollars = host.querySelector<HTMLInputElement>('[aria-label="Amount in USD"]')!;
  expect(dollars.value).toBe('0.50');
  await act(async()=>enter(host,'Amount in USD','0.49'));
  expect(host.textContent).toContain('You send 1 FIELD');
  expect(host.textContent).toContain('Rounded down to whole FIELD units.');
  expect(review.input?.()).toEqual({kind:'send-ownership',assetDigest:head,quantityMicro:'1000000',recipient:'@receiver'});
  await act(async()=>enter(host,'Amount in USD','0.24'));
  expect(()=>review.input?.()).toThrow('Enter at least $0.25 for one FIELD.');
  await act(async()=>enter(host,'Amount in USD','0.75'));
  expect(()=>review.input?.()).toThrow('Enter a quantity within your available units.');
  await act(async()=>enter(host,'Amount in USD','0.49'));
  await act(async()=>host.querySelector<HTMLButtonElement>('.currency-send-denomination button')!.click());
  expect(host.querySelector<HTMLInputElement>('[aria-label="Whole units to send"]')!.value).toBe('1');
  expect(marketPortfolio).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());}
});

it('reviews creator changes against the exact admitted currency head', async()=>{
 const host=document.createElement('div'),root=createRoot(host),assetId='a'.repeat(64),head='b'.repeat(64),creator='00000000-0000-4000-8000-000000000001';
 const asset={id:assetId,headSourceSha256:head,currency:{
  policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'25',issuerControls:true},
  issuerAccountId:creator,salesPaused:false,availableQuantityMicro:'1000000',liquidityReserveUsdCents:'0',
  liquidityReservePhiMicro:'0',liquiditySettlementPhiMicro:'0',
 }};
 const identity={backedAssetPublication:async()=>({readPublicAsset:async()=>({asset})})} as unknown as OpenIdentity;
 try {
  await act(async()=>root.render(<CurrencySettings identity={identity} accountUid={creator} assetId={assetId} onRefresh={()=>{}}/>));
  expect(host.textContent).toContain('Current purchase price $0.25');
  await act(async()=>{
   enter(host,'New purchase price per unit','0.40');
   host.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
  });
  expect(review.input?.()).toEqual({kind:'manage-currency',assetDigest:head,changes:{priceUsdCentsPerUnit:'40',salesPaused:true}});
 } finally {await act(async()=>root.unmount());}
});

it.each(['service-credit', 'coupon', 'rewards'] as const)('issues the %s preset and requires pool funding when keeping units',async(preset)=>{
 const host=document.createElement('div'),root=createRoot(host);
 const identity={backedAssetPublication:async()=>({pending:async()=>null})} as unknown as OpenIdentity;
 const click=(name:string)=>act(async()=>{
  [...host.querySelectorAll('button')].find(button=>button.textContent?.trim()===name)!.click();
  await vi.dynamicImportSettled();
 });
 document.body.append(host);
 try {
  await act(async()=>root.render(<CreateAsset identity={identity} onClose={()=>{}} onRefresh={()=>{}}/>));
  await act(async()=>{
   [...host.querySelectorAll('button')].find(button=>button.textContent?.includes('Issue a currency'))!.click();
   await vi.dynamicImportSettled();
  });
  await act(async()=>host.querySelector<HTMLInputElement>(`input[value="${preset}"]`)!.click());
  await act(async()=>{enter(host,'Name','Studio credit');enter(host,'Currency code','STUDIO');});
  await click('Set currency terms');
  await act(async()=>{enter(host,'Supply cap','10');enter(host,'Purchase price per unit','0.25');});
  expect(review.input?.()).toMatchObject({policy:{kind:'fixed-reserve-pool',preset,priceUsdCentsPerUnit:'25'}});
  await act(async()=>enter(host,'Units you keep','2'));
  expect(host.querySelector('[aria-label="Purchase price per unit"]')).toBeNull();
  expect(()=>review.input?.()).toThrow();
  await act(async()=>enter(host,'Starting liquidity','6'));
  expect(host.textContent).toContain('8 units go to Market');
  expect(review.input?.()).toMatchObject({policy:{kind:'constant-product-pool',preset,creatorQuantityMicro:'2000000',seedUsdCents:'600'}});
  expect((review.input?.() as Extract<BankOperationInput,{kind:'issue-currency'}>).policy).not.toHaveProperty('priceUsdCentsPerUnit');
  await act(async()=>enter(host,'Units you keep','9'));
  expect(()=>review.input?.()).toThrow(/at least two units/i);
  await act(async()=>enter(host,'Units you keep','0'));
  expect(review.input?.()).toMatchObject({policy:{kind:'fixed-reserve-pool',preset,priceUsdCentsPerUnit:'25'}});
  expect(host.textContent).not.toContain('Starting liquidity');
 } finally {await act(async()=>root.unmount());host.remove();}
});

it('keeps the positive signed Spotlight receipt beside another currency even without a catalog or network',async()=>{
 const host=document.createElement('div'),root=createRoot(host),held=heldCurrency();
 const assetId='c43488ba7629fd6c2343598325dcb0ccd9c0e0919ced9d4c554c8c1e3db43649';
 const receipt={kaiUPulse:'100000001',review:{request:{kind:'buy-currency'}},
   assetAfter:{id:assetId,sourceSha256:held.executionDigest,status:'active',ownerQuantityMicro:'1000000',currency:held.nativeAsset!.currency}};
 const refreshHeldCurrencyPositions=vi.fn(async()=>{throw Error('offline');});
 const identity={binding:{artifactSha256:'d'.repeat(64)},knownDeposits:()=>[held],readHeldDeposits:async()=>[held],
  connectedCurrencyReceipts:{known:()=>[receipt],read:async()=>{throw Error('offline');}},refreshHeldCurrencyPositions} as unknown as OpenIdentity;
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent?.includes(label))!.click());
 try{
  await act(async()=>root.render(<LiveSend identity={identity} wallet={null} onClose={()=>{}}/>));
  await click('Send ownership');await click('Currencies');
  expect(host.textContent).toContain('Field credit');
  expect(host.textContent).toContain('1 SPT');
  expect(refreshHeldCurrencyPositions).toHaveBeenCalledOnce();
  await click('Spotlight Credit');
  await act(async()=>{enter(host,'Whole units to send','1');enter(host,'Recipient','@receiver');});
  expect(review.input?.()).toEqual({kind:'send-ownership',assetId,quantityMicro:'1000000',recipient:'@receiver'});
 }finally{await act(async()=>root.unmount());}
});

it('keeps one NEU balance in Assets and Send while a post-sale allocation is still arriving',async()=>{
 const held=heldCurrency(),asset=held.nativeAsset!,host=document.createElement('div'),root=createRoot(host);
 asset.symbol='NEU';asset.custody='connected-wallet';held.title='Neuron';
 asset.currency={...asset.currency!,policy:{kind:'fixed-reserve-pool',preset:'currency',issuerControls:true,issueOnPurchase:true,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}};
 const rows=[held],snapshot=(units:string)=>({accountUid:'owner',creditsBalance:{totalRemaining:units,grantRemaining:'0',purchasedRemaining:units}});
 let release!:(result:ReturnType<typeof snapshot>)=>void;
 const next=new Promise<ReturnType<typeof snapshot>>(resolve=>{release=resolve;});
 const upgradeTwin=vi.fn().mockResolvedValueOnce(snapshot('125')).mockReturnValueOnce(next);
 const identity={binding:{artifactSha256:'e'.repeat(64)},knownDeposits:()=>rows,readHeldDeposits:async()=>rows,
   walletReceivingAddress:()=>'owner',upgradeTwin} as unknown as OpenIdentity;
 const session=twinCreditsSession(identity);
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===label)!.click());
 try{
  await act(async()=>root.render(<><div id="owned"><CurrencyAssets identity={identity} accountUid="owner" active sources={rows} showcase={[]} marketItems={[]} onOpen={()=>{}} onRefresh={()=>{}}/></div>
    <div id="send"><LiveSend identity={identity} wallet={null} onClose={()=>{}} onNeurons={()=>{}}/></div></>));
  await click('Send ownership');await click('Currencies');
  const check=(units:number)=>{for(const id of ['send','owned'])expect(host.querySelector('#'+id)?.textContent).toContain(units+' NEU available');};
  check(127);
  expect(upgradeTwin).toHaveBeenCalledTimes(1);
  await act(async()=>session.refreshAfterSettlement());
  check(2);
  expect(host.textContent).not.toContain('127 NEU');
  await act(async()=>{release(snapshot('75'));await next;});
  check(77);
  expect(upgradeTwin).toHaveBeenCalledTimes(2);
 }finally{await act(async()=>root.unmount());}
});

it('finds personal Neurons by symbol without an empty currency notice or inventing a signed holding',async()=>{
 const host=document.createElement('div'),root=createRoot(host),onNeurons=vi.fn(),uid='owner';
 const identity={binding:{artifactSha256:'e'.repeat(64)},walletReceivingAddress:()=>uid,knownDeposits:()=>[],
  readHeldDeposits:async()=>[],knownMessagingDisplay:()=>({accountUid:uid,twinHistory:{neurons:{ownerUid:uid,totalRemaining:'125',grantRemaining:'0',purchasedRemaining:'125'}}})} as unknown as OpenIdentity;
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent?.includes(label))!.click());
 try{
  await act(async()=>root.render(<LiveSend identity={identity} wallet={null} onClose={()=>{}} onNeurons={onNeurons}/>));
  await click('Send ownership');await click('Currencies');
  expect(host.textContent).not.toContain('no currency units');
  const search=host.querySelector('input[type=search]')!;
  const query=(value:string)=>act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(search,value);
    search.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await query('SPT');
  expect(host.textContent).toContain('No holdings match');
  await query('NEU');
  expect(host.textContent).toContain('125 NEU available');
  expect(host.textContent).not.toContain('No holdings match');
  await click('Neurons');
  expect(onNeurons).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount());}
});


it('opens Send and Sell from Neurons without a public quote, using the latest signed position only',async()=>{
 const host=document.createElement('div'),root=createRoot(host),held=heldCurrency();
 const asset=held.nativeAsset!;
 asset.symbol='NEU';asset.custody='connected-wallet';held.title='Neuron';
 asset.currency={...asset.currency!,policy:{kind:'fixed-reserve-pool',preset:'currency',issuerControls:true,issueOnPurchase:true,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}};
 const receipt={kaiUPulse:'100000001',review:{request:{kind:'buy-currency'}},
   assetAfter:{id:asset.assetId,status:'active',ownerQuantityMicro:'3000000',sourceSha256:'7'.repeat(64),supplyMicro:asset.supplyMicro,currency:asset.currency}};
 const rows=[held],read=vi.fn(async()=>[receipt]),readHeldDeposits=vi.fn(async()=>rows),listDeposits=vi.fn();
 const identity={binding:{artifactOwnerReceizId:'sample.receiz.id'},knownDeposits:()=>rows,readHeldDeposits,listDeposits,
   connectedCurrencyReceipts:{known:()=>[receipt],read}} as unknown as OpenIdentity;
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===label)!.click());
 const connection=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 try{
  const onReceive=vi.fn();
  await act(async()=>root.render(<TwinCreditsPanel account identity={identity} onReceive={onReceive} onBack={()=>{}}/>));
  expect(host.textContent).toMatch(/3(NEU in Wallet|Personal Neurons)/);
  await click('Receive');expect(onReceive).toHaveBeenCalledTimes(1);expect(host.textContent).not.toContain('Receive NEU');
  await click('Sell');
  await vi.waitFor(()=>expect(host.textContent).toContain('Sell NEU'));
  expect(review.input?.()).toEqual({kind:'sell-share',assetId:asset.assetId,quantityMicro:'1000000',rail:'reserve',buyer:'currency-pool'});
  await click('Back to Neurons');await click('Send');
  await vi.waitFor(()=>expect(host.textContent).toContain('Whole units to send'));
  await act(async()=>{enter(host,'Whole units to send','3');enter(host,'Recipient','@receiver');});
  expect(review.input?.()).toEqual({kind:'send-ownership',assetId:asset.assetId,quantityMicro:'3000000',recipient:'@receiver'});
  expect(read).toHaveBeenCalledOnce();expect(readHeldDeposits).toHaveBeenCalledOnce();expect(listDeposits).not.toHaveBeenCalled();
  await act(async()=>{read.mockResolvedValue([{...receipt,assetAfter:{...receipt.assetAfter,ownerQuantityMicro:'0'}}]);dispatchEvent(new Event('bankeiz:currency-receipts'));});
  expect(()=>review.input?.()).toThrow('no longer available');
  await click('Back to Neurons');await click('Send');expect(host.textContent).toContain('No NEU confirmed');
 }finally{await act(async()=>root.unmount());connection.mockRestore();}
});

it('finds the owner’s Spotlight listing in Send without representing issuance as a balance',async()=>{
 const host=document.createElement('div'),root=createRoot(host),onBuyCurrency=vi.fn();
 const identity={binding:{artifactSha256:'d'.repeat(64)},walletReceivingAddress:()=>'owner',knownDeposits:()=>[],readHeldDeposits:async()=>[]} as unknown as OpenIdentity;
 const listing={id:'spotlight',title:'Spotlight Credit',admittedOwnerUserId:'owner',nativeAsset:{id:'c43488ba7629fd6c2343598325dcb0ccd9c0e0919ced9d4c554c8c1e3db43649',currency:{symbol:'SPT'}}} as PublicMarketItem;
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent?.includes(label))!.click());
 try{
  await act(async()=>root.render(<LiveSend identity={identity} wallet={null} onClose={()=>{}} onBuyCurrency={onBuyCurrency}
   marketItems={[listing,{...listing,title:'Wrong owner',admittedOwnerUserId:'other',nativeAsset:{...listing.nativeAsset!,id:'a'.repeat(64)}}]} showcase={[listing]}/>));
  await click('Send ownership');await click('Currencies');
  expect(host.textContent).toContain('Spotlight Credit');expect(host.textContent).not.toContain('Wrong owner');
  expect(host.textContent?.match(/Buy SPT/g)).toHaveLength(1);
  expect(host.textContent).toContain('No confirmed units to send');
  await click('Buy SPT');expect(onBuyCurrency).toHaveBeenCalledWith(listing);
 }finally{await act(async()=>root.unmount());}
});

it('binds exactly the shortfall to a single Send or Sell with no separate issuance screen',async()=>{
 const host=document.createElement('div'),root=createRoot(host),held=heldCurrency(),asset=held.nativeAsset!;
 held.title='Neuron';asset.symbol='NEU';asset.custody='connected-wallet';
 asset.currency={...asset.currency!,policy:{kind:'fixed-reserve-pool',preset:'currency',issuerControls:true,issueOnPurchase:true,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}};
 let rows:HeldDeposit[]=[];
 const balance={totalRemaining:'125',grantRemaining:'0',purchasedRemaining:'125'};
 const identity={binding:{artifactOwnerReceizId:'sample.receiz.id'},walletReceivingAddress:()=>'owner',
   knownDeposits:()=>rows,readHeldDeposits:async()=>rows,upgradeTwin:vi.fn(async()=>({accountUid:'owner',creditsBalance:balance}))} as unknown as OpenIdentity;
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json([{pulse:100,price:10000,cost:'2000',units:'1',messages:1,attempts:1,
  pool:{assetId:asset.assetId,units:'10',poolCents:'10',paused:false}}])));
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===label)!.click());
 try{
  const onReceive=vi.fn();
  await act(async()=>root.render(<TwinCreditsPanel identity={identity} onReceive={onReceive} onBack={()=>{}}/>));
  await vi.waitFor(()=>expect(host.textContent).toContain('125Personal Neurons'));
  expect(host.textContent).not.toContain('Move to Wallet');
  await click('Receive');expect(onReceive).toHaveBeenCalledTimes(1);expect(host.textContent).not.toContain('Receive NEU');
  await click('Add Neurons');await vi.waitFor(()=>expect(host.textContent).toContain('Buy NEU'));
  expect(review.input?.()).toEqual({kind:'buy-currency',assetId:asset.assetId,quantityMicro:'1000000'});
  await click('Back to Neurons');await click('Send');
  await vi.waitFor(()=>expect(host.textContent).toContain('Whole units to send'));
  expect(host.querySelector('.currency-send-identity img')?.getAttribute('src')).toBe('/neuron.png');
  await act(async()=>{enter(host,'Whole units to send','1');enter(host,'Recipient','@receiver');});
  expect(review.input?.()).toEqual({kind:'send-ownership',assetId:asset.assetId,quantityMicro:'1000000',prepaidMicro:'1000000',recipient:'@receiver'});
  expect(host.textContent).toContain('Twin compute$0.002');
  expect(host.textContent).toContain('base value$0.01');
  await act(async()=>enter(host,'Whole units to send','126'));
  expect(()=>review.input?.()).toThrow('available units');
  await click('Back to Neurons');
  await act(async()=>{rows=[held];dispatchEvent(new Event('bankeiz:asset-sources'));});
  expect(host.textContent).toContain('127Personal Neurons');
  expect(host.textContent).not.toContain('2 NEU in Wallet');
  await click('Sell');
  expect(review.input?.()).toEqual({kind:'sell-share',assetId:asset.assetId,quantityMicro:'1000000',rail:'reserve',buyer:'currency-pool'});
  await act(async()=>enter(host,'Whole units to return','7'));
  expect(review.input?.()).toEqual({kind:'sell-share',assetId:asset.assetId,quantityMicro:'7000000',prepaidMicro:'5000000',rail:'reserve',buyer:'currency-pool'});
  expect(host.textContent).not.toContain('Continue to sell');
  await click('All');
  expect(review.input?.()).toMatchObject({kind:'sell-share',quantityMicro:'127000000',prepaidMicro:'125000000'});
  await act(async()=>enter(host,'Whole units to return','128'));
  expect(()=>review.input?.()).toThrow('available Neurons');
  await click('Back to Neurons');await click('Send');
  await act(async()=>{enter(host,'Whole units to send','7');enter(host,'Recipient','@receiver');});
  expect(review.input?.()).toEqual({kind:'send-ownership',assetId:asset.assetId,quantityMicro:'7000000',prepaidMicro:'5000000',recipient:'@receiver'});
  await click('All');
  expect(review.input?.()).toMatchObject({kind:'send-ownership',quantityMicro:'127000000',prepaidMicro:'125000000',recipient:'@receiver'});
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});

it('reopens signed NEU settings without offering a fixed price or another issuance',async()=>{
 const host=document.createElement('div'),root=createRoot(host),assetId='a'.repeat(64),head='b'.repeat(64),creator='founder';
 const asset={id:assetId,headSourceSha256:head,currency:{
   policy:{kind:'fixed-reserve-pool',preset:'currency',issueOnPurchase:true,issuerControls:true,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'},
   issuerAccountId:creator,availableQuantityMicro:'0',liquidityReserveUsdCents:'0',liquidityReservePhiMicro:'0',liquiditySettlementPhiMicro:'0'}};
 const readPublicAsset=vi.fn(async()=>({asset}));
 const identity={backedAssetPublication:async()=>({readPublicAsset})} as unknown as OpenIdentity;
 try{
   await act(async()=>root.render(<CurrencySettings identity={identity} accountUid={creator} assetId={assetId} onRefresh={()=>{}}/>));
   expect(host.textContent).toContain('live usage price');
   expect(host.textContent).not.toContain('New purchase price');
   expect(host.textContent).not.toContain('Current purchase price $0.01');
   expect(host.querySelector('code')?.textContent).toBe(assetId);
   expect(()=>review.input?.()).toThrow('Change the sales setting');
   await act(async()=>host.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
   expect(review.input?.()).toEqual({kind:'manage-currency',assetDigest:head,changes:{salesPaused:true}});
   expect(readPublicAsset).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount());}
});


it.each(['Send','Sell'])('continues a pending NEU %s when a received holding arrives and reuses the same position',async action=>{
 const host=document.createElement('div'),root=createRoot(host),held=heldCurrency();
 Object.assign(held.nativeAsset!,{assetId:neuronAssetId,symbol:'NEU',custody:'connected-wallet'});
 held.nativeAsset!.currency={...held.nativeAsset!.currency!,policy:{kind:'fixed-reserve-pool',preset:'currency',
   issuerControls:true,issueOnPurchase:true,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}};
 let rows:HeldDeposit[]=[];
 const readHeldDeposits=vi.fn(async()=>rows),refreshHeldCurrencyPositions=vi.fn(async()=>{}),operations=vi.fn();
 const identity={binding:{artifactOwnerReceizId:'receiver.receiz.id'},knownDeposits:()=>rows,readHeldDeposits,
   refreshHeldCurrencyPositions,operations} as unknown as OpenIdentity;
 const render=()=>act(async()=>root.render(<TwinCreditsPanel account identity={identity} onBack={()=>{}}/>));
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===label)!.click());
 vi.stubGlobal('fetch',vi.fn(async()=>{throw Error('Price offline');}));
 try{
  await render();await click(action);await render();
  expect(operations).not.toHaveBeenCalled();
  rows=[held];
  await act(async()=>dispatchEvent(new Event('bankeiz:asset-sources')));
  await vi.waitFor(()=>expect(host.textContent).toContain(action==='Send'?'Whole units to send':'Sell NEU'));
  await click('All');
  if(action==='Send')await act(async()=>enter(host,'Recipient','@receiver'));
  expect(review.input?.()).toMatchObject({assetId:neuronAssetId,kind:action==='Send'?'send-ownership':'sell-share',quantityMicro:'2000000'});
  rows=[{...held,nativeAsset:{...held.nativeAsset!,quantityMicro:'1000000',sourceKaiUPulse:'100000001'}}];
  await act(async()=>dispatchEvent(new Event('bankeiz:asset-sources')));
  expect(()=>review.input?.()).toThrow(/available/);
  await click('All');
  expect(review.input?.()).toMatchObject({quantityMicro:'1000000'});
  expect(refreshHeldCurrencyPositions).toHaveBeenCalledOnce();
  expect(readHeldDeposits).toHaveBeenCalledTimes(3);
  expect(operations).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});

it('routes the selected currency from Holdings and Market through the same Buy, Sell and Send reviews offline',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 document.body.append(host);
 const asset=heldCurrency();
 const id=asset.nativeAsset!.assetId;
 const listings=[['Field credit','FIELD',id],['Another currency','ALT','d'.repeat(64)]].map(([title,symbol,assetId])=>({
   title,id:'profile:demo:'+assetId,artworkUrl:null,nativeAsset:{id:assetId,headSourceSha256:'a'.repeat(64),
     currency:{symbol,priceUsdCentsPerUnit:'25',supplyMicro:'5000000'}}
 })) as PublicMarketItem[];
 let sources=[asset];
 const read=vi.fn(async()=>sources),listDeposits=vi.fn(),refreshHeldCurrencyPositions=vi.fn();
 const identity={binding:{artifactSha256:'a'.repeat(64),artifactOwnerReceizId:'sample.receiz.id'},knownDeposits:()=>sources,
  readHeldDeposits:read,listDeposits,refreshHeldCurrencyPositions} as unknown as OpenIdentity;
 const click=async(label:string)=>act(async()=>{
   const button=[...host.querySelectorAll('button')].find(b=>b.textContent===label||b.getAttribute('aria-label')===label);
   expect(button,label).toBeTruthy();button!.click();
 });
 const choose=(name:string)=>act(async()=>[...host.querySelectorAll<HTMLButtonElement>('.asset-row')].find(b=>b.textContent?.includes(name))!.click());
 const connection=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 try{
   await act(async()=>root.render(<CurrencySheet identity={identity} active items={listings} onRefresh={()=>{}} onClose={()=>{}}/>));
   expect(host.textContent).toContain('2 FIELD');
   await click('Buy');expect(review.input?.()).toMatchObject({kind:'buy-currency',assetId:id});
   await click('Go back');await click('Market');
   expect(host.querySelectorAll('.asset-row')).toHaveLength(2);
   await choose('Another currency');
   expect(host.textContent).not.toContain('Sell');expect(host.textContent).not.toContain('Send');
   await click('Buy');expect(review.input?.()).toMatchObject({kind:'buy-currency',assetId:'d'.repeat(64)});
   await click('Go back');await click('Go back');await choose('Field credit');
   await click('Sell');expect(review.input?.()).toMatchObject({kind:'sell-share',assetId:id,buyer:'currency-pool'});
   await click('Go back');await click('Send');
   await act(async()=>{enter(host,'Whole units to send','1');enter(host,'Recipient','@receiver');});
   expect(review.input?.()).toEqual({kind:'send-ownership',assetDigest:asset.executionDigest,quantityMicro:'1000000',recipient:'@receiver'});
   expect(read).toHaveBeenCalledOnce();expect(listDeposits).not.toHaveBeenCalled();expect(refreshHeldCurrencyPositions).not.toHaveBeenCalled();
   sources=[];await act(async()=>dispatchEvent(new Event('bankeiz:asset-sources')));
   expect(read).toHaveBeenCalledTimes(2);
   expect(()=>review.input?.()).toThrow('no longer available');
   await click('Go back');expect(host.textContent).not.toContain('Sell');
 }finally{await act(async()=>root.unmount());connection.mockRestore();host.remove();}
});

it('preserves owner observations, prices only the units held at each pulse and never treats an incoming transfer as a gain',()=>{
 const observations=new Map<string,CurrencyObservation[]>();
 const record=(pulse:number,quantity:number,added:number,cents:number)=>appendCurrencyObservation(observations,{
   kaiUPulse:String(pulse*1e6),review:{request:{kind:'buy-currency',quantityMicro:String(added*1e6)},terms:{debitUsdCents:String(cents)}},
   assetAfter:{id:neuronAssetId,ownerQuantityMicro:String(quantity*1e6)}
 } as NativeAssetReceipt);
 record(200,1000,1000,800);record(400,1500,500,500);
 const rows=observations.get(neuronAssetId)!;
 expect(rows.at(-1)?.basis).toBe(1300n);
 const history=holdingSeries(rows,1500n,'400000000',[[100,3000],[200,8000],[300,9000],[400,10000],[500,11000]]);
 expect(history.map(r=>[r.units,r.price])).toEqual([[1000n,8000],[1000n,9000],[1500n,10000],[1500n,11000]]);
 record(510,2000,100,70);expect(rows.at(-1)?.basis).toBeNull();
 record(520,0,0,0);record(530,50,50,40);expect(rows.at(-1)?.basis).toBe(40n);
});

it.each([neuronAssetId,spotlightGovernance.assetId])('preserves matched debits through mixed purchases, sales, sends, receipts and exit for %s',id=>{
 const history=new Map<string,CurrencyObservation[]>();
 let pulse=0;
 const record=(kind:string,units:number,held:number,debit=0,prepaid=0)=>{
   const request={kind,quantityMicro:String(units*1e6),buyer:'currency-pool',prepaidMicro:String(prepaid*1e6)};
   appendCurrencyObservation(history,{transactionId:String(++pulse),kaiUPulse:String(pulse*1e6),review:{request,
     terms:{debitUsdCents:String(debit),creditUsdCents:'9900'}},assetAfter:{id,ownerQuantityMicro:String(held*1e6)}} as unknown as NativeAssetReceipt);
   return history.get(id)!.at(-1)!;
 };
 expect(record('buy-currency',100,100,100).basis).toBe(100n);
 // Receive 20, then buy 50 + 10. No debit exists for the 20 received.
 expect(record('buy-currency',50,170,65).partial).toEqual({quantity:150000000n,cost:165n});
 expect(record('buy-currency',10,180,12).partial).toEqual({quantity:160000000n,cost:177n});
 expect(record('sell-share',90,90).partial).toEqual({quantity:80000000n,cost:89n});
 expect(record('send-ownership',45,45).partial).toEqual({quantity:40000000n,cost:45n});
 const prepaid=id===neuronAssetId?5:0;
 expect(record('send-ownership',9+prepaid,36,0,prepaid).partial).toEqual({quantity:32000000n,cost:36n});
 expect(record('buy-currency',4,40,8).partial).toEqual({quantity:36000000n,cost:44n});
 expect(record('sell-share',40,0).basis).toBe(0n);
 expect(record('buy-currency',25,25,50)).toMatchObject({basis:50n,quantity:25000000n});
});

it('reconciles a received position before a sale and never revives purchases across a recorded exit',async()=>{
 const {positionHistory}=await import('../src/receiz/currency-observations');
 const deposit=heldCurrency();
 const steps=(quantities:string[])=>({...deposit,currencyPositions:quantities.map((quantity,i)=>({head:'step'+i,kai:String(i+2),quantity}))});
 const first={transactionId:'paid',kai:'1',quantity:100000000n,basis:80n};
 const sale:CurrencyObservation={transactionId:'sold',kai:'5',quantity:60000000n,basis:48n,side:'sell',kind:'asset.sell-currency',moved:60000000n};
 const history=positionHistory([first,sale],steps(['120000000']))!;
 expect(history[1].partial).toEqual({quantity:100000000n,cost:80n});
 expect(history[2].partial).toEqual({quantity:50000000n,cost:40n});
 expect(positionHistory([first,sale],steps(['0','120000000']))?.at(-1)).toMatchObject({basis:null,partial:undefined});
 expect(sale.basis).toBe(48n);
});

it('shows the standalone Neurons shortcut without holdings and counts each owned currency once across reopen and owner changes',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const field=heldCurrency(),onOpen=vi.fn(),onCurrencies=vi.fn(),items:PublicMarketItem[]=[];
 let sources=[field];
 const read=vi.fn(async()=>sources);
 const held=createHeldSourceView({assertOpen(){},read});
 const first={knownDeposits:held.known,readHeldDeposits:held.read} as unknown as OpenIdentity;
 const other={knownDeposits:()=>[],readHeldDeposits:async()=>[]} as unknown as OpenIdentity;
 const connection=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 vi.stubGlobal("IntersectionObserver",undefined);
 const render=(identity:OpenIdentity,active=true)=>act(async()=>root.render(<NeuronPreview active={active} identity={identity} items={items} onOpen={onOpen} onCurrencies={onCurrencies}/>));
 try{
   await render(first);
   for(let n=0;n<4;n++){await render(first,false);await render(first);}
   expect(read).toHaveBeenCalledOnce();
   expect(host.querySelector('.account-currencies')?.textContent).toContain('$0.502 FIELD');
   host.querySelector<HTMLButtonElement>('.account-currencies')!.click();expect(onCurrencies).toHaveBeenCalledOnce();
   sources=[{...field,nativeAsset:{...field.nativeAsset!,quantityMicro:'3000000'}}];held.invalidate();
   await act(async()=>dispatchEvent(new Event('bankeiz:asset-sources')));
   expect(read).toHaveBeenCalledTimes(2);
   expect(host.querySelector('.account-currencies')?.textContent).toContain('$0.753 FIELD');
   await render(other);
   expect(host.querySelector('.account-currencies')).toBeNull();
   host.querySelector<HTMLButtonElement>('[aria-label="Neurons · View price and add"]')!.click();
   expect(onOpen).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();connection.mockRestore();}
});

it('shows the return on priced purchases across currencies on a cold offline card without counting unpriced units as profit',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const offline=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 vi.stubGlobal('IntersectionObserver',undefined);
 const uid='owner',items:PublicMarketItem[]=[];
 const pending=vi.fn(()=>new Promise(()=>{})),retain=vi.fn();
 const row={id:'a'.repeat(64),title:'Field credit',symbol:'FIELD',quantity:'2000000',kai:'100000000',price:'25',basis:'40' as string|null};
 const currencies={ownerUid:uid,walletUnits:'100',basis:'80' as string|null,mark:10000,rows:[row],
   plot:[['200000000','100',10000]]};
 const neuronTotal={ownerUid:uid,units:'107',walletUnits:'100'};
 const display={accountUid:uid,twinHistory:{neuronTotal,currencies}};
 const identity={walletReceivingAddress:()=>uid,knownMessagingDisplay:()=>display,retainTwinHistory:retain,
   knownDeposits:()=>undefined,readHeldDeposits:pending,
   connectedCurrencyReceipts:{known:()=>null,read:pending}} as unknown as OpenIdentity;
 const render=(owner=identity)=>act(async()=>root.render(<NeuronPreview identity={owner} items={items} onOpen={()=>{}} onCurrencies={()=>{}}/>));
 const card=()=>host.querySelector('.account-currencies');
 const result=()=>card()?.querySelector('.settlement-day-change');
 const changes=vi.spyOn(await import('../src/core/chart-history'),'chartChange');
 try{
   await render();
   expect(card()?.textContent).toContain('$1.572 currencies · Last confirmed');
   expect(result()?.textContent).toBe('↗ +25%+$0.30 · On purchases');
   expect(result()?.classList.contains('positive')).toBe(true);
   const reads=pending.mock.calls.length,initial=changes.mock.calls.length;
   expect(initial).toBeGreaterThan(0);
   for(let i=0;i<4;i++)await render();
   expect(changes).toHaveBeenCalledTimes(initial);
   display.twinHistory.currencies={...currencies,plot:[...currencies.plot,['300000000','100',4000]]};
   await render();
   expect(result()?.textContent).toBe('↘ -25%−$0.30 · On purchases');
   expect(result()?.classList.contains('negative')).toBe(true);
   expect(changes).toHaveBeenCalledTimes(initial+1);
   expect(pending).toHaveBeenCalledTimes(reads);
   expect(retain).not.toHaveBeenCalled();

   const next=async(units:string,mark:number,basis:string|null,fieldBasis:string|null)=>{
     display.twinHistory={neuronTotal:{...neuronTotal,units},currencies:{...currencies,mark,basis,rows:[{...row,basis:fieldBasis}]}};
     await render({...identity} as OpenIdentity);
   };
   await next('100',10000,'80','40');
   expect(result()?.textContent).toBe('↗ +25%+$0.30 · Total return');
   await next('100',10000,'100','50');
   expect(result()?.textContent).toBe('→ 0%$0.00 · Total return');
   expect(result()?.classList.contains('muted')).toBe(true);
   await next('100',10000,'80',null);
   expect(result()?.textContent).toBe('↗ +25%+$0.20 · On purchases');
   await next('100',10000,null,'40');
   expect(result()?.textContent).toBe('↗ +25%+$0.10 · On purchases');
   await next('100',10000,null,null);
   expect(result()).toBeNull();
   const restored={...identity} as OpenIdentity;
   display.twinHistory.currencies.plot=[['100000000','100',8000],['200000000','100',10000]];
   await render(restored);
   // Reprice all 100 NEU, holding the single FIELD quote at $0.50 on
   // both sides. The $0.20 move is 15.38% of $1.30, not 25% of NEU.
   expect(result()?.textContent).toBe('↗ +15.38%+$0.20');
   expect(result()?.getAttribute('title')).toContain('1 of 2');
   const calculated=changes.mock.calls.length,opened=pending.mock.calls.length;
   for(let i=0;i<4;i++)await render(restored);
   expect(changes).toHaveBeenCalledTimes(calculated);
   display.twinHistory.currencies={...display.twinHistory.currencies,plot:[['100000000','100',8000],['300000000','100',6000]]};
   await render(restored);
   expect(result()?.textContent).toBe('↘ -15.38%−$0.20');
   expect(result()?.classList.contains('negative')).toBe(true);
   expect(changes).toHaveBeenCalledTimes(calculated+1);
   expect(pending).toHaveBeenCalledTimes(opened);
   expect(retain).not.toHaveBeenCalled();
   await render({...identity,walletReceivingAddress:()=>'other'} as OpenIdentity);
   expect(card()).toBeNull();
 }finally{await act(async()=>root.unmount());changes.mockRestore();offline.mockRestore();vi.unstubAllGlobals();}
});

it('keeps Spotlight history and bound purchase returns with multiple currencies across offline reopen and quote changes',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const offline=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 vi.stubGlobal('IntersectionObserver',undefined);
 const {retainCurrencyPriceHistory}=await import('../src/receiz/currency-ledger-view');
 const {marketUPulseTime}=await import('../src/receiz/market-projection/coordinates');
 const {positionBasis}=await import('../src/receiz/currency-observations');
 const id=spotlightGovernance.assetId,head='1'.repeat(64),field=heldCurrency();
 const spotlight:HeldDeposit={...field,title:'Spotlight Credit',nativeAsset:{...field.nativeAsset!,assetId:id,symbol:'SPT',
   custody:'connected-wallet',sourceKaiUPulse:'400000000'},currencyPositions:[{kai:'300000000',quantity:'2000000',head}]};
 const sources=[spotlight,field,{...field,nativeAsset:{...field.nativeAsset!,assetId:'e'.repeat(64),symbol:'ALT'}}];
 const events:CurrencyObservation[]=[
   {transactionId:'first',kai:'100000000',quantity:500000n,unitCents:'20',basis:10n},
   {transactionId:'next',kai:'300000000',quantity:2000000n,unitCents:'20',basis:40n,sourceDigest:head}];
 const read=vi.fn(async()=>sources),receipts=vi.fn(async()=>Object.assign([] as NativeAssetReceipt[],{observations:new Map([[id,events]])}));
 const held=createHeldSourceView({read,assertOpen(){}});
 const identity={knownDeposits:held.known,readHeldDeposits:held.read,connectedCurrencyReceipts:createHeldSourceView({read:receipts,assertOpen(){}})} as unknown as OpenIdentity;
 const items=[{id:spotlightGovernance.listing,title:spotlight.title,nativeAsset:{id,currency:{symbol:'SPT',priceUsdCentsPerUnit:'25'}}}] as PublicMarketItem[];
 const render=(sheet=false)=>act(async()=>root.render(sheet?<CurrencySheet identity={identity} active items={items} onRefresh={()=>{}} onClose={()=>{}}/>:
   <NeuronPreview identity={identity} items={items} onOpen={()=>{}} onCurrencies={()=>{}}/>));
 const tap=(name:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===name||b.matches('.asset-row')&&b.textContent?.includes(name))!.click());
 const graph=()=>host.querySelector('.neuron-holdings svg')?.getAttribute('aria-label');
 const quote=(kaiUPulse:string,usdCents:string)=>({kaiUPulse,usdCents,at:new Date(marketUPulseTime(kaiUPulse)).toISOString()});
 const update=(down:boolean)=>act(async()=>retainCurrencyPriceHistory({id:'holdings',history:down?['a','b']:['a'],artifact:'local'},
   new Map([[id+':SPT',[quote('200000000','30'),...(down?[quote('500000000','15')]:[])]]])));
 try{
   expect(positionBasis({...events[1],sourceDigest:'2'.repeat(64)},'400000000',2000000n,spotlight)).toBeNull();
   expect(positionBasis(events[1],'400000000',2000000n,{...spotlight,currencyPositions:[]})).toBeNull();
   await update(false);await render();
   expect(host.querySelector('.account-currencies')?.textContent).toContain('$1.503 currencies');
   expect(host.querySelector('.settlement-day-change')?.textContent).toBe('↗ +25%+$0.10 · On purchases');
   await render(true);await tap('Spotlight');
   expect(graph()).toContain('Holdings in dollars, from 0.1 to 0.5');
   expect(host.querySelector('.neuron-holdings svg path[fill="none"]')?.getAttribute('d')?.match(/ V/g)).toHaveLength(3);
   await tap('SPT');
   for(const period of ['1D','1W','1M','3M','1Y','All']){
     await tap(period);expect(graph()).toContain('Holdings in SPT, from 0.5 to 2');
   }
   await tap('USD');await update(true);
   expect(graph()).toContain('from 0.1 to 0.3');
   expect(host.querySelector('.currency-worth')?.textContent).toContain('↘ -25% · −$0.10 unrealized');
   await tap('Market');await tap('Spotlight');
   expect(host.querySelector('.asset-chart svg')?.getAttribute('aria-label')).toContain('SPT purchase price');
   await tap('Traffic');
   expect(host.querySelector('.asset-chart svg')?.getAttribute('aria-label')).toContain('Discover card impressions');
   await render();
   expect(host.querySelector('.settlement-day-change')?.textContent).toBe('↘ -25%−$0.10 · On purchases');
   expect(read).toHaveBeenCalledOnce();expect(receipts).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount());offline.mockRestore();vi.unstubAllGlobals();}
});

it('keeps signed position history in the sheet offline even without a local trade receipt',async()=>{
 const host=document.createElement('div'),root=createRoot(host),field=heldCurrency();
 const offline=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 const sources:HeldDeposit[]=[{...field,nativeAsset:{...field.nativeAsset!,custody:'connected-wallet'},
   currencyPositions:[{kai:'50000000',quantity:'500000',head:'1'.repeat(64)},
     {kai:'100000000',quantity:'2000000',head:field.executionDigest!}]}];
 const identity={knownDeposits:()=>sources,readHeldDeposits:async()=>sources,
   connectedCurrencyReceipts:createHeldSourceView({read:async()=>[] as NativeAssetReceipt[],assertOpen(){}})} as unknown as OpenIdentity;
 try{
   await act(async()=>root.render(<CurrencySheet identity={identity} active items={[]} onClose={()=>{}} onRefresh={()=>{}}/>));
   await act(async()=>[...host.querySelectorAll<HTMLButtonElement>('.neuron-holdings button')].find(b=>b.textContent==='FIELD')!.click());
   expect(host.querySelector('.neuron-holdings svg')?.getAttribute('aria-label')).toContain('Holdings in FIELD, from 0.5 to 2');
   expect(host.textContent).not.toContain('unrealized');
 }finally{await act(async()=>root.unmount());offline.mockRestore();}
});

it('weights price performance across the held quantities without turning missing costs into profit',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const offline=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 vi.stubGlobal('IntersectionObserver',undefined);
 const field=heldCurrency();
 const sources=Array.from({length:12},(_,i)=>({...field,nativeAsset:{...field.nativeAsset!,
   assetId:(i+1).toString(16).padStart(64,'0'),symbol:'C'+i,quantityMicro:i?'1000000':'2000000'}}));
 const observations=new Map(sources.map(({nativeAsset:a},i)=>[a.assetId,[{kai:'50000000',unitCents:i?'20':'40',
    transactionId:String(i),quantity:BigInt(a.quantityMicro),basis:null}]]));
 const snapshot=Object.assign([] as NativeAssetReceipt[],{observations});
 const identity={knownDeposits:()=>sources,readHeldDeposits:async()=>sources,
   connectedCurrencyReceipts:{known:()=>snapshot,read:async()=>snapshot}} as unknown as OpenIdentity;
 try{
   await act(async()=>root.render(<NeuronPreview identity={identity} items={[]} onOpen={()=>{}} onCurrencies={()=>{}}/>));
   expect(host.querySelector('.account-currencies')?.textContent).toContain('$3.2512 currencies');
   // The same quantities at their first prices cost 300 cents, now worth 325.
   expect(host.querySelector('.settlement-day-change')?.textContent).toBe('↗ +8.33%+$0.25');
   // Add two SPT worth $0.50 at both observations. Only the percentage
   // denominator changes. The other twelve currencies still gained $0.25.
   const spot={...field,nativeAsset:{...field.nativeAsset!,assetId:spotlightGovernance.assetId,
     symbol:'SPT',sourceKaiUPulse:'600000000'}};
   const all=[...sources,spot];
   const withHistory=Object.assign([] as NativeAssetReceipt[],{observations:new Map(observations)});
   withHistory.observations.set(spot.nativeAsset.assetId,[{kai:'10000000',unitCents:'25',transactionId:'flat',quantity:2000000n,basis:null}]);
   const owner={...identity,knownDeposits:()=>all,readHeldDeposits:async()=>all,
     connectedCurrencyReceipts:{known:()=>withHistory,read:async()=>withHistory}} as unknown as OpenIdentity;
   await act(async()=>root.render(<NeuronPreview identity={owner} items={[]} onOpen={()=>{}} onCurrencies={()=>{}}/>));
   expect(host.querySelector('.account-currencies')?.textContent).toContain('$3.7513 currencies');
   expect(host.querySelector('.settlement-day-change')?.textContent).toBe('↗ +7.14%+$0.25');
 }finally{await act(async()=>root.unmount());offline.mockRestore();vi.unstubAllGlobals();}
});

it('keeps the same matched NEU and SPT costs in Account, detail and cold offline display without repeated reads or writes',async()=>{
 const {openMessagingRetention}=await import('../src/receiz/messaging-retention');
 const host=document.createElement('div'),root=createRoot(host),uid='purchases-owner';
 const offline=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 vi.stubGlobal('IntersectionObserver',undefined);
 let saved:unknown=null;
 const save=vi.fn(async(value:unknown)=>{saved=value;});
 const open=()=>openMessagingRetention({load:async()=>saved,save,isOpen:()=>true});
 const store=await open(),field=heldCurrency(),spot=spotlightGovernance.assetId;
 const history=new Map<string,CurrencyObservation[]>(),base=field.nativeAsset!.currency!;
 const buy=(id:string,kai:string,units:number,held:number,paid:number)=>{
   const neuron=id===neuronAssetId;
   const receipt={transactionId:id+kai,kaiUPulse:kai,review:{request:{kind:'buy-currency',quantityMicro:String(units*1e6)},
     terms:{debitUsdCents:String(paid),...(neuron?{neuronQuote:{priceMicros:10000}}:{})}},
     assetAfter:{id,status:'active',ownerQuantityMicro:String(held*1e6),currency:neuron?
       {...base,policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'1',neuronSpreadBps:50}}:base}} as unknown as NativeAssetReceipt;
   appendCurrencyObservation(history,receipt);return receipt;
 };
 buy(neuronAssetId,'1000000000',100,100,80);
 const snapshot=Object.assign([buy(neuronAssetId,'2000000000',50,200,40),buy(spot,'1000000000',2,2,40)],{observations:history});
 const position=(amount:string,kai:string):HeldDeposit=>({...field,title:'Spotlight Credit',
   nativeAsset:{...field.nativeAsset!,assetId:spot,symbol:'SPT',custody:'connected-wallet',quantityMicro:amount,sourceKaiUPulse:kai}});
 let deposits=[position('3000000','2000000000')];
 const read=vi.fn(async()=>deposits),receipts=vi.fn(async()=>snapshot);
 const held=createHeldSourceView({assertOpen(){},read});
 const identity={operations:{},walletReceivingAddress:()=>uid,knownDeposits:held.known,readHeldDeposits:held.read,
   knownMessagingDisplay:store.known,retainTwinHistory:store.retainTwinHistory,
   connectedCurrencyReceipts:createHeldSourceView({assertOpen(){},read:receipts})} as unknown as OpenIdentity;
 const items:PublicMarketItem[]=[];
 const render=(owner=identity,sheet=false)=>act(async()=>root.render(sheet?
   <CurrencySheet identity={owner} active items={items} onRefresh={()=>{}} onClose={()=>{}}/>:
   <NeuronPreview identity={owner} items={items} onOpen={()=>{}} onCurrencies={()=>{}}/>));
 const card=()=>host.querySelector('.account-currencies')?.textContent;
 const gain=()=>host.querySelector('.settlement-day-change')?.textContent;
 const choose=(label:string)=>act(async()=>[...host.querySelectorAll<HTMLButtonElement>('.asset-row')].find(b=>b.textContent?.includes(label))!.click());
 try{
   await render();await store.flush();
   expect(card()).toContain('$2.75');
   expect(gain()).toBe('↗ +25%+$0.40 · On purchases');
   const initial=save.mock.calls.length;
   expect(initial).toBeGreaterThan(0);
   for(const [label,amount] of [['Spotlight','+$0.10'],['Neurons','+$0.30']]){
     await render(identity,true);await choose(label);
     expect(host.querySelector('.currency-worth')?.textContent).toContain('+25% · '+amount+' on purchases');
     await render();
   }
   await store.flush();expect(save).toHaveBeenCalledTimes(initial);
   expect(read).toHaveBeenCalledOnce();expect(receipts).toHaveBeenCalledOnce();
   deposits=[position('4000000','3000000000')];held.invalidate();
   await act(async()=>dispatchEvent(new Event('bankeiz:asset-sources')));
   await store.flush();
   expect(card()).toContain('$3.00');
   expect(gain()).toBe('↗ +25%+$0.40 · On purchases');
   expect(save).toHaveBeenCalledTimes(initial+1);
   expect(read).toHaveBeenCalledTimes(2);expect(receipts).toHaveBeenCalledOnce();
   const cold=await open(),pending=vi.fn(()=>new Promise(()=>{}));
   const restored={operations:{},walletReceivingAddress:()=>uid,knownMessagingDisplay:cold.known,knownDeposits:()=>undefined,
     readHeldDeposits:pending,connectedCurrencyReceipts:{known:()=>null,read:pending}} as unknown as OpenIdentity;
   await render(restored);
   expect(card()).toContain('$3.00');
   expect(gain()).toBe('↗ +25%+$0.40 · On purchases');
   await render({...restored,walletReceivingAddress:()=>'another'} as OpenIdentity);
   expect(card()).toBeUndefined();
 }finally{await act(async()=>root.unmount());offline.mockRestore();vi.unstubAllGlobals();}
});

it('retains Currencies on cold offline reopen until both owner reads settle, without granting a send or sell',async()=>{
 const {openMessagingRetention}=await import('../src/receiz/messaging-retention');
 const uid='sample-owner',host=document.createElement('div'),root=createRoot(host);
 let saved:unknown=null;
 const save=vi.fn(async(value:unknown)=>{saved=value;});
 const open=()=>openMessagingRetention({load:async()=>saved,save,isOpen:()=>true});
 const render=(identity:OpenIdentity,sheet=false)=>act(async()=>root.render(sheet?
   <CurrencySheet identity={identity} active items={[]} onRefresh={()=>{}} onClose={()=>{}}/>:
   <NeuronPreview identity={identity} items={[]} onOpen={()=>{}} onCurrencies={()=>{}}/>));
 const connection=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 vi.stubGlobal('IntersectionObserver',undefined);
 const first=await open(),field=heldCurrency();
 const owner={walletReceivingAddress:()=>uid,knownMessagingDisplay:first.known,retainTwinHistory:first.retainTwinHistory};
 const card=()=>host.querySelector('.account-currencies')?.textContent;
 try{
   await render({...owner,knownDeposits:()=>[field],readHeldDeposits:async()=>[field]} as unknown as OpenIdentity);
   await first.flush();expect(card()).toContain('$0.502 FIELD');
   expect(save).toHaveBeenCalledOnce();
   const cold=await open();
   let finish!:(sources:HeldDeposit[])=>void,complete!:(receipts:NativeAssetReceipt[])=>void;
   const sources=createHeldSourceView<HeldDeposit>({assertOpen(){},read:()=>new Promise(resolve=>{finish=resolve;})});
   const receipts=createHeldSourceView<NativeAssetReceipt>({assertOpen(){},read:()=>new Promise(resolve=>{complete=resolve;})});
   const identity={...owner,knownMessagingDisplay:cold.known,retainTwinHistory:cold.retainTwinHistory,
     knownDeposits:sources.known,readHeldDeposits:sources.read,connectedCurrencyReceipts:receipts} as unknown as OpenIdentity;
   await render(identity);expect(card()).toContain('$0.502 FIELD');
   await render(identity,true);
   expect(host.textContent).toContain('2 FIELD');
   for(const label of ['Sell','Send'])expect([...host.querySelectorAll('button')].find(b=>b.textContent===label)?.disabled).toBe(true);
   await render(identity);
   await act(async()=>finish([]));expect(card()).toContain('$0.502 FIELD');
   await act(async()=>complete([]));expect(card()).toBeUndefined();
   await cold.flush();
   expect((await open()).known()?.twinHistory?.currencies?.rows).toEqual([]);
 }finally{await act(async()=>root.unmount());connection.mockRestore();vi.unstubAllGlobals();}
});

it('shows one NEU balance in every period and retains only recorded acquisition costs offline',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const offline=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 const observations=new Map<string,CurrencyObservation[]>(),field=heldCurrency();
 const currency={...field.nativeAsset!.currency!,policy:{kind:'fixed-reserve-pool',neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}};
 const buy=(pulse:number,units:number,price:number)=>{
   const receipt={transactionId:'order-'+pulse,kaiUPulse:String(pulse*1e6),
     review:{request:{kind:'buy-currency',quantityMicro:'100000000'},terms:{debitUsdCents:'100',neuronQuote:{priceMicros:price}}},
     assetAfter:{id:neuronAssetId,ownerQuantityMicro:String(units*1e6),status:'active',currency}} as unknown as NativeAssetReceipt;
   appendCurrencyObservation(observations,receipt);
   return receipt;
 };
 buy(100,100,8000);buy(200,200,9000);
 const latest=buy(300,300,9500);
 const read=vi.fn(async()=>Object.assign([latest],{observations}));
 const source=createHeldSourceView({read,assertOpen(){}});
 const identity={binding:{},operations:{},readHeldDeposits:async()=>[],knownDeposits:()=>[],connectedCurrencyReceipts:source} as unknown as OpenIdentity;
 twinCreditsSession(identity).reflectBalance({purchased:'7',grantRemaining:'0',personal:'7',totalRemaining:'7',visitors:'0'});
 try{
   await act(async()=>root.render(<CurrencySheet identity={identity} items={[]} active onClose={()=>{}} onRefresh={()=>{}}/>));
   expect(host.textContent).toContain('307 NEU');
   expect(host.textContent).toContain('Recorded cost basis$3.00');
   expect(host.textContent).not.toContain('unrealized');
   const svg=()=>host.querySelector('.neuron-holdings svg')!;
   expect(svg().getAttribute('aria-label')).toContain('Holdings in dollars, from 0.8 to 2.92');
   expect(svg().querySelector('path[fill="none"]')?.getAttribute('d')?.match(/ V/g)).toHaveLength(3);
   const click=(label:string)=>act(async()=>[...host.querySelectorAll<HTMLButtonElement>('.neuron-holdings button')].find(b=>b.textContent===label)!.click());
   await click('NEU');expect(svg().getAttribute('aria-label')).toContain('from 100 to 307');
   for(const period of ['1D','1W','1M','3M','1Y','All']){
     await click(period);
     expect(svg().getAttribute('aria-label')).toContain('to 307');
   }
   await click('USD');
   for(const period of ['1D','1W','1M','3M','1Y','All'])await click(period);
   expect(read).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount());offline.mockRestore();}
});

it.each([0,1,2])('keeps %i earlier connected Wallet positions when a newer receipt supplies the current balance offline',async count=>{
 const {useNeuronBalance}=await import('../src/features/messages/useNeuronBalance');
 const {NeuronHoldings}=await import('../src/features/messages/NeuronHoldings');
 const {selectNativeAssetHoldings}=await import('../src/receiz/native-asset-holding');
 const {walletPointTime}=await import('../src/receiz/wallet-series');
 const host=document.createElement('div'),root=createRoot(host);
 const offline=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 const currency={...heldCurrency().nativeAsset!.currency!,policy:{kind:'fixed-reserve-pool' as const,preset:'currency' as const,
   issuerControls:true as const,issueOnPurchase:true as const,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}};
 const positions=Array.from({length:count},(_,i)=>{
   const held=heldCurrency();
   held.executionDigest=String(i+1).repeat(64);
   Object.assign(held.nativeAsset!,{currency,assetId:neuronAssetId,symbol:'NEU',custody:'connected-wallet',
     sourceKaiUPulse:String((100+20000*i)*1e6),quantityMicro:String((i+1)*1e6)});
   return held;
 });
 const held=selectNativeAssetHoldings(positions.reverse());
 const receipt={transactionId:'latest',kaiUPulse:'40100000000',
   review:{request:{kind:'buy-currency',quantityMicro:'1000000'},terms:{debitUsdCents:'1',neuronQuote:{priceMicros:10000}}},
   assetAfter:{id:neuronAssetId,ownerQuantityMicro:'3000000',status:'active',currency}} as unknown as NativeAssetReceipt;
 const observations=new Map<string,CurrencyObservation[]>();
 appendCurrencyObservation(observations,receipt);
 const receipts=Object.assign([receipt],{observations});
 const read=vi.fn(async()=>receipts),deposits=vi.fn(async()=>held);
 const identity={binding:{},operations:{},readHeldDeposits:deposits,knownDeposits:()=>held,
   connectedCurrencyReceipts:{read,known:()=>receipts}} as unknown as OpenIdentity;
 function Chart(){
   const balance=useNeuronBalance(identity,true);
   return <NeuronHoldings balance={balance} prices={[[100,8000],[20100,9000],[40100,10000]]}/>;
 }
 const svg=()=>host.querySelector('svg')!;
 const tap=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===label)!.click());
 try{
   await act(async()=>root.render(<Chart/>));
   if(!count){
     expect(svg().getAttribute('aria-label')).toContain('from 0.03 to 0.03');
     expect(svg().hasAttribute('data-range-start')).toBe(false);
     return;
   }
   expect(svg().getAttribute('aria-label')).toContain('from 0.01 to 0.03');
   const start=Date.parse(walletPointTime('100000000'));
   expect(Number(svg().getAttribute('data-range-start'))).toBe(start);
   await tap('1D');
   expect(Number(svg().getAttribute('data-range-start'))).toBeGreaterThan(start);
   await tap('All');await tap('NEU');
   expect(Number(svg().getAttribute('data-range-start'))).toBe(start);
   expect(svg().getAttribute('aria-label')).toContain('from 1 to 3');
   for(const key of ['Home','ArrowRight']){
     await act(async()=>{svg().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));});
   }
   expect(host.querySelector('[role="status"] strong')?.textContent).toBe(count+' NEU');
   expect(read).toHaveBeenCalledOnce();expect(deposits).toHaveBeenCalledOnce();
 }finally{await act(async()=>root.unmount());offline.mockRestore();}
});

it('paints the same retained NEU and USD endpoint on a cold offline open with both readers stalled',async()=>{
 const host=document.createElement('div'),root=createRoot(host);
 const offline=vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 const uid='example-owner';
 const pending=vi.fn(()=>new Promise(()=>{}));
 const display={accountUid:uid,twinHistory:{
   neuronTotal:{ownerUid:uid,units:'10051822',walletUnits:'10049400'},
   currencies:{ownerUid:uid,walletUnits:'10049400',basis:'10194858',mark:9925,rows:[],
     plot:[['100000000','100',8000],['200000000','10049400',9000],['300000000','10051822',9925,true]]}
 }};
 const identity={walletReceivingAddress:()=>uid,knownMessagingDisplay:()=>display,
   knownDeposits:()=>undefined,readHeldDeposits:pending,
   connectedCurrencyReceipts:{known:()=>null,read:pending}} as unknown as OpenIdentity;
 const svg=()=>host.querySelector('.neuron-holdings svg')!;
 const tap=(label:string)=>act(async()=>[...host.querySelectorAll<HTMLButtonElement>('.neuron-holdings button')].find(b=>b.textContent===label)!.click());
 try{
   await act(async()=>root.render(<CurrencySheet identity={identity} items={[]} active onClose={()=>{}} onRefresh={()=>{}}/>));
   expect(host.textContent).toContain('10,051,822 NEU');
   expect(host.textContent).toContain('$99,764.33');
   expect(svg().getAttribute('aria-label')).toContain('from 0.8 to 99764.33');
   const reads=pending.mock.calls.length;
   await tap('NEU');
   for(const period of ['1D','1W','1M','3M','1Y','All']){
     await tap(period);
     expect(svg().getAttribute('aria-label')).toContain('from 100 to 10051822');
   }
   for(const key of ['End','ArrowLeft','End']){
     await act(async()=>{svg().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));});
     expect(host.querySelector('[role=status] strong')?.textContent).toBe(key==='End'?'10,051,822 NEU':'10,049,400 NEU');
   }
   expect(pending).toHaveBeenCalledTimes(reads);
   for(const label of ['Sell','Send'])expect([...host.querySelectorAll('button')].find(b=>b.textContent===label)?.disabled).toBe(true);
 }finally{await act(async()=>root.unmount());offline.mockRestore();}
});

it('bounds the cold NEU preview without sampling the active position history or writing on price ticks',async()=>{
 const {balancePreview,chartPositions,readCurrencyDisplay}=await import('../src/receiz/currency-display');
 const history=Array.from({length:1000},(_,i)=>({kai:String((i+1)*1e6),quantity:BigInt(i+1)*1000000n,priceMicros:8000}));
 const now=vi.fn(()=>1100000000n);
 const plot=balancePreview(history,history.at(-1)!.kai,1000n,undefined,1007n,9100,now)!;
 expect(plot.length).toBeLessThanOrEqual(128);
 expect(plot[0]).toEqual(['1000000','1',8000]);
 expect(plot.at(-1)).toEqual(['1100000000','1007',9100,true]);
 const stored={ownerUid:'owner',walletUnits:'1000',mark:9100,basis:null,rows:[],plot};
 expect(readCurrencyDisplay(stored,'other')).toBeUndefined();
 expect(readCurrencyDisplay({...stored,plot:[...plot].reverse()},'owner')?.plot).toBeUndefined();
 const cold=readCurrencyDisplay(JSON.parse(JSON.stringify(stored)),'owner')!.plot!;
 expect(chartPositions([],cold,false).at(-1)?.quantity).toBe(1007000000n);
 const full=chartPositions(history,cold,true);
 expect(full).toHaveLength(1001);
 expect(full[999].quantity).toBe(1000000000n);
 expect(full.at(-1)?.quantity).toBe(1007000000n);
 expect(balancePreview(history,history.at(-1)!.kai,1000n,cold,1007n,9200,now)).toBe(cold);
 expect(now).toHaveBeenCalledOnce();
});

it('retains an earlier signed position before a later total without inventing a trade at midnight',()=>{
 const points=holdingSeries([{kai:'20000000000',quantity:307000000n}],300n,'100000000',
   [[100,8000],[17000,9000],[20000,9500]],undefined,9500,307n);
 expect(points.map(p=>[p.units,p.price])).toEqual([[300n,8000],[300n,9000],[307n,9500]]);
});

it('preserves fractional Kai labels in numeric chart windows without parsing ISO strings per point',async()=>{
 const {walletPointTime}=await import('../src/receiz/wallet-series');
 const {chartPeriodBounds}=await import('../src/core/chart-history');
 const coords=['10000123','15000000500001','15000001999999','15000002267193','15030000999999'];
 const positions=coords.map((kai,i)=>({kai,quantity:BigInt(i+1)*1000000n}));
 const reference=coords.map(kai=>({at:walletPointTime(kai)}));
 const parse=vi.spyOn(Date,'parse');
 try{
   const rows=holdingSeries(positions,5n,coords.at(-1),[]);
   const bounds=chartPeriodBounds(rows,'1D');
   expect(parse).not.toHaveBeenCalled();
   expect(rows.map(p=>new Date(p.at).toISOString())).toEqual(reference.map(p=>p.at));
   expect(bounds).toEqual(chartPeriodBounds(reference,'1D'));
 }finally{parse.mockRestore();}
});

it('uses the held chart labels in Activity and isolates another owner snapshot at equal length',async()=>{
 const {CurrencyActivityDetail}=await import('../src/features/ledger/CurrencyActivityDetail');
 const coordinates=await import('../src/receiz/market-projection/coordinates');
 const host=document.createElement('div'),root=createRoot(host);
 const history=Array.from({length:128},(_,i)=>({kai:String(10000000123+i*1000001),quantity:BigInt(i+1)*1000000n,transactionId:String(i),basis:null}));
 const read=vi.spyOn(coordinates,'marketUPulseTime');
 const record={kind:'asset.buy-currency',source:'actions',time:null} as import('../src/receiz/public-network').PublicRecord;
 const currency={assetId:'neu',symbol:'NEU'} as import('../src/receiz/currency-ledger-view').PublicCurrencyActivity;
 const show=(rows:typeof history)=>act(async()=>root.render(<CurrencyActivityDetail record={record} currency={currency}
   target={{node:host,sources:[],receipts:Object.assign([],{observations:new Map([['neu',rows]])})}}
   title="Bought" onLedger={()=>{}}/>));
 try{
   const first=holdingSeries(history,128n,history.at(-1)!.kai,[]);
   expect(read).toHaveBeenCalledTimes(history.length);
   read.mockClear();
   await show(history);
   await show(history);
   expect(read).not.toHaveBeenCalled();
   expect(host.querySelector('svg')?.getAttribute('data-range-start')).toBe(String(first[0].at));
   const other=history.slice();
   other[0]={...other[0],kai:'1000000'};
   await show(other);
   expect(read).toHaveBeenCalledTimes(other.length);
   expect(host.querySelector('svg')?.getAttribute('data-range-start')).not.toBe(String(first[0].at));
 }finally{await act(async()=>root.unmount());read.mockRestore();}
});

it('reuses exact Kai labels on repeat view, preserving a new mark and replacing changed history',async()=>{
 const coordinates=await import('../src/receiz/market-projection/coordinates');
 const history=Array.from({length:2048},(_,i)=>({kai:String(10000000123+i*1000001),quantity:BigInt(i+1)*1000000n,priceMicros:12345}));
 const read=vi.spyOn(coordinates,'marketUPulseTime');
 try{
   const first=holdingSeries(history,2048n,history.at(-1)!.kai,[]);
   expect(read).toHaveBeenCalledTimes(history.length);
   read.mockClear();
   const repeat=holdingSeries(history,2048n,history.at(-1)!.kai,[],undefined,12346,2051n);
   expect(repeat.slice(0,-1)).toEqual(first);
   expect(repeat.at(-1)).toMatchObject({units:2051n,price:12346,current:true});
   expect(read).not.toHaveBeenCalled();
   const other=history.slice();
   other[20]={...history[20],kai:String(BigInt(history[20].kai)+500000n)};
   const changed=holdingSeries(other,2048n,other.at(-1)!.kai,[]);
   expect(read).toHaveBeenCalledTimes(other.length);
   expect(changed[20].at).not.toBe(first[20].at);
   expect(changed[20].at).toBe(coordinates.marketUPulseTime(other[20].kai));
 }finally{read.mockRestore();}
});

it('selects the preview once per snapshot while a different owner or an append gets its own selection',async()=>{
 const {balancePreview}=await import('../src/receiz/currency-display');
 const chart=await import('../src/core/chart-history');
 const rows=Array.from({length:512},(_,i)=>({kai:String((i+1)*1e6),quantity:BigInt(i+1)*1000000n}));
 const sample=vi.spyOn(chart,'sampleChartIndices');
 const preview=(history:typeof rows)=>balancePreview(history,undefined,0n,undefined,undefined,undefined,()=>undefined);
 try{
   const first=preview(rows);
   expect(preview(rows)).toEqual(first);
   expect(sample).toHaveBeenCalledTimes(1);
   const other=rows.map(p=>({...p,quantity:p.quantity*3n}));
   expect(preview(other)?.at(-1)?.[1]).toBe('1536');
   expect(sample).toHaveBeenCalledTimes(2);
   rows.push({kai:'513000000',quantity:900000000n});
   expect(preview(rows)?.at(-1)?.[1]).toBe('900');
   expect(sample).toHaveBeenCalledTimes(3);
 }finally{sample.mockRestore();}
});

it('keeps one owner total through empty local custody, unavailable delivery and an actual signed position change',async()=>{
 const host=document.createElement('div'),root=createRoot(host),owner='restore-owner';
 const connection=vi.spyOn(navigator,'onLine','get').mockReturnValue(true);
 vi.stubGlobal('IntersectionObserver',undefined);
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json([])));
 const display={accountUid:owner,twinHistory:{neuronTotal:{ownerUid:owner,units:'307',walletUnits:'300',walletKai:'150000000'},
   neurons:{ownerUid:owner,totalRemaining:'7',purchasedRemaining:'7',grantRemaining:'0'},
   currencies:{ownerUid:owner,walletUnits:'300',basis:null,mark:9000,rows:[]}}};
 let rows:HeldDeposit[]=[];
 const read=vi.fn(async()=>rows),sources=createHeldSourceView({assertOpen(){},read});
 const refresh=vi.fn(async()=>{throw Error('unavailable');}),retain=vi.fn();
 const identity={walletReceivingAddress:()=>owner,knownMessagingDisplay:()=>display,retainTwinHistory:retain,operations:{},
   knownDeposits:sources.known,readHeldDeposits:sources.read,refreshHeldCurrencyPositions:refresh} as unknown as OpenIdentity;
 const render=()=>act(async()=>root.render(<NeuronPreview identity={identity} items={[]} onOpen={()=>{}} onCurrencies={()=>{}}/>));
 const card=()=>host.querySelector('.account-currencies')?.textContent;
 try{
  await render();await render();
  expect(card()).toContain('307 NEU');
  expect(read).toHaveBeenCalledOnce();expect(refresh).toHaveBeenCalledOnce();expect(retain).not.toHaveBeenCalled();
  const change=async(quantityMicro:string,kai:string)=>{
   const held=heldCurrency(),asset=held.nativeAsset!;
   Object.assign(asset,{assetId:neuronAssetId,symbol:'NEU',quantityMicro,custody:'connected-wallet',sourceKaiUPulse:kai});
   asset.currency={...asset.currency!,policy:{kind:'fixed-reserve-pool',preset:'currency',issuerControls:true,issueOnPurchase:true,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}};
   rows=[held];sources.invalidate();
   await act(async()=>dispatchEvent(new Event('bankeiz:asset-sources')));
  };
  await change('17000000','100000000');
  expect(card()).toContain('307 NEU');
  await change('320000000','200000000');
  expect(card()).toContain('327 NEU');expect(read).toHaveBeenCalledTimes(3);
  await change('0','300000000');
  expect(card()).toContain('7 NEU');expect(read).toHaveBeenCalledTimes(4);
  expect(refresh).toHaveBeenCalledOnce();
  expect(retain.mock.calls.flatMap(([,change])=>change.neuronTotal?[change.neuronTotal.units]:[])).toEqual(['327','7']);
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();connection.mockRestore();}
});

it('reprices received NEU from the market without changing units or rereading custody',async()=>{
 const {useNeuronBalance,neuronDisplay}=await import('../src/features/messages/useNeuronBalance');
 const position=heldCurrency(),asset=position.nativeAsset!;
 Object.assign(asset,{assetId:neuronAssetId,symbol:'NEU',quantityMicro:'100000000',custody:'connected-wallet',sourceKaiUPulse:'200000000'});
 asset.currency={...asset.currency!,policy:{kind:'fixed-reserve-pool',preset:'currency',issuerControls:true,issueOnPurchase:true,neuronSpreadBps:50,priceUsdCentsPerUnit:'1'}};
 const sources=[position],read=vi.fn(async()=>sources);
 const identity={operations:{},knownDeposits:()=>sources,readHeldDeposits:read} as unknown as OpenIdentity;
 const host=document.createElement('div'),root=createRoot(host);
 function Balance({pulse,price}:{pulse:number;price:number}){
  const balance=useNeuronBalance(identity,true,true);
  const value=neuronDisplay(balance,[{pulse,price,cost:'0',units:'100',messages:1,attempts:1}],[],false);
  return <span>{String(balance.displayed)} NEU · {String(value?.cents)} cents</span>;
 }
 const render=(pulse:number,price:number)=>act(async()=>root.render(<Balance pulse={pulse} price={price}/>));
 try{
  await render(200,10000);
  expect(host.textContent).toBe('100 NEU · 100 cents');
  const reads=read.mock.calls.length;
  await render(201,12500);
  expect(host.textContent).toBe('100 NEU · 125 cents');
  await render(202,8500);
  expect(host.textContent).toBe('100 NEU · 85 cents');
  expect(read).toHaveBeenCalledTimes(reads);
  expect(asset.quantityMicro).toBe('100000000');
 }finally{await act(async()=>root.unmount());}
});
