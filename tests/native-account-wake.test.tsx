// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useNativeAccount } from '../src/receiz/useNativeAccount';
import type { OpenIdentity } from '../src/receiz/native-identity';
import type { WalletObservation } from '../src/receiz/wallet-observation';

const custody = vi.hoisted(() => ({ restore: vi.fn() }));
vi.mock('../src/receiz/native-identity', () => ({ restoreNativeIdentity: custody.restore, createNativeIdentity: vi.fn(), importNativeIdentity: vi.fn(), forgetDeviceIdentity: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root | undefined, visible: boolean;
function observation(cents = '100'): WalletObservation {
  return { wallet: { userId: 'owner', totalUsdCents: cents, reserveUsdCents: cents, settlementUsdCents: '0', balancePhiMicro: '1000000', portfolioUsdCents: null, pnlUsdCents: null, withdrawableUsdCents: null, projectionComplete: true, pulse: '10', kaiUpulse: '10000000' }, observedAt: '2026-10-18T12:00:00Z', history: [{ userId: 'owner', at: '2024-05-10T06:45:41.888Z', kaiUPulse: '0', totalUsdCents: '0', reserveUsdCents: '0', settlementUsdCents: '0' }, { userId: 'owner', at: '2026-10-18T12:00:00Z', kaiUPulse: '10000000', totalUsdCents: cents, reserveUsdCents: cents, settlementUsdCents: '0' }], historyBasis: { schema: 'bank.account-history-display.v1', startKaiUPulse: '0', endKaiUPulse: '10000000' } };
}
function held() {
  let known = observation();
  const identity = { binding:{artifactSha256:'a'.repeat(64)},dispose: vi.fn(), knownWallet: () => known, prepareAccountView: vi.fn(async () => known), readWallet: vi.fn(async () => known.wallet), setKnown: (value: WalletObservation) => { known = value; } };
  return identity as unknown as OpenIdentity & { setKnown(value: WalletObservation): void };
}
async function mount(identity: OpenIdentity) {
  let state!: ReturnType<typeof useNativeAccount>;
  const frames: typeof state[] = [];
  function Probe() { state = useNativeAccount(); frames.push({ ...state }); return null; }
  custody.restore.mockResolvedValue(identity);
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(<Probe />));
  return { read: () => state, frames };
}
function wake(name: string) { (name === 'visibilitychange' ? document : window).dispatchEvent(new Event(name)); }
beforeEach(() => {
  visible = true;
  history.replaceState(null, '', '/');
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visible ? 'visible' : 'hidden');
  custody.restore.mockReset();
});
afterEach(() => { if (root) act(() => root!.unmount()); root = undefined; vi.useRealTimers(); vi.restoreAllMocks(); history.replaceState(null, '', '/'); });

it.each(['focus', 'pageshow', 'visibilitychange', 'online'])('refreshes on %s without hiding or busying the settled account', async event => {
  const identity = held();
  const { read, frames } = await mount(identity);
  expect(identity.readWallet).not.toHaveBeenCalled();
  await act(async () => wake(event));
  expect(identity.readWallet).toHaveBeenCalledTimes(1);
  expect(read().identity).toBe(identity);
  expect(frames.filter(frame => frame.identity).every(frame => frame.wallet && !frame.opening && !frame.busy)).toBe(true);
});

it('coalesces a foreground event burst and BFCache pageshow into one pending network read', async () => {
  const identity = held();
  let finish!: (value: WalletObservation['wallet']) => void;
  vi.mocked(identity.readWallet).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const { read } = await mount(identity);
  await act(async () => {
    const event = new Event('pageshow'); Object.defineProperty(event, 'persisted', { value: true });
    window.dispatchEvent(event); wake('focus'); wake('online'); wake('visibilitychange');
  });
  expect(identity.readWallet).toHaveBeenCalledTimes(1);
  await act(async () => { wake('focus'); wake('pageshow'); });
  expect(identity.readWallet).toHaveBeenCalledTimes(1);
  expect(read().busy).toBe(false);
  await act(async () => { finish(observation().wallet); });
});
it('queues a fresh post-transaction read behind a pre-transaction refresh and skips its stale frame',async()=>{
 const identity=held();let finish!:(value:WalletObservation['wallet'])=>void;
 vi.mocked(identity.readWallet).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;})).mockImplementationOnce(async()=>{identity.setKnown(observation('75'));return identity.knownWallet()!.wallet;});
 const {read,frames}=await mount(identity);await act(async()=>wake('focus'));
 expect(identity.readWallet).toHaveBeenCalledTimes(1);
 await act(async()=>read().refresh());
 await act(async()=>{finish(observation('999').wallet);});
 expect(identity.readWallet).toHaveBeenCalledTimes(2);expect(read().wallet?.totalUsdCents).toBe('75');expect(frames.some(frame=>frame.wallet?.totalUsdCents==='999')).toBe(false);
});

