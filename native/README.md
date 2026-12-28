# Matching native source · Receiz v132

The SDK matches Receiz v132.0.0 package source at `59b0732232814dad1054c98a5d51a97275f37d64`. Bankeiz retains its application-specific composition and stable v129 artifact URLs. The v132 package retains the sealing core generated at `1def2ed314c465aad9550b9374d3ec9fb03f1fdd`. The rebuild uses the original inputs under `sdk-release-baselines/v131-seal` only to reproduce that core and its worker. The Owner Twin browser readers build separately from the v132 sources under `sdk-release-baselines/v132-owner-twin`. Each is checked against the source manifest. The coordinated SDK, MCP Server and AI Skills version is 132.0.0.

This directory supplies the preferred source and build materials for the two native browser modules distributed by this reference application, plus the matching published SDK source. It is a deliberately scoped extraction, **not the Receiz host repository**. The exact files, SHA-256 hashes, upstream source archive provenance and original build inputs are recorded in [manifest.json](manifest.json).

## Rebuild without a private checkout

From the repository root, use Node.js 24 and the public locked dependencies:

```sh
npm ci
npm run native:check
npm run native:rebuild
npm run native:rebuild -- --sdk
```

`native:rebuild` assembles an isolated temporary source tree and compares the resulting bytes to the checked-in artifacts. It checks the exact Offline Note module, read-only receiver, normalized receiver source map, generated SDK sealing core, Kai worker and canonical parser/valuation seams. `--sdk` also compiles and compares the complete set of 260 JavaScript files from the included qualified preferred SDK source; omitted or extra outputs refuse. It performs no funding, signing, account access or network calls. `npm ci` obtains public build/runtime dependencies; no Receiz host checkout or private credentials are needed. Optional `--output /path/to/directory` writes verified modules there. `npm run receiver:build` writes the verified modules back to `public/native/` without changing their hashes or manifests.

| Material | Purpose |
| --- | --- |
| `receiz/app/` | Actual browser note, verification, identity/cryptographic and deterministic source dependencies |
| `receiz/packages/receiz-sdk/` | Matching SDK TypeScript/JavaScript preferred source, schemas, scripts and offline resources |
| `receiz/scripts/`, `receiz/docs/releases/` | Canonical code-generation inputs and registry projections needed by that SDK build |
| `npm/` | Exact seven runtime package snapshots used by the native artifact build |
| `upstream/` | Preferred cryptographic dependency source and build configuration, including source underlying generated browser/WASM distributions |
| `receiz/zk/`, `receiz/circuits/`, `receiz/public/zk/` | Circuit sources, public setup parameters and existing public proof resources |

The source manifest preserves existing native input paths only to reproduce the original build; it does not contain filesystem credentials or grant access to the original installation. General development tools are installed from `package-lock.json`. Upstream build scripts and lockfiles remain beside each preferred source tree; source-archive URLs, exact commits and archive hashes are recorded in the manifest. Upstream trees omit unrelated tests, benchmarks, example assets and installed development dependencies; tests used by the original build recipe remain included.

## Circuit and public resources

