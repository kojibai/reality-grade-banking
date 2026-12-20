import { useEffect, useMemo, useRef, useState } from 'react';
import {ledgerDisplayPulse} from '../../receiz/public-ledger-continuity';
import {restoreDisplayKai} from '../../receiz/display-kai';
import { indexLedgerValues,sameLedgerValueInputs,type LedgerValueIndex } from '../../receiz/ledger-value';
import {readMarketDisplaySource,retainedMarketDisplaySource,useMarketDisplaySource} from '../../receiz/market-projection/display-source';
import {preparedBankCatalogEnabled,preparedBankCatalogState} from '../../receiz/prepared-bank-catalog';

const refreshInterval=60_000;

/** One existing public projection for the ledger, with no original-file requests per row. */
export function useLedgerValueSource(active: boolean) {
  const source=useMarketDisplaySource(active),[pulse,setPulse]=useState(0);
  const bank=preparedBankCatalogState(),bankOwnsRefresh=preparedBankCatalogEnabled()&&(bank.value??bank.carried)?.seed.catalog.complete===true;
  const heldIndex=useRef<LedgerValueIndex|null>(null),heldValue=useRef<LedgerValueIndex|null>(null);
  const lastLiveRead=useRef<{at:number;failed:boolean}|null>(null);
  useEffect(()=>{
    if(!active)return;
    // Reuse the verified reader without loading the full client or requesting
    // a head. A cold reader leaves the selected projection's own pulse intact.
    let alive=true;
    const tick=()=>{if(alive&&document.visibilityState==='visible')setPulse(ledgerDisplayPulse);};
    void restoreDisplayKai().then(tick,()=>{});
    const timer=setInterval(tick,1000);
    return()=>{alive=false;clearInterval(timer);};
  },[active]);
  useEffect(() => {
    // The complete selected Bank family already has its own bounded refresh
    // owner. A separate capitalization reply cannot replace that operand.
    if (!active || bankOwnsRefresh) return;
    const controller = new AbortController(); let pending = false;
    const read = async (path: string, live: boolean) => {
      if (controller.signal.aborted || live && (pending || navigator.onLine===false)) return;
      const attempt=live?{at:Date.now(),failed:false}:null;
      if (attempt) { pending = true; lastLiveRead.current=attempt; }
      try {
        await readMarketDisplaySource(path);
      } catch { if(attempt)attempt.failed=true; /* A missing projection leaves the carried source value visible. */ }
      finally { if (live) pending = false; }
    };
    if(!retainedMarketDisplaySource())void read('/receiz-public-capitalization.json', false);
    const age=lastLiveRead.current?Date.now()-lastLiveRead.current.at:refreshInterval;
    const resume=lastLiveRead.current&&!lastLiveRead.current.failed&&age>=0&&age<refreshInterval;
    if(!resume)void read('/api/bank/public-market/capitalization', true);
    const refresh = () => { if (document.visibilityState === 'visible') void read('/api/bank/public-market/capitalization', true); };
    // A retained return resumes the existing deadline rather than restarting
    // its read or delaying the next update by another full interval.
    let timer=setTimeout(function poll(){refresh();timer=setTimeout(poll,refreshInterval);},resume?refreshInterval-age:refreshInterval);
    window.addEventListener('online', refresh);
    return () => { controller.abort(); clearTimeout(timer); window.removeEventListener('online', refresh); };
  }, [active,bankOwnsRefresh]);
  const index=useMemo(()=>{if(!source)return null;if(!heldIndex.current||!sameLedgerValueInputs(heldIndex.current.source,source))heldIndex.current=indexLedgerValues(source);return heldIndex.current;},[source]);
  return useMemo(()=>{
    if(!active)return heldValue.current;
    // The source subscription pauses under another tab. Resuming it with
    // identical operands must not invalidate all visible memoized rows.
    const evaluationPulse=source?Math.max(pulse,source.serverPulse):pulse;
    const held=heldValue.current;
    if(held&&held.source===source&&held.evaluationPulse===evaluationPulse)return held;
    const next=index&&source?{...index,source,evaluationPulse}:null;
    heldValue.current=next;return next;
  },[active,index,pulse,source]);
}
