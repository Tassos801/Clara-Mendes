# Fulfillment And Delivery Promises

Snapshot: 2026-10-02

## Pastel Forms Pot Exception

The four pots use saved automatic Prodigi `PLANT-POT` mappings with Standard
shipping from GB by **Royal Mail Airmail Untracked**. Shopify profile
`147873595726` covers exactly these four products and all EU-27 at EUR 6.99
for pot-only orders; mixed profiles may combine charges. The series, PDPs
and Shopify shipping policy disclose untracked delivery and possible
recipient import taxes, duties and handling fees. Do not promise tracking.

Supplier quotes and all 108 one-pot EU-27 carts were checked on 2026-10-02.
The connected account's primary billing method is present and its existing
24-hour edit hold is unchanged; IOSS is blank. The owner waived a physical
sample in favour of reviewing the first paid order and explicitly accepted
uncertain import charges. No order or physical delivery is verified yet.
Use the [pot-specific first-order review](../../pastel-plant-pots.md#first-paid-order-review),
not the wall-art tracking checklist, for these lines.

## Facts

- Fulfilment is Prodigi print-on-demand from UK/EU labs; there is no Cyprus
  facility, so the home market ships the same Standard lanes as the rest of
  the EU (`docs/original-art-launch.md`).
- Orders import to Prodigi and sit in a 24-hour auto-release hold before
  production starts; production runs 1–3 business days, so dispatch lands
  2–4 business days from order (`docs/first-order-runbook.md`).
- A gift note typed in the Your Sky review step travels as a separately
  signed `Gift note` line attribute; the paid-order webhook turns it into
  Prodigi's `packingSlip.url`, an A4 PDF served on demand by
  `/api/sky-slip/<token>.pdf` (`app/lib/sky/gift.ts`,
  `app/lib/sky/slip.server.ts`). Prodigi prints it in place of its default
  slip, so a gift parcel carries the note and no price. The card prints
  four lines a note; the studio warns above that and names characters the
  font lacks, which are left out.
- `orders/paid NEEDS ATTENTION` is also logged when Prodigi answers with
  anything but Created or AlreadyExists ("OnHold", "CreatedWithIssues").
  An empty answer to the Cloudprinter order lookup is a 502, so Shopify
  delivers again; read as "no such order" it would print twice.
- Prodigi Standard delivery estimates, counted from dispatch: EU 5–10 and
  US 7–15 business days. Only the EU window is promised on the storefront.
- Live Shopify Markets (checked 2026-09-29 via the Storefront API
  `localization.availableCountries` query) enable all 27 EU countries:
  a `Cyprus` market plus a `European Union` market holding the other 26.
  No US, no GB, no non-EU Europe. Code-side allowlist is `MARKET_COUNTRIES`
  (`app/lib/markets.ts`, EU-27 + GB + US); the live intersection governs
  checkout, so re-run the query before widening any copy claims.
- A country needs three admin settings to be sellable, and missing any one
  fails quietly: membership in an active market (without it the Storefront
  API returns `MERCHANDISE_OUT_OF_STOCK` and a €0 cart), plus a zone in the
  General profile (prints, €16 International) and in the `Letter post -
cards & postcards` profile (€2.90). Shopify only lets a zone include a
  country after it is in a market. Until 2026-09-29, 12 EU members (BG EE
  GR HR HU LT LU LV MT RO SI SK) failed the first two checks.

## Where The Promises Render

- Constants: `app/lib/storefrontBasics.ts` — PRODUCTION_WINDOW_BUSINESS_DAYS,
  DISPATCH_WINDOW_BUSINESS_DAYS, DELIVERY_EU_BUSINESS_DAYS,
  DELIVERY_INTERNATIONAL_BUSINESS_DAYS (7–20, every non-EU country).
- PDP: the availability chip and the Shipping details row in
  `app/routes/products.$handle.tsx` interpolate those constants;
  `ProductShippingText` takes a `reach` (`worldwide` / `selected` for canvas
  and framed Your Sky / `eu` for cards) that mirrors the shipping profiles.
- Out-of-reach buyers: Storefront `availableForSale` is per buyer country, so
  an item whose shipping profile has no zone for the buyer reads false like a
  sold-out one. `app/lib/deliveryReach.server.ts` re-reads unavailable items
  in the default market (Cyprus): the PDP says "Doesn't ship to …" with a
  delivery-country picker (posts to `/locale`); Your Sky, listing cards (one
  batched read per listing) and `/pastel-forms` say the same, and option
  chips drop "Sold out". "Sold out" stays for items unavailable in Cyprus
  too. JSON-LD uses the default-market view (InStock when Cyprus can buy
  it), matching its EU-27 `shippingDestination`; the owner chose this over
  the requesting country's view on 2026-10-14, since Googlebot crawls as a
  US buyer.
- The UK is in no market, and Shopify then answers its buyers as it answers
  Cyprus: on 2026-12-22 it called all 255 products for sale there. So
  `app/lib/undeliverable.ts`, applied where the Storefront client is made
  (`context.ts`), turns every `availableForSale` off for such a buyer and
  marks what was on sale `outOfReach`. Pages then say "Doesn't ship to the
  United Kingdom" by the rule above; new pages get it for free. Reads that
  name a deliverable country (feeds, Cyprus re-reads) and the cart are left
  alone. When the UK gets a market, move it into a market list in
  `markets.ts` and this switches itself off.
- Shipping policy: `docs/shopify-policies-drafts.md` is the paste source for
  Shopify Admin > Settings > Policies; the site footer links
  `/policies/shipping-policy`, which renders the admin-hosted content.
- Ops QC: `docs/first-order-runbook.md` step 5 validates tracking against the
  same windows.
- Google categories in `app/lib/merchantFeed.ts` come from the item and
  its options. Both ceramic pot ranges use Pots & Planters. A cover alone
  uses Pillowcases & Shams and a filled cushion uses Throw Pillows. Studio
  garments use Bras, Pants, Shorts or Shirts & Tops. The separate
  `product_type` path preserves the shop’s artist and capsule groupings.
  Reviewed wall art also sends its theme in `product_detail` by work or
  selected canvas design. Unmapped works omit the detail.
- Merchant Center feeds: `/feeds/google-merchant.txt` (every line with a
  fixed EUR rate) and `/feeds/google-merchant-printful.txt` (Printful mugs,
  cushions, blankets, socks and clothing, EU only), their USD twins for the United
  States (`-us.txt`) and `/feeds/meta-country-us.txt`, built by
  `app/lib/merchantFeed.ts` and fetched daily. Each item carries its own
  shipping; the handling and transit days come from the constants above. A
  feed only reads the catalogue and never creates a cart (Shopify counts
  every cart as a visit that added to cart; until 2026-11-12 the feeds
  quoted about four carts a day). The rates come from checked-in tables:
  - Fixed lines, EUR: `FIXED_RATES` in `app/lib/merchantFeedShipping.ts`,
    one table per shipping profile.
  - Printful lines: `app/lib/printfulShippingFees.ts`, the checkout quotes
    `npm run shipping-fees` writes (see [clothing](clothing.md)): the EU fee
    for the 26 EU countries, the US fee for the USD feed. The feeds publish
    Printful shipping nowhere else, so the table's other regions (CH, NO,
    CA, AU, JP) are for product pages only.
  - Fixed lines, USD: `US_FIXED_SHIPPING_FEES` in the same generated file.
    Checkout converts the EUR US rate and rounds it up to a whole dollar,
    so it moves a dollar at a time with the exchange rate (prints: $17 on
    2026-11-05, $16 on 2026-11-12).
  - Google's product data specification asks to "match or slightly
    overestimate" the shipping cost. A fee that follows the exchange rate
    between rebuilds (Printful's EUR fees, the fixed lines' USD rates) is
    stated `FEED_EXCHANGE_ALLOWANCE_PERCENT` (2%) above the table, rounded
    up: to the cent in EUR, to the next dollar for the fixed USD rates.
    Printful's USD fees do not move and are stated exactly.
  - A row no table prices (a Printful garment type without a shipping
    group, a fixed line with no US rate) is left out of that feed and named
    in a `console.warn`; listed without `shipping`, Merchant Center would
    price it from the account settings.
  - Meta's US country file can override only SKUs in its two EUR sources.
    `app/lib/merchantFeed.server.ts` reads both markets and intersects the US
    rows with available EUR items that have delivery rates. An item sold in
    Europe but unavailable in the US keeps its US out-of-stock override.
  - Responses are cached for 6 hours, so the catalogue is read at most once
    per window; a failed build answers 503 so Merchant Center keeps the
    last good fetch. Test: `scripts/merchantFeed.node-test.mjs` runs every
    feed route's loader with a `storefront.mutate` that throws.
  - Museum titles name the artist ("Irises Art Print by Van Gogh — A3"),
    because Shopping matches searches mostly on the title. The artist comes
    from the art registry by product handle (`artistProducts()`,
    `artistShortName()` in `app/lib/artistShops.ts`), so a new museum
    product needs no feed edit; the old artist-tag list is the fallback.
  - The Printful home lines (blankets, cushions, mugs) lead with the
    product since 2026-11-23: "Throw Blanket, Irises by Vincent van Gogh —
    50 × 60 in (127 × 152 cm)", "Cushion Cover, …", "Cushion with Insert,
    …", "Ceramic Mug, … — 11 oz (325 ml)" (`homeFeedTitle` in
    `app/lib/merchantFeed.ts`). With the work first, Google showed them
    mostly for searches for the painting. They carry the artist's whole
    name (`productArtistFullName`), because people type "william morris
    cushion", and the metric size. An edition name (", Art & Words")
    follows the artist. Only the feed title changes: the Shopify title, the
    page title and the `size` attribute stay as they were.
  - `additional_image_link` (since 2026-11-25) lists up to ten more images
    per item: the images the product page's gallery shows for that
    variant (`additionalFeedImages` in `app/lib/merchantFeed.ts`). A garment
    gets its colour's images, an art print the room views at its size; an
    image another variant has as its own stays out. A new image in Shopify
    reaches the feed without a code change, but a garment image needs the
    colour in its alt text ("… in Bone …"), or every colour lists it.
  - The Printful home lines' descriptions say what the item is first (since
    2026-11-27, `homeFeedDescription`). The page's copy opens with the
    work's story, and the product facts come some 400 characters in; a
    search engine reads the opening as what the item is. The feed opens
    with one sentence ("Throw blanket printed with The Milkmaid by Johannes
    Vermeer, 50 × 60 in (127 × 152 cm)."), then the page's own product
    facts (the list items of the description's HTML), then the rest of the
    copy in its order. Only that first sentence is added. Every other line
    states the page's copy, and the product page is unchanged.
  - `material` is "Polyester" for the Printful blankets and cushions and
    "Ceramic" for the Printful mugs, as each product page states (the
    `MUSEUM` table in `app/lib/merchantFeed.ts`). Clothing has none yet.
  - `product_type` is the shop's own path: the section, the Shopify product
    type, then a museum work's artist or a garment's capsule ("Home >
    Blankets > Johannes Vermeer", "Clothing > Hoodies > Counter-Diagonal";
    `feedProductType`). Google Ads can split a campaign's products by any
    level of it.
  - `sale_price`: a variant with a compare-at price above its price lists
    the compare-at price as `price` and the price as `sale_price`, the two
    prices the product page shows; the Meta country feed overrides both.
    A discount that acts in the cart is not in the feeds, because the page
    still shows the full price.

## Changing A Window

Update the constants, mirror the change in the shipping-policy draft and
re-paste it into Shopify Admin, and re-check runbook step 5. The Merchant
Center feeds pick up the new windows on their next fetch. The live policy page
lives in Shopify admin and does not update from code.

## Changing A Shipping Rate

A rate or a zone changed in a Shopify shipping profile must change in
`app/lib/merchantFeedShipping.ts` in the same PR, or the feeds advertise the
old rate. After a change to a US rate there, or to a Printful shipping
profile, run `npm run shipping-fees` and commit the table it writes: the
Printful feeds and the USD fixed feed read it, and nothing re-quotes it at
fetch time. The monthly rebuild keeps the table near checkout; the feeds' 2%
allowance covers a small move of the exchange rate in between. After a
larger one, run the workflow by hand, or the feeds can state less than
checkout charges.

## The Monthly Rebuild

`.github/workflows/shipping-fees.yml` runs `npm run shipping-fees` against
`main` on the 1st of each month at 04:23 UTC, and on demand (Actions → Shipping fee
table → Run workflow).

- Job `quote` (`contents: read` only): `npm ci`, then the script with the
  repository secrets `PUBLIC_STORE_DOMAIN` and `PUBLIC_STOREFRONT_API_TOKEN`
  in its environment. `scripts/lib/env.mjs` reads `.env` and lets the
  environment win; CI has no `.env`, so the secrets must hold the same
  values as the local file. It compares the written table with `main`
  ignoring the date the script stamps in, and hands a changed table to the
  next job as an artifact.
- Job `propose` (`contents` and `pull-requests: write`; installs and runs
  nothing from the repository): force-pushes `automation/shipping-fees`
  (`main` plus one commit with the table) and opens, or updates, one pull
  request "Shipping fee table: checkout quotes of <date>" with the diff.
  When checkout charges what `main` says again, it closes that pull request
  and deletes the branch. Nothing merges it; merging deploys the table.
- "Not written: ..." (a shipping group or a US fixed line charged two
  fees) fails `quote`, and no pull request is opened: change the group map
  in `app/lib/printfulShipping.ts` or the rates in
  `app/lib/merchantFeedShipping.ts` first.
- Duration: one cart line swap per listed Printful piece per probe country
  (about 1,300 for 147 pieces), roughly 30 minutes; the `quote` job's
  timeout is 90 minutes. A timeout mid-run spends carts and writes nothing.
- Cost: a run makes 9 Storefront carts (one per probe country, 20 s apart),
  swapping about 1,300 lines in them, and Shopify analytics counts that as
  visits that added to cart (1,329 sessions with no referrer for the first
  scheduled run, 2026-11-16). Hence
  monthly (weekly until 2026-11-18), the job is never re-run by itself, and
  a re-run costs as much again. In Shopify admin the saved report "Real
  sessions (no script carts)" leaves these sessions out.
- Network failures: the script resends a request a network failure stopped,
  up to four times, 15 to 60 s apart (`scripts/lib/storefront-request.mjs`,
  test `scripts/storefrontRequest.node-test.mjs`). Reads and line swaps are
  resent after any network failure or a 5xx; a cart create only when it
  never reached Shopify (DNS, refused or timed-out connection), so a retry
  never makes a second cart. A throttle (429 or 430) or a GraphQL error is
  not resent. Before this, one DNS failure on 2026-11-12 ended a run after
  5 carts and kept none of their quotes.
- The workflow token's push starts no push run, and GitHub holds the
  `pull_request` runs of a pull request the token opens until someone with
  write access selects **Approve workflows to run**. The `Validate` job of
  `oxygen-deployment-1000130920.yml` admits pull requests opened by
  `github-actions[bot]` for that reason; that workflow can also be run by
  hand on a branch (it validates and never deploys).
- Repository settings it needs: the two secrets above, and "Allow GitHub
  Actions to create and approve pull requests" (Settings → Actions →
  General). Without the latter the table reaches the branch, the job fails
  and names the setting.
- GitHub turns off scheduled workflows in a public repository after 60 days
  with no repository activity.

## Corrections (2026-09-11)

- Print and slip tokens are signed over a purpose (`print` / `slip`) as well
  as the canonical string (`encodeCanonicalToken(canonical, secret, purpose)`
  in `app/lib/sky/sign.server.ts`). The cart attribute `_sig` is a bare HMAC
  over the canonical and is returned to the browser in every cart response;
  before this it verified as a print token, so anyone with a sky in their cart
  could download the print-ready PDF without buying. Tokens minted before the
  change no longer verify (no real orders existed).
- The webhook answers Prodigi's own 400/409/422 rejections (validation,
  idempotency conflict) with 200 and a "needs attention" log line (replay
  with `scripts/sky-replay-order.mjs`). Everything else, including 401/403,
  rate limits, network and 5xx failures, answers 502 so Shopify retries.
  (Corrected 2026-11-23: Shopify retries 8 times over the next 4 hours, not 19
  times over 48 hours; see the 2026-11-23 section.)
