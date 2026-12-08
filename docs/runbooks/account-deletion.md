# Account deletion

Me has a Delete account button below Legal. Opening it is reversible; the account is only erased after the separate Delete permanently confirmation. Cancellation keeps the account. The confirmation covers chats, summaries, progress, photo unlocks and diamond balance, and explains that Apple subscriptions must be cancelled separately. Subscription cancellation is not a prerequisite to deletion.

## Implementation

`DELETE /v1/me` accepts only `{ "confirmation": "DELETE" }`. Identity comes from server-verified Supabase Auth, never a body ID. The service invokes the official `auth.admin.deleteUser(id, false)`. Administrator identities with `companion_admin_role` are rejected to protect shared catalog uploads. Product guests do not own Storage uploads; a Storage-owner error aborts deletion rather than claiming success.

Migration `20261208010718_account_deletion.sql` adds an Auth deletion trigger in the restricted `companion_private` schema. It erases conversations (including summaries, messages, AI usage and reservations), progress (including counts and photo authorizations), wallets and application user rows within the Auth deletion transaction. Any failure rolls everything back, including the Auth account. Normal chat clearing and normal wallet ledger immutability are unchanged.

The trigger archives numeric transaction facts (type, amount, balance and date) under a fresh random archive ID. It does not copy user IDs, source keys, original transaction IDs or conversation/photo references. A separate SHA-256 identity marker prevents delayed requests recreating a removed user; it is not linked to the numeric archive. Both tables have RLS, no client/service-role table grants and no public schema access. Only a narrowly scoped status function is callable by the service role. Security-definer trigger functions are necessary for Supabase Auth's database role to perform this atomic cleanup; they have an empty search path and no direct client execution grants.

A per-actor transaction advisory lock serializes deletion with a late profile insert. All normal protected endpoints still call Auth.getUser; possession of an old JWT does not grant application access. For DELETE only, an Auth-rejected token can acknowledge an already-completed deletion if the official getClaims cryptographically verifies it and the matching deletion marker exists. Expiry is ignored only for this read-only acknowledgment, never for deleting a live account. This must be verified against the project's actual signing-key configuration before release.

## Device cleanup and recovery

The confirmed deletion intent, bearer token and all owned conversation IDs (including archived chats, collected through the paginated server-side deletion preview) are saved in existing chunked SecureStore (session storage on web). A root gate resumes the explicit operation after restart and hides the former account while the result is unresolved. Failed remote deletion does not clear credentials or falsely report success. A persisted server-completed flag lets cleanup resume without a live account.

After server confirmation, cleanup stops/purges the history writer and encryption key, discards pending drafts for those conversations and pending history actions, removes opened-photo preferences, clears Expo Image memory/disk caches, clears query caches, signs out locally, removes the guest identity marker and resets onboarding. The existing Expo reload API restarts the app. It does not silently reset ordinary lost sessions and is available in product builds, independently of the Preview-only Start as new user tool.

## Legal drafts

- Privacy Policy: https://app.notion.com/p/430670c3194481f9a1a1fad953981052
- Terms of Use: https://app.notion.com/p/430670c3194481c68e83f3403ddd9731

Operator supplied by the user: Shawn Xiao. Contact email, operator jurisdiction/address, effective date, retention schedules and vendor processing/transfer details remain placeholders or internal publication checks. These are private drafts, not public policy URLs; the app's public legal URL configuration has not been replaced with private links.

## Validation and release status

Local PostgreSQL assertions cover transactional erasure, reversed credits, pending reservations, preservation of another account and the shared catalog, numeric financial archive, private permissions and prevention of stale-user recreation. A two-session test checks the insertion/deletion race. Unit tests cover Auth verification, administrator protection, failure handling, deleted-token acknowledgments and local cleanup recovery.

The user explicitly approved the code publication and concrete deletion migration on 2026-12-08. Migration `20261208010718` is now applied to the designated development project and its SHA-256 checksum matches the manifest. Real Supabase integration is running; Railway and the iOS Preview hot update follow successful acceptance. The earlier approval blocks have been resolved by the user's confirmation. Deletion checks use temporary test identities only.

Release procedure: verify the migration ledger, run `pnpm test:integration` (includes real anonymous deletion acceptance; AI substituted, no payments), deploy the verified source to abundant-abundance/production/AI-girlfriend, confirm readiness and protected DELETE behavior, and publish the compatible iOS Preview update. Before real payments launch, extend the archive design to preserve the legally required store receipt/refund records without retaining chat content or asserting cross-device consumable restoration.

Local validation completed: `pnpm check` passed (48 suites, 264 tests plus setup/build checks), the PostgreSQL schema suite and the delayed-insert race passed, and browser confirmation/cancellation/error/repeated-tap checks passed at 390px and 320px in production/Preview settings. iOS export passed; real Auth/database integration is running and iPhone visual acceptance remains pending.
