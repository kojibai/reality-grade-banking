// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {it,vi,expect} from 'vitest';
import {TwinCreditsPanel} from '../src/features/messages/TwinCreditsPanel';
import type {OpenIdentity} from '../src/receiz/native-identity';
import type {TwinUpgradeInput} from '../src/receiz/twin-upgrade';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});

it('opens and selects locally, reads the visitor split once and locks only on Buy',async()=>{
  const host=document.createElement('div'),root=createRoot(host);
  const share={totalRemaining:'500',personal:'500',visitors:'100',purchased:'0',grantRemaining:'500',period:'period',expiresAt:'2099-01-01'};
  let release!:()=>void;
  const held=new Promise<void>(resolve=>{release=resolve;});
  const calls:TwinUpgradeInput[]=[];
  const identity={upgradeTwin:async(i:TwinUpgradeInput)=>{
    calls.push(i);
    if(i.action==='visitor-share'){await held;return {accountUid:'owner',twinAccess:true,share};}
    if(i.action!=='credits-quote')throw Error('unexpected purchase');
    return {accountUid:'owner',twinAccess:true,creditFunding:{quote:{
      schema:'receiz.usage.reserve-purchase.quote.v1',ownerUserId:'owner',clientOperationId:i.operationId,
      amountUsdCents:'5000',credits:'5000',expiresAt:'2099-01-01',bankContributionUsdCents:'5000',
      cardShortfallUsdCents:'0',minimumCardDepositUsdCents:'50',exactCardDepositAvailable:true,
    }}};
  }} as unknown as OpenIdentity;
  const render=()=>act(async()=>root.render(<TwinCreditsPanel account identity={identity} onBack={()=>{}}/>));
  const click=(name:string)=>act(async()=>{const button=[...host.querySelectorAll('button')].find(b=>b.textContent===name)!;expect(button.disabled).toBe(false);button.click();});
  vi.stubGlobal('fetch',vi.fn(()=>new Promise(()=>{})));
  try{
    await render();
    await click('$100');await click('$50');
    const details=host.querySelector('.bank-visitor-share') as HTMLDetailsElement;
    await act(async()=>{details.open=true;});
    expect(details.open).toBe(true);
    expect(host.textContent).not.toContain('Checking');
    expect(calls.map(x=>x.action)).toEqual(['visitor-share']);
    await click('Buy Neurons');
    expect(calls[1]).toMatchObject({action:'credits-quote',amountUsd:'50'});
    expect(host.textContent).toContain('Price locked');
    await act(async()=>{release();await held;});
    expect(details.textContent).toContain('500 for you');
    await act(async()=>{details.open=false;details.open=true;});
    await click('$10');
    expect(host.textContent).not.toContain('Price locked');
    expect(calls).toHaveLength(2);
  }finally{release();await act(async()=>root.unmount());vi.unstubAllGlobals();}
});