- Recipient fields (`email`, `phoneNumber`, `line2`) are omitted when blank
  and `stateOrCounty` is `null` when blank; Prodigi rejects empty strings.
- `parseCoordinate` (`app/lib/sky/params.ts`) rejects blank or malformed
  `_lat`/`_lon` values instead of reading them as 0°, 0°.

## 2026-10-03 - Book nook fulfilment

The CJ book nook uses a separate profile with delivery included only to Cyprus
and Germany. It ships from China separately from prints, with 1–3 day estimated
processing and longer destination-specific estimates; the print constants do
not apply. CJ IOSS and store-order-value declarations are configured. Supplier
payment is still required for each imported paid order. See the
[CJ launch record](../../book-nooks-launch.md) for cost and VAT limitations.

A fresh Storefront API localization readback on this date lists all 27 EU
countries; the older 15-country observation above is historical. A product's
dedicated delivery profile can restrict checkout to fewer destinations.

## 2026-10-06 - Worldwide except the UK

Owner decisions (2026-10-06): sell worldwide minus the UK (a non-UK seller
must register for UK VAT before the first UK sale), a region rate card per
product line, canvas and framed Your Sky only where Prodigi's shipping cost
is at most EUR 30, and book nooks worldwide with delivery included before
per-country CJ quotes (CJ has no API key; the owner accepted the risk).

