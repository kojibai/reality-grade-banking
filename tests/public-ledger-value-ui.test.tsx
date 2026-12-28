// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {PublicLedgerApp} from '../src/public-ledger/PublicLedgerApp';
import {mergePublicRecords,parsePublicNetworkPage,PUBLIC_SOURCES} from '../src/receiz/public-network';
import {parsePublicNetworkCache} from '../src/receiz/public-network-cache';
import {publicNetworkCacheWire} from '../src/receiz/public-network-cache-wire';
import {parseMarketCapSource} from '../src/receiz/market-projection/source';
import {indexLedgerValues,ledgerValueForRecord} from '../src/receiz/ledger-value';
import {ledgerCurrentAssetValue,ledgerValuationContext} from '../src/receiz/ledger-economy';
import {receiptLink,readReceiptLink} from '../src/receiz/ledger-receipts';
import {retainCurrencyPriceHistory} from '../src/receiz/currency-ledger-view';
import {ledgerAssetPeriods} from '../src/receiz/ledger-asset-history';
const held=vi.hoisted(()=>({ledger:{} as Record<string,unknown>,values:null as unknown}));
vi.mock('../src/receiz/usePublicNetwork',()=>({usePublicNetwork:()=>held.ledger}));
vi.mock('../src/features/ledger/useLedgerValueSource',()=>({useLedgerValueSource:()=>held.values}));
vi.mock('../src/public-ledger/LedgerProofControls',()=>({LedgerProofControls:()=>null}));
it('opens an object from its amount and shows the existing Market chart and an inline change without another request',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 const source=parseMarketCapSource(JSON.parse(readFileSync('public/receiz-public-capitalization.json','utf8'))),row=source.valueRows[0];
 held.values=indexLedgerValues(source);
 const records=parsePublicNetworkPage('proofs',{ok:true,transport:{publicOriginals:[{id:row.marketItem!.id,receizId:row.seed,title:'A sealed moment',pulse:String(row.marketItem!.livePulseSeed!.claimPulse),valueUsd:12077.03}]}}).records;
 held.ledger={records,sources:Object.fromEntries(PUBLIC_SOURCES.map(source=>[source,{status:'live',complete:true,busy:false,cursor:null,error:null}])),bootstrap:false,capturedAt:null,refresh:()=>{},loadMore:()=>{}};
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<PublicLedgerApp/>));
  const amount=host.querySelector<HTMLButtonElement>('.public-ledger-amount-toggle');
  expect(amount).not.toBeNull();expect(amount!.getAttribute('aria-expanded')).toBe('false');
  expect(amount!.querySelector('.ledger-value-change')?.textContent).toContain('%');
  expect(amount!.querySelector('svg.public-ledger-chevron')).not.toBeNull();
  await act(async()=>amount!.click());
  expect(amount!.getAttribute('aria-expanded')).toBe('true');
  const chart=host.querySelector('.ledger-asset-chart svg[role="img"]');
  expect(chart?.getAttribute('aria-label')).toContain('Public object projected value');
  expect(chart?.getAttribute('data-range-end')).not.toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  await act(async()=>amount!.click());expect(host.querySelector('.ledger-inspector')).toBeNull();
 }finally{act(()=>root.unmount());vi.unstubAllGlobals();}
});
it('keeps a public proof’s carried Market operands when that object is absent from the priced index',()=>{
 const source=parseMarketCapSource(JSON.parse(readFileSync('public/receiz-public-capitalization.json','utf8'))),row=source.valueRows[0],seed=row.marketItem!.livePulseSeed!;
 const record=parsePublicNetworkPage('proofs',{ok:true,transport:{publicOriginals:[{id:row.marketItem!.id,receizId:row.seed,title:'A carried proof',pulse:String(seed.claimPulse),livePulseSeed:seed,valueUsd:12077.03}]}}).records[0];
 const values=indexLedgerValues({...source,valueRows:[]});
 const periods=ledgerAssetPeriods(record,values);
 expect(periods?.ALL.at(-1)).toMatchObject({pulse:14647306,usdCents:'1477588'});
 expect(ledgerAssetPeriods(record,values)).toBe(periods);
 expect(ledgerValueForRecord(record,values)).toMatchObject({amountUsdCents:'1477588',basis:'intrinsic-model'});
 expect(ledgerValuationContext(record,values)?.seed).toMatchObject({claimPulse:11131738,beat:15,stepIndex:0});
 const portable={...record,valueOperands:readReceiptLink(receiptLink(record)!).valueOperands};
 expect(ledgerAssetPeriods(portable,values)?.ALL.at(-1)?.usdCents).toBe('1477588');
 const transfer={...record,source:'actions' as const,sourceId:'transfer',kind:'proof_transfer',pulse:'12000000'};
 expect(ledgerValueForRecord(transfer,values)).toMatchObject({amountUsdCents:'1160227',pulse:'12000000'});
 expect(ledgerCurrentAssetValue(transfer,values)).toMatchObject({amountUsdCents:'1477588',pulse:'14647306'});
 const conflicting={...record,valueOperands:{...record.valueOperands,assetId:'different'}};
 expect(ledgerAssetPeriods(conflicting,values)).toBeNull();
 expect(ledgerValueForRecord(conflicting,values).basis).not.toBe('intrinsic-model');
});
it('uses the same plain titles in public rows and expanded details for every Note composition without fetching',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});held.values=null;
 const wallet=parsePublicNetworkPage('wallet',{ok:true,events:['reserve','settlement','composite'].flatMap(rail=>[
  {id:rail+'-created',kind:'note_mint',rail,amountUsdCents:'100',summary:'note mint'},
  {id:rail+'-deposited',kind:'note_claim',rail,amountUsdCents:'100',summary:'note claim'},
  {id:rail+'-refunded',kind:'note_claim',rail,amountUsdCents:'100',metadata:{source:'bank_connected_note_cancel'}},
 ])}).records;
 const actions=parsePublicNetworkPage('actions',{ok:true,actions:[{id:'purchase',actionKind:'market.share.buy',summary:'market share buy'}]}).records;
 const records=[...wallet,...actions],original=JSON.stringify(records);
 held.ledger={records,sources:Object.fromEntries(PUBLIC_SOURCES.map(source=>[source,{status:'live',complete:true,busy:false,cursor:null,error:null}])),bootstrap:false,capturedAt:null,refresh:()=>{},loadMore:()=>{}};
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>root.render(<PublicLedgerApp/>));
  expect([...host.querySelectorAll('.public-ledger-event strong')].map(node=>node.textContent)).toEqual([
   ...Array.from({length:3},()=>['Note Created','Note Deposited','Note Refunded']).flat(),'Asset Purchase',
  ]);
  const events=host.querySelectorAll<HTMLButtonElement>('.public-ledger-event');
  await act(async()=>events[6].click());
  expect(host.querySelector('.ledger-inspector-heading h3')?.textContent).toBe('Note Created');
  expect(JSON.stringify(records)).toBe(original);expect(fetch).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());vi.unstubAllGlobals();}
});

