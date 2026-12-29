# Store privacy answers: Apple App Privacy and Google Play Data safety

Use this page to answer Apple's **App Privacy** questionnaire (App Store Connect)
and Google Play's **Data safety** form for an app built from this template. With
no optional integration configured (no PostHog, Sentry or OneSignal key and no
`EAS_PROJECT_ID`), nothing leaves the device except what your own Shopify store
receives (cart, checkout and, if enabled, customer account). Each optional SDK
(`posthog-react-native`, `@sentry/react-native`, `react-native-onesignal`,
`expo-updates`) adds rows only when it is configured. Setting `EAS_PROJECT_ID`,
which the [release checklist](./release-checklist.md) asks for, turns on Expo
Update (`expo-updates`): it sends a random install id and launch-failure
diagnostics to Expo. These answers describe the template as shipped; re-check
them against your own configuration and the stores' current definitions before
you submit. They are not legal advice and do not guarantee approval.

## How to use this table

- **Which rows apply:** the Shopify rows SH-1 and SH-2 always apply; SH-3 only
  when the Customer Account API is configured. A PostHog, Sentry or OneSignal
  row applies only when the env key in its `Env key` column is set; the Expo
  rows EX-1 and EX-2 apply when `EAS_PROJECT_ID` is set.
- **Apple "Linked to You" vs "Not linked":** data is linked when it is "linked to
  the user's identity (via their account, device, or other details)". Every
  collected row here is declared **Linked**: each SDK attaches a persistent
  per-install or per-device id, and once the customer signs in the data is also
  tied to the customer.
- **Apple "Tracking":** linking the data with third-party data for advertising,
  or sharing it with data brokers. The template has no ad SDK, no IDFA / App
  Tracking Transparency and no data-broker sharing, so every row is `No`.
- **Play "Collected" vs "Shared":** data is collected when it leaves the device.
  Transfers to service providers that process data on your behalf (here
  PostHog, Sentry, OneSignal, Expo (Expo Update) and Shopify as your store
  platform) are not "sharing" under Play's definition, so every row is
  "Collected, not shared".