it.each(['failure','success'])('does not let an older read %s replace a newer admitted account observation',async outcome=>{
 const identity=held();let finish!:(value:WalletObservation['wallet'])=>void,fail!:(cause:Error)=>void;
 vi.mocked(identity.readWallet).mockReturnValue(new Promise((resolve,reject)=>{finish=resolve;fail=reject;}));
 const {read,frames}=await mount(identity);await act(async()=>wake('focus'));
 const next={...observation('450'),observedAt:'2026-10-18T12:01:00Z'};identity.setKnown(next);
 await act(async()=>window.dispatchEvent(new Event('bankeiz:account-observation')));
 expect(read().wallet).toBe(next.wallet);expect(read().error).toBeNull();
 await act(async()=>{if(outcome==='failure')fail(Error('OLDER_REQUEST_503'));else finish(observation('100').wallet);});
 expect(read().wallet).toBe(next.wallet);expect(read().observedAt).toBe(next.observedAt);expect(read().error).toBeNull();expect(read().syncPending).toBe(false);
 expect(frames.slice(frames.findIndex(frame=>frame.wallet===next.wallet)).every(frame=>frame.wallet===next.wallet&&!frame.error)).toBe(true);
 expect(identity.readWallet).toHaveBeenCalledOnce();
});
it('refreshes for an identity-held recorded Send event even with no Send sheet mounted',async()=>{
 const identity=held();await mount(identity);
 await act(async()=>window.dispatchEvent(new CustomEvent('bankeiz:wallet-send-recorded',{detail:{identityDigest:'b'.repeat(64),accountUid:'owner'}})));
 expect(identity.readWallet).not.toHaveBeenCalled();
 await act(async()=>window.dispatchEvent(new CustomEvent('bankeiz:wallet-send-recorded',{detail:{identityDigest:'a'.repeat(64),accountUid:'owner'}})));
 expect(identity.readWallet).toHaveBeenCalledTimes(1);
});

it('does not refresh hidden documents or non-bank routes and reuses the complete frame when the bank returns', async () => {
  const identity = held(); await mount(identity);
  visible = false;
  await act(async () => { wake('focus'); wake('pageshow'); wake('visibilitychange'); });
  expect(identity.readWallet).not.toHaveBeenCalled();
  visible = true; history.replaceState(null, '', '/receipt/');
  await act(async () => { wake('focus'); wake('pageshow'); wake('visibilitychange'); wake('receiz-bank:surface'); });
  expect(identity.readWallet).not.toHaveBeenCalled();
  history.replaceState(null, '', '/');
  await act(async () => { wake('popstate'); wake('receiz-bank:surface'); });
  expect(identity.readWallet).not.toHaveBeenCalled();
});

it.each(['/discover/','/bjklock/'])('reuses a complete held account on return from %s without an optional wallet read',async path=>{
 const identity=held();identity.refreshLocalValuation=vi.fn(async()=>{identity.setKnown(observation('300'));return identity.knownWallet();});
 vi.mocked(identity.readWallet).mockRejectedValue(Error('SOURCE_503'));
 const {read,frames}=await mount(identity);
 history.replaceState(null,'',path);await act(async()=>wake('receiz-bank:surface'));expect(identity.refreshLocalValuation).not.toHaveBeenCalled();
 history.replaceState(null,'','/');await act(async()=>{wake('popstate');wake('receiz-bank:surface');});
 expect(identity.refreshLocalValuation).toHaveBeenCalledTimes(1);expect(identity.readWallet).not.toHaveBeenCalled();
 expect(read().wallet?.totalUsdCents).toBe('300');expect(read().historyComplete).toBe(true);expect(read().error).toBeNull();expect(read().syncPending).toBe(false);
 expect(frames.filter(frame=>frame.identity).every(frame=>frame.wallet&&frame.walletHistory.length===2&&!frame.opening&&!frame.busy)).toBe(true);
});

