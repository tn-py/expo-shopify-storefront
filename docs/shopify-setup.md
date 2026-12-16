# Shopify setup

Everything the app needs from the Shopify side. Budget ~15 minutes.

> Don't have a store yet, or just want to try the app first? Skip straight to
> [Try it with demo data](../README.md#try-it-with-demo-data) — with no store configured the app
> runs in **demo mode** against Shopify's public mock.shop sample catalog. Demo mode is on by
> default; set `EXPO_PUBLIC_DEMO_MODE=off` to show the setup screen instead. Once a real store
> domain + token are set, demo mode has no effect. See [demo-mode.md](./demo-mode.md).

After filling in `.env`, run `npm run check:env` — it validates the values below
(domain format, token present, API version freshness, etc.) and pings the Storefront
API with your token, reporting a bad token/domain distinctly from a network problem.

## 1. Storefront API access token (required)

The app needs a Storefront API **public** access token. The public token is made for mobile apps
and is safe to ship in the bundle. Never put a **private** Storefront token or an Admin API token
in `.env`: every `EXPO_PUBLIC_*` value ends up inside the app.

> **Already have a custom app from the Shopify admin?** Shopify stopped letting you create custom
> apps in the admin (**Settings → Apps and sales channels → Develop apps**) on January 1, 2026
> ([changelog](https://shopify.dev/changelog/posts/legacy-custom-apps-can-t-be-created-after-january-1-2026)).
> Apps created there before that date keep working: copy the **Storefront API access token**
> from the app's **API credentials** page, check that the app has the
> [Storefront API scopes](#storefront-api-scopes) (under **Configuration → Storefront API**), and
> skip to [Put the token in `.env`](#put-the-token-in-env). New setups use option A or B below.

### Option A: Headless channel (recommended, no code)

1. Install the [Headless](https://apps.shopify.com/headless) sales channel from the Shopify App
   Store.
2. When the channel opens, click **Create storefront**. (Later you can add more from Shopify
   admin → **Sales channels → Headless → Add storefront**.)
3. On the storefront's page, under **Manage API access**, click **Manage** beside
   **Storefront API**.
4. In the **Credentials** card, copy the **public access token**. Leave the private access token
   alone: it is for server-side code only, and this app has no server.
5. In the **Storefront API permissions** card, check that the scopes listed under
   [Storefront API scopes](#storefront-api-scopes) are enabled. Shopify creates a default set when
   you install the channel; if any are missing, click the edit icon, tick them and save. The
   permissions are shared by every storefront in the channel.

### Option B: Dev Dashboard app (for developers)

Create an app in the
[Dev Dashboard](https://shopify.dev/docs/apps/build/dev-dashboard/create-apps-using-dev-dashboard),
give it the [Storefront API scopes](#storefront-api-scopes) below, release a version and install it
on your store. Shopify doesn't show a Storefront token for Dev Dashboard apps in the admin: a
developer creates the public token with the Admin API
[`storefrontAccessTokenCreate`](https://shopify.dev/docs/api/admin-graphql/latest/mutations/storefrontAccessTokenCreate)
mutation, authenticating with an Admin API access token obtained from the app's client ID and
secret. Use option A unless you already manage your apps in the Dev Dashboard.

### Storefront API scopes

With the Headless channel, confirm these in option A step 5; a Dev Dashboard app must be
configured with them:

- `unauthenticated_read_product_listings`
- `unauthenticated_read_product_inventory`
- `unauthenticated_read_product_tags`
- `unauthenticated_write_checkouts`
- `unauthenticated_read_checkouts`
- `unauthenticated_read_content`

### Put the token in `.env`

```
EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Use the permanent `*.myshopify.com` domain, not a custom domain.

## 2. Products, collections & publication

The Home screen lists **collections**; make sure you have a few, each with
products. Products must be **published to the sales channel** your token belongs
to (**Headless** if you used option A) — setting a product to *Active* is not enough. If products
don't appear, check **Product → Publishing** and the app's channel/publication.

Brand logo on the Home screen is pulled automatically from
**Settings → Brand → Logos**; without one the store name is shown as text.

## 3. Customer Account API (optional)

For sign-in / order history / addresses. See
[customer-accounts.md](./customer-accounts.md). In short:

1. Shopify admin → **Settings → Customer accounts** — enable new customer
   accounts.
2. Open the **Customer Account API** / Headless application setup, copy the
   **Client ID** and the **auth base URL**
   (`https://shopify.com/authentication/<shop-id>`).
3. Add the callback URI `shop.<shop-id>.app://callback` (run `npm run check:env`
   after filling in the API URL below — it prints this exact URI for you).
4. Fill `EXPO_PUBLIC_SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID` and
   `EXPO_PUBLIC_SHOPIFY_CUSTOMER_ACCOUNT_API_URL` in `.env`.
5. Optional but recommended: set
   `EXPO_PUBLIC_SHOPIFY_CUSTOMER_ACCOUNT_MANAGE_URL` to the full `https://` URL
   of the hosted customer-account page customers should use to add or edit
   addresses. The native app intentionally presents addresses as view-only.
6. Restart Metro. Rebuild the dev client when the derived callback scheme has
   changed.

## 4. Checkout

No setup — the app opens `cart.checkoutUrl` in Shopify's native Checkout Sheet
Kit, so payments, taxes, discounts and checkout extensions all run on Shopify.
For local testing enable **Bogus Gateway** (Settings → Payments → test mode) and
use test card `1`.

## 5. Development stores

A Shopify **development store** always has storefront password protection on and
it can't be disabled. The Checkout Sheet will show the password page first — enter
it once and the in-app webview remembers it for the session.