it('keeps share trade receipts separate from the full underlying asset value chart',()=>{
 const source=parseMarketCapSource(JSON.parse(readFileSync('public/receiz-public-capitalization.json','utf8'))),values=indexLedgerValues(source),asset=source.valueRows[0];
 const record=parsePublicNetworkPage('actions',{ok:true,actions:[{id:'sale',actionKind:'market.share.sell',marketItemId:asset.marketItem!.id,assetId:asset.seed,assetTrade:{side:'sell',marketItemId:asset.marketItem!.id,shareQuantityMicro:'100',settlementUsdCents:'79',realizedCostBasisUsdCents:'78'}}]}).records[0];
 expect(ledgerAssetPeriods(record,values)).toBeNull();
 expect(ledgerValueForRecord(record,values)).toMatchObject({basis:'payment',amountUsdCents:'79'});
});
it('selects the requested public record when returning to an already mounted Ledger',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});held.values=null;history.replaceState(null,'','/ledger/');
 const records=parsePublicNetworkPage('wallet',{ok:true,events:[{id:'target-27',kind:'chat_transfer',amountUsdCents:'2700'},{id:'other-100',kind:'chat_transfer',amountUsdCents:'10000'}]}).records;
 held.ledger={records,sources:Object.fromEntries(PUBLIC_SOURCES.map(source=>[source,{status:'live',complete:true,busy:false,cursor:null,error:null}])),bootstrap:false,capturedAt:null,refresh:()=>{},loadMore:()=>{}};
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);const host=document.createElement('div'),root=createRoot(host);
 try{act(()=>root.render(<PublicLedgerApp/>));expect(host.querySelectorAll('.public-ledger-row')).toHaveLength(2);
  act(()=>{history.pushState(null,'','/ledger/#record=wallet%3Atarget-27');dispatchEvent(new Event('receiz-bank:surface'));});
  expect(host.querySelectorAll('.public-ledger-row')).toHaveLength(1);expect(host.querySelector('.public-ledger-row')?.classList.contains('is-open')).toBe(true);expect(host.querySelector('.ledger-inspector')?.textContent).toContain('target-27');expect(fetch).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());history.replaceState(null,'','/');vi.unstubAllGlobals();}
});

