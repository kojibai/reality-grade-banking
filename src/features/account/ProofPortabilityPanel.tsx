import { useEffect, useRef, useState } from 'react';
import { Download, FileCheck2, Upload } from 'lucide-react';
import type { OpenIdentity } from '../../receiz/native-identity';
import type { ProofLibrary, ProofReview, ProofSummary } from '../../receiz/proof-library';
import { AccountProofDetails } from '../../components/AccountProofDetails';
import { AccountProofPanel } from './AccountProofPanel';

function save(value: { bytes: Uint8Array; filename: string }) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(value.bytes)], { type: 'application/octet-stream' }));
  const link = document.createElement('a'); link.href = url; link.download = value.filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function failure(cause: unknown): string {
  const code = cause instanceof Error ? cause.message : '';
  if (/IDENTITY|OWNER|belongs to a different/u.test(code)) return 'Open the matching Receiz ID before importing these proofs.';
  if (code === 'PROOF_BACKUP_ACCOUNT_SOURCE_REQUIRED') return 'The verified balance and complete transaction history could not be opened. No full backup was saved.';
  if (/PROOF_BACKUP_SOURCE_REQUIRED/u.test(code)) return 'No retained proof originals were available for this backup. No empty file was downloaded.';
  if (/CAPACITY/u.test(code)) return 'This collection exceeds the supported proof storage or file limits. Keep your original files; nothing was imported.';
  if (/CAPACITY|INVALID|DIGEST|MISMATCH/u.test(code)) return 'This file could not be verified as a complete supported proof. Choose the original file and try again.';
  return 'The proof could not be verified or retained. Your existing originals are unchanged. Keep this file and try again.';
}
export function ProofPortabilityPanel({ identity }: { identity: OpenIdentity }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  const [inspectedStatement, setInspectedStatement] = useState<string | null>(null);
  const [review, setReview] = useState<ProofReview | null>(null), [archive, setArchive] = useState<readonly ProofSummary[]>([]);
  const api = useRef<ProofLibrary | null>(null), generation = useRef(0), running = useRef(false);
  useEffect(() => {
    generation.current++; api.current = null; running.current = false;
    setBusy(false); setError(''); setNotice(''); setRecoveryAvailable(false); setReview(null); setInspectedStatement(null); setArchive([]);
    return () => { generation.current++; };
  }, [identity]);
  const library = async (ticket: number) => {
    if (!identity.proofLibrary) throw Error('PROOF_LIBRARY_UNAVAILABLE');
    if (api.current) return api.current;
    const value = await identity.proofLibrary();
    if (generation.current !== ticket) throw Error('PROOF_IDENTITY_CHANGED');
    return api.current = value;
  };
  const run = async (work: (lib: ProofLibrary, current: () => boolean) => Promise<void>) => {
    if (running.current) return;
    const ticket = generation.current, current = () => generation.current === ticket;
    running.current = true; setBusy(true); setError(''); setNotice('');
    try { const lib = await library(ticket); if (current()) await work(lib, current); }
    catch (cause) { if (current()) setError(failure(cause)); }
    finally { if (current()) { running.current = false; setBusy(false); } }
  };
  if (!identity.proofLibrary) return null;
  return <details className="identity-import proof-portability"><summary>Account proofs &amp; receipts</summary>
    <AccountProofPanel identity={identity} />
    <div className="proof-private-heading">Private evidence archive</div>
    <p className="body-copy small-copy">Save your verified balance and complete transaction history with the Originals and receipts held on this device. Keep this private file with your Identity Record.</p>
    <button className="secondary-button" disabled={busy} onClick={() => void run(async (lib, current) => {
      setRecoveryAvailable(false);
      const backup = await lib.exportBackup({ requireAccountSource: true }).catch(cause => {
        if (current() && cause instanceof Error && cause.message === 'PROOF_BACKUP_ACCOUNT_SOURCE_REQUIRED') setRecoveryAvailable(true);
        throw cause;
      });
      if (!current()) return;
      try {
        const seal = identity.sealRecordExport;
        if (!seal) throw Error('PROOF_EXPORT_SEAL_REQUIRED');
        const { proofBackupFile } = await import('../../receiz/proof-backup-file');
        const file = await proofBackupFile(backup, identity.binding.artifactOwnerReceizId, seal, () => {
          if (!current()) throw Error('PROOF_IDENTITY_CLOSED');
        });
        if (!current()) return;
        save(file);
        setNotice('Private backup saved with the verified balance, complete transaction history and available proof objects.');
      } catch (cause) {
        if (!current()) return;
        if (cause instanceof Error && cause.message === 'PROOF_BACKUP_SOURCE_REQUIRED') throw cause;
        setRecoveryAvailable(true);
        setError('The backup could not be sealed. You can still save the recovery archive with its individual proof originals.');
      }
    })}><Download size={16} />Save private proof backup</button>
    {recoveryAvailable && <>
      <p className="body-copy small-copy">A recovery archive saves the available proofs. It can omit the full balance and transaction statement.</p>
      <button className="text-button" disabled={busy} onClick={() => void run(async (lib, current) => {
        const backup = await lib.exportBackup();
        if (!current()) return;
        save(backup);
        setNotice('Recovery archive saved. Each proof can be verified separately.');
      })}><Download size={16} />Save available proofs</button>
    </>}
    <label className={`secondary-button proof-import-choice${busy ? ' disabled' : ''}`}><Upload size={16} />Import backup or proof<input type="file" aria-label="Proof backup or recovery file" disabled={busy} accept=".json,.receiz,.receizbundle,.png,.svg,.zip,.jpg,.jpeg,.webp,.pdf" onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; setReview(null);
      setInspectedStatement(null);
      void run(async (lib, current) => {
        const value = await lib.inspect(file);
        if (!current()) return;
        setReview(value);
        if (value.accountStatements?.length === 1) setInspectedStatement(value.accountStatements[0].sourceDigest);
      });
    }} /></label>
    <p className="body-copy small-copy">The backup contains private proof data. Save it somewhere secure. Your Identity Record is backed up separately; signing keys, unlock phrases, pending payments and hardware-bound note custody are not included.</p>
    {review && <section className="proof-import-review" aria-label="Verified proof import review">
      <div className="section-heading"><h3><FileCheck2 size={17} />{review.items.length} verified {review.items.length === 1 ? 'proof' : 'proofs'}</h3><span className="muted">{(review.totalBytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 0 })} KB</span></div>
      <ul className="proof-import-items">{review.items.map(item => <li key={item.digest}><strong>{item.title}</strong><span>{item.filename}</span>{item.operationId && <code>{item.operationId}</code>}</li>)}</ul>
      {review.accountStatements?.length ? review.accountStatements.map(statement => <details
        key={statement.sourceDigest}
        className="account-proof-evidence"
        open={inspectedStatement === statement.sourceDigest}
        onToggle={event => {
          if (event.currentTarget.open) setInspectedStatement(statement.sourceDigest);
          else setInspectedStatement(selected => selected === statement.sourceDigest ? null : selected);
        }}
      >
        <summary>Balance and history · ☤KAI {statement.statement.checkpoint.kaiUPulse}</summary>
        {inspectedStatement === statement.sourceDigest && <AccountProofDetails proof={statement} />}
      </details>) : <p className="body-copy small-copy">This archive carries individual proofs. It has no account statement to verify the balance or full transaction history.</p>}
      <p className="body-copy small-copy">Import saves the exact proofs on this device. A carried account statement can restore its verified history.</p>
      <button className="primary-button" disabled={busy || !review.items.length} onClick={() => void run(async (lib, current) => {
        const result = await lib.retain(review); if (!current()) return;
        const history = result.accountHistory === 'restored' ? ' Verified account history restored.' : result.accountHistory === 'retained' ? ' Account originals saved as evidence; the current account view is unchanged.' : '';
        setReview(null); setNotice(`${result.added} ${result.added === 1 ? 'proof imported' : 'proofs imported'}${result.alreadyHeld ? ` · ${result.alreadyHeld} already held` : ''}.${history}`);
        try { const held = await lib.list(); if (current()) setArchive(held); }
        catch { if (current()) setError('Import saved. The evidence list could not reopen; keep your original backup.'); }
      })}>Import verified proofs</button>
      <button className="text-button" disabled={busy} onClick={() => setReview(null)}>Cancel import</button>
    </section>}
    <button className="text-button" disabled={busy} onClick={() => void run(async (lib, current) => { const held = await lib.list(); if (current()) { setArchive(held); if (!held.length) setNotice('No imported receipts or recovery proofs held yet.'); } })}>Saved receipts &amp; recovery proofs</button>
    {archive.length > 0 && <ul className="proof-import-items proof-archive" aria-label="Saved proof evidence">{archive.map(item => <li key={item.digest}><strong>{item.title}</strong><span>{item.filename}</span><button className="text-button" disabled={busy} onClick={() => void run(async (lib, current) => { const original = await lib.exportProof(item.digest); if (current()) save(original); })}><Download size={14} />Save original</button></li>)}</ul>}
    {busy && <p className="body-copy small-copy" role="status">Verifying original sources on this device…</p>}
    {notice && <p className="body-copy small-copy" role="status">{notice}</p>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </details>;
}
