# Demo mode

Demo mode is opt-in. With no Shopify store configured and `EXPO_PUBLIC_DEMO_MODE=on`
set in `.env`, the app runs against [mock.shop](https://mock.shop), Shopify's public,
Storefront-API-compatible sample catalog, instead of showing the setup wall. No token,
no store, no signup: clone the template, `npm install`, set the flag, `npm start`, and
you have a working storefront in about two minutes.

## How it's decided

`src/shopify/env.ts` exports:

- `isStorefrontConfigured` — a real store domain + token are set in `.env`. Unchanged
  from before demo mode existed.
- `isDemoStore` — `true` when the storefront **isn't** configured and
  `EXPO_PUBLIC_DEMO_MODE` is `on` (trimmed, case-insensitive; unset or anything else is off).
- `isStorefrontUsable` — `isStorefrontConfigured || isDemoStore`. `(tabs)/_layout.tsx`
  renders the real storefront whenever this is `true`, and only falls back to the
  setup wall when it's `false` (no store configured and demo mode off).

Once you set a real `EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN` + `EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN`,
`isStorefrontConfigured` becomes `true` and the app always uses your store —
`EXPO_PUBLIC_DEMO_MODE` has no effect at that point.

To turn demo mode on, set:

```
EXPO_PUBLIC_DEMO_MODE=on
```

in `.env`, then restart Metro with `--clear` (Expo inlines `EXPO_PUBLIC_*` values at
bundle time). Without it, and with no store configured, the app shows the setup wall.

## Production builds

`eas.json` sets `EXPO_PUBLIC_DEMO_MODE=off` in the `production` build profile, and a
profile `env` value wins over an EAS dashboard value. `eas update` does not read the
build profile's `env` (it uses only the EAS environment's variables), so never set
`EXPO_PUBLIC_DEMO_MODE=on` in the EAS `production` environment. `npm run check:env --
--production` fails when `.env` has demo mode on, `check:env` always checks the
`eas.json` production profile, and neither reads EAS dashboard variables nor runs
automatically from any build or update command.

## How requests work

`src/shopify/client.ts`'s `storefront()` keeps the exact same signature and
`{ data, errors }` handling either way. In demo mode it:

- POSTs plain `fetch` requests to `https://mock.shop/api` instead of using the real
  `@shopify/storefront-api-client` client (which is constructed lazily, on first real
  request, so an empty/invalid domain never throws — including during
  `npx expo export` with a blank `.env`).
- Strips any `@inContext(country: ..., language: ...)` directive from the operation
  text and drops the `country`/`language` variables, since mock.shop's schema doesn't
  support every directive a newer, configured store's queries may use.

## What's different in demo mode

- **Browsing, search, cart** work like normal — they're real Storefront API
  operations, just against mock.shop's sample products/collections instead of your
  store.
- **Checkout may not complete.** Tapping Checkout opens `cart.checkoutUrl` from
  mock.shop in the native Checkout Sheet; it's not guaranteed to be a fully working,
  payable checkout the way a real store's is. Treat it as "does the flow open",
  not "can I place a test order" — for that, connect a real development store (see
  [shopify-setup.md](./shopify-setup.md)) and use Bogus Gateway test mode.
- **Customer accounts are off.** `isCustomerAccountConfigured` depends only on
  `EXPO_PUBLIC_SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID` / `_API_URL`, which are unrelated
  to demo mode — mock.shop has no accounts system, so leave these unset while trying
  the app in demo mode. Account screens show their normal "not configured" state.

## The demo banner

Whenever the app is running in demo mode, a small pill sits just above the tab bar:
**"Demo store · Connect yours."** Tapping it opens `/setup`, a step-by-step guide to
connecting a real store (same steps as `docs/shopify-setup.md`, plus a link to the
full guide). It's dismissible, but only for the current app session — it reappears on
the next launch as a reminder that you're not looking at your own store yet.
