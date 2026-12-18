import { closedRecord } from "./v124Contracts.js";

// These are delegated observations. Keep exact integer strings and enclosing
// originals intact. A missing lookup cannot establish a failed submission.
type Row = Readonly<Record<string, unknown>>;
type Nonce = { clientNonce: string };
type TransferParties = { conversationId: string; recipientUserId: string };
type TransferAmounts = { amountPhiMicro: string; amountUsdCents: string; usdPerPhiMicrocents: string };
type Transfer = TransferParties & TransferAmounts & { id: string; messageId: string; senderUserId: string };
type PublicNote = { noteVisibility: "public"; note: string };
type Usd = { unit: "usd"; amountUsd: string; amountPhi?: never };
type Phi = { unit: "phi"; amountPhi: string; amountUsd?: never };
export type ConnectTransferSelector = Nonce & { transferId?: string } | { transferId: string; clientNonce?: string };
export type ConnectTransferQuoteQuery = { amountUsd: string };
export type ConnectTransferCandidatesQuery = { saleDigest: string; cursor?: string };
export type ConnectPublicNoteRequest = TransferParties & Nonce & PublicNote & (Usd | Phi);
export type ConnectCancelTransferRequest = TransferParties & Nonce & Usd & (PublicNote | { note?: never; noteVisibility?: never });
export type ConnectPublicNoteResponse = {
  ok: true;
  transfer: Transfer & { senderBalancePhiMicro?: string; recipientBalancePhiMicro?: string; alreadyProcessed: boolean };
  wallet: Row;
};
export type ConnectTransferQuote = {
  ok: true; senderUserId: string; capabilities: { publicTransferNotes: true };
  quote: TransferAmounts & { settledUsdCents: string; ecosystemUsdCents: string; fundingRule: "settled_first_then_phi" };
};
export type ConnectTransferCandidates = {
  ok: true; accountUserId: string; saleDigest: string; candidates: readonly (Nonce & { transferId: string })[]; nextCursor: string | null;
};
type RecordedTransfer = {
  ok: true; found: true; transfer: Transfer & Nonce & { createdAt: string }; source: { transfer: Row; message: Row };
};
type ClosedTransfer<Reason extends string> = {
  ok: true; found: false; submission: Nonce & { status: "not-submitted"; error: Reason };
};
export type ConnectCancelTransferResponse = RecordedTransfer | (ClosedTransfer<"wallet_transfer_cancelled"> & {
  cancellation: Nonce & TransferParties & { senderUserId: string; amountUsdCents: string };
});
export type ConnectTransferObservation = ConnectCancelTransferResponse
  | (ClosedTransfer<"calendar_booking_closed"> & { booking: Row })
  | { ok: true; found: false; submission?: never };

export type ConnectMarketTradeSelector = Nonce;
type MarketOrder = { marketItemId: string } & (
  | { side: "buy"; amountUsd: string; shareQuantity?: never }
  | { side: "sell"; amountUsd: string; shareQuantity?: never }
  | { side: "sell"; shareQuantity: string; amountUsd?: never }
);
export type ConnectMarketQuoteQuery = MarketOrder & ({ side: "sell"; balance?: "omit" } | { side: "buy"; balance?: never });
export type ConnectMarketTradeRequest = MarketOrder & Nonce & { balance?: never };
type MarketObservation = { ok: true; authority: "market-observation"; actorUserId: string };
export type ConnectMarketQuote = MarketObservation & {
  observedAt: string; pulse: number; request: MarketOrder;
  item: { id: string; assetId: string | null; title: string }; position: Row | null;
  quote: { binding: "advisory"; modelVersion: string; referenceMidUsdCents: string; bidPriceUsdCents: string; askPriceUsdCents: string; allowBuys: boolean };
  preview: Readonly<Record<string, string>>; wallet?: { availableUsdCents: string };
};
export type ConnectMarketTradeObservation = MarketObservation & (
  | { found: true; recorded: true; source: { trade: Row; position: Row; ledgerEntries: readonly Row[] } }
  | { found: false; recorded: false; closed?: never }
  | { found: false; recorded: false; closed: true; clientNonce: string; reason: "canceled" | "rejected" }
);