Costs come from a read-only Prodigi quote sweep (`POST /v4.0/quotes`,
Standard, EUR, never an order) over every Shopify country for
ART-FAP-EMA-8X10, GLOBAL-FAP-20X24, GLOBAL-CAN-16X20 (MirrorWrap),
GLOBAL-CFP-20X24 (natural), the iPhone 16 Pro tough case and PLANT-POT.
Prodigi routes to its nearest lab: US orders ship USPS from the US lab,
AU/NZ and parts of Asia from the AU lab, most others Royal Mail
International Tracked from GB. It publishes no non-EU window, so the
storefront promises 7–20 business days after dispatch.

Excluded everywhere: GB and IM (UK VAT area); sanctioned RU BY IR KP SY CU;
conflict zones on hold AF IQ LY SD SS SO YE VE MM HT CF ML PS; and countries
Prodigi cannot quote prints to. The Shopify market "International" (EUR, no
local currencies) holds the remaining 178 countries, mirrored by
`INTERNATIONAL_MARKET_COUNTRIES` in `app/lib/markets.ts`.

Rate card, applied as zones in each Shopify shipping profile (EU zones are
unchanged: Cyprus EUR 3.99, other EU EUR 16, cases EUR 4.95, pots EUR 6.99,
cards EUR 2.90):

- Prints and unframed Your Sky (General profile): non-EU Europe EUR 9.99
  where Prodigi charges at most ~EUR 11 (AD AL AX BA CH GG IS JE MD ME MK NO TR VA);
  EUR 17.99 where it charges at most EUR 20 (161 countries); EUR 39.99
  up to EUR 40 (ID IL MY).
- Stretched canvas 16 × 20 (own profile): EUR 29.99 where the canvas costs at
  most EUR 30 (AU AX CA CH CN HK IN JP MC NO NZ PH SG TH TW US VA VN).
- Framed Your Sky variants (own profile): EUR 29.99 where GLOBAL-CFP-20X24
  costs at most EUR 30 (AU CN HK IN JP MC NZ PH SG TH TW VN); US framed costs about EUR 67.
- Phone cases: EUR 6.99 (CH FO GG JE NO RS TR); EUR 12.99 where the case costs
  at most EUR 21 (118 countries, including JP and SG at EUR 20.32).
- Plant pots: EUR 11.99 where the pot costs at most EUR 21 (173
  countries), never the US (Prodigi cannot quote it).
- Cards and postcards: EU only (letter post). The owner retired both on
  2026-12-02; the profile and its rate stay for a return.
- Book nooks: delivery included in every market country
  (`deliversWorldwide` in `data/curated-products.json`; the CY/DE
  `verifiedDeliveryCountries` stay the verified lanes).

Outside the EU, import taxes and duties are payable by the recipient (DDU);
the shipping policy, PDP shipping text and llms.txt say so. Structured data
keeps `SHIPPING_COUNTRY_CODES` to the EU-27: repeating ~180 regions on every
variant offer would bloat each product page. Since 2026-11-12 an offer also carries
`shippingRate` where `FIXED_RATES` (`app/lib/merchantFeedShipping.ts`) has the
line, one `OfferShippingDetails` per rate (Cyprus, rest of the EU), equal to the
EUR feed (`scripts/offerShippingRate.node-test.mjs`); Printful lines and the US
market carry no rate, because their feed rates follow the exchange rate (the fee
table's checkout quotes plus the feeds' allowance). The paid-order webhook needs a
postcode (`app/lib/sky/fulfilment.ts`), so a Your Sky or phone-case order to
a country without postcodes (for example Hong Kong or the UAE) lands as
"needs attention" for a manual Prodigi order.

## 2026-10-08 - Quiet Current on Printful

The Quiet Current activewear is the store's first Printful line. Printful's
Shopify app imports the orders, manual order confirmation is on, and the
account's primary billing method is set (2026-10-07). All 40 variants now use
`Quiet Current activewear`, a custom EUR shipping profile with nine Standard
zones and no transit times: Cyprus 3.99, other EU 4.95, non-EU Europe 6.99,
EFTA 9.99, US/Japan 4.95, Canada/Australia/New Zealand 6.99, and the remaining
158 enabled market countries (including Brazil) 12.99. The app-created USD
profile `#PF-FRG42` remains with 0 products. The saved rates were checked
after reload; the existing Shopify Markets exclusions remain in effect.

All four Shopify descriptions now disclose the heavier US shell (78%
polyester, 22% elastane; 290 g/m²); the bra also discloses its US mesh lining
(92% polyester, 8% elastane). Automated checkout delivery dates were on,
with a Next business day fallback, and the Oct 13 rate preview could conflict
with the activewear dispatch promise. Live Cyprus checkout initially said
"Ships next business day", with no predicted arrival date.

