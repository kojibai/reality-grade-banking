import './helpers/held-kai';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {openCanonicalIdentity} from '../src/receiz/native-identity';
const owner='00000000-0000-4000-8000-000000000001';
const p=vi.hoisted(()=>({load:vi.fn(),save:vi.fn(),network:vi.fn(),grant:vi.fn(),carried:null as unknown}));
const contact={id:'contact-1',linkedUserId:'peer',fullName:'Maya Chen',email:'maya@example.test',phone:'',createdAt:'2026-10-26T12:00:00Z',updatedAt:'2026-10-26T12:00:00Z',interactions:[]};
const event={id:'event-1',ownerUserId:owner,title:'Project review',kind:'appointment',source:'manual',startAt:'2026-10-30T14:00:00Z',endAt:'2026-10-30T14:30:00Z',location:'',note:'',attendees:[],metadata:{},createdAt:'2026-10-26T12:00:00Z',updatedAt:'2026-10-26T12:00:00Z'};
const range={start:'2026-10-01T00:00:00.000Z',end:'2026-11-01T00:00:00.000Z'};
const display=()=>({schema:'bankeiz.organizer-display.v1',accountUid:owner,contacts:[contact],contactsComplete:true,events:[event],ranges:[{...range,complete:true}],username:'maya'});
vi.mock('../src/receiz/identity-vault',async original=>({...await original<typeof import('../src/receiz/identity-vault')>(),loadWalletObservation:async()=>({wallet:{userId:owner}}),loadMarketPortfolioState:async()=>null,loadMessagingConsent:async()=>null,loadMessagingDisplay:async()=>null,loadOrganizerDisplay:p.load,saveOrganizerDisplay:p.save}));
vi.mock('../src/receiz/client',()=>({loadReceiz:async()=>({
 ...await import('@receiz/sdk'),
 verifyReceizArtifact:async()=>({status:'verified-artifact'}),
 createReceizArtifactAdmissionEngine:()=>async()=>({verdict:'canonical-identity'}),isSdkIssuedReceizArtifactAdmission:()=>true,
 readReceizIdentityPublicBinding:async()=>({keyId:'fixture-key',artifactSha256:'a'.repeat(64),identityOwnerReceizId:owner}),
 readReceizIdentityArtifact:async()=>({owner:{uid:owner,username:'maya'},issuedAt:'2026-10-13T00:00:00Z',keyId:'fixture-key',alg:'Ed25519',crypto:{publicKeyRawB64u:'synthetic-public'}}),
 projectReceizIdentityAccount:async()=>p.carried??({authority:'identity-only'}),
 receizKaiNow:()=>({pulse:100,uPulse:100000000}),createReceizClient:({accessToken}:{accessToken?:string}={})=>accessToken?{request:p.network}:{request:p.network,identity:{
  continueReceizId:async()=>({ok:true,session:{uid:owner,username:'maya'}}),
  signLoginProof:async()=>({signatureB64Url:'fixture-only'}),
  buildReceizIdContinueRequest:async()=>({keyId:'fixture-key',signatureB64Url:'fixture-only'}),
  exchangeProofAuthority:p.grant,
 }},
})}));
beforeEach(()=>{p.load.mockReset().mockResolvedValue(display());p.save.mockReset().mockResolvedValue(undefined);p.network.mockReset().mockImplementation(()=>{throw Error('UNEXPECTED_TRANSPORT');});p.grant.mockReset().mockImplementation(async ({applicationId,scopes})=>({applicationId,keyId:'fixture-key',artifactDigest:'a'.repeat(64),grantedScopes:scopes,accessToken:'fixture-only',expiresAtKai:1000}));p.carried=null;});
afterEach(()=>vi.unstubAllGlobals());
const open=()=>openCanonicalIdentity(new Uint8Array([1]),'','fixture.receiz',true);
it('paints saved Contacts and Calendar before either panel/service is opened and reads its local slot only once',async()=>{
 const identity=await open();
 try{
  expect(identity.knownOrganizerDisplay?.()).toMatchObject({accountUid:owner,contacts:[contact],events:[event]});
  expect(identity.knownOrganizer?.()).toBeNull();expect(p.load).toHaveBeenCalledTimes(1);
  const api=await identity.organizer!();expect(await api.contacts()).toEqual([contact]);expect(await api.events(range)).toEqual([event]);
  expect(identity.knownOrganizerDisplay?.()).toBe(api.known());expect(p.load).toHaveBeenCalledTimes(1);expect(p.network).not.toHaveBeenCalled();
 }finally{identity.dispose();}
});
it('keeps account entry independent of a pending optional local record read and reuses it when resolved',async()=>{
 let finish!:(value:unknown)=>void;const pending=new Promise<unknown>(resolve=>{finish=resolve;});p.load.mockReturnValue(pending);
 const identity=await open();
 try{
  expect(p.load).toHaveBeenCalledTimes(1);expect(identity.knownOrganizerDisplay?.()).toBeNull();
  finish(display());await pending;
  await vi.waitFor(()=>expect(identity.knownOrganizerDisplay?.()?.contacts).toEqual([contact]));
  const api=await identity.organizer!();expect(api.knownEvents(range)).toEqual([event]);expect(p.load).toHaveBeenCalledTimes(1);expect(p.network).not.toHaveBeenCalled();
 }finally{finish(null);identity.dispose();}
});
it('paints admitted carried domains while optional retained display is pending',async()=>{
 p.load.mockReturnValue(new Promise(()=>{}));p.carried={schema:'receiz.sdk.identity_account_projection.v1',keyId:'fixture-key',owner:{uid:owner},authority:'verified-identity-portable-state',portableStateVerified:true,verifiedState:{schema:'receiz.account.state.v3',account:{userId:owner},contactsProjection:{contacts:[contact]},calendar:{events:[event]}}};
 const identity=await open();
 try{expect(identity.knownOrganizerDisplay?.()).toMatchObject({contacts:[contact],events:[event]});expect(p.network).not.toHaveBeenCalled();}finally{identity.dispose();}
});
it('never exposes a foreign owner or replaces an unknown domain with fabricated empty records',async()=>{
 p.load.mockResolvedValue({...display(),accountUid:'other-account'});const identity=await open();
 expect(identity.knownOrganizerDisplay?.()).toBeNull();identity.dispose();expect(identity.knownOrganizerDisplay?.()).toBeNull();expect(p.network).not.toHaveBeenCalled();
});
it('keeps live organizer edits ahead of the earlier retained display',async()=>{
 const identity=await open();try{const api=await identity.organizer!();api.mergeSavedContacts(owner,[{...contact,id:'new-contact',fullName:'New contact'}]);expect(identity.knownOrganizerDisplay?.()?.contacts).toHaveLength(2);expect(identity.knownOrganizerDisplay?.()).toBe(api.known());}finally{identity.dispose();}
});

