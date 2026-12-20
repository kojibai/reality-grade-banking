// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {LiveAssets} from '../src/features/assets/LiveAssets';
import type {OpenIdentity} from '../src/receiz/native-identity';
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
it('omits sports from Assets without touching the held collection or requesting additional data',async()=>{
 const listDeposits=vi.fn(),fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 const owner='899f2652-1fe5-45b7-a8af-1b4dfe1b794c',hash='a'.repeat(64),row={owner_user_id:owner,collectible_id:'rsc_0123456789abcdef',claim_hash:hash,sport:'baseball',card_json:{schema:'receiz.sports_arena.card_claim.v1',collectibleId:'rsc_0123456789abcdef',claimHash:hash,sport:'baseball',athlete:'A player',rarity:'gold'}};
 const identity={listDeposits,binding:{keyId:'key',identityOwnerReceizId:'identity-owner'},knownWallet:()=>null,localHistory:{schema:'receiz.sdk.identity_account_projection.v1',keyId:'key',owner:{uid:'identity-owner'},authority:'verified-identity-portable-state',portableStateVerified:true,portableStateStatus:'verified',domains:{sports:true,signalVault:true},verifiedState:{schema:'receiz.account.state.v3',account:{userId:owner},sports:{schema:'receiz.sports.account-portable.v1',vaultCards:[row]},signalVault:{schema:'receiz.signal-run.account-portable.v1',ownerUserId:owner,cards:[]}}}} as unknown as OpenIdentity;
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host),source={sources:[],busy:false,error:''};
 const render=(id:OpenIdentity)=>root.render(<LiveAssets identity={id} active revision={0} source={source} onOpen={()=>{}}/>);
 try{
  const before=JSON.stringify(identity.localHistory);
  await act(async()=>render(identity));expect(host.querySelector('.collection-entry')).toBeNull();
  expect(host.querySelector('[data-collection-catalog]')).toBeNull();
  expect(JSON.stringify(identity.localHistory)).toBe(before);
  const mixed=structuredClone(identity.localHistory) as NonNullable<OpenIdentity["localHistory"]>&{verifiedState:{signalVault:{cards:unknown[]}}};
  mixed.verifiedState.signalVault.cards.push({owner_user_id:owner,collectible_id:'src_0123456789abcdef',claim_hash:hash,claim_json:{schema:'receiz.signal_run.card.v1',collectibleId:'src_0123456789abcdef',claimHash:hash,title:'First light',cardKind:'character',rarity:'rare'}});
  await act(async()=>render({...identity,localHistory:mixed}));
  expect(host.querySelector('.collection-entry')?.textContent).toContain('Collectibles1');
  await act(async()=>host.querySelector<HTMLButtonElement>('.collection-entry')!.click());
  await vi.waitFor(()=>expect(host.querySelector('[data-collection-catalog]')).not.toBeNull());
  expect(host.textContent).toContain('Signal Run');expect(host.textContent).not.toContain('Sports');
  await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Go back"]')!.click());
  expect(listDeposits).not.toHaveBeenCalled();expect(fetcher).not.toHaveBeenCalled();
  await act(async()=>render({...identity,localHistory:{...identity.localHistory,portableStateVerified:false}}));
  expect(host.querySelector('.collection-entry')).toBeNull();
 }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
