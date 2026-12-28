# Bankeiz | The engineering record

**The proof-native economy has an open receiving standard, a working
application and a public method for checking other implementations.**
Reality-Grade Banking brings all three together. The independent receiver
gets the original evidence, the rule for interpreting it, the code that
applies the rule and a test that exposes a wrong answer.

[Receiving standard](../institution/receiving-standard.md) · [Note continuity standard](note-continuity-standard.md) · [Public conformance](https://bankeiz.com/conformance/) · [Coverage registry](../src/conformance/coverage.json) · [Reproduce the assessment](conformance/integration-and-assessment.md)

## What the project introduces

**A standard for the receiver.** Sending a payment starts an exchange. The
receiving system still needs to establish who owns the value, what backs it,
who authorized the move and whether the same funding already produced a
credit. The Reality-Grade Banking profile specifies the evidence and the
refusals that protect each answer. The [first major release](releases/1.0.0.md)
puts that specification beside a working application and its verifier.

**A public test of the standard itself.** The [third major release](releases/3.0.0.md)
opens the conformance workspace. A team working in another language runs
its own adapter. The harness derives expected results independently and
compares the returned values and state. A second reader replays the exact
requests and responses. The original team's assertion of success carries
no weight in that decision.

**A way to preserve an economic fact across changes in possession.**
The same funded Note travels between holders. Each signer checks the carried
history and binds the next recipient. A later receiver distinguishes an
authentic earlier copy from the eligible claim. The [seven-account exercise](releases/11.0.0-qualification.md)
puts that distinction under pressure with simulated funds. Six handoffs
occur offline. The final connected deposit credits once. A repeated deposit
returns the identical receipt. A former holder's claim fails.

**A way to inspect the authority behind a collective change.** A charter
identifies the rules and electorate. A decision carries the relevant
proposal, votes and closure evidence. For supported currency settings the
writer checks the decision against the exact state it targets. The
[governance contract](voting-governance-contract.md) describes who signs,
what changes and what blocks execution.

**A market that accounts for the work intelligence performs.** One measured
example separates 64 replies, 66 model calls and 539 Neurons. The owner
directs the allocation. The public Twin serves visitors within its budget.
The market exposes usage and backing, and the order records the terms the
owner approves. [Pricing, context and market evidence](releases/11.0.0.md)

## The public conformance system in numbers

| Published scope | What it covers |
| --- | --- |
| **16 receiving requirements** | Original source, trust, ownership, denomination, recipient, custody, exact state, verified time, consent, funding, atomic credit, recovery, receipts, preservation, local truth and live assessment. |
| **14 Note continuity laws** | The path from complete funding evidence through signed transfers, protected custody, reconciliation, once-only credit and recovery. |
| **7 capability areas** | Notes, value and backing, identity and consent, assets and shares, atomic execution, independent replay and application integrity. |
| **3 funded Note forms** | Reserve, Settlement and the exact Reserve and Settlement components of a combined Note. |
| **12 browser verification groups** | The public console checks the supported local integration and reports individual results. |
| **33 synthetic contract cases** | The local reference adapter passes 33. A separate replay passes 33. These checks initiate zero financial actions. |
| **8,337 implementation tests in Bankeiz 12** | The [recorded local run](releases/12.0.0-qualification.md#complete-engineering-run) passes all 1,236 files with zero failures and zero skips. |
| **258 rebuilt JavaScript outputs** | The local SDK rebuild reproduces the distributed outputs from the supplied sources. |
| **One verified receipt across repeated views** | Three simultaneous opens share two signature checks. Twenty more opens add zero checks and zero network requests in the [restart test](../tests/display-kai.test.ts). |

## What survives an interruption in Bankeiz 15

| Interruption | What remains available | Executable check |
| --- | --- | --- |
| A payment service stops answering while the phone stays online | An approved instruction retains the recipient, amount and reference. A timed retry targets only interrupted entries. | [Deferred sends](../tests/wallet-send-deferred.test.ts) |
| A deposit response disappears | The device retains the Original and signed claim. Recovery checks the receipt before resubmission. | [Received Notes](../tests/note-received-deposits.test.ts) |
| A buyer taps during a receipt lookup | Counter keeps the recovery action through the initial inspection. | [Checkout](../tests/hosted-checkout-ui.test.tsx) |
| A provider disconnects | The account preserves the available record history and keeps provider balances separate. | [Connections](../tests/connections.test.tsx) |
| A public page loads through a slow link | The first view receives the styles it uses first. The rest of the document restores the full cascade. | [Shared templates](../tests/first-frame-styles.test.ts) |

The [verification record](releases/15.0.0-qualification.md) identifies the
precise software and test scope. Production qualification requires separate
live evidence for the named operator, capability, payment path, hardware
and build. The current reference assessment reports missing live proof.

## How a shared delivery and an expanding Ledger reopen in Bankeiz 16

Drive keeps the application file available beside its sealed evidence.
The recipient keeps a captured folder and follows the QR code to the live
share. The current access decision applies to that share. The saved image
retains its captured contents.

The SDK verifies a new signed statement against its exact input snapshot.
The application keeps the complete Original and the verified history.
A prepared page reuses the admitted history and requests additions only
where a complete head supplies the overlap. The [test and operating record](releases/16.0.0-qualification.md)
separates statement size, file capacity, local reuse and hosted delivery.

## Sixteen milestones in the source

The links identify files at exact repository revisions. Dates follow the
author dates in Git. The chronology establishes this project's development
record. A worldwide priority finding requires a separate comparison with
earlier work.

| Date | Contribution and source | What it establishes in Bankeiz |
| --- | --- | --- |
| 2026-10-15 | [The public receiving standard](https://github.com/kojibai/reality-grade-banking/blob/979e5687e7e4ee7d9914405927de96dd4edb1c3c/institution/receiving-standard.md) | Defines what a receiving system verifies before it recognizes value, ownership and history. |
| 2026-10-18 | [A portable public Ledger](https://github.com/kojibai/reality-grade-banking/blob/faf8a45e8dfa1310100ba66a0814c0aafb5ef802/src/receiz/public-ledger-crystal-image.ts) | Gives the holder a Memory Crystal of the evidence already in view and a way to reopen the capture. |
| 2026-10-19 | [Traceable pooled funding](https://github.com/kojibai/reality-grade-banking/blob/4f06d8307c2b54ae832258f2b50d8deff3da0f28/src/receiz/ledger-wallet-fifo.ts) | Explains pooled spending with a calculation that leaves the original allocations intact. |
| 2026-10-20 | [The Note continuity standard](https://github.com/kojibai/reality-grade-banking/blob/f76934d64a64c642d9d3d2127108caace601f838/docs/note-continuity-standard.md) | Separates receiving proof, moving custody, exercising spending authority and confirming account credit. |
| 2026-10-22 | [Executable public conformance](https://github.com/kojibai/reality-grade-banking/blob/2920a3886b2537efdc23f8d61e1de71cdb5d6fb4/scripts/conformance-contract.mjs) | Gives other implementations the contract, independent expected results, exact case evidence and replay. |
| 2026-11-16 | [Portable order payments](https://github.com/kojibai/reality-grade-banking/blob/3947a04fdcbd9a9e31424f623a060a6d1888bbba/tests/order-payments.test.ts) | Binds an external order to seller payment and protects fulfillment against repeated delivery. |
| 2026-11-18 | [Charter-based execution](https://github.com/kojibai/reality-grade-banking/blob/4181f5c5e52a716f859d8d077e177246d491d66b/src/receiz/governance-execution.ts) | Carries collective decisions from signed records into a specific authorized change. |
| 2026-11-25 | [Governed currency settings](https://github.com/kojibai/reality-grade-banking/blob/4731ab954b92862a6b37d66372ad3de3d067ec56/src/receiz/currency-governance.ts) | Links the unit people hold to the charter that governs its terms. |
| 2026-11-26 | [Exact pieces of an Original](https://github.com/kojibai/reality-grade-banking/blob/85d3422b73a4596beb57aa78d87f2cc1eefe735b/src/receiz/original-pieces.ts) | Identifies ownership by byte range. A complete matching set reconstructs the original file. |
| 2026-12-14 | [Private intelligence with a stable reference](https://github.com/kojibai/reality-grade-banking/blob/0bf6c01cfbcec17464c076e33445b207d778032c/tests/local-twin-reply.test.ts) | Keeps a follow-up attached to the original transaction as new payments arrive. |
| 2026-12-14 | [A market for intelligence](https://github.com/kojibai/reality-grade-banking/blob/629852891d394919515d737365ceb005eaa2e83d/src/receiz/neuron-funding.ts) | Connects a Neuron order to Reserve funding and requires fresh approval after the terms change. |
| 2026-12-18 | [Offline transfer from verified history](https://github.com/kojibai/reality-grade-banking/blob/b8cb8752068149122de38b4f3ce892de8ea76aa6/tests/note-delivery.test.ts) | Exercises a signed Note handoff without a live Kai reading and recovers the same bytes on retry. |
| 2026-12-18 | [Incremental public delivery](https://github.com/kojibai/reality-grade-banking/blob/a2ebb101a9816e45f375bb36a658bd08f846e31e/tests/public-membership-wire.test.ts) | Transmits changes against an exact held revision and recovers a complete collection when revisions disagree. |
| 2026-12-19 | [Ordered Ledger updates](https://github.com/kojibai/reality-grade-banking/blob/c17a626765d912b3d1110c0dd80c16554e7e45a7/scripts/benchmark-ledger-merge.mjs) | Sorts additions and merges them into held history while preserving byte-for-byte output in all four measured cases. |
| 2026-12-22 | [Currency continuity under sustained use](releases/15.0.0-qualification.md) | Tests retained history, exact inspection, repeated navigation and memory separately on the physical phone and in isolated browsers. |
| 2026-12-28 | [A complete signed history across 100,000 entries](https://github.com/kojibai/reality-grade-banking/blob/826a5758604e4651f2db8490e1aa2589a6faaddf/tests/public-ledger-scale.test.ts) | Exercises both signed vectors, the enclosing Original, refusal of altered inputs and offline reuse. |

## Reproduce a decision

Use Node.js 24 from the repository root. The following commands run a
synthetic adapter and replay its transcript locally.

```sh
npm ci
npm run release:check
npm run receiver:check
npm run preconformance:contracts
node scripts/conformance-contract.mjs --adapter node scripts/conformance-adapter.mjs > contract-evidence.json
node scripts/conformance-contract.mjs --verify contract-evidence.json > contract-replay.json
```

Follow the [implementation procedure](conformance/integration-and-assessment.md)
to substitute another receiver. Keep transcripts private until reviewed
for local paths and sensitive fields. Publish the scope, inputs, build,
outcomes and limitations with any [conformance claim](../CONFORMANCE.md).

[Brian Joseph Klock (BJ Klock) and project attribution](../NOTICE) · [Receiz source provenance](../native/README.md) · [Full system](bankeiz.md) · [Release archive](releases/README.md)