it('retains the exact contact saved by a Bankeiz-started campaign before Contacts is opened, and shows it offline after reopen',async()=>{
 p.load.mockResolvedValue(null);
 const saved={...contact,id:'saved-lead',fullName:'New lead',company:'Sample Studio',role:'Owner',location:'Amsterdam',notes:'Why this lead: Public portfolio\nSources: https://example.test'};
 const task={id:'bank-campaign',status:'running'},revision={...task,contactsSyncedAt:'2026-10-27T00:00:00Z',contactUpdates:[saved]};
 const relay=vi.fn(async (url:string,init:RequestInit)=>{
  expect(url).toBe('/api/bank/twin-workspace');
  const input=JSON.parse(String(init.body));expect(input.accountUid).toBe(owner);
  if(input.action==='task'){expect(input.prompt).toBe('Find studio owners and save them to Contacts');return Response.json({ok:true,task});}
  expect(input).toMatchObject({action:'work',view:'summary'});
  return Response.json({ok:true,tasks:[revision],campaigns:[]});
 });
 vi.stubGlobal('fetch',relay);
 const identity=await open();
 try{
  const twin=await identity.twinWorkspace!();expect(identity.knownOrganizer?.()).toBeNull();
  await twin.task('Find studio owners and save them to Contacts');
  await twin.inspectWork();
  expect(identity.knownOrganizerDisplay?.()).toMatchObject({accountUid:owner,contacts:[saved],contactsComplete:false});
  await vi.waitFor(()=>expect(p.save).toHaveBeenCalledOnce());
  p.load.mockResolvedValue(p.save.mock.calls[0][1]);
  expect(p.grant).toHaveBeenCalledOnce();expect(p.network).not.toHaveBeenCalled();expect(relay).toHaveBeenCalledTimes(2);
 }finally{identity.dispose();}
 const reopened=await open();
 try{
  expect(reopened.knownOrganizerDisplay?.()).toMatchObject({accountUid:owner,contacts:[saved],contactsComplete:false});
  expect(relay).toHaveBeenCalledTimes(2);expect(p.grant).toHaveBeenCalledOnce();
 }finally{reopened.dispose();}
});
