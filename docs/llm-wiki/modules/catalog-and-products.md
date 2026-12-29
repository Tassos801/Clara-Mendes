# Catalog And Products

## Pastel Forms Launch (2026-10-02)

Four pastel plant-pot products are Active at EUR 29.99, with untracked
made-to-order inventory, true approvals and publication to both Clara Mendes
Headless channels. Each exact Prodigi mapping was saved and reloaded as
automatic `PLANT-POT`, Excellent image quality, Standard shipping and the
matching production JPEG. The four release flags and Plant Pots type expose
the PDPs; `/pastel-forms` uses channel-visible localized prices and matching
links, failing closed for missing or unreleased products.

The pot-only EU-27 profile charges EUR 6.99. All 108 four-design/country
Storefront cart checks passed. Supplier quotes were EUR 19.60-19.61 per pot
including UK untracked shipping, but excluding possible recipient import
charges. The owner explicitly approved these costs and a first-paid-order
physical quality review instead of a sample. Neither a physical sample nor
a completed paid-order fulfillment is verified. See
[Pastel Forms Plant Pots](../../pastel-plant-pots.md).

## 2026-09-30 - Art Tough Phone Case Draft

The owner requested all 24 released artworks on an everyday accessory for
popular phones. Shopify product `16107883462990`, handle
`art-tough-phone-case`, is DRAFT with 24 Artwork values, 40 Phone Model values
and 960 variants at provisional EUR 39.99. Its 24 source artwork media are
READY, `publishedAt` is null, and both custom approval metafields are false.
No publication mutation was made; the installed app lacks `read_publications`
for an independent all-channel audit. The production PDP returned 404.

Forty official Prodigi templates were checked, but only two exact matte provider
SKUs have public confirmation. Every variant still needs account mapping,
production crop/file review, finished-case imagery and delivered-cost evidence.
The current PDP's 100-variant/10-image query and existing snap-case handling
need work before this product can release. The old snap-case Draft and source
prints remain separate.

Source: [Art Tough Phone Case runbook](../../art-tough-phone-case.md),
`data/art-tough-phone-case.json`, `scripts/stage-art-tough-phone-case.mjs`.

## Current Picture

The 49 legacy products were moved to Draft on 2026-07-23. The replacement is an
owned fifteen-product wall-art collection. All fifteen Shopify records are
Active, available for sale, visible through the configured production
Storefront API, and mapped to Prodigi. Activation did not resolve the failed
Standard-shipping cost gate, missing Prodigi billing, or missing physical
samples.

The storefront no longer uses an email-only early-access CTA. All 15 previews
now resolve to the Active products and the existing product, cart, and checkout
path. A Draft or unpublished handle would remain a non-interactive preview.

## Original Art Replacement

| Capsule         | Product handles                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------- |
| Quiet Form      | `quiet-form-i-art-print`, `quiet-form-ii-art-print`, `quiet-form-iii-art-print`                |
| Patina Blue     | `patina-blue-i-art-print`, `patina-blue-ii-art-print`, `patina-blue-iii-art-print`             |
| Neo Deco        | `neo-deco-i-art-print`, `neo-deco-ii-art-print`, `neo-deco-iii-art-print`                      |
| Midnight Garden | `midnight-garden-i-art-print`, `midnight-garden-ii-art-print`, `midnight-garden-iii-art-print` |
| Sunlit Mosaic   | `sunlit-mosaic-i-art-print`, `sunlit-mosaic-ii-art-print`, `sunlit-mosaic-iii-art-print`       |

Each live product has an 8 × 10 inch variant at EUR 29.99, a 16 × 20 variant at
EUR 39.99, and a 20 × 24 variant at EUR 49.99. The 20 × 24 size was activated
2026-08-10 after all 15 `GLOBAL-FAP-20X24` Prodigi mappings were individually
confirmed. Source metadata is in
`data/original-art-catalog.json`; the mutating
`scripts/sync-original-art-catalog.mjs` remains a Draft staging command and must
not be run as a way to preserve the current Active state.

Each live print has the flat artwork plus three generated room
views for each of the three live sizes: one clean warm-neutral sofa scene and
two sage-wall scenes, for ten READY images per product. Sofa images use the
same artwork at relative widths of 1:2:2.5 for 8 × 10, 16 × 20, and 20 × 24.
All scenes are composited by `scripts/generate-room-mockups.mjs` and
`scripts/generate-sofa-mockups.mjs` from owned backdrops into
`public/images/product-art-mockups/` (scene geometry in
`scripts/lib/room-mockup-scenes.mjs`, layout-tested by
`scripts/roomMockups.node-test.mjs` and `scripts/sofaMockups.node-test.mjs`).
`scripts/sync-room-mockups.mjs`
(`catalog:art:mockups:sync`) appends them to the ACTIVE products via
`productCreateMedia` only — it is the safe apply path for live products,
idempotent by alt text; future media syncs plan all six sage-wall mockups.
`scripts/sync-sofa-mockups.mjs` has a read-only live preflight, verifies source
identity and READY state, requires the exact three-size variant set, and rejects
crossed or extra variant associations. It uploads and verifies new sofa media,
associates exactly one matching sofa image to each Size variant, and verifies
the replacement state before removing a legacy overlay. Product cards keep the
flat featured image, while the PDP leads with the selected variant's sofa scene
and filters the rest of the gallery to that size. The production catalog audit
also validates each exact size-to-sofa media association.

The 2026-08-11 production migration verified all 15 Active products with ten
READY media each and one exact sofa association for every live Size variant.
All 15 legacy text-overlay sofa media records were removed only after each
replacement state passed readback. The 45 clean sofa assets and the selected
variant gallery behavior are live on Oxygen.
The 20 × 24 production and mockup assets use the same centred 5:6 full-bleed
crop and a context width ratio of `0.48`, exactly 2.5 times the 8 × 10 width.

`data/art-product-extensions.json` and
`scripts/prepare-art-product-extensions.py` define twelve additional product
families and generate local Prodigi production candidates plus committed review
previews. `scripts/sync-art-product-extensions.mjs` is dry-run by default and
creates or updates the Shopify records as **DRAFT** only after an explicit
`--apply`. SKU, shipping, margin, and physical-sample gates still apply.
All twelve records, totalling 71 variants, were created and passed live Shopify
readback on 2026-07-24; none were published.

The Classic Framed Art Print — 16 × 20 in release was reversed on 2026-08-24
after the owner clarified that the separate offer must sell the frame only,
not a print bundled with a frame. The product is Draft, unpublished from both
the `Clara Mendes` and `Clara Mendes Headless` catalogs, and its release flag is
false. Prodigi `GLOBAL-CFP-16X20` necessarily includes a fine-art print and is
therefore not a valid fulfillment mapping for the corrected offer. On
2026-09-01 the Fine Art Greeting Card and Fine Art Postcard became the first
extension families to go live (flags true, products Active, Budget letter
post, a dedicated €2.90 "Letter post" shipping profile). On 2026-09-23 the
Stretched Canvas Art family became Active and available in all five artwork
variants after Prodigi mapping, cost, and Storefront cart checks; the owner
waived physical samples. Its release flag is true. The other nine extension
flags remain false and their products are Draft. The Art for Everyday Living
manual collection now contains the canvas, greeting card, and postcard. The calendar family
was re-pointed at the 2027 edition the same day (manifest `edition` +
`previousHandles`; the live record still awaits the in-place rename script).

The replacement is a frame-only product with one `Size` option: 8 × 10 in,
16 × 20 in, and 20 × 24 in, no `Artwork` option, and copy stating that the
print is not included. Its manifest record (Natural Classic Frame), sync/audit
support, and storefront experience were built on 2026-08-24 and staged behind
the false release flag — but the build overstated its fulfilment mapping as a
dashboard-verified "GLOBAL-CFP family with blank removable insert". A
2026-08-31 audit corrected this: no such Prodigi product exists, no dashboard
verification was recorded, and the live Shopify record is still the retired
five-variant framed print with its `Prodigi Mapping Pending` tag. The real
frame-only candidate is Prodigi's Backloader frames range
(`GLOBAL-CFP-<SIZE>-BACKLOADER` — the classic frame sold without a print).
The 2026-09-01 dashboard readback verified `GLOBAL-CFP-16X20-BACKLOADER`
(€18.00 wholesale, Natural among eight order-level colours, present in the
Shopify channel SKU picker, blank face-plate image required at order time) but
found **no 8 × 10 and no 20 × 24 backloader** — the family's nearest sizes are
6 × 8/11 × 14 and 18 × 24/20 × 28. Release remains blocked on an owner
decision about the size range (change it, substitute nearest sizes, or source
those frames elsewhere) plus retail price approval; the manifest's
€32.50/€50.00/€64.29 are provisional placeholders.

