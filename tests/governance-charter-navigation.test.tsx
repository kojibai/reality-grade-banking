// @vitest-environment happy-dom
import {expect,it,vi} from 'vitest';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {GovernanceRegister} from '../src/features/voting/GovernanceRegister';
import {GovernanceDetail} from '../src/features/voting/GovernanceDetail';
import {rows} from '../src/features/voting/example/collection';
import {governanceCurrencyLocation} from '../src/receiz/governance-links';
import {currencyGovernancePath,retainedPublicCurrencyAsset,spotlightGovernance} from '../src/receiz/public-asset-page';
import {proposalEvidence} from '../src/receiz/governance-closure';
import {ofKind} from '../src/receiz/governance-view';
import {CurrencyDecisionApplication} from '../src/features/voting/CurrencyDecisionApplication';
import {charterElectorate} from '../src/receiz/governance-documents';
import type {OpenIdentity} from '../src/receiz/native-identity';

const { applyCurrencyDecision } = vi.hoisted(()=>({applyCurrencyDecision:vi.fn()}));
vi.mock('../src/receiz/currency-governance',()=>({applyCurrencyDecision}));


Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const charter=ofKind(rows,'charter')[0],poll=ofKind(rows,'proposal').find(r=>r.document.terms.decision==='Poll')!;
it('starts with charters, opens charter-specific decisions and keeps other record types under network activity',async()=>{
 const go=vi.fn(),host=document.createElement('div'),root=createRoot(host);
 const click=(label:string)=>act(async()=>{const button=[...host.querySelectorAll('button')].find(b=>b.textContent?.includes(label));expect(button).toBeDefined();button!.click();});
 try{
   await act(async()=>root.render(<GovernanceRegister rows={rows} network={rows} go={go} path={()=>null}/>));
   expect([...host.querySelectorAll('nav button')].map(b=>b.textContent)).toEqual(['Charters','Network activity']);
   await click(charter.document.terms.rules.name);expect(go).toHaveBeenCalledWith(charter.digest);
   await click('Network activity');
   await act(async()=>{const select=host.querySelector('select')!;select.value='Polls';select.dispatchEvent(new Event('change',{bubbles:true}));});
   expect(host.textContent).toContain(poll.document.terms.title);
   await act(async()=>root.render(<GovernanceDetail published={false} row={charter} rows={rows} actor={null} go={go} back={()=>{}} review={()=>{}} compose={()=>{}} download={()=>{}}/>));
   expect(host.textContent).toContain('Polls');
   await click(poll.document.terms.title);expect(go).toHaveBeenLastCalledWith(poll.digest);
   await click('People');expect(host.textContent).toContain('Voting members');
   await click('Charter rules');expect(host.textContent).toContain('Founding ratification');
 }finally{await act(async()=>root.unmount());}
});
it('shows the held currency artwork on Spotlight’s existing charter without a request',async()=>{
 const host=document.createElement('div'),root=createRoot(host),fetcher=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('Offline'));
 const existing:typeof charter={
  ...charter,digest:'6be22d1ac5253f8137725d0e003c5c469df27be7e36dd65bdb07b8b805d03897',
  document:{...charter.document,terms:{kind:'charter',rules:{
   ...charter.document.terms.rules,name:'Spotlight Community Charter',
   execution:{rule:'unanimous-evidence-closure-v1',custodian:charter.document.author,registerProofObjectId:'1'.repeat(64),registerGenesisHead:'2'.repeat(64),treasury:null,
    currency:{assetId:'c43488ba7629fd6c2343598325dcb0ccd9c0e0919ced9d4c554c8c1e3db43649',minimumPriceUsdCents:'3',allowSalesPause:true}},
  }}},
 };
 const logo='data:image/png;base64,YQ==';
 const next={...existing,digest:'3'.repeat(64),document:{...existing.document,terms:{...existing.document.terms,logo}}};
 const unbound={...existing,digest:'4'.repeat(64)};
 const records=[existing,next,unbound];
 try{
  await act(async()=>root.render(<GovernanceRegister rows={records} network={records} go={()=>{}} path={()=>'/vote/'}/>));
  const [spotlight,custom,other]=host.querySelectorAll('.gov-row-title');
  expect(spotlight.querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/webp;base64,/u);
  expect(custom.querySelector('img')?.getAttribute('src')).toBe(logo);
  expect(other.querySelector('img')).toBeNull();
  expect(existing.document.terms.logo).toBeUndefined();
  await act(async()=>root.render(<GovernanceDetail published row={existing} rows={records} actor={null} go={()=>{}} back={()=>{}} review={()=>{}} compose={()=>{}} download={()=>{}}/>));
  expect(host.querySelector('img[alt="Currency artwork"]')?.getAttribute('src')).toMatch(/^data:image\/webp;base64,/u);
  await act(async()=>[...host.querySelectorAll<HTMLButtonElement>('nav button')].find(button=>button.textContent==='Currency')!.click());
  const currency=host.querySelector<HTMLElement>('[aria-label="Currency details"]')!;
  expect(currency.querySelector('h3')?.textContent).toBe('Spotlight Credit');
  expect(currency.textContent).toContain('$0.03');
  expect(currency.textContent).toContain('0.001 SPT');
  expect(currency.querySelector('.currency-mark img')?.getAttribute('src')).toMatch(/^data:image\/webp;base64,/);
  expect(currency.querySelector('a')?.getAttribute('href')).toBe('/asset/'+encodeURIComponent(spotlightGovernance.listing)+'/');
  const pageLink=currency.querySelector<HTMLAnchorElement>('a')!;
  await act(async()=>{const click=new MouseEvent('click',{bubbles:true,cancelable:true});click.preventDefault();pageLink.dispatchEvent(click);});
  expect(retainedPublicCurrencyAsset(spotlightGovernance.assetId)?.title).toBe('Spotlight Credit');
  expect(currencyGovernancePath(spotlightGovernance.assetId)).toBe('/vote/charters/'+existing.digest+'/');
  const otherId='f'.repeat(64);
  expect(governanceCurrencyLocation(new URL(currencyGovernancePath(otherId),'https://bankeiz.com'))).toBe(otherId);
  expect(fetcher).not.toHaveBeenCalled();
 }finally{fetcher.mockRestore();await act(async()=>root.unmount());}
});