it('does not retry a failed optional read on navigation or erase its legitimate failure',async()=>{
 const identity=held();identity.refreshLocalValuation=vi.fn(async()=>null);vi.mocked(identity.readWallet).mockRejectedValue(Error('SOURCE_503'));
 const {read}=await mount(identity);await act(async()=>read().refresh());const failure=read().error;
 expect(failure).toContain('Couldn’t refresh');expect(identity.readWallet).toHaveBeenCalledTimes(1);
 for(const path of ['/discover/','/bjklock/']){history.replaceState(null,'',path);await act(async()=>wake('receiz-bank:surface'));history.replaceState(null,'','/');await act(async()=>{wake('popstate');wake('receiz-bank:surface');});}
 expect(identity.readWallet).toHaveBeenCalledTimes(1);expect(read().error).toBe(failure);expect(read().syncPending).toBe(true);expect(read().wallet?.totalUsdCents).toBe('100');
});

it('keeps scheduled inbound reconciliation after a local navigation return',async()=>{
 vi.useFakeTimers();const identity=held();identity.refreshLocalValuation=vi.fn(async()=>null);
 vi.mocked(identity.readWallet).mockImplementation(async()=>{identity.setKnown(observation('450'));return identity.knownWallet()!.wallet;});
 const {read}=await mount(identity);history.replaceState(null,'','/discover/');await act(async()=>wake('receiz-bank:surface'));history.replaceState(null,'','/');await act(async()=>{wake('popstate');wake('receiz-bank:surface');});
 expect(identity.readWallet).not.toHaveBeenCalled();await act(async()=>vi.advanceTimersByTimeAsync(60_000));
 expect(identity.readWallet).toHaveBeenCalledTimes(1);expect(read().wallet?.totalUsdCents).toBe('450');expect(read().error).toBeNull();
});

it('uses the existing wallet reader on navigation when the held account frame is incomplete',async()=>{
 const identity=held();await mount(identity);identity.setKnown({...observation(),historyBasis:undefined});
 history.replaceState(null,'','/discover/');await act(async()=>wake('receiz-bank:surface'));history.replaceState(null,'','/');await act(async()=>{wake('popstate');wake('receiz-bank:surface');});
 expect(identity.readWallet).toHaveBeenCalledTimes(1);
});

it('reuses only an unchanged incomplete wallet after failure, then retries on change and reconnect',async()=>{
 const identity=held(),view=await mount(identity);
 identity.setKnown({...observation(),historyBasis:undefined});
 vi.mocked(identity.readWallet).mockRejectedValue(Error('503'));
 await act(async()=>view.read().refresh());
 for(let i=0;i<7;i++)await act(async()=>wake('popstate'));
 expect(identity.readWallet).toHaveBeenCalledTimes(1);
 expect(view.read().syncPending).toBe(true);
 identity.setKnown({...observation('450'),historyBasis:undefined});
 await act(async()=>wake('receiz-bank:surface'));
 expect(identity.readWallet).toHaveBeenCalledTimes(2);
 expect(view.read().wallet?.totalUsdCents).toBe('450');
 await act(async()=>wake('online'));
 expect(identity.readWallet).toHaveBeenCalledTimes(3);
});
it('retries a failed wallet at the next deadline even if the poll fired just before it',async()=>{
 vi.useFakeTimers();
 const identity=held(),view=await mount(identity);
 await act(async()=>vi.advanceTimersByTimeAsync(1000));
 vi.mocked(identity.readWallet).mockRejectedValueOnce(Error('503'));
 await act(async()=>view.read().refresh());
 await act(async()=>vi.advanceTimersByTimeAsync(59_999));
 expect(identity.readWallet).toHaveBeenCalledTimes(1);
 await act(async()=>vi.advanceTimersByTimeAsync(1));
 expect(identity.readWallet).toHaveBeenCalledTimes(2);
 expect(view.read().syncPending).toBe(false);
});
it('paints a supported local valuation before the network starts and retains it through network failure', async () => {
  const identity = held(), order: string[] = [];
  identity.refreshLocalValuation = vi.fn(async () => { order.push('local'); identity.setKnown(observation('300')); return identity.knownWallet(); });
  let fail!: (cause: Error) => void;
  vi.mocked(identity.readWallet).mockImplementation(() => { order.push('network'); return new Promise((_resolve, reject) => { fail = reject; }); });
  const { read } = await mount(identity);
  await act(async () => wake('focus'));
  expect(order).toEqual(['local', 'network']);
  expect(read().wallet?.totalUsdCents).toBe('300'); expect(read().identity).toBe(identity); expect(read().opening).toBe(false); expect(read().busy).toBe(false);
  await act(async () => fail(Error('WALLET_UNAVAILABLE')));
  expect(read().wallet?.totalUsdCents).toBe('300'); expect(read().syncPending).toBe(true); expect(read().error).toBeNull();
  await act(async()=>{wake('focus');wake('visibilitychange');});
  expect(identity.readWallet).toHaveBeenCalledTimes(1);
  vi.mocked(identity.readWallet).mockResolvedValueOnce(identity.knownWallet()!.wallet);
  await act(async()=>wake('online'));
  expect(identity.readWallet).toHaveBeenCalledTimes(2);expect(read().syncPending).toBe(false);
});

