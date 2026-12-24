import {applyLedgerFundingContext} from './ledger-funding-context';
import {readPublicCurrencyActivity,publicCurrencyActionKinds} from './currency-ledger-view';
import { type PublicRecord } from './public-network';
import {projectAccountHistoryRecords} from './account-history-direction';
export interface PrivateHistoryPage { incomplete?:boolean; accountUid: string; records: PublicRecord[]; nextCursor: string | null; origin: 'private-account'; sourceJson: string; }
export function privateHistoryPath(cursor?: string): string {
  if (cursor !== undefined && !/^[A-Za-z0-9_-]{1,2048}$/.test(cursor)) throw new Error('PRIVATE_HISTORY_CURSOR_INVALID');
  return `/api/wallet/ledger?limit=100&includeReceiz=0${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
}
// An authenticated private read is display data beneath held sealed history.
// Neither its balances nor its rows supply ownership or execution authority.
export function parsePrivateHistoryPage(input: unknown, accountUid: string): PrivateHistoryPage {
  return projectPrivatePage(input,accountUid,true);
}
function projectPrivatePage(input:unknown,accountUid:string,includeFunding:boolean,heldJson?:string):PrivateHistoryPage {
  const value = input as { ok?: unknown; accountUserId?: unknown; events?: unknown; currencyActions?:unknown; incomplete?:unknown; fundingContexts?:unknown; nextCursor?: unknown } | null;
  if (!accountUid || value?.accountUserId !== accountUid) throw new Error(value?.accountUserId === undefined ? 'PRIVATE_HISTORY_ACCOUNT_MISMATCH_BINDING_MISSING' : 'PRIVATE_HISTORY_ACCOUNT_MISMATCH');
  if (value.ok !== true || !Array.isArray(value.events) || value.events.length > 100) throw new Error('PRIVATE_HISTORY_PAGE_INVALID');
  if (value.nextCursor !== null && (typeof value.nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,2048}$/.test(value.nextCursor))) throw new Error('PRIVATE_HISTORY_CURSOR_INVALID');
  const sourceJson = heldJson ?? JSON.stringify(input);
  // Each UTF-16 code unit occupies at most three UTF-8 bytes. Only
  // measure an exact byte length when the upper bound could exceed capacity.
  const limit = 8 * 1024 * 1024;
  if (sourceJson.length > limit || (sourceJson.length * 3 > limit && new TextEncoder().encode(sourceJson).length > limit)) throw Error('PRIVATE_HISTORY_CAPACITY_EXCEEDED');
  let records:PublicRecord[];
  if(value.currencyActions!==undefined){
    const rows=value.currencyActions;
    if(value.events.length||!Array.isArray(rows)||rows.length>100||rows.some(row=>
      !row||!publicCurrencyActionKinds.includes(row.actionKind)||!readPublicCurrencyActivity(row.currency)||
      typeof row.entryHash!=='string'||!/^[a-f0-9]{64}$/.test(row.entryHash)||row.id!==row.entryHash||
      row.actorUserId!==accountUid&&!(row.actionKind==='asset.send-ownership'&&row.subjectUserId===accountUid)))
      throw Error('PRIVATE_HISTORY_PAGE_INVALID');
    records=projectAccountHistoryRecords('actions',rows,accountUid).map(record=>{
      if(record.accountFlowConflict)throw Error('PRIVATE_HISTORY_ACCOUNT_MISMATCH');
      return {...record,origin:'private-account'};
    });
  }else records=projectAccountHistoryRecords('wallet',value.events,accountUid).map(record => ({ ...(includeFunding?applyLedgerFundingContext(record,value.fundingContexts):record), origin: 'private-account' as const }));
  return { accountUid, sourceJson,records,...(value.incomplete===true?{incomplete:true}:{}), nextCursor: value.nextCursor, origin: 'private-account' };
}
/** Bounded diagnostics only: never expose a private payload, token or account ID. */
export function privateHistoryFailureCode(cause: unknown): string {
  const status = (cause as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status <= 599) return `HTTP_${status}`;
  const message = cause instanceof Error ? cause.message : '';
  if (/^PRIVATE_HISTORY_(ACCOUNT_MISMATCH(?:_BINDING_MISSING)?|PAGE_INVALID|CURSOR_INVALID)$/.test(message)) return message;
  if (message === 'Repeated private history cursor.') return 'PRIVATE_HISTORY_REPEATED_CURSOR';
  return 'PRIVATE_HISTORY_READ_UNAVAILABLE';
}

/** Retain complete responses independently of shortened display projections. */
export function appendPrivateLedgerPage(previous: readonly {cursor:string|null;json?:string}[] | undefined,page:PrivateHistoryPage,cursor:string|null){
 const pages=[...(previous??[])];if(!pages.some(value=>value.json===page.sourceJson))pages.push({cursor,json:page.sourceJson});return pages;
}
// The vault needs only direction and purpose to upgrade old display rows.
// Reopening every funding graph here duplicates work already done on admission.
type Direction=Pick<PublicRecord,'id'|'kind'|'accountFlow'|'accountFlowConflict'|'details'>;
const directions=new WeakMap<object,{accountUid:string;json?:string;records:Direction[]}>();
// A display needs the cursor and admitted direction metadata. Only the vault
// can bind this in-memory marker to a particular encrypted page and key.
export function privatePageForDisplay(page:{cursor:string|null;json?:string},accountUid:string){
 validatePrivateLedgerPages([page],accountUid);
 const summary=directions.get(page)!;
 const marker=Object.freeze({cursor:page.cursor});
 directions.set(marker,{accountUid,records:summary.records});
 return marker;
}
export function validatePrivateLedgerPages(pages:unknown,accountUid:string,onPage?:(page:{records:Direction[]})=>void):asserts pages is {cursor:string|null;json?:string}[]{
 if(!Array.isArray(pages)||pages.length>100000)throw Error('PRIVATE_HISTORY_CACHE_INVALID');
 for(const page of pages){
  if(!page||page.cursor!==null&&(typeof page.cursor!=='string'||!/^[A-Za-z0-9_-]{1,2048}$/.test(page.cursor)))throw Error('PRIVATE_HISTORY_CACHE_INVALID');
  const held=directions.get(page);
  if(held&&held.accountUid===accountUid&&held.json===page.json){onPage?.(held);continue;}
  if(typeof page.json!=='string')throw Error('PRIVATE_HISTORY_CACHE_INVALID');
  const {records}=projectPrivatePage(JSON.parse(page.json),accountUid,false,page.json);
  const summary={accountUid,json:page.json,records:records.map(({id,kind,accountFlow,accountFlowConflict,details})=>({
    id,kind,accountFlow,accountFlowConflict,details:{
      ...(typeof details?.ledgerEntryKind==='string'?{ledgerEntryKind:details.ledgerEntryKind}:{}),
      ...(typeof details?.reserveCreditKind==='string'?{reserveCreditKind:details.reserveCreditKind}:{}),
    },
  }))};
  directions.set(page,summary);onPage?.(summary);
 }
}
