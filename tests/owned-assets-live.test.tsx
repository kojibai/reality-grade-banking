// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {LiveAssets} from '../src/features/assets/LiveAssets';
import {parsePublicMarket} from '../src/receiz/public-market';
import {retainCurrencyPriceHistory} from '../src/receiz/currency-ledger-view';
import type {HeldDeposit} from '../src/receiz/deposit-source';
import type {OpenIdentity} from '../src/receiz/native-identity';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
it('updates owned rows and an open object with supplied live prices without rereading private sources',async()=>{
 const item=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'owned',receizId:'owned',title:'Owned moment',ownerUsername:'alice',valueUsd:10}]}}).items[0];
 const listDeposits=vi.fn(async()=>[]),identity={binding:{keyId:'synthetic-owner'},listDeposits} as unknown as OpenIdentity,host=document.createElement('div'),root=createRoot(host);document.body.append(host);
 const render=(priceUsd:number,changePct:number)=>root.render(<LiveAssets identity={identity} active revision={0} showcase={[{...item,priceUsd,changePct}]} onOpen={()=>{}}/>);
 try{
  await act(async()=>render(10,1));expect(host.querySelector('.market-rows')?.textContent).toContain('$10.00');
  act(()=>(host.querySelector('.market-rows button')as HTMLButtonElement).click());
  expect(host.querySelector('dialog .asset-price')?.textContent).toContain('$10.00');
  await act(async()=>render(12.34,-2));
  expect(host.querySelector('.market-rows .negative')?.textContent).toBe('-2%');
  expect(host.querySelector('dialog .asset-price')?.textContent).toContain('$12.34');
  expect(listDeposits).toHaveBeenCalledTimes(1);
 }finally{act(()=>root.unmount());host.remove();}
});


it('shows the issuer artwork, units and newest held value without another source read', async () => {
 const assetId='a'.repeat(64), at='2026-01-01T00:00:00.000Z';
 const asset:NonNullable<HeldDeposit['nativeAsset']>={
  assetId,symbol:'FIELD',quantityMicro:'12000000',lockedQuantityMicro:'0',supplyMicro:'50000000',
  backingRail:'reserve',backingUsdCents:'0',backingPhiMicro:'0',status:'active',
  sourceKaiUPulse:'2000101',issuedAtKaiUPulse:'2000101',
  currency:{policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'125'},availableQuantityMicro:'38000000',
   liquidityReserveUsdCents:'1500',liquidityReservePhiMicro:'1000000',liquiditySettlementPhiMicro:'0'},
 };
 const position:HeldDeposit={title:'Field credits',digest:'c'.repeat(64),filename:'field.receiz',status:'held-proof',kind:'proof',
  nativeAsset:asset,bytes:new Uint8Array([1]),pulse:'2'};
 const listDeposits=vi.fn(async()=>[]), identity={binding:{keyId:'synthetic-owner'},listDeposits} as unknown as OpenIdentity;
 const onOpen=vi.fn(), host=document.createElement('div'), root=createRoot(host);
 const network=vi.fn();
 vi.stubGlobal('fetch',network);
 const base=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'field',receizId:'field',title:'Field credits',ownerUsername:'alice'}]}}).items[0];
 const artworkUrl='https://receiz.com/field-credit.png';
 const listing={...base,originalDigest:'d'.repeat(64),artworkUrl,nativeAsset:{
  id:assetId,issuanceSourceSha256:'d'.repeat(64),headSourceSha256:'e'.repeat(64),publicCertificateSha256:'f'.repeat(64),
  currency:{symbol:'FIELD',supplyMicro:asset.supplyMicro,priceUsdCentsPerUnit:'125'},
 }};
 const unrelated={...listing,id:'unrelated',originalDigest:'9'.repeat(64),artworkUrl:'https://receiz.com/other-field.png',
  nativeAsset:{...listing.nativeAsset,id:'b'.repeat(64)}};
 const render=(sources:HeldDeposit[])=>root.render(<LiveAssets identity={identity} active revision={0}
   source={{sources,busy:false,error:''}} marketItems={[listing,unrelated]} onOpen={onOpen}/>);
 const balance=()=>host.querySelector('#held-currencies-heading')?.closest('section')?.querySelector('.row-copy span');
 try {
  await act(async()=>render([]));
  expect(host.querySelector('#held-currencies-heading')).toBeNull();
  await act(async()=>render([position]));
  expect(balance()?.textContent).toBe('12 FIELD · $15.00');
  expect(balance()?.closest('button')?.querySelector('.currency-mark img')?.getAttribute('src')).toBe(artworkUrl);
  await act(async()=>retainCurrencyPriceHistory({id:'fixture',history:['initial'],artifact:'old'},new Map([
   [assetId+':FIELD',[{at,usdCents:'50',kaiUPulse:'2000100'}]],
  ])));
  expect(balance()?.textContent).toBe('12 FIELD · $15.00');
  await act(async()=>retainCurrencyPriceHistory({id:'fixture',history:['initial','successor'],artifact:'new'},new Map([
   [assetId+':FIELD',[{at,usdCents:'225',kaiUPulse:'2000102'}]],
   ['b'.repeat(64)+':FIELD',[{at,usdCents:'999',kaiUPulse:'2000103'}]],
  ])));
  expect(balance()?.textContent).toBe('12 FIELD · $27.00');
  expect(balance()?.getAttribute('title')).toBe('At $2.25 per FIELD');
  await act(async()=>render([{...position,nativeAsset:{...asset,sourceKaiUPulse:'2000103',
   currency:{...asset.currency!,policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'150'}}}}]));
  expect(balance()?.textContent).toBe('12 FIELD · $18.00');
  expect(listDeposits).not.toHaveBeenCalled();
  expect(network).not.toHaveBeenCalled();
  await act(async()=>balance()?.closest('button')?.click());
  expect(host.querySelector('dialog h1')?.textContent).toBe('Field credits');
  expect(host.querySelector('dialog .holding-panel')?.textContent).toContain('12 FIELD · $18.00');
  expect(onOpen).not.toHaveBeenCalled();
 } finally {
  await act(async()=>root.unmount());
  vi.unstubAllGlobals();
 }
});