it('keeps an unsigned directory addition from another charter or a nonmember out of the closure manifest',()=>{
 const ballots=ofKind(rows,'ballot').filter(r=>r.document.terms.proposal===poll.digest);
 const ballot=ballots[0],late={...ballot,digest:'aa'.repeat(32),pulse:'999999999999999'};
 const foreign={...ballot,digest:'bb'.repeat(32),document:{...ballot.document,author:'not-a-member'}};
 const other={...ballot,digest:'cc'.repeat(32),document:{...ballot.document,terms:{...ballot.document.terms,charter:'dd'.repeat(32)}}};
 const expected=proposalEvidence(poll,rows);
 expect(expected).toContain(ballot.digest);
 expect(proposalEvidence(poll,[...rows,late,foreign,other])).toEqual(expected);
});

it('applies a signed currency decision in place when the final elector’s closure arrives',async()=>{
 const host=document.createElement('div'),root=createRoot(host),navigate=vi.spyOn(history,'pushState');
 const onApplied=vi.fn(),read=vi.fn(),before=location.href;
 const proposal={...poll,document:{...poll.document,terms:{...poll.document.terms,decision:'Policy' as const,
   currencyChange:{assetId:'a'.repeat(64),expectedHead:'b'.repeat(64),changes:{priceUsdCentsPerUnit:'75'}}}}};
 const members=charterElectorate(charter.document.terms.rules);
 const closures=members.map((author,index)=>({digest:String(index).padStart(64,'0'),pulse:'99999999',profileUid:null,
  document:{...charter.document,author,terms:{kind:'closure' as const,charter:charter.digest,proposal:proposal.digest,evidence:[]}}}));
 const asset={headSourceSha256:'c'.repeat(64)};
 const identity={currencyGovernance:vi.fn(),backedAssetPublication:async()=>({readPublicAsset:async()=>({asset})})} as unknown as OpenIdentity;
 applyCurrencyDecision.mockResolvedValue({status:'applied',assetId:proposal.document.terms.currencyChange.assetId,sourceSha256:asset.headSourceSha256});
 const render=(complete:boolean)=>act(async()=>root.render(<CurrencyDecisionApplication {...{proposal,charter,read,identity,onApplied}}
  rows={[...rows,...(complete?closures:closures.slice(1))]}/>));
 try{
  await render(false);
  expect(applyCurrencyDecision).not.toHaveBeenCalled();
  await render(true);
  expect(applyCurrencyDecision).toHaveBeenCalledTimes(1);
  expect(onApplied).toHaveBeenCalledWith(asset);
  expect(host.textContent).toContain('The currency change was applied.');
  expect(host.querySelectorAll('button')).toHaveLength(0);
  expect(location.href).toBe(before);
  expect(navigate).not.toHaveBeenCalled();
 }finally{navigate.mockRestore();await act(async()=>root.unmount());}
});
