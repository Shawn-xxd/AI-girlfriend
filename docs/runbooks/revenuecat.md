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
