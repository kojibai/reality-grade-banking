# Reality-Grade Banking documentation

[Engineering record](engineering-record.md) · [Bankeiz as a whole](bankeiz.md) · [Public briefing](releases/16.0.0-briefing.md) · [Operating manual](https://docs.bankeiz.com/)

Reality-Grade Banking is the open architecture and receiving standard published
by this repository. Bankeiz is its live branded reference implementation, built
on Receiz. These materials connect the implementation to its original sources,
operating contracts, independent receiving tools and release evidence.

Proof-native cash is the money held and used through the supported account and
Note contracts. Its source records preserve the funding, ownership and history.
Reserve and Settlement describe the exact funding composition underneath one
ordinary account amount; they do not require the user to choose separate kinds
of money. A dollar reference, an asset valuation and an executed payment each
retain their actual meaning.

[Creator Circle](creator-circle.md) · [A day with Bankeiz](bankeiz-tour.md)

## Bankeiz 16.0.0 · The work, the money and the proof.

[Release](releases/16.0.0.md) · [Press and public briefing](releases/16.0.0-briefing.md) ·
[Evidence and limitations](releases/16.0.0-qualification.md) · [Machine-readable facts](../public/releases/16.0.0.json)

## Start with the task

| Task | Start here |
| --- | --- |
| Understand the product and open implementation | [Project README](../README.md) |
| Use an account, payment, Note or asset | [Public guides](https://bankeiz.com/learn/guides/) |
| Issue, hold, or send a currency | [Asset and currency operating guide](https://docs.bankeiz.com/assets/) · [v10 walkthrough](releases/10.0.0.md) |
| Follow a currency from its charter to a service | [Voting governance contract](voting-governance-contract.md) · [Spotlight in Discover](https://bankeiz.com/discover/) |
| Trace a purchase or transfer back to its record | [Ledger inspection](public-ledger-inspection.md) · [Public Ledger](https://bankeiz.com/ledger/) |
| Understand the present implementation | [Current capabilities and boundaries](current-function-boundaries.md) |
| Build an independent receiver | [Receiving kit](../institution/README.md) · [receiving standard](../institution/receiving-standard.md) |
| Inspect the exact formats | [Schema reference](public-sdk-schemas.md) · [published originals](https://bankeiz.com/schemas/) |
| Verify or operate a release | [Release index](releases/README.md) · [release process](release-process.md) |
| Reproduce the supplied source | [Source distribution](../SOURCE.md) · [native source](../native/README.md) |

## Identity, account and value

- [Native assets and account proofs](native-assets-and-account-proofs-v129.md)
- [Private artifact and Note source closures](private-artifact-and-note-source-closures-v129.md)
- [Historical account valuation](historical-account-valuation-v129.md)
- [Payment composition](native-payment-api.md)
- [Prepared-operation contract](bank-prepared-operation-contract.md)
- [Execution and exact recovery](bank-execution-recovery-contract.md)

## Notes and continuity

- [Connected Note contract](connected-notes-v129.md)
- [Note continuity standard](note-continuity-standard.md)
- [Account-destination Note deposit](note-account-deposit-v129.md)
- [Settlement Note contract](settlement-note-contract.md)
- [Offline Note qualification and retained handoff](offline-notes-release.md)

## Public sources and history

- [Public profiles, editing and named links](PUBLIC_PROFILES.md)
- [Public asset publication](public-asset-publication-v129.md)
- [Public Ledger source contract](public-ledger-source-contract.md)
- [Ledger inspection](public-ledger-inspection.md)
- [Ledger release and disclosure](public-ledger-release.md)
- [Deliberately shared account proof](crystal-public-account-proof-contract.md)

## Integration and assessment

- [Historical v129 integration audit](receiz-v129-bankeiz-connection-audit.md)
- [Historical v129 media and messaging contract audit](receiz-v129-media-and-messaging-contracts.md)
- [Institution qualification](../institution/qualification.md)
- [Machine-readable receiving profile](../institution/receiver-profile.json)
- [Conformance claims](../CONFORMANCE.md)
- [Security and operator responsibilities](../SECURITY.md)
- [Origin and registration contract](bankeiz-origin-activation.md)

## Product and release evidence

- [Bankeiz 16.0.0 release](releases/16.0.0.md) · [qualification](releases/16.0.0-qualification.md)
- [Bankeiz 14.0.0 release](releases/14.0.0.md) · [qualification](releases/14.0.0-qualification.md)
- [Bankeiz 13.0.0 release](releases/13.0.0.md) · [qualification](releases/13.0.0-qualification.md)
- [Bankeiz 12.0.0 release](releases/12.0.0.md) · [qualification](releases/12.0.0-qualification.md)
- [Bankeiz 11.0.0 release](releases/11.0.0.md) · [qualification](releases/11.0.0-qualification.md)
- [Bankeiz 10.0.0 full recap](releases/10.0.0.md) · [qualification](releases/10.0.0-qualification.md)
- [Bankeiz 9.0.0 full recap](releases/9.0.0.md) · [qualification](releases/9.0.0-qualification.md)
- [Current implementation queue](implementation/remaining-work.md)

- [Reality-Grade Banking 5.0.0 full recap](releases/5.0.0.md)
- [5.0.0 qualification and publication record](releases/5.0.0-qualification.md)
- [Reality-Grade Banking 4.0.0 full notes](releases/4.0.0.md)
- [4.0.0 qualification and publication record](releases/4.0.0-qualification.md)
- [Reality-Grade Banking 3.0.0 full recap](releases/3.0.0.md)
- [3.0.0 qualification and publication record](releases/3.0.0-qualification.md)
- [Reality-Grade Banking 2.0.0 full notes](releases/2.0.0.md)
- [2.0.0 qualification and publication record](releases/2.0.0-qualification.md)
- [Reality-Grade Banking 1.0.0 full notes](releases/1.0.0.md)
- [1.0.0 qualification record](releases/1.0.0-qualification.md)
- [Changelog](../CHANGELOG.md)
- [Dated verification records](verification/)
- [Audience guide design](design/audience-guides.md)
- [Loading invariants and cold-entry evidence](loading-invariants.md)
- [Production browser regression checks](browser-regression-checks.md)
- [Follow-up implementation queue](implementation/remaining-work.md)

The current capability map and versioned release record identify present
behavior. Dated verification documents retain the source, commands and scope
actually assessed at that time. A prior local pass does not establish a later
deployment, a financial result or universal device qualification.

## Stewardship and distribution

[Contributing](../CONTRIBUTING.md) · [Governance](../GOVERNANCE.md) ·
[License](../LICENSE) · [Licensing guide](../LICENSING.md) ·
[Third-party notices](../THIRD_PARTY_NOTICES.md) · [Trademarks](../TRADEMARKS.md)
