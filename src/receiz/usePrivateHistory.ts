import { useCallback, useEffect, useRef, useState } from 'react';
import type { OpenIdentity } from './native-identity';
import { savePrivateHistoryCache, type PrivateHistoryCache } from './identity-vault';
import { appendOlderWalletRecords, mergePublicRecords } from './public-network';
import { privateHistoryFailureCode, appendPrivateLedgerPage } from './private-history';
import { peekPrivateHistory, preloadPrivateHistory, updatePrivateHistory } from './private-history-restore';
export function usePrivateHistory(identity: OpenIdentity | null, walletUid: string | undefined, active: boolean, viewingHistory=false) {
  // The same bound UID used for currency delivery survives a cold wallet render.
  // Reuse its local projection when Wallet arrives, including while offline.
  const accountUid=walletUid??identity?.walletReceivingAddress?.()??undefined;
  const [frame, setCache] = useState<{ identity: OpenIdentity; accountUid: string; value: PrivateHistoryCache } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [failureCode, setFailureCode] = useState<string | null>(null);
  const refreshQueued=useRef(false);
  const [currency,setCurrency]=useState({busy:false,more:false,error:false});
  const currencyRead=useRef({pending:false,cursor:null as string|null,seen:new Set<string>(),retry:undefined as string|undefined});
  // Keep only the last successfully saved head for exact repeat comparison.
  const committedHead=useRef<string|null>(null);
  const lastHeadRead=useRef<{at:number;failed:boolean}|null>(null);
  const held = useRef<PrivateHistoryCache | null>(null), generation = useRef(0), pending = useRef(false), paused = useRef(false), seen = useRef(new Set<string>()), restoring = useRef(Promise.resolve()), scope = useRef({ identity, accountUid });
  useEffect(() => {
    const ticket = ++generation.current; scope.current = { identity, accountUid };
    currencyRead.current={pending:false,cursor:null,seen:new Set(),retry:undefined};
    setCurrency({busy:false,more:false,error:false});
    lastHeadRead.current=null;committedHead.current=null;
    const retained = peekPrivateHistory(identity, accountUid);
    held.current = retained; pending.current = false;refreshQueued.current=false; paused.current = false; seen.current.clear(); setCache(identity && accountUid && retained ? { identity, accountUid, value: retained } : null); setBusy(false); setError(null); setFailureCode(null);
    restoring.current = identity && accountUid ? preloadPrivateHistory(identity, accountUid).then(value => {
      if (ticket === generation.current && value?.accountUid === accountUid) { held.current = value; setCache({ identity, accountUid, value }); }
    }).catch(() => {}) : Promise.resolve();
    return () => { generation.current++; };
  }, [identity, accountUid]);
  useEffect(()=>{
    if(!viewingHistory||!identity||!accountUid||held.current)return;
    const ticket=generation.current;
    restoring.current=preloadPrivateHistory(identity,accountUid,true).then(value=>{
      if(ticket!==generation.current||held.current||value?.accountUid!==accountUid)return;
      held.current=value;
      setCache({identity,accountUid,value});
    });
  },[identity,accountUid,viewingHistory]);
  useEffect(()=>{
    if(!identity?.readNoteHistory||!accountUid)return;
    let alive=true,revision=0;
    const readLocal=async()=>{
      const attempt=++revision,ticket=generation.current;
      try{
        await restoring.current;
        const records=await identity.readNoteHistory!();
        if(!alive||attempt!==revision||ticket!==generation.current||!records.length)return;
        const previous=held.current;
        const value:PrivateHistoryCache={schema:'bank.private-history-cache.v1',accountUid,observedAt:previous?.observedAt??new Date().toISOString(),records:mergePublicRecords(previous?.records??[],records),nextCursor:previous?.nextCursor??null,...(previous?.pages?{pages:previous.pages}:{})};
        // Original receipts are already durable in Note custody. Painting their
        // admitted projection needs neither another vault write nor a request.
        updatePrivateHistory(identity,accountUid,value);held.current=value;setCache({identity,accountUid,value});
      }catch{/* Keep ordinary retained history visible if a receipt cannot reopen. */}
    };
    const changed=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.identityDigest===identity.binding.artifactSha256&&detail?.accountUid===accountUid)void readLocal();};
    void readLocal();addEventListener('bankeiz:note-history-recorded',changed);
    return()=>{alive=false;removeEventListener('bankeiz:note-history-recorded',changed);};
  },[identity,accountUid]);
  const read = useCallback(async (older = false, canStart?: () => boolean, retryProof = false):Promise<void> => {
    if (scope.current.identity !== identity || scope.current.accountUid !== accountUid) return;
    if (!identity?.readPrivateHistory || !accountUid || pending.current || older && paused.current) return;
    const ticket = generation.current; pending.current = true; setBusy(true);
    let attempt:{at:number;failed:boolean}|null=null;
    try {
      // Preserve already retained pages before merging a freshly read head.
      await restoring.current;
      if (ticket !== generation.current || canStart && !canStart()) return;
      const cursor = older ? held.current?.nextCursor ?? undefined : undefined;
      if (older && !cursor) return;
      if (!older) paused.current = false;
      if (cursor && seen.current.has(cursor)) throw new Error('Repeated private history cursor.');
      if (cursor) seen.current.add(cursor);
      setError(null); setFailureCode(null);
      if(!older){attempt={at:Date.now(),failed:false};lastHeadRead.current=attempt;}
      const page = await (canStart&&!retryProof
        ? identity.readPrivateHistory(cursor,'poll')
        : identity.readPrivateHistory(cursor));
      if (ticket !== generation.current) return;
      if (page.accountUid !== accountUid) throw new Error('PRIVATE_HISTORY_ACCOUNT_MISMATCH');
      if (older && page.nextCursor && (page.nextCursor === cursor || seen.current.has(page.nextCursor))) throw new Error('Repeated private history cursor.');
      // An identical authenticated page adds no evidence. Keep the existing
      // view (including later local notes) and avoid traversing the archive.
      // An identical head also preserves pagination progress. Rewinding to
      // page two would re-read and re-encrypt every completed page on wake.
      if(!older&&committedHead.current===page.sourceJson)return;
      if(!older){committedHead.current=null;seen.current.clear();}
      const previous = held.current?.accountUid === accountUid ? held.current.records : [];
      // The first page after restore always normalizes the raw snapshot.
      // A continuation starts from the previous successful merge.
      const next: PrivateHistoryCache = { schema: 'bank.private-history-cache.v1', accountUid, observedAt: new Date().toISOString(), records:
        older&&seen.current.size>1?appendOlderWalletRecords(previous,page.records):mergePublicRecords(previous,page.records),
        pages: appendPrivateLedgerPage(held.current?.pages,page,cursor??null), nextCursor: page.nextCursor };
      updatePrivateHistory(identity, accountUid, next); held.current = next; setCache({ identity, accountUid, value: next });
      try {
        const retained = await savePrivateHistoryCache(identity.binding, next,'display');
        if (ticket === generation.current && retained) {
          if(!older)committedHead.current=page.sourceJson;
          // A confirmed local receipt can arrive while this older snapshot is
          // being encrypted. Its already admitted rows remain in this frame.
          const latest=held.current,value=latest&&latest!==next?{...latest,records:mergePublicRecords(retained.records,latest.records)}:retained;
          if(updatePrivateHistory(identity,accountUid,value)){held.current=value;setCache({identity,accountUid,value});}
        }
      } catch { if (ticket === generation.current) {committedHead.current=null;setError('Activity loaded. This device could not retain it for offline access.');} }
    } catch (cause) {
      if(attempt)attempt.failed=true;
      if (ticket === generation.current) { committedHead.current=null; paused.current = true; setFailureCode(privateHistoryFailureCode(cause)); setError('Your activity could not be loaded. Retained activity stays available. Refresh to try again.'); }
    } finally { if (ticket === generation.current) { pending.current = false; setBusy(false);if(refreshQueued.current){refreshQueued.current=false;void read();} } }
  }, [identity, accountUid]);
  // Wallet payments and currency actions have independent continuations.
  // Both merge into the same account-scoped, encrypted Ledger. Neither
  // reader blocks held history or rewinds the other reader's cursor.
  const readCurrencies=useCallback(async(older=false)=>{
    const state=currencyRead.current;
    if(!viewingHistory||!identity?.readCurrencyHistory||!accountUid||state.pending||
       scope.current.identity!==identity||scope.current.accountUid!==accountUid)return;
    const ticket=generation.current;
    const cursor=older?state.cursor??undefined:state.retry;
    if(older&&!cursor)return;
    state.pending=true;
    setCurrency({busy:true,more:!!state.cursor,error:false});
    let failed=false;
    try{
      await restoring.current;
      if(ticket!==generation.current)return;
      const page=await identity.readCurrencyHistory(cursor);
      if(ticket!==generation.current)return;
      if(!cursor)state.seen.clear();
      if(page.accountUid!==accountUid||page.nextCursor&&(page.nextCursor===cursor||state.seen.has(page.nextCursor)))
        throw Error('PRIVATE_HISTORY_PAGE_INVALID');
      const prior=held.current;
      const records=mergePublicRecords(prior?.records??[],page.records);
      if(records!==prior?.records&&page.records.length){
        const value:PrivateHistoryCache={schema:'bank.private-history-cache.v1',accountUid,observedAt:new Date().toISOString(),
          records,nextCursor:prior?.nextCursor??null,pages:appendPrivateLedgerPage(prior?.pages,page,'currency_'+(cursor??'head'))};
        held.current=value;updatePrivateHistory(identity,accountUid,value);setCache({identity,accountUid,value});
        const retained=await savePrivateHistoryCache(identity.binding,value,'display');
        if(ticket!==generation.current)return;
        if(retained&&held.current===value){
          held.current=retained;updatePrivateHistory(identity,accountUid,retained);setCache({identity,accountUid,value:retained});
        }
      }
      if(page.incomplete)throw Error('PRIVATE_CURRENCY_HISTORY_INCOMPLETE');
      if(cursor)state.seen.add(cursor);
      state.cursor=page.nextCursor;state.retry=undefined;
    }catch{
      failed=true;state.retry=cursor;
    }finally{
      state.pending=false;
      if(ticket===generation.current)setCurrency({busy:false,more:!!state.cursor,error:failed});
    }
  },[accountUid,identity,viewingHistory]);
  useEffect(()=>{if(active)void readCurrencies();},[active,readCurrencies]);
  const refresh = useCallback(async()=>{
    if(scope.current.identity!==identity||scope.current.accountUid!==accountUid)return;
    if(pending.current){refreshQueued.current=true;return readCurrencies();}
    await Promise.all([read(),readCurrencies()]);
  },[identity,accountUid,read,readCurrencies]);
  const loadMore=useCallback(()=>viewingHistory&&currencyRead.current.cursor?readCurrencies(true):read(true),[viewingHistory,readCurrencies,read]);
  useEffect(() => {
    let alive = true, queued = false;
    const foreground = () => alive && active && Boolean(identity && accountUid) && document.visibilityState === 'visible' && location.pathname === '/';
    // Reopening the surface resumes its successful head read; older cursor
    // pages and explicit or committed-action refreshes remain independent.
    const age=()=>lastHeadRead.current?Date.now()-lastHeadRead.current.at:60_000;
    const due=()=>!held.current||!lastHeadRead.current||lastHeadRead.current.failed||age()<0||age()>=60_000;
    const canRead=()=>foreground()&&due();
    const wake = (event?:Event) => {
      if (!foreground() || queued) return;
      // Dismissing another sheet is not a connectivity change. Keep the
      // failure visible until the normal poll, recovery or explicit retry.
      if((event?.type==='popstate'||event?.type==='receiz-bank:surface')&&lastHeadRead.current?.failed&&age()>=0&&age()<60_000)return;
      queued = true;
      queueMicrotask(() => { queued = false; if (canRead()) void read(false, canRead,event?.type==='online'); });
    };
    if (canRead()) void read(false, canRead);
    const delay=()=>!due()?60_000-age():60_000;
    let timer=setTimeout(function poll(){wake();timer=setTimeout(poll,delay());},delay());
    const events = ['online', 'focus', 'pageshow', 'popstate', 'receiz-bank:surface'] as const;
    for (const event of events) addEventListener(event, wake);
    document.addEventListener('visibilitychange', wake);
    return () => { alive = false; clearTimeout(timer); for (const event of events) removeEventListener(event, wake); document.removeEventListener('visibilitychange', wake); };
  }, [active, identity, accountUid, read]);
  useEffect(()=>{const changed=(event:Event)=>{const detail=(event as CustomEvent).detail;if(identity&&detail?.identityDigest===identity.binding.artifactSha256&&detail?.accountUid===accountUid)void refresh();};addEventListener('bankeiz:wallet-send-recorded',changed);return()=>removeEventListener('bankeiz:wallet-send-recorded',changed);},[identity,accountUid,refresh]);
  const cache = frame?.identity === identity && frame.accountUid === accountUid ? frame.value : peekPrivateHistory(identity, accountUid);
  const current = scope.current.identity === identity && scope.current.accountUid === accountUid;
  return { cache, busy: current && (busy||viewingHistory&&currency.busy), error: current ? error??(viewingHistory&&currency.error?"Some currency activity could not be read. Retained entries remain available.":null) : null, failureCode: current ? failureCode : null, canLoadMore: Boolean(current&&viewingHistory&&currency.more&&!currency.error||cache?.nextCursor && (current ? !paused.current : true)), refresh, loadMore };
}
