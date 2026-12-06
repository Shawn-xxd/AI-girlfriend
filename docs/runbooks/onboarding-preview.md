# First-time user testing

The current product has no email/password registration screen. First-time users complete welcome, age/terms consent, profile and preferences; the app then creates a real Supabase anonymous account automatically.

In the Preview test app, open **Me → Other → Start as new user** and confirm **Start over**. This replaces the screen-only preview menu entry. It signs out the current session with Supabase `signOut({ scope: 'local' })`, removes the separate guest identity marker, saves a fresh onboarding checkpoint, clears in-memory queries and restarts with Expo `reloadAppAsync`. Completing onboarding creates a genuinely new anonymous identity with its own initial 50 diamonds, empty conversations and fresh progress. No new account is created just by opening the confirmation.

The old guest credentials are discarded and cannot be restored from this app. Existing backend records are not bulk-deleted, wallets are not manually credited or transferred, and cached history remains isolated by owner/environment. The confirmed reset is the only path that clears the identity marker; ordinary lost-session protection remains unchanged. Persisted writes finish before restarting, failures allow an explicit retry, and repeat taps are blocked while resetting.

Both the menu/dialog and reset functions require `appVariant === 'preview'`; production and development variants reject the reset before any side effect. No new native module or separate test binary is required. Physical-device reset/reload acceptance is still distinct from the local and real Auth/API checks.

The isolated screen-only walkthrough still exists at `/onboarding-preview` for internal UI review and remains Preview-only. It does not alter profile/Auth, provision an account or simulate a payment.

## Shorter onboarding and readable text (2026-12-06)

Role Play, Safe & Secure Messaging, AI Girls want to meet you and Characters for every taste are removed. The sequence is splash → welcome/consent → profile → interests → favorites → goals → match → offer. Back from profile goes directly to welcome. Unfinished checkpoints on any removed page resume at profile; missing consent still returns to welcome. Completed accounts stay completed.

The approved welcome-page typography is now extended to the remaining onboarding pages: body copy, labels, options, chat examples and secondary actions use 17 pt; inputs and age confirmation 18 pt; helper/error/legal/footer text 14 pt. Supporting text has brighter contrast. Headings, the logo and the main CTA retain their sizes. Spacing allows the larger copy to wrap/scroll on compact screens. The welcome page retains its reviewed text, image and spacing. These changes apply only to onboarding, not other app pages.