On 8 October 2026, the owner separately approved switching the store-wide
delivery estimates Off. Admin saved Off and confirmed "Delivery date settings
updated". A fresh Germany checkout kept Standard EUR 4.95 while removing
"Ships next business day". Shipping rates and the product dispatch windows
remain unchanged.

The four-item browser cart (EUR 262.00 subtotal) verified one flat Standard
rate in each zone: CY 3.99, DE 4.95, RS 6.99, CH 9.99, US 4.95, JP 4.95,
CA 6.99, AU 6.99 and BR 12.99. No extra per-item shipping was added for
these same-profile lines. The tests stopped before payment; the test cart
was emptied and Cart 0 persisted after reload. The first paid order remains
the first physical QC and requires manual Printful confirmation.

Printful makes these garments on its own clock: 2–5 business days in-house,
3–7 at partner facilities, plus the manual confirmation. `fulfilmentWindows`
(`app/lib/storefrontBasics.ts`) gives the four product types (Yoga Leggings,
Sports Bra, Biker Shorts, Studio Top) production 2–7 and dispatch 3–8 on the
PDP and in the Offer `handlingTime`. Printful's transit (EU 3–7 business
days) fits the shared delivery windows. See
[Quiet Current launch record](../../quiet-current-release.md#timings-and-fabric).

## 2026-10-08 - Future garments have no delivery window

`fulfilmentWindows` (`app/lib/storefrontBasics.ts`) returns the Printful windows
only for the four Quiet Current handles. For any other garment (a clothing type
or the tag `clara-mendes-clothing`) it returns `null`, so the product page shows
"Available", "Shipping calculated at checkout" and a generic Shipping row, and
the Offer in structured data has no `shippingDetails`. The Quiet Current rate
table and "Shipping from" line are also tied to those four handles. A new
garment needs its own verified estimate and a code change. See
[Clothing](clothing.md) and
[the operator guide](../../clothing-destination.md#what-still-needs-code).

## 2026-10-14 - Policy drafts realigned with the live store

`docs/shopify-policies-drafts.md` was compared with the bodies the live
`/policies/<handle>` pages serve. The shipping block matched the live policy
exactly, but neither mentioned Quiet Current, although `/clothing` links to
the shipping policy. The draft now adds an activewear bullet under Shipping
costs and a "Quiet Current activewear" section: printed, cut and sewn to
order by the fulfilment partner (no supplier named), production 2–7 and
dispatch 3–8 business days, the shared EU 5–10 / elsewhere 7–20 delivery
estimates, the nine zone rates charged once per order, and the heavier US
fabric. These mirror `APPAREL_SHIPPING_RATES` and the
`APPAREL_*_WINDOW_BUSINESS_DAYS` constants in `app/lib/storefrontBasics.ts`,
so a rate or window change must update the draft and the Admin policy too.

The refund block (14 days, candles) and the terms block had drifted from
Admin; both now copy the live text exactly. The live refund policy allows 30
days and excludes custom or personalised orders, final-sale items and items
that have been used, assembled or altered. It offers no direct exchanges. The
privacy policy is Shopify's generated template and is not drafted.

With the owner's explicit approval, the shipping block was pasted into
Shopify Admin > Settings > Policies > Shipping policy (HTML view) the same
day and saved. The new section was still there after reopening the editor.
The live `/policies/shipping-policy` page showed it within about 20
seconds. After that, the shipping, refund and terms bodies all matched
their drafts exactly.

## 2026-10-18 - US delivery wording and the `?country=` pin

On branch `claude/us-market` (not merged; [US market status](../../us-market/status.md)):
US buyers read Prodigi's documented US estimate, `DELIVERY_US_BUSINESS_DAYS`
(7–15 business days after dispatch), wherever an item ships to them: the
PDP shipping row, the phone-case page, the gallery collection "Delivery"
fact, the Your Sky "how" item and `public/llms.txt`. `readsUsDelivery()`
(`app/lib/storefrontBasics.ts`) decides. Out-of-reach items and Quiet
Current (Printful's US transit isn't verified) keep the generic EU +
elsewhere wording, and every non-US buyer's wording is unchanged.
`?country=XX` on any page URL pins that request's market (URL > saved choice
> geolocation > CY) for Merchant Center landings. The saved choice is
untouched and the privacy banner keeps the visitor's own country
(`visitorMarketCountry`, `app/lib/markets.ts`). The US is still inside the
EUR "International" market until step B2.

## 2026-10-20 - Printful museum products keep Printful's windows

The museum mugs, cushions and blankets (the `printful` route in
`app/lib/artProductCatalog.ts`) had inherited Prodigi's windows and, for US
buyers, Prodigi's US 7–15 estimate. Each Printful family now names its
technique (`printfulTechnique`), and `fulfilmentWindows`
(`app/lib/storefrontBasics.ts`) uses it on the PDP and in the Offer
`handlingTime`. Mugs and blankets are Sublimation: Printful publishes 2–5
business days at every facility (printful.com/fulfillment-updates, read
2026-10-20), so production 2–5 and dispatch 3–6 with the manual confirmation
day. Cushions are "All-over synthetic" cut-and-sew (3–7 at partners) and take
the activewear windows, 2–7 and 3–8. `readsUsDelivery` excludes them
(`printful`), so US buyers read the generic EU + elsewhere wording until
Printful's US transit is verified. The USD feed and the US Offer
`transitTime` use the same 7–20 window for these pieces; clothing and Prodigi
lines keep 7–15. The Line and Colour Prodigi mug keeps Prodigi's windows.
Printful's fee groups and feed lines for mugs, blankets and cushions require
the art-catalogue family's `printful` route (`isPrintfulArtProduct`,
`app/lib/printfulShipping.ts`), so a Prodigi mug, blanket or cushion gets no
Printful fee and stays out of the feeds until it has its own table.

## 2026-11-12 - Christmas order-by dates

`app/lib/christmasDelivery.ts` computes one order-by date per fulfilment
line (Prodigi art, Prodigi cases, Printful blankets and mugs, Printful
cushions, Printful printed clothing, Printful activewear and embroidery,
book nooks) and region (EU-27, US): the longest dispatch window from
`fulfilmentWindows` plus the longest delivery window the product page prints,
plus a margin, counted back in business days from 24 December (book nooks:
calendar days, 7-day margin). The margin is 2 business days when the
partner's own published Standard deadline covers the line and 4 when it does
not. The shown date is the earlier of that and the partner's deadline
(`PARTNER_DEADLINES`, by year, with the source URL). Lines show from
1 November; each disappears the day after its date, and nothing shows after
25 December. "Today" is the store's date in Nicosia, or `?today=YYYY-MM-DD`.
The gift page lists the dates; product pages, `/your-sky` and
`/products/art-tough-phone-case` show one line
(`app/components/ChristmasOrderBy.tsx`; the last two pass line, region and
today from their own loaders). Changing a window here moves the
dates. Re-read Printful's and Prodigi's pages each year: Prodigi's 2026 page
was still incomplete on 12 Nov (no Standard date for fine-art prints).
Test: `scripts/christmasDelivery.node-test.mjs`.

## 2026-11-14 - Euro-area destinations on feed landings

