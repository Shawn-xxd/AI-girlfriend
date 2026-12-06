# First-time user testing

The current product has no email/password registration screen. First-time users complete welcome, age/terms consent, profile and preferences; the app then creates a real Supabase anonymous account automatically.

In the Preview test app, open **Me → Other → Start as new user** and confirm **Start over**. This replaces the screen-only preview menu entry. It signs out the current session with Supabase `signOut({ scope: 'local' })`, removes the separate guest identity marker, saves a fresh onboarding checkpoint, clears in-memory queries and restarts with Expo `reloadAppAsync`. Completing onboarding creates a genuinely new anonymous identity with its own initial 50 diamonds, empty conversations and fresh progress. No new account is created just by opening the confirmation.

The old guest credentials are discarded and cannot be restored from this app. Existing backend records are not bulk-deleted, wallets are not manually credited or transferred, and cached history remains isolated by owner/environment. The confirmed reset is the only path that clears the identity marker; ordinary lost-session protection remains unchanged. Persisted writes finish before restarting, failures allow an explicit retry, and repeat taps are blocked while resetting.

Both the menu/dialog and reset functions require `appVariant === 'preview'`; production and development variants reject the reset before any side effect. No new native module or separate test binary is required. Physical-device reset/reload acceptance is still distinct from the local and real Auth/API checks.

The isolated screen-only walkthrough still exists at `/onboarding-preview` for internal UI review and remains Preview-only. It does not alter profile/Auth, provision an account or simulate a payment.

## Shorter onboarding (2026-12-06)

Role Play, Safe & Secure Messaging and AI Girls want to meet you are removed. The sequence is splash → welcome/consent → characters → profile → interests → favorites → goals → match → offer. Back navigation follows the same remaining screens. Existing unfinished checkpoints at role-play resume at characters; privacy/meet resume at profile, while missing consent still returns to welcome. Completed accounts stay completed.

## Welcome typography trial (2026-12-06)

Only the welcome page uses larger chat examples/description (17 pt), age confirmation (18 pt) and legal text (14 pt), with brighter supporting copy. The description is shortened to fit. Logo and CTA sizes stay unchanged. Overrides are scoped to this page; other onboarding pages retain their existing type sizes until the user reviews the trial.