const invalid = "RECEIZ_CONNECT_INVALID_REQUEST";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const nonce = /^[A-Za-z0-9._:-]{8,120}$/;
const usd = /^\d{1,18}(?:\.\d{1,2})?$/;
const phi = /^\d{1,18}(?:\.\d{1,6})?$/;
const budget = /^(0|[1-9]\d{0,15})(?:\.\d{1,2})?$/;
const shares = /^(0|[1-9]\d{0,11})(?:\.\d{1,6})?$/;
function check(valid: boolean): asserts valid {
  if (!valid) throw new TypeError(invalid);
}
function positive(value: string, pattern: RegExp): boolean {
  return pattern.test(value) && /[1-9]/.test(value);
}

// Copy data properties once before validation and dispatch. Never forward
// accessors, an unreviewed selector, or a caller-supplied serialization hook.
function fields(input: unknown, required: string[], optional: string[] = []): Record<string, string> {
  check(typeof input === "object" && input !== null);
  const keys = [...required, ...optional.filter(key => Object.hasOwn(input, key))];
  const values = closedRecord(input, keys, invalid);
  for (const key of keys) check(typeof values[key] === "string" && values[key].length > 0);
  return values as Record<string, string>;
}

export function transferSelector(input: ConnectTransferSelector) {
  const query = fields(input, [], ["clientNonce", "transferId"]);
  check(Boolean(query.clientNonce || query.transferId));
  if (query.clientNonce) check(nonce.test(query.clientNonce));
  if (query.transferId) check(uuid.test(query.transferId));
  return query;
}
export function transferQuote(input: ConnectTransferQuoteQuery) {
  const query = fields(input, ["amountUsd"]);
  check(positive(query.amountUsd!, usd));
  return query;
}
export function transferCandidates(input: ConnectTransferCandidatesQuery) {
  const query = fields(input, ["saleDigest"], ["cursor"]);
  check(/^[a-f0-9]{64}$/.test(query.saleDigest!));
  // The route binds this opaque cursor to the authenticated account and sale.
  if (query.cursor) check(/^[A-Za-z0-9_-]{1,2048}$/.test(query.cursor));
  return query;
}
export function transferBody(input: ConnectPublicNoteRequest | ConnectCancelTransferRequest, mode: "public-note" | "cancel") {
  const body = fields(input, ["conversationId", "recipientUserId", "clientNonce", "unit"], ["amountUsd", "amountPhi", "note", "noteVisibility"]);
  check(uuid.test(body.conversationId!) && uuid.test(body.recipientUserId!) && nonce.test(body.clientNonce!));
  if (body.unit === "usd") check(!body.amountPhi && positive(body.amountUsd!, usd));
  else check(mode === "public-note" && body.unit === "phi" && !body.amountUsd && positive(body.amountPhi!, phi));
  if (mode === "public-note" || body.note || body.noteVisibility) {
    const { note, clientNonce } = body;
    check(body.noteVisibility === "public" && !!note && note.length <= 280 && note.replace(/\s+/g, " ").trim() === note);
    check(!note.startsWith("bank.original.v1:"));
    if (note.startsWith("bank.sale.v1:")) {
      check(uuid.test(clientNonce!) && /^bank\.sale\.v1:[a-f0-9]{64}:[a-f0-9-]{36}$/.test(note) && note.endsWith(":" + clientNonce));
    }
  }
  return body;
}
export function marketSelector(input: ConnectMarketTradeSelector) {
  const query = fields(input, ["clientNonce"]);
  check(nonce.test(query.clientNonce!));
  return query;
}
export function marketOrder(input: ConnectMarketQuoteQuery | ConnectMarketTradeRequest, mode: "quote" | "trade") {
  const order = fields(input, ["marketItemId", "side"], ["amountUsd", "shareQuantity", mode === "quote" ? "balance" : "clientNonce"]);
  const { marketItemId, side, amountUsd, shareQuantity, balance, clientNonce } = order;
  check(!!marketItemId && marketItemId.length <= 512 && marketItemId.trim() === marketItemId && !/[\x00-\x1f\x7f]/.test(marketItemId));
  check(side === "buy" || side === "sell");
  if (amountUsd) check(!shareQuantity && positive(amountUsd, budget));
  else check(side === "sell" && !!shareQuantity && positive(shareQuantity, shares));
  if (balance) check(balance === "omit" && side === "sell");
  if (mode === "trade") check(!!clientNonce && nonce.test(clientNonce));
  return order;
}