`npm run native:resources` checks the four public Bank/SDK resource hashes. For independent circuit verification, install the general-purpose [Circom compiler](https://github.com/iden3/circom) at **2.1.6**, put `circom` on PATH (or set `CIRCOM_BIN`), then run:

```sh
npm run native:resources -- --circuit
```

This compiles `receiz/zk/sigil_proof.circom` with the included Poseidon source, reproduces the exact witness WASM and verifies both existing proving keys against the rebuilt R1CS and included public Powers of Tau parameters. Public `.zkey` and `.ptau` files are proof-generation/setup resources; they are not identity keys, root signer keys or trusted-setup secret entropy. The established setup keys are verified, not regenerated. Do not create replacement setup keys and represent them as the original resources.

## Distribution boundary

Read [DISCLOSURE.md](DISCLOSURE.md) and [NOTICE](NOTICE). The source is usable and modifiable under its applicable licenses; disclosure is intentional. A clone gains implementation knowledge, not production permissions, custody, customer identities, funded balances or official endorsement. Source availability and reproducible bytes are separate from financial qualification.

The normal application build publishes an exact, content-addressed source archive and inventory at `/source/index.json`, linked from `/legal/`. `npm run source:verify -- --rebuild` checks that archive and rebuilds the native artifacts and SDK from its clean extraction, reusing only publicly locked npm dependencies. Preserve the archive alongside the object-code release; do not replace old source archives with unrelated new revisions.

## Application composition changes

Historical wallet display also includes the exact v129 `app/utils/phi-issuance.ts`
source. `manifest.json` records its separate `historicalValuation` provenance and
hash. The application adapter changes only its valuation imports to use the
locked SDK; tests enforce that correspondence. See
[historical account valuation](../docs/historical-account-valuation-v129.md).
These computed chart points are display data, not financial credit or recorded
historical quotes. Native Note/receiver and published SDK bytes are unchanged.

The source commit identifies the upstream v129 base. `manifest.json` additionally records application-specific composition patches with their original and modified source hashes. The Bankeiz WebAuthn realm patch changes only the Bank note browser composition: Bankeiz uses `bankeiz.com`, while existing Receiz Bank credentials retain `receiz.com`. It does not modify the pinned SDK package sources, published SDK JavaScript, verification roots or note custody requirements.

After an intentional composition-source edit, update its indexed source/input hashes and run `node scripts/rebuild-native.mjs --refresh-composition --output public/native`. Normal builds continue to require exact reproduction of the committed artifacts.


### Account-destination receipt composition

The indexed `accountReceiving.ts`, `accountTransfer.ts` and `accountDeposit.ts`
add a signed account destination and a lossless PNG envelope around the existing
v129 sender-consumed terminal. The recipient reopens that whole terminal
without a receiver authenticator; the existing native credit verifier admits
connected redemption. `browser.ts` retains intent and completed terminal bytes
before packaging. The read-only institutional verifier exposes inspection of
the same terminal without signing or submitting credit.

These are Bank application composition patches recorded in the manifest,
not modifications to published SDK sources, roots, qualification or the
prepared-credit flag. They do not implement online creation on nonconforming
custody. See the [complete field/operation contract](../docs/note-account-deposit-v129.md)
and [continuity laws](../docs/note-continuity-standard.md). New synthetic fixtures
verify this boundary; they do not qualify a physical device or live funding.

### Public asset original composition

`asset-publication.v129.mjs` lazily composes the existing Receiz imported-source
reader, exact custody, sealed Showcase placement and complete-source publisher.
`manifest.json` records its `assetPublicationInputs` and separate composition
provenance. Its new dependency authoring/runtime trees and notices are retained
alongside the existing native sources. Rebuilding this module does not replace
the pinned Note/receiver modules or the published SDK package. See the
[public asset publication contract](../docs/public-asset-publication-v129.md).

The local creator projection reuses the same admitted device-owner binding as
publication, associating its signed identifier with the chosen account name.
The imported Original download selector returns the retained sealed native file
when present; historical bundle-only Originals retain their exact complete
source. File verification runs on explicit download, without adding a creator,
signing, or page-opening prerequisite.

## Direct Note delivery

Bankeiz composes the existing connected Note funding, per-Note authority and canonical PNG seal into one transferable image. Save and send the original PNG; the receiver imports it and signs the existing account claim. No account signing key or private account opening is included. A copied file cannot produce a second accepted credit.

## v129.5 bounded verifier source

The source manifest records the SDK/resource refresh above the retained upstream
base and existing Bank application patches. The Note writers, receiving and
rollback implementation remain intact. The current v1–v3 financial programs
retain their effects; SDK order-v4 functions require their separately admitted
v4 policy and are not selected by these Bank call sites. Canonical parser
generation targets both the SDK and the Vault's existing interpreter/export
surface. Runtime capacity refuses as unavailable without declaring retained
Originals invalid. Existing signed fixtures and content-addressed source
archives remain unchanged.

The v129.5 release coordinated SDK, MCP and AI Skills at 129.5.0. Preferred-source adaptations
retain their own exact provenance and do not publish or overwrite an npm
package. Coordinated installation, the normal release check and source-archive
qualification remain separate distribution gates.

The optional recipient account UID is covered by the existing issuer and funding signatures and checked by the native handover, claim and receiver verifier. Omitted recipient terms preserve the existing bearer Note signing bytes. This browser-source patch changes no published SDK package or verification root. Its exact source and review hashes are recorded in the composition manifest.

## V6 canonical valuation-reader adaptation

The eight-path preferred-source amendment follows upstream Receiz commit
`37fd89794af93a615ffcdd8a2a189ebb3cd97755`. The existing offline verifier
reuses canonical Source custody for its read-only valuation, sampling and replay
operations, preserving its standalone artifact reader. Known Kai/frequency,
Source-bound PBI and supported SVG declarations use the existing projectors and
Wallet normalization, with privacy, exact coordinates and malformed-input
refusals retained. At v6, SDK/MCP/AI Skills remained at 129.5.0; the new `129.5.1` replay
interpretation does not publish or overwrite an npm package. See the
[scoped evidence](../docs/verification/2026-11-17-v6-reader-sharing.md) and
[final release ledger](../docs/releases/6.0.0-qualification.md).
