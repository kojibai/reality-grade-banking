# Bankeiz | The architecture of a proof-native economy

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

**Proof-native** describes the relationship between an economic fact and
its evidence. The source carries the information a recipient needs to check
the fact. A participant holds that source, passes it on with its history
and receives later verified changes through the same rules.

[Open the application](https://bankeiz.com/) · [Operating manual](https://docs.bankeiz.com/) · [Examples and limits](current-function-boundaries.md) · [Receiving standard](../institution/receiving-standard.md) · [Release archive](releases/README.md)

[The public standards, conformance system and sixteen engineering milestones](engineering-record.md)

## How to read this system

The application connects three kinds of work. People **create** records
they keep, **exchange** value and rights on agreed terms, and
**govern** shared activity. A receiver independently examines the evidence the holder shares.

```mermaid
flowchart TB
  I["Person and device-held Receiz ID"] --> W["Wallet and payments"]
  I --> C["Creative work and client relationships"]
  I --> G["Organizations and charters"]
  C --> P["Profile, Shop, bookings and Originals"]
  P --> T["Orders, transfers and trades"]
  W --> T
  G --> V["Proposals, ballots and decisions"]
  V --> U["Governed currency settings"]
  U --> T
  T --> R["Receipts and ownership history"]
  V --> E["Disclosed evidence"]
  R --> E
  P --> E
  E --> D["Independent verifier or receiving application"]
```

These are relationships between records. Publishing a work, giving consent,
authorizing a payment, transferring ownership and casting a ballot each
requires its own action. The following examples illustrate the product.
The linked tests and contracts identify what was actually exercised.

## One person keeps the thread

### Identity, custody and disclosure

Open a new account or bring an existing Identity Record. The same Receiz ID
appears on a proposal, a booking and an ownership transfer. A public
username helps someone find you. The signed binding identifies the party
in the transaction. Keep the recovery material private, even when a profile,
portrait, banner and collection are public.

The Vault holds private material. An owner selects evidence to disclose
for a specific purpose. A buyer needs the receipt for one order. An
assessor needs the original file, its carried history and the verifier.
Neither needs the owner's private signing material.

[Account entry](account-entry-frozen-invariants.md) · [Backup](https://docs.bankeiz.com/backup/) · [Disclosure](https://docs.bankeiz.com/disclosure/) · [Vault tests](../tests/vault-disclose.test.ts)

### Money, sources and time

Households receive a payment, add funds, choose a recipient by account
or email and approve one amount. Behind that amount the Wallet preserves
Reserve, exact Settlement units or the split between them. A supported card
funding step precedes the transfer. The payer later inspects which
operation received credit and what it funded.

Trace a receipt back through Ledger. A direct source reference shows
an actual relationship. A first-in, first-out calculation explains pooled
spending. The calculation remains an attribution. A chart displays an
estimated value while the receipt keeps the units and terms recorded at
execution.

Kai gives the account a verified point in time. On a cold restart the
reader continues from verified history even if the global reader cannot
respond. It has no evidence of elapsed time while the app was closed.
A new observation extends the history. The phone's date cannot manufacture
a signed point, an expired permission or a fresh quote.

[Money](https://docs.bankeiz.com/reserve-settlement/) · [Funding](https://docs.bankeiz.com/funding/) · [Source attribution](../src/receiz/ledger-wallet-fifo.ts) · [Recovery](https://docs.bankeiz.com/recovery/)

### What moves when the network disappears?

| People have | What the next person does | What completes the operation |
| --- | --- | --- |
| A signed nearby payment from a regular balance | Scan the QR and save the instruction while both devices are offline | Recipient reconnects to confirm available funds and credit before reuse. |
| A funded Note that allows signed onward transfer | Check the complete Note, retain the handoff and pass it to another named recipient under its terms | The final holder connects for the eligible account deposit. A retry recovers the existing outcome. |
| Prepared Wallet cash with the required custody | Use eligible received value for another supported nearby payment before reconnecting | The Wallet reconciles the retained sequence and handles unused funds under its custody rules. |
| Two Wallets paired to a separate witness | Present signed approval to the witness and exchange the committed QR within the funding window | The witness participates in each payment. Both Wallets keep their records for recovery. |
| A previously funded currency Note | Carry the units and use the matching deposit path | Redemption checks the exact issuer, units, source and eligible recipient. |

Opening a file and minting fresh spending authority have different
requirements. A device retains a valid addressed Note without enrolling
for new offline issuance. Creating new funded Notes entirely offline
requires prepared funds and qualified protected custody. A copied QR cannot
multiply the backing.

[Note continuity](note-continuity-standard.md) · [Nearby Wallet exercise](releases/8.0.0-qualification.md) · [Seven-account handoff](releases/11.0.0-qualification.md) · [Device assessment](https://bankeiz.com/conformance/#device-evidence)

## Work, exchange and commerce

Organizations coordinate people, time, documents, inventory and money.
A business relationship spans a first conversation, a signed agreement,
delivery and payment. Each step leaves a record with a distinct purpose.

| Step | What people do | What they retain |
| --- | --- | --- |
| Meet | Continue a direct or group conversation, reply through supported email, place a call or invite a participant to a meeting. | The contact, thread, invitation and available meeting records. |
| Schedule | Offer times, collect booking answers and confirm a slot. | The appointment, scheduled time and separate record of the scheduling action. |
| Agree | Use a private relationship Workspace and Twin to draft a proposal, revise terms and request signatures. | The exact document presented and each party's consent to that version. |
| Deliver | Share a PDF, Word document, spreadsheet or presentation. Publish or privately transfer the recorded work under the chosen terms. | The delivered file, Original and evidence of any separate rights transfer. |
| Invoice | Issue an itemized sealed PDF to the selected client and share the invoice link. | The invoice and the particular checkout the client reviews. |
| Sell | Run Counter in person, sell editions through Shop, offer a protected Original, or integrate order payments in another store. | The selected product, variant, quantity, order and buyer-specific checkout. |
| Reconcile | Confirm the intended receiver, amount, order and credit. Follow the receipt to Ledger and inspect the sources. | An operation identifier for recovery and a receipt for the confirmed result. |

A product link serves many buyers. Each checkout has its own identity.
If a buyer loses a reply, the merchant recovers that attempt and checks the
outcome before delivery. A return URL alone cannot establish payment.
The [portable integration](../integrations/payments/) brings the same
order check to an external store.

[Meetings](https://docs.bankeiz.com/meetings/) · [Business and domain setup](https://docs.bankeiz.com/business-setup/) · [Document consent](../tests/document-consent.test.ts) · [Invoice delivery](../tests/invoice-delivery.test.ts) · [Merchant contract](../institution/accept-payments.md)

## The work becomes an asset

An owner seals a file, retains the exact Original and signs it before
public distribution finishes. A public listing
carries artwork and permitted media while a protected file travels through
its own delivery path. Creators reopen the work, inspect the proof
and recover delivery without creating a second Original.

A book, image, film, document, essay or collectible enters the same
public collection. Profiles, Explore, Discover, Feed and Market present
different ways into that collection. A reader with the matching prior
collection receives additions, removals and changes in order. The reader
keeps accepted history through an unavailable request and respects known
privacy restrictions.

### Four forms of ownership and delivery

| Object | Question to ask before the exchange |
| --- | --- |
| A complete Original | Which exact file, owner history and rights does this transaction cover? |
| Specified pieces | Which byte ranges move? A complete matching set reconstructs the file. What remains with the sender? |
| Market shares | How many shares does the seller hold, how many move and what trading terms are available? |
| A share certificate | Which shares does it carry, who has authority to deposit it and what record establishes that deposit? |

Owners inspect investments, historical prices, trades and proceeds.
Backing, quoted value, available liquidity and an executed sale answer
different questions. Check the stated rights for intellectual property
or any physical item associated with a work.

[Original custody](../src/receiz/composer-original-custody.ts) · [Piece transfers](../src/receiz/original-pieces.ts) · [Certificates](https://docs.bankeiz.com/certificates/) · [Trading](market-trade-execution.md) · [Public delivery](held-state-navigation-invariants.md)

## A community writes its own rules

A community defines its unit of exchange, its supply, its uses and the
rules that govern a change in price.
Bankeiz gives each of those decisions a record.

1. **Issue the unit.** Define terms, precision, supply, distribution and
   applicable pricing, schedule and liquidity. Holders inspect the
   issuer, send units and review supported market and Note actions.
2. **Found the organization.** Define membership, offices, thresholds,
   representation, challenges and spending limits. Each founder ratifies
   the exact founding charter. Names sometimes repeat.
   The founding Originals distinguish them.
3. **Link the currency.** For an eligible currency, link the ratified
   charter to specific settings and allowed changes. A price range or
   authority to pause sales has a defined scope.
4. **Decide.** Propose a change against the current settings. Members
   register where required, vote and challenge. Where delegation is allowed,
   a direct ballot overrides the mandate. The applicable closure rules
   determine which evidence must agree before the decision takes effect.
5. **Check execution.** Receivers recount the permitted evidence and
   inspect the applied result. A proposal against superseded settings cannot
   silently replace the newer decision. A poll, an election, a treasury
   authorization and actual spending each have their own consequences.

To see a currency tied to a working service, follow **Spotlight Credit** from
a holding to eligible placement time in Discover. The holder selects the
Original and reviews duration and cost. Placement changes exposure. The work
retains its own identity and history.

[Currency guide](https://docs.bankeiz.com/assets/) · [Voting workspace](https://bankeiz.com/vote/) · [Binding rules](voting-governance-contract.md) · [Election tests](../tests/governance-elections.test.ts) · [Execution tests](../tests/governance-execution.test.ts)

## Intelligence has a cost, a context and an owner

**A private Twin remembers what “that payment” means.** In one test an
owner asks about the last payment to Sam. The answer is $2. A new $5 payment
arrives. The follow-up “How much?” still refers to the $2 transaction. A
payment from Sam and a payment to Sammy stay outside the answer. Supported
questions about held payments, plans, calendars and drafts run locally.

**A public Twin serves visitors.** Organizations answer questions about
their work and offer a path to booking without opening the owner's private
calendar to a stranger. Owners allocate eligible monthly units to
visitors and keep personal top-ups separate.

**Neurons make compute visible.** A pricing fixture measures 64 replies,
66 model calls and 539 Neurons. Those counts explain different aspects of
the work. Wallet shows eligible units once. Owners inspect consumption,
market terms and pool backing, send units and review a supported sale.
The compute a unit buys, its quoted market price and the proceeds of a sale
each answer a different question.

**An agent has a scope.** Developers give an agent a distinct identity
and carry permitted history between environments. The owner chooses context
and permissions. An answer helps prepare an operation. The exact approval
and the resulting record establish what the operation did.

[Local conversation test](../tests/local-twin-reply.test.ts) · [Measured usage](releases/11.0.0.md) · [Twin workspace](https://docs.bankeiz.com/twin-workspace/) · [Agent identity](https://docs.bankeiz.com/agent-continuity/) · [Permissions](https://docs.bankeiz.com/permissions/)

## Public inspection of the economy

Start in Analytics with a question about public activity. Choose a range,
open a recorded observation and follow a related Ledger entry into its
Original. Compare transaction size, executed price and collection value.
A gap in observations remains a gap. Account holders separately
inspect private history and funding detail.

A Memory Crystal preserves a local view of the public Ledger as held
at capture. A proof download supplies the enclosing Original and carried
continuity for supported independent checks. A saved observation has a date
and a scope. For current ownership and spendability, check for later evidence.

[Analytics tests](../tests/observatory-activity.test.ts) · [Ledger](https://bankeiz.com/ledger/) · [Public text and data](https://bankeiz.com/read/public/) · [Independent verification](https://docs.bankeiz.com/verification/)

## Independent institutions implement the receiving side

An operator starts with inspection alone. Select an Original the holder
is permitted to share. Record the format, verifier digest and scope of the
decision. Reopen it in an independent environment. Then exercise the
operation with an invalid recipient, missing evidence and a duplicate
request. Keep each refusal as well as each success.

| Team | Working materials | Decision |
| --- | --- | --- |
| Product and operations | [Operating manual](https://docs.bankeiz.com/) and [capabilities](current-function-boundaries.md) | Which services work with these devices and connections? |
| Engineering | [SDK](https://docs.bankeiz.com/sdk/), [MCP](https://docs.bankeiz.com/mcp/), [agent skills](https://docs.bankeiz.com/ai-skills/) and [native sources](../native/README.md) | Do we reproduce the reader and preserve its decisions in our own interface? |
| Public sector and institutional reviewers | [Pilot protocol](releases/16.0.0-briefing.md#design-a-limited-pilot) and [qualification](../institution/qualification.md) | Which operator, device, permission and recovery evidence remains outstanding? |
| Independent evaluators | [Profile](../institution/receiver-profile.json), [coverage](../src/conformance/coverage.json) and [assessment procedure](conformance/independent-assessment-procedure.md) | Does another team reproduce the decisions and replay the same inputs? |
| Publishers and research teams | [Reading routes](../public/llms.txt) and [versioned evidence](../public/releases/16.0.0.json) | Which exact record supports the claim, when was it observed and what does it leave open? |

The [source distribution](../SOURCE.md) gives recipients the corresponding
implementation. The [license](../LICENSE), [brand policy](../TRADEMARKS.md)
and [conformance policy](../CONFORMANCE.md) govern different responsibilities.
A new operator must qualify its actual deployment, custody and execution.

## A working example across the system

Start with [the walkthrough](https://bankeiz.com/learn/#tour). Open a film
Original, inspect its public history and save the sealed file. Search for
`@bankeiz` in Explore to see the collection under the same profile. The
[film inventory](../scripts/film-originals.json) identifies each enclosing
record and its media. An owner shares a profile through [Creator Circle](creator-circle.md).
A buyer, a subscriber and a referrer each receive a distinct record.

The same account brings outside services into view through Connections.
Customers pay through the selected channel. The provider holds its balance.
Wallet retains its own funding history. A private Twin uses the context the
owner selects. When a connection breaks, the signed records and saved
payment references give each participant a starting point for recovery.

## A handoff that survives a change of operator

A creator sends a Drive folder through Messages. The client downloads the
application file for editing and keeps the sealed folder image as a record
of delivery. The QR code returns to the live folder under its current grant.
The receipt identifies the recorded amount. A later quote updates the
estimate without rewriting that amount.

A new bookkeeper receives the selected files and checks them with the
published reader. Ledger, Market and Analytics share accepted public
history. The owner keeps private activity in the original account. The
[release walkthrough](releases/16.0.0.md) follows that division of
responsibility from first contact to an independent review.

## How the system grew

| Milestone | What became possible |
| --- | --- |
| [1](releases/1.0.0.md) | Inspect money, assets and their supporting proof in an open implementation with a receiving standard. |
| [2](releases/2.0.0.md) | Connect a public identity to creation, investment positions and payment history. |
| [3](releases/3.0.0.md) | Take hosted payments and assess an implementation through public conformance tools. |
| [4](releases/4.0.0.md) | Bring shares, an agent, contacts, Calendar, booking and meetings into the same account. |
| [5](releases/5.0.0.md) | Discover work and music, run a Counter, sign an Original and retain it through publication. |
| [6](releases/6.0.0.md) | Carry client work from a conversation through documents, invoices, portable orders and offline inspection. |
| [7](releases/7.0.0.md) | Trace public activity through Analytics and Ledger, and inspect the authority behind a collective decision. |
| [8](releases/8.0.0.md) | Prepare Wallet funds and reuse eligible received value in nearby payments before reconnecting. |
| [9](releases/9.0.0.md) | Transfer exact pieces and shares, and issue currencies with a defined purpose. |
| [10](releases/10.0.0.md) | Link a currency to governance and a working service through Spotlight Credit. |
| [11](releases/11.0.0.md) | Measure Twin compute in Neurons, allocate it to visitors and sell products, Originals and appointments through a profile. |
| [12](releases/12.0.0.md) | Carry verified history across interruptions, deliver changed public records and merge new Ledger activity into the existing order. |
| [13](releases/13.0.0.md) | Resume local valuations from a signed receipt after a timer reset while keeping execution authority separate. |
| [14](releases/14.0.0.md) | Recover an interrupted payment, bring existing providers into the account, inspect currency ownership and follow a signed work from publication to sale. |
| [15](releases/15.0.0.md) | Follow held value through Currencies, Activity and Ledger, revisit the same frame of an Original and audit the results under sustained use. |
| [16](releases/16.0.0.md) | Deliver a live project, keep its sealed folder, follow the recorded value and reopen a complete signed Ledger beyond 100,000 entries. |

Each row links to its historical scope. See the [release index](releases/README.md)
for version-specific publication and qualification records.
