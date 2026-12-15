# Analytics And Attribution

## Current Picture

The storefront uses Shopify analytics, ad-platform events, and custom marketing
attribution capture that persists UTM and click identifiers into cart
attributes.

Sources: `app/root.tsx`, `app/components/GoogleCommerceAnalytics.tsx`,
`app/components/MetaPixelAnalytics.tsx`,
`app/components/MarketingAttribution.tsx`, `app/lib/marketingAttribution.ts`,
`app/routes/cart.tsx`.

## Shopify Analytics

`app/root.tsx` wraps the app in `Analytics.Provider`. The root loader attempts
to load Shopify analytics configuration with `getShopAnalytics` and passes
customer-consent context using:

- checkout domain
- Storefront API token
- privacy banner flag
- storefront country/language

The app continues if Shopify analytics configuration cannot be loaded.

## Consent

`withPrivacyBanner: true` (root loader) loads Shopify's storefront banner.
Hydrogen only marks analytics ready once the banner script hands over the full
`window.Shopify.customerPrivacy` API; for a visitor who already chose, that
script leaves only `{backendConsentEnabled, consentStatus}` (live site,
2026-10-29), so `customerPrivacy` stayed null and `canTrack()` false for every
returning visitor. `app/components/CustomerPrivacyApiFallback.tsx` loads
Shopify's standalone consent-tracking-api after 2 s when the full API is
missing; Hydrogen's own setter picks it up and analytics start with the stored
consent.

The banner's look is restyled in `app/styles/app.css` (end of file, id
selectors on `#shopify-pc__banner`): up to 640 px wide it is a compact
bottom sheet (about 180 px at 390 × 844) with Accept and Decline the same
size and style; at every width it sits under the cart drawer while the drawer
is open. Its wording is set in Shopify admin; consent logic is unchanged.

## Ad Platform Events

Both integrations subscribe to Hydrogen analytics events and turn payloads
into commerce items with `app/lib/analyticsItems.ts` (`item_id` = variant SKU,
the id of the Merchant Center and Meta catalogs).

- Google Tag Manager: `app/components/GoogleCommerceAnalytics.tsx` with
  consent mode from Shopify consent. Off unless `PUBLIC_GTM_CONTAINER_ID` is
  set (not set on 2026-10-29).
- Meta pixel: `app/components/MetaPixelAnalytics.tsx`,
  `app/lib/metaPixel{,.client}.ts`. Off unless `PUBLIC_META_PIXEL_ID` is set
  (dataset "Clara Mendes pixel", 2509864056173154, linked to the Meta catalog
  "Clara Mendes"). The variable takes one id or several separated by commas;
  each gets one `init` and every event goes to all of them. The second
  dataset is "Clara Mendes", 970146215610819: Shopify's own pixel reports
  checkout and Purchase to it, it belongs to the business portfolio that
  owns the ad account, and with the storefront's events it holds the whole
  journey. Nothing loads before marketing consent; accepting later
  loads it and sends a PageView; withdrawing sends `consent revoke`. Hydrogen
  also re-sends the current page's views after Accept, so the consent
  listener and the PAGE_VIEWED subscriber share one repeat-view map. Events:
  PageView, ViewContent and AddToCart with `content_ids` = SKUs. Single-item
  events carry the catalog product title and type as `content_name` and
  `content_category` when present (`app/lib/metaPixel.ts`). Purchase
  happens on Shopify checkout and is not sent by the storefront.
- CSP (`app/lib/csp.ts`): connect.facebook.net (script), www.facebook.com
  (img, connect, frame). `CSP_FRAME_SRC` also keeps the default-src frame
  hosts, since Hydrogen uses a custom frame-src as given.

## Marketing Attribution

`app/lib/marketingAttribution.ts` captures:

- UTM parameters: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`,
  `utm_term`, `utm_id`.
- Click IDs: `fbclid`, `ttclid`, `gclid`, `gbraid`, `wbraid`, `msclkid`.
- first touch
- last touch
- landing page
- referrer
- session ID

The attribution snapshot is stored in local storage and passed through hidden
cart form input. The cart action merges sanitized attribution into cart
attributes.

## Shopping sessions and shipping checks

Use the following ShopifyQL reports together for the last 30 complete
store days. Both queries were run against the store on 15 December 2026.
The first counts sessions marked human with at least one tracked page
view. A cart addition can be for any product in that session. For a
landing-page review, add `AND landing_page_path = '/'` or
`AND landing_page_path ENDS WITH '-blanket'` to the filter.

```shopifyql
FROM sessions
  SHOW sessions, online_store_visitors, sessions_with_cart_additions,
    added_to_cart_rate, sessions_that_reached_checkout,
    sessions_that_completed_checkout, conversion_rate
  WHERE human_or_bot_session = 'human' AND session_viewed_any_page = true
  GROUP BY referrer_source WITH TOTALS
  SINCE -30d UNTIL yesterday
  ORDER BY sessions DESC
```

The second shows what that page-view filter excluded. Check dates against
the shipping fee workflow and other cart verification runs. A missing page
view alone cannot identify automation. Keep this report to catch missing
tracking and checkout traffic too. Both queries are read-only and leave
Shopify's raw records and the shipping verification schedule unchanged.

```shopifyql
FROM sessions
  SHOW sessions, pageviews, sessions_with_cart_additions,
    sessions_that_reached_checkout, sessions_that_completed_checkout
  WHERE human_or_bot_session = 'human' AND session_viewed_any_page = false
  GROUP BY day, session_api_client WITH TOTALS
  SINCE -30d UNTIL yesterday
  ORDER BY sessions DESC
```

## Launch Measurement Gate

Before scaling paid acquisition, the launch readiness doc says these metrics
must be visible and stable by channel:

- Product view to add-to-cart rate.
- Add-to-cart to checkout rate.
- Checkout completion rate.
- Landed cost.
- Gross margin.
- Contribution margin.
- Refund rate.
- Dispute rate.
- Repeat purchase or list growth rate.

Source: `docs/launch-readiness.md`.