[PR #200](https://github.com/Tassos801/Clara-Mendes/pull/200) lets a known
euro-area visitor keep their own country when the URL pins a euro-area
market. The visitor country comes from the saved choice or Oxygen
geolocation. A valid pin applies when either country is outside the euro
area or the visitor country is unknown. The EUR feed keeps `?country=CY`.
The USD feed keeps `?country=US`. The resolver is in
[`app/lib/markets.ts`](../../../app/lib/markets.ts).

## 2026-11-23 - Paid-order webhook: test orders and unsent orders

The route [`app/routes/webhooks.orders-paid.tsx`](../../../app/routes/webhooks.orders-paid.tsx)
only checks that a delivery is Shopify's (method, HMAC, topic, JSON).
`handlePaidOrder` in
[`app/lib/sky/paidOrder.server.ts`](../../../app/lib/sky/paidOrder.server.ts)
decides, logs and answers, in this order:

1. No personalised or phone case line (`orderHasProdigiApiLines`): 200, no
   log line, no configuration read.
2. Shopify test order (`test: true` in the payload) while the environment
   points at the live Prodigi API (`isTestOrderForLiveLab`): 200, one
   "is a Shopify test order" line, nothing sent. A test order still goes to
   the Prodigi sandbox, which prints nothing; an environment that names no
   `PRODIGI_API_BASE` is the sandbox.
3. `SKY_SIGNING_SECRET` or `PRODIGI_API_KEY` missing: 500 and the line.
4. The order cannot be built, or Prodigi rejects it (400, 409, 422): 200 and
   the line. A retry would fail the same way.
5. Any other failure (401/403, rate limit, network, timeout, 5xx, an
   unforeseen error): 502 and the line. Shopify retries.

"The line" is `orders/paid NEEDS ATTENTION order <id> (<name>): …`, with the
order id and name only. Shopify sends no attempt number
(`X-Shopify-Triggered-At` is the only hint, logged as "attempt N min after
the event"), so the line is written on every attempt that leaves a paid
order unsent, not only on the last one. Read it like this: a later
`orders/paid: <name> → Prodigi …` line for the same order means a retry
delivered it; no such line means the order needs
`scripts/sky-replay-order.mjs`. The replay script applies the same
test-order rule.

Shopify's documented policy (read 2026-11-23): a delivery fails after 5
seconds, is retried 8 times over the next 4 hours, and a subscription made
through the Admin API is deleted after 8 consecutive failures. The docs do not
say whether a subscription made in admin → Settings → Notifications (how the
live one was made, see [`docs/your-sky-release.md`](../../your-sky-release.md))
is deleted the same way.

Test: `scripts/paidOrderWebhook.node-test.mjs`. Not covered by a real
delivery: nobody placed a test order or forced an outage against the live
endpoint.

## 2026-12-08 - Jigsaw puzzles: Cloudprinter API from the paid-order webhook

Built on branch `claude/jigsaw-puzzles-cloudprinter`; nothing is live.
Puzzles (1000 pieces, 68 × 48 cm, printed cardboard box) are printed by
Cloudprinter, which routes each order to a printer of its choice in the
EU. Orders reach it through the same `orders/paid` webhook as the Prodigi
API lines, not through Cloudprinter's Shopify app. **No sample order is
made: the first paid order is the first print**, so every unconfirmed
step fails closed.

**Routing.** A line is a puzzle when its SKU ends in `-PUZZLE<pieces>`
(`/-PUZZLE\d+$/`). The order builder then finds the variant with that
exact SKU in the catalogue (`data/art-product-catalog.json`, family
`puzzle`, `puzzleVariantForSku` in
[`app/lib/puzzle/printFiles.ts`](../../../app/lib/puzzle/printFiles.ts)).
A puzzle SKU the catalogue does not know is refused loudly.
`handlePaidOrder` in
[`app/lib/sky/paidOrder.server.ts`](../../../app/lib/sky/paidOrder.server.ts)
runs the Prodigi part and the puzzle part
([`app/lib/puzzle/paidOrder.server.ts`](../../../app/lib/puzzle/paidOrder.server.ts))
in parallel and answers once:

- no puzzle line (or a test order): exactly the Prodigi part's answer;
- puzzle lines only: the puzzle part's answer;
- both (a mixed cart): the higher status wins, bodies joined with `; `.
  A 5xx from either part makes Shopify retry the whole order; both parts
  are idempotent, so the part that succeeded does not repeat (Prodigi
  answers `AlreadyExists`).

The puzzle part never throws: an unforeseen error becomes a NEEDS
ATTENTION line and 200, so it can never cost the Prodigi part its answer.
Printful and Prodigi app lines are never touched by either part.

**One source of truth.** The catalogue variant holds everything the
order line needs: `providerSku` (`puzzle_680x480_mm_1000_pieces`),
`providerAttributes.box` (`puzzle_box_printed_373x273x56_mm`) and
`.material` (`puzzle_cardboard`), sent on every item as
`options: [{type, count: "1"}]`, and the mapping: `cloudprinterProduct`,
`printFile` `{path, md5}` and `boxFile` (`{path, md5, orderBlock}`;
`"none-needed"` only for a box that is not printed).
`cloudprinterMappingIssues`
([`app/lib/puzzle/cloudprinterMapping.ts`](../../../app/lib/puzzle/cloudprinterMapping.ts))
checks exactly these fields: verified, product reference matches, both
options present, file path present (https URL or a path under
`CLOUDPRINTER_FILES_BASE`), md5 32 lower-case hex, box decision recorded,
a box file for a printed box (`cloudprinterBoxNeedsFile`) that is a
template with a sound order block (`boxOrderBlockIssues`; see "The order's
box file" below), and, for a box
file, `CLOUDPRINTER_BOX_FILE_TYPE` set. The release gate
(`variantMappingCurrent`) and the order builder both use it, so "released"
can never be true while a paid order would be refused.
`CLOUDPRINTER_BOX_FILE_TYPE` is `box`: on 8 Dec 2026 `orders/add` refused
the puzzle with only its product file ("Required: product and box") and
accepted it with a second file of type `box`. The mapping is written by
`npm run product -- mapped <collection> --family puzzle --cloudprinter <file> --print-dir <dir>`
(dry; `--apply` writes the catalogue), never by hand. `--print-dir` holds a
local copy of every print PDF (`<dir>/<basename of printFile.path>`); the
step opens each one, requires one page with exactly one image stored as a
JPEG (`/DCTDecode`), and compares that image's decoded pixels with the
product's prepared file (same size, identical pixels; never file bytes, as
the prepared file carries an ICC marker the PDF's JPEG does not). It
computes the PDF's md5 itself and records that one (a different md5 in the
mapping file is refused). A box file's local copy
(`<dir>/<basename of boxFile.path>`) must be one page of the box option's
sheet (`CLOUDPRINTER_BOX_SHEETS_MM`: 521 × 421 mm for the printed box) and
hold the order block; its md5 is computed and recorded the same way, and
the order block's record is read from it (`readBoxOrderTemplate`), never
from the mapping file. That check stops a wrong file;
it does not judge the artwork. A product that fails any check is refused with a
one-line reason and nothing is recorded; without `--print-dir` a
Cloudprinter mapping is refused. So `verified: true` means "this PDF was
compared with the file `assetSha256` names". The item title is
the product title and option ("Irises Jigsaw Puzzle, 1000 pieces"); the
count is the line's `current_quantity` when the payload has it (a line
edited down to 0 is not printed), else `quantity`.

**Puzzle part, in order.**

1. No puzzle line: no answer of its own.
2. Shopify test order (`test: true`): never sent, whatever the key. One
   line, `orders/paid: order <id> (<name>) is a Shopify test order, puzzle
   line not sent`, and the order is answered as if it had no puzzle part.
3. No `CLOUDPRINTER_API_KEY`: 200, NEEDS ATTENTION ("place the order by
   hand"), nothing sent.
4. The order cannot be built: 200 and NEEDS ATTENTION. Causes: SKU not in
   the catalogue, mapping incomplete (the reason lists each missing
   field), a relative path without `CLOUDPRINTER_FILES_BASE`, no address
   or name, no phone (`CLOUDPRINTER_FALLBACK_PHONE` covers orders
   without one), or a destination outside the 27 countries of
   `PUZZLE_SHIPPING_FEES` ("Destination US is not a country the puzzle is
   sold to."; the shipping profile is the usual guard, but a draft order
   made in the admin or an order edit bypasses it).
5. `orders/info` with reference `shopify-<order id>`:
   - 204, 404 or 410: no such order yet, go on;
   - 200 with a body that is not this order (not a plain object whose
     `reference` is `shopify-<order id>` and that has a `state` or
     `state_code`; `cloudprinterOrderInfoRecognised`): 200 and NEEDS
     ATTENTION "answered a body this code does not recognise" (field names
     only), nothing sent; check the dashboard, then place it by hand;
   - found, live state: 200 "already placed", nothing sent;
   - found, state cancelled, failed or sandbox (state 500 or 501, or a
     state code naming cancel/fail/error/reject/sandbox): 200 and NEEDS
     ATTENTION ("will not be printed; place it by hand"), nothing sent;
   - 401/403: 200, NEEDS ATTENTION "Cloudprinter refused the API key";
   - another 4xx: 200, NEEDS ATTENTION "the order lookup … failed";
   - 429, 5xx, network error, timeout: 502, Shopify retries.
6. `orders/add`: 201 → "→ Cloudprinter placed". 401/403 → 200, NEEDS
   ATTENTION, key refused (no retry can cure it, and a webhook that fails
   for good would take Prodigi lines with it). Any other 4xx: the order is
   looked up once more (same deadline), because a refused add may be a
   duplicate reference (two deliveries raced, or the first lookup lagged).
   Found and live → 200 "already placed" ("found after a rejected add");
   found but dead → the dead-state NEEDS ATTENTION; not found, not
   recognised or the lookup failed → 200, NEEDS ATTENTION "Cloudprinter
   rejected order shopify-<id>: …; check the dashboard for shopify-<id>
   before placing it by hand" (only status and field names are logged,
   never values). 429, 5xx, network error, the shared 4 s deadline → 502;
   Shopify retries.

The puzzle NEEDS ATTENTION lines read
`orders/paid NEEDS ATTENTION order <id> (<name>): Cloudprinter puzzle: …`.
`scripts/sky-replay-order.mjs` does not replay them. **Before placing any
puzzle order by hand, search the Cloudprinter dashboard for the reference
`shopify-<order id>`**: if it is there (and not cancelled), it is placed
already, and a second one would print the puzzle twice. Only if it is not
there, place it by hand with that reference.

**Shipping level.** Every item ships `cp_ground` (tracked,
`PUZZLE_SHIPPING_LEVEL`). Cloudprinter serves a level it lacks for a
country with the next higher one (`cp_saver`, `cp_fast`), even when that
costs more, so an order to such a country can be charged above the fee
table; the quotes show which countries lack ground.

**First end-to-end check (instead of Shopify test orders).**

1. In the Cloudprinter dashboard, set the key's "CloudCore API Interface"
   to **Sandbox**. Sandbox or live is the key's mode, not a URL.
2. Put that key (and `CLOUDPRINTER_FILES_BASE`) in
   `.env.cloudprinter.local` (git-ignored) on the operator's PC. For the
   key that file always wins: a `CLOUDPRINTER_API_KEY` in the shell is
   never used, and one that differs from the file's stops `--run` before
   any request (the message names the two sources, never the values).
3. `node scripts/cloudprinter-sandbox-order.mjs [--sku CM-MM-01-PUZZLE1000] [--mapping <file> --print-dir <dir>] [--box-origin <https origin>]`
   prints, loudly, that the interface must be Sandbox, and the order it
   would send (key and file-URL access keys redacted). It builds the order
   with the webhook's own `buildCloudprinterOrderFromShopify` from a
   fixture order (made-up recipient, reference `sandbox-<time>`, which is
   also the barcode of its box file);
   `--mapping` lays a mapping file over the catalogue in memory only, and
   `--print-dir` holds the local copy of its box template, from which the
   order block is read.
4. Add `--run`: it first fetches the order's box file from the storefront
   (`/api/puzzle-box/…`, served from the mapping DEPLOYED there; another
   deployment with `--box-origin`) and sends nothing unless its md5 is
   the order line's. Then it posts `orders/add` and reads the order back with
   `orders/info` every 10 seconds, for up to 3 minutes, until its state is
   501 (the sandbox state; a new sandbox order starts in state 5). If it
   never gets there, or no state can be read, a loud warning says that
   this was NOT a sandbox order, that it will be printed, shipped and
   charged, and that it must be cancelled in the dashboard now; the script
   then exits with code 3. A refused add prints Cloudprinter's own error
   text (the order is a fixture, so it holds no buyer's data; the webhook
   never logs an error body). Check the order in the dashboard, then
   record the statuses and states seen here.
5. Switch the interface to Live (a live key), put it in Oxygen.

**First run, 8 Dec 2026** (the account's one interface, mode Sandbox;
Irises, to a made-up address in Germany):

- `prices/lookup` (read-only) answered 200 for the product reference with
  both options sent as `{type, count: "1"}`.
- `orders/add` with the product file only: **400**, body
  `{"error": {"type": "item_files_missing", "info": "The files for item
  'line-1' are incorrect. Required: product and box. Provided: product.",
  "errors": [...]}}`. So the printed box needs its own file, of type `box`.
- `orders/add` with a second file of type `box`: **201**
  `{"order": "<reference>"}`.
- `orders/info` for that order: 200. `state` is a number, not a string: 5
  (`order_state_verify`) at once, then 6, 8, 9, 10, 30, 32
  (`order_state_rendered`), 37, 38, 33 and 501
  (`order_state_sandbox_done`) about 40 seconds after the add. The body
  also holds `is_cancelable`, `status_logs`, and per item a numeric
  `state` with `state_code` (1 `item_state_new`, 25 `item_state_verified`,
  75 `item_state_production_shipped`), the option names, both files,
  `shipping_level_reference` `cp_ground`, the carrier's name in
  `shipping_option` and, at the end, a `tracking` string.
- `orders/info` for an unknown reference: **410**, empty body.
- The box file of that run was a stand-in (the puzzle's own PDF, the wrong
  size) and still passed. **The sandbox does not prove a box file is
  right**; the `mapped` step's page check and the owner's eye do.
- This run used a scratch copy of the script's order. The script itself
  then showed two faults, both fixed the same day: it took the first
  read-back (state 5) for "not a sandbox order", and it hid the text of a
  refused add.

**Second run, 8 Dec 2026** (same interface, the list showing mode
Sandbox just before): `scripts/cloudprinter-sandbox-order.mjs --run`
itself, with the real mapping of Irises (its hosted print PDF as
`product`, its hosted box sheet as `box`, each with its md5). `orders/add`
answered 201. The script's reads, 10 seconds apart: state 1
(`order_state_new`), 5 (`order_state_verify`), 32
(`order_state_rendered`), 501 (`order_state_sandbox_done`); exit 0. So a
new order can also be read in state 1, before 5. As the first run showed,
the sandbox does not prove the files are right.

**Third run, 9 Dec 2026** (after the box route was deployed; the
dashboard's API interfaces list showed the one interface in mode Sandbox
just before): the script itself, Irises, with the catalogue's own
mapping. It first fetched the order's box file from the live storefront
(`/api/puzzle-box/CM-MM-01-PUZZLE1000/sandbox-<time>.pdf`): md5 equal to
the order line's. `orders/add` answered with the reference. Reads: state
1 (`order_state_new`) twice, 32 (`order_state_rendered`), 38
(`order_state_orderfile_created`), 501 (`order_state_sandbox_done`);
exit 0. The dashboard's order page lists both files as Verified with the
md5 the order sent: `product` 19.1 MB, `box` 7.9 MB. So Cloudprinter
fetched the order's own box file from the storefront and its md5 check
passed. Before the run, the same read-only check passed for all five
SKUs: the live route's PDF has the md5 the order line carries.

**Not yet seen from the API:**

- The state and `state_code` of a cancelled or failed order (cancelled is
  documented as 500; the code treats `state_code` strings containing
  cancel/fail/error/reject as dead, which is a guess).
- The answer to a duplicate reference (409 guessed).
- A refused key: 401 was seen on `prices/lookup` without a key (8 Dec);
  403 is assumed to mean the same.
- A Live order: every call above was on the Sandbox interface.
- A Live order with a box template. A sandbox order has fetched an
  order's box file from the storefront (third run, 9 Dec 2026); no Live
  order has, and no printed box has been seen.

**Cloudprinter's written answers (support, 8 Dec 2026).** Asked through
the dashboard's support form the same day.

- The box has its own PDF, API file type `box`; use the box PDF of the
  product's template package; export PDF/X-4.
- Cloudprinter adds no markings to the box. Our box artwork must carry
  the full postal address of the legal company that markets or
  distributes the puzzle (not a PO box) and a barcode of the unique client
  order reference sent with the API order, made before the order is
  submitted.
- Production is routed per order (dynamic routing). A fixed country needs
  an Enterprise routing assessment. So the store states no fixed country
  of printing (the copy says "Printed in: The EU").
- The board is 1.9 mm with one printable side. The colour of its back is
  not specified and may vary: show and promise no back colour.
- It recommends one paid Live sample before launch. The owner decided
  against it on 9 Dec 2026 ("No sample"); none is ordered.

**The order's box file.** Because the barcode is of the order reference,
every order has its own box file. The hosted box sheet is a template
(`<slug>-puzzle-1000-box-template.pdf`): the artwork and the fixed lines
(marketer's name and address, contact, "not a toy", article number) are in
its image, and its LAST object is the order block: a content stream of a
fixed length (4096 bytes) holding only the marker line
`% CM-ORDER-BLOCK 1 zone=<x>,<y>,<w>,<h> length=<bytes>` and spaces. An
order's file is the template with exactly those bytes replaced by the
barcode of the reference (Code 128 set B, vector rectangles, 100% black
in DeviceCMYK, module 0.25 to 0.33 mm, 10 modules of quiet zone each
side, centred in the zone), padded with spaces to the same length. No
other byte changes, so no offset in the PDF moves and the file is a plain
one-revision PDF. At most 31 characters fit the 100 mm zone; a reference
is letters, digits and hyphens only. No digits are printed under the bars
(that would need an embedded font).
[`app/lib/puzzle/boxOrderFile.ts`](../../../app/lib/puzzle/boxOrderFile.ts)
holds all of it (no imports, runs on Oxygen and in Node):
`readBoxOrderTemplate` (the `mapped` step) makes the record the catalogue
keeps as `boxFile.orderBlock`: `offset`, `length`, `zone`, the md5 state
of the bytes before the block (`md5State`, `md5Pending`) and the bytes
after it (`tail`, base64). From that record alone `boxOrderFileMd5` gives
the md5 of any order's file, so the webhook (4 seconds for Cloudprinter)
downloads nothing: the order line is
`{type: "box", url: https://shopclaramendes.com/api/puzzle-box/<SKU>/<reference>.pdf, md5sum}`.
The route
([`app/routes/api.puzzle-box.$sku.$file.tsx`](../../../app/routes/api.puzzle-box.$sku.$file.tsx),
logic in
[`app/lib/puzzle/boxOrderRoute.server.ts`](../../../app/lib/puzzle/boxOrderRoute.server.ts))
answers Cloudprinter's fetch: 404 for an address it does not know (not a
mapped puzzle SKU, a reference that cannot be a barcode, a mapping
without an order block), nothing fetched; else it fetches the hosted
template, makes the file and compares its md5 with the one the order
line carries. 503 with `Retry-After` when the template cannot be
fetched; 502 and a `puzzle-box NEEDS ATTENTION` line when the hosted
file is not the mapped one (never a wrong sheet). The route is not
signed: the answer holds nothing private, and one secret less can be
wrong on the day of the first order. It reads the DEPLOYED catalogue, so
a mapping must be merged and deployed before its orders can be sent.
`node scripts/puzzle-box-order-file.mjs <template.pdf> <reference> [<out.pdf>]`
makes one order's file from a local template (for checks and for an order
placed by hand).