- **Reading the `If removed` cells:** an instruction to drop a purpose from a
  data type applies only when no remaining row still declares that purpose for
  that type (check the other rows' purpose and form cells first); the data type
  itself stays while any remaining row collects it.
- Official definitions: Apple
  [App privacy details](https://developer.apple.com/app-store/app-privacy-details/)
  and Google Play
  [Data safety section](https://support.google.com/googleplay/android-developer/answer/10787469).

## Privacy policy link

Both stores also require a privacy policy URL. Enter it in the App Store Connect
and Google Play Console store listing, and set it in the app with
`EXPO_PUBLIC_PRIVACY_POLICY_URL` (shown on the Account tab and the `/setup`
screen). Write the policy to describe the data rows that apply to your build.

## Answers

| ID | Field | SDK | Env key | Data type | Collected? | Linked to you? | Used for tracking? | Purpose | Source (file:line) | Apple label value | Play Data safety value | If removed |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| PH-1 | Anonymous id: SDK-generated distinct id, persisted on the device and sent with every event from first launch; `reset()` on sign-out keeps the device id | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | identifiers | Yes | Yes | No | Analytics | `src/lib/analytics.ts:7-9` (SDK default persistence); `reset()` `src/lib/analytics.ts:26` via `src/shopify/auth.tsx:175` | Identifiers › Device ID; Linked (persistent install id, merged with the customer on identify); Analytics | Device or other IDs; Collected, not shared; Analytics | Drop the Analytics purpose from Device ID / Device or other IDs only if EX-1 is also absent (EX-1 declares Analytics there); keep the type while OS-1 or EX-1 collect it |
| PH-2 | Customer id: `identify()` with the Shopify customer GID as distinct id (links the install's earlier anonymous events to the customer) | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | identifiers | Yes | Yes | No | Analytics | `src/shopify/auth.tsx:241` → `src/lib/analytics.ts:22` | Identifiers › User ID; Linked; Analytics | Personal info › User IDs; Collected, not shared; Analytics | Drop the Analytics purpose from User ID / User IDs; keep the type while SE-2, OS-3 or SH-3 collect it |
| PH-3 | Email person property: not sent. Since issue #24, `identify()` receives only the customer GID (PH-2) and no person properties | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | none | No (removed, issue #24) | No (not collected) | No | None (not collected) | `src/shopify/auth.tsx:241` (one argument, no properties) | Not collected: do not declare Contact Info › Email Address for PostHog | Not collected: do not declare Personal info › Email address for PostHog | Nothing to change; if you pass person properties to `identify()`, add a row for each one and declare it |
| PH-4 | Lifecycle events (`captureAppLifecycleEvents`, SDK default on): Application Installed, Updated, Opened (with the opening deep-link `url`), Became Active, Backgrounded | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | usage | Yes | Yes | No | Analytics | `src/lib/analytics.ts:7-9` (SDK default captureAppLifecycleEvents) | Usage Data › Product Interaction; Linked (via the persistent PostHog install id from first launch, and to the customer once signed in); Analytics | App activity › App interactions; Collected, not shared; Analytics | If you set `captureAppLifecycleEvents: false`, delete this row; Product Interaction / App interactions stay while PH-5, PH-6, PH-9, OS-2 or OS-5 remain |
| PH-5 | Screen views: `screen()` for Home, Search, Shop, Saved | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | usage | Yes | Yes | No | Analytics | `src/app/(tabs)/index.tsx:31`, `src/app/(tabs)/search.tsx:46`, `src/app/(tabs)/shop.tsx:18`, `src/app/saved.tsx:23` | Usage Data › Product Interaction; Linked (via the persistent PostHog install id from first launch, and to the customer once signed in); Analytics | App activity › App interactions; Collected, not shared; Analytics | Same as PH-4 |
| PH-6 | Product interaction events: `product_viewed` {handle, title}, `add_to_cart` {variantId, title, quantity}, `collection_viewed` {handle}, `collection_filter_changed` {handle, filter, selected}, `collection_sort_changed` {handle, sort}, `wishlist_added` / `wishlist_removed` {handle}, `share` {handle} | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | usage | Yes | Yes | No | Analytics | `src/app/product/[handle].tsx:85`, `src/app/product/[handle].tsx:148-152`, `src/app/collection/[handle].tsx:62`, `src/app/collection/[handle].tsx:87-91`, `src/app/collection/[handle].tsx:134`, `src/wishlist/wishlist.tsx:68`, `src/wishlist/wishlist.tsx:78`, `src/components/commerce/product-header-actions.tsx:22` | Usage Data › Product Interaction; Linked (via the persistent PostHog install id from first launch, and to the customer once signed in); Analytics | App activity › App interactions; Collected, not shared; Analytics | Same as PH-4 |
| PH-7 | Search query: `search` {query} with the text the user typed | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | search history | Yes | Yes | No | Analytics | `src/app/(tabs)/search.tsx:83` | Search History; Linked (via the persistent PostHog install id, and to the customer once signed in); Analytics | App activity › In-app search history; Collected, not shared; Analytics | Remove Search History / In-app search history from both forms (no other row collects it) |
| PH-8 | Purchase events: `purchase` {order_id, total, currency}, `checkout_started` {total, currency} | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | purchase history | Yes | Yes | No | Analytics | `src/shopify/checkout.tsx:58-62`, `src/shopify/checkout.tsx:200-203` | Purchases › Purchase History; Linked (via the persistent PostHog install id, and to the customer once signed in); Analytics | Financial info › Purchase history; Collected, not shared; Analytics | Drop the Analytics purpose from Purchase History; the type stays for SH-1/SH-2 |
| PH-9 | Flow and error events (no user content): `login`, `checkout_error` {reason}, `checkout_present_failed`, `checkout_recovered`, `checkout_identity_fallback` | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | usage | Yes | Yes | No | Analytics | `src/shopify/auth.tsx:316`, `src/shopify/checkout.tsx:152`, `src/shopify/checkout.tsx:178`, `src/components/commerce/accelerated-checkout.tsx:52`, `src/shopify/checkout.tsx:135`, `src/shopify/checkout.tsx:162`, `src/shopify/cart.tsx:490` | Usage Data › Product Interaction; Linked (via the persistent PostHog install id from first launch, and to the customer once signed in); Analytics | App activity › App interactions; Collected, not shared; Analytics | Same as PH-4 |
| PH-10 | Device and app properties on every event: app version/build, OS name/version, device type, screen size, locale, timezone (device model only if `expo-device` or `react-native-device-info` is installed; the template ships neither); PostHog derives approximate location (GeoIP) from the request IP unless GeoIP / IP capture is disabled in your PostHog project | PostHog (`posthog-react-native`) | `EXPO_PUBLIC_POSTHOG_KEY` | location; diagnostics | Yes | Yes | No | Analytics | `src/lib/analytics.ts:7-9` (SDK default event properties; GeoIP is a PostHog project setting) | Location › Coarse Location (declare unless GeoIP / IP capture is disabled in the PostHog project) + Diagnostics › Other Diagnostic Data; Linked (via the persistent PostHog install id, and to the customer once signed in); Analytics | Location › Approximate location (same condition) + App info and performance › Diagnostics; Collected, not shared; Analytics | With GeoIP / IP capture disabled in PostHog, drop the Analytics purpose from Coarse / Approximate location (the type stays while OS-2 or SH-1 declare it) |
| SE-1 | Crash and error reports: native and JS crashes (SDK default) plus `captureException` with the error message, stack trace and `extra` context | Sentry (`@sentry/react-native`) | `EXPO_PUBLIC_SENTRY_DSN` | diagnostics | Yes | Yes | No | App functionality | `src/lib/monitoring.ts:12-16` (SDK default crash capture), `src/lib/monitoring.ts:21`, `src/app/_layout.tsx:47`, `src/shopify/cart.tsx:553` | Diagnostics › Crash Data; Linked; App Functionality | App info and performance › Crash logs; Collected, not shared; App functionality | Without Sentry, while EX-2 is present, leave Apple Crash Data unchanged (EX-2 declares App Functionality) and drop only App functionality from Play Crash logs (Analytics stays for EX-2); if EX-2 is also absent, remove Crash Data / Crash logs from both forms |
| SE-2 | User id: `Sentry.setUser({ id })` with the Shopify customer GID after sign-in, cleared on sign-out | Sentry (`@sentry/react-native`) | `EXPO_PUBLIC_SENTRY_DSN` | identifiers | Yes | Yes | No | App functionality | `src/lib/monitoring.ts:26` via `src/shopify/auth.tsx:242`; cleared `src/shopify/auth.tsx:177` | Identifiers › User ID; Linked; App Functionality | Personal info › User IDs; Collected, not shared; App functionality | Crash reports are then no longer tied to the customer; User ID stays declared while PH-2, OS-3 or SH-3 collect it |
| SE-3 | Device context and sessions: SDK default device / OS / app context, breadcrumbs and release-health sessions; `sendDefaultPii: false`, so the SDK attaches no IP address or other default PII; no performance tracing (no `tracesSampleRate`) | Sentry (`@sentry/react-native`) | `EXPO_PUBLIC_SENTRY_DSN` | diagnostics | Yes | Yes | No | App functionality | `src/lib/monitoring.ts:12-16` (SDK defaults; `sendDefaultPii: false` at `src/lib/monitoring.ts:15`) | Diagnostics › Other Diagnostic Data; Linked; App Functionality. If you enable tracing (`tracesSampleRate`), also declare Diagnostics › Performance Data | App info and performance › Diagnostics; Collected, not shared; App functionality | Without Sentry, drop the App Functionality purpose from Other Diagnostic Data / Diagnostics (the type stays while PH-10 or OS-2 declare it) |
| OS-1 | Push subscription: device registration, APNs/FCM push token and a persistent per-install OneSignal subscription id, on `OneSignal.initialize` | OneSignal (`react-native-onesignal`) | `EXPO_PUBLIC_ONESIGNAL_APP_ID` | identifiers | Yes | Yes | No | App functionality | `src/notifications/onesignal.tsx:34` (mounted by `PushProvider`, `src/app/_layout.tsx:111`) | Identifiers › Device ID; Linked (persistent subscription id, tied to the customer once OS-3 is set); App Functionality | Device or other IDs; Collected, not shared; App functionality | Without OneSignal, drop the App Functionality purpose from Device ID / Device or other IDs only if EX-1 is also absent (EX-1 declares App Functionality there); the type stays while PH-1 or EX-1 collect it |
| OS-2 | SDK automatic properties, per OneSignal's documentation: country derived from the IP address of the last SDK interaction, the IP address itself (OneSignal states it does not store it for EU/UK users), first/last session time, session count, total usage duration, device OS and model, app version, language, timezone | OneSignal (`react-native-onesignal`) | `EXPO_PUBLIC_ONESIGNAL_APP_ID` | location; usage; diagnostics | Yes | Yes | No | App functionality, Analytics | `src/notifications/onesignal.tsx:34` (SDK default) | Location › Coarse Location (IP-derived country; declare unless you have turned off IP/location collection in OneSignal) + Usage Data › Product Interaction (session count, first/last session, usage duration) + Diagnostics › Other Diagnostic Data (device OS/model, app version, language, timezone); Linked; App Functionality, Analytics | Location › Approximate location (same condition) + App activity › App interactions + App info and performance › Diagnostics; Collected, not shared; App functionality, Analytics | Re-check OneSignal's current list; if you turn off IP/location collection, drop OneSignal's purposes from Coarse / Approximate location |
| OS-3 | External id: `OneSignal.login()` with the Shopify customer GID, or the customer's email when the profile has no id; `OneSignal.logout()` on sign-out | OneSignal (`react-native-onesignal`) | `EXPO_PUBLIC_ONESIGNAL_APP_ID` | identifiers; contact info | Yes | Yes | No | App functionality | `src/notifications/onesignal.tsx:66` via `src/shopify/auth.tsx:244-249`; logout `src/notifications/onesignal.tsx:74` via `src/shopify/auth.tsx:176` | Identifiers › User ID (and Contact Info › Email Address when the email fallback is used); Linked; App Functionality | Personal info › User IDs (and Email address on fallback); Collected, not shared; App functionality | Push is then per-device only; User ID stays declared while PH-2, SE-2 or SH-3 collect it |
| OS-4 | Email: `OneSignal.User.addEmail()` when the profile has an email; creates an email subscription in OneSignal | OneSignal (`react-native-onesignal`) | `EXPO_PUBLIC_ONESIGNAL_APP_ID` | contact info | Yes | Yes | No | App functionality, Developer communications, Advertising or marketing | `src/notifications/onesignal.tsx:67` via `src/shopify/auth.tsx:245-248` | Contact Info › Email Address; Linked; App Functionality + Developer's Advertising or Marketing (an email subscription lets the merchant send email campaigns from OneSignal) | Personal info › Email address; Collected, not shared; App functionality, Developer communications, Advertising or marketing | OS-4 removed (issue #25): drop Developer's Advertising or Marketing / Developer communications and Advertising or marketing from Email; Email stays declared if OS-3 or SH rows still collect it |
| OS-5 | Notification outcomes: received / opened / clicked, recorded by the SDK by default per OneSignal's documentation; taps are routed locally by `handleClick` | OneSignal (`react-native-onesignal`) | `EXPO_PUBLIC_ONESIGNAL_APP_ID` | usage | Yes | Yes | No | Analytics | `src/notifications/onesignal.tsx:110` (`addEventListener('click', handleClick)`; `handleClick` at `src/notifications/onesignal.tsx:52`) plus SDK default | Usage Data › Product Interaction; Linked; Analytics | App activity › App interactions; Collected, not shared; Analytics | If you disable outcome tracking in OneSignal, delete this row; App interactions stays while PH-4 to PH-6, PH-9 or OS-2 remain |
| OS-6 | Tags: `setPushTags()` exists but has no caller in `src/` | OneSignal (`react-native-onesignal`) | `EXPO_PUBLIC_ONESIGNAL_APP_ID` | declare per the tags you add | No (tags not set by template) | No (tags not set by template) | No | Declare per the tags you add | `src/notifications/onesignal.tsx:78-82` (no caller) | Not sent by the template: declare per the tags you add | Not sent by the template: declare per the tags you add | Nothing to change; when you call `setPushTags`, add a row for the data your tags carry |
| SH-1 | Cart: cart id persisted on the device, cart lines (variant ids, quantities) and buyer country (from the configured storefront locale, not device location); when signed in, the customer access token or email as buyer identity | Shopify (your store, Storefront API) | always | purchase history; location | Yes | Yes | No | App functionality | `src/shopify/cart.tsx:121`, `src/shopify/cart-operations.ts:277-280` (country from `src/shopify/cart.tsx:51`), `src/shopify/cart-operations.ts:288-297` | Purchases › Purchase History (cart contents) + Location › Coarse Location (buyer country; declared conservatively: it comes from the configured store country / locale, not device location); Linked (persistent cart id, and the customer once signed in); App Functionality | Financial info › Purchase history + Location › Approximate location (same note); Collected, not shared; App functionality | If you stop sending a buyer country, drop Shopify's Coarse / Approximate location |
| SH-2 | Checkout: Shopify's checkout shown inside the app by Checkout Sheet Kit; the buyer enters name, email, phone, shipping/billing address and payment details; you receive the order. Optional Apple Pay / Shop Pay accelerated checkout also runs through Shopify | Shopify (your store, Checkout Sheet Kit) | always | contact info; purchase history | Yes | Yes | No | App functionality | `src/shopify/checkout.tsx:127` (`checkout.present(url)`), `src/components/commerce/accelerated-checkout.tsx:2-3` | Contact Info › Name, Email Address, Phone Number, Physical Address; Purchases › Purchase History; Linked; App Functionality. Financial Info › Payment Info: template default "Not collected"; your judgement, see [Payment Info](#payment-info) | Personal info › Name, Email address, Phone number, Address; Financial info › Purchase history; Collected, not shared; App functionality. Payment info: same judgement, see [Payment Info](#payment-info) | Checkout is required for a store; review this row if you change checkout provider |
| SH-3 | Customer account: OAuth sign-in, profile (id, first/last name, email), order history, saved addresses including phone number (read and edited on `/account/addresses`) | Shopify (your store, Customer Account API) | Customer Account API configured | identifiers; contact info; purchase history | Yes | Yes | No | App functionality, Account management | `src/shopify/auth.tsx:65-66` (OAuth endpoints), `src/shopify/auth.tsx:105` (profile query), `src/shopify/customer.ts:104-180` (orders and addresses with `phoneNumber`) | Contact Info › Name, Email Address, Physical Address, Phone Number (from addresses); Identifiers › User ID; Purchases › Purchase History; Linked; App Functionality | Personal info › Name, Email address, Address, Phone number, User IDs; Financial info › Purchase history; Collected, not shared; App functionality, Account management | Without the Customer Account API, delete this row and the Account management purpose |
| EX-1 | Expo Services client ID: the `EAS-Client-ID` header, a random per-install id generated on the device, sent with every update check and asset download; Expo stores it with the request's IP address and uses it for update rollouts and install counts | Expo Update (`expo-updates`) | `EAS_PROJECT_ID` | identifiers | Yes | Yes | No | App functionality, Analytics | `app.config.ts:209` (`updates.url` only when `EAS_PROJECT_ID` is set; `EAS-Client-ID` header is the SDK default) | Identifiers › Device ID; Linked (conservative rule, see the Expo note); App Functionality, Analytics | Device or other IDs; Collected, not shared; App functionality, Analytics | Without `EAS_PROJECT_ID` (or with self-hosted updates: declare what your server stores), delete EX-1 and EX-2; Device ID / Device or other IDs stay while PH-1 or OS-1 collect it |
| EX-2 | Failed update IDs and launch error text: `Expo-Recent-Failed-Update-IDs` (up to five update ids that failed to launch; no stack trace) and `Expo-Fatal-Error` (text of the last error that stopped the app from launching, up to 1,024 characters, sent once; Expo keeps it in raw logs for three days) | Expo Update (`expo-updates`) | `EAS_PROJECT_ID` | diagnostics | Yes | Yes | No | App Functionality (Apple); Analytics (Play) | same as EX-1 | Diagnostics › Crash Data; Linked (conservative rule, see the Expo note); App Functionality | App info and performance › Crash logs; Collected, not shared; Analytics | As EX-1; Crash Data / Crash logs stay while SE-1 collects it |

**Expo Update and "Linked to You":** [Expo's page](https://docs.expo.dev/eas-update/store-privacy-declarations/) declares the EX-1/EX-2 data Not linked (the client ID is random and Expo does not tie it to other data), but this doc keeps both rows Linked under its conservative rule; you may follow Expo's guidance instead unless your app sends the client ID to your own backend alongside a user account.

### Payment Info

Apple's exemption reads: "If your app uses a payment service, the payment
information is entered outside your app, and you as the developer never have
access to the payment information, it is not collected and does not need to be
disclosed." Checkout Sheet Kit shows Shopify's checkout **inside** the app, so
decide whether the "entered outside your app" condition holds for you. The
template's default answer is "Not collected" on both forms; if you are unsure,
declare Financial Info › Payment Info (Apple) / Financial info › Payment info
(Play) for App functionality.

## Form summary

All answers: Linked to you, not used for tracking (Apple); collected, not
shared (Play).

**(a) Nothing optional configured** (no SDK key and no `EAS_PROJECT_ID`; SH-1, SH-2,
plus SH-3 if the Customer Account API is configured):

- Apple: Contact Info › Name, Email Address, Phone Number, Physical Address;
  Purchases › Purchase History; Location › Coarse Location; Identifiers › User
  ID (SH-3 only). Purpose: App Functionality. Payment Info: see above.
- Play: Personal info › Name, Email address, Phone number, Address, User IDs
  (SH-3 only); Financial info › Purchase history; Location › Approximate
  location. Purpose: App functionality (plus Account management with SH-3).
  Payment info: see above.

**(a+) Shopify plus Expo Update** (`EAS_PROJECT_ID` set, as the release checklist
recommends; SH-1, SH-2, plus SH-3 if the Customer Account API is configured, plus
EX-1 and EX-2):

- Apple: the (a) items, plus Identifiers › Device ID (App Functionality, Analytics)
  and Diagnostics › Crash Data (App Functionality).
- Play: the (a) items, plus Device or other IDs (App functionality, Analytics)
  and App info and performance › Crash logs (Analytics).

**(b) Everything configured** (all rows except OS-6):

- Apple: Contact Info › Email Address (App Functionality, Developer's
  Advertising or Marketing), Name, Phone Number, Physical Address (App
  Functionality); Identifiers › User ID and Device ID (App Functionality,
  Analytics); Purchases › Purchase History (App Functionality, Analytics);
  Location › Coarse Location (App Functionality, Analytics); Search History
  (Analytics); Usage Data › Product Interaction (App Functionality, Analytics);
  Diagnostics › Crash Data (App Functionality), Other Diagnostic Data (App
  Functionality, Analytics).
- Play: Personal info › Email address (App functionality, Developer
  communications, Advertising or marketing, Account management), Name, Phone
  number, Address (App functionality, Account management), User IDs (App
  functionality, Analytics, Account management); Financial info › Purchase
  history (App functionality, Analytics, Account management); Location ›
  Approximate location (App functionality, Analytics); App activity › App
  interactions (App functionality, Analytics), In-app search history
  (Analytics); App info and performance › Crash logs (App functionality, Analytics),
  Diagnostics (App functionality, Analytics); Device or other IDs (App
  functionality, Analytics).

Play's global questions:

- Data encrypted in transit: **Yes** (the app only makes HTTPS requests),
  provided any custom `EXPO_PUBLIC_POSTHOG_HOST` is https.
- Users can request that data be deleted: **TODO for the merchant.** The
  Account tab opens the merchant's [account deletion page](./account-deletion.md);
  describe your own process (Shopify
  customer data, and each SDK vendor you configured).

## On device only (not collected)

These never leave the device, so neither store counts them as collected:

- Wishlist: `src/wishlist/wishlist.tsx:56`
- Recent searches: `src/app/(tabs)/search.tsx:86`
- Cart id storage: `src/shopify/cart.tsx:121` (the cart itself is SH-1)
- Auth tokens in SecureStore: `src/shopify/auth.tsx:90`
- Signed-out marker: `src/shopify/auth.tsx:159`
- PostHog event queue before upload: `src/lib/analytics.ts:7-9`

## Keeping this in sync

When you add or remove an SDK call, a field or an `EXPO_PUBLIC_` key, update the
row(s) here and your answers in both forms. `src/lib/store-privacy-answers.test.ts`
fails if an analytics, monitoring or push env key read in `src/` is missing from
this page, if one of those SDK packages is no longer named, if a data-collecting
package in `package.json` is not named, or if the Answers table loses rows or
store values. The EX rows follow `updates.url` in `app.config.ts` (set by
`EAS_PROJECT_ID`). Known pending change: issue #25 (OneSignal email) would
remove OS-4.