it('puts connected currency receipts and issuer controls below Investments and opens Wallet review from the signed purchase', async () => {
 const assetId='7'.repeat(64), issuedId='8'.repeat(64), accountUid='fixture-account';
 const base=parsePublicMarket({ok:true,transport:{publicOriginals:[{id:'spotlight',receizId:'spotlight',title:'Spotlight Credit',ownerUsername:'other'}]}}).items[0];
 const listing={...base,nativeAsset:{id:assetId,issuanceSourceSha256:'a'.repeat(64),headSourceSha256:'b'.repeat(64),
   publicCertificateSha256:'c'.repeat(64),currency:{symbol:'SPT',priceUsdCentsPerUnit:'3',supplyMicro:'1000000',
     adaptiveSupply:true as const,issuerControls:true as const}}};
 const issued={...listing,id:'issuer-credit',title:'Issued currency',admittedOwnerUserId:accountUid,
   nativeAsset:{...listing.nativeAsset,id:issuedId,currency:{...listing.nativeAsset.currency,symbol:'ISS'}}};
 const receipt={kaiUPulse:'2000400',review:{request:{kind:'buy-currency'}},assetAfter:{id:assetId,status:'active',ownerQuantityMicro:'1000000',
   currency:{policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'3'}}}} as unknown as import('../src/receiz/native-asset-protocol').NativeAssetReceipt;
 const listDeposits=vi.fn(async()=>[]);
 const read=vi.fn(async()=>[receipt]);
 const schema='receiz.bank.currency-placement-schedule.v1';
 const slot={venueId:'bankeiz-discover',startKaiUPulse:'18500000000000',endKaiUPulse:'18501000000000',
   quantityMicro:'1000000',pulsesPerUnit:'1000',quantityIncrementMicro:'1000000'};
 const currencyGovernance=vi.fn(async()=>({schema,assetId,assetDigest:'b'.repeat(64),
   originals:[{id:'44444444-4444-4444-8444-444444444444',title:'Public Original'}],slots:[slot],bookings:[]}));
 const identity={binding:{keyId:'fixture-key'},listDeposits,currencyGovernance,connectedCurrencyReceipts:{known:()=>null,read}} as unknown as OpenIdentity;
 const host=document.createElement('div'), root=createRoot(host), onOpen=vi.fn();
 const network=vi.fn();
 vi.stubGlobal('fetch',network);
 document.body.append(host);
 const position:HeldDeposit={title:'Spotlight Credit',digest:'c'.repeat(64),executionDigest:'b'.repeat(64),
   filename:'spotlight.receizbundle',status:'held-proof',kind:'proof',bytes:new Uint8Array([1]),pulse:'2',
   nativeAsset:{assetId,symbol:'SPT',custody:'connected-wallet',status:'active',quantityMicro:'1000000',lockedQuantityMicro:'0',
     backingRail:'reserve',backingUsdCents:'0',backingPhiMicro:'0',supplyMicro:'1000000',sourceKaiUPulse:'2000400',issuedAtKaiUPulse:'1000000',
     currency:{policy:{kind:'fixed-reserve-pool',priceUsdCentsPerUnit:'3'},adaptiveSupply:true,availableQuantityMicro:'0',
       liquidityReserveUsdCents:'3',liquidityReservePhiMicro:'0',liquiditySettlementPhiMicro:'0'}}};
 const render=(active:boolean,sources:HeldDeposit[]=[])=>root.render(<LiveAssets identity={identity} accountUid={accountUid} active={active} revision={0}
   source={{sources,busy:false,error:''}} showcase={[issued]} marketItems={[listing,issued]} onOpen={onOpen}/>);
 const currencySection=()=>host.querySelector('#held-currencies-heading')?.closest('section');
 const row=(title:string)=>Array.from(currencySection()?.querySelectorAll<HTMLButtonElement>('.asset-row')??[])
   .find(button=>button.querySelector('strong')?.textContent===title);
 try {
   await act(async()=>render(false));
   expect(read).not.toHaveBeenCalled();
   await act(async()=>render(true));
   expect(row('Spotlight Credit')?.textContent).toContain('1 SPT · $0.03 · Last confirmed');
   expect(row('Issued currency')?.textContent).toContain('Issued by you');
   expect(currencySection()?.previousElementSibling?.getAttribute('aria-label')).toBe('Investments');
   expect(listDeposits).not.toHaveBeenCalled();
   expect(network).not.toHaveBeenCalled();
   await act(async()=>row('Spotlight Credit')?.click());
   const summaries=()=>Array.from(host.querySelectorAll('dialog summary'),summary=>summary.textContent);
   const button=(name:string)=>Array.from(host.querySelectorAll<HTMLButtonElement>('dialog button'))
     .find(candidate=>candidate.textContent?.trim()===name||candidate.getAttribute('aria-label')===name);
   const dialog=host.querySelector('dialog');
   expect(button('Book Discover placement')).toBeDefined();
   expect(summaries()).toContain('Currency governance');
   expect(button('Send currency')).toBeDefined();
   expect(currencyGovernance).not.toHaveBeenCalled();
   await act(async()=>{button('Send currency')!.click();await vi.dynamicImportSettled();});
   expect(host.querySelector('dialog')).toBe(dialog);
   expect(host.querySelector('[aria-label="Whole units to send"]')).not.toBeNull();
   expect(host.querySelector('input[role="combobox"]')).not.toBeNull();
   expect(host.querySelector('.currency-send-amount-top')?.textContent).toContain('1 SPT · Last confirmed');
   expect(currencyGovernance).not.toHaveBeenCalled();
   await act(async()=>button('Go back')!.click());
   await act(async()=>render(true,[position]));
   await act(async()=>{button('Book Discover placement')!.click();await vi.dynamicImportSettled();});
   expect(host.querySelector('dialog')).toBe(dialog);
   expect(host.querySelector('[aria-label="Placement booking"]')?.textContent).toContain('Public Original');
   expect(host.querySelector('[aria-label="Available placement"]')?.textContent).toContain('Discover');
   expect(currencyGovernance).toHaveBeenCalledExactlyOnceWith({schema,action:'list',assetId});
   expect(listDeposits).not.toHaveBeenCalled();
   // The existing chart can hydrate the public ledger once, including while
   // the user is in the action panel. Switching panels adds no fetches.
   expect(network.mock.calls.length).toBeLessThanOrEqual(1);
   for (const [path] of network.mock.calls) expect(path).toBe('/api/bank/ledger-proof');
   await act(async()=>button('Go back')!.click());
   currencyGovernance.mockRejectedValueOnce(Error('Unavailable'));
   await act(async()=>button('Book Discover placement')!.click());
   expect(host.querySelector('dialog')?.textContent).toContain('Placement availability is unavailable.');
   await act(async()=>button('Go back')!.click());
   expect(button('Send currency')).toBeDefined();
   await act(async()=>button('Close')!.click());
   await act(async()=>row('Issued currency')?.click());
   expect(summaries()).toContain('Manage currency');
 } finally {
   await act(async()=>root.unmount());
   host.remove();
   vi.unstubAllGlobals();
 }
});
