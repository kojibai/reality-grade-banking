import {forgetPushSubscription} from '../pwa/push-registration';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createNativeIdentity, importNativeIdentity, restoreNativeIdentity, forgetDeviceIdentity, type OpenIdentity } from './native-identity';
import type { SharedWallet } from './shared-wallet';
import { hasSettledAccountView } from './account-view';
import type { WalletPoint } from './wallet-series';
import type { WalletObservation } from './wallet-observation';
import { parseRoute } from '../core/routes';
import { preloadPrivateHistory } from './private-history-restore';
function walletReadMessage(cause: unknown, refreshing = false): string {
  if (cause instanceof Error && cause.message === 'proof_replay_guard_unavailable') return 'Secure account access is temporarily unavailable. Your Identity Record is unchanged. Refresh your balance to try again.';
  return refreshing ? 'Couldn’t refresh. Your last saved balance is still shown.' : 'Your balance could not be opened. Your Identity Record stays on this device. Refresh your balance to try again.';
}
const nativeCustody = { createNativeIdentity, importNativeIdentity, restoreNativeIdentity, forgetDeviceIdentity };
export function useNativeAccount(custody = nativeCustody) {
  const [identity, setIdentity] = useState<OpenIdentity | null>(null), [wallet, setWallet] = useState<SharedWallet | null>(null);
  const [walletHistory, setWalletHistory] = useState<WalletPoint[]>([]);
  const [historyComplete,setHistoryComplete]=useState(false);
  const [receivedNotes,setReceivedNotes]=useState<readonly import('./offline-notes').BankNoteDepositResult[]>([]);
  const [openingStage, setOpeningStage] = useState<'identity' | 'history' | 'ready'>('identity');
  const [opening, setOpening] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [observedAt, setObservedAt] = useState<string | null>(null);
  const [syncPending, setSyncPending] = useState(false);
  const refreshQueued=useRef(false);
  // A native admitted observation supersedes an earlier read, including its
  // eventual error. Local Kai valuation alone does not acknowledge a remote read.
  const observationRevision=useRef(0);
  // Retry spacing measures elapsed work only. Editing the wall clock must
  // neither restart a failed read nor postpone a scheduled retry.
  const lastRead=useRef<{at:number;failed:boolean;observation:WalletObservation|null}|null>(null);
  const held = useRef<OpenIdentity | null>(null), generation = useRef(0), pending = useRef(false), openingOperation = useRef(false), hasObservation = useRef(false);
  const publishObservation = useCallback((known: WalletObservation) => {
    hasObservation.current = true; setWallet(known.wallet); setObservedAt(known.observedAt); setWalletHistory(known.history ?? []); setHistoryComplete(hasSettledAccountView(known));
  }, []);
  const localValuation = useRef<{ identity: OpenIdentity; promise: Promise<WalletObservation | null> } | null>(null);
  const refreshLocal = useCallback(() => {
    const current = held.current, ticket = generation.current;
    if (!current?.refreshLocalValuation) return Promise.resolve(null);
    if (localValuation.current?.identity === current) return localValuation.current.promise;
    const attempt = Promise.resolve().then(() => ticket === generation.current && held.current === current ? current.refreshLocalValuation!() : null).then(known => {
      if (known && ticket === generation.current && held.current === current) publishObservation(known);
      return known;
    }).catch(() => null);
    localValuation.current = { identity: current, promise: attempt };
    void attempt.finally(() => { if (localValuation.current?.promise === attempt) localValuation.current = null; }).catch(() => {});
    return attempt;
  }, [publishObservation]);
  const refresh = useCallback(async (background = false):Promise<void> => {
    const current = held.current, ticket = generation.current;
    if (!current) return;
    // A native action may have retained a newer account successor while an
    // earlier remote read is still pending. Paint that result immediately.
    const known = current.knownWallet?.();
    if (known) publishObservation(known);
    if (background) await refreshLocal();
    if (ticket !== generation.current || held.current !== current) return;
    // Automatic returns reuse a healthy head's deadline. Explicit Refresh and
    // recorded actions still enter the same request/revision choreography.
    const age=lastRead.current?performance.now()-lastRead.current.at:60_000;
    if(background&&hasSettledAccountView(current.knownWallet?.()??null)&&lastRead.current&&age>=0&&age<60_000)return;
    if(pending.current){if(!background){refreshQueued.current=true;setBusy(true);}return;}
    pending.current = true; if (!background) setBusy(true);
    let automatic=background;
    try {
      do{
        refreshQueued.current=false;
        const attempt={at:performance.now(),failed:false,observation:null as WalletObservation|null},revision=observationRevision.current;lastRead.current=attempt;
        try{const value=await current.readWallet();if(ticket===generation.current&&!refreshQueued.current&&revision===observationRevision.current){const observed=current.knownWallet?.();hasObservation.current=true;setWallet(value);setObservedAt(observed?.observedAt??new Date().toISOString());setWalletHistory(observed?.history??[]);setHistoryComplete(hasSettledAccountView(observed??null));setError(null);setSyncPending(false);}}
        catch(cause){attempt.failed=true;if(ticket===generation.current&&!refreshQueued.current&&revision===observationRevision.current){attempt.observation=current.knownWallet?.()??null;setSyncPending(true);if((!automatic||!hasObservation.current)&&attempt.observation?.source!=='account-genesis')setError(walletReadMessage(cause,hasObservation.current));}}
        // Only an explicit request is queued behind an in-flight read.
        automatic=false;
      }while(ticket===generation.current&&held.current===current&&refreshQueued.current);
    }
    finally { if (ticket === generation.current) { pending.current = false; setBusy(false); } }
  }, [publishObservation, refreshLocal]);
  const entering = useRef<OpenIdentity | null>(null);
  const accept = useCallback(async (next: OpenIdentity, ticket: number, resume = false, reusePrepared = false) => {
    if (ticket !== generation.current) { next.dispose(); return; }
    entering.current = next;
    setOpeningStage('history');
    try {
      const provisionalUid = next.knownWallet?.()?.wallet.userId;
      // Open the existing local readers alongside restore. Account entry never
      // waits for a network balance, a market quote or a chat session.
      if(!next.freshAccount&&(provisionalUid||next.walletReceivingAddress?.())){
        void next.readHeldDeposits?.().catch(()=>{});
        void next.connectedCurrencyReceipts?.read().catch(()=>{});
      }
      const preloading=provisionalUid?preloadPrivateHistory(next,provisionalUid):null;
      // PBI already admitted and prepared this exact account before saving
      // custody. Reuse its complete frame rather than valuing it a second time.
      const prepared = reusePrepared ? next.knownWallet?.() ?? null : null;
      const known = prepared && (hasSettledAccountView(prepared) || (resume && prepared.history?.length))
        ? prepared : await next.prepareAccountView(resume ? {resume:true} : undefined);
      if (ticket !== generation.current) { next.dispose(); return; }
      // The account chart is already settled. Only a direct Ledger entry
      // needs cached private rows for its first frame.
      const retainedRows=preloading&&provisionalUid===known.wallet.userId?preloading:preloadPrivateHistory(next,known.wallet.userId);
      if (parseRoute(location.hash).panel === 'ledger') await retainedRows;
      if (ticket !== generation.current) { next.dispose(); return; }
      held.current?.dispose(); held.current = next; pending.current = false;refreshQueued.current=false;
      lastRead.current=null;
      setReceivedNotes(next.knownReceivedNotes?.()??[]);
      // Check the exact observation once. Held history can contain many rows.
      const complete = hasSettledAccountView(known);
      // One React commit: no admitted account shell with an absent chart.
      hasObservation.current = true; setWallet(known.wallet); setObservedAt(known.observedAt); setWalletHistory(known.history ?? []); setHistoryComplete(complete);
      setError(null); setSyncPending(false); setOpeningStage('ready'); setIdentity(next); setOpening(false); setBusy(false);
      if(resume&&!complete&&known.history?.length){
        // Same source preparation as before, after the retained account has
        // opened. A slow source cannot hold the saved account at halfway.
        setTimeout(()=>{
          if(ticket!==generation.current||held.current!==next)return;
          void next.prepareAccountView().then(prepared=>{
            if(ticket===generation.current&&held.current===next)publishObservation(next.knownWallet?.()??prepared);
          }).catch(()=>{/* Keep the retained frame when optional history is unavailable. */});
        },0);
      }
    } catch (cause) { next.dispose(); throw cause; }
    finally { if (entering.current === next) entering.current = null; }
  }, [publishObservation]);
  useEffect(() => {
    let alive = true;
    const ticket = generation.current;
    void custody.restoreNativeIdentity().then(async next => {
      if (!alive) { next?.dispose(); return; }
      if (next) await accept(next, ticket, true); else setOpening(false);
    }).catch(cause => { if (alive) { setOpening(false); setError(cause instanceof Error ? cause.message : 'Your account could not be opened. Your Identity Record is unchanged.'); } });
    const foreground = () => alive && document.visibilityState === 'visible' && location.pathname === '/' && Boolean(held.current);
    let wakeQueued = false;
    const wake = () => {
      if (!foreground() || wakeQueued) return;
      wakeQueued = true;
      queueMicrotask(() => { wakeQueued = false; if (foreground()) void refresh(true); });
    };
    const returnToBank = () => {
      if (!foreground()) return;
      const known=held.current?.knownWallet?.();
      // Returning to an already-held view is not a source-change signal.
      // Reuse its admitted frame and existing local Kai valuation; the normal
      // source timer, connectivity wakes and recorded actions still reconcile.
      const last=lastRead.current,age=last?performance.now()-last.at:0;
      const failedHere=last?.failed&&last.observation===known&&age>=0&&age<60_000;
      if(known&&(hasSettledAccountView(known)||failedHere)){publishObservation(known);void refreshLocal();}
      else wake();
    };
    const delay=()=>{const age=lastRead.current?performance.now()-lastRead.current.at:60_000;return lastRead.current&&age>=0&&age<60_000?60_000-age:60_000;};
    let timer=setTimeout(function poll(){wake();timer=setTimeout(poll,delay());},delay());
    const localTimer = setInterval(() => { if (foreground()) void refreshLocal(); }, 1_000);
    const repaint = () => { const current=held.current,known = current?.knownWallet?.(); if (current) setReceivedNotes(current.knownReceivedNotes?.()??[]); if (known) { observationRevision.current++; hasObservation.current=true; setWallet(known.wallet); setObservedAt(known.observedAt); setWalletHistory(known.history ?? []); setHistoryComplete(hasSettledAccountView(known)); setError(null); setSyncPending(false); } };
    const paymentRecorded=(event:Event)=>{const current=held.current,detail=(event as CustomEvent).detail;if(current&&detail?.identityDigest===current.binding.artifactSha256)void refresh();};
    addEventListener('bankeiz:wallet-send-recorded',paymentRecorded);
    addEventListener('bankeiz:account-observation', repaint);
    const reconnect=()=>{if(lastRead.current?.failed)lastRead.current=null;wake();};
    addEventListener('online',reconnect);
    const wakeEvents = ['focus', 'pageshow'] as const;
    for (const event of wakeEvents) addEventListener(event, wake);
    const navigationEvents=['popstate','receiz-bank:surface'] as const;
    for(const event of navigationEvents)addEventListener(event,returnToBank);
    document.addEventListener('visibilitychange', wake);
    return () => { alive = false; entering.current?.dispose(); held.current?.dispose(); held.current = null; generation.current++; clearTimeout(timer); clearInterval(localTimer);removeEventListener('bankeiz:wallet-send-recorded',paymentRecorded); removeEventListener('bankeiz:account-observation', repaint); removeEventListener('online',reconnect); for (const event of wakeEvents) removeEventListener(event, wake);for(const event of navigationEvents)removeEventListener(event,returnToBank); document.removeEventListener('visibilitychange', wake); };
  }, [accept, refresh, refreshLocal, publishObservation, custody]);
  const open = async (operation: (identityPrepared:()=>void) => Promise<OpenIdentity>, reusePrepared = false) => {
    if (openingOperation.current) return;
    openingOperation.current = true; const ticket = generation.current; setOpeningStage('identity'); setBusy(true); setError(null);
    try {
      const next = await operation(()=>{if(ticket===generation.current)setOpeningStage('history');});
      if (ticket !== generation.current) { next.dispose(); return; }
      // Prepare the full visible account before publishing the admitted identity.
      await accept(next, ticket, reusePrepared, reusePrepared);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Your ID could not be opened.'); }
    finally { openingOperation.current = false; if (!held.current) setBusy(false); }
  };
  const create = (consent: boolean) => open(() => custody.createNativeIdentity(consent));
  const pbi = () => open(async identityPrepared => {
    try {
      const pbiAccount=await import('./pbi-account');
      return await pbiAccount.openPbiAccount(true,identityPrepared,{allowRegistration:true});
    }
    catch (cause) {
      const code = cause instanceof Error ? cause.message : '';
      throw Error(code === 'PBI_EXISTING_IDENTITY_HELD' ? 'This device already holds an Identity Record. Open that account to connect a passkey.'
        : code === 'passkey_cancelled' ? 'Passkey sign-in was cancelled.'
        : ['PBI_BROWSER_UNAVAILABLE','PBI_RELATED_ORIGIN_UNAVAILABLE'].includes(code)
          ? 'This browser cannot use this passkey here. Use your Identity Record to sign in.'
          : 'Passkey sign-in could not finish. Try again or use your Identity Record.');
    }
  }, true);

  const importId = (file: File, phrase: string, consent: boolean) => open(() => custody.importNativeIdentity(file, phrase, consent));
  const forget = async () => {
    const current=held.current;
    if(current){
      // Withdrawing an unsent funding approval is local. An unknown submitted
      // transfer and any pending Note credit still reach the custody guard.
      const sends=await current.walletSend?.(),send=await sends?.status();
      if(send?.status==='funding')await sends!.cancelFunding(send.clientNonce);
      const checkout=await current.hostedCheckout?.();if(checkout){await checkout.ready;await checkout.back();}
      await current.cancelUnsentNotes?.();
      if(held.current!==current)throw Error('Your device identity changed. Reopen this action.');
    }
    await forgetPushSubscription().catch(()=>{});await custody.forgetDeviceIdentity();
    entering.current?.dispose();held.current?.dispose();held.current=null;generation.current++;pending.current=false;hasObservation.current=false;
    lastRead.current=null;
    setIdentity(null);setWallet(null);setWalletHistory([]);setReceivedNotes([]);setHistoryComplete(false);setObservedAt(null);setOpeningStage('identity');setOpening(false);setBusy(false);setSyncPending(false);
  };
  return { identity, wallet, walletHistory, receivedNotes, historyComplete, opening, openingStage, busy, error, observedAt, syncPending, refresh, create, pbi, importId, forget };
}
