# Bankeiz account entry is frozen

Normal Enter creates and opens the local account and its self-contained Identity Record without asking for a passphrase. Existing-account entry, restore, recovery and custody remain intact. Presentation work must not change this path.

The exact fresh-creation path lives in `tests/fixtures/account-entry-frozen.ts.txt`. The original baseline at `90e73f1a1378113f01c5399d761cc9dbdfc401cb` predates naming regression `4a036ba8bfccbd96c1351533064989930b9e290e`. The requested 130.1.0 entry repair pins the owner-bound `sealPreparedReplay` callback for the portable seal. The SDK selects the verified issuer. Its single capture supplies the empty wallet, saved Kai stamp and enclosing PNG. A valid signed enrollment needs no separate global head for these steps. Device dates remain identity metadata and never supply the execution coordinate. The capture grants no spending authority.

That naming commit added `createdAt` and `displayName` to the SDK onboarding call. The installed v129 `createReceizOfflineSealer().createIdentity` accepts **only** `{passphrase}`. Its internal guard rejected the extra fields with `offline_identity_private_passphrase_required` even though the internal secret was present. This was a Bankeiz call-contract regression, not a user passphrase requirement or a Receiz SDK failure.

The secret used by the existing encrypted bootstrap remains internal. The user-held Identity Record remains in its supported no-phrase form, re-admitted with the same identity and held durably before entry completes. Do not weaken that protection, change entry to ask for a passphrase, erase an existing identity, or change the SDK to accept unrelated display fields.

Display names belong to the existing shared projection over original account coordinates. They must not change the sealer's input or recapture account creation time.

## Required release gates

- Every `npm run build` first runs `scripts/check-account-entry.mjs`, comparing the actual fresh-creation function to the working frozen baseline. Unexpected inputs, waits or changes to the phrase-free output stop the build immediately.
- `npm run test:account-entry-freeze` exercises the real installed SDK input validator through the complete Bankeiz creation choreography, concurrent entry, saved identity reuse, recovery/custody preservation and the signed empty account genesis.
- After a production build, `npm run test:account-entry-browser` admits a real signed enrollment and refuses the global reader with HTTP 403. It checks the signed wallet against the PNG seal, restores the same account on a second browser context, and reopens the installed account offline. Set `BANK_ENTRY_KAI=live` for the connected comparison.
- The ordinary complete test suite includes those same tests.

The creation fixture and tests must not be changed to ratify a regression. A future intentional entry change requires an explicit user request, preservation of the complete identity primitive and passing real SDK plus visible end-to-end evidence. Unrelated name, media, profile, Feed, Discover or presentation work does not authorize it.
