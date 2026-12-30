# App Review access and notes

How to give Apple App Review and Google Play review access to an app built from this
template, and what to paste into App Store Connect and Play Console. This repo ships
no review account and no credentials: preparing them is your job.

## Who this is for

You built an app from this template, connected your Shopify store, and are about to
submit it to the App Store or Google Play. The two copy-paste blocks further down are
written for the store reviewer; fill in the placeholders before pasting them.

If your build does not ship customer sign-in (the Customer Account API values are
unset), you only need [What needs a real Shopify store](#what-needs-a-real-shopify-store),
[Where each feature is](#where-each-feature-is) and the two blocks. Leave the sign-in
fields in both consoles empty and delete the sign-in lines from the blocks.

## Before you submit

- [ ] Your store build is connected to your real Shopify store, not demo mode. See
      [shopify-setup.md](./shopify-setup.md).
- [ ] If the app ships sign-in, the Customer Account API is configured and the
      callback URI is registered. See [customer-accounts.md](./customer-accounts.md).
- [ ] A review account is prepared as described in [Review account](#review-account),
      and you have tested it on a release or preview build.
- [ ] The App Store Connect notes and the Google Play instructions below are filled in,
      with every placeholder replaced.

## Browsing without a store (demo mode)

Demo mode is opt-in: it is on when no store domain and Storefront API token are set and
`EXPO_PUBLIC_DEMO_MODE=on`. The app then browses mock.shop, Shopify's public
sample catalog, and shows a "Demo store · Connect yours" pill above the tab bar. See
[demo-mode.md](./demo-mode.md) for the exact rules.

Demo mode is for trying the template. A store build normally connects your real store,
so demo mode is not a substitute for a review account. Apple's
[App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
(2.1(a)) ask apps with a login to provide demo account information, and allow a
built-in demo mode in lieu of a demo account only with Apple's prior approval, and only
if the demo mode shows the app's full features.

## What needs a real Shopify store

These do not work without a merchant store:

- **Sign-in** (Customer Account API). mock.shop has no accounts system.
- **Orders** and **order detail**: they list the signed-in customer's orders.
- **Addresses**: the signed-in customer's saved addresses.
- **A payable checkout.**
- **The order-confirmed screen**, which appears only after a completed checkout.

Checkout is Shopify-hosted. Tapping "Checkout" in the cart opens Shopify Checkout
Sheet Kit on the cart's checkout URL; payment happens on Shopify's checkout, not in
app code. A reviewer can only place an order on a real store. To let them place a test
order without being charged, put your store's checkout in test mode (for example with
Bogus Gateway, see [shopify-setup.md](./shopify-setup.md)). In demo mode, checkout
opens but may not complete.

Browsing, search, the cart and saved items work in both modes.

## Review account

### How customers sign in

Shopify's
[sign-in options page](https://help.shopify.com/en/manual/customers/customer-accounts/sign-in-options)
says: "By default, customers sign in to their accounts using passwordless
authentication. They enter their email address and receive a one-time 6-digit
verification code. A password isn't required to sign in." If someone signs in with an
email that has no customer profile yet, Shopify creates the account
([customer accounts](https://help.shopify.com/en/manual/customers/customer-accounts)).

### What the stores ask for

- **Apple** ([Provide information for a complete review](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review)):
  "Enter a username and password that work at the time of submission". If the app
  needs an authentication code, "include it in the Notes field in advance. Without it,
  a call may be required to continue the review. Calls are typically completed within
  three to five business days."
- **Google Play** ([requirements for sign-in details](https://support.google.com/googleplay/android-developer/answer/15748846)):
  sign-in details must be "accessible at all times, reusable, and valid regardless of
  user location", in English, and "if your app typically requires a 2-Step
  verification code or One-time password, make sure to provide reusable login
  credentials that can bypass these requirements."

A default Shopify customer account has no password and needs a new one-time code at
each sign-in, so it does not give either store a working username and password, and
it does not meet Google Play's rule for one-time-password apps.

This template ships no bypass: there is no code path, review flag or static password
for reviewers, and adding one is outside this template.

### Options

You choose one of these. In the default setup none of them is a reusable credential
that bypasses a one-time code, and none is known to satisfy Apple or Google: that is
their call. You accept the risk of a rejection or, with Apple, a call.

- **(a) A dedicated review mailbox.** Create a mailbox used only for review, use it as
  the review customer's email, and give the reviewer its login so they can read the
  sign-in code. With the default sign-in, this gives the reviewer the most complete
  access (your prepared customer, with orders and addresses). Trade-offs: you share a
  mailbox login with the store reviewer, so it must be a throwaway account with
  nothing else in it; the reviewer still has to fetch a new code each time.
- **(b) The reviewer signs in with any email address they can read.** Shopify creates
  a new, empty customer, so sign-in, the signed-in Account tab and empty Orders and
  Addresses screens are reachable. Trade-offs: there is no order, so order detail is
  not reachable; there is no fixed account to enter in either console.
- **(c) You stay reachable during review and relay the code.** Trade-offs: Apple says
  a call may be required and "Calls are typically completed within three to five
  business days"; Google asks for sign-in details that are "accessible at all times"
  and reusable.
- **(d) Social sign-in.** Shopify lets you add social sign-in (Google, Facebook or
  Shop) alongside the default passwordless sign-in
  ([sign-in options](https://help.shopify.com/en/manual/customers/customer-accounts/sign-in-options)).
  Create a dedicated third-party account for review and give its credentials.
  Trade-offs: you must create that account and keep it working; that provider's own
  sign-in checks are outside this template; for such sign-ins Google Play asks you to
  "provide all account information with detailed instructions"
  ([15748846](https://support.google.com/googleplay/android-developer/answer/15748846)).
  This template does not confirm that social sign-in appears on the sign-in page the
  app opens: check that on a release build.
- **(e) An identity provider (Shopify Plus only).** Replace the default sign-in with
  your own OpenID Connect identity provider, such as Auth0 or Okta
  ([sign-in options](https://help.shopify.com/en/manual/customers/customer-accounts/sign-in-options)),
  and create a review user there. Trade-offs: Shopify Plus only; a separate system to
  set up and maintain; it changes sign-in for every customer, not just the reviewer.
  As with (d), check on a release build that it is what the app's sign-in page shows.

### Prepare the review customer

So that every signed-in screen has content:

1. Pick the review email for your option (for (a), the dedicated mailbox) and use it
   only for review.
2. On a release or preview build connected to your store, sign in once with that email.
   Shopify creates the customer profile if it does not exist.
3. Give the customer at least one saved address. The app's Addresses screen is
   view-only, so do this outside the app, in Shopify.
4. With your store's checkout in test mode, place at least one order through the app's
   checkout while signed in as that customer, so Orders, order detail and Addresses are
   not empty.
5. Sign out, then follow the walkthrough below on the same build to confirm it works
   before you submit.

Creating the account, mailbox and test order is your job; this repo ships no
credentials.

### Sign-in walkthrough

1. Open the app and tap the "Account" tab.
2. Tap "Sign in". A Shopify-hosted sign-in page opens.
3. Enter the review email, then the code (or the account for your option) as described
   in the notes.
4. Back in the app, the Account tab shows the customer's name (or "Your account")
   with a "Signed in" badge.
5. Tap "Orders", then tap an order to open order detail.
6. Go back, then tap "Addresses".
7. Go back and tap "Sign out", then confirm "Sign out" in the "Sign out?" alert.

## Where each feature is

| Feature | How to reach it | Route | Needs sign-in | Needs a real store |
|---|---|---|---|---|
| Home | Open the app, or tap the "Home" tab | `/` | No | No (demo catalog) |
| Shop (collections) | Tap the "Shop" tab | `/shop` | No | No |
| Search | Tap the "Search" tab, or the search button ("Search catalog") on Home | `/search` | No | No |
| Cart and "Checkout" | Tap the "Cart" tab; add items with "Add to cart" on a product | `/cart` | No | Cart: no. Payable checkout: yes |
| Account | Tap the "Account" tab. Signed out: "Sign in for order details" with "Sign in", or "Customer accounts are optional" when sign-in is not configured. Optional rows: "Order notifications" (`EXPO_PUBLIC_ONESIGNAL_APP_ID`), "Contact support" (`EXPO_PUBLIC_SUPPORT_EMAIL`, a valid email) and "About" (`EXPO_PUBLIC_ABOUT_URL`; the row adds the shop name when it loads) | `/account` | No | Sign-in: yes |
| Collection | Shop tab, then tap a collection | `/collection/[handle]` | No | No |
| Product | Tap any product card | `/product/[handle]` | No | No |
| Saved items | Home, then the heart button ("Saved items"); stored on the device | `/saved` | No | No |
| Connect-your-store guide | Tap the "Demo store · Connect yours" pill (demo mode only) | `/setup` | No | Shown only in demo mode |
| Order confirmation | Complete a checkout; shows "Order confirmed" and "View your orders" when signed in | `/order-confirmed` | No | Yes |
| Orders | Account, signed in, then "Orders" | `/account/orders` | Yes | Yes |
| Order detail | Orders, then tap an order: "Shipments", "Items", "Order total", "Shipping address", "Reorder available items". "Contact support about this order" appears when `EXPO_PUBLIC_SUPPORT_EMAIL` is a valid email | `/account/order/[id]` | Yes | Yes |
| Addresses (view-only) | Account, signed in, then "Addresses". "Manage addresses online" appears when `EXPO_PUBLIC_SHOPIFY_CUSTOMER_ACCOUNT_MANAGE_URL` is an `https://` URL | `/account/addresses` | Yes | Yes |

Opening a signed-in screen while signed out shows "Sign in to continue", or
"Sign in isn’t configured" when the build has no Customer Account API settings. The
exact settings sign-in needs are in [customer-accounts.md](./customer-accounts.md).

## App Store Connect review notes

In App Store Connect → App Review Information → Sign-In Information:

- **Sign-in required**: checked, when the build ships sign-in.
- **User name**: `<REVIEW_USERNAME>`.
- **Password**: `<REVIEW_PASSWORD>`. For an option with no password at all ((b) or
  (c)), enter the literal text `Passwordless - see Notes`. That text is a pointer, not
  a credential. Apple asks for "a username and password that work"
  ([complete review](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review)),
  so this may lead to a rejection or a call; it is not known to be accepted.
- **Notes**: the block below.

```text
<APP_NAME> is a shopping app for the Shopify store <STORE_NAME>.

No account is needed to browse, search, save items or use the cart: open the app and use the Home, Shop, Search and Cart tabs.

SIGN IN (customer account)
By default, customer accounts use Shopify's passwordless sign-in: you enter an email address and Shopify sends a one-time code.
<SIGN_IN_METHOD_DETAILS>

1. Tap the Account tab, then "Sign in". A Shopify sign-in page opens.
2. Enter <REVIEW_USERNAME>, then the code or password as described above.
3. Back in the app, the Account tab shows a "Signed in" badge.
4. Tap "Orders", then tap an order to see order detail (shipments, items, totals, shipping address).
5. Go back and tap "Addresses" to see saved addresses (view-only).
6. Tap "Sign out" to sign out.

CHECKOUT
Checkout is Shopify-hosted: tapping Checkout in the cart opens Shopify's checkout inside the app. Payment is handled by Shopify, not by the app.
<CHECKOUT_DETAILS>

CONTACT
If you need anything during review, contact <CONTACT_NAME> at <CONTACT_PHONE> or <CONTACT_EMAIL>.
```

## Google Play sign-in details

In Play Console → App content → **Sign-in details** (older consoles call it **App
access**), choose the option that says sign-in is required, then:

- **Username** field: `<REVIEW_USERNAME>`.
- **Password** field: `<REVIEW_PASSWORD>`, with the same definitions as for App Store
  Connect, except that for an option with no password at all ((b) or (c)) the literal
  pointer text is `Passwordless - see instructions`.
- **Any other instructions** field: the block below. Google uses this field for
  one-time passwords and similar
  ([App access](https://support.google.com/googleplay/android-developer/answer/9859455)).

Google Play's rule
([15748846](https://support.google.com/googleplay/android-developer/answer/15748846)):
sign-in details must be reusable, accessible at all times, valid regardless of
location and in English, and an app that typically requires a one-time password must
provide "reusable login credentials that can bypass these requirements." The default
Shopify sign-in does not meet that last rule, this template ships no bypass, and none
of the options in [Review account](#review-account) is presented here as meeting it.
For social sign-in (option (d)), Google asks you to "provide all account information
with detailed instructions".

```text
<APP_NAME> is a shopping app for the Shopify store <STORE_NAME>. Browsing, search, saved items and the cart need no account.

By default, sign-in uses Shopify's passwordless customer accounts: enter an email address and Shopify sends a one-time code.
<SIGN_IN_METHOD_DETAILS>

Steps: Account tab > "Sign in" > enter <REVIEW_USERNAME> and the code or password as described above > back in the app, "Signed in" appears > "Orders" > tap an order for order detail > back > "Addresses" (view-only) > "Sign out".

Checkout is Shopify-hosted and opens Shopify's checkout inside the app. <CHECKOUT_DETAILS>

Contact during review: <CONTACT_NAME>, <CONTACT_PHONE>, <CONTACT_EMAIL>.
```

### Placeholders

Replace every placeholder before you paste. Write everything in English.

| Placeholder | What to fill in |
|---|---|
| `<APP_NAME>` | Your app's name as shown in the store. |
| `<STORE_NAME>` | Your Shopify store's name. |
| `<REVIEW_USERNAME>` | (a) and (c): the review customer's email. (b): there is no fixed account; enter a pointer such as `Any email you can read - see Notes` (in Play: `Any email you can read - see instructions`). (d) and (e): the social or identity-provider login. |
| `<REVIEW_PASSWORD>` | The password the reviewer actually types: (a) the review mailbox password, used to read the code (say in `<SIGN_IN_METHOD_DETAILS>` that the Shopify sign-in itself has no password); (d) and (e) the social or identity-provider account password; (b) and (c) the literal pointer `Passwordless - see Notes` (Apple) or `Passwordless - see instructions` (Play). |
| `<SIGN_IN_METHOD_DETAILS>` | How the reviewer gets in for your option, for example: (a) where to sign in to the review mailbox and that the code arrives there; (b) that the reviewer can sign in with any email address they can read and Shopify creates an empty account; (c) who to contact for the code and when; (d) which social button to tap and the account to use; (e) the identity-provider login. |
| `<CHECKOUT_DETAILS>` | What happens at checkout, for example that your store's checkout is in test mode so placing an order charges nothing, or what the reviewer should expect instead. |
| `<CONTACT_NAME>` | Who the reviewer can contact during review. |
| `<CONTACT_PHONE>` | A phone number where that person is reachable during review. |
| `<CONTACT_EMAIL>` | A contact email address (for example `appreview@example.com` is only an example). |
