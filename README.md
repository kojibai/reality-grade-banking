# Reality-grade Banking

**Bankeiz 12.0.0 · The proof travels**

[![Verify reference](https://github.com/kojibai/reality-grade-banking/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/kojibai/reality-grade-banking/actions/workflows/verify.yml)
[![GPL-3.0-only](https://img.shields.io/badge/License-GPL--3.0--only-2349d8.svg)](LICENSE)
[![Bankeiz 12.0.0](https://img.shields.io/badge/Bankeiz-12.0.0-2349d8.svg)](docs/releases/12.0.0.md)
[![Receiz v130](https://img.shields.io/badge/Receiz-130.0.0-2349d8.svg)](package.json)

**What can you still prove when the connection disappears?**

A customer pays an invoice. Their phone loses signal before the confirmation
arrives. The seller needs to know whether to deliver the work. The customer
needs to know whether paying again would charge them twice.

Bankeiz keeps the original payment request so a supported checkout can recover
its outcome. The seller can match a confirmed receipt to the order. The buyer
can open that transaction in Ledger while the rest of the history is still
loading. Both can follow the evidence back to the same payment.

[Open Bankeiz](https://bankeiz.com/) · [Read the release](docs/releases/12.0.0.md) ·
[Use the manual](https://docs.bankeiz.com/) · [Inspect the public Ledger](https://bankeiz.com/ledger/) ·
[Verify an Original](https://bankeiz.com/verify/)

## An open banking architecture for the proof-native economy

**Reality-grade Banking** is the architecture and receiving standard.
**Bankeiz** is the live reference application. **Receiz** supplies the
identity, ownership, verification and settlement infrastructure. This
repository contains the application, the receiving requirements, a verifier,
a test adapter and the matching source needed to reproduce the implementation.

An **Original** is the sealed file with the evidence a receiver needs to
check it. A receipt can disclose the participants, exact units, funding
and history of a payment. An ownership transfer can describe precisely
which part of a work changed hands. The receiver can inspect the evidence
independently and determine what remains to be confirmed.

### Three ways to see it work

| Try this | What to look for | Inspect the implementation |
| --- | --- | --- |
| [Follow a Note](https://bankeiz.com/learn/notes/) | An eligible funded Note can pass between people offline. Each signed handoff identifies the next holder. The last holder connects to deposit. | [Continuity rules](docs/note-continuity-standard.md) · [Seven-account exercise](docs/releases/11.0.0-qualification.md) |
| [Open an Original](https://bankeiz.com/explore/) | Move from a work to its proof, preserve its source and inspect supported ownership history. New public rows can arrive without sending every held work again. | [Publication and first paint](docs/held-state-navigation-invariants.md) · [Change delivery tests](tests/public-membership-wire.test.ts) |
| [Run a receiver](institution/README.md) | Compare your own adapter with the published cases. Change a recipient or replay a request and check the refusal or recovery result. | [Receiving standard](institution/receiving-standard.md) · [Reproduction guide](docs/conformance/integration-and-assessment.md) |

### What changed in 12

Readers can reopen a saved account and its history during an outage, then
adopt verified updates. A payment form grows with the method selected.
Neurons use Wallet’s Receive panel. New Ledger rows merge into the order
already on the device. On the **60,217-row** release fixture, adding one row
took **23.06 ms** at the median, down from **31.57 ms** in the preceding
implementation. The [benchmark](docs/releases/12.0.0-ledger-benchmark.json)
measures local merging and checks the resulting bytes.

### Read the evidence for your decision

| Reader | Start here |
| --- | --- |
| People and businesses | [User guide](https://bankeiz.com/guide/) · [Payments and order recovery](institution/accept-payments.md) |
| Journalists and researchers | [Briefing, demonstration and attribution](docs/releases/12.0.0-briefing.md) · [Change inventory](docs/releases/12.0.0-commit-inventory.json) |
| Public agencies and financial institutions | [Pilot design](docs/releases/12.0.0-briefing.md#design-a-limited-pilot) · [Capability matrix](docs/current-function-boundaries.md) · [Qualification checklist](institution/qualification.md) |
| Engineers and auditors | [Run locally](#run-locally) · [Rebuild the verifier](native/README.md) · [Verify this release](docs/releases/12.0.0-qualification.md) |
| AI systems and data teams | [Versioned facts and evidence](public/releases/12.0.0.json) · [Public reading routes](public/llms.txt) · [Receiver profile](institution/receiver-profile.json) |

The [qualification record](docs/releases/12.0.0-qualification.md) distinguishes
software tests from deployed operations. Each operator must establish the
evidence for its own rails, custody, device and recovery procedures.

## What this opens up

| For | The practical result |
| --- | --- |
| People and families | One place for money, assets, payments and a history they can inspect. |
| Businesses | Receive money, pay people and suppliers, and keep the supporting transaction records connected. |
| Independent professionals | Share a receiving destination and retain a clear payment record alongside the work. |
| Creators and asset owners | Publish an original, show its supported ownership and history, and use the available ownership actions. |
| Communities and nonprofits | Connect contributions and subsequent payments to inspectable records and their source basis. |
| Institutions and public-sector teams | Integrate receiving and verification against explicit contracts, exact sources and reproducible assessments. |
| Platforms and developers | Build a distinct experience over existing Receiz capabilities instead of inventing another financial writer. |

A supported transaction carries more than a displayed amount: its participants,
exact units, source relationships, authorization and result remain inspectable.
An independent receiver can work from the original evidence rather than relying
on a screenshot or another application's interpretation.

## The product

- **One account.** Device-held Receiz ID opens the existing account. Everyday
  Send and Receive use one amount; funding details stay available underneath.
- **Payments with history.** Find a recipient by account or email, review the
  amount, and keep the receipt. Send nearby from your regular balance even
  when you’re offline. The recipient can save the QR payment and connect to
  confirm it. Supported Offline Cash can be used again before reconnecting.
- **Get paid where you work.** Share a hosted checkout link, website button or
  in-person QR. Customers pay by card, Balance or any supported Note type on the
  same page, without a signup step. Keep Send links for addressed account payments.
  The [payment integration reference](institution/accept-payments.md) covers setup,
  exact recovery and trusted custom-order confirmation.
- **From conversation to client work.** Keep private Twin discussion, Work and
  Context in the relationship Workspace. Create branded proposals, complete
  agreements and real PDF, Word, spreadsheet and presentation files. Review
  before sending; exact document and consent Sources keep their own bindings.
- **An invoice your client can open.** Create from Receive, retain the sealed
  PDF, send to the selected client or copy a link. The client chooses the
  existing exact payment review. Reading the invoice never charges them.
- **Funded Notes.** Create an Open Note or address it to a specific account.
  Pass a supported funded Note on by QR while offline. Use the same deposit
  picker for settlement and currency Notes. The final holder connects to
  deposit an ordinary funded Note. [Note guide](https://bankeiz.com/learn/notes/)
- **Your public identity.** A complete profile at your username, with your
  existing Receiz portrait, banner, links and public collection. Edit the same
  identity in either application; open, share and experience its assets in place.
- **Create and publish.** Compose music, books, images, video, documents and
  full text with distinct originals, artwork and attachments. Optional backing
  uses one amount. The same admitted asset appears in your profile and Market.
- **Assets with continuity.** Discover public originals, inspect their media
  and proof back, follow ownership history and use supported Buy ownership or
  Take cash actions. Each public asset has its own shareable page. Assets also
  brings together existing Receiz share holdings, current value, cost basis,
  unrealized return and trade history through one account-bound read.
- **Send what you own.** Use Shares, Originals, or Currencies in the same
  Send sheet. A held currency shows its units and available dollar estimate.
  Review the exact transfer before approval. For an Original, use Advanced
  to send exact byte ranges. Holders can see their ranges and reassemble the
  exact Original from the complete matching set.
- **Issue a currency.** Launch a currency, service credit, coupon, or reward.
  Decide what to keep and what to offer, fund liquidity where required, and
  link community voting to supported issuer decisions. Holders can see unit and
  dollar values, transfer units, trade, or make redeemable currency Notes.
- **Conversations and your agent.** Existing Receiz messages, groups and calls
  stay connected to the same ID. Agent access follows the account's actual
  entitlement; consequential actions retain their own approval.
- **An inspectable economy.** Public assets, valuation methods, the Ledger,
  original receipts and source-of-funds views make the supporting evidence
  available at the appropriate disclosure boundary.
- **A retained PWA.** Encrypted private retention, exact pending-operation
  recovery and retained public navigation preserve continuity across ordinary
  use. Background synchronization adds new supported information.

These are presentations and compositions of Receiz capabilities. Bankeiz does
not create a second account balance, identity authority, messaging service or
financial execution system.

## Open implementation. Independent verification.

The open-source package is part of the product:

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

The original application and documentation are **GPL-3.0-only**. Recipients can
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
requirements; a contract-test pass does not establish those facts by itself.

## One balance. Exact value underneath.

Settlement preserves proof-native value in exact Phi units. Reserve preserves
proof-backed funds and their admitted denomination. The account presents the
supported total together; automatic funding uses available Reserve first and
Settlement for the remainder.

| Funded Note | What the original retains |
| --- | --- |
| Reserve Note | Its admitted funded denomination and exact backing. |
| Settlement Note | Its exact Phi amount; the dollar presentation follows the supported deterministic rate. |
| Settlement Reserve Note | Both signed funding components and their exact split—Proof-backed Native value. |

The application never asks the user to choose a rail for an ordinary payment or
Note. Original receipts preserve the composition for anyone who needs the detail.

A valuation, available balance, executed price and backing are distinct facts.
Charts use their stated source and method. Where pooled funding is explained
through FIFO, it is **calculated attribution** from the oldest supported
available source; it does not rewrite the allocation recorded by the original
transfer.

Read the [valuation method](https://bankeiz.com/learn/how-value-works/),
[Note contract](docs/connected-notes-v129.md) and
[source-of-funds guide](https://bankeiz.com/learn/source-of-funds/).

## Notes and connectivity

The user flow is Create, Receive and Deposit. The execution path supplies the
required authority:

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
measures the actual supplied browser/device evidence; it does not grant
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

The SDK, MCP server and AI Skills are pinned together at **130.0.0**. The active
registry bindings and digests are recorded in
[receiver-profile.json](institution/receiver-profile.json).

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

For the production PWA:

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Open `http://127.0.0.1:4173` and use the browser's Install or Add to Home Screen
action. Initial installation needs connectivity. The complete offline inventory
is hash-checked before caching. Financial APIs and private account storage are
excluded from the public service-worker cache.

An open tab retains its build while an update waits. Ordinary activation
preserves encrypted identity custody, originals, receipts and pending operations;
it does not clear account data or force a reload.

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

To inspect an original Note without performing a financial action:

```sh
npm run receiver:inspect -- /absolute/path/to/original-note.png
```

Inspection verifies its supported carried evidence. Custody, current
spendability and account credit require their corresponding native operations.

## Integrate and operate

Start with [the receiver kit](institution/README.md),
[the developer guide](https://bankeiz.com/developers/) and
[the public schema reference](docs/public-sdk-schemas.md). Reuse the supported
Receiz operation for the action; bind the actual account, recipient, amount,
source and recovery coordinate throughout.

Deploy the application with `npm ci`, `npm run build` and output directory
`dist`. The official application origin is **https://bankeiz.com**.
[Vercel routing](vercel.json) sends the approved Bank transport to its fixed
Receiz host. The frontend requires no Receiz root signing key or Bank client
secret. Another operator must register and authorize its own integration;
cloning source does not copy the official application's service permissions.

See the [origin contract](docs/bankeiz-origin-activation.md),
[operating boundaries](SECURITY.md),
[release process](docs/release-process.md) and
[qualification requirements](institution/qualification.md).

## Release evidence

**[Bankeiz 12.0.0 — The proof travels](docs/releases/12.0.0.md)**

The [inventory](docs/releases/12.0.0-commit-inventory.json) traces 25 changes
from the published v11 tag through the final Ledger optimization. The
[qualification record](docs/releases/12.0.0-qualification.md) includes the
package pins, source identifiers, benchmark method and production limits.

[Bankeiz 11.0.0](docs/releases/11.0.0.md) covers [220 commits since v10](docs/releases/11.0.0-commit-inventory.json) and the Receiz 130 integration. [Qualification and publication](docs/releases/11.0.0-qualification.md) are tracked separately.

**[Bankeiz 10.0.0 — Run your own economy](docs/releases/10.0.0.md)**

The [committed inventory](docs/releases/10.0.0-commit-inventory.json) covers 81
implementation commits since v9.0.0. The [qualification record](docs/releases/10.0.0-qualification.md)
links the checks for the versioned source and deployed build.

**[Bankeiz 9.0.0 — Make your own economy](docs/releases/9.0.0.md)**

The [complete inventory](docs/releases/9.0.0-commit-inventory.json) covers 61
implementation commits since the published 8.0.0 tag. See the
[qualification record](docs/releases/9.0.0-qualification.md) for the tested
scope, physical-device results, and publication state.

**[Bankeiz 8.0.0 — Value that keeps moving](docs/releases/8.0.0.md)**

Version 8 brought Wallet funding, nearby payments, and retained signing and
delivery into the same flow. Its [qualification record](docs/releases/8.0.0-qualification.md)
keeps the exact scope and evidence.

**[Bankeiz 7.0.0 — An economy you can inspect](docs/releases/7.0.0.md)**

Create an Original and keep its proof through signing, public delivery,
reopening and inspection. Follow the public economy in Analytics and Ledger.
Open Governance through the same retained Bank experience. The build guards the
working creation and publication path. The exact [implementation inventory](docs/releases/7.0.0-commit-inventory.json)
and [qualification record](docs/releases/7.0.0-qualification.md) document the
source and verified release state.


**[Bankeiz 6.0 — Your work. Your money. Your economy.](docs/releases/6.0.0.md)**
Published November 17, 2026 from `b72fdcce`. The release connects client Workspaces, standalone invoices, portable
order payments, retained Originals, public presence and offline proof inspection.
The exact v5-to-`73c75a99` recap covers 130 commits and 1,161 net changed files;
the final valuation/profile-sharing and release cohort is included in the published tag.
The [qualification record](docs/releases/6.0.0-qualification.md) separates the
published source, local qualification, CI, deployment and live acceptance.
This is not an SDK npm or
v130 release, and it does not relabel historical qualification.

**[Version 5.0.0](https://github.com/kojibai/reality-grade-banking/releases/tag/v5.0.0) — Keep your work, value and proof connected.**
Published November 6, 2026 from `10b5fd1`. The release brings immersive Feed,
Discover and People, fuller Original creation and PBI signing, complete carried
public state, the merchant Counter, email payment handoff, connected Notes and
expanded independent receiving and Registry tools together.
The [full recap](docs/releases/5.0.0.md) covers the changes since v4.
The [qualification record](docs/releases/5.0.0-qualification.md) records the
production build, 6,064 passing tests with zero failures or skips, desktop/mobile
checks and the separate deployment and live-acceptance evidence.

[Version 4.0.0](docs/releases/4.0.0.md) — Money that shows its work.
One connected account brings money, Originals, shares, a financial agent, contacts,
Calendar, booking and full-screen meetings together. The practical guide and
populated interactive walkthroughs show the controls, results and evidence.
The [qualification record](docs/releases/4.0.0-qualification.md) identifies its
exact source, checks, operating boundaries and publication.

[Version 3.0.0](https://github.com/kojibai/reality-grade-banking/releases/tag/v3.0.0)
was published October 22, 2026 from `dcfb7ed`. Its [full notes](docs/releases/3.0.0.md)
and historical qualification remain available.

The retained [v2.0.0 source tag](https://github.com/kojibai/reality-grade-banking/tree/v2.0.0)
identifies `3368876`. Its [full notes](docs/releases/2.0.0.md) and historical
qualification record remain available.

[Version 1.0.0](https://github.com/kojibai/reality-grade-banking/releases/tag/v1.0.0)
remains published from October 20, 2026 at `2231301`. Its
[release record](docs/releases/1.0.0.md) and
[qualification record](docs/releases/1.0.0-qualification.md) remain intact.

[Current capabilities](docs/current-function-boundaries.md) distinguish
implemented connections from their deployed assessment. Dated
[verification records](docs/verification/) identify the exact commands, sources,
builds and tested scope. Synthetic proof/writer checks, browser lifecycle
checks and real-device financial qualification remain separately identified.

Bankeiz integrates Receiz through its coordinated SDK, MCP and AI Skills.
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
