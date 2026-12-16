# RevenueCat SDK catalog connection

The current change connects catalog loading to the existing premium page. It installs `react-native-purchases` 11.1.1, the CocoaPods-compatible SDK line recommended in RevenueCat's Expo guide. The app keeps its existing paywall layout.

## Store configuration

- Apple application: Tempta, `com.tempta.ai`, Apple App ID `6847125895`.
- RevenueCat project: `922f6e25`, App Store app `app18344e3a35`.
- Entitlement: `premium`.
- Monthly Apple product: `com.tempta.ai.premium.monthly`.
- Annual Apple product: `com.tempta.ai.premium.yearly`.
- The default offering must contain these two Apple products. The onboarding Test Store product IDs `monthly` and `yearly` are rejected by the catalog adapter.
- The App Store public SDK key is provided by `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`. Private Apple `.p8` credentials stay in RevenueCat.

## Client behavior

Catalog loading configures the SDK with the verified Tempta guest UUID. Identity changes and requests are serialized, and the owner is checked again after the result arrives. Queries use the existing owner-scoped cache.

The paywall uses each returned product's localized price and its monthly equivalent. Savings are calculated only for products in the same currency. The SDK connection is enabled for the matching iOS application ID, public App Store key and installed native module. Existing `.preview` binaries keep their presentation-only page.

## Payment activation still pending

Checkout and Restore remain unavailable in this change. Backend verification, renewal/refund processing, idempotent order-to-wallet grants, and paid-account recovery are separate remaining payment work. There are no purchase calls, financial database writes or new wallet grants in this catalog stage.

After those operations are implemented and tested, generate a new signed build with the matching App Store Bundle ID. The native SDK changes the fingerprint runtime, so this change cannot be delivered to the old preview binary through an OTA update. The production environment still needs the formal data/backend configuration described in `iphone-testing.md`.

Required verification includes native product fetching, purchase cancellation, successful purchases, pending purchases, renewals, refunds, restoration and replayed notifications. A successful iOS export alone does not verify Apple sandbox purchases.

## Restoring after a reinstall

In RevenueCat project settings, verify that Restore Behavior is **Transfer to new App User ID**. Tempta passes each Supabase guest UUID to RevenueCat as a custom App User ID. A restore can transfer the Apple subscription to the current guest when the previous guest identity is lost. Wallet balances and photo unlocks remain with their original accounts. A transfer must never trigger a diamond credit.

The authenticated `GET /v1/billing/membership` endpoint reads the current guest's Apple membership from RevenueCat. Configure `REVENUECAT_SERVER_API_KEY` with a server-side REST API v1 secret. The production endpoint excludes sandbox transactions. A separate staging API can set `NODE_ENV=staging` and `REVENUECAT_STORE_ENVIRONMENT=sandbox` to verify only Apple sandbox transactions. Checkout and restore UI activation still require end-to-end verification, including the old guest losing access after transfer. Use separate sandbox verification before enabling purchases.

## Subscription wallet notifications

Set up the RevenueCat webhook at `POST /v1/billing/revenuecat/webhook` for Tempta's App Store app after deploying the wallet migration and API to the target environment. Configure the dashboard Authorization value as `Bearer <secret>` and put the same random secret in the API's `REVENUECAT_WEBHOOK_SECRET` variable. Use different secrets for staging and production. A dashboard test event checks authentication without touching the wallet.

A paid monthly transaction grants 4,000 diamonds and a paid annual transaction grants 48,000. The database serializes processing by environment and Apple transaction ID. A duplicate delivery or transfer cannot issue the same grant again. Apple refunds reverse the original guest's full grant even after transfer. If Apple reverses a refund, the balance is credited back once to the same guest. Deleted guests are never recreated, and the ledger retains a transaction fingerprint without the guest ID after deletion.

RevenueCat's webhook is used for purchases and renewals. For refunds and refund reversals, configure App Store Server Notifications V2 in App Store Connect and forward Apple's signed payload to `POST /v1/billing/apple/notifications`. Use RevenueCat's **Apple Server Notification URL** in App Store Connect and **Apple Server Notification Forwarding URL** for the Tempta endpoint. The Tempta endpoint verifies the Apple certificate chain, certificate revocation status, Bundle ID and environment before using the signed transaction ID and event date. This handles refunds for an earlier period even when RevenueCat does not send a cancellation webhook. It does not backfill notifications from before this endpoint was configured.

When testing sandbox, send Apple sandbox notifications and RevenueCat sandbox events to the staging API. Verify both routes receive their test events before enabling checkout in a payment test build. Production app and API configuration must remain separate.

## Apple sandbox build

Use the EAS `billing-sandbox` profile for internal TestFlight testing. It uses the Apple App Store bundle ID and can connect to the development Supabase project through a staging API. The Preview app keeps its own bundle ID. The payment test build is isolated from OTA updates and shows **Start as new user** for testing subscription restoration on the same phone.

Checkout is enabled only in this test variant, with `EXPO_PUBLIC_MEMBERSHIP_PURCHASE_ENABLED=1`, a verified Apple catalog, and an authenticated preflight response from a configured sandbox API. Turn on `EXPO_PUBLIC_MEMBERSHIP_RESTORE_ENABLED=1` in the test build once restore verification is available. Check the staging RevenueCat webhook and Apple notification delivery before building with these settings. The production checkout remains inactive.