**State, 9 Dec 2026.** Templates for the six works were built outside the
repo (each checked: PDF syntax, the page renders as its sheet, a sample
order differs from the template only inside the zone, and a barcode
reader reads the reference back from the rendered sample). The owner
approved the five Museum Masterpieces templates with the name and address
on them; they are on Shopify Files as
`<slug>-puzzle-1000-box-template.pdf` (each fetched back, md5 equal) and
mapped (`boxFile` with its `orderBlock`). The Great Wave's template is
not approved, hosted or mapped. Checked on the operator's PC, in workerd,
with the recorded catalogue and the hosted templates: for each of the
five SKUs the route's answer for the address in the order line has
exactly the md5 the order line carries. Until this mapping is deployed,
the live storefront answers 404 for an order's box file.

**The box sheet.** Cloudprinter's template package for the product (8 Dec
2026) holds a box template beside the product template: one sheet of
521 × 421 mm (lid 373 × 273, four sides of 56, folded edges of 15, 3 mm
bleed on every side, corners die-cut). The product template's page is
690 × 490 mm, as our print files.

**Client.** [`app/lib/cloudprinter.server.ts`](../../../app/lib/cloudprinter.server.ts):
CloudCore API v1.0, base `https://api.cloudprinter.com/cloudcore/1.0`, every
call a JSON POST with the key in the body (`apikey`), so request bodies
must never be logged. Calls: `quote`, `priceLookup`, `orderInfo`,
`addOrder`.