On 2026-08-24, its five product previews were rebuilt from Prodigi's official
Natural classic-frame blank and the exact live artwork. The deterministic
generator preserves the art pixels, uses the true 16:20 opening, scales the
frame face to the published 20 mm width, and leaves no mat between art and
frame. `scripts/classicFrameMockups.node-test.mjs` guards those dimensions and
pixel identity. `scripts/sync-classic-frame-mockups.mjs` is the guarded live
media path: it stages local files, waits for READY, orders the accurate set
first, and assigns one exact image to each Artwork variant without changing the
product record or fulfillment mapping.

The retired complete-framed-print merchandising is gated off and is not part
of the live homepage, catalog, cross-sells, sitemap, or PDP surface. The 15
unframed products and their 8 × 10, 16 × 20, and 20 × 24 in variants remain
unchanged.

Sources: [Original Art Launch](../../original-art-launch.md),
[Art for Everyday Living](../../art-product-extensions.md).

## Catalog Filtering

`app/lib/catalogFilters.ts` uses an explicit fifteen-handle launch allowlist.
Old or supplier-imported products cannot appear in catalog, search,
recommendations, or direct product routes merely because they are active in
Shopify. Admin status is still the authoritative cross-channel control. The
intended state is now 15 Active originals, 2 Active extensions (greeting
card, postcard), 10 Draft extensions, and 49 Draft legacy products. The
filters also know retired extension handles (`isRetiredExtensionHandle`)
and derive the shop's type-filter tabs from the released families
(`releasedExtensionProductTypes`).

It defines:

- Five original-art capsule previews.
- Legacy/off-theme collection handles, including empty home-goods navigation
  left by the previous catalog.
- Off-theme product handles.
- Unfulfillable product handles.
- The fifteen approved original-art product handles plus released extensions.
- Home-goods terms.
- Off-theme vendor and product terms.
- `isStoreThemeProduct`.
- `filterDemoProducts`.
- `filterDemoCollections`.

This filtering is used by home, collection, product, and search routes.

## Storefront Product Behavior

Product cards use `ClaraProductCard` and product-card fragments to display
storefront product data consistently. On collection and capsule shopping pages,
the 15 originals also show one concise editorial story per artwork. Those
stories live beside the artwork metadata in `data/original-art-catalog.json`
and are resolved by `getProductStory`; cards outside shopping pages keep the
compact title-and-price treatment. Product pages add:

- Variant option selection.
- Size-specific living-room imagery led by the selected variant.
- Add-to-cart analytics.
- Shopify ProductView analytics.
- Ad platform product view event.
- JSON-LD product schema.
- Recently viewed persistence.
- Shop Pay button when available.
- An explicit three-size promise for unframed prints.

Sources: `app/components/ClaraProductCard.tsx`,
`app/lib/productCardFragment.ts`, `app/lib/productCopy.ts`,
`app/routes/collections.all.tsx`, `app/routes/collections.$handle.tsx`,
`app/routes/products.$handle.tsx`.

## Your Sky: the painted view