it('moves currency Originals into Currencies and shows the held artwork, quote and market history',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});held.values=null;
 const assetId='a'.repeat(64),artwork='https://receiz.com/images/unit.png';
 const listings=parsePublicNetworkPage('proofs',{ok:true,transport:{publicOriginals:[
  {id:'unit-proof',receizId:assetId,title:'Field Currency',createdAt:'2026-11-01T00:00:00.000Z',pulse:'14000000',valueUsd:725,
   profileOriginal:{media:{kind:'image',src:artwork},nativeAsset:{id:assetId,issuanceSourceSha256:'b'.repeat(64),headSourceSha256:'c'.repeat(64),publicCertificateSha256:'d'.repeat(64),
    currency:{symbol:'UNIT',supplyMicro:'2000000',priceUsdCentsPerUnit:'27',preset:'rewards'}}}},
  {id:'ordinary-proof',receizId:'ordinary',title:'An Original',valueUsd:40},
 ]}}).records;
 const trades=parsePublicNetworkPage('actions',{ok:true,actions:[{
  id:'unit-purchase',kind:'asset.buy-currency',summary:'Field Currency purchase',entryHash:'e'.repeat(64),kaiUpulse:'14001000000000',
  currency:{assetId,symbol:'UNIT',priceUsdCentsPerUnit:'26',quantityMicro:'2000000',tradeUsdCents:'52'},
 }]}).records;
 const thin=parsePublicNetworkPage('actions',{ok:true,actions:[{
  id:'unit-purchase',actionKind:'asset.buy-currency',summary:'Field Currency purchase',
  entryHash:'e'.repeat(64),kaiUpulse:'14001000000000',
 }]}).records;
 const changed=parsePublicNetworkPage('actions',{ok:true,actions:['asset.sell-currency','asset.manage-currency','asset.send-ownership'].map((kind,i)=>({
   id:'currency-change-'+i,actionKind:kind,entryHash:String(i+1).repeat(64),kaiUpulse:String(14001000000001+i),
   currency:{assetId,symbol:'UNIT',priceUsdCentsPerUnit:'26',...(i!==1?{quantityMicro:'2000000'}:{}),...(i===0?{tradeUsdCents:'52'}:{})}
 }))}).records;
 const original=[...listings,...trades,...changed];
 const refreshed=mergePublicRecords(original,thin);
 const records=parsePublicNetworkCache(publicNetworkCacheWire({records:refreshed,capturedAt:null,coverage:[]})).records;
 const unrelated={...thin[0],evidence:{entryHash:'f'.repeat(64)}};
 expect(mergePublicRecords(trades,[unrelated])[0].details?.currency).toBeUndefined();
 held.ledger={records,sources:Object.fromEntries(PUBLIC_SOURCES.map(source=>[source,{status:'live',complete:true,busy:false,cursor:null,error:null}])),bootstrap:false,capturedAt:null,refresh:()=>{},loadMore:()=>{}};
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);const host=document.createElement('div'),root=createRoot(host);
 const click=(label:string)=>act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent?.trim()===label)!.click());
 try{
  await act(async()=>root.render(<PublicLedgerApp/>));
  await click('Proofs');
  expect([...host.querySelectorAll('.public-ledger-event strong')].map(node=>node.textContent)).toEqual(['An Original']);
  await click('Currencies');
  const row=[...host.querySelectorAll('.public-ledger-row')].find(entry=>entry.querySelector('.public-ledger-event strong')?.textContent==='Field Currency')!;
  const trade=[...host.querySelectorAll('.public-ledger-row')].find(entry=>entry.querySelector('.public-ledger-event strong')?.textContent==='Currency bought')!;
  expect(trade.querySelector('.currency-mark img')?.getAttribute('src')).toBe(artwork);
  expect(trade.querySelector('.public-ledger-amount')?.textContent).toBe('$0.52');
  expect(trade.querySelector('.ledger-trade-summary')?.textContent).toBe('2 UNIT');
  expect(readReceiptLink(receiptLink(trades[0])!).value).toMatchObject({basis:'payment',amountUsdCents:'52'});
  await act(async()=>trade.querySelector<HTMLButtonElement>('.public-ledger-event')!.click());
  expect(trade.querySelector('.ledger-inspector-heading .currency-mark img')?.getAttribute('src')).toBe(artwork);
  expect(trade.querySelector('.ledger-inspector')?.textContent).toContain('Amount paid$0.52');
  for(const [label,detail] of [['Currency sold','Sale proceeds$0.52'],['Currency terms updated','Unit price at this event$0.26'],['Currency transferred','Units recorded2 UNIT']]){
   const event=[...host.querySelectorAll('.public-ledger-row')].find(entry=>entry.querySelector('.public-ledger-event strong')?.textContent===label)!;
   expect(event.querySelector('.currency-mark img')?.getAttribute('src'),label).toBe(artwork);
   await act(async()=>event.querySelector<HTMLButtonElement>('.public-ledger-event')!.click());
   expect(event.querySelector('.ledger-inspector-heading .currency-mark img')?.getAttribute('src')).toBe(artwork);
   expect(event.querySelector('.ledger-inspector')?.textContent).toContain(detail);
   if(label==="Currency transferred")expect(event.querySelector(".ledger-inspector")?.textContent).toContain("Transfer value$0.52");
  }
  expect(row.textContent).toContain('Field Currency');
  expect(row.querySelector('.currency-mark img')?.getAttribute('src')).toBe(artwork);
  expect(row.querySelector('.public-ledger-amount')?.textContent).toBe('$0.27');
  await act(async()=>retainCurrencyPriceHistory({id:'currency-ui',history:['issued','repriced'],artifact:'repriced'},new Map([
   [assetId+':UNIT',[{at:'2026-11-02T00:00:00.000Z',usdCents:'31',kaiUPulse:'14001000000004'}]],
  ])));
  const transfer=host.querySelector('.ledger-currency-transfer[aria-label="UNIT transfer details"]')!;
  expect(transfer.textContent).toContain('Transfer value$0.52');
  expect(transfer.textContent).toContain('Recorded rate$0.26 per UNIT');
  expect(transfer.textContent).toContain('At latest quote$0.62');
  expect(row.querySelector('.public-ledger-amount')?.textContent).toBe('$0.31');
  await act(async()=>row.querySelector<HTMLButtonElement>('.public-ledger-amount-toggle')!.click());
  expect(row.querySelector('[aria-label="UNIT purchase price"]')?.textContent).toContain('$0.31');
  expect(row.querySelector('.ledger-inspector')?.textContent).toContain('Supply cap2 UNIT');
  expect(row.querySelector('.ledger-asset-chart')).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});

