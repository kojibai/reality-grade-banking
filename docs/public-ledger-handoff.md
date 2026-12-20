# Carry a public Ledger Original between devices

Open the saved public Ledger Original on the receiving device. Bankeiz checks
the enclosing file, the signed statement and its history. It keeps the exact
bytes. A shorter copy leaves the longer accepted history intact. A conflicting
history fails the continuity check. A screenshot or a list of rows supplies
no authority.

## What moves with the file

The Ledger carries the last signed Kai point. Bankeiz uses the SDK's local
interval for Ledger values when the usual time reader has no observation.
Reopening starts from verified history. The interval measures only time
observed in this session. Changing the phone date adds nothing.

The payment and account readers keep their existing authorization rules.
Opening public history grants no account access, spending rights or credit.

## Independent readers on Receiz 130.2.0

In a standalone SDK runtime, call `await prepareReceizKai({ledgerOriginal})`
with the exact bundle bytes before the first read. Read
`receizKaiNow({scope:'local'})` for the local projection. Supply the Original
again in each cold runtime. This selects local-only recovery for that runtime.
Bankeiz keeps that policy separate from its shared wallet runtime.

For standalone MCP, set `RECEIZ_KAI_LEDGER_ORIGINAL` on the host to the
absolute path of the public bundle before launch. The host selects the file.
Call `receiz_offline_kai_proof` with `{}` and pass the complete returned
coordinate as `previousCoordinate` for a successor. Explicit signer and
identity custody take precedence. The coordinated offline-first agent skill
describes the same handoff.