Since 2026-12-24 (owner's decision) Your Sky sells one thing: a painting of the
real sky over a place at a minute, in brushstrokes that turn around its Moon,
planets and bright stars. The buyer chooses place, date, hour and title, water
or hills, who stands there (nobody, one person, two people, a family), the way
the picture looks, and whether the constellations and the hour are shown. The
round maps (Linen, Midnight Garden, Quiet Form; four layouts) are no longer
sold. The six SKUs, prices, gift note and order route are as they were.

**The engine** is `app/lib/sky/paint/`, plain functions the browser, the print
route and Node share:

- `composition.ts` places everything on a sheet 576 pt wide; `view.ts` is the
  way it looks (`bestFacing` finds the light when the buyer hasn't chosen);
  `colour.ts` holds the hours' palettes.
- `painter.ts`, `land.ts`, `people.ts` lay some 75,000 marks through a
  two-method `Surface` (`fill`, `line`). Sky, land and figures draw from
  separate random streams, so the sky is the same whatever is under it. The
  same choices always give the same marks: the print is the picture on screen.
- `canvas.ts` (`Easel`) paints on the page over some 80 frames, at the pace the
  device keeps; `underpaint.ts` is the flat picture shown while a slider moves;
  `shrink.ts` makes small copies without grain; `pdf.server.ts` writes the
  vector print file (4–5 MB, about 0.6 s).
- `cartPicture.ts` shows the buyer's own sky beside its cart line
  (`SkyCartPicture`): the small copy the studio leaves when a painting is
  finished (`keepCartPicture`), or one painted as fast as the page allows
  (`instant` in `Easel`; the slow pace is only for a painting people watch).
  Shopify has one picture for all skies.

**The studio** (`SkyConfigurator`, `SkyPainting`, `SkyTimeSlider`,
`SkyTurnSlider`, `SkyStudio`): the picture and its two sliders stay in view on
the left; Personalise, Your picture, Size and finish, Review and buy follow on
the right. Dragging the picture sideways turns it. Add to cart waits until the
picture on the easel is the one asked for (`skyPaintingKeys`,
`getSkyPreviewStatus`). Drafts and share links are v3; a draft or link of a
round map opens as a painting of the same moment. The star catalogue loads
only when someone comes near the studio; until then the example is a file.

**Pictures**: `npm run sky:feature:images` paints every picture of the page and
the two menu tiles with the same engine (needs Google Chrome; about 15 s). Give
a changed picture a new name when its content changes on purpose. The files
named `-phone` are cuts for screens up to 720 px (`phone` in `featurePages.ts`);
the script also hangs the two prints on Our Story's wall.

**On a phone** the fields come first and the painting right under them, so that
the sky changes in sight; on a wide screen the painting stands at the left
(`grid-template-areas` in `app.css`). In the document the fields come first too.

**Old orders**: `_v=1` and `_v=2` lines and tokens still verify, go to Prodigi
and print with the round-map renderer (`scene.ts`, `layouts.ts`,
`pdf.server.ts`, the plates in `public/sky/plates/`). Keep those files.

Tests: `scripts/skyPainting.node-test.mjs`, `skyConfigurator`, `skyShare`,
`skyParams`, `skyPdf` and the other `scripts/sky*.node-test.mjs`.

### Returns on personalised products

The live refund policy lists custom or personalised orders as non-returnable,
so nothing of product type `Personalised Art` (Your Sky and the staged First
Light) quotes the 30-day `RETURN_WINDOW_DAYS`. `isPersonalisedProductType` in
`app/lib/storefrontBasics.ts` is the one check. In the purchase status row on
`/your-sky` (`SkyStudio`) and on the product page, the chip that reads "30-day
returns" for other products says "Free replacement or refund if damaged". The product page
Returns panel explains that the piece is made to order and can't be returned
unless the law requires it, and that a damaged, defective or incorrect item
reported within `DAMAGE_REPORT_WINDOW_DAYS` (7) days of delivery is replaced or
refunded. Their offers in structured data carry
`MerchantReturnNotPermitted` with no window or fees (`app/lib/seo.ts`). Every
other product keeps the 30-day copy and `MerchantReturnFiniteReturnWindow`.
Tests: `scripts/productSchema.node-test.mjs`,
`scripts/skyConfigurator.node-test.mjs`.

## Admin Cleanup Relationship

The code filters off-theme products defensively, but the Admin cleanup document
says unwanted products and collections should be cleaned at the Shopify source
so they cannot leak into search, feeds, SEO, or future storefront routes.

Source: [Shopify Admin cleanup](../operations/shopify-admin-cleanup.md).

## 2026-09-18 - Sci-fi & Cinema Drafts

Four additional print compositions are staged as Drafts: Orbital Silence,
Neon After Rain, Desert Signal, and The Fold. Each has one unframed 8 × 10
variant at EUR 29.99, one READY flat-artwork image, tracked inventory of zero,
and DENY inventory policy. Fresh Admin readback and CDN requests verified all
four; the 29 pre-existing Clara Mendes product records were unchanged.

Definitions and generation briefs are kept separately in
`data/scifi-cinema-catalog.json`; review WebP assets are under
`public/images/product-art/scifi-cinema/`. An independent release gate in
`app/lib/scifiArt.ts` gates the four handles in catalogue listing and
product sitemaps until enabled. The shop gains a Sci-fi & Cinema filter only
after a verified member releases; the five legacy capsules and the
fifteen-original Draft-reset sync remain unchanged. The local
2400 × 3000 / 300-DPI JPEG candidates are resized from 1122 × 1402 source PNGs,
so native detail remains approximately 140.2 PPI at 8 × 10 inches. New-SKU
Prodigi mappings, crop review and channel publication were open at staging. Product-page
size copy now reads the actual Shopify size options instead of promising the
legacy three-size range for every art print.

**Superseded 2026-09-18 (product pipeline):** `data/scifi-cinema-catalog.json`,
`app/lib/scifiArt.ts` and `SCIFI_ART_RELEASE_FLAGS` no longer exist. The four
prints are the first collection in `data/print-catalog.json`; see "Print
Catalog And Product Pipeline" below.

**Released 2026-09-18:** all four are mapped to Prodigi `ART-FAP-EMA-8X10`
(Standard, full bleed, automatic fulfilment), Active with untracked inventory,
published to the Clara Mendes and Clara Mendes Headless channels, and enabled
in `SCIFI_ART_RELEASE_FLAGS`; the Sci-fi & Cinema shop filter is live.
Physical print quality is unverified until the first order.

Source: [Sci-fi & Cinema prints](../../scifi-cinema-prints.md).

## Print Catalog And Product Pipeline

New print collections are data, not code. `data/print-catalog.json` holds each
collection (title, shop-filter note, SKU code, copy, sales channels, size
variants with price and Prodigi SKU) and each print (copy, `released`, Shopify
ids, verified Prodigi channel product per size). `app/lib/printCatalog.ts`
derives handles, titles, SKUs and image paths, and feeds
`computeSellableHandles`, `isUnreleasedExtensionHandle` (sitemap gate) and
`listShopCapsules` (shop filter, members = released prints only). Collections
without a landing page link to `/collections/all?capsule=<slug>`.
`validatePrintCatalog` refuses a `released` print that lacks Shopify ids or a
verified mapping for any size; the test suite runs it on the shipped file.

`scripts/product.mjs` (`npm run product -- <step> <collection>`) runs the
launch: `status`, `prepare`, `stage`, `expand`, `handoff`, `mapped`, `rooms`, `media`,
`release`, `verify`. `rooms` generates selected room scenes and keeps a hash
manifest; `media` verifies it against current artwork and backgrounds before
uploading to a Draft or Active product, without changing its status.
Writes to Shopify need `--apply`; every step is idempotent and leaves evidence
in the launch folder. Pure logic is in `scripts/lib/product-pipeline.mjs`.
The dual gate is unchanged: `released: true` deployed AND the Shopify product
Active and published.

The fifteen launch originals, the extension families and the personalised
products are not in this file and keep their own registries and runbooks.

Source: [Adding prints runbook](../../add-products-runbook.md),
`scripts/printCatalog.node-test.mjs`, `scripts/productPipeline.node-test.mjs`.

**Prepared 2026-09-22:** Light & Silence adds five original AI-generated,
photo-inspired monochrome nature prints in the existing three sizes. The
catalog released all five in all three sizes on 2026-09-23 after Prodigi
mapping (15 variants, Excellent, automatic) and a Storefront API check. The
owner accepted the source softness and 20×24 crop
after reviewing the previews; physical print quality is still unverified.
Five artwork sources, five WebP previews, and 20 room mockups were prepared.
See [Light & Silence launch](../../light-and-silence-launch.md).

## 2026-09-22 - Staged sizes and tailored room galleries

Each released print now records `releasedSizes`, the subset of the
collection's `variants` a shopper can buy; the catalog validator requires
Shopify variant ids and verified Prodigi mappings only for those sizes, and
the shop-filter size copy is the intersection across released prints. Two
pipeline steps were added: `expand` creates missing size variants on live
products without touching existing ones, and `media` reconciles an exact
five-image gallery (flat artwork first, then four tailored room scenes from
`print.rooms`, generated by `scripts/generate-print-room-mockups.mjs`).
`release` refuses to run until every catalog size is mapped in Prodigi and the
gallery reads back complete. Sci-fi & Cinema is the first collection with
16×20 (€39.99) and 20×24 (€49.99) staged this way.

## 2026-10-03 - CJ book nook pilot

Twilight Library is the first curated supplier kit. `data/curated-products.json`
and `app/lib/curatedProducts.ts` add verified curated handles to the existing
allowlist and derive category navigation. Shopify Active/publication remains
the second gate. Release needs product, variant and delivery-profile ids, a
verified supplier connection, shipping copy and checked destinations. Unknown
supplier imports are still hidden. Kit copy and processing differ from prints;
`ProductShippingText` keeps existing printed-product and plant-pot terms.

See [CJ book nook launch](../../book-nooks-launch.md) for the exact SKU,
Shopify ids, €69 CY/DE delivery profile, IOSS configuration, margin assumptions
and first-order payment checks. A supplier payment and physical sample remain
unverified; automatic CJ payment was not enabled.

## 2026-10-03 - Book nook themes, page and branded images

Curated entries now carry presentation fields: `name`, `theme`, `tagline`,
`specs`, `processing`, `images` (with generation recipes) and `cutout`.
`app/lib/bookNooks.ts` holds the five themes, shelf ordering, spec rows, build
level and the delivery promise shared by every released nook. Book nooks have
a `/book-nooks` page and a homepage shelf; the product page shows the short
name, theme, a kit spec grid and other nooks as related products.

`withCuratedImages` swaps Shopify's supplier photos for the branded set on
cards, the product gallery, search, cart lines and recommendations; Shopify
media itself is unchanged. See [Book nook catalogue](../../book-nooks-catalog.md)
for the image pipeline and the add-a-kit steps.

## 2026-10-04 - Ten book nooks

Ten released nooks across four themes (Libraries & Studies 1, Streets &
Shops 3, Magic & Myth 3, Gardens & Seasons 3); registry order is the shelf
number. Pieces, build time and age are optional specs; size and lighting are
required, and `bookNookFactLine` falls back to the size. Studio image recipes
accept a `crop` rectangle in place of an outline, and grid tiles may be
`{source, crop}` from another supplier photo. CJ listing pitfalls (all
channels on list, Cyprus lane, one listing per CJ product) are recorded in
the [CJ book nook launch](../../book-nooks-launch.md#listing-a-kit-through-cj).

## 2026-10-04 - Twilight Library image refinement

The local gallery begins with four generated settings containing the original
photographed Twilight Library kit: linen studio, reading shelf, sage corner
and evening desk. Only backgrounds are generated. The existing image pipeline
supports a studio `background` and pixel placement, uniformly resizes the
supplier object without colour changes or reconstructed details, and verifies
every fully opaque product pixel after lossless WebP encoding. The supplier
angle, front, detail and parts views remain in the gallery. Original files,
source hashes and generation prompts are retained. These are styled composites,
not sample photographs. See [Book nook catalogue](../../book-nooks-catalog.md)
for regeneration and provenance. Shopify media and deployment are separate.

## 2026-10-04 - Twilight Library social campaign

Four organic photo posts using the refined Twilight Library scenes were
scheduled through Meta Business Suite to Facebook Clara Mendes and Instagram
@shopclaramendes on 11, 17, 22 and 27 October, each at 19:30 Europe/Nicosia.
The Scheduled queue readback confirmed eight Public photo rows with the correct
dates, platform-specific captions and attached media. Each caption identifies
the DIY kit and discloses that the original kit photograph is in a generated
setting. Unrelated scheduled content was preserved and no boost was bought.
See [Book nook social campaign](../../social/book-nooks-launch-2026-10.md)
for exact captions, media exports and verification evidence.


## 2026-10-06 - Storefront copies of the scene composites

The four Twilight Library scene composites are lossless WebP (about 0.85 to
1 MB each) so every supplier product pixel is provably unchanged, and
`/public` files have no resizer: a 160 px shop card downloaded the full file.
`curatedDisplaySrc` now serves a lossy `<name>.display.webp` (quality 84,
same 1000 × 1250, 122 to 157 KB) for any image whose recipe has a generated
`background`; the lossless file stays the record. `npm run curated:images`
writes both and `--check` requires both. `scripts/bookNooks.node-test.mjs`
guards size and presence.

## 2026-10-05 - Twilight Library image application

The four brand scenes are uploaded to Shopify with generated-setting alt
text. The linen scene is assigned to the existing Twilight Library variant;
all six supplier media remain. The storefront gallery has eight images,
starting with the four scenes. Price, SKU and fulfilment fields are unchanged.
See [Book nook catalogue](../../book-nooks-catalog.md) for the current scope.

## Catalog Price Refresh (2026-10-06)

Shopify Admin readback verified all 57 products and 1,276 variants at their
previous selling price multiplied by 0.90, rounded to two decimals using
integer-cent arithmetic. This includes Draft products without publishing them.
All comparison prices are null and the store has no separate price lists.
Statuses, handles, descriptions, SKUs and variant options were preserved.
Historical launch prices elsewhere on this page are snapshots, not the current selling prices.

Product cards, variants, search, cart and structured data read Shopify prices.
The shared Your Sky headline price is EUR 35.99. Recently viewed storage uses
v4 to discard earlier price snapshots. No customer-facing promotion copy or
sale styling was added.

Sources: `app/lib/featurePages.ts`, `app/lib/recentlyViewed.ts`.

## 2026-10-08 - Quiet Current activewear released (Printful)

Four Printful all-over-print products, each in Clay / Oat and Moss / Mist,
XS–XL (40 variants): `quiet-current-high-waist-leggings`,
`quiet-current-studio-bra`, `quiet-current-high-waist-biker-shorts` and
`quiet-current-studio-tank`. The owner authorized launch on 7 October 2026,
and all four release flags are true in #114
(`app/lib/catalogFilters.ts`), which deployed successfully. The four products
and collection are now published only to `Clara Mendes`; Shop All and all
four PDPs are visible. #115's collection admission fix also deployed; the
dedicated collection returns 200 and lists all four products. Live PDP,
cart and representative checkout checks for all nine shipping zones passed
on 8 October 2026. Each PDP showed ten variant choices; four sampled variants
were exercised in the browser cart.
A true flag adds the product's type (Yoga Leggings, Sports Bra, Biker Shorts,
Studio Top) to the shop's type tabs. All four published products now appear
in Shop All and their matching types.

### Shop Product tabs (14 October 2026)

`shopProductTypes()` in `app/lib/catalogFilters.ts` builds the tabs of
`/collections/all` from the prints, released extension families and
standalone products, released museum family products
(`releasedArtProductTypes()` in `app/lib/artProductCatalog.ts`) and curated
products, ordered by `SHOP_PRODUCT_TYPE_ORDER`: Art Prints, Framed Art,
Canvas Art, Cards, Postcards, Phone Cases, Plant Pots, Book Nooks, then any
other type in release order; garment types collapse into the Clothing link.
Before this, the ten Floating World framed prints (type Framed Art) had no
tab. On desktop the tabs have the toolbar's first row to themselves; the
collection picker, filters and sort share the second (tablets too). The
picker groups Clara Mendes capsules, museum collections and the public
artists' shops. In a museum collection, the tabs of types it sells keep the
collection selected; other tabs leave it, as studio capsules always did.
Since 2026-12-02 no tab is offered for Hanger Prints, Acrylic Prints, Metal
Prints, Cards or Postcards: the owner retired those formats (see "Five
formats retired" below). Their places in `SHOP_PRODUCT_TYPE_ORDER` stay.

The collection route's handle-only guard admits `quiet-current` when any
member product is released; its post-query guard still hides an empty
Shopify collection. This also lets the real collection URL remain in the
Shopify sitemap after release.

All 40 variants are synced in Printful to the v2 review templates and verified
per size and colourway, and the Printful billing method is set. The EUR
profile is complete, and all four descriptions carry the US fabric
disclosure. The four-line cart totals EUR 262.00; Cyprus checkout shows
Standard EUR 3.99 and total EUR 265.99; Germany shows Standard EUR 4.95 and
total EUR 266.95. On 8 October the owner separately approved turning
store-wide delivery estimates Off. Admin saved the change, and a fresh
Germany checkout retained its rate while removing "Ships next business day". See
[Quiet Current launch record](../../quiet-current-release.md).

Activewear PDPs read `descriptionHtml` through `parseApparelDescription`
(`app/lib/apparelCopy.ts`, plain text only) and show Details, Fabric & care,
a Size guide table and a Shipping rate table, with a one-line shipping
statement beside the price from `APPAREL_SHIPPING_RATES`
(`app/lib/storefrontBasics.ts`). `app/lib/collectionHeroes.ts` gives
`quiet-current` its own collection hero. See
[PDP layout and collection hero](../../quiet-current-release.md#pdp-layout-and-collection-hero-8-october-2026).

The four-line cart used one flat same-profile shipping rate in each of the
nine zones. No payment details were entered or order placed, and Cart 0
persisted after final cleanup and a collection-page reload. The first paid
Printful order still needs manual confirmation and the owner-approved first
physical quality review.

## 2026-10-08 - Clothing destination

Garments now have their own destination, `/clothing`, with categories (from
product type) and capsules (from collections) kept apart. A future garment
appears only when it is clothing (exact type or the tag `clara-mendes-clothing`)
and both `custom.storefront_approved` and `custom.fulfillment_verified` are
Boolean `true`; the four Quiet Current products keep their released-handle path.
Shop All lists one "Clothing" tab instead of the four garment types. The
8 October 2026 snapshot shows 61 Admin products, 4 clothing, 17 collections (15
empty, all hidden by the code) and all four garments "Uncategorized" in
Shopify. See [Clothing](clothing.md),
[the operator guide](../../clothing-destination.md) and
[the audit](../../audits/clothing-catalog-2026-10-08.md).

## 2026-10-09 - Artist shops and museum prints (branch `codex/artist-shops-pilot`)

Not on main. Artists and museum artworks live in `data/art-registry.json`
(`app/lib/artRegistry.ts`: stable ids, owner approval, rights and master
reviews, a life + 70 rights screen). `app/lib/artistShops.ts` derives each
artist's products from the print catalog: a museum print's `artworkId` → its
artist, or a studio collection's `artistId`. An artist is public only when
approved with a released print, and every listing still passes
`filterDemoProducts` and Shopify Active/publication. Museum collections
(`kind: "museum"`) are excluded from the "original works" counts and capsule
copy. Their Drafts never carry `Clara Mendes Original`, and `release` refuses
them without both reviews. Routes: `app/routes/artists._index.tsx`,
`app/routes/artists.$slug.tsx`. An artwork may carry an owner-recorded
`trim` (edge insets in original pixels, ≤5% per side) that takes museum mount
tabs off the photograph; `masterSize()` is the size layout, qualification,
`prepare` and the orientation check use, and recording a trim resets the
master review. See the [status](../../artist-shops/status.md).

"About the works" at the foot of an artist shop (`ArtistWorks` in
`app/routes/artists.$slug.tsx`) gives each work's museum title, date and
medium, credit line (`artworkCreditLine()`) and museum link, then the
not-affiliated disclaimer. The server HTML always carries all of it in full,
as wide screens show it. Since 2026-10-15, on screens up to 900px each work
folds to a `<details>` row once the page runs: short title, date and museum
object number (two Great Wave impressions share a short title), opening to
the same facts. The disclaimer stays visible. Hokusai's section went from
about 2,200px to 610px at 375px wide.

On 2026-10-13 the owner's authorised continuation created the ten Floating
World Drafts at €26.99, one 8×10 variant each, and attached their 40 current
room images. All ten remain unreleased and Draft with tracked inventory
total 0 and DENY; each gallery has its flat image first and four READY scenes.
The Storefront channel returns none of their IDs. Other-channel publication
assignments and per-location stock cannot be verified with the installed
app's scopes (`read_publications` and `read_inventory` absent). Provider
mapping and all master reviews remain pending. IDs, asset hashes and scope
limits are in the [readback evidence](../../artist-shops/evidence/draft-readback-2026-10-13.json).

The later 2026-10-13 resumed checkpoint expanded those same ten Drafts to
thirty variants: 8×10 €26.99, 16×20 €35.99 and 20×24 €44.99. The original
ten variants, their verified 8×10 Prodigi mapping records and all fifty media
images were preserved; twenty new variants are tracked at aggregate stock 0
with DENY. Larger-size mapping remains pending. All ten Storefront IDs are
absent and public product URLs return 404. All master reviews remain pending.
See [expansion readback](../../artist-shops/evidence/expansion-readback-2026-10-13.json)
for the thirty variant IDs, file hashes and scope limits.

Museum works on other products (built 2026-10-13, not staged): framed print,
canvas, greeting card, postcard and tough phone case per artwork, each its
own Draft (handle `<print>-<family>`, SKU `CM-FW-NN-CFP16X20 | CAN16X20 |
CARD | POST | CASE-<device>`), in `data/art-product-catalog.json`
(`app/lib/artProductCatalog.ts`). They use the live product types (`Framed
Art`, `Canvas Art`, `Cards`, `Postcards`, `Phone Cases`) and are visible only
when `released` is true (sellable handles, sitemap guard) and Active and
published. `validateArtistLinks` allows an artwork once per product type.
The artist shop lists them under Product type; their PDPs take detail copy
and shipping reach from `artProductPage()` and the credit's "how it was made"
line from `reproductionSentence()`. Museum case lines go to Prodigi through
`buildProdigiOrderFromShopify` only when released with a verified API route
(`artCaseLineForSku`). Pipeline: `npm run product -- <step> <collection>
--families | --family <f>` (`scripts/lib/art-product-*.mjs`).

On 2026-10-14 the pipeline gained what the Kandinsky + Mondrian collection
needs (code only; no artwork registered, nothing staged):
`npm run museum -- search --museum aic|cma` and `fetch aic-<id>` /
`fetch cma-<accession>` source from the Art Institute of Chicago
(`scripts/lib/museum-aic.mjs`: `is_public_domain` gate, IIIF images capped
at 3000 px on the long side, so the served size is the original and
`source.fullResolution` keeps the museum's master size; AIC's credit form
names the institution, see `sourceCredit()`) and the Cleveland Museum of Art
(`scripts/lib/museum-cma.mjs`: CC0 gate, full-resolution TIFF), beside the
Met (`scripts/lib/museum-sources.mjs`). A sixth family, `mug` (Prodigi
`GLOBAL-MUG-W`, 2705×1122 at 300 dpi, the whole work twice on white), has
no price: a collection may offer a family without `priceEUR`, which
`prepare` accepts and `stage` refuses. `--families` means the families a
collection offers. One work may go below its family's ppi floor only by an
owner-recorded `ppiExceptions` entry in `data/art-product-catalog.json`;
none is granted. See the
[runbook](../../add-products-runbook.md#museum-prints-and-artist-shops).

<a id="line-and-colour-2026-10-15-prepared-not-staged"></a>

### Line and Colour (2026-10-18, staged and mapped, unreleased)

The second museum collection, `line-and-colour` (SKU code `LC`): five
Kandinskys (AIC 8991, 8980, 129849, 8983, 8987) and five Mondrians
(Cleveland 1967.215, 1958.38, 1971.220; AIC 109819, 65821). The owner
approved both artists and cleared the rights and master reviews of the ten
works on 2026-10-15. On 2026-10-18 the owner chose to keep the existing mug
price of EUR 24.99, superseding EUR 5.53. All 36 listings (241 variants) are
now Shopify Drafts with catalogue IDs: 26 newly created products and ten
reconciled existing mugs. Twenty print variants, five frames, six canvases
and ten mugs are mapped in Prodigi, and the ten print galleries have fifty
READY images. Five case files and 200 device mappings are prepared for the
existing API route; channel fulfilment is disabled for those cases.

Canvas Fill uses dashboard scale 201.87% to cover the face with the approved
150 dpi file, rated Acceptable, with 0/0 placement and no border. Numeric
100% scale leaves the canvas artwork too small; the handoff's "100%" means
full coverage. Prints, frames and mugs use numeric 100% and rate Excellent.
All release flags remain false. Delivery-profile/rate checks, deployment of
the case files and a separate owner release approval remain. See the
[readback evidence](../../artist-shops/evidence/line-and-colour-staging-mapping-2026-10-18.json).
Two pipeline changes came with it:

- **Per-print sizes.** `print.sizes` lists the collection sizes a print is
  sold in (`printVariants()` in `app/lib/printCatalog.ts`). The five 3000 px
  AIC works that fall far below the 16×20 precedent are 8×10 only. Shop
  copy lists every released size and adds "(sizes vary by work)".
- **Per-work crop approval.** `data/museum-crops.json` carries `chosen` and
  `approval` on each artwork instead of once for the file; Floating World's
  entries keep the owner's 2026-10-13 approval. Shapes are optional per work.

Families are offered per work, decided by the data: a framed print needs
the work at 16×20, a canvas or case needs the work's crop for that shape
(`familyIneligibility()`), and the mug fits every work. That gives framed
(5), canvas (6), phone case (5) and mug (10, €24.99). *Study for a Composition* (AIC 142570) was
fetched but left out: AIC's photograph has 9–11% grey backdrop top and
bottom, beyond the 5% trim limit. The Lozenge has no canvas or case: a crop
inside the diamond is about 225 ppi for a case and 70 ppi for a canvas.
Room backgrounds were generated by Codex. Open owner decisions are in
[artist-shops/status.md](../../artist-shops/status.md).

The 2026-10-18 continuation preflight verified all twenty print-file hashes
and the production files/previews for all 26 family products (221 family
variants); all 36 listings remain unreleased in the catalogue. The Shopify
list already contains mug Drafts alongside newer decor Drafts, so the next
staging run must reconcile existing handles and SKUs rather than assume an
empty store. Usable Admin credentials and browser permission are required
before the external steps can continue. Evidence and the precise access
checkpoint are in the status page above.

## 2026-10-15 - Artist shop categories

An artist shop (`/artists/<slug>`) names its product types as the cards'
chips and the Shop All tabs do: Art Prints, Framed Art, Canvas Art, Cards,
Postcards and Phone Cases (`FAMILY_LABELS` in `app/lib/artistShops.ts`, from
each family's Shopify productType). The `type` URL values are unchanged
(`prints`, `framed-prints`, `canvas`, `cards`, `postcards`, `phone-cases`, and
the old `Art prints` spellings).

Product type is a row of chips over the listing (All plus one per type, with
counts), no longer a Refine group. Refine keeps Series, Orientation and
Collection, and `artistShopView` drops any group that cannot narrow the shop
(one value carried by every product) together with its URL values. With no
group left (Hokusai today), there is no Filter button or sidebar and the grid
takes the full width.

"Featured" with no type chosen lists one section per type in family order
(`ArtistShopView.sections`). On screens up to 900px each section is one row
swiped sideways, edge to edge, with the next card peeking in and a "See all"
link to that type; wider screens show each section as a grid. Choosing a type,
or another sort, lists one grid. On phones the cards drop the "By <artist>"
line, which repeated the page's own artist.

## 2026-10-16 - Artists index rows

`/artists` lists one row per public artist (`artistIndexEntry` in
`app/lib/artistShops.ts`): name, life dates and movement, the first sentence
of the curator's note (or of the biography), the number of works and the
lowest live price, the product types (named as the artist shop names them),
and "Shop <name>". Beside it hang up to three of the artist's works, one per
artwork with the representative one first, at their own shapes: museum
prints show `<print>.sheet-small.webp` (the bordered sheet at 560 px long
side, written by `prepare` next to `<print>.sheet.webp`); studio prints show
their 4:5 artwork (`printSheetImage` in `app/lib/printCatalog.ts`). Since
2026-11-25 each work is a `figure` with its short title (`work.title`) in a
serif `figcaption` under it (`text-wrap: balance`, so a wrapped title has
lines of even length); the figures are aligned at the top, so the
images keep one top and bottom edge when a title wraps. A first sentence
over 160 characters stops at its last whole word (`firstSentence`). Phones
up to 520px show two works. A test fails when a museum sheet has no small
copy. The page emits BreadcrumbList and CollectionPage/ItemList JSON-LD, and
its title names the artists while there are three or fewer.

The index, artist shop and museum "Pair with" queries select whole
collections by tag, so they read every page of results (`collectPages`, up to
10 pages of 100) instead of the first 100 products only.

## 2026-10-20 - The browser gets a slim art-product catalog

`data/art-product-catalog.json` holds the pipeline's records (supplier
mappings, file provenance and hashes, Shopify ids, inventory) and had grown to
about 1 MB of JavaScript that the root route made every page download. A Vite
plugin in `app/lib/artProductCatalogForBrowser.ts` (registered in
`vite.config.ts`) gives the client build only each product's identity and
release state and its variants' options; server builds, the scripts and the
tests keep the whole file. Storefront code that runs in the browser must not
read the other fields: `scripts/artProductCatalogForBrowser.node-test.mjs`
checks that every storefront reader answers the same from both copies, so a
new reader belongs in that test. The orders/paid webhook reads variant
mappings and runs on the server only.

## 2026-11-17 - Editions: Art & Words blankets (released 2026-11-17)

An edition collection sells a second product of a work another collection
already sells, here a throw blanket with a short line of the artist's own
words set on the work. Print catalog `edition: "art-and-words"` (SKU code
`AW`) on a museum collection; its prints carry family products only (no
variants, rooms or web image, never released; print verbs refuse it;
`assertPrintCollection` in `scripts/lib/product-pipeline.mjs`). The
one-product-per-artwork checks key on the edition too
(`validateArtProductCatalog`, `validateArtistLinks`), so only a second
edition product of a work collides. `scripts/museum.mjs` links each work to
its plain print, and the artist shop shows an edition product with that
print's image.

`data/art-product-catalog.json` `editionFiles[<artwork>]` records the base
product's file (handle, file key, sha256), the quote, credit, brand, font
(name, sha256) and text boxes. They enter the asset signature, and an
edition's Printful mapping records the signature it was verified on, so a
change of words, font or boxes needs `prepare` and a new mapping. `prepare`
compares each edition file with its base file (`EDITION_CHECK`: 32 px cells,
boxes grown by 16 px, outside cells at most 1.0/255, each box at least 16);
the result is `provenance.edition` (there is no AI-fill log). Release needs
the owner's approval of that very file (`suppliedApprovals` with `sha256`);
the work's crop approval or an approval of the plain file never passes it.
Product titles add the collection title: "<Work> Throw Blanket, Art & Words".

First three, released: `the-great-wave-off-kanagawa-quote-blanket`,
`composition-with-red-yellow-and-blue-quote-blanket`,
`painting-with-troika-quote-blanket` (base files measured 0.21, 0.29 and
0.11/255 outside the boxes). Owner decisions of 2026-11-17 are recorded as
their approvals. On 2026-11-17 they were staged as hidden Shopify Drafts and
synced in Printful (catalogue variant 10986, files matched by md5); the
Shopify ids and verified mappings are in the catalog. The same day the owner
confirmed the two ppi exceptions (Great Wave 62, Troika 48) and set the price
at EUR 69.99 (EUR 5 above the plain blanket), and the three were released by
hand in Admin (the pipeline's `release` needs the office PC's token and
launch folder): pending tags removed, Active, published to Clara Mendes and
Clara Mendes Headless. Their inventory was left **tracked** in Shopify
(9,999, DENY). That is not the pipeline's released state: `release` untracks,
and a read of Shopify on 2026-11-18 found the other 27 live blankets and every
live museum mug and cushion untracked; only the plain Great Wave blanket is
tracked as well (9,998). The catalog records `tracked: false`, which
`validateArtProductCatalog` requires of a released product. The next
`release art-and-words --family blanket --apply` without `--only` untracks
these three too (it selects released products and checks every variant is
untracked). Whether tracking changes how an order reaches Printful is not
known: [open-questions.md](../open-questions.md). No physical sample: the
first paid order is the check. Runbook: [add-products-runbook.md](../../add-products-runbook.md)
step 6. Each has a second gallery image, an in-room scene: Codex made the
room and drape to
[art-and-words-product-photos.md](../../art-and-words-product-photos.md), and
the blanket face was replaced with the real preview's pixels (generated
lettering was heavier and larger than the file). Alt text
"<work> by <artist> as a throw blanket, in a room". The `llms.txt` type
example prefers a plain product over an edition (`exampleProduct`): the
pipeline sorts catalog products by collection slug, so `art-and-words` comes
first in `products` and any other "first released product of a type" reader
gets an edition. Checked live on 2026-11-18 (log): `verify` 15/15, checkout
delivery rate and Black Friday discount as the plain blanket.

## 2026-11-19 - Variants in structured data

A product with more than one offered variant is a `ProductGroup` whose
`hasVariant` lists one `Product` per variant (`productSchema`,
`productVariantSchema` in `app/lib/seo.ts`). Google's merchant listings read
each of those by itself, so each carries its own `name`, `image`,
`description`, `sku`, `brand` and `offers`:

- `image`: the variant's own Shopify image when it has one (a garment
  colour), the product image otherwise. With no image at all the property is
  left out.
- `description`: the product description cut to 200 characters
  (`VARIANT_DESCRIPTION_MAX`); the group keeps its 500.

Check a page with Search Console → URL inspection → Test live URL →
"Merchant listings". Test: `scripts/productSchema.node-test.mjs`.

Sources: `app/lib/seo.ts`, `app/lib/productVariantFragment.ts`.

## 2026-12-02 - Five formats retired

The owner retired five formats ("Archive all 81"): hanger, acrylic and metal
prints (Floating World and Line and Colour), greeting cards and postcards
(Floating World), and the studio's Fine Art Greeting Card and Fine Art
Postcard. That is 81 products: 79 museum family products and the two studio
extension products. Nothing was deleted.

What the shop sells after it: art prints (the studio capsules and Floating
World), framed prints, canvas, tough phone cases, mugs, cushions, throw
blankets (the Art & Words ones too), Your Sky, clothing, plant pots and book
nook kits. The shop's Product tabs are Art Prints, Framed Art, Canvas Art,
Phone Cases, Mugs, Cushions, Blankets, Plant Pots and Book Nooks.

- **The record.** Each retired family has `retired: {at, by, note}` on its
  entry in the collection (`collections[].families.<family>` in
  `data/art-product-catalog.json`; eight records). The products keep
  `released: true`, their Shopify ids, mappings and files.
- **On sale** means released and not retired: `isArtProductOnSale` in
  `app/lib/artProductCatalog.ts`. `releasedArtProductHandles`,
  `releasedArtProductTypes`, `isUnreleasedArtProductHandle` and
  `artProductPage` answer by it, and so do the artist shops
  (`artistProducts`), the museum facts and meta descriptions, the edition
  pages and `llms.txt`. `filterDemoProducts` / `isListedProduct` therefore
  drop a retired product from every listing, the search and the sitemap
  while Shopify still publishes it. The orders/paid webhook
  (`artCaseLineForSku`) keeps reading `released` alone: an order that is
  already paid is still made.
- **Feeds.** The feed rows had no release gate of their own (they list what
  the Storefront API returns), so `merchantFeedRows` skips retired handles
  (`isRetiredProductHandle`). The Meta country feed is built from the same
  rows.
- **Old pages.** `app/lib/retiredProducts.ts` derives the 81 redirects from
  the catalogues: the art print of the same artwork when it is released (the
  50 Floating World products), otherwise the artist's shop (the 29 Line and
  Colour products go to `/artists/kandinsky` or `/artists/mondrian`),
  otherwise `/collections/all` (the two studio products).
  `app/routes/products.$handle.tsx` answers 301 before it asks Shopify, with
  the query string kept, so the redirect holds once the products are
  archived. The one Draft of a retired family (`chrysanthemum-hanger-print`)
  was never public and has no redirect.
- **Studio products.** `fine-art-greeting-card` and `fine-art-postcard`:
  `EXTENSION_RELEASE_FLAGS` false, listed in `RETIRED_STUDIO_PRODUCTS`
  (`app/lib/catalogFilters.ts`). The Everyday collection keeps the stretched
  canvas. The two extension audits expect these products to be ARCHIVED.
- **Pipeline.** `familyStatus` reports `retired` and "none: family retired";
  `familiesForStep` (`scripts/lib/art-product-pipeline.mjs`) makes every step
  but `status` and `verify` refuse a retired family named with `--family`
  and skip it with `--families`; `verify` checks the redirects and the
  sitemap. The catalogue validator does not apply the release checks to a
  retired family's products; it applies them again when the record is
  removed.
- **Left in code** for a return: the family specs, the shipping and fee
  tables (the card and mounted lines of `FIXED_RATES`, `LINE_BY_TYPE`,
  `PRODIGI_TYPES`), the feed's type table, the tab order
  (`SHOP_PRODUCT_TYPE_ORDER`), the artist-shop type list, the letter-post
  wording of the product page and the curated descriptions of the two studio
  products. None of it is shown while nothing of the type is on sale. The
  Black Friday 2026 texts name the formats as they were in that sale and
  show only for dates inside it. Once the products are archived nothing
  published ships on the `mounted` line, so the monthly fee rebuild
  (`scripts/build-shipping-fees.mjs`) has nothing to quote there: it keeps
  the line's last US fee in `US_FIXED_SHIPPING_FEES` instead of dropping it
  (this path has not run yet; the next scheduled run is the first).
- **Copy changed** so that it stays true: four curator's notes
  (`data/art-registry.json`), `llms.txt`, Our Story, the Shop All and search
  meta descriptions, the Christmas label of the Prodigi art line and the
  gift edit's hand-picked handles. The shipping policy lives in Shopify
  Admin and was not read here.

How to retire a family or bring one back:
[Adding prints runbook, "Retiring a family"](../../add-products-runbook.md#retiring-a-family).
Tests: `scripts/retiredProducts.node-test.mjs`.

Sources: `app/lib/artProductCatalog.ts`, `app/lib/retiredProducts.ts`,
`app/lib/catalogFilters.ts`, `app/lib/merchantFeed.ts`,
`scripts/lib/art-product-pipeline.mjs`, `data/art-product-catalog.json`.

## 2026-12-04 - Socks: a family that prints a detail (released 2026-12-04)

The owner asked for art socks at EUR 35.00 a pair. Six were staged as hidden
Drafts, approved by the owner and released the same day:
`the-great-wave-off-kanagawa-socks` (Floating World),
`improvisation-no-30-cannons-socks` and
`composition-with-red-yellow-and-blue-socks` (Line and Colour),
`irises-socks`, `strawberry-thief-socks` and `water-lilies-agapanthus-socks`
(Museum Masterpieces).

- **The product.** Family `socks` in `FAMILY_SPECS`
  (`app/lib/artProductCatalog.ts`): Printful 186 Black Foot Sublimated Socks,
  route `printful`, a supplied-file family like the mug, cushion and blanket.
  One option, Size, with three variants at one price (`priceKey: 'pair'`):
  M (EU 38–41), L (EU 42–45), XL (EU 46–49). One 700 × 1200 file at 150 dpi
  for all three, placement `default`. Product type `Socks`, tag `Socks`.
- **A detail, not the whole work.** The file is a tall cut from the work
  (log `fit: "cover"`), printed along the leg of both socks; the foot is
  black. The page says so (`DETAIL_REPRODUCTION`), and
  `familyReproduction` gives a `detail` family its own wording whatever the
  file's fit.
- **A gate of its own.** The reviews and crop approval of these works were
  given for other shapes, so the release check would pass a new cut unseen.
  `ArtFamilySpec.detail` adds a release issue until the collection's
  `families.socks.detailApprovals["<artwork id>"]` names the sha256 of the
  file the product prints (`detailApproved`). The validator refuses an
  approval on a family that is not a detail family, for a work the
  collection does not have, or without by, at, note and a 64-hex sha256.
  The owner approved the six details on 2026-12-04 (recorded the same day);
  a rebuilt file needs a new approval.
- **Files.** Built outside the repo by
  `<launchDir>/museum/socks/build_socks.py` from `sock-boxes.json`
  (runbook, "Socks show a detail of the work"). The six boxes were chosen
  on Printful's own mockups of each file.
- **Preview and photo.** `sockPreview` in
  `scripts/lib/art-product-assets.mjs` draws the flat pair: the top 92% of
  the file on both legs, black feet. The second gallery image is Printful's
  "Men's" / "Left" view of the same file, cut to 4:5.
- **Where it shows once released.** `Socks` is in the shop's Product type
  order after Blankets (`SHOP_PRODUCT_TYPE_ORDER`), in the artist shops'
  families (`ARTIST_PRODUCT_FAMILIES`) and in `llms.txt`. Socks are not a
  clothing type: they stay with the museum products, not on `/clothing`.
- **Shipping fee.** Socks are in the `light` fee group
  (`app/lib/printfulShipping.ts`): Printful's profile for them
  (`#PF-FRG1042`) charges what the profile of the other light pieces
  charges, zone by zone. The first `npm run shipping-fees` after release
  checks it at checkout.
- **Feeds.** Socks are in the Printful feeds for Google and Meta (line
  `socks` in `app/lib/merchantFeed.ts`, added 2026-12-04): Google's sock
  category, `Nylon/Cotton/Spandex`, gender `unisex`, age group `adult`, the
  size as the option names it, product type `Accessories > Socks >
  <artist>`, the light piece's fee and the sublimation dispatch window.
  The title leads with the product ("Art Socks, The Great Wave off
  Kanagawa by Katsushika Hokusai — M (EU 38–41)") and the description
  opens "Art socks printed with a detail of …". The colour comes from the
  art catalogue, `families.socks.feedColours` by artwork id
  (`artProductFeedColours`): a sock has no colour option, and one without
  recorded colours stays out of the feeds.
- **Not done.** No sample was ordered: the first paid order is the first
  check of the print.

Tests: `scripts/artSocks.node-test.mjs`.

## 2026-12-08 - Jigsaw puzzles: a third supplier, Cloudprinter (staged, not released)

Six museum works as 1000-piece jigsaw puzzles, in the catalogue data only:
no Shopify ids, no approved price, `released: false`. Handles
`<print>-jigsaw-puzzle`: `the-great-wave-off-kanagawa-jigsaw-puzzle`
(Floating World, `CM-FW-01-PUZZLE1000`), `irises-jigsaw-puzzle`
(`CM-MM-01-PUZZLE1000`), `wheatstacks-snow-effect-morning-jigsaw-puzzle`
(`CM-MM-03-PUZZLE1000`), `strawberry-thief-jigsaw-puzzle`
(`CM-MM-06-PUZZLE1000`), `the-night-cafe-jigsaw-puzzle`
(`CM-MM-07-PUZZLE1000`) and `roses-in-a-vase-jigsaw-puzzle`
(`CM-MM-09-PUZZLE1000`), all in Museum Masterpieces but the Wave.

**State, 9 Dec 2026:** the five Museum Masterpieces puzzles are released
(the owner: "Yes, release five"): Active, stock not counted, published to
the channels Clara Mendes and Clara Mendes Headless, `released: true`. The
Great Wave followed the same day (runbook, gate 8): its file was rebuilt
from the Minneapolis scan (`mia-8747`, `sourceScans`), approved, hosted and
mapped, its text and photos brought up to date, and it was released on the
owner's "Yes, release it". All six puzzles are on sale. The paragraph above
is the state of 8 Dec.

- **The product.** Family `puzzle` in `FAMILY_SPECS`, route `cloudprinter`
  (the fourth route, beside Prodigi's `channel` and `api` and `printful`).
  Product type `Jigsaw Puzzles`, artist-shop family `Puzzles`, option
  `Pieces`. All facts are in `PUZZLE_1000`: 680 × 480 mm, 1.9 mm board,
  box 373 × 273 × 56 mm, a 690 × 490 mm file (5 mm bleed) at 300 dpi =
  8150 × 5787 px, Cloudprinter product `puzzle_680x480_mm_1000_pieces`,
  options box `puzzle_box_printed_373x273x56_mm` and material
  `puzzle_cardboard` (dashboard, product 1575, 2026-12-08). The SKU suffix
  `-PUZZLE1000` routes a paid line to Cloudprinter; the webhook then finds
  the variant by its full SKU in the catalogue, the single source of the
  product reference, the options and the print file.
- **Mapping.** `mapped <collection> --family puzzle --cloudprinter <file> --print-dir <dir>`
  (dry; `--apply` writes) records `cloudprinterProduct`, `printFile`
  `{path, md5}` and `boxFile` (`{path, md5}`; `"none-needed"` is refused
  for a printed box). A box PDF's local copy must be one page of the box
  option's sheet (`checkCloudprinterBoxPdf`, `helpers.checkBoxPdf`). Each
  print PDF's local copy (`<dir>/<basename of printFile.path>`) is checked
  first (`checkCloudprinterPrintPdf` in
  `scripts/lib/art-product-assets.mjs`, injected as `helpers.checkPrintPdf`):
  one page, exactly one `/DCTDecode` image whose decoded pixels equal the
  prepared file's; the md5 recorded is the one computed from the PDF. Any
  failure, or no `--print-dir`, refuses the whole run; `verified: true`
  means the PDF was compared with the file `assetSha256` names. A
  mapping is current only when `cloudprinterMappingIssues`
  (`app/lib/puzzle/cloudprinterMapping.ts`) finds nothing: the same check
  the `orders/paid` webhook makes before it sends, so a released puzzle
  always builds a complete order. A box file is refused while
  `CLOUDPRINTER_BOX_FILE_TYPE` is unset (it is `box` since 8 Dec 2026).
  Recorded on 8 Dec 2026 for the five Museum Masterpieces puzzles (print
  PDF and box sheet on Shopify Files, each with its md5,
  `verified: true`); the Great Wave was mapped on 9 Dec 2026, with the
  file from the Minneapolis scan and its box template. Since 9 Dec 2026 a
  printed box's file must be a template with an order block
  (`boxFile.orderBlock`, read by `mapped` from the local file): Cloudprinter
  prints no barcode on the box, so each order gets its own box file
  (fulfilment page, "The order's box file"). The five were mapped again
  on 9 Dec 2026 with their box templates
  (`<slug>-puzzle-1000-box-template.pdf` on Shopify Files).
- **Price.** `prices` `{"1000": "39.99"}`, the owner's approval of
  2026-12-08. A family with only `proposedPrices` stages nothing.
- **Shipping gate.** `app/lib/puzzleShipping.ts` holds the per-country fee
  (EUR with VAT, what checkout charges; owner-approved 2026-12-08, all 27
  countries). The product page's Shipping section and the feeds read it;
  `familyReleaseIssues` blocks a puzzle until it holds all 27 EU countries
  and until `families.puzzle.shippingProfile` records a read of the
  puzzles' Shopify shipping profile (profile, zones, rates, variants)
  showing it holds those fees (recorded 2026-12-08, DeliveryProfile
  151571202382). A Draft cannot be quoted, so `verify` quotes a cart per
  distinct fee (`puzzleFeeProbes`, `puzzleQuoteCheck`,
  `cloudprinterQuotePlan`) once a puzzle is on sale. Windows:
  `CLOUDPRINTER_*` in `storefrontBasics.ts` (4 business days' production,
  provisional).
- **File approval.** Each puzzle page is a new cut of the work, so the
  family's `fileApproval` flag makes release need the owner's approval of
  that very file in `families.puzzle.detailApprovals` (sha256-bound, as
  socks); the work's crop approval and `suppliedApprovals` do not count.
- **Copy.** "Printed in: The EU" (Cloudprinter routes each order to a
  printer of its choice; a country is named only once Cloudprinter
  confirms it in writing) and "For adults; not a toy." (2009/48/EC,
  Annex I, point 8: puzzles over 500 pieces are not toys).
- **Photos.** `media` shows a family product's own photos after its
  preview and scene: the JPEGs of
  `<launch>/<collection>/<family>/photos/<handle>/` in file-name order,
  each with its alt text in that folder's `alt.json` (`familyPhotosDir`,
  `familyPhotos`, `familyGalleryPlan` with `photos`; 4:5, at least
  1600 x 2000, a photo without alt text stops the step). A puzzle has
  three: the finished puzzle on a table, a corner with loose pieces, a
  size diagram. They are illustrations (the print file's pixels on a
  generated table, cut lines drawn by the build) and show nothing that
  is not known: no back of a piece, no piece size, no box. Rules:
  runbook, family `puzzle`, "Photos".
- **Surfaces once released.** The Product type tab (after Socks), artist
  shops, `llms.txt`, museum meta descriptions, and since 9 Dec 2026 the
  homepage rail (the Puzzles print after Socks, `app/lib/lineRail.ts`).
- **Feeds.** Line `puzzle` in the quoted-fee EUR feed, released puzzles
  only; Google category 2618, product type `Puzzles > <artist>`.

Release gates (box file and markings, invoice and payment, key, print
files, fee table, price, crops, the Great Wave's file from another scan,
provisional windows): `docs/add-products-runbook.md`.

Tests: `scripts/artPuzzles.node-test.mjs`,
`scripts/cloudprinterPuzzle.node-test.mjs`; the gallery plan and the
photo rules in `scripts/blanketPreview.node-test.mjs`.

## 2026-12-10 - Plant pots: museum art on the Pastel Forms pot (not staged)

- **The product.** Family `plant-pot` in `FAMILY_SPECS`: Prodigi's
  `PLANT-POT` (`PLANT_POT` in `app/lib/artProductCatalog.ts`), glossy white
  ceramic, 9 cm across the top, 10.2 cm tall, the pot the four Pastel Forms
  pots use. Route `channel`, product type `Plant Pots`, tags `Plant Pots`
  and `Home Decor`, one variant `9 × 10.2 cm` (SKU suffix `POT`), handle
  `<print>-plant-pot`. Museum Masterpieces offers it at EUR 29.99.
- **The file.** One 2291 × 1287 px JPEG at 300 dpi, Prodigi's template with
  33 px bleed a side. The trim wraps the pot once, the middle at the front
  and the join at the back. A cut of the work (`cover`) or a pattern repeat
  set side by side (`tile`), built outside the repo by
  `museum/pots/build_pots.py`; the geometry is in
  `pots-2026-12/builder/POT-SPEC.md`.
- **Gate.** `fileApproval` and `ownReproduction`, as the puzzle: a pot is
  released only when `families.plant-pot.detailApprovals` names its file's
  sha256.
- **Page and feeds.** The page uses the Pastel pots' UK post and import
  wording (`isPlantPot` also holds for family `plant-pot`) but not their
  "Pot / Included" block. Feed line `pot`, main feed, rows only while a pot
  is on sale, titled "Ceramic Plant Pot, <work> by <artist> — 9 × 10.2 cm".
- Test: `scripts/artPlantPots.node-test.mjs`.

## 2026-12-11 - Botanical plant pots staged as Drafts (not on sale)

- Four works from the pots-botanical theme (`pots-2026-12/botanical/`), in
  Museum Masterpieces at sequences 21–24 (prints `released: false`):
  New Zealand Fern (Anna Atkins, mia-99168), Vase of Flowers (Odilon Redon,
  cma-1958.46), Pasture Rose and Amaryllis lutea (Pierre-Joseph Redouté,
  cma-1959.15, mia-4237). Three new artists, not approved yet.
- Pot files from the theme's boxes (`build_pots.py --handoff`: each matches
  the wrap the owner saw), all `cover` at 395–724 ppi. Shopify Drafts
  `<print>-plant-pot`, SKUs `CM-MM-21-POT` … `CM-MM-24-POT`, EUR 29.99,
  gallery = pot preview, then the theme's ChatGPT room photo.
- The pot copy now follows the file's fit (cut of the work, or a pattern
  repeat); `sceneAlt` "holding a plant, in a room".
- Minneapolis gives Anna Atkins' cyanotypes the role "Photographer": the
  MIA adapter treats it, like "Artist", as the author's own role, not a
  qualified attribution (`AUTHOR_ROLES`, `scripts/lib/museum-mia.mjs`).
- Owner gates before sale: the three artists, rights and master reviews,
  crop approvals, each pot file's approval by sha256, Prodigi mapping,
  release, publish.

## 2026-12-11 - Rimpa and pattern plant pots staged as Drafts (not on sale)

- Eight more Museum Masterpieces pots (sequences 25–32, prints
  `released: false`): rimpa (Suzuki Kiitsu's Morning Glories, Kamisaka
  Sekka's Wisteria and Hydrangea, Sakai Hōitsu's Paulownias and
  Chrysanthemums) and pattern (Kate Faulkner's Peony, Arthur Silver's Floral
  Sea, Alphonse Mucha's Oriental Poppies, Dagobert Peche's Schatten). Seven
  new artists, not approved.
- The rimpa works went to Museum Masterpieces, not Floating World: that
  collection's copy says "Edo-period Japanese woodblock prints", which the
  painted screens and Sekka's 1909–10 album are not.
- Pot files: Peony, Oriental Poppies and Schatten are `tile` files (one
  repeat set side by side 2, 4 and 3 times); the rest `cover`. Schatten is
  269 ppi (2052 museum px across), the rest 370–1070 ppi.
- Rijksmuseum adapter (`scripts/lib/museum-rijks.mjs`): a maker's
  `notation` may be one object rather than a list (the Wiener Werkstätte,
  a Group), and a record with no medium statement takes its `made_of`
  materials in English ("Silk").

## 2026-12-11 - Museum plant pots: owner gates recorded (still not on sale)

- The owner's "approve", typed in the builder session in reply to one
  approval page for all twelve pots, covers: the ten new artists, the
  rights and master reviews of the twelve works, their crops, and each pot
  file by its sha256 (`museum-masterpieces.families.plant-pot.detailApprovals`).
  The page showed each pot's preview, flat file, room photo, crop and
  checksum.
- An approved artist still has no public page until one of their products
  is released (`publicArtists`).
- Left before sale: map the twelve SKUs to `PLANT-POT` in Prodigi
  (Fulfil ON, the owner's login), `mapped --family plant-pot`, then
  `release --apply` and publishing, each on the owner's word.

## 2026-12-11 - Museum plant pots on sale

- On the owner's "Yes, map and release", the twelve pots were mapped in
  Prodigi (Shopify channel listings 7636410–7636413 and 7636548–7636556;
  `PLANT-POT`, the approved file uploaded as is, placement 0° / 100 % /
  0,0, Standard shipping, Fulfil ON), recorded with
  `npm run product -- mapped museum-masterpieces --family plant-pot <print>=<listing id> …`,
  released with `release --apply`, published to Clara Mendes + Clara
  Mendes Headless in Admin (bulk "Include in sales channels"; the Admin
  token cannot publish), and confirmed with a second `release --apply`.
- The ten new artists now have public pages (`publicArtists`: approved
  artist + one released product).
- Prodigi upload tip: the "Upload a new image" input takes one file at a
  time; a file Prodigi is still processing can show "Image data not
  found". Pick it from the image library once it appears there.
- `scripts/artPlantPots.node-test.mjs` holds each pot's listing id and
  checks its mapping is on the approved file's sha256.

## 2026-12-29 - Ten new artists, and 17 museum works on blankets, cushions and mugs

- Seventeen Museum Masterpieces works as `blanket`, `cushion` and
  `printful-mug`: 50 products (17, 17 and 16; 101 variants), all made by
  Printful at the prices of the other works. Eleven works are new to the
  collection. The other six had only a plant pot: New Zealand Fern, Vase of
  Flowers, Hydrangea, Paulownias and Chrysanthemums, Peony and Floral Sea.
- Ten artists are new to the shop: Henri-Edmond Cross, Henri Rousseau, Paul
  Gauguin, Abraham Mignon, Jan Davidsz. de Heem, Jan van Huysum, Ohara Koson
  (two works), Yoshida Hiroshi, Armand Guillaumin and Theo van Hoytema. Paul
  Gauguin's Tahitian Landscape has no mug.
- **Edge to edge without a repeat.** A picture can print edge to edge on one
  shape (`fit: 'edge'` in the file's provenance): the Paulownias cushion and
  the Garden in Provence blanket. `isEdgeProduct`
  (`app/lib/artProductCatalog.ts`) gives them their own sentence on the page.
- **Straightening.** `straighten` in `data/museum-crops.json` (degrees, box,
  method) turns and cuts a photograph that was taken at a slight angle. Used
  for Five Angora Rabbits, 0.65 degrees.
- **Web pictures.** `webPicture: 'printed-area'` in the same file shows the
  printed area on the site instead of the whole sheet (`webPictureBox`,
  `app/lib/museumCrops.ts`).
- **Resolution.** Twelve of the blankets are below 150 ppi (71.8 to 149).
  Each has the owner's exception in the catalog.
- Each new artist has a page picture (`scripts/build-page-heads.mjs`). With
  six products Ohara Koson is among the eight artists of the shop page and
  has a tile there; Pierre-Auguste Renoir's tile stays on file.
