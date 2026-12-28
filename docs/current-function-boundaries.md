# Current Bankeiz capabilities and operating boundaries

Reviewed for the Bankeiz 16.0.0 release. This map describes what the
implementation supports. The release record separately tracks local tests,
production deployment, and device-specific financial assessment.

Bankeiz is the live product built on Receiz. Its open implementation also
includes receiving requirements, independent inspection, matching native
source and integration materials. Product release publication follows the
[versioned qualification record](releases/16.0.0-qualification.md).

Proof-native cash is the money held and used through the supported account and
Note contracts. Its source records preserve the funding, ownership and history.
Reserve and Settlement describe the exact funding composition underneath one
ordinary account amount; they do not require the user to choose separate kinds
of money. A dollar reference, an asset valuation and an executed payment each
retain their actual meaning.

## Product connections

| Capability | Implemented connection | Assessment boundary |
| --- | --- | --- |
| Account and Receiz ID | New accounts export Receiz's Identity Record PNG artwork with the complete same-key portable identity embedded before the existing owned seal; imported Seals retain their exact original bytes and filenames | Device-held authority, account projection and communication use the same admitted identity. Complete history/holdings depend on its source scope; a current balance does not invent a missing historical timeline. |
| Send and Receive | Existing Receiz Wallet recipient/quote/transfer, profile/contact search, receiving links, exact nonce recovery and automatic Reserve-first funding | Existing working path, reported successful by the user. A new deployment is assessed with its original receipts and exact account bindings. |
| Public profiles | Same Receiz identity, synced editing, named links, identity evidence, inline public collection and Public Activity at `/username/` | Anonymous output is public-only. Private balances, transactions, messages and owner Insights do not become public profile activity. See [profile contract](PUBLIC_PROFILES.md). |
| Send to email | Enter an email in Send to use the recorded payment invitation. The original recipient and payment reference are retained through account entry. | A verified recipient and the existing Wallet record determine account access and credit. Reopening the invitation preserves the same payment. |
| Hosted checkout | Dedicated `/pay/username/` page, automatic device identity, optional Identity Record save, Card/Balance/all three Note types, one exact review, confirmed-credit continuation and original recovery; shared links/buttons/in-person QR | URL amount is an editable prefill. Trusted order fulfillment/refunds and native card-present terminals need their supported separate contracts. No fresh identity replaces an unreadable saved record. |
| Counter | Receive → Counter saves a fixed-total checkout and shows its link and QR. The merchant sees admitted matching payments and their receipts. | Use the recorded payment to confirm the sale. Native processor-supported card-present acceptance has a separate integration. |
| Standalone invoices | Receive creates a canonically sealed, itemized PDF for the selected client; send/copy link, retained issuer/recipient reopening and explicit existing fixed-sale checkout | Authored business details are not a verification badge. Reading or sending does not prove payment; links disclose their billing details. Existing owner, exact total, customer approval and payment guards remain. |
| Portable order integration | Source-distributed `@bankeiz/payments` package uses merchant-owned exact orders, existing checkout, authorized receipt confirmation and an atomic store | No platform approval or new writer. Operators supply their own application/consent/credentials/fulfillment; the package cannot sign, charge or claim for a customer. |
| Public conformance | 16 receiving requirements, 14 Note laws, 12 browser verification groups, 33-case language-neutral adapter suite, original inspection and reproducible engineering evidence | Results bind their exact scope/build; production receiving and protected custody use their required original operating evidence. |
| Conformance credentials and workspace | Canonical proof-bearing PNG with transcript and holder; independently verified public original; matching private identity admission for workspace access | Public certificate copies grant no login or financial authority; historical originals retain their exact assessed build. |
| Card deposits | Existing Receiz embedded checkout, exact session retention, return and credit confirmation | Provider payment and accepted Reserve credit are distinct; the final production path needs its actual credited source. |
| Card-funded Send | Existing credit-card checkout funds the retained Send shortfall and resumes the original recipient and amount after confirmed credit; Back to send restores editing | Fully funded Sends add no checkout work. Unknown transfer results cannot start another card payment; processor limits and the minimum charge remain explicit. |
| Connected Notes | Existing account authorization, exact native funding/claim, automatic Reserve/Settlement/composite composition, encrypted source/intent retention and exact recovery | No offline-custody enrollment for ordinary connected creation. Bankeiz uses the supported Receiz Note contract; exact deployed financial evidence remains part of release qualification. |
| Connected Open Notes | Leave the recipient blank to make an Open Note, or choose a recipient to address it to their account. The holder shares an Open Note as its complete original image. | The first eligible deposit consumes the original funding once. Sharing the image passes on the same proof. |
| Offline Note handoff and receipt | Verify and retain a completed addressed original without custody enrollment. A funded Note with signed onward authority passes through multiple holders offline. | The final holder connects to deposit once. Until then the Note is held separately from confirmed account credit. Creating a new Note from an unqualified device’s regular balance uses connected funding. |
| Regular-balance Send nearby | Review and show a signed payment QR while offline. The recipient scans and saves it offline. | The recipient reconnects to confirm against the sender’s available balance before spending. The sender stays offline. |
| Regular-balance payments with a paired witness | In Send or Receive, pair both Wallets with the same separate witness and prepare the sending balance while connected. The witness scans the owner’s signed approval and shows the committed QR. The sender scans it to retain the debit. The recipient scans it to receive and pays again offline during the signed funding window. | The witness participates in each payment and retains its own key and payment history. Each Wallet returns unused funds through a signed witness release and a connected balance update. The native route and physical-device verification are required for release. |
| Protected continuous-offline custody | Existing native qualified authority, handover, exact-head consumption and antirollback contract | Genuine protected state, prepared resources and physical-device qualification remain required. Bank's prepared local-credit selector remains disabled pending qualification. |
| My history | Account-bound retained history, All/Sent/Received views, familiar event names, exact transfer values and confirmed Note receipt projection | Only admitted original debit/credit IDs become financial activity. Pending receiving requests and unconfirmed outcomes do not create credit rows. |
| Global/private host Ledger | Supported Receiz activity reads project modern Reserve, Settlement and composite Note creation/deposit/refund from the admitted source | Qualify the actual returned originals and source bindings. A selected native refusal cannot switch to a weaker source. |
| Funding detail | Carried source relationships and calculated oldest-available-first FIFO attribution, including multiple proof/funding sources | Calculated pooled attribution is labeled as such. It does not rewrite an individual allocation recorded by the original transfer. |
| Public Market and Explore | Existing public originals, content categories, retained valuation operands, charts, discovery, source inspection and individual asset pages | Valuation, backing, supply, available liquidity and executed price remain distinct. Missing operands never acquire invented history. |
| Asset ownership actions | Standalone Buy ownership/Take cash reuse the existing Receiz Market quote/trade/recovery and account/card-return path | Only supported assets/actions are offered. Actual paid credit and live purchase/sale are assessed separately from synthetic browser fixtures. |
| Send ownership | Transfer held Market shares directly, or commit a Whole Original or exact byte ranges against one ownership head. The recipient opens the supported transfer and see their held ranges. | Whole and piece transfers commit while connected. Reconstruction needs the complete matching set of pieces. Market shares track their own units and holdings. |
| Issued currencies | Issue a currency, service credit, coupon, or rewards unit from Add → An asset. Configure supply, creator allocation, and funded pool pricing where required. View and trade holdings, send units, and link a ratified charter from the currency page. | Supported issuer actions follow the original issuance terms and linked governance. Prices depend on actual market quotes and liquidity. |
| Currency governance and use | Supported issuance sets a fractional denomination, sale schedule, and recorded governance terms. Open the linked charter from currency details, or use a held currency in the existing Send flow and supported services such as Discover placement. | Exact issued units, holder eligibility, and signed venue and charter terms control the applicable actions. |
| Currency Notes | Create a redeemable Note from units held in an existing issued currency, with optional custom artwork. Add → Notes and Receive → Deposit a note route the admitted Original to the relevant deposit flow. | Redemption returns the issued units once under the currency Note contract. Ordinary Settlement Notes keep their existing funding and redemption paths. |
| Investments | Assets displays account-wide Receiz Market share positions before proof objects and Showcase, with exact shares, current value, cost basis, unrealized return, recorded trades and the existing Buy ownership / Take cash review | Connected holdings use the supported portfolio contract and existing `receiz:wallet.read` permission. This private observation is display data, not a balance, ownership admission or trade authority. |
| Public original creation | Adaptive original/cover/attachment/text composer, optional automatic backing, same-source immediate profile/Market adoption and retained public delivery | [Composer qualification](asset-composer-qualification.md) records effective capacities and headless contract dependencies. Pending delivery is distinguished from anonymous availability; retry does not create or fund another asset. |
| Asset media and proof back | Same mounted original through object flip/full view, carried live-player manifest material, native audio controls and individual sharing art | Playback stays with the mounted asset through its proof and full-view controls. Feed music has a separate persistent session and mini player across supported in-app navigation. Universal playback for other asset players remains follow-up work. |
| PWA notifications | Opt-in message and call alerts through the existing Receiz sender and Bankeiz service worker | No new notification service or polling. Actual installed-device delivery follows permission, browser/OS support and the deployment described in [notifications](pwa-notifications.md). |
| Messages, groups and assistant | Existing Receiz conversations, network profile search, contacts, encrypted local inbox retention, real typing/streaming and entitlement-bound assistant/upgrade flow | Reuses Receiz communication and access. No separate Bank identity or messaging service; selected context and financial approvals retain their own boundaries. |
| Relationship Workspace | Private Twin, Work and Context; manual/branded proposals, invoices, PDF/DOCX/XLSX/PPTX documents and complete agreement/consent Originals | Actual owner, conversation, document, terms and party bindings remain exact. Explicit Send and consent are separate from drafting, sharing and paid status. Unknown sends recover the same attempt. |
| Email and booking continuity | Supported Receiz email replies, matching invitation/account/attendee entry, clear appointment times and existing owner notice preferences | Native account/email ownership and existing communication/calendar authorization remain; no new email or booking authority. |
| Calls | One existing native controller/media lifetime across Messages closure, selected-thread changes and retained public navigation; draggable compact controls and actual SPA restore | Browser/OS/network suspension and process termination are outside the documented in-app lifetime. Synthetic browser checks do not establish a real two-device network call. |
| Drive and shared folders | File and folder links, working-file downloads, sealed image export and offline reopen | Link access follows the current grant. A saved copy stays with its holder. Interactive HTML requires browser support and explicit camera consent. |
| Public Ledger and Memory Crystal | Existing source inspection and local export/reopen of the already-held Ledger/display context | Local save requires no extra Ledger fetch or Crystal service. Consent-bound publication/disclosure has its separate native contract. |
| Account proof and verification | Existing original-source reader, deliberately shared proof, exact snapshot/live selector and native v4 closure support | Complete private owner archives, actual source availability, disclosure authority and physical custody remain specific to the admitted closure; unsupported components are not invented. |
| Neurons and Twin | Wallet retains account-bound holdings, opens the shared Receive panel and displays measured compute prices. Eligible units fund work or move under the applicable market rules. | A retained balance or indicative price cannot authorize execution. Check currency rules, live terms and the exact receipt. |
| Offline restart | A retained verified Kai point and same-account history survive loss of a live reader. A valid later observation extends the view. | Time spent closed is unknown without evidence. Freshness-sensitive actions keep their original requirements. |
| Public updates | Readers with the selected revision receive changed rows, withdrawals and ordering information. An invalid delta triggers full recovery. | Public membership describes display. Ownership, authorization and settlement remain bound to their originals. |
| Public guides | Retained same-document pages, category/audience explanations, source-backed depth, unique public metadata and responsive shared footer | Pages explain implemented scope; no guide or social preview grants financial authority or certifies an operator. |

