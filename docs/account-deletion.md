# Account deletion

What this template does for in-app account deletion. Facts only — not legal advice.

## Why

Apple App Review Guideline 5.1.1(v) says apps that support account creation must
also let people start deleting their account inside the app:
<https://developer.apple.com/support/offering-account-deletion-in-your-app/>.
For apps that link to a website, Apple asks for a link **directly** to the page
where the process is completed, not a general support flow.

## What the app does

When signed in, the Account tab shows a **Delete account** row. It confirms what
is deleted (the customer account and associated personal data), what the store
may keep (records it must keep, such as order and tax records), and that the
store handles the request. Continue opens `EXPO_PUBLIC_ACCOUNT_DELETION_URL` in
the in-app browser, then clears the local session as Sign out does.

- iOS: sign-out runs after the browser closes; Android: as soon as the Custom Tab opens.
- Neither result proves a request was submitted. The app cannot send, verify or
  complete a deletion, nor delete the Shopify customer. After sign-out a notice
  tells the shopper to finish on the store's website.
- A blank, invalid, non-https or placeholder URL shows a setup error instead of opening.

## What the merchant provides

An https page that is the store's direct deletion flow, not a general support
page or a link to one. Per Apple's page: link directly to where the process is
completed, tell people how long deletion takes, and confirm when done. The
merchant owns the URL, deletion process and retention terms.

## Configuration

Set `EXPO_PUBLIC_ACCOUNT_DELETION_URL` in `.env` (see `.env.example`) and in EAS
environment variables for production builds. With customer accounts configured
(`EXPO_PUBLIC_SHOPIFY_CUSTOMER_ACCOUNT_API_URL` and
`EXPO_PUBLIC_SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID` both set), a blank, unparsable,
non-https or placeholder URL makes `npm run check:env` fail. Placeholders are
`example.com` / `example.org` / `example.net` (or subdomains) and hosts starting
with `your-store` or `example-store`. Without customer accounts a bad value is only info/warn.

`check:env` runs only via `npm run check:env` and in one CI step. `expo start`,
`expo export`, `eas build`, `eas update` and `npm run verify` do not run it; it
reads no EAS dashboard variables — set the same value in the EAS production
environment. It cannot detect a support page or a dead link.

## Required manual check before store submission

Open the real page from a release-like build on iOS and Android; confirm it is
the direct deletion flow and that deletion can be completed. On Android the app
signs out while the page is open, so confirm it still works if the shopper has
to sign in there.
