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
  let accept!:()=>void;
  const pricing=new Promise<void>(resolve=>{accept=resolve;});
  const calls:TwinUpgradeInput[]=[];
  const identity={upgradeTwin:async(i:TwinUpgradeInput)=>{
    calls.push(i);
    if(i.action==='visitor-share'){await held;return {accountUid:'owner',twinAccess:true,share};}
    if(i.action!=='credits-quote')throw Error('unexpected purchase');
    await pricing;
    return {accountUid:'owner',twinAccess:true,creditFunding:{quote:{
      schema:'receiz.usage.reserve-purchase.quote.v1',ownerUserId:'owner',clientOperationId:i.operationId,
      amountUsdCents:'5000',credits:'6250',neuronPriceMicros:8000,neuronPulse:101,expiresAt:new Date(Date.now()+30000).toISOString(),bankContributionUsdCents:'5000',
      cardShortfallUsdCents:'0',minimumCardDepositUsdCents:'50',exactCardDepositAvailable:true,
    }}};
  }} as unknown as OpenIdentity;
  const onReceive=vi.fn();
  const render=()=>act(async()=>root.render(<TwinCreditsPanel account identity={identity} onReceive={onReceive} onBack={()=>{}}/>));
  const click=(name:string)=>act(async()=>{const button=[...host.querySelectorAll('button')].find(b=>b.textContent===name||b.textContent===name+b.querySelector('small')?.textContent)!;expect(button.disabled).toBe(false);button.click();});
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify([{pulse:100,price:10000,cost:'2000',units:'1',messages:1,attempts:1}]))));
  try{
    await render();
    const beforeReceive=calls.slice();
    await click('Receive');
    expect(onReceive).toHaveBeenCalledTimes(1);
    expect(host.textContent).not.toContain('Receive NEU');
    expect(calls).toEqual(beforeReceive);
    await click('$100');await click('$50');
    const details=host.querySelector('.bank-visitor-share') as HTMLDetailsElement;
    await act(async()=>{details.open=true;});
    expect(details.open).toBe(true);
    expect(host.textContent).not.toContain('Checking');
    expect(calls.map(x=>x.action)).toEqual(['visitor-share']);
    await click('Buy Neurons');
    expect(calls[1]).toMatchObject({action:'credits-quote',amountUsd:'50'});
    const preview=host.querySelector('.bank-neuron-order')!;
    expect(preview.textContent).toContain('About 5,000 Neurons');
    expect(preview.textContent).toContain('$50.00');
    expect(host.textContent).not.toContain('Price locked');
    const next=host.querySelector<HTMLButtonElement>('.primary-button')!;
    expect(next.disabled).toBe(true);next.click();
    expect(calls).toHaveLength(2);
    vi.useFakeTimers({toFake:['Date','setTimeout','clearTimeout']});
    await act(async()=>{accept();await pricing;});
    expect(host.textContent).toContain('Price locked');
    expect(host.textContent).toContain('Rate updated from $0.010000');
    expect(host.textContent).toContain('6,250 Neurons');
    await act(async()=>vi.advanceTimersByTimeAsync(30001).then(()=>{}));
    expect(host.textContent).toContain('Refresh price');
    expect(host.textContent).not.toContain('Price locked');
    vi.useRealTimers();
    await act(async()=>{release();await held;});
    expect(details.textContent).toContain('500 for you');
    await act(async()=>{details.open=false;details.open=true;});
    await click('$10');
    expect(host.textContent).not.toContain('Price locked');
    expect(calls).toHaveLength(2);
    // Even an otherwise valid quote must be for the selected amount.
    await click('Buy Neurons');
    expect(host.textContent).not.toContain('Price locked');
    expect(host.querySelector('[role=alert]')).toBeTruthy();
    expect(calls.map(x=>x.action)).toEqual(['visitor-share','credits-quote','credits-quote']);
  }finally{vi.useRealTimers();accept();release();await act(async()=>root.unmount());vi.unstubAllGlobals();}
});
