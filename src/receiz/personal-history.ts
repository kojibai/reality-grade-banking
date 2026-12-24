import {applyLedgerFundingContext} from './ledger-funding-context';
import type { ReceizIdentityAccountProjection } from '@receiz/sdk';
import { mergePublicRecords, type PublicRecord } from './public-network';
import {projectAccountHistoryRecords} from './account-history-direction';
import {calculateWalletFundingAttributions,walletAttributionFitsRecord} from './ledger-wallet-fifo';
function object(value: unknown): Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
const calendarDate = (value: unknown) => typeof value === 'string' && value.length <= 64 && Number.isFinite(Date.parse(value)) ? value : null;
export interface PersonalHistory { records: PublicRecord[]; completeAtSealedHead: boolean; available: boolean; awaitingAccountBinding?: boolean; }
// Called only with the projection held by an SDK-admitted Identity Seal. Never public lookup/filtering.
export function projectPersonalHistory(projection: ReceizIdentityAccountProjection, boundAccountUid?: string): PersonalHistory {
  if (projection.authority !== 'verified-identity-portable-state' || !projection.portableStateVerified) return { records: [], completeAtSealedHead: false, available: false };
  const state = object(projection.verifiedState), account = object(state.account);
  if (!projection.owner.uid || typeof account.userId !== 'string' || !account.userId) throw new Error('The carried history has no account placement.');
  // Local key ownership and global account placement are separate native coordinates.
  // A foreign placement may be opened only after continuation + protected wallet read bind it.
  if (boundAccountUid && account.userId !== boundAccountUid) throw new Error('The carried history belongs to a different account.');
  if (!boundAccountUid && account.userId !== projection.owner.uid) return { records: [], completeAtSealedHead: false, available: false, awaitingAccountBinding: true };
  const actions = object(state.ledger ?? state.actionLedger), wallet = object(state.wallet);
  const entries = actions.entries ?? state.actionLedgerEntries ?? state.ledgerActions;
  const appointments = new Map<string, NonNullable<PublicRecord['appointment']>>();
  const actionRows = Array.isArray(entries) ? entries.map((raw, index) => {
    const row = object(raw), payload = object(row.payload), id = row.entryHash ?? row.entry_hash ?? row.id ?? `carried-action-${index}`, actionKind = row.actionKind ?? row.action_kind;
    if (typeof id === 'string' && typeof actionKind === 'string' && actionKind.startsWith('calendar.event.')) {
      const event = object(payload.calendarEvent), command = object(payload.calendarOwnerCommand), values = command.schema === 'receiz.calendar-owner-command.v1' ? object(command.values) : event;
      const scheduledFor = values.kind === 'appointment' ? calendarDate(values.start_at ?? values.startAt) : null;
      if (scheduledFor) appointments.set(id, { scheduledFor, createdAt: calendarDate(event.createdAt) });
    }
    return { ...row, id, actionKind, ...(typeof actionKind==='string'&&actionKind.startsWith('asset.')?{
      entryHash:row.entryHash??row.entry_hash,nativeAssetSourceSha256:payload.sourceSha256,
      ...(actionKind==='asset.send-ownership'&&payload.recipientAccountId===account.userId?{subjectUserId:account.userId}:{})
    }:{}), occurredAt: row.occurredAt ?? row.occurred_at, pulse: row.kaiPulse ?? row.kai_pulse, kaiUpulse: row.kaiUpulse ?? row.kai_upulse, summary: payload.summary ?? payload.title ?? actionKind, amountUsdCents: payload.amountUsdCents };
  }) : [];
  const ledgerEntries = wallet.ledgerEntries ?? state.walletLedgerEntries;
  const attributions=calculateWalletFundingAttributions(ledgerEntries,String(account.userId),projection.completeAtSealedHead&&(!Array.isArray(ledgerEntries)||wallet.ledgerEntryCount===undefined||wallet.ledgerEntryCount===ledgerEntries.length));
  const walletRows:Record<string,unknown>[] = Array.isArray(ledgerEntries) ? ledgerEntries.map(raw => { const row = object(raw); return { ...row, id: row.id, kind: row.entry_kind ?? row.kind, summary: row.description ?? row.entry_kind, createdAt: row.created_at ?? row.createdAt, pulse: row.kai_pulse ?? row.pulse, kaiUpulse: row.kai_upulse ?? row.kaiUpulse, amountUsdCents: row.amount_usd_cents ?? row.amountUsdCents, amountPhiMicro:row.amount_phi_micro??row.amountPhiMicro, proofBundle: row.proof_bundle ?? row.proofBundle }; }) : [];
  const transfers = wallet.chatTransfers ?? state.walletChatTransfers;
  const transferRows = Array.isArray(transfers) ? transfers.map(raw => { const row = object(raw); const sent = row.sender_user_id === account.userId; if (!sent && row.recipient_user_id !== account.userId) return null; return { ...row, id: `transfer:${row.id}`, transferId:row.id, kind: 'transfer', summary: sent ? 'Payment sent' : 'Payment received', createdAt: row.created_at, pulse: row.kai_pulse, kaiUpulse: row.kai_upulse, amountUsdCents: row.amount_usd_cents, amountPhiMicro: row.amount_phi_micro ?? row.amountPhiMicro, usdPerPhiMicrocents: row.usd_per_phi_microcents ?? row.usdPerPhiMicrocents, transactionHref:row.transactionHref??row.transaction_href,proofBundle:row.proofBundle??row.proof_bundle,sender:row.sender,recipient:row.recipient }; }).filter(Boolean) : [];
  const byLedgerId=new Map(walletRows.map(row=>[String(row.id),row]));
  const activityRows: Record<string, unknown>[] = Array.isArray(wallet.activityEvents) ? wallet.activityEvents.map(raw => {
    const row = object(raw), prior=row.kind==='wallet_ledger_entry'&&typeof row.id==='string'&&row.id.startsWith('wallet_ledger:')?byLedgerId.get(row.id.slice('wallet_ledger:'.length)):undefined;
    // Both representations are carried by this same admitted account. Keep
    // the exact row's origin operands when pagination exports a thinner event,
    // but never join evidence across contradictory money/time coordinates.
    const agrees=prior&&['amountUsdCents','amountPhiMicro','pulse','kaiUpulse','direction'].every(key=>prior[key]==null||row[key]==null||String(prior[key])===String(row[key]));
    return { ...(agrees?prior:{}), ...row, ...(agrees?{metadata:{...object(prior.metadata),...object(row.metadata)}}:{}), summary: row.summary ?? row.ledgerEntryKind ?? row.kind };
  }) : [];
  // The native wallet ledger route derives wallet_ledger:<row.id> from legacy rows.
  // Prefer that exact current event ID without collapsing other public/source witnesses.
  const representedLedgerIds = new Set(activityRows.filter(row => row.kind === 'wallet_ledger_entry' && typeof row.id === 'string' && row.id.startsWith('wallet_ledger:')).map(row => String(row.id).slice('wallet_ledger:'.length)));
  const legacyRows:Record<string,unknown>[]=[];
  for(const row of walletRows){
    if(representedLedgerIds.has(String(row.id)))continue;
    // Match Receiz walletLedgerActivityKindFromRow and its event ID. Normalize
    // only the local display copy, never manufacture a quote or credit count.
    if(typeof row.id==='string'&&row.id&&row.user_id===account.userId&&row.direction==='debit'&&
       (row.ledgerEntryKind==null||row.ledgerEntryKind==='ai_credit_purchase')){
      const source=object(row.metadata).source;
      if(row.kind==='ai_credit_purchase'||row.kind==='admin_adjustment'&&
         (source==='ai_usage_credit_reserve_purchase'||source==='ai_usage_credit_balance_purchase')){
        row.id='wallet_ledger:'+row.id;
        row.kind='wallet_ledger_entry';
        row.ledgerEntryKind='ai_credit_purchase';
      }
    }
    legacyRows.push(row);
  }
  const byTransfer=new Map(Array.isArray(ledgerEntries)?ledgerEntries.flatMap(raw=>{const row=object(raw),attribution=attributions.get(String(row.id));return row.direction==='debit'&&typeof row.chat_transfer_id==='string'&&attribution?[[row.chat_transfer_id,attribution]as const]:[];}):[]);
  return { records: mergePublicRecords(projectAccountHistoryRecords('actions',actionRows,String(account.userId)), mergePublicRecords(projectAccountHistoryRecords('wallet',[...legacyRows, ...transferRows],String(account.userId)), projectAccountHistoryRecords('wallet',activityRows,String(account.userId)))).map(record=>{const attribution=record.source==='wallet'?(attributions.get(record.sourceId.replace(/^wallet_ledger:/,''))??byTransfer.get(record.evidence.transferId??record.sourceId.replace(/^transfer:/,''))):undefined;
   const bound=attribution&&walletAttributionFitsRecord(attribution,record,byTransfer.has(record.evidence.transferId??''));
   const enriched=applyLedgerFundingContext(record,wallet.fundingContexts??state.walletFundingContexts);
   const appointment=record.source==='actions'?appointments.get(record.sourceId):undefined;
   return {...enriched,authority:'account-source-projection',origin:'identity-carried',...(appointment?{appointment}:{}),...(bound?{details:{...enriched.details,fundingAttribution:attribution as unknown as NonNullable<PublicRecord['details']>,...(record.evidence.transferId?{fundingTransferId:record.evidence.transferId}:{})}}:{})};}), available: true, completeAtSealedHead: projection.completeAtSealedHead };
}
