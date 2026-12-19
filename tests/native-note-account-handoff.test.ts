import './helpers/held-kai';
import { beforeEach, expect, it, vi } from 'vitest';
import * as sdk from '@receiz/sdk';
import { openCanonicalIdentity } from '../src/receiz/native-identity';
import { BANK_APPLICATION_ID, BANK_NATIVE_SCOPES } from '../src/receiz/config';
import { parseSharedWallet } from '../src/receiz/shared-wallet';
import { walletPointTime } from '../src/receiz/wallet-series';
import { historicalWalletUsdRate } from '../src/receiz/historical-wallet';
import {loadOfflineNoteState,loadPreparedNoteState,loadWalletSendState,loadReceivedNoteDepositState,saveReceivedNoteDepositState,saveOfflineNoteBlob,loadOfflineNoteBlob} from '../src/receiz/identity-vault';

// Boundary choreography only. Native funding/hardware are not qualified by
// this fixture. Portable-state signatures use the unmodified local v129 SDK.
const fixture = vi.hoisted(() => ({ keyFile: null as unknown, initial: null as unknown, ledger: null as unknown, kai: null as number | null, clock: null as (() => void) | null, cancel: vi.fn(), transfer: vi.fn(), deposit: vi.fn(), wallet: vi.fn(), create: vi.fn(), save: vi.fn(), pending: vi.fn(), connectedState:null as unknown,connectedRead:vi.fn(),connectedFormat:false,connectedEnabled:false,connectedCreate:vi.fn(),incoming:false,openIncoming:vi.fn(),verifyIncomingCredit:vi.fn(),request:vi.fn(),preparedEnabled:false, preparedWrite:null as null|((next:unknown,previous:unknown,proof?:unknown)=>Promise<void>),preparedSave:vi.fn(),receivingRequest:vi.fn(),prepareResources:vi.fn() }));
vi.mock('../src/receiz/config',async()=>({...await vi.importActual<typeof import('../src/receiz/config')>('../src/receiz/config'),get BANK_CONNECTED_NOTE_ISSUANCE_ENABLED(){return fixture.connectedEnabled;},get BANK_PREPARED_NOTE_CREDIT_ENABLED(){return fixture.preparedEnabled;}}));
vi.mock('../src/receiz/identity-vault', () => ({
  loadExecutionGuardStates:async(binding:Parameters<typeof loadWalletSendState>[0])=>({credits:null,certificates:null,checkout:null,payments:null,assets:null,sends:await loadWalletSendState(binding),market:null}),
  loadHostedCheckoutState:async()=>null,loadShareCertificateState:async()=>null,
  loadTwinCreditPurchaseState:async()=>null,saveTwinCreditPurchaseState:async()=>{throw Error('UNEXPECTED_CREDIT_WRITE');},
  loadConnectedNoteState:async()=>structuredClone(fixture.connectedState),saveConnectedNoteState:async(_binding:unknown,next:unknown,previous:unknown)=>{expect(previous).toEqual(fixture.connectedState);fixture.connectedState=structuredClone(next);},loadReceivedNoteDepositState:vi.fn().mockResolvedValue(null),saveReceivedNoteDepositState:vi.fn(),
  loadWalletObservation: async () => fixture.initial,
  saveWalletObservation: fixture.save,
  assertWalletSendCustody:async()=>{},
  loadBankOperation:async()=>null,loadNativePaymentState:async()=>null,loadMarketTradeState:async()=>null,loadNativeAssetState:async()=>null,
  loadWalletSendState:vi.fn().mockResolvedValue(null),
  loadPreparedNoteState:vi.fn(),savePreparedNoteState:fixture.preparedSave,
  loadOfflineNoteState: vi.fn(), saveOfflineNoteState: vi.fn(), saveOfflineNoteBlob: vi.fn(), loadOfflineNoteBlob: vi.fn(),
}));
vi.mock('../src/receiz/account-ledger', async original => {
  const actual = await original<typeof import('../src/receiz/account-ledger')>();
  return { ...actual, createLocalAccountLedger: (input: Parameters<typeof actual.createLocalAccountLedger>[0]) => {
    const ledger = actual.createLocalAccountLedger(input);
    return { ...ledger, restore: async (current?: import('../src/receiz/wallet-observation').WalletObservation | null) => fixture.ledger ?? ledger.restore(current) };
  } };
});
vi.mock('../src/receiz/connected-note-application',async()=>{const actual=await vi.importActual<typeof import('../src/receiz/connected-note-application')>('../src/receiz/connected-note-application');return{...actual,createConnectedNoteApplication:(ports:Parameters<typeof actual.createConnectedNoteApplication>[0])=>{const runtime=actual.createConnectedNoteApplication(ports);return{...runtime,create:async(...args:Parameters<typeof runtime.create>)=>{if(!fixture.connectedEnabled)return runtime.create(...args);const result=await fixture.connectedCreate(...args);ports.onIssued?.();return result;}};}};});
vi.mock('@receiz/sdk/offline', () => ({ createReceizOfflineSealer: () => ({ enroll: noteEnrollment }), createReceizIndexedDbSealStore: () => ({ load: async () => ({ privateKey: {} }) }) }));
const noteEnrollment=vi.hoisted(()=>vi.fn());
vi.mock('../src/receiz/offline-notes', () => ({
  bankNoteArtwork: vi.fn(), loadBankNoteRuntime: async () => ({ isBankConnectedNoteImage:async()=>fixture.connectedFormat,isBankConnectedNoteSource:async()=>fixture.connectedFormat,readBankConnectedNoteImage:fixture.connectedRead,readBankConnectedNoteSource:fixture.connectedRead,isBankNoteAccountDeposit:()=>fixture.incoming,openBankNoteAccountDeposit:fixture.openIncoming,prepareBankNoteAccountDepositSubmission:async(bytes:Uint8Array)=>({terminalArtifactBytes:new TextDecoder().decode(bytes)}),verifyBankNoteAccountDepositCredit:fixture.verifyIncomingCredit,createBankNoteAccountReceivingRequest:fixture.receivingRequest,createBankNativeNoteSealer: async () => vi.fn(), createBankPreparedBrowserRuntime:(ports:{write:typeof fixture.preparedWrite})=>{fixture.preparedWrite=ports.write;return{savedNotes:async()=>[],receivingRequest:fixture.receivingRequest,prepareResources:fixture.prepareResources,pending:async()=>null,hasPreparedFunding:async()=>true,createNote:async()=>{const result=await fixture.create();await fixture.preparedWrite!({journal:{head:'fixture'}},null,result.successorAccountProof);return result;}};},createBankOfflineNotesRuntime: () => ({ pending: fixture.pending, createNote: fixture.create, cancelUnfunded: fixture.cancel, transferNote: fixture.transfer, depositNote: fixture.deposit, receivingRequest: fixture.receivingRequest }) }),
}));
vi.mock('../src/receiz/client', async () => {
  const actual = await vi.importActual<typeof import('@receiz/sdk')>('@receiz/sdk');
  return { loadReceiz: async () => ({ ...actual,
    receizKaiNow: () => { fixture.clock?.(); return fixture.kai === null ? actual.receizKaiNow() : { pulse: Math.floor(fixture.kai / 1_000_000), uPulse: fixture.kai }; },
    verifyReceizArtifact: async () => ({ status: 'verified-artifact' }), createReceizArtifactAdmissionEngine: () => async () => ({ verdict: 'canonical-identity' }), isSdkIssuedReceizArtifactAdmission: () => true,
    readReceizIdentityPublicBinding: async () => ({ keyId: (fixture.keyFile as sdk.ReceizKeyFile).keyId, artifactSha256: 'a'.repeat(64) }),
    readReceizIdentityArtifact: async () => fixture.keyFile,
    projectReceizIdentityAccount: actual.projectReceizIdentityAccount,
    createReceizClient: (options: { accessToken?: string }) => options.accessToken ? { request:fixture.request,auth: { grantedScopes: async () => [...BANK_NATIVE_SCOPES] }, connect: { wallet: fixture.wallet } } : { identity: {
      continueReceizId: async () => ({ ok: true, session: { uid: 'connected-account' } }),
      signLoginProof: async () => ({}), exchangeProofAuthority: async () => ({ applicationId: BANK_APPLICATION_ID, keyId: (fixture.keyFile as sdk.ReceizKeyFile).keyId, artifactDigest: 'a'.repeat(64), grantedScopes: [...BANK_NATIVE_SCOPES], accessToken: 'local-fixture', expiresAtKai: Number.MAX_SAFE_INTEGER }),
    } },
  }) };
});
function wallet(cents: string) { return { userId: 'connected-account', balanceUsd: `${BigInt(cents) / 100n}.${(BigInt(cents) % 100n).toString().padStart(2, '0')}`, balancePhiMicro: cents, valueStates: { settledBalanceUsdCents: cents, ecosystemBalanceUsdCents: '0' }, sync: {}, rollup: {} }; }
beforeEach(async () => {
  vi.mocked(loadReceivedNoteDepositState).mockReset().mockResolvedValue(null);
  fixture.connectedState=null;fixture.connectedFormat=false;fixture.connectedRead.mockReset();fixture.connectedEnabled=false;fixture.connectedCreate.mockReset().mockResolvedValue({noteId:'connected-note',rail:'reserve',amountUsdCents:'100',image:new Uint8Array([1])});fixture.incoming=false;fixture.openIncoming.mockReset();fixture.verifyIncomingCredit.mockReset();fixture.request.mockReset();
  noteEnrollment.mockReset().mockResolvedValue(undefined);
  vi.mocked(loadWalletSendState).mockReset().mockResolvedValue(null);
  vi.mocked(loadOfflineNoteState).mockReset();vi.mocked(loadPreparedNoteState).mockReset();
  fixture.ledger=null;fixture.clock=null;fixture.cancel.mockReset();fixture.transfer.mockReset();fixture.deposit.mockReset();fixture.kai=null;fixture.preparedEnabled=false;fixture.preparedSave.mockReset().mockResolvedValue(undefined);fixture.preparedWrite=null;fixture.prepareResources.mockReset().mockResolvedValue(undefined);fixture.receivingRequest.mockReset();
  vi.restoreAllMocks(); fixture.wallet.mockReset(); fixture.create.mockReset(); fixture.save.mockReset().mockResolvedValue(undefined); fixture.pending.mockReset().mockResolvedValue(null);
  fixture.keyFile = (await sdk.createReceizIdIdentity({ passphrase: 'local-test-passphrase' })).keyFile;
  fixture.initial = { wallet: parseSharedWallet({ ok: true, wallet: wallet('600') }, 'connected-account'), observedAt: '2026-10-17T11:00:00.000Z' };
  fixture.wallet.mockResolvedValue({ ok: true, wallet: wallet('600') });
  const proof = await sdk.appendReceizIdentityPortableState({ keyFile: fixture.keyFile as sdk.ReceizKeyFile, passphrase: 'local-test-passphrase', snapshot: { account: { userId: 'connected-account' }, wallet: { routeSummary: wallet('500') } }, exportedAt: '2026-10-17T12:00:00.000Z' });
  fixture.create.mockResolvedValue({ noteId: 'fixture-note', rail: 'reserve', amountUsdCents: '100', image: new Uint8Array([1]), successorAccountProof: proof });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([1]))));
  vi.stubGlobal('navigator', { locks: { request: async (_name: string, _options: unknown, action: () => Promise<unknown>) => action() } });
  vi.stubGlobal('location', { origin: 'https://bankeiz.com' });
});
it('opening Notes reads local inventory without signer enrollment or wallet transport',async()=>{
 noteEnrollment.mockRejectedValue(new DOMException('operation failed','OperationError'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();expect(await notes.savedNotes()).toEqual([]);expect(await notes.pending()).toBeNull();expect(await identity.offlineNotes!()).toBe(notes);expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();expect(fixture.preparedSave).not.toHaveBeenCalled();}
 finally{identity.dispose();vi.unstubAllGlobals();}
});
it('refuses unreadable financial state before signer setup and never resets it',async()=>{
 const failure=new DOMException('operation failed','OperationError');vi.mocked(loadOfflineNoteState).mockRejectedValue(failure);
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();await expect(notes.savedNotes()).rejects.toBe(failure);await expect(notes.create('100')).rejects.toBe(failure);expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();expect(fixture.preparedSave).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});
it('rechecks a prepared attempt retained during signer setup before the locked legacy allocation',async()=>{
 noteEnrollment.mockImplementationOnce(async()=>{vi.mocked(loadPreparedNoteState).mockResolvedValue({schema:'receiz.bank.prepared-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{noteId:'competing',rail:'settlement',amountUsdCents:'200'},notes:{},journal:null,slots:{},components:{},stages:{},proofs:{}});});
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();await expect(notes.create('100')).rejects.toThrow('BANK_NOTE_PREPARED_RECOVERY_REQUIRED');expect(fixture.create).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();expect(await notes.pending()).toMatchObject({noteId:'competing',rail:'settlement',amountUsdCents:'200'});}finally{identity.dispose();vi.unstubAllGlobals();}
});
it('hands off the completed successor to the balance/chart without a second wallet request', async () => {
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const notes = await identity.offlineNotes!();
    const result = await notes.create('100');
    expect(result.accountUpdateWarning).toBeUndefined();
    expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('500');
    expect(identity.knownWallet()?.history?.at(-1)?.reserveUsdCents).toBe('500');
    expect(fixture.wallet).toHaveBeenCalledTimes(1);
    expect(fixture.save).toHaveBeenCalledOnce();
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('keeps the signed successor and prior chart together if the live reader disappears after issuance',async()=>{
  completeNativeSource();
  const proof=await sdk.appendReceizIdentityPortableState({
    keyFile:fixture.keyFile as sdk.ReceizKeyFile,passphrase:'local-test-passphrase',
    snapshot:{account:{userId:'connected-account'},wallet:{routeSummary:{...wallet('500'),rollup:{lastEntryKaiPulse:'2',lastEntryKaiUpulse:'2000001'}}}},
    exportedAt:'2026-10-17T11:00:00.000Z',
  });
  const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
  try {
    const before=identity.knownWallet()!.history!,missing=vi.fn(()=>{throw Error('KAI_RECONNECT_REQUIRED');});
    fixture.create.mockImplementationOnce(async()=>{
      fixture.clock=missing;
      return {noteId:'fixture-note',rail:'reserve',amountUsdCents:'100',image:new Uint8Array([1]),successorAccountProof:proof};
    });
    const result=await (await identity.offlineNotes!()).create('100');
    expect(result.accountUpdateWarning).toBeUndefined();
    const current=identity.knownWallet()!;
    expect(current.history!.slice(0,-1)).toEqual(before);
    expect(current.history!.at(-1)).toMatchObject({kaiUPulse:'2000001',reserveUsdCents:'500'});
    expect(current.wallet.totalUsdCents).toBe('500');
    expect(missing).toHaveBeenCalledOnce();
    expect(fixture.create).toHaveBeenCalledOnce();expect(fixture.wallet).toHaveBeenCalledOnce();expect(fixture.save).toHaveBeenCalledOnce();
  } finally {identity.dispose();vi.unstubAllGlobals();}
});
it('does not let an earlier delayed wallet read replace the completed note result', async () => {
  let finish!: (value: unknown) => void;
  fixture.wallet.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const notes = await identity.offlineNotes!();
    const earlier = identity.readWallet();
    await vi.waitFor(() => expect(fixture.wallet).toHaveBeenCalledOnce());
    await notes.create('100');
    finish({ ok: true, wallet: wallet('600') });
    expect((await earlier).totalUsdCents).toBe('500');
    expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('500');
    expect(fixture.save).toHaveBeenCalledOnce();
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('keeps the completed note savable if only the display-cache write fails', async () => {
  fixture.save.mockRejectedValue(new Error('fixture cache failure'));
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const result = await (await identity.offlineNotes!()).create('100');
    expect(result.image).toEqual(new Uint8Array([1]));
    expect(result.accountUpdateWarning).toContain('note is saved');
    expect(fixture.create).toHaveBeenCalledOnce();
    expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('500');
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('preserves a newer wallet when an old retained note attempt completes', async () => {
  fixture.pending.mockResolvedValue({ noteId: 'fixture-note', amountUsdCents: '100', rail: 'reserve' });
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const result = await (await identity.offlineNotes!()).create('100');
    expect(result.image).toEqual(new Uint8Array([1]));
    expect(result.accountUpdateWarning).toContain('note is saved');
    expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('600');
    expect(fixture.save).toHaveBeenCalledOnce(); expect(identity.knownWallet()?.quoteHold).toBeDefined(); expect(fixture.wallet).not.toHaveBeenCalled();
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('preserves an account observation that changed while issuance was running', async () => {
  const completed = await fixture.create(); fixture.create.mockReset();
  let finish!: (value: unknown) => void; fixture.create.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const notes = await identity.offlineNotes!(), creating = notes.create('100');
    await vi.waitFor(() => expect(fixture.create).toHaveBeenCalledOnce());
    fixture.wallet.mockResolvedValue({ ok: true, wallet: wallet('650') });
    await identity.readWallet(); const newer = identity.knownWallet(); finish(completed);
    const result = await creating;
    expect(result.accountUpdateWarning).toContain('note is saved');
    expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('650'); expect(identity.knownWallet()).toBe(newer);
    expect(fixture.save).toHaveBeenCalledTimes(1);
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
function completeNativeSource() {
  const source = { ...wallet('600'), sync: { projectionComplete: true }, rollup: { lastEntryKaiPulse: '2', lastEntryKaiUpulse: '2000000' } };
  fixture.initial = {
    walletScope: 'native-full', wallet: parseSharedWallet({ ok: true, wallet: source }, 'connected-account'), observedAt: walletPointTime('2000000'),
    history: [
      { userId: 'connected-account', at: walletPointTime('1000000'), kaiUPulse: '1000000', totalUsdCents: '0', reserveUsdCents: '0', settlementUsdCents: '0' },
      { userId: 'connected-account', at: walletPointTime('2000000'), kaiUPulse: '2000000', totalUsdCents: '600', reserveUsdCents: '600', settlementUsdCents: '0' },
    ],
    historyBasis: { schema: 'bank.account-history-display.v1', startKaiUPulse: '1000000', endKaiUPulse: '2000000', settlementPhiMicro: '0', balancePhiMicro: '600', reserveUsdCents: '600' },
  };
  fixture.wallet.mockResolvedValue({ ok: true, wallet: source }); fixture.kai = 2_000_000;
}
function completeSettlementSource() {
  completeNativeSource();
  const initial = fixture.initial as import('../src/receiz/wallet-observation').WalletObservation;
  const raw = { ...wallet('10148'), balancePhiMicro: '3000000', valueStates: { settledBalanceUsdCents: '100', ecosystemBalanceUsdCents: '10048' }, sync: { projectionComplete: true }, rollup: { lastEntryKaiPulse: '2', lastEntryKaiUpulse: '2000000' } };
  initial.wallet = parseSharedWallet({ ok: true, wallet: raw }, 'connected-account');
  initial.history![1] = { ...initial.history![1], totalUsdCents: '10148', reserveUsdCents: '100', settlementUsdCents: '10048' };
  Object.assign(initial.historyBasis!, { settlementPhiMicro: '2000000', balancePhiMicro: '3000000', reserveUsdCents: '100' });
  const settlement = sdk.quoteReceizDisplayUsdV122('2000000', historicalWalletUsdRate('11000000'));
  const total = (BigInt(settlement) + 100n).toString();
  return { ...raw, balanceUsd: `${BigInt(total) / 100n}.${(BigInt(total) % 100n).toString().padStart(2, '0')}`, valueStates: { ...raw.valueStates, ecosystemBalanceUsdCents: settlement } };
}
it('adopts a completed successor after a newer protected quote confirms the same locally repriced financial source', async () => {
  const current = completeSettlementSource();
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    fixture.kai = 10_000_000;
    const repriced = await identity.refreshLocalValuation!();
    expect(repriced?.wallet.settlementUsdCents).not.toBe(current.valueStates.ecosystemBalanceUsdCents);
    fixture.wallet.mockResolvedValue({ ok: true, wallet: current }); fixture.kai = 11_000_000;
    const result = await (await identity.offlineNotes!()).create('100');
    expect(result.accountUpdateWarning).toBeUndefined();
    expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('500');
    expect(identity.knownWallet()?.historyBasis).toBeUndefined();
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it.each(['uid', 'gross units', 'reserve', 'head', 'pulse', 'projection', 'portfolio', 'pnl', 'withdrawable', 'unmarked cache', 'cash-only scope', 'legacy basis', 'missing units'] as const)('keeps the display guard when a locally repriced source differs in %s', async mismatch => {
  const current = completeSettlementSource();
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    fixture.kai = 10_000_000; await identity.refreshLocalValuation!();
    const baseline = identity.knownWallet()!;
    if (mismatch === 'uid') current.userId = 'foreign-account';
    if (mismatch === 'gross units') current.balancePhiMicro = '3000001';
    if (mismatch === 'reserve') { current.valueStates.settledBalanceUsdCents = '101'; const cents = BigInt(current.valueStates.ecosystemBalanceUsdCents) + 101n; current.balanceUsd = `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`; }
    if (mismatch === 'head') current.rollup.lastEntryKaiUpulse = '3000000';
    if (mismatch === 'pulse') current.rollup.lastEntryKaiPulse = '3';
    if (mismatch === 'projection') current.sync.projectionComplete = false;
    if (mismatch === 'portfolio') Object.assign(current.valueStates, { livePortfolioValueUsdCents: '1' });
    if (mismatch === 'pnl') Object.assign(current.valueStates, { unrealizedPnlUsdCents: '1' });
    if (mismatch === 'withdrawable') Object.assign(current.valueStates, { withdrawableNowUsdCents: '1' });
    if (mismatch === 'unmarked cache') delete baseline.walletScope;
    if (mismatch === 'cash-only scope') baseline.walletScope = 'native-cash-only';
    if (mismatch === 'legacy basis') baseline.historyBasis!.kind = 'legacy-wallet-observations';
    if (mismatch === 'missing units') delete baseline.historyBasis!.settlementPhiMicro;
    fixture.wallet.mockResolvedValue({ ok: true, wallet: current });
    const creating = (await identity.offlineNotes!()).create('100');
    if (mismatch === 'uid') await expect(creating).rejects.toThrow('does not belong');
    else { expect((await creating).accountUpdateWarning).toContain('note is saved'); expect(identity.knownWallet()?.wallet).toEqual(baseline.wallet); expect(identity.knownWallet()?.historyBasis).toBeUndefined(); expect(identity.knownWallet()?.walletScope).toBeUndefined(); }
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('drops old quote eligibility after a saved note successor cannot be projected without changing held display amounts', async () => {
  const current = completeSettlementSource();
  const completed = await fixture.create(); fixture.create.mockResolvedValue({ ...completed, successorAccountProof: { invalid: true } });
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    fixture.kai = 10_000_000; await identity.refreshLocalValuation!(); const baseline = identity.knownWallet()!;
    fixture.wallet.mockResolvedValue({ ok: true, wallet: current });
    const result = await (await identity.offlineNotes!()).create('100');
    expect(result.image).toEqual(new Uint8Array([1])); expect(result.accountUpdateWarning).toContain('note is saved');
    expect(identity.knownWallet()?.wallet).toEqual(baseline.wallet);
    expect(identity.knownWallet()?.historyBasis).toBeUndefined(); expect(identity.knownWallet()?.walletScope).toBeUndefined();
    fixture.kai = 12_000_000; expect(await identity.refreshLocalValuation!()).toBeNull();
    expect(fixture.save).toHaveBeenCalledTimes(2);
    expect(fixture.save.mock.calls.at(-1)?.[6]).toBeUndefined(); expect(fixture.save.mock.calls.at(-1)?.[7]).toBeUndefined();
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it.each(['same financial head', 'newer financial head'] as const)('keeps a delayed %s read while dropping only stale quote eligibility after saved issuance', async head => {
  const current = completeSettlementSource(), completed = await fixture.create(); fixture.create.mockReset();
  let finishCreate!: (value: unknown) => void; fixture.create.mockReturnValue(new Promise(resolve => { finishCreate = resolve; }));
  let finishRead!: (value: unknown) => void; fixture.wallet.mockImplementationOnce(() => new Promise(resolve => { finishRead = resolve; })).mockResolvedValue({ ok: true, wallet: current });
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    fixture.kai = 10_000_000; await identity.refreshLocalValuation!();
    const notes = await identity.offlineNotes!(), earlier = identity.readWallet();
    await vi.waitFor(() => expect(fixture.wallet).toHaveBeenCalledOnce());
    const creating = notes.create('100'); await vi.waitFor(() => expect(fixture.create).toHaveBeenCalledOnce());
    fixture.kai = 11_000_000;
    const read = head === 'same financial head' ? current : { ...current, rollup: { lastEntryKaiPulse: '3', lastEntryKaiUpulse: '3000000' } };
    finishRead({ ok: true, wallet: read }); await earlier; const observed = identity.knownWallet()!;
    if (head === 'same financial head') expect(observed.walletScope).toBe('native-full');
    finishCreate(completed); const result = await creating;
    expect(result.accountUpdateWarning).toContain('note is saved');
    expect(identity.knownWallet()?.wallet).toEqual(observed.wallet);
    expect(identity.knownWallet()?.source).toBe(observed.source); expect(identity.knownWallet()?.localHeadDigest).toBe(observed.localHeadDigest);
    expect(identity.knownWallet()?.historyBasis).toBeUndefined(); expect(identity.knownWallet()?.walletScope).toBeUndefined();
    if (head === 'newer financial head') expect(identity.knownWallet()).toBe(observed);
    fixture.kai = 12_000_000; expect(await identity.refreshLocalValuation!()).toBeNull();
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('keeps saved-note quote invalidation through cache restore and old complete ledger enrichment', async () => {
  const current = completeSettlementSource(), completed = await fixture.create();
  fixture.create.mockResolvedValue({ ...completed, successorAccountProof: { invalid: true } });
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  let reopened: Awaited<ReturnType<typeof openCanonicalIdentity>> | undefined;
  try {
    fixture.kai = 10_000_000; await identity.refreshLocalValuation!(); const oldLedger = structuredClone(identity.knownWallet()!);
    fixture.wallet.mockResolvedValue({ ok: true, wallet: current });
    expect((await (await identity.offlineNotes!()).create('100')).accountUpdateWarning).toContain('note is saved');
    const saved = fixture.save.mock.calls.at(-1)!;
    expect(saved[8]).toMatchObject({ schema: 'bank.wallet-quote-hold.v1', userId: 'connected-account', balancePhiMicro: '3000000', reserveUsdCents: '100', kaiUpulse: '2000000', pulse: '2' });
    fixture.initial = { wallet: saved[1], observedAt: saved[2], history: saved[3], source: saved[4], localHeadDigest: saved[5], historyBasis: saved[6], walletScope: saved[7], quoteHold: saved[8] };
    fixture.ledger = { observation: oldLedger, proof: { sourceDigest: 'old-retained-source' } }; identity.dispose();
    reopened = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
    await reopened.prepareAccountView();
    // The real merge can restore old full coverage, but not quote eligibility.
    expect(reopened.knownWallet()?.historyBasis).toBeDefined(); expect(reopened.knownWallet()?.walletScope).toBe('native-full');
    fixture.kai = 12_000_000; const before = reopened.knownWallet();
    expect(await reopened.refreshLocalValuation!()).toBeNull(); expect(reopened.knownWallet()).toBe(before);
    fixture.wallet.mockResolvedValue({ ok: true, wallet: { ...current, rollup: { lastEntryKaiPulse: '3', lastEntryKaiUpulse: '3000000' } } });
    expect((await reopened.readWallet()).kaiUpulse).toBe('3000000');
  } finally { identity.dispose(); reopened?.dispose(); vi.unstubAllGlobals(); }
});
it('suspends a local quote tick until the verified note successor is adopted and remains refreshable', async () => {
  completeNativeSource();
  const completed = await fixture.create(); fixture.create.mockReset();
  let finish!: (value: unknown) => void; fixture.create.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const notes = await identity.offlineNotes!(), creating = notes.create('100');
    await vi.waitFor(() => expect(fixture.create).toHaveBeenCalledOnce());
    const baseline = identity.knownWallet(); fixture.kai = 10_000_000;
    expect(await identity.refreshLocalValuation!()).toBeNull();
    expect(identity.knownWallet()).toBe(baseline);
    finish(completed);
    expect((await creating).accountUpdateWarning).toBeUndefined();
    expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('500');
    expect(identity.knownWallet()?.source).toBeUndefined();
    expect(identity.knownWallet()?.historyBasis).toBeUndefined();
    expect(identity.knownWallet()?.history?.at(-1)?.reserveUsdCents).toBe('500');
    expect(await identity.refreshLocalValuation!()).toBeNull();
    expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('500');
    fixture.wallet.mockResolvedValue({ ok: true, wallet: wallet('650') });
    expect((await identity.readWallet()).totalUsdCents).toBe('650');
    expect(fixture.wallet).toHaveBeenCalledTimes(2);
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('cannot publish a delayed successor or quote after the identity is disposed during issuance', async () => {
  completeNativeSource(); const completed = await fixture.create(); fixture.create.mockReset();
  let finish!: (value: unknown) => void; fixture.create.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const creating = (await identity.offlineNotes!()).create('100');
    await vi.waitFor(() => expect(fixture.create).toHaveBeenCalledOnce()); const baseline = identity.knownWallet();
    fixture.kai = 10_000_000; expect(await identity.refreshLocalValuation!()).toBeNull();
    identity.dispose(); finish(completed);
    await expect(creating).rejects.toThrow('identity was closed');
    expect(identity.knownWallet()).toBe(baseline); expect(await identity.refreshLocalValuation!()).toBeNull(); expect(fixture.save).not.toHaveBeenCalled();
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('resumes supported quote updates after a native note operation fails', async () => {
  completeNativeSource(); fixture.create.mockRejectedValue(Error('NATIVE_SOURCE_UNAVAILABLE'));
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    await expect((await identity.offlineNotes!()).create('100')).rejects.toThrow('NATIVE_SOURCE_UNAVAILABLE');
    fixture.kai = 10_000_000;
    const next = await identity.refreshLocalValuation!();
    expect(next?.historyBasis?.endKaiUPulse).toBe('10000000'); expect(identity.knownWallet()).toBe(next);
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('discards a quote begun before a native operation even when the operation has already failed', async () => {
  completeNativeSource(); fixture.cancel.mockImplementation(() => { throw Error('CANCEL_SOURCE_UNAVAILABLE'); });
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const notes = await identity.offlineNotes!(), baseline = identity.knownWallet();
    let cancellation!: Promise<unknown>;
    fixture.kai = 10_000_000;
    // Begin and end a failed operation after the quote captured its baseline
    // but before the async valuation module returns. Its old epoch must fail.
    fixture.clock = () => { fixture.clock = null; cancellation = notes.cancelUnfunded().catch(cause => cause); };
    expect(await identity.refreshLocalValuation!()).toBeNull();
    expect(await cancellation).toMatchObject({ message: 'CANCEL_SOURCE_UNAVAILABLE' });
    expect(identity.knownWallet()).toBe(baseline);
    expect((await identity.refreshLocalValuation!())?.historyBasis?.endKaiUPulse).toBe('10000000');
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it.each(['transfer', 'deposit', 'prepared create'] as const)('suspends quote publication through %s and its retained write', async operation => {
  completeNativeSource(); fixture.preparedEnabled = operation === 'prepared create';
  const completed = await fixture.create(); fixture.create.mockReset();
  let finish!: (value: unknown) => void;
  const pending = new Promise(resolve => { finish = resolve; });
  if (operation === 'transfer') fixture.transfer.mockReturnValue(pending);
  else if (operation === 'deposit') fixture.deposit.mockReturnValue(pending);
  else fixture.create.mockReturnValue(pending);
  const identity = await openCanonicalIdentity(new Uint8Array([1]), 'local-test-passphrase', 'fixture.receiz', true);
  try {
    const notes = await identity.offlineNotes!();
    const running = operation === 'transfer' ? notes.transfer('fixture-note') : operation === 'deposit' ? notes.deposit(new Uint8Array([1])) : notes.create('100');
    const called = operation === 'transfer' ? fixture.transfer : operation === 'deposit' ? fixture.deposit : fixture.create;
    await vi.waitFor(() => expect(called).toHaveBeenCalledOnce());
    const before = identity.knownWallet(); fixture.kai = 10_000_000;
    expect(await identity.refreshLocalValuation!()).toBeNull(); expect(identity.knownWallet()).toBe(before);
    finish(completed); await running;
    if (operation === 'prepared create') {
      expect(identity.knownWallet()).toMatchObject({ source: 'local-note-head', wallet: { totalUsdCents: '500' } });
      expect(await identity.refreshLocalValuation!()).toBeNull();
    }
  } finally { identity.dispose(); vi.unstubAllGlobals(); }
});
it('retains a restored local head through refresh without opening an online wallet', async () => {
  fixture.initial = {...fixture.initial as object,source:'local-note-head',localHeadDigest:'b'.repeat(64)};
  fixture.wallet.mockRejectedValue(Error('NETWORK_DISABLED'));
  const identity = await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
  try {expect((await identity.readWallet()).totalUsdCents).toBe('600');expect(fixture.wallet).not.toHaveBeenCalled();expect(identity.knownWallet()?.source).toBe('local-note-head');}
  finally {identity.dispose();vi.unstubAllGlobals();}
});

it('adopts the prepared local account head atomically for balance and chart without a wallet or resource fetch',async()=>{
 fixture.preparedEnabled=true;
 vi.stubGlobal('caches',{match:async()=>new Response(new Uint8Array([1]))});
 const network=vi.fn(async()=>{throw Error('NETWORK_DISABLED');});vi.stubGlobal('fetch',network);
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{await (await identity.offlineNotes!()).create('100');expect(identity.knownWallet()?.source).toBe('local-note-head');expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('500');expect(identity.knownWallet()?.history?.at(-1)?.reserveUsdCents).toBe('500');expect((await identity.readWallet()).totalUsdCents).toBe('500');expect(fixture.prepareResources).toHaveBeenCalledWith({notes:1,receivers:0});expect(fixture.preparedSave).toHaveBeenCalledOnce();expect(fixture.preparedSave.mock.calls[0][3]).toMatchObject({source:'local-note-head',wallet:{totalUsdCents:'500'}});expect(fixture.wallet).not.toHaveBeenCalled();expect(network).not.toHaveBeenCalled();}
 finally{identity.dispose();vi.unstubAllGlobals();}
});

it('creates the account destination offline without custody preparation or replenishing note slots',async()=>{
 fixture.preparedEnabled=true;fixture.receivingRequest.mockResolvedValue(new Uint8Array([1,2]));fixture.prepareResources.mockRejectedValue(Error('NETWORK_DISABLED'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{expect(await(await identity.offlineNotes!()).receivingRequest()).toEqual(new Uint8Array([1,2]));expect(fixture.prepareResources).not.toHaveBeenCalled();expect(fixture.receivingRequest).toHaveBeenCalledWith({identity:fixture.keyFile,passphrase:'local-test-passphrase',accountUserId:'connected-account'});expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();}
 finally{identity.dispose();vi.unstubAllGlobals();}
});

it('refuses a new Note before signing while a Wallet Send outcome is unresolved',async()=>{
 vi.mocked(loadWalletSendState).mockResolvedValue({schema:'bank.wallet-sends.v1',authority:'wallet-observation',current:{status:'unknown'},history:[]});
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();await expect(notes.create('100')).rejects.toThrow('BANK_EXECUTION_PENDING');expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});
function namedDeviceLocks(){
 const tails=new Map<string,Promise<unknown>>();
 vi.stubGlobal('navigator',{locks:{request:(name:string,_options:unknown,run:()=>Promise<unknown>)=>{const task=(tails.get(name)??Promise.resolve()).catch(()=>{}).then(run);tails.set(name,task);return task;}}});
}
it('a fresh Note waits for the Wallet critical section, then refuses its unresolved original before enrollment',async()=>{
 namedDeviceLocks();let release!:(v:unknown)=>void;
 vi.mocked(loadWalletSendState).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{
  const wallet=await identity.walletSend!();const sending=wallet.prepare({recipient:'receiver',amountUsdCents:'100'}).catch(error=>error);
  await vi.waitFor(()=>expect(loadWalletSendState).toHaveBeenCalledTimes(1));
  const notes=await identity.offlineNotes!(),creating=notes.create('100').catch(error=>error);
  await Promise.resolve();expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();
  const unknown={schema:'bank.wallet-sends.v1',authority:'wallet-observation',current:{status:'unknown'},history:[]};
  vi.mocked(loadWalletSendState).mockResolvedValue(unknown);release(unknown);
  expect((await sending).message).toBe('BANK_EXECUTION_PENDING');expect((await creating).message).toBe('BANK_EXECUTION_PENDING');expect(noteEnrollment).not.toHaveBeenCalled();
 }finally{identity.dispose();vi.unstubAllGlobals();}
});
it('Wallet waits for an active Note allocation and rechecks its saved pending custody',async()=>{
 namedDeviceLocks();let release!:(v:unknown)=>void;const finished=await fixture.create();fixture.create.mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{
  const notes=await identity.offlineNotes!(),creating=notes.create('100');await vi.waitFor(()=>expect(fixture.create).toHaveBeenCalledTimes(2));
  vi.mocked(loadOfflineNoteState).mockResolvedValue({schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'issuing',intent:{noteId:'fixture-note'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}});
  let settled=false;const sending=(await identity.walletSend!()).prepare({recipient:'receiver',amountUsdCents:'100'}).catch(error=>{settled=true;return error;});
  await Promise.resolve();expect(settled).toBe(false);release(finished);await creating;
  expect((await sending).message).toBe('BANK_NOTE_ATTEMPT_PENDING');expect(identity.knownWallet()?.wallet.totalUsdCents).toBe('500');
 }finally{identity.dispose();vi.unstubAllGlobals();}
});

it('keeps an original Note resume and cancellation reachable when another retained Wallet result is unknown',async()=>{
 const pending={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'preparing',intent:{noteId:'fixture-note'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}};
 vi.mocked(loadOfflineNoteState).mockResolvedValue(pending);fixture.pending.mockResolvedValue({noteId:'fixture-note',rail:'reserve',amountUsdCents:'100',canCancel:true});
 vi.mocked(loadWalletSendState).mockResolvedValue({schema:'bank.wallet-sends.v1',authority:'wallet-observation',current:{status:'unknown'},history:[]});
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();expect((await notes.create('100')).image).toEqual(new Uint8Array([1]));await notes.cancelUnfunded();expect(fixture.cancel).toHaveBeenCalledTimes(1);expect(await loadOfflineNoteState(identity.binding)).toEqual(pending);}finally{identity.dispose();vi.unstubAllGlobals();}
});

it('automatically cancels a failed unissued preparation before Send without enrolling a signer',async()=>{
 let state={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'preparing',intent:{noteId:'failed-note'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}} as Record<string,unknown>;
 vi.mocked(loadOfflineNoteState).mockImplementation(async()=>state);fixture.cancel.mockImplementation(async()=>{state={...state,create:null};});noteEnrollment.mockRejectedValue(Error('SIGNER_MUST_NOT_OPEN'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const cause=await(await identity.walletSend!()).prepare({recipient:'receiver',amountUsdCents:'100'}).catch(error=>error);expect(fixture.cancel).toHaveBeenCalledTimes(1);expect(state.create).toBeNull();expect(cause.message).not.toBe('BANK_NOTE_ATTEMPT_PENDING');expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});

it.each(['OFFLINE_NOTE_CUSTODY_ATTESTATION_NOT_PROVIDED','OFFLINE_NOTE_CUSTODY_UNSUPPORTED:OFFLINE_NOTE_CUSTODY_BACKUP_ELIGIBLE'])('cancels only the unallocated preparation after a confirmed registration refusal: %s',async code=>{
 let state:Record<string,unknown>|null=null;
 const failure=new Error(code),otherCustody={notes:{},deposits:{},receivers:{'existing-request':{held:true}}};
 vi.mocked(loadOfflineNoteState).mockImplementation(async()=>state);
 fixture.create.mockImplementation(async()=>{state={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'preparing',intent:{noteId:'rejected'},rail:'reserve',amountUsdCents:'100'},...otherCustody};throw failure;});
 fixture.cancel.mockImplementation(async()=>{state={...state,create:null};});
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();await expect(notes.create('100')).rejects.toBe(failure);expect(await notes.pending()).toBeNull();expect(await loadOfflineNoteState(identity.binding)).toMatchObject({...otherCustody,create:null});expect(fixture.cancel).toHaveBeenCalledTimes(1);expect(fixture.wallet).toHaveBeenCalledTimes(1);}finally{identity.dispose();vi.unstubAllGlobals();}
});

it.each(['funding','issuing'])('retains %s after a custody refusal instead of treating it as unallocated',async phase=>{
 let state:Record<string,unknown>|null=null;const failure=new Error('OFFLINE_NOTE_CUSTODY_ATTESTATION_NOT_PROVIDED');
 vi.mocked(loadOfflineNoteState).mockImplementation(async()=>state);
 fixture.create.mockImplementation(async()=>{state={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase,intent:{noteId:'retained'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}};throw failure;});
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();await expect(notes.create('100')).rejects.toBe(failure);expect(await notes.pending()).toMatchObject({noteId:'retained'});expect(fixture.cancel).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});

it.each(['unreadable','cancel-refused','unknown-result'])('preserves the original failure and retained preparation when cleanup is %s',async mode=>{
 let state:Record<string,unknown>|null=null,readingFailed=false;
 const failure=new Error(mode==='unknown-result'?'BANK_NOTE_FUNDING_PENDING':'OFFLINE_NOTE_CUSTODY_ATTESTATION_NOT_PROVIDED');
 vi.mocked(loadOfflineNoteState).mockImplementation(async()=>{if(readingFailed)throw new DOMException('unreadable','OperationError');return state;});
 fixture.create.mockImplementation(async()=>{state={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'preparing',intent:{noteId:'retained'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}};readingFailed=mode==='unreadable';throw failure;});
 fixture.cancel.mockRejectedValue(Error('BANK_NOTE_FUNDING_PENDING'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();await expect(notes.create('100')).rejects.toBe(failure);expect(state).toMatchObject({create:{phase:'preparing',intent:{noteId:'retained'}}});expect(fixture.cancel).toHaveBeenCalledTimes(mode==='cancel-refused'?1:0);}finally{identity.dispose();vi.unstubAllGlobals();}
});
it('exposes the same serialized unissued cleanup for device removal without signing or connecting',async()=>{
 let state={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'preparing',intent:{noteId:'failed-note'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}} as Record<string,unknown>;
 vi.mocked(loadOfflineNoteState).mockImplementation(async()=>state);fixture.cancel.mockImplementation(async()=>{state={...state,create:null};});noteEnrollment.mockRejectedValue(Error('SIGNER_MUST_NOT_OPEN'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{await identity.cancelUnsentNotes!();expect(state.create).toBeNull();expect(fixture.cancel).toHaveBeenCalledTimes(1);expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});
it('preserves funded issuance during automatic cleanup',async()=>{
 vi.mocked(loadOfflineNoteState).mockResolvedValue({schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'issuing',intent:{noteId:'funded'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}});
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{await identity.cancelUnsentNotes!();expect((await(await identity.offlineNotes!()).pending())?.noteId).toBe('funded');expect(fixture.cancel).not.toHaveBeenCalled();expect(noteEnrollment).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});
it('never clears a funding attempt when the canonical cancellation is not confirmed',async()=>{
 const state={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'funding',intent:{noteId:'pending'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}};
 vi.mocked(loadOfflineNoteState).mockResolvedValue(state);fixture.cancel.mockRejectedValue(Error('BANK_NOTE_FUNDING_PENDING'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{await expect(identity.cancelUnsentNotes!()).rejects.toThrow('BANK_NOTE_FUNDING_PENDING');expect(await loadOfflineNoteState(identity.binding)).toBe(state);expect(fixture.create).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});
it('preserves an unreadable checkpoint during automatic cleanup',async()=>{
 const failure=new DOMException('private','OperationError');vi.mocked(loadOfflineNoteState).mockRejectedValue(failure);
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{await expect(identity.cancelUnsentNotes!()).rejects.toBe(failure);expect(fixture.cancel).not.toHaveBeenCalled();expect(noteEnrollment).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});


it('retains a completed account Note offline without enrollment and blocks an account spend until reconciliation',async()=>{
 // Choreography fixture only. Full terminal/credit cryptography is covered by
 // note-account-deposit.test.ts with the retained synthetic original.
 fixture.incoming=true;
 vi.stubGlobal('navigator',{onLine:false,locks:{request:async(_name:string,_options:unknown,run:()=>Promise<unknown>)=>run()}});
 const source=new TextEncoder().encode('isolated-admitted-terminal'),keyId=(fixture.keyFile as sdk.ReceizKeyFile).keyId;
 fixture.openIncoming.mockImplementation(async()=>({rail:'reserve',noteId:'incoming-fixture',amountPhiMicro:'1000000',amountUsdCents:'200',receiverUserId:'connected-account',receiverKeyId:keyId,redemptionDigest:'c'.repeat(64),terminalArtifactSha256:'d'.repeat(64),terminalSourceBytes:source.slice()}));
 let state:unknown=null;const blobs=new Map<string,Uint8Array>();
 vi.mocked(loadReceivedNoteDepositState).mockImplementation(async()=>structuredClone(state));
 vi.mocked(saveReceivedNoteDepositState).mockImplementation(async(_binding,next,previous)=>{expect(previous).toEqual(state);state=structuredClone(next);});
 vi.mocked(saveOfflineNoteBlob).mockImplementation(async(_binding,bytes)=>{const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(v=>v.toString(16).padStart(2,'0')).join('');blobs.set(key,bytes.slice());return key;});
 vi.mocked(loadOfflineNoteBlob).mockImplementation(async(_binding,key)=>blobs.get(key)!.slice());
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{
  const notes=await identity.offlineNotes!(),receipt=await notes.deposit(source);
  expect(receipt).toMatchObject({status:'received',noteId:'incoming-fixture',amountUsdCents:'200'});
  expect(identity.knownReceivedNotes!()).toHaveLength(1);expect(await notes.receivedNotes!()).toHaveLength(1);
  expect(fixture.deposit).not.toHaveBeenCalled();expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();
  await expect(notes.create('100')).rejects.toThrow('BANK_NOTE_DEPOSIT_RECONCILIATION_REQUIRED');
  expect(fixture.create).not.toHaveBeenCalled();expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();
 }finally{identity.dispose();vi.unstubAllGlobals();}
});

it('refuses an unreadable received-deposit checkpoint before signing instead of silently skipping reconciliation',async()=>{
 const failed=new DOMException('encrypted state unavailable','OperationError');
 vi.mocked(loadReceivedNoteDepositState).mockRejectedValue(failed);
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{await expect((await identity.offlineNotes!()).create('100')).rejects.toBe(failed);expect(fixture.create).not.toHaveBeenCalled();expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();}
 finally{identity.dispose();vi.unstubAllGlobals();}
});


it('publishes a durably confirmed deposit even when a later deposit in the same reconciliation fails',async()=>{
 // Isolated accepted-source/credit ports; no financial proof is invented as
 // native evidence by this choreography fixture.
 fixture.incoming=true;
 const locked=async(_name:string,_options:unknown,run:()=>Promise<unknown>)=>run();
 vi.stubGlobal('navigator',{onLine:false,locks:{request:locked}});
 const one=new TextEncoder().encode('one'),two=new TextEncoder().encode('two'),keyId=(fixture.keyFile as sdk.ReceizKeyFile).keyId;
 fixture.openIncoming.mockImplementation(async(bytes:Uint8Array)=>({rail:'reserve',noteId:new TextDecoder().decode(bytes),amountPhiMicro:'1000000',amountUsdCents:'200',receiverUserId:'connected-account',receiverKeyId:keyId,redemptionDigest:'c'.repeat(64),terminalArtifactSha256:'d'.repeat(64),terminalSourceBytes:bytes.slice()}));
 let state:unknown=null;const blobs=new Map<string,Uint8Array>();
 vi.mocked(loadReceivedNoteDepositState).mockImplementation(async()=>structuredClone(state));
 vi.mocked(saveReceivedNoteDepositState).mockImplementation(async(_binding,next,previous)=>{expect(previous).toEqual(state);state=structuredClone(next);});
 vi.mocked(saveOfflineNoteBlob).mockImplementation(async(_binding,bytes)=>{const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(v=>v.toString(16).padStart(2,'0')).join('');blobs.set(key,bytes.slice());return key;});
 vi.mocked(loadOfflineNoteBlob).mockImplementation(async(_binding,key)=>blobs.get(key)!.slice());
 fixture.request.mockImplementation(async(path:string,options?:{body?:{terminalArtifactBytes?:string}})=>{if(path.includes('noteId=two')||options?.body?.terminalArtifactBytes==='two')throw Error('SECOND_RESPONSE_UNAVAILABLE');return {found:true};});
 fixture.verifyIncomingCredit.mockImplementation(async(_response:unknown,bytes:Uint8Array)=>({rail:'reserve',noteId:new TextDecoder().decode(bytes),amountPhiMicro:'1000000',amountUsdCents:'200',reserveAfterUsdCents:'200',walletAfterPhiMicro:'1000000',proofBytes:new TextEncoder().encode('isolated-complete-credit')}));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{
  const notes=await identity.offlineNotes!();await notes.deposit(one);await notes.deposit(two);
  expect(identity.knownReceivedNotes!().map(row=>row.status)).toEqual(['received','received']);
  vi.stubGlobal('navigator',{onLine:true,locks:{request:locked}});
  await expect(notes.create('100')).rejects.toThrow('BANK_NOTE_DEPOSIT_RECONCILIATION_REQUIRED');
  expect((await notes.receivedNotes!()).map(row=>[row.noteId,row.status])).toEqual([['one','confirmed'],['two','received']]);
  expect(identity.knownReceivedNotes!().map(row=>[row.noteId,row.status])).toEqual([['two','received']]);
  expect(fixture.create).not.toHaveBeenCalled();
 }finally{identity.dispose();vi.unstubAllGlobals();}
});

it.each([
 ['SECOND_RESPONSE_UNAVAILABLE',true],
 ['BANK_NOTE_ALREADY_DEPOSITED',false],
]as const)('isolates paused %s while preserving spend qualification and later incoming deposits',async(error,blocksSpending)=>{
 // Boundary choreography only: accepted-source and native-credit ports are
 // isolated here; genuine cryptographic originals remain in the source tests.
 fixture.incoming=true;
 const locked=async(_name:string,_options:unknown,run:()=>Promise<unknown>)=>run();
 const online=(value:boolean)=>vi.stubGlobal('navigator',{onLine:value,locks:{request:locked}});
 online(false);
 const source=(id:string)=>new TextEncoder().encode(id),keyId=(fixture.keyFile as sdk.ReceizKeyFile).keyId;
 fixture.openIncoming.mockImplementation(async(bytes:Uint8Array)=>({rail:'reserve',noteId:new TextDecoder().decode(bytes),amountPhiMicro:'1000000',amountUsdCents:'200',receiverUserId:'connected-account',receiverKeyId:keyId,redemptionDigest:'c'.repeat(64),terminalArtifactSha256:'d'.repeat(64),terminalSourceBytes:bytes.slice()}));
 let state:unknown=null;const blobs=new Map<string,Uint8Array>();
 vi.mocked(loadReceivedNoteDepositState).mockImplementation(async()=>structuredClone(state));
 vi.mocked(saveReceivedNoteDepositState).mockImplementation(async(_binding,next,previous)=>{expect(previous).toEqual(state);state=structuredClone(next);});
 vi.mocked(saveOfflineNoteBlob).mockImplementation(async(_binding,bytes)=>{const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(v=>v.toString(16).padStart(2,'0')).join('');blobs.set(key,bytes.slice());return key;});
 vi.mocked(loadOfflineNoteBlob).mockImplementation(async(_binding,key)=>blobs.get(key)!.slice());
 let failure=true;
 fixture.request.mockImplementation(async(path:string,options?:{body?:{terminalArtifactBytes?:string}})=>{if(failure&&(path.includes('noteId=paused')||options?.body?.terminalArtifactBytes==='paused'))throw Error(error);return{found:true};});
 fixture.verifyIncomingCredit.mockImplementation(async(_response:unknown,bytes:Uint8Array)=>({rail:'reserve',noteId:new TextDecoder().decode(bytes),amountPhiMicro:'1000000',amountUsdCents:'200',reserveAfterUsdCents:'200',walletAfterPhiMicro:'1000000',proofBytes:new TextEncoder().encode('isolated-complete-credit')}));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 const failedRequests=()=>fixture.request.mock.calls.filter(([path,options])=>String(path).includes('noteId=paused')||(options as {body?:{terminalArtifactBytes?:string}}|undefined)?.body?.terminalArtifactBytes==='paused');
 try{
  const notes=await identity.offlineNotes!();await notes.deposit(source('first'));await notes.deposit(source('paused'));
  online(true);await notes.reconcileReceivedNotes!();
  expect((await notes.receivedNotes!()).map(row=>[row.noteId,row.status])).toEqual([['first','confirmed'],['paused','received']]);
  expect(identity.knownReceivedNotes!()).toMatchObject([{noteId:'paused',status:'received',depositError:error}]);
  const retained=(state as {entries:Record<string,{submissionRef:string}>}).entries.paused.submissionRef;
  expect(failedRequests()).toHaveLength(1);
  if(blocksSpending){
   await expect(notes.create('100')).rejects.toThrow('BANK_NOTE_DEPOSIT_RECONCILIATION_REQUIRED');
   await expect(notes.create('100')).rejects.toThrow('BANK_NOTE_DEPOSIT_RECONCILIATION_REQUIRED');
   expect(fixture.create).not.toHaveBeenCalled();
  }else{await notes.create('100');expect(fixture.create).toHaveBeenCalledOnce();}
  expect(failedRequests()).toHaveLength(1);
  online(false);expect(await notes.deposit(source('later'))).toMatchObject({noteId:'later',status:'received'});
  online(true);await notes.reconcileReceivedNotes!();
  expect((await notes.receivedNotes!()).map(row=>[row.noteId,row.status])).toEqual([['first','confirmed'],['paused','received'],['later','confirmed']]);
  expect(failedRequests()).toHaveLength(1);
  expect((state as {entries:Record<string,{submissionRef:string}>}).entries.paused.submissionRef).toBe(retained);
  // Explicit retry alone recovers the retained attempt; no fresh POST or claim.
  failure=false;await notes.reconcileReceivedNotes!(true);
  expect((await notes.receivedNotes!()).every(row=>row.status==='confirmed')).toBe(true);
  expect(failedRequests()).toHaveLength(2);expect(failedRequests()[1][0]).toContain('noteId=paused');
  expect((state as {entries:Record<string,{submissionRef:string}>}).entries.paused.submissionRef).toBe(retained);
 }finally{identity.dispose();vi.unstubAllGlobals();}
});

it('does not freeze an empty startup receiving queue to a fresh local genesis UID',async()=>{
 const {initializeFreshBankAccount}=await import('../src/receiz/new-account-genesis');
 fixture.keyFile=await initializeFreshBankAccount(fixture.keyFile as sdk.ReceizKeyFile,'local-test-passphrase');fixture.initial=null;
 fixture.receivingRequest.mockResolvedValue(new Uint8Array([7]));fixture.incoming=true;
 const source=new TextEncoder().encode('native-bound-after-empty-genesis'),keyId=(fixture.keyFile as sdk.ReceizKeyFile).keyId;
 fixture.openIncoming.mockImplementation(async()=>({rail:'reserve',noteId:'genesis-receipt',amountPhiMicro:'1000000',amountUsdCents:'200',receiverUserId:'connected-account',receiverKeyId:keyId,redemptionDigest:'c'.repeat(64),terminalArtifactSha256:'d'.repeat(64),terminalSourceBytes:source.slice()}));
 let state:unknown=null;const blobs=new Map<string,Uint8Array>();
 vi.mocked(loadReceivedNoteDepositState).mockImplementation(async()=>structuredClone(state));
 vi.mocked(saveReceivedNoteDepositState).mockImplementation(async(_binding,next,previous)=>{expect(previous).toEqual(state);state=structuredClone(next);});
 vi.mocked(saveOfflineNoteBlob).mockImplementation(async(_binding,bytes)=>{const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(v=>v.toString(16).padStart(2,'0')).join('');blobs.set(key,bytes.slice());return key;});
 vi.mocked(loadOfflineNoteBlob).mockImplementation(async(_binding,key)=>blobs.get(key)!.slice());
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{
  expect((await identity.prepareAccountView()).source).toBe('account-genesis');
  const notes=await identity.offlineNotes!();await notes.receivingRequest();
  expect(fixture.receivingRequest).toHaveBeenCalledWith(expect.objectContaining({accountUserId:'connected-account'}));
  vi.stubGlobal('navigator',{onLine:false,locks:{request:async(_name:string,_options:unknown,run:()=>Promise<unknown>)=>run()}});
  expect(await notes.deposit(source)).toMatchObject({status:'received',noteId:'genesis-receipt'});
  expect(state).toMatchObject({uid:'connected-account'});expect(noteEnrollment).not.toHaveBeenCalled();
 }finally{identity.dispose();vi.unstubAllGlobals();}
});

const connectedNoteRecipient='33333333-3333-4333-8333-333333333333';

it('routes new addressed online Note creation through connected composition without qualified custody registration',async()=>{
 fixture.connectedEnabled=true;noteEnrollment.mockRejectedValue(Error('ATTESTATION_MUST_NOT_RUN'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const notes=await identity.offlineNotes!();const result=await notes.create('100',undefined,connectedNoteRecipient);expect(result).toMatchObject({noteId:'connected-note',consumption:'connection-required'});expect(fixture.connectedCreate).toHaveBeenCalledWith('100',undefined,connectedNoteRecipient);expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();expect(fixture.save).toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});

it('issues a connected Open Note without recipient enrollment or protected custody',async()=>{
 fixture.connectedEnabled=true;noteEnrollment.mockRejectedValue(Error('ATTESTATION_MUST_NOT_RUN'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{
  const notes=await identity.offlineNotes!();
  const note=await notes.openConnected!.create('100','reserve');
  expect(note).toMatchObject({noteId:'connected-note',consumption:'connection-required'});
  expect(fixture.connectedCreate).toHaveBeenCalledExactlyOnceWith('100','reserve',undefined);
  expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();
 }finally{identity.dispose();}
});
it('uses qualified custody for open Notes and refuses addressed creation while disconnected',async()=>{
 fixture.connectedEnabled=true;
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{
  const notes=await identity.offlineNotes!();
  const locks={request:async(_name:string,_options:unknown,run:()=>Promise<unknown>)=>run()};
  vi.stubGlobal('navigator',{onLine:false,locks});
  await expect(notes.create('100',undefined,connectedNoteRecipient)).rejects.toThrow('BANK_NOTE_OFFLINE_CREATION_REQUIRES_CONNECTION');
  expect(fixture.connectedCreate).not.toHaveBeenCalled();
  vi.stubGlobal('navigator',{onLine:true,locks});
  await notes.create('100','reserve');
  expect(noteEnrollment).toHaveBeenCalled();
  expect(fixture.create).toHaveBeenCalledOnce();
  expect(fixture.connectedCreate).not.toHaveBeenCalled();
 }finally{identity.dispose();vi.unstubAllGlobals();}
});

it('locally cancels a retained unfunded registration attempt before connected creation without repeating enrollment',async()=>{
 fixture.connectedEnabled=true;noteEnrollment.mockRejectedValue(Error('ATTESTATION_MUST_NOT_RUN'));
 let state:Record<string,unknown>={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'preparing',intent:{noteId:'old-unfunded'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}};
 vi.mocked(loadOfflineNoteState).mockImplementation(async()=>state);fixture.cancel.mockImplementation(async()=>{state={...state,create:null};});
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{const result=await(await identity.offlineNotes!()).create('100',undefined,connectedNoteRecipient);expect(result).toMatchObject({noteId:'connected-note',consumption:'connection-required'});expect(state.create).toBeNull();expect(fixture.cancel).toHaveBeenCalledOnce();expect(fixture.connectedCreate).toHaveBeenCalledOnce();expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});

it('preserves a retained registration attempt when its canonical local cancellation refuses',async()=>{
 fixture.connectedEnabled=true;
 const state={schema:'receiz.bank.offline-notes-device.v1',keyId:(fixture.keyFile as sdk.ReceizKeyFile).keyId,uid:'connected-account',create:{phase:'preparing',intent:{noteId:'old-unfunded'},rail:'reserve',amountUsdCents:'100'},notes:{},deposits:{}};
 vi.mocked(loadOfflineNoteState).mockResolvedValue(state);fixture.cancel.mockRejectedValue(Error('BANK_NOTE_FUNDING_PENDING'));
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{await expect((await identity.offlineNotes!()).create('100',undefined,connectedNoteRecipient)).rejects.toThrow('BANK_NOTE_FUNDING_PENDING');expect(await loadOfflineNoteState(identity.binding)).toBe(state);expect(fixture.connectedCreate).not.toHaveBeenCalled();expect(fixture.create).not.toHaveBeenCalled();expect(noteEnrollment).not.toHaveBeenCalled();expect(fixture.wallet).not.toHaveBeenCalled();}finally{identity.dispose();vi.unstubAllGlobals();}
});

it('recovers a persisted connected self-handover into the native receiving queue after interruption without requesting another receiver',async()=>{
 const {createConnectedNoteRuntime}=await import('../src/receiz/connected-note-runtime');
 const keyId=(fixture.keyFile as sdk.ReceizKeyFile).keyId,encode=(value:string)=>new TextEncoder().encode(value),funding=encode('verified connected funding'),handover=encode('verified connected handover'),request=encode('exact retained receiving request');
 const blobs=new Map<string,Uint8Array>();
 vi.mocked(saveOfflineNoteBlob).mockImplementation(async(_binding,bytes)=>{const ref=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(value=>value.toString(16).padStart(2,'0')).join('');blobs.set(ref,bytes.slice());return ref;});
 vi.mocked(loadOfflineNoteBlob).mockImplementation(async(_binding,ref)=>blobs.get(ref)!.slice());
 const source={rail:'reserve' as const,noteId:'recover-connected',amountUsdCents:'200',amountPhiMicro:'1000000'};
 // Only native admission is an external port here. The connected checkpoint,
 // receiving queue, native identity routing and their recovery paths are real.
 fixture.connectedRead.mockImplementation(async(bytes:Uint8Array)=>({...source,kind:new TextDecoder().decode(bytes).includes('handover')?'handover':'funding',funding:{accountUserId:'connected-account',issuer:{keyId}},receiverUserId:'connected-account',receiverKeyId:keyId,redemptionDigest:'c'.repeat(64),terminalArtifactSha256:'d'.repeat(64),terminalSourceBytes:bytes.slice()}));
 const runtime=createConnectedNoteRuntime({uid:'connected-account',keyId,assertOpen(){},read:async()=>structuredClone(fixture.connectedState),write:async(next,previous)=>{expect(previous).toEqual(fixture.connectedState);fixture.connectedState=structuredClone(next);},retain:bytes=>saveOfflineNoteBlob({keyId}as any,bytes),restore:ref=>loadOfflineNoteBlob({keyId}as any,ref),
  prepare:async()=>({noteId:source.noteId,operationId:'b'.repeat(64),rail:'reserve',amountUsdCents:'200',authorization:source,noteIdentityBytes:encode('private connected note key')}),issue:async()=>({...source,sourceBytes:funding,privateOpeningBytes:encode('private opening')}),inspect:async()=>source,handover:async()=>handover,image:async bytes=>bytes.slice(),cancel:async()=>encode('cancel'),
 });
 await runtime.create('200');await runtime.transfer(source.noteId,request);fixture.connectedFormat=true;
 let received:unknown=null;
 vi.mocked(loadReceivedNoteDepositState).mockImplementation(async()=>structuredClone(received));
 vi.mocked(saveReceivedNoteDepositState).mockImplementation(async(_binding,next,previous)=>{expect(previous).toEqual(received);received=structuredClone(next);});
 vi.stubGlobal('navigator',{onLine:false,locks:{request:async(_name:string,_options:unknown,run:()=>Promise<unknown>)=>run()}});
 const identity=await openCanonicalIdentity(new Uint8Array([1]),'local-test-passphrase','fixture.receiz',true);
 try{
  const notes=await identity.offlineNotes!();
  await expect(notes.recoverDeposit!(funding)).rejects.toThrow('BANK_NOTE_DEPOSIT_RECONCILIATION_REQUIRED');
  expect(await notes.receivedNotes!()).toMatchObject([{status:'received',noteId:'recover-connected',proofBytes:handover}]);
  expect(fixture.receivingRequest).not.toHaveBeenCalled();expect(fixture.deposit).not.toHaveBeenCalled();expect(fixture.request).not.toHaveBeenCalled();expect(noteEnrollment).not.toHaveBeenCalled();
 }finally{identity.dispose();vi.unstubAllGlobals();}
});