**Puzzle print files.** The PDFs (PDF/X-4, one sRGB JPEG, 14.2 to 20.0 MB
each) are not in the repo or `public/`: the repo is public and Oxygen ships
`public/` with every deploy. Their output intent is FOGRA39 (registry
`http://www.color.org`), the embedded profile "ISO Coated v2 (ECI)"
(`ISOcoated_v2_eci.icc`, eci.org package ECI_Offset_2009), which is what
Cloudprinter's dashboard asks for as "Coated FOGRA39". How Cloudprinter's
RIP uses the output intent is not confirmed, and no PDF/X tool has
validated the files. Sizes in bytes (8 Dec 2026): Irises 20,024,900, Roses
in a Vase 19,955,390, Wheatstacks 19,750,170, Strawberry Thief 19,734,959,
The Night Café 19,380,541, The Great Wave 14,225,387. **Hosted since
8 Dec 2026** on Shopify admin Files (generic files up to "20 MB"; it took
Irises at 20,024,900 bytes): the five approved works, uploaded by the
owner by hand, because the Admin API access has no file permission
(`write_files`). Their addresses are
`https://cdn.shopify.com/s/files/1/1027/6533/0766/files/<slug>-puzzle-1000.pdf`;
each was fetched back and its md5 equals the local file's. The five
works' box sheets of 8 Dec (6.4 to 8.2 MB each, no address and no
barcode: not to be sent) are beside them since the same
day, as `<slug>-puzzle-1000-box.pdf`, uploaded through the admin after
the owner approved them, and fetched back the same way (md5 equal). The
five box templates (6.4 to 8.3 MB each) are beside them since 9 Dec 2026,
as `<slug>-puzzle-1000-box-template.pdf`, uploaded through the admin and
fetched back the same way (md5 equal). The
Great Wave's files are not hosted. Print files go to file
storage the owner controls, reachable by HTTPS; Cloudprinter downloads them
after accepting the order and checks the MD5. A mapping's path is either a
full https URL or a path joined to `CLOUDPRINTER_FILES_BASE` (which may
carry an access key in its query, as Cloudprinter recommends; it stays in
Oxygen). Cloudprinter downloads from 52.214.176.230, 46.51.157.175 and
54.216.74.45. A changed file needs a new `mapped` run with its local copy
in `--print-dir` (the step computes the new md5).

