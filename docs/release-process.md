# Release process

The [Bankeiz 11.0.0 release record](releases/11.0.0.md) and [qualification status](releases/11.0.0-qualification.md) track the Receiz 130 upgrade.

See [Bankeiz 10.0.0](releases/10.0.0.md) and its [qualification and publication record](releases/10.0.0-qualification.md) for current source, CI, deployment, and live evidence.

The [Bankeiz 9.0.0](releases/9.0.0.md) and [Bankeiz 8.0.0](releases/8.0.0.md) releases retain their own qualification records.

See the [v7.0.0 qualification and publication record](releases/7.0.0-qualification.md)
for its exact release state. Bankeiz 6.0.0 was published as
[Your work. Your money. Your economy.](releases/6.0.0.md).
Its [qualification record](releases/6.0.0-qualification.md) separates the exact
committed recap, final reviewed source, local qualification, CI, publication,
deployment and live acceptance. The [v6.0.0 tag](https://github.com/kojibai/reality-grade-banking/releases/tag/v6.0.0)
identifies `b72fdccef263cd32179987ff86644f64b697faaf`, published November 17, 2026.
Product 6.0.0 metadata does not change the
coordinated Receiz SDK/MCP/AI Skills 129.5.0 pins or publish v130.

The preceding publication is **5.0.0**,
[published November 6, 2026](https://github.com/kojibai/reality-grade-banking/releases/tag/v5.0.0)
from `10b5fd1694d2c287361e3e29c28251359b73cee5`. Its
[full release record](releases/5.0.0.md) describes the product and open
implementation; the matching [qualification record](releases/5.0.0-qualification.md)
records its exact source, checks and publication. The tagged package/lockfile
metadata remains 4.0.0 and the Receiz SDK/MCP/AI Skills remain 129.0.0.
This documentation update does not rewrite that tagged source.

The [release index](releases/README.md) retains every version and links the
concise changelog. Earlier release records remain unchanged. Source preparation,
deployed capability assessment and GitHub publication are recorded separately.
A tag identifies source; it does not grant an unassessed financial or device
capability.

Record the Bank commit, exact lockfile, coordinated Receiz package versions, registry/operation digests and generated module hashes. Read the current capability matrix in the root README and `institution/receiver-profile.json`.

1. Run `npm ci`, `npm test`, `npm run typecheck`, `npm run receiver:check`, and `npm run build` from a clean checkout. Run `npm run vercel:check` when qualifying emitted Vercel build output; it requires that output and is not a substitute for native financial qualification.
2. Review the complete diff, including generated module provenance, public source maps, asset/font notices and package changes. Keep private credentials and account evidence out of artifacts. Changes to protected financial behavior require independent review and the exact source/refusal/recovery evidence.
3. Inspect the actual mobile/desktop UI, touch tooltips, keyboard/focus, reduced motion, note amount/rail presentation and original PNG export/import. Document what was actually exercised. Do not equate artwork or synthetic fixtures with an issued note.
4. Complete the capability-specific [receiver qualification](../institution/qualification.md) and existing [native note release gates](offline-notes-release.md) before enabling live financial behavior. Record unresolved services, signer contexts, hardware and authorization separately.
5. Preserve [LICENSE](../LICENSE), [NOTICE](../NOTICE) and [third-party rights](../THIRD_PARTY_NOTICES.md). Run `npm run native:check`, `npm run native:rebuild -- --sdk`, `npm run license:check` and `npm run source:verify -- --rebuild` after building. Verify the direct `/legal/` source download and retain the exact source archive alongside each covered object-code release, as described in [SOURCE.md](../SOURCE.md). Compatible licensing permits modifications; copied notices and embedded source alone do not certify complete distribution compliance. Official branding and technical claims follow [TRADEMARKS.md](../TRADEMARKS.md) and [CONFORMANCE.md](../CONFORMANCE.md), without adding GPL restrictions.
6. Have an authorized operator push/deploy the reviewed commit. Verify the exact deployed build and source hashes. Observe the complete route and independently verified result; a successful deployment or HTTP response alone does not qualify a financial operation.

Retain the prior release and exact pending-intent compatibility. A rollback must preserve possibly committed operations and their original recovery coordinates. Do not discard pending funding/redemption records or generate fresh intents to simplify rollback.

## Versioned publication

1. Prepare the complete versioned notes, concise CHANGELOG entry and matching
   qualification record using [the release template](releases/TEMPLATE.md).
   Set package.json and package-lock.json to the approved product version on
   the release commit. This labels the source, not a qualification outcome.
   State preparation, qualification and publication separately. Do not assign
   an invented release date or claim a Git tag exists before it is published.
2. Finish the exact deployed/device assessment for the advertised scope and
   record its immutable source, host/build coordinates, applicable evidence and
   material exclusions. Preserve failed and unassessed results explicitly.
3. Verify the approved product version and coordinated Receiz dependency pins
   against the exact source. Do not alter Receiz pins merely to match the
   product version. Run the final checks and review the complete diff. Any
   source change after assessment needs a new build and review of its affected
   scope; preserve the original assessment and immutable runtime coordinates.
4. Have the authorized operator push and publish the matching version tag and
   GitHub release. Use the versioned notes as the release body and identify the
   exact commit. Include or link the matching complete corresponding source,
   source inventory/digest and applicable licenses/notices for covered builds.
5. Update the release index, publication state/date and changelog together.
   Retain previous release records and source distributions. Later factual
   corrections should be dated and linked rather than silently rewriting an
   earlier assessment.

Public Ledger releases must also follow [public-ledger-release.md](public-ledger-release.md). Keep exact-head native disclosure approval separate from explicit user publication and from financial qualification. Never populate the approval setting automatically.

## Coordinated SDK, MCP and AI Skills release

The v130 launch remains a separate release step once its packages and source are available. Prepare and qualify on v129 now; retain its valid originals and pending operation/recovery coordinates.

1. Pin the same exact published version of `@receiz/sdk`, `@receiz/mcp-server` and `@receiz/ai-skills` together; update and review the lockfile. Review the actual package changelogs, schemas, documentation and tool/skill contracts.
2. Update the matching retained native source distribution and provenance manifest, original source/license notices, generated verifier/note modules and their hashes. Keep previous artifact formats/resources required to reopen existing files. The version-specific native rebuild/resource scripts, receiver profile and financial/account-proof format guards require deliberate compatibility review. Do not change a supported proof's version field to relabel it.
3. Run `npm run release:check`. It rejects mixed dependency pins, lockfile entries, installed package metadata or native source manifest and retained SDK package versions. The build repeats this check. Schema pages, catalogue, exact-byte schema ZIP, SHA-256 manifest, package instructions and pinned documentation links are regenerated from the validated installed release. No alternate schema or admission rules are added.
4. Re-run all reference, original-artifact, receiver, offline custody/replay/recovery, Ledger publication/Crystal continuation and account-proof tests against the new packages. Preserve tests for retained v129 originals. Inspect changes in explicit version guards and compiled evidence rather than substituting strings across protocol data.
5. Build and verify the source archive, proving-resource provenance, licenses, offline resources, conformance output and mobile/desktop flows. Confirm `/schemas/`, every exact schema download, its reference closure, ZIP and manifest against the new installed SDK. Confirm the matching SDK/MCP/AI Skills workflows and account UI version labels. Keep the build's schema inventory/digests as release evidence.
6. Verify the deployed native source, publication service and qualified financial routes using their real complete sources, then exercise the deployed Bank build. Record any unavailable service or incomplete historical source explicitly. A local test, package-version match or projection does not establish live operational qualification.

Only then publish the official coordinated launch. The v129 readiness work does not claim that unreleased v130 packages or pending source services have been tested.