it('reports the result of an explicit refresh queued behind a background read',async()=>{
  const identity=held();
  let fail!:(reason:Error)=>void;
  vi.mocked(identity.readWallet).mockImplementationOnce(()=>new Promise((_resolve,reject)=>{fail=reject;}))
    .mockRejectedValueOnce(Error('EXPLICIT_SOURCE_503'));
  const {read}=await mount(identity);
  await act(async()=>wake('focus'));
  await act(async()=>read().refresh());
  await act(async()=>fail(Error('BACKGROUND_SOURCE_503')));
  expect(identity.readWallet).toHaveBeenCalledTimes(2);
  expect(read().error).toContain('Couldn’t refresh');
  expect(read().wallet?.totalUsdCents).toBe('100');
});

it('still refreshes the network when optional local valuation is unavailable', async () => {
  const identity = held(); identity.refreshLocalValuation = vi.fn(async () => { throw Error('UNSUPPORTED_LOCAL_SOURCE'); });
  const { read } = await mount(identity);
  await act(async () => wake('focus'));
  expect(identity.readWallet).toHaveBeenCalledTimes(1); expect(read().wallet?.totalUsdCents).toBe('100'); expect(read().error).toBeNull();
});

it('removes foreground listeners and cancels a queued wake when unmounted', async () => {
  const identity = held(); await mount(identity);
  await act(async () => { wake('focus'); root!.unmount(); root = undefined; });
  await act(async () => { wake('focus'); wake('pageshow'); wake('visibilitychange'); wake('online'); wake('popstate'); wake('receiz-bank:surface'); });
  expect(identity.readWallet).not.toHaveBeenCalled(); expect(identity.dispose).toHaveBeenCalledTimes(1);
});

it('checks visible local valuations without increasing the network refresh frequency', async () => {
  vi.useFakeTimers();
  const identity = held(); identity.refreshLocalValuation = vi.fn(async () => null);
  await mount(identity);
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(identity.refreshLocalValuation).toHaveBeenCalledTimes(5); expect(identity.readWallet).not.toHaveBeenCalled();
  visible = false;
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(identity.refreshLocalValuation).toHaveBeenCalledTimes(5);
  visible = true; history.replaceState(null, '', '/receipt/');
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(identity.refreshLocalValuation).toHaveBeenCalledTimes(5); expect(identity.readWallet).not.toHaveBeenCalled();
});

it('resumes the healthy wallet refresh deadline across completed returns while explicit refresh and failure still read',async()=>{
 vi.useFakeTimers();const identity=held(),view=await mount(identity);
 await act(async()=>wake('focus'));expect(identity.readWallet).toHaveBeenCalledTimes(1);
 await act(async()=>vi.advanceTimersByTimeAsync(100));await act(async()=>wake('popstate'));await act(async()=>wake('receiz-bank:surface'));
 expect(identity.readWallet).toHaveBeenCalledTimes(1);expect(view.read().wallet?.totalUsdCents).toBe('100');
 await act(async()=>view.read().refresh());expect(identity.readWallet).toHaveBeenCalledTimes(2);
 vi.mocked(identity.readWallet).mockRejectedValueOnce(Error('OUTAGE'));await act(async()=>view.read().refresh());expect(view.read().syncPending).toBe(true);
 await act(async()=>wake('online'));expect(identity.readWallet).toHaveBeenCalledTimes(4);expect(view.read().syncPending).toBe(false);
 await act(async()=>vi.advanceTimersByTimeAsync(59_999));expect(identity.readWallet).toHaveBeenCalledTimes(4);
 await act(async()=>vi.advanceTimersByTimeAsync(1));expect(identity.readWallet).toHaveBeenCalledTimes(5);
});