## Value and source rules

Reserve retains its admitted funded denomination and backing. Settlement
retains exact Phi and the supported deterministic dollar presentation. One
account displays their supported total, and automatic funding preserves each
component in the original result.

Historical charts use admitted movements, actual supported origins and the
pinned pricing method. Computed valuation samples are distinct from dated
transaction quotes, current spend authority and realized proceeds.

The selected native source remains stronger than a service response,
cache or interface label. Original values, participants, exact coordinates and
financial results must bind to the existing admission and execution contracts.
A selected absence/refusal cannot silently activate another financial writer.

## Connected Notes: current state

Online creation on devices without qualified offline custody is implemented
through the distinct connected-account profile. It preserves exact account
authorization, funding, retained private Note custody and once-only claim.
The [connected contract](connected-notes-v129.md) and
[continuity standard](note-continuity-standard.md) define the boundary.

Bankeiz uses the existing connected Note contract through Receiz. The user
reported successful creation and deposit on an iPhone. That report is useful
product evidence; it does not replace inspection of original receipts or complete
qualification of every rail/device/recovery case. Note activity is projected from
confirmed original receipts and the supported Receiz activity response.

Receiz supplies the infrastructure through the SDK, MCP and agent skills. Bankeiz
composes its supported account, asset, proof and communication capabilities;
local encrypted custody and retained presentation preserve their own roles.

