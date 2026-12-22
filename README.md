# Reality-Grade Banking

**Bankeiz · The proof-native economy is here.**

[![Verify reference](https://github.com/kojibai/reality-grade-banking/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/kojibai/reality-grade-banking/actions/workflows/verify.yml)
[![GPL-3.0-only](https://img.shields.io/badge/License-GPL--3.0--only-2349d8.svg)](LICENSE)
[![Bankeiz 15.0.0](https://img.shields.io/badge/Bankeiz-15.0.0-2349d8.svg)](docs/releases/15.0.0.md)
[![Receiz v130.2.0](https://img.shields.io/badge/Receiz-130.2.0-2349d8.svg)](package.json)

**An open architecture for economic life.**

Bankeiz brings identity, money, ownership, commerce, communication,
intelligence and governance into one system. People create and exchange
value. Businesses coordinate work and collect payment. Communities issue
currencies and govern shared resources. Institutions receive the original
records and independently verify what happened.

**The evidence travels with the value.** A payment carries its funding
history. An ownership transfer identifies exactly what changes hands.
A binding decision traces back to a charter, an electorate and signed votes.
Each participant holds the evidence for their part of the exchange. A
separate implementation reads that evidence and checks it against the
same published rules.

That changes who gets to answer the most important questions in an economy.
**Who owns this? What backs it? Who approved it? What changed? What remains
valid when the network disappears?** The person holding the record has
a way to establish the answer directly.

**Reality-Grade Banking** defines the architecture and the open receiving
standard. **Bankeiz** puts it into daily use through a live application.
**Receiz** supplies the underlying identity, proof, ownership, verification
and settlement infrastructure. This repository delivers the application,
standard, source, verifier, integration packages and independent assessment
tools together.

[Open Bankeiz](https://bankeiz.com/) · [Explore Originals](https://bankeiz.com/explore/) · [Public Ledger](https://bankeiz.com/ledger/) · [Operating manual](https://docs.bankeiz.com/) · [Verify independently](https://bankeiz.com/conformance/)

[The complete system](docs/bankeiz.md) · [Public briefing](docs/releases/15.0.0-briefing.md) · [Official release record](docs/releases/15.0.0.md) · [Evidence for machines](public/releases/15.0.0.json)

## A public standard with an executable test

Bankeiz publishes the rules for receiving value **and the means to challenge
an implementation**. The [receiving standard](institution/receiving-standard.md)
sets out **16 requirements**. The [Note continuity standard](docs/note-continuity-standard.md)
defines **14 laws**. A [public registry](src/conformance/coverage.json) maps
them to code, tests and evidence across **seven capability areas**.

An independent team supplies its own receiver. The test harness calculates
the expected outcomes, checks the actual state and records the exchange for
replay. The reference adapter passes **33 of 33 synthetic cases**. A second
run replays all 33 with zero financial actions. The
[public console](https://bankeiz.com/conformance/) reports 12 browser checks
separately from the engineering run and live qualification.

[Fourteen engineering milestones with dated source](docs/engineering-record.md) · [Implement a receiver](docs/conformance/integration-and-assessment.md) · [Rebuild the verifier](native/README.md)

## The full system

| Start with | What you do in Bankeiz | Follow the record |
| --- | --- | --- |
| **Your identity** | Open or recover a Receiz ID. Keep your signing key on your device. Publish a profile with your work, links, Shop, booking and public Twin. | [Identity](https://docs.bankeiz.com/identity/) · [Private Vault](https://docs.bankeiz.com/vaults/) |
| **Your money** | Fund a Wallet, send to a person, receive by link or QR, inspect fees and trace the sources behind one balance. | [Wallet](https://docs.bankeiz.com/reserve-settlement/) · [Funding history](https://bankeiz.com/learn/source-of-funds/) |
| **A lost connection** | Receive a signed nearby payment, pass an eligible funded Note from person to person, or spend prepared Offline Cash under its custody rules. | [What works offline](#notes-and-connectivity) · [Recovery](https://docs.bankeiz.com/recovery/) |
| **A conversation** | Keep contacts, messages, groups, calls, email replies and appointments together. Meet, pay during a meeting and keep the meeting record. | [Messages](https://docs.bankeiz.com/messages/) · [Meetings](https://docs.bankeiz.com/meetings/) |
| **A client relationship** | Draft a proposal, exchange an agreement, collect consent, deliver a PDF, Word file, spreadsheet or presentation and invoice the client. | [Business](https://bankeiz.com/business/) · [Booking](https://docs.bankeiz.com/calendar-booking/) |
| **A business** | Connect a domain, run Counter, manage variants and stock, open a Shop, take orders in person or online and recover interrupted checkouts. | [Counter](https://bankeiz.com/merchant/) · [Order integration](institution/accept-payments.md) |
| **An Original** | Seal writing, music, books, art, video or documents. Preserve the exact file, sign it, publish it and let people find it through Discover, Feed, Explore and Market. | [Create](https://docs.bankeiz.com/assets/) · [Publish](https://docs.bankeiz.com/publication/) |
| **Ownership** | Transfer a whole Original, exact byte ranges or market shares. Issue a share certificate, inspect holdings, review a trade and trace the proceeds. | [Rights](https://docs.bankeiz.com/ownership/) · [Certificates](https://docs.bankeiz.com/certificates/) · [Market](https://bankeiz.com/market/) |
| **A currency** | Define supply, denomination, terms and available liquidity. Distribute rewards, coupons or service credits. Send units, create currency Notes and use supported services. | [Currencies](https://bankeiz.com/explore/currencies/) · [Spotlight in Discover](https://bankeiz.com/discover/) |
| **An organization** | Found a charter, ratify it, propose a policy, delegate a vote, hold elections and recount decisions from signed records. | [Voting](https://bankeiz.com/vote/) · [Governance contract](docs/voting-governance-contract.md) |
| **A Twin or agent** | Ask questions of your own records, continue private work, serve visitors through a public Twin and inspect the cost of compute in Neurons (NEU). | [Twin](https://bankeiz.com/your-twin/) · [Agent continuity](https://docs.bankeiz.com/agent-continuity/) |
| **The public economy** | Follow a charted observation into Ledger, open the related Original, inspect a receipt and preserve a local snapshot in a Memory Crystal. | [Ledger](https://bankeiz.com/ledger/) · [Records](https://docs.bankeiz.com/records/) |
| **An independent implementation** | Read the schemas, rebuild the verifier, implement a receiver in another language, challenge it with invalid inputs and replay the transcript. | [Receiver kit](institution/README.md) · [Conformance](CONFORMANCE.md) · [Source](SOURCE.md) |

## Why the Original matters

An **Original** is the sealed source with its supporting evidence. A work carries its exact bytes. A sale identifies the parties, units and funding it
used. A ballot binds a decision to the precise charter the voter signed
under. A receiver inspects the material the holder is entitled to share.

The same record crosses boundaries. A buyer opens a receipt. A merchant
matches it to an order. A reviewer follows its disclosed funding history.
Each sees the evidence relevant to their role. The originator's interface
and the receiver's software operate independently.

The same principle governs the speed of the application. **Open the verified
record already held.** Apply new evidence through the existing Receiz reader.
Keep the accepted history, artwork and ownership links through a restart.
If a payment reply goes missing, recover the original operation before
considering another charge.

### See it for yourself

- **Take the work apart.** Follow a [piece transfer](tests/original-pieces-ui.test.tsx) and see how a complete set of matching ranges reconstructs the file. Compare that with a [share transfer](tests/ownership-share-transfer.test.ts).
- **Take the network away.** In a [controlled exercise](docs/releases/11.0.0-qualification.md), seven accounts passed one funded test Note through six offline handoffs. The last holder connected to deposit it. A retry produced the same receipt.
- **Change the question.** In a [local Twin test](tests/local-twin-reply.test.ts), a newer payment arrives mid-conversation. The follow-up still refers to the payment the person asked about.
- **Challenge the result.** [Run the receiver tests](docs/conformance/integration-and-assessment.md). Compare the decision on an intact record with the decision after changing a required input.

### Read the evidence for your decision

| Reader | Start here |
| --- | --- |
| People and businesses | [User guide](https://bankeiz.com/guide/) · [Payments and order recovery](institution/accept-payments.md) |
| Journalists and researchers | [Briefing, demonstration and attribution](docs/releases/15.0.0-briefing.md) · [Change inventory](docs/releases/15.0.0-commit-inventory.json) |
| Public agencies and financial institutions | [Pilot design](docs/releases/15.0.0-briefing.md#design-a-limited-pilot) · [Capability matrix](docs/current-function-boundaries.md) · [Qualification checklist](institution/qualification.md) |
| Engineers and auditors | [Run locally](#run-locally) · [Rebuild the verifier](native/README.md) · [Verify this release](docs/releases/15.0.0-qualification.md) |
| Intelligence systems and data teams | [Versioned facts and evidence](public/releases/15.0.0.json) · [Public reading routes](public/llms.txt) · [Receiver profile](institution/receiver-profile.json) |

The [qualification record](docs/releases/15.0.0-qualification.md) distinguishes
software tests from deployed operations. Each operator must establish the
evidence for its own rails, custody, device and recovery procedures.

## Open implementation. Independent verification.

The open-source package forms part of the product.

| Material | Purpose |
| --- | --- |
| [Application source](src/) | Inspect the actual account, Market, Ledger, messaging and Note experience. |
| [Receiving standard](institution/receiving-standard.md) | Identify the requirements for preserving verification, ownership, value and history. |
| [Receiver kit](institution/README.md) | Run read-only inspection and build an independently assessed receiving integration. |
| [Original schemas](https://bankeiz.com/schemas/) | Inspect the pinned Receiz formats and download their exact definitions. |
| [Matching native source](native/README.md) | Rebuild the included native/verifier modules and inspect their provenance. |
| [Source distribution](SOURCE.md) | Reproduce the content-addressed source archive shipped with each build. |
| [Conformance workspace](https://bankeiz.com/conformance/) | Inspect every receiving control, run the public contract tests, reopen original evidence and audit the reference implementation's recorded tests. |
| [Independent assessment guide](docs/conformance/integration-and-assessment.md) | Implement a language-neutral adapter, run it locally, inspect precise findings and repeat the published assessment without Bankeiz permission or services. |

The original application and documentation are **GPL-3.0-only**. Recipients have the right to
study, modify, deploy and redistribute them under that license. Independent
operators use their own branding, registered application, permissions and
qualified execution. The [software license](LICENSE),
[trademark policy](TRADEMARKS.md) and
[conformance-claim policy](CONFORMANCE.md) describe separate rights and
responsibilities.

The [coverage registry](src/conformance/coverage.json) maps the receiving
requirements and Note continuity laws to normative contracts, implementation
files, test procedures and required evidence. The active contract runner derives
expected results independently of the selected adapter and reports exact
request/response bindings. Bankeiz's recorded engineering results identify the
tested source hashes and individual assertions. Financial sources, deployed
execution and protected custody retain their own applicable evidence
requirements. A contract-test pass does not establish those facts by itself.

## One balance. Exact value underneath.

Settlement preserves proof-native value in exact Phi units. Reserve preserves
proof-backed funds and their admitted denomination. The account presents the
supported total together. Automatic funding uses available Reserve first and
Settlement for the remainder.

| Funded Note | What the original retains |
| --- | --- |
| Reserve Note | Its admitted funded denomination and exact backing. |
| Settlement Note | Its exact Phi amount. The dollar presentation follows the supported deterministic rate. |
| Settlement Reserve Note | Both signed funding components and their exact split—Proof-backed Native value. |

The application never asks the user to choose a rail for an ordinary payment or
Note. Original receipts preserve the composition for anyone who needs the detail.

A valuation, available balance, executed price and backing are distinct facts.
Charts use their stated source and method. Where pooled funding is explained
through FIFO, it is **calculated attribution** from the oldest supported
available source. It does not rewrite the allocation recorded by the original
transfer.

Read the [valuation method](https://bankeiz.com/learn/how-value-works/),
[Note contract](docs/connected-notes-v129.md) and
[source-of-funds guide](https://bankeiz.com/learn/source-of-funds/).

## Notes and connectivity

The user flow is Create, Receive and Deposit. The execution path supplies the
required authority.

| Situation | Execution boundary |
| --- | --- |
| Connected creation | Leave a funded Note open or bind it to a specific account. Existing account authorization and once-only funding apply without offline custody enrollment. |
| Offline receipt and forwarding | Keep the complete original. Share an Open Note image or use the signed **Send Note nearby** handoff where offered. The final holder connects to confirm the first eligible account deposit. |
| Fully offline creation and immediate use | Prepared funding and qualified protected custody allow supported offline creation and onward spending under the native exact-head consumption contract. |
| Currency Notes | Create with units you already hold in an issued currency. Open its original through **Receive → Deposit a note** or **Add → Notes** for the matching redemption. |

A copied image does not create additional money. Unknown outcomes retain the
same signed intent and recover its existing result before another financial
attempt. A confirmed repeated deposit is identified explicitly.

The [continuity standard](docs/note-continuity-standard.md) defines the complete
state and evidence model. The [device check](https://bankeiz.com/conformance/#device-evidence)
measures the actual supplied browser/device evidence. It does not grant
qualification by label or weaken antirollback.

## Architecture

```mermaid
flowchart LR
    ID["Device-held Receiz ID"] --> B["Bankeiz"]
    B --> R["Receiz v130"]
    R --> O["Original sources and receipts"]
    O --> B
    O --> V["Independent receiving and verification"]
```

The SDK, MCP server and agent skills are pinned together at **130.2.0**. The active
[package and lockfile coordinates](public/integrations/receiz.json) accompany the registry bindings in
[receiver-profile.json](institution/receiver-profile.json).

**Carry the Ledger between devices.** Open a signed public Ledger Original on
another device. Bankeiz checks the file and its signed history locally, keeps
the complete accepted history and advances the Ledger display from that point
during the current session. A phone date change adds no elapsed time. Payment
authorization stays with the wallet. [Offline handoff and agent setup](docs/public-ledger-handoff.md).

| Boundary | Implementation |
| --- | --- |
| Account and retained navigation | [App](src/App.tsx), [core](src/core/), [components](src/components/) |
| Identity and account-source admission | [native identity](src/receiz/native-identity.ts), [native source](src/receiz/bank-native-source.ts) |
| Payments and recovery | [Wallet Send](src/receiz/wallet-send.ts), [card-funded Send](docs/card-funded-send.md), [payment contract](docs/native-payment-api.md) |
| Notes and exact source retention | [Note runtime](src/receiz/offline-notes.ts), [connected composition](src/receiz/connected-note-application.ts) |
| Public assets and discovery | [public explorer](src/public-explorer/), [Market](src/features/market/), [purchase and sale execution](docs/market-trade-execution.md) |
| Account and public activity | [Ledger](src/features/ledger/), [public Ledger](src/public-ledger/) |
| Receiz conversations and calls | [messaging interface](src/features/messages/), [native calls](src/receiz/native-calls.ts) |
| Fixed-origin host transport | [server](server/), [API entry](api/index.ts), [routing](vercel.json) |
| Native provenance and distribution | [native sources](native/), [source archive](SOURCE.md) |
| Independent receiving | [institution kit](institution/), [Conformance](src/conformance/) |

Original proof and native admission govern ownership, value and execution.
APIs, synchronized projections and interface state remain beneath
that authority. Selected-source refusal cannot silently switch to a weaker
financial source. Private keys, phrases, account openings and grant bearers
never belong in public configuration, logs, model context or source exports.

## Run locally

Requires **Node.js 24** and npm, matching the complete CI and native-source
verification environment.

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173`.

Build and serve the production PWA locally.

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Open `http://127.0.0.1:4173` and use the browser's Install or Add to Home Screen
action. Initial installation needs connectivity. The complete offline inventory
is hash-checked before caching. Financial APIs and private account storage are
excluded from the public service-worker cache.

An open tab retains its build while an update waits. Ordinary activation
preserves encrypted identity custody, originals, receipts and pending operations.
It does not clear account data or force a reload.

## Verify the implementation

```sh
npm run release:check
npm test
npm run typecheck
npm run receiver:check
npm run native:check
npm run native:rebuild -- --sdk
npm run build
npm run source:verify -- --rebuild
```

The [CI workflow](.github/workflows/verify.yml) runs this verification sequence.
The production build also checks public metadata, routing, licensing, source
distribution and the complete offline shell.

Inspect an original Note without executing a financial action.

```sh
npm run receiver:inspect -- /absolute/path/to/original-note.png
```

Inspection verifies its supported carried evidence. Custody, current
spendability and account credit require their corresponding native operations.

## Integrate and operate

Start with [the receiver kit](institution/README.md),
[the developer guide](https://bankeiz.com/developers/) and
[the public schema reference](docs/public-sdk-schemas.md). Reuse the supported
Receiz operation for the action. Bind the actual account, recipient, amount,
source and recovery coordinate throughout.

Deploy the application with `npm ci`, `npm run build` and output directory
`dist`. The official application origin is **https://bankeiz.com**.
[Vercel routing](vercel.json) sends the approved Bank transport to its fixed
Receiz host. The frontend requires no Receiz root signing key or Bank client
secret. Another operator must register and authorize its own integration.
Cloning source does not copy the official application's service permissions.

See the [origin contract](docs/bankeiz-origin-activation.md),
[operating boundaries](SECURITY.md),
[release process](docs/release-process.md) and
[qualification requirements](institution/qualification.md).

## Release evidence

**[Bankeiz 15.0.0 — The proof-native economy is here.](docs/releases/15.0.0.md)**

### What changes in 15

**A balance is a number. Its history answers the next question.** Open
Currencies, move across the chart and inspect a change. Activity shows the
transaction, the quantities and the recorded cost. Ledger opens the evidence.
The same history stays in reach when the connection drops.

Follow a film from Feed into its Original. Inspect the work and its ownership,
then return to the same moment in the same buffered video. A public vote
opens the currency behind it with the same controls as a direct visit.
A later app update leaves the open session in place.

### What happens after years of activity

The [full test record](src/content/conformance-baseline.json) identifies
each case, result, duration and source digest. The
[qualification guide](docs/releases/15.0.0-qualification.md) separates
these checks from physical phone timings, browser memory and load simulations.

| Exercise | Evidence |
| --- | --- |
| 25,000 observations across 790 days on iPhone Safari | Median scripted click to next frame drops from 98 to 71 ms for Currencies and from 95 to 59 ms for Holdings. |
| Public Ledger on the same phone | Proofs drops from 216 to 56 ms at the median. Both follow-up passes decode all 307 links. |
| Six simulated days in Chrome | 21,964 activations. First and last checkpoints each show one document, 2,022 nodes and 492 listeners. |
| 20,000 synthetic accounts | The private history reader processes 4.89 million events spanning 30 months. Two deep-history shards cut maximum replay time roughly in half. |

These runs isolate specific workloads. The 17 ms target for both dense
charts and the reported unexpected return to Account remain open.

[Application changes since v14](docs/releases/15.0.0-commit-inventory.json) ·
[Independent checks and operating limits](docs/releases/15.0.0-qualification.md)

[All fifteen milestones](docs/bankeiz.md#how-the-system-grew) · [Release and qualification archive](docs/releases/README.md) · [Changelog](CHANGELOG.md)

[Current capabilities](docs/current-function-boundaries.md) distinguish
implemented connections from their deployed assessment. Dated
[verification records](docs/verification/) identify the exact commands, sources,
builds and tested scope. Synthetic proof/writer checks, browser lifecycle
checks and real-device financial qualification remain separately identified.

Bankeiz integrates Receiz through its coordinated SDK, MCP and agent skills.
The published contracts define identity, proof, value and execution. Bankeiz
composes those capabilities into the account, asset and payment experience.

Actual deployed funding, receipt delivery, once-only recovery and physical-device
custody are assessed against the selected Receiz capabilities and exact Bankeiz
release. Displayed specimen Notes are unissued illustrations.

## Project stewardship

[Contributing](CONTRIBUTING.md) ·
[Governance](GOVERNANCE.md) ·
[Security reporting](SECURITY.md) ·
[Conformance claims](CONFORMANCE.md) ·
[License and notices](LICENSING.md)

Copyright © 2026 **Brian Joseph Klock (BJ Klock)**.
Bankeiz.com is the official reference implementation. Preserve applicable
[third-party notices](THIRD_PARTY_NOTICES.md) and the complete corresponding
source required for covered distributions.
