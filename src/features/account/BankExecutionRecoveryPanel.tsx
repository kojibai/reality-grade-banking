import { useEffect, useRef, useState } from 'react';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { BankExecutionStatus, BankRecoveryOutcome } from '../../receiz/bank-execution-recovery';
import { BANK_RECOVERY_CONSENT } from '../../receiz/config';
import {identityRecordCopy} from '../../content/identity-record-copy.mjs';

type TerminalOutcome = Exclude<BankRecoveryOutcome, {status:'unknown'}>;
export function BankExecutionRecoveryPanel({ identity, onRefresh = () => {}, operationId, onResolved, open }: {
  identity: OpenIdentity; onRefresh?: () => void; operationId?: string;
  onResolved?: (value: TerminalOutcome) => void; open?: boolean;
}) {
  const [status, setStatus] = useState<BankExecutionStatus | null>(null);
  const [outcome, setOutcome] = useState<BankRecoveryOutcome | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const alive = useRef(false), submitting = useRef(false), generation = useRef(0);
  const callbacks = useRef({onRefresh,onResolved});
  callbacks.current = {onRefresh,onResolved};
  const notified = useRef<string|undefined>(undefined);
  function receive(id:string,value:BankRecoveryOutcome) {
    setOutcome(value);
    if(value.status==='unknown'||notified.current===id)return;
    notified.current=id;
    callbacks.current.onResolved?.(value);
    if(value.status==='committed')callbacks.current.onRefresh();
  }
  useEffect(() => {
    alive.current = true; generation.current++; submitting.current = false; let current = true;
    setStatus(null); setOutcome(null); setBusy(false); setError(''); notified.current=undefined;
    const recovery=identity.executionRecovery?.();
    let selectedId=operationId;
    const unsubscribe=recovery?.subscribe?.((id,value)=>{
      if(current&&id===selectedId)receive(id,value);
    });
    void recovery?.status().then(async value => {
      if(!current||value&&operationId&&value.operationId!==operationId)return;
      selectedId=value?.operationId;
      setStatus(value);
      // A matching result may have already settled before the sheet opened.
      if(operationId&&value&&(value.state==='committed'||value.state==='zero-write')){
        const result=await recovery.resolve(false,operationId);
        if(current&&result)receive(operationId,result);
      }
    }).catch(() => { if (current) setError('Retained transaction details could not be opened. Keep this device and try again.'); });
    return () => { current = false; alive.current = false; generation.current++; unsubscribe?.(); };
  }, [identity,operationId]);
  const check = async () => {
    if (submitting.current || !identity.executionRecovery || !status) return;
    const ticket = generation.current;
    submitting.current = true; setBusy(true); setError('');
    try {
      const value = await identity.executionRecovery().resolve(true,status.operationId);
      if (alive.current && ticket === generation.current && value) receive(status.operationId,value);
    } catch { if (alive.current && ticket === generation.current) setError('The outcome could not be read. This attempt stays retained; checking again will not send another payment.'); }
    finally { if (ticket === generation.current) { submitting.current = false; if (alive.current) setBusy(false); } }
  };
  const save = async () => {
    if (submitting.current || !identity.executionRecovery) return;
    const ticket = generation.current;
    submitting.current = true; setBusy(true); setError('');
    try {
      const original = await identity.executionRecovery().exportRecovery();
      if (!alive.current || ticket !== generation.current) return;
      if (!identity.sealRecordExport) throw Error('RECORD_PROOF_EXPORT_UNAVAILABLE');
      const file = await identity.sealRecordExport({ bytes: original.bytes, filename: original.filename, mimeType: 'application/json' });
      if (!alive.current || ticket !== generation.current) return;
      const url = URL.createObjectURL(file);
      const link = document.createElement('a'); link.href = url; link.download = file.name; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { if (alive.current && ticket === generation.current) setError('The complete recovery proof could not be verified for export. Its original remains held on this device.'); }
    finally { if (ticket === generation.current) { submitting.current = false; if (alive.current) setBusy(false); } }
  };
  if (!status && !error) return null;
  const state = outcome?.status ?? status?.state;
  return <details className="identity-import" open={open}><summary>Transaction recovery</summary>
    <p className="body-copy small-copy" role="status">{state === 'committed' ? 'This transaction committed. Its complete recovery proof is retained.' : state === 'zero-write' ? 'This attempt made no writes. A new action needs its own review.' : 'This transaction’s outcome is still being determined. Check its original reference before starting another action.'}</p>
    {status && <code className="proof-coordinate">{status.operationId}</code>}
    {state !== 'committed' && state !== 'zero-write' && <><details><summary>Read-only recovery access</summary><p className="body-copy small-copy">{identityRecordCopy(BANK_RECOVERY_CONSENT)}</p></details><p className="body-copy small-copy">Check outcome approves reading this action’s recorded result. It does not submit the action again.</p><button className="secondary-button" disabled={busy} onClick={() => void check()}>{busy ? 'Checking outcome…' : 'Check outcome'}</button></>}
    {state === 'committed' && <><button className="secondary-button" disabled={busy} onClick={() => void save()}>{busy ? 'Verifying proof…' : 'Save recovery proof'}</button><p className="body-copy small-copy">This private file contains original transaction sources. Keep it with your account backups.</p></>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </details>;
}