**Environment** (Oxygen, production): `CLOUDPRINTER_API_KEY` (the Live
key), `CLOUDPRINTER_FILES_BASE`, `CLOUDPRINTER_FALLBACK_PHONE`. There is no
sandbox switch in the webhook. Types in `env.d.ts`; table in
[`docs/your-sky-release.md`](../../your-sky-release.md). Set by the owner
on 9 Dec 2026, Production only (Preview has neither, so a preview build
cannot place an order): the key, marked secret, from a second API
interface in mode Live, and the fallback phone; Oxygen redeployed
Production after each save. `CLOUDPRINTER_FILES_BASE` is not set: every
mapped path is a full URL. The account's first interface stays in mode
Sandbox, and its key is the one in `.env.cloudprinter.local`, so the
sandbox script cannot place a Live order with it.

**Not built.** Tracking: Cloudprinter sends `ItemShipped` (tracking code
and URL) to one CloudSignal webhook endpoint, but no endpoint exists yet;
mark puzzle lines fulfilled by hand from the dashboard or `orders/info`.
Cancel and reorder are dashboard tasks.

**Quotes.** `node scripts/cloudprinter-quotes.mjs` prints the read-only
`prices/lookup` request for one puzzle (with both options) to each EU-27
country; `--run` sends them when `CLOUDPRINTER_API_KEY` is set
(`.env.cloudprinter.local` or the environment). Its output is the owner's
prices: keep it out of the repo.

**Release gates.** `docs/add-products-runbook.md` (puzzle bullet).

Test: `scripts/cloudprinterPuzzle.node-test.mjs` (the six real SKUs refused
as shipped and complete once mapped, the box decision, the gate equals the
webhook, the 27-country fee gate, payloads, test orders, the status table,
idempotency and dead states, unrecognised lookup bodies, the second lookup
after a rejected add, non-EU destinations, mixed carts, the
unexpected-error guard, the deadline, the dry quotes and sandbox scripts,
the sandbox script's key and state decisions).
`scripts/puzzleBoxOrderFile.node-test.mjs` covers the order's box file
(Code 128 values and bars, md5 against Node's, reading a template, the
order file byte for byte, refused references and sheets, the route's
answers). `scripts/artPuzzles.node-test.mjs`
covers the print PDF and box template checks of `mapped`. Not tested against
Cloudprinter: no key exists on this PC.

## 2026-12-18 - A change to a paid order does not reach the lab

**The rule.** After any change to a paid order in Shopify, make the same
change at the print partner by hand, the same day. This holds for an added
item, a removed item, another quantity, a cancellation, a refund and a
corrected address.

**Why.** The shop subscribes to one Shopify topic, `orders/paid`. No code
hears an order edit, a cancellation or an address change. Both labs keep an
order as it was first sent:

- Prodigi (star maps, phone cases): the idempotency key is
  `shopify:<order id>`. Prodigi's v4 docs (read 2026-12-18): outcome
  `alreadyExists`, "The new order has not been created, and we have returned
  the existing order."
- Cloudprinter (puzzles): the reference is `shopify-<order id>`; the
  webhook looks it up first and places nothing twice.

**What each lab lets you change.** Prodigi, before the order is in
fulfilment only: cancel, change the recipient, change the shipping method
(dashboard, or `/v4.0/orders/<id>/actions`). An item cannot be added to a
sent order in v4: place the new item as its own Prodigi order. Prodigi's
dashboard has an "order edit window" that pauses every order before
production; the owner set it to 24 hours in July 2026 (not read back since).
Cloudprinter: cancel and reorder in its dashboard.

**The warning line.** When Shopify delivers `orders/paid` again and the lab
already holds the order, the webhook compares the order as it is now with
the lab's copy (`app/lib/sentOrderChanges.ts`): our line references
(`line:<id>` at Prodigi, `line-<id>` at Cloudprinter) with their counts,
and at Prodigi the recipient's name and address. A difference writes

`orders/paid NEEDS ATTENTION order <id> (<name>): the order changed in
Shopify after it went to Prodigi as <ord id> (stage <stage>), and Prodigi
keeps its first version: line 2 is not in the lab's order; the recipient
differs from the lab's order (street). Nothing was sent again: …`

and answers 200 "Needs attention". Line ids and field names only, never an
address. A plain retry (same lines, same recipient) stays the ordinary
"AlreadyExists" / "already has" line. A part the lab's answer does not carry
is not compared. Nothing is sent or changed at the lab by code.

**Limits.** The line is a backstop, not the rule:

- It is written only if Shopify sends `orders/paid` again. Shopify's docs do
  not say that it does after an edit balance is paid. A removal, a refund, a
  cancellation or an address change alone sends no `orders/paid`.
- It is a log line in Oxygen. Nobody is alerted.
- The shape of Prodigi's "already exists" answer is taken from its docs, not
  from a live call.
- The Prodigi and Printful Shopify apps send every other product. How they
  treat an edit was not checked; Shopify's help says "some apps might not
  recognize order edits".

**Lines removed before the first delivery.** Shopify keeps a line that an
order edit removed in `line_items`, with its first `quantity` and
`current_quantity: 0` ("The line item's quantity, minus the removed
quantity."). The Prodigi builder now leaves such a line out and makes
`current_quantity` copies when the payload has the field
(`copiesToMake` in `app/lib/sky/fulfilment.ts`), as the puzzle builder
already did. Before, an order edited while unpaid and paid afterwards sent
the removed item to the lab.
`scripts/sky-replay-order.mjs` reads `quantity` only (it asks the Admin API,
not a webhook payload): before a replay of an edited order, check its
lines by hand.

Tests: `scripts/sentOrderChanges.node-test.mjs`,
`scripts/paidOrderWebhook.node-test.mjs`,
`scripts/cloudprinterPuzzle.node-test.mjs`.