## Separate integration families

The existing working Wallet Send and current Market share-trading path are
distinct from the additional generic prepared native asset/payment families.
The latter retain their own source and execution qualification; they are not
a prerequisite for an ordinary working Wallet transfer.

- **Funded native assets and offers:** exact backing locks, conserved supply,
  signed positions, paired effects and redemption require the actual qualified
  selected custody and available offers. Public original sealing is a separate
  publication action; it does not fabricate cash backing.
- **Physical assets:** intake/definition and carried delivery instructions do
  not themselves prove custodian acceptance, title, transferable rights or a
  completed physical redemption.
- **Wire deposits:** no routing instructions are invented. Actual
  account-bound instructions and operator banking configuration are required.
- **Programmable automatic spending:** no old demonstration rule is promoted
  into a live mandate. Source-bound limits, revocation and qualified execution
  remain a separate financial integration.
- **Consent-bound source publication:** local retention/inspection and public
  disclosure are separate actions. Neither a local export nor a successful
  upload grants new credit, ownership or future-history permission.

See [native assets/account proofs](native-assets-and-account-proofs-v129.md),
[source closures](private-artifact-and-note-source-closures-v129.md) and
[the complete release process](release-process.md) for those exact contracts.

## Follow-up product work

The [implementation queue](implementation/remaining-work.md) covers balance
display preferences, additional merchant adapters and refunds, native
card-present acceptance, a claim/status locator embedded in a Note, and
persistent playback for asset players beyond Feed music. Nearby Note QR
handoffs, email payment invitations, Counter, and the portable order integration
are implemented and described above.