it('identifies the saved NEU send offline without borrowing a trade quantity and keeps an exact fuller event',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 const {gunzipSync}=await import('node:zlib');
 const {activityCategory}=await import('../src/receiz/ledger-receipts');
 const seed=JSON.parse(gunzipSync(readFileSync('public/receiz-public-ledger.json.gz.bin')).toString());
 seed.records=seed.records.filter((row:{sourceId:string})=>row.sourceId==='06868055-97d8-4e86-b1b9-558643c5f7e1');
 const [event]=parsePublicNetworkCache(seed).records;
 expect(activityCategory(event)).toBe('transfers');
 expect(event.details?.currency).toMatchObject({symbol:'NEU',quantityMicro:'100000000',priceUsdCentsPerUnit:'1'});
 expect(ledgerValueForRecord(event)).toMatchObject({amountUsdCents:'100',basis:'source-value'});
 const assetId=event.valueOperands!.assetId!;
 const currency={assetId,symbol:'NEU',priceUsdCentsPerUnit:'2',quantityMicro:'3500000'};
 const full={...event,details:{...event.details,currency}};
 const thin={...event,details:{...event.details,currency:{assetId,symbol:'NEU',priceUsdCentsPerUnit:'2'}}};
 const saved=mergePublicRecords([full],[thin])[0];
 expect(ledgerValueForRecord(saved)).toMatchObject({amountUsdCents:'7',basis:'source-value'});
 expect(ledgerValueForRecord(thin).amountUsdCents).toBeNull();
 expect(()=>mergePublicRecords([full],[{...thin,evidence:{entryHash:'d'.repeat(64)}}])).toThrow(/conflicts with its retained original/);
 const host=document.createElement('div'),root=createRoot(host),fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 const render=async(record:typeof event)=>{
   held.ledger={records:[record],sources:Object.fromEntries(PUBLIC_SOURCES.map(source=>[source,{status:'live',complete:true,busy:false,cursor:null,error:null}])),bootstrap:false,capturedAt:null,refresh:()=>{},loadMore:()=>{}};
   await act(async()=>root.render(<PublicLedgerApp/>));
 };
 try{
  const details={...event.details};
  delete details.currency;
  await render({...event,details,amountUsdCents:null});
  await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Transfers')!.click());
  await act(async()=>host.querySelector<HTMLButtonElement>('.public-ledger-event')!.click());
  const inspect=()=>host.querySelector('.ledger-inspector')!;
  expect(inspect().textContent).toContain('Neurons · NEU');
  expect(inspect().textContent).toContain('From17pdGpS2');
  expect(inspect().textContent).toContain('To1ECYVa');
  expect(inspect().textContent).not.toMatch(/Currency updated|No amount carried|Transfer value/);
  expect(inspect().querySelector('img')?.getAttribute('src')).toBe('/neuron.png');
  await render(event);
  expect(inspect().textContent).toContain('Units recorded100 NEU');
  expect(inspect().textContent).toContain('Transfer value$1.00');
  expect(inspect().textContent).toContain('Recorded rate$0.01 per NEU');
  expect(host.querySelector('.public-ledger-amount')?.textContent).toBe('$1.00');
  await render(saved);
  expect(inspect().textContent).toContain('Transfer value$0.07');
  expect(host.querySelector('.public-ledger-amount')?.textContent).toBe('$0.07');
  expect(host.querySelectorAll('.public-ledger-row')).toHaveLength(1);
  expect(fetch).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});

it('keeps the local NEU logo when a matching public listing supplies a network URL',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 const {LedgerCurrencyArtwork}=await import('../src/features/ledger/LedgerCurrency');
 const {neuronAssetId:assetId}=await import('../src/receiz/public-asset-page');
 const host=document.createElement('div'),root=createRoot(host);
 const item={artworkUrl:'https://receiz.com/field-credit.png',nativeAsset:{id:assetId,currency:{symbol:'NEU'}}} as import('../src/receiz/public-market').PublicMarketItem;
 try{
  const mark={assetId,symbol:'NEU'};
  await act(async()=>root.render(<LedgerCurrencyArtwork currency={mark}/>));
  const image=host.querySelector('img');
  expect(image?.getAttribute('src')).toBe('/neuron.png');
  await act(async()=>root.render(<LedgerCurrencyArtwork currency={mark} item={item}/>));
  expect(host.querySelector('img')).toBe(image);
  expect(image?.getAttribute('src')).toBe('/neuron.png');
 }finally{await act(async()=>root.unmount());}
});