## Evidence discipline

Local source tests, independent review, browser behavior, installed schema,
deployed host and physical-device financial qualification are separate
records. Version pins and a successful build do not substitute for actual
financial outcomes. Preserve originals and exact pending intents throughout
recovery, upgrade and rollback.

The integration preserves the Receiz identity, financial authority, messaging
and proof contracts. Native application and custody qualifications remain
capability-specific.

## Investment presentation

The connected portfolio reads all active asset positions and account trade
records, including purchases made directly through Receiz. Both loaders use
stable ID cursors and exact integer text fields; an unreadable page refuses the
refresh rather than presenting a successful partial portfolio. The host bounds
one complete observation to 10,000 positions and 100,000 trades.

Bankeiz reuses the open identity's verified carried Market snapshot or encrypted
same-identity retention for initial holdings. One shared read refreshes the
account in the background; focus/online reads are coalesced for 60 seconds and a
confirmed Market trade invalidates that observation. There is no per-holding
polling, second wallet read, or added price request. Closing the identity clears
the private public-page presentation. Private fallback metadata is never placed
in public asset retention or shared links.

Current value marks exact owned shares against the retained public price, or
uses the last recorded Market price where no public price is available. Cost
basis is the remaining recorded acquisition basis. Unrealized return compares
those values; missing basis stays unavailable. Cash and Showcase valuations do
not become purchased holdings or get added again to the account balance.

A local worker builds historical **value**, using recorded quantities only when
net purchases and sales reconcile to the current position and the public asset
carries bound pricing operands. Purchases and sales change that curve, so it is
not labelled investment performance. Unsupported history remains a current
observation. Completed samples are reused on pulse updates. The current-holdings
chart excludes exited positions; the account's separate Trade history retains
those recorded trades.

Standalone asset pages append Your investment and Your trades only from an
already open private portfolio. No public order book or public trade tape is
invented. Existing Market quote, approval, execution and recovery rules remain
unchanged. Qualify the supported portfolio capability against the deployed
Bankeiz integration; synthetic tests and browser fixtures do not establish a
live purchase or sale.
