# LLM Wiki Log

## [2026-07-02] ingest | Initial Shopify codebase wiki

Created a Karpathy-style LLM wiki for the Clara Mendes Shopify Hydrogen
storefront. The initial ingest synthesized README, package metadata, Hydrogen
runtime files, route files, cart/analytics/catalog/fulfillment modules, CJ
product data, and launch/admin/fulfillment docs. Added `AGENTS.md` at repo root
to route future Codex threads to `docs/llm-wiki/index.md`.

## [2026-07-02] correction | CJ no longer current

Updated the wiki after the user clarified that Clara Mendes no longer uses CJ.
CJ-specific code, scripts, data, and docs are now described as legacy material,
and open questions now point to documenting the current non-CJ supplier and
fulfillment workflow.

## [2026-07-03] cleanup | Removed abandoned CJ integration

2026-07-03 — Removed abandoned CJ Dropshipping integration (code, scripts, data,
docs) from the repo and purged all CJ/fulfillment-webhook references from the
wiki. Deleted wiki pages: modules/fulfillment-automation.md,
modules/product-sourcing-automation.md.

## [2026-07-23] catalog | Prepared original-art replacement launch

Verified that the live Storefront API still exposed 47 available products and
that the saved Admin token had expired. Added nine original 4:5 artworks across
Quiet Form, Patina Blue, and Neo Deco; optimized storefront previews; prepared
8 × 10 sample-print candidates; added an idempotent Draft product staging
script; replaced the permissive supplier filter with a nine-product launch
allowlist; and documented the provider, sample, landed-cost, and activation
gates.

## [2026-07-24] catalog | Prepared Draft product-extension assets

Added deterministic production candidates and 56 review previews for twelve
art-product families across the five capsules. Created and audited all twelve
Shopify records as Draft, totalling 71 variants; kept the production generator
separate from the guarded Shopify sync; updated the storefront's fifteen-work
copy and print specifications; and retained SKU, shipping, margin, billing, and
physical-sample gates.

## [2026-07-24] storefront | Removed legacy navigation and email gate

Filtered empty collections from the former home-goods catalog, replaced
home-goods-only copy with print-led and product-neutral language, and removed
the customer-facing early-access mail links. Original-art previews now become
product links automatically when their handles are available through the
Storefront API; Draft works remain honest non-interactive previews until the
documented cost and billing gates are resolved.

## [2026-07-25] storefront | Added product-aware homepage editorial

Replaced the homepage's unrelated stock imagery with a coordinated art-in-room
suite built around Quiet Form, Patina Blue, and Sunlit Mosaic. Extracted the
section into a reusable component and content model, and added a
`homepage-editorial` Shopify collection integration so published product media,
titles, alt text, ordering, and links can replace the branded fallbacks without
changing storefront code.

## [2026-07-28] catalog | Reconciled Active prints with open Prodigi gates

Verified exactly 15 Active original prints available through the production
Storefront API and exactly 12 Draft extension families with 71 variants. Updated
the combined catalog audit to accept the intended split and removed the false
extension-product warnings. Recorded that activation occurred while Prodigi
billing, the Standard-shipping cost decision, and physical samples remain open,
and added acceptance criteria for a controlled three-design sample batch.

## [2026-07-28] storefront | Launch verification pass: consent banner, geo markets, checkout walk

Walked the full production purchase journey in a real browser on desktop and a
375 px mobile viewport (product → cart → Shopify checkout, stopping before
payment): US delivery prices at USD 34 + 19 "International", Cyprus re-prices
to EUR 29 + 3.99 "Standard" with a dated estimate. Enabled the Shopify privacy
banner (`withPrivacyBanner: true`) because the store requires consent and no
banner existed, so no analytics event could ever fire; consent now unlocks
`_shopify_y`/monorail and the ad-platform dataLayer. Storefront market now
follows `oxygen-buyer-country` (EU ship-to list + US, US fallback) so EU
shoppers browse in EUR — the currency checkout already charges them. Footer
links each policy directly, the purchase-path audit script carries the standard
no-console header pair, and `docs/first-order-runbook.md` documents how to
verify the first Prodigi order end to end.

## [2026-08-07] storefront | CSP img-src: blob: allowed, image policy made testable

Review-photo upload previews render via `URL.createObjectURL`, but the CSP
`img-src` allowlist omitted `blob:`, so browsers silently blocked the preview
thumbnails (PR #21). Added `blob:`, moved the image allowlist to
`app/lib/csp.ts`, and added `scripts/csp.node-test.mjs`, which validates entry
syntax and scans `app/` for scheme usage (`URL.createObjectURL` -> `blob:`,
`url(data:` -> `data:`), failing `npm test` when a used scheme is missing.
Documented two latent constraints in `modules/hydrogen-runtime.md`:
admin-authored HTML may only reference Shopify-hosted images, and installing
the Meta/TikTok base pixels requires CSP host additions first. README's
image-policy note now matches the served header.

## [2026-08-07] catalog | Room-mockup pipeline for the 15 art prints

Every print had exactly one flat artwork image; the card hover-crossfade and
PDP supporting gallery were coded for more but starved. Added a deterministic
compositor (`scripts/generate-room-mockups.mjs` + scene geometry in
`scripts/lib/room-mockup-scenes.mjs`, sharp devDependency) that renders two
mockups per print from the owned our-story-light backdrop: a sage-wall
close-up and a context shot where the print appears at its true 8 x 10 in
scale beside the reading lamp (~8.5 px/cm against the ~31 cm shade). 30
images committed under `public/images/product-art-mockups/`. Apply path for
the ACTIVE catalog is `catalog:art:mockups:sync` (productCreateMedia append
only, idempotent by alt text) because the full art sync remains a Draft
staging command; that staging sync now also declares all three files.
`catalog:art:audit` accepts 1 or 3 READY images. Storefront now requests four
images per product. Not yet applied to Shopify - requires deploy first (public
URLs) plus sign-off.

## [2026-08-10] storefront | Hid the unreleased Everyday collection

Returned the fleece-blanket extension flag to `false` after Shopify readback
showed the product still Draft and its five EUR 49 variant prices conflicting
with the EUR 79 catalog manifest. With no released extension, the header and
mobile navigation omit "Everyday", the direct collection URL redirects to the
live print catalog, and extension products remain excluded from customer-facing
routes and the sitemap. Added a defensive post-query guard so a future flag
cannot admit an explicit empty collection. Shopify catalog records were not
mutated.

## [2026-08-10] catalog | Prepared guarded original-art size expansion

Added a guarded transition from the legacy 8 x 10 EUR 29.00 price to the
approved EUR 29.99 price and staged 16 x 20 EUR 39.99 variants. The larger
variants remain tracked, zero-stock, DENY, and unavailable until all 15
Prodigi `ART-FAP-EMA-16X20` mappings are explicitly confirmed. The deterministic
room pipeline now has two additional 16 x 20 scenes; existing 8 x 10 filenames
and alt text stay unchanged, while the large context uses true-scale
`widthRatio: 0.384`. The PDP filters room mockups by selected size and changes
its sofa scale diagram dynamically. This entry records local preparation only;
no Shopify or Prodigi state was changed.

## [2026-08-10] storefront | Invalidated stale Recently Viewed prices

Changed the client-only Recently Viewed storage key from
`cm:recently-viewed` to `cm:recently-viewed:v2`. Historical product snapshots,
including the former EUR 29.00 original-art price, are ignored; newly viewed
products repopulate the rail from the current PDP variant price. No Shopify
catalog or customer records are mutated.

## [2026-08-10] catalog | Prepared guarded 20 x 24 original-art size

Extended the original-art workflow with a EUR 49.99 20 x 24 option mapped to
Prodigi `GLOBAL-FAP-20X24`. Production files use a documented centred 5:6
full-bleed crop and the recommended 6000 x 7200 pixels. Added two size-specific
wall scenes per artwork, selected-size gallery filtering, a true-scale diagram,
and guarded stage, activate, and pause commands. Activation remains blocked
until all 15 Prodigi mappings are explicitly confirmed.

## [2026-08-10] catalog | Activated 20 x 24 across all 15 original-art prints

Executed the guarded release after PR #27 deployed to Oxygen. Staged 15
`CM-...-20X24` variants (tracked zero stock, DENY, EUR 49.99), verified all 30
production mockup URLs live, then individually mapped and verified every SKU in
Prodigi (`GLOBAL-FAP-20X24`, 6000 x 7200 upload, Excellent quality, exact-fit
full bleed, automatic fulfilment, Standard shipping). Appended the 30 committed
20 x 24 wall mockups (seven READY images per product) and activated; read-back
verified 15/15 ACTIVE alongside the unchanged 16 x 20 and 8 x 10 sizes, with
the three-size description copy applied. Live PDP checks on Quiet Form I and
Sunlit Mosaic I confirmed the EUR 49.99 price, enabled add to cart,
selected-size gallery filtering, and the 50.8 x 61 cm true-scale diagram. The
12 extension families remain Draft; no order was placed.

## [2026-08-11] catalog | Strengthened size-release safeguards

Restored the default 16 x 20 activation path's truthful two-size description
update while keeping 20 x 24 activation on the three-size copy. A 20 x 24
transition now requires the earlier 16 x 20 variant to remain Active, and the
production catalog audit requires exactly three approved Active variants and
the exact seven READY images per live print. Focused regression tests cover the
prerequisite, both description paths, and the seven-image invariant.

## [2026-08-11] storefront | Added concise stories to original-art shop cards

Added one distinct 10-18 word editorial story for each of the 15 live original
prints. The text is stored with the authoritative artwork metadata and appears
on the all-products and capsule shopping grids; homepage, related-product,
cart, search, and recently viewed cards keep their compact treatment. Focused
tests enforce complete coverage, uniqueness, punctuation, and the mobile copy
length limit. No Shopify catalog state was changed.

## [2026-08-11] storefront | Added the warm liquid-glass interface layer

Introduced shared paper- and mineral-tinted glass tokens across navigation,
buttons, product purchase controls, gallery controls, collection filters, cart
and mobile drawers, account/search surfaces, product cards, and reviews. Home,
collection, and story routes extend the same visual language without changing
catalog or Shopify data behavior. Coarse-pointer devices avoid expensive fixed
blur, while reduced-transparency and no-backdrop-filter fallbacks preserve
contrast. Corrected the mobile sticky add-to-cart cascade so the existing bar
now appears as an inset glass control on small screens.

## [2026-08-11] catalog | Published clean sofa imagery for every live size

Expanded the warm-neutral sofa pipeline from one labelled 16 x 20 image to
three clean scenes per artwork: 8 x 10, 16 x 20, and 20 x 24. The 45
deterministic composites preserve the exact artwork, keep only the reference
image's simple height bracket, use relative widths of 1:2:2.5, and apply the
production 5:6 crop to 20 x 24. The guarded Shopify migration uploads and
verifies new media, source identity, gallery order, and exact variant
associations before removing the old text overlay. It orders the three sofa
images after the flat featured artwork and associates each one only with its
matching Size variant. The production audit verifies that mapping. The PDP then
leads with the selected variant image while collection cards retain the flat
artwork. PR #35 deployed the 45 assets and storefront behavior; PR #37 adapted
the guarded source check to Shopify's UUID filename suffix. The live migration
then verified all 15 Active products with ten READY images and three exact
variant associations before removing the 15 legacy text-overlay media records.
The independent original-art audit passed 15/15, and the live Sunlit Mosaic I
PDP was checked at all three sizes.

## [2026-08-11] storefront | Fixed the landing hero on short mobile screens

Changed only the home hero below 768 x 680 pixels to use a compact three-row
grid. The glass navigation, headline and CTAs, enter-shop control, and capsule
note now remain separated on short devices such as 320 x 480 and 320 x 568,
while the established 390 x 844 composition is unchanged. Added focused
regression coverage; no catalog or Shopify data changed.

## [2026-08-11] storefront | Guard-safe "From" pricing and three-size copy

Product cards across the storefront (grid cards, homepage art preview, search
results, cart cross-sell, recently viewed) now show "From €29.99" when a print
sells at more than one released price, instead of a flat minimum that hid the
16 × 20 / 20 × 24 sizes. The shared `app/lib/productCardPricing.ts` derives
the floor from `availableForSale` variants, falling back to raw
`priceRange.minVariantPrice` only when the sample holds no purchasable
variant (fully sold out, or no variant data — this fallback is why the
search fragment fetches `priceRange`). Because staged-but-unreleased size
variants sit in `priceRange` min/max at full price, a staged size can never
set the floor or create a "From" range while any released variant exists;
the same released-only rule now drives the JSON-LD offers in `app/lib/seo.ts`
(product AggregateOffer bounds and collection ItemList prices). Recently-viewed
snapshots switched from the selected variant's price to the released floor
(storage key bumped v2→v3, mirroring the PR #26 invalidation; the stored
range flag ages out after 14 days so a later size pause cannot keep a stale
"From" prefix alive). Sitewide copy
that still described the catalog as 8 × 10-only was updated (our-story meta +
format fact, homepage capsule note, Quiet Form editorial), the first-order
runbook now covers all three SKUs and prices, and the dead flat-price
`ProductItem` component was removed. PDP, cart line, order history, and
analytics prices remain exact-variant. No catalog or Shopify data changed.

## [2026-08-11] storefront | Redesigned the living edit as curated in-situ scenes

The homepage editorial no longer substitutes Shopify product images into its
slots. The homepage-editorial collection override and best-selling fallback
meant the section showed three raw same-capsule print files (latterly the
three Sunlit Mosaics) cropped to 5:6/5:4 and colliding where the lead figure
(span 7) shared column 7 with the supporting grid. It now always renders the
three styled art-in-room photographs shot for the section (Quiet Form sofa,
Patina Blue stoneware, Sunlit Mosaic table), each linking to its capsule
landing page; the lead spans six columns so nothing overlaps, the closing
landscape photo keeps its native 5:4, media get a hairline border, and the
mobile stack shows one scene per row with the landscape image full-width.
The editorialCollection query, its loader plumbing, and the products prop
were removed; the homepage query is one collection lookup lighter.

## [2026-08-14] storefront | Aligned delivery promises with documented Prodigi estimates

The EU-first shipping rewrite (2b7a7c2) promised windows the fulfilment docs
contradict: a Cyprus 3–5 tier with no source (Prodigi Standard is EU 5–10),
"across Europe/elsewhere" coverage checkout refuses (ship-to is EU-27 + US),
dispatch in 1–3 business days ignoring the 24-hour auto-release hold, and
estimates with no after-dispatch basis while the footer-linked shipping
policy still said US-only 7–15. Shipping windows now live as constants in
app/lib/storefrontBasics.ts and render on the PDP chip and Shipping row as
dispatch 2–4 business days plus EU 5–10 after dispatch. Live Shopify
Markets (Storefront API availableCountries, 2026-08-14) enable 15 EU
countries only — no US, no GB — so US delivery claims were dropped
everywhere and the shipping-policy draft was rewritten to match (EU-only
destinations, 15-business-day investigation threshold); it must be
re-pasted into Shopify Admin. Runbook step 5 cross-references the same
windows, and the new fulfillment wiki page maps every surface that states
a promise, including the live-Markets check. The PDP also dropped the
taxes/Shopify trust copy (buy-box note, Shopify assurance bullet, Checkout
details row) at the owner's request, and the market/currency selector from
PR #43 was removed from the site header and the homepage cinematic header
(component, root-loader availableCountries query, and CSS deleted; the
/locale action and markets.server verification logic stay for any future
re-introduction).

## 2026-08-18 - Karina of Time journal

The blog index gained its designed identity: "Karina of Time" (Greek
καρίνα = the keel; wordplay is intentional). A Shopify blog with
handle `karina-of-time` was created in Admin (comments disabled, meta
description set). `/blogs/karina-of-time` renders a masthead with the
Greek lexicon line, a slowly revolving 3D ring of covers (progressive
enhancement: flat scroll-snap row on <=820px, reduced motion, and no-JS;
pauses on hover/focus), an issue ledger (articles numbered newest-highest),
and a mailto "request the next issue" foot (no marketing-consent backend
exists in the storefront env - a proper email-capture integration remains
a roadmap item). Empty state seats ten capsule plates in the ring linking
to `/collections/all?capsule=<slug>`; the index stays noindex until
articles exist. Article pages got the matching editorial treatment plus
buildSeoMeta/Article/Breadcrumb JSON-LD. Header nav gained "Journal",
footer nav "Karina of Time", llms.txt a journal entry. Other blog handles
fall back to the plain skeleton rendering.

Same day, the index gained a breathing aura background: large grainy
radial-gradient blobs (CSS keyframe transforms only) fixed behind the
whole page, crossfading between chapter-derived tints (ink indigo at the
masthead, linen parchment behind ring/ledger, clay at the foot) via an
IntersectionObserver that flips `data-palette` as `[data-chapter]`
sections straddle the viewport midline. Tints are luminosity-tuned
relatives of the paintedShader palettes (raw ink hexes read as mud over
paper). The hero got min-height 62svh so ink owns the opening at rest.
Reduced motion keeps the static tint without breathing. Verification
note: Lenis reverts programmatic window.scrollTo jumps — verify scroll
behavior with real wheel events, not scrollTo.

Later the same day, two owner-directed changes: (1) the masthead became a
full-bleed drifting dusk cloudscape - two procedurally generated cloud
layers (seamless feTurbulence SVG data-URI tiles, translate-only
animation at different speeds) over a near-black-to-amber gradient in
the umber/clay register, paper-white type, film grain, soft landing
onto the page; no stock imagery, reduced-motion gets the static sky.
(2) The mailto "request the next issue" foot was removed - the owner's
rule is that issues publish on the page, there is no email edition -
replaced by a link into /collections/all, and the empty-ledger copy now
ends "It publishes right here."

Final pass the same day: the owner liked the cloudscape and asked for it
across the whole page. The sky is now one absolute background layer
spanning the full journal (near-black masthead, umber middle, amber
horizon at the shop foot), with a third sculpted-billow cloud layer and
the high haze drifting in reverse for parallax. The breathing aura and
its IntersectionObserver palette machinery were removed - the vertical
gradient carries the chapter arc spatially. The page runs light type via
the shared kot tokens; the sky fades to paper just above the site
footer. All states screenshot-verified in a real browser.

Improvement round from an owner interview: sky gained a dark storm-base
layer under sharpened lit billows (more weather, less smoke); the
masthead entrance is staged in pure CSS (eyebrow/title/lexicon/keel/cue
drift in once, reduced-motion skips); the hero shortened to ~54svh so
the ring peeks above the fold; a typewriter "Descend" cue anchors to
#kot-issues (anchor jumps survive Lenis, unlike window.scrollTo); and
the homepage gained a journal teaser card (pocket dusk sky, drifting
billow tile) above the footer in _index.tsx. Owner kept ring
interaction auto-drift-only and the sky journal-only otherwise.

Issue 01 shipped: blog article "Why This Journal Is Called Karina of
Time" (handle why-karina-of-time) created and published Visible in
Admin under the karina-of-time blog - founding-issue content (the name,
what the journal is, the five capsules with links, what comes next),
excerpt, 145-char meta description, and a generated typographic
dusk-cover featured image (scripts/make-issue-cover.mjs, sharp SVG
render; edit labels per issue). The admin author picker only offers
staff accounts, so the article route now shows a date-only byline and
always credits the Organization in Article JSON-LD (no staff names in
public bylines). Verified via direct Storefront API query plus the dev
server: the ring seats "Issue 01" first (plates keep linking to
capsules), the ledger lists it, and the index robots meta flips to
index,follow now that content exists. Admin gotchas: typing thousands
of characters into the article HTML code editor freezes the tab - set
content via the CodeMirror 6 view API (cm-content element .cmView.view
.dispatch) instead; the author/blog pickers are s-internal custom
elements that form_input cannot set.

Mobile ring: the owner asked for the same journal view on phones, so
the min-width gate came off the CoverRing upgrade - every
motion-friendly viewport now gets the 3D ring (cards clamp(150px, 44vw,
190px) under 820px, stage 380px under 720px; the far side clips past
the band edges by design). Reduced-motion and no-JS keep the flat
scroll row. Verified at a true 390px viewport via playwright-core
driving the cached ms-playwright Chromium (the claude-in-chrome window
resize cannot shrink a maximized Chrome, and the hidden Browser pane
cannot screenshot): isRing true on mobile, false under reduced motion.

Mobile polish after owner feedback ("out of proportion, stops when your
hand passes over it, design stops at the edges"): (1) the journal is
now full-bleed - html:has(.kot-root) main gets margin/padding 0 so the
sky reaches the viewport edges (verified skyLeft 0 / skyRight 390);
(2) hover-pause listeners bind only on (hover:hover) and (pointer:fine)

- on touch, pointerenter from a passing finger used to freeze the ring
  because pointerleave never fires; drift now continues after touch
  (-5.8deg/1.6s before and after, desktop hover still pauses); (3) phone
  cards shrink to clamp(132px, 37vw, 165px) with a 330px stage under
  720px, leaving air around the front cover. Verified with a playwright
  suite (verify-polish pattern: sample rotateY over time, synthetic
  pointerenter, bounding-rect edge check).

CSP regression fix, found by an adversarial verification pass: the
custom scriptSrc passed to createContentSecurityPolicy had been reduced
to googletagmanager only, and Hydrogen has no default scriptSrc to merge
custom values into (unlike connectSrc/styleSrc/defaultSrc) - so
production served script-src with neither self nor cdn.shopify.com.
That CSP-blocked the consent privacy banner on every page (EU visitors
could never grant consent; analytics silent) and intermittently blocked
Oxygen-served lazy chunks. CSP_GOOGLE_SCRIPT_SRC became CSP_SCRIPT_SRC
with self + cdn.shopify.com + googletagmanager; csp.node-test.mjs now
asserts all three. Verified against the dev server with an
oxygen-buyer-country DE header: served header carries the three sources
plus nonce, zero CSP violations on /, /collections/all, and the
journal, the banner script loads 200 from cdn.shopify.com, and the
cookie-consent banner renders with Accept/Decline controls
(screenshot). Live before-evidence: production script-src header
contained only googletagmanager plus nonce.

## 2026-08-21 - Classic frame release

Released `classic-framed-art-print-16x20` as the first Art for Everyday Living
extension. In Prodigi, all five art variants were verified as automatically
fulfilled by `GLOBAL-CFP-16X20` with Natural frames, EMA 200gsm paper, no mat,
Perspex glazing, Excellent image quality, and Standard shipping. The owner
approved EUR 99 and waived the physical sample for this family. Shopify is
Active and published only to `Clara Mendes` and `Clara Mendes Headless`; the
storefront flag is now true, exposing the frame and Everyday collection while
the other eleven extension families remain gated.

Sources: [Catalog and products](modules/catalog-and-products.md),
[Art for Everyday Living](../art-product-extensions.md).

## 2026-08-24 - Accurate classic frame previews

Replaced the five Classic Framed Art Print previews that depicted a thick
brown frame and white mat. The new deterministic mockups use Prodigi's official
Natural classic-frame blank around the unchanged 1120 x 1400 Shopify artwork,
with the real 16:20 opening, published 20 mm frame-face proportion, and no mat.
Source digests, preview dimensions, and exact artwork pixels are now tested.

Sources: [Catalog and products](modules/catalog-and-products.md),
[Art for Everyday Living](../art-product-extensions.md).

## 2026-08-24 - Framed art storefront discovery

Added a direct Framed Art path to the primary, mobile, home, footer, and shop
navigation, plus an image-led homepage feature using the supplier-accurate
Natural/no-mat preview. The five sequence-one print PDPs now offer only their
exact matching framed variant; the other ten prints show no substitute. The
framed PDP states that artwork and frame arrive together, links back to the
exact unframed print, and distinguishes its single 16 × 20 size from the
unframed 8 × 10, 16 × 20, and 20 × 24 choices. Product cards and the framed
gallery now filter out the superseded brown-frame/white-mat media.

Sources: [Catalog and products](modules/catalog-and-products.md),
[Art for Everyday Living](../art-product-extensions.md).

## 2026-08-24 - Frame-only correction

Reversed the complete framed-print release after the owner clarified that the
separate product must sell framing only in the same three sizes as the prints:
8 × 10, 16 × 20, and 20 × 24 in. Shopify product
`classic-framed-art-print-16x20` was returned to Draft and unpublished from the
`Clara Mendes` and `Clara Mendes Headless` catalogs; its Hydrogen release flag
is false and framed-print homepage/catalog claims were removed. Prodigi's
`GLOBAL-CFP` family includes a fine-art print, so it cannot fulfill the corrected
frame-only offer. The replacement remains gated pending a frame-only
fulfillment source and approved price for each size.

Sources: [Catalog and products](modules/catalog-and-products.md),
[Art for Everyday Living](../art-product-extensions.md).

## 2026-08-31 - Wall Sets: buy the complete gallery wall

Made the curated three-print walls purchasable in one action. The five
capsule landing pages and two new mix gallery pages (The Terracotta
Thread, Ink & Cream) mount a WallSetPurchase module: one size for the
whole wall, summed price, three cart lines in a single submit, and a free
generated hanging-guide PDF (`/api/hanging-guide/<slug>-<size>.pdf`).
Print PDPs link into the wall(s) they hang in; the `wall-art-sets-of-3`
page relates to both mixes; both mix pages joined the custom sitemap. No
new Shopify products, no flags, no price changes — the module withholds
itself unless every member print passes the catalog allowlist with a
released Unframed variant. pdf-lib gotcha recorded in the guide route:
fontkit ligature substitution mis-advances fl/fi pairs, so ligatures are
disabled at embed time.

Sources: [Routes and pages](modules/routes-and-pages.md),
[Catalog and products](modules/catalog-and-products.md).

## 2026-08-31 - First Light: the second personalised product

Built the First Light birth poster on the Your Sky engine, staged dark
behind `PERSONALISED_RELEASE_FLAGS['first-light-birth-poster']`. A
parallel `app/lib/natal/` module (params/products/scene/svg/pdf) renders a
star-chart medallion of the birth sky over the child's name, birth
details and an optional free-text line; a blank time draws the chart for
local noon and prints no time. Shared plumbing now dispatches by a
`_kind` cart-attribute discriminator: sky lines are `_v` without `_kind`
(the sky codec refuses natal lines outright), the cart signer and the
orders/paid fulfilment builder route each kind to its own codec, variant
table and print route (`/api/natal-print/<token>.pdf`), and mixed
sky+natal orders build one Prodigi order. Prodigi SKUs and prices mirror
the sky's exactly. The PDP mounts configurators per handle, nav entries
are now per released handle, and `docs/your-sky-release.md` §8 carries
the go-live steps — First Light follows only after Your Sky's first live
order. Local QA: `scripts/natal-render-local.mjs`.

Sources: [Catalog and products](modules/catalog-and-products.md),
[Fulfillment](modules/fulfillment.md),
[Routes and pages](modules/routes-and-pages.md).

## 2026-08-31 - Frame-only mapping claim corrected

Audited the undocumented 2026-08-24 "Build frame-only product in three
sizes" commit, which rebuilt the classic-frame manifest record as the
three-size Natural Classic Frame and staged its storefront behind the
false release flag, but claimed a Prodigi mapping of "GLOBAL-CFP
exact-size family with blank removable insert" at `verified-dashboard`
status. The claim fails on every check: no wiki entry or dashboard
evidence exists, Prodigi's public catalogue shows plain
`GLOBAL-CFP-<size>` SKUs always include a fine-art print (the "classic
frame blanks" download is mockup imagery, not a physical insert), and the
live Shopify record is still the retired five-variant framed print
(Draft, `Prodigi Mapping Pending` / `Cost Gate Pending` tags,
admin-verified today). The genuine frame-only source is Prodigi's
Backloader frames range - `GLOBAL-CFP-<SIZE>-BACKLOADER`, the same
classic frame sold without a print, Natural available, UK/EU/US. The
manifest now records that family as a `candidate` mapping with the
unverified per-size costs removed; docs, wiki and README were reconciled.
Release stays blocked on dashboard confirmation of the three exact
backloader sizes and EUR costs plus owner approval of the source and
retail prices (current 32.50/50.00/64.29 EUR are cost-plus placeholders,
not owner-approved). No flags were flipped.

Sources: [Catalog and products](modules/catalog-and-products.md),
[Art for Everyday Living](../art-product-extensions.md).

## 2026-09-01 - Backloader dashboard readback

Ran the frame-only mapping readback with a fresh Prodigi dashboard login.
The Backloader family (frame only, no print) lists 23 variants; inch sizes
run 6x8 through 30x40 but include neither 8x10 nor 20x24.
`GLOBAL-CFP-16X20-BACKLOADER` is verified end to end: EUR 18.00 wholesale,
72h lead, UK/EU/US labs, eight order-level frame colours including
Natural, and it is selectable in the Shopify channel SKU picker next to
the print-inclusive `GLOBAL-CFP-16X20` (From EUR 40.00 - the source of
the bogus "40.00" cost recorded on 2026-08-24). The order flow demands an
uploaded logo or blank face-plate image at 300dpi, which the committed
blank JPG assets match - the "blank removable insert" concept was real,
only its SKUs and sizes were wrong. Manifest and docs now record the
16x20-only verification and per-size unavailability. Release stays
blocked on an owner decision for the 8x10 and 20x24 sizes (change range,
substitute 6x8/11x14 and 18x24/20x28, or another supplier) plus retail
price approval. No mappings were changed and no flags were flipped; a
test basket item was added and removed during verification.

Sources: [Catalog and products](modules/catalog-and-products.md),
[Art for Everyday Living](../art-product-extensions.md).

## 2026-09-02 - Cards release review fixes and calendar roll hardening

A post-merge code review of PRs #62 (greeting card + postcard release) and
#63 (calendar re-pointed at 2027) found and fixed: the released cards
rendered a garbled lede/meta description (curated copy added, card types
added to the spec-sheet lede rule, sync description HTML now newline-joined);
the shop type filter never offered Cards/Postcards (tabs now derive from the
released families); the Google audit still asserted every extension Draft
(flag-aware); the extension sync guarded only by the storefront flag (it now
reads live status first, refuses to run while a manifest previousHandles
entry is still live, and skips any non-Draft product); the extension audit
never checked SKUs/option values (it does); the calendar rename script sent
an invalid top-level sku and reported success on a partial run (rewritten:
by-id, idempotent, self-verifying, SEO + alt included); the retired
clara-mendes-art-calendar-2026 handle had lost its sitemap stripping
(previousHandles are now retired handles); the empty Everyday collection
was kept in the sitemap (gated on EXTENSION_COLLECTION_POPULATED until the
owner assigns the cards in Admin); and Budget shipping is untracked, which
the PDP and footer now say for cards/postcards. The edition year now lives
in one manifest field (edition) shared by sync, audit, rename and the
Python preview via scripts/lib/extension-product.mjs. Rename still pending
on the failed Admin API credential exchange (open question).

Sources: [Catalog and products](modules/catalog-and-products.md),
[Art for Everyday Living](../art-product-extensions.md),
[Open questions](open-questions.md).

## 2026-09-01 - Your Sky guided-refinement design approved

Recorded the owner-approved Your Sky refinement before implementation. The
selected single-page design uses the existing three sky themes, six Shopify
variants, preview engine, signed cart attributes, PDF route, and Prodigi
pipeline. It adds a mobile-first product hierarchy, style and finish preview,
accessible place search with recovery states, validated same-tab draft
persistence, preview-readiness purchase gating, and a final order summary.
Prices, SKUs, fulfillment mappings, checkout, and First Light's release state
remain outside scope.

Sources: [Catalog and products](modules/catalog-and-products.md),
`docs/superpowers/specs/2026-09-01-your-sky-refinement-design.md`.

## 2026-09-02 - Your Sky guided refinement implemented and locally verified

Implemented the approved Your Sky configurator refinement and verified the
complete customer path locally at 390 x 844 and 1440 x 1000. The 132-test Node
suite passes, along with React Router type generation, TypeScript, ESLint with
zero errors, the Hydrogen production build, and the standard-route check.
Browser coverage confirmed all three styles, all three finish presentations,
both sizes and prices, keyboard place selection, empty/error/retry search,
same-tab draft restore and reset, exact preview readiness, responsive hierarchy,
and fixed-header-safe completion links.

A personalised 20 x 24 in Natural frame line added to cart at EUR 129.99. The
cart showed the customer-visible Title, Style, Place, and Date summary together
with Size and Finish, and Shopify Checkout loaded the correct one-item total;
verification stopped before payment and the test cart line was removed. The six
Shopify SKUs, product prices, signed canonical payload, PDF geometry, Prodigi
mappings, fulfillment toggles, checkout integration, and First Light release
state were not changed. Production deployment still requires the controlled PR,
CI, merge, and live URL verification.

Sources: [Catalog and products](modules/catalog-and-products.md),
`app/components/SkyConfigurator.tsx`, `app/routes/products.$handle.tsx`,
`scripts/skyConfigurator.node-test.mjs`.

## 2026-09-02 - Your Sky guided refinement released

Squash-merged PR #64 as `300c87d`. The exact main workflow `33600009023`
passed validation and deployed to Oxygen. Fresh production checks at
`https://shopclaramendes.com/products/your-sky-star-map` used desktop Chrome
152 at 390 x 844 and 1440 x 1000 and confirmed the mobile product-first
hierarchy, desktop three-column composition, keyboard place selection, draft
restore/reset, style switching, size/finish retention, Ready to print review,
signed add-to-cart, and standard Shopify checkout handoff.

Checkout displayed Title, Style, Place, Date, `20 x 24 in / Natural frame`, and
the EUR 129.99 total. Verification stopped before payment; the test cart line
and saved draft were removed. The release made no Shopify Admin, Prodigi,
pricing, SKU, mapping, fulfillment-toggle, PDF-geometry, checkout, or First
Light release-state changes.

Sources: [Catalog and products](modules/catalog-and-products.md),
[PR #64](https://github.com/Tassos801/Clara-Mendes/pull/64),
[main workflow 33600009023](https://github.com/Tassos801/Clara-Mendes/actions/runs/33600009023).

## 2026-09-02 - Your Sky feature page merged with the guided refinement

`fable/your-sky-feature-page` (PR #67, stacked on #66) merged `origin/main`
after PRs #64/#65 landed. `SkyStudio` now drives the refined `SkyConfigurator`
(`finish` / `initialTheme` / `onStatus`) and mirrors the product page's sky
composition — preview, personalise, style, size and finish, review, buy — on a
linen stage inside the page's night studio section. The product route keeps
main's refined buy panel plus this branch's shared `ProductPrice` /
`VariantOptions`, the feature-page 301 and the letter-post copy. Verified on
the dev server: place → date → "Ready to print" → review → add to cart carries
the signed attributes; 135 tests, lint, typecheck and build green.

Sources: [Catalog and products](modules/catalog-and-products.md),
[PR #67](https://github.com/Tassos801/Clara-Mendes/pull/67).

## 2026-09-02 - Brand film: Introducing Clara Mendes

Added a silent 45-second launch film built with Remotion in `video/`
from the storefront's own mockups and EB Garamond, modelled on the
register of Anthropic's Fable 5.1 announcement (captions stand in for the
presenter, prints for the props). The 6.6 MB web encode and the poster are
hosted on Shopify Files; `app/lib/brandFilm.ts` holds the CDN URLs and
`app/components/BrandFilm.tsx` embeds the film on `/our-story` between the
hero and "The collection" (muted, looping, poster only under
prefers-reduced-motion). Verified: eighteen stills reviewed and the room
crops re-tuned so every print stays whole; `check-render` passed on both
encodes (45.000 s, 1920 x 1080, 24 fps, no audio); CDN HEAD 200 for the
MP4 (6,612,751 bytes, video/mp4) and the poster (image/jpeg); dev server
on desktop and mobile shows the section with the CDN sources, playback
advancing while the tab is visible, and the reduced-motion branch
removing autoplay. Gotchas: the Admin client-credentials exchange now
returns "OAuth error invalid_request" so `scripts/upload-brand-film.mjs`
could not run (owner: refresh SHOPIFY_CLIENT_ID/SECRET); the admin's
"Upload from URL" rejects MP4s; an injected-file upload from the browser
extension wedges for video, so the MP4 was uploaded by hand through
Admin > Content > Files. Chrome pauses muted video in hidden tabs, which
is not a site bug. YouTube upload deferred by the owner.

Sources: [Brand Film](modules/brand-film.md), `docs/brand-film.md`,
`docs/superpowers/specs/2026-09-02-brand-film-design.md`.

## 2026-09-02 - Brand film moved to the homepage

At the owner's request the film now sits only on the homepage, between
"Original work, ready to live with." and the capsule carousel
(`<BrandFilm className="home-film" chapter="clay" />`); the Our Story
embed and its route-scoped CSS were removed. `BrandFilm` takes a spacing
class and chapter, and its video/caption styles are global in
`app/styles/app.css`. The caption uses the ink muted token (the white
hero token made it unreadable on paper, fixed in #69).

Sources: [Brand Film](modules/brand-film.md).

## 2026-09-02 - Homepage refined around the film

Owner review of the live homepage: the film ran edge to edge and the
"Ready now" block showed the star map beside two near-identical Quiet
Form cards, stacked screen-tall on mobile, with a proof row repeating
the trust band. Changes: the film now follows the trust band as the
introduction (`.home-film`, max-width 1240px, centred, eyebrow "The
film"); "Start with an original piece" shows one print per temperament
(`FEATURED_PRINT_HANDLES`: Quiet Form I, Patina Blue I, Midnight Garden
I, picked from the original-art query with a fallback to best sellers)
with new copy and no proof row; on mobile the trust band is one compact
row, the three prints sit in a horizontal snap rail, and the collection
eyebrow is "The collection" so it no longer wraps into the heading.
Verified on the dev server at desktop and 375px: film after
`.home-trust-band`, before `.home-shop-accelerator`; three print cards;
no console errors after a clean load. The blank band after the capsule
carousel on mobile is the Living Edit reveal animation, not layout.

Sources: [Brand Film](modules/brand-film.md), `app/routes/_index.tsx`,
`app/styles/app.css`.

## 2026-09-02 - Your Sky teaser on the homepage

Added `app/components/YourSkyTeaser.tsx`, mounted after the capsule
carousel and before the Living Edit (`data-chapter="ink"`). It reuses
`YOUR_SKY_PAGE` from `featurePages.ts` (headline, sub, price line, CTA
"Design yours" to `/your-sky`, and the framed hero print) so the copy
has one source of truth. Styles live in `app/styles/app.css`
(`.sky-teaser*`): the feature page's night palette and radial gradient,
a star-coloured CTA, the print masked into the band on desktop, and on
mobile the print first (4:3 crop on the frame) above the copy. Verified
on the dev server: section order carousel → teaser → editorial, CTA and
figure link to `/your-sky`, hero image served 200, no console errors
beyond the dev websocket noise; mobile screenshot reviewed.

Sources: [Brand Film](modules/brand-film.md), `app/lib/featurePages.ts`.

## 2026-09-02 - Your Sky: three conversion fixes

From the owner's "how can we improve Your Sky" review, the three
highest-leverage fixes were built: (1) **occasion presets** — each card
under "For the nights worth keeping" now carries a `preset` in
`featurePages.ts` (title + local time), dispatches `SKY_PRESET_EVENT`
(`configuratorState.ts`, validated by `normaliseSkyPreset`) and jumps to
`#sky-place`; the configurator listens, fills title and time, marks the
draft touched and focuses the place field. (2) **Compact sticky preview on
mobile** — the preview is sticky below the header at ≤767px and collapses
to a 64px strip (`.sky-preview--compact`) once pinned, measured on scroll
with a 60ms throttle, so the inputs stay visible while the map keeps
updating. (3) **Style swatches show the real map** — `scripts/generate-your-sky-images.mjs`
now also renders `style-{linen,midnight-garden,quiet-form}.webp` (the
example sky on each plate, 320px) and the picker uses them instead of
bare plates; step numbers run 1–4 (Personalise, Style, Size and finish,
Review and buy). Tests: `scripts/skyPreset.node-test.mjs` (139 total
passing); lint and typecheck green. Dev-verified at 375px: clicking "The
morning she was born" sets title/time 06:40 and focuses the place field;
the preview compacts at the form and expands back at the top; swatches
load; desktop untouched (sticky column, never compact). Not changed: the
"30-day returns" chip on a personalised product — the refund policy has no
personalised-goods clause, so this is an owner policy decision.

Sources: `app/components/SkyConfigurator.tsx`, `app/components/SkyStudio.tsx`,
`app/lib/sky/configuratorState.ts`, `app/lib/featurePages.ts`,
`app/routes/your-sky.tsx`, `app/styles/app.css`.

## 2026-09-02 - Your Sky: wall mockup, share link, sky facts

Second round from the Your Sky review. (1) **On the wall** — the preview
gains a Print / On the wall toggle; the wall view places the live map on
the empty sage wall from `backdrops/our-story-light.jpg` at approximate
scale for the chosen size (19% / 40% of the wall) and finish (natural or
black frame padding), with a note line. (2) **Copy link** — when the
design is ready the toolbar offers "Copy link"; `buildSkyShareUrl` merges
the canonical sky query into the current search (size and finish travel
with it) and `parseSkySearch` restores a shared link on mount ahead of
the session draft, so a customer can send a draft sky and the recipient
lands on the same design. Variant option links already preserve the
search, so switching size keeps the sky. (3) **Sky facts** —
`app/lib/sky/describe.ts` names the Moon's phase (hemisphere-aware) and
lists planets above the horizon under the preview, e.g. "Waxing gibbous
moon · Mercury, Mars and Jupiter above the horizon". Tests:
`scripts/skyShare.node-test.mjs`, `scripts/skyDescribe.node-test.mjs`
(145 total). Dev-verified at 375px and 1440px with a share URL: fields
restored, status "Ready to print", copy label flips to "Link copied",
wall view renders with the size/finish classes and the footer wraps on
mobile. Not built: a gift note — `signSkyCartLines` re-encodes sky lines
to the canonical attributes, so a note needs its own signed attribute
plus a Prodigi packing-slip PDF; scoped as a separate change.

Sources: `app/components/SkyConfigurator.tsx`,
`app/lib/sky/configuratorState.ts`, `app/lib/sky/describe.ts`,
`app/styles/app.css`.

## 2026-09-02 - Your Sky: gift note on the packing slip

Third round from the Your Sky review. The review step gains an optional
gift note (200 characters, four lines). It travels as a visible `Gift
note` line attribute — so it shows in the cart drawer, checkout, order
emails and admin — with its own HMAC in `_gift_sig`; `signSkyCartLines`
normalises and signs it beside the artwork attributes for both the star
map and the birth poster, and never folds it into `_sig`. The paid-order
webhook verifies every note, deduplicates across lines and sets Prodigi's
order-level `packingSlip.url` to `/api/sky-slip/<token>.pdf`, a signed
token that carries the order name and the note; the route renders an A4
sheet (EB Garamond italic, note centred, order name and shop address at
the foot, no prices) on demand, so nothing is stored. A missing or bad
gift signature is a `problem` like a bad artwork signature. The font
loader moved to `app/lib/sky/fonts.server.ts`, shared by the print and
slip routes. Tests: `scripts/skyGift.node-test.mjs` (normalisation,
cart signing incl. natal lines and forged signatures, webhook slip token
round-trip, dedupe, tamper, A4 render, word wrap). FAQ "Can it be a
gift?" now mentions the note. Not yet exercised against Prodigi's
sandbox — the first real gift order is the first check that the lab
fetches and prints the slip.

Sources: `app/lib/sky/gift.ts`, `app/lib/sky/slip.server.ts`,
`app/lib/sky/cartLines.server.ts`, `app/lib/sky/fulfilment.ts`,
`app/routes/api.sky-slip.$token[.pdf].tsx`, `app/components/SkyStudio.tsx`.

## 2026-09-02 - Your Sky mobile fixes after the owner's "buggy on mobile"

A fresh adversarial verifier reproduced three phone defects on the live page:
the compact sticky preview shrank its own in-flow height while pinned, so
Chrome's scroll anchoring toggled it every scroll tick (scrollY bouncing by
~445px); the pending-action anchors landed the Place field under that strip;
and the place list reopened for ~200ms after a pick (the search effect
re-ran on `place.label` with the stale debounced query). Fix: on phones the
preview stays in normal flow and a fixed `.sky-preview-strip` (plate
thumbnail, status, place, "View") stands in once it has scrolled out above,
measured per frame with a timer fallback — no layout change, so nothing to
re-anchor; anchored fields clear header + strip (`scroll-margin-top`); the
pending actions, the strip and the occasion cards scroll explicitly (a bare
hash link is inert when the hash already matches); the search effect bails
while the input shows the chosen label and a pick aborts in-flight requests.
Self-checked on the dev server at 375×812: scrollY stable across samples,
strip 70–139px, anchored inputs at 156px with the input as hit target, list
never reopens after selection. Tests 152/152.

## 2026-09-03 - Brand film: a play control instead of autoplay

Owner: "add an elegant play button on the video". The homepage film no
longer autoplays or loops. `BrandFilm` shows the poster with a play control
on top: `.brand-film-control` covers the frame, a paper ring on dark glass
with a slow breathing halo, "Watch the film" beneath, a soft vignette over
the still. One tap plays the film inline (muted — it has no sound); while
it runs the cluster fades out and the frame stays the pause target (a
"Pause" pill appears bottom-right on hover); a tap pauses ("Resume"); at
the end the poster returns with "Watch again" (`load()` after `ended`).
States idle / playing / paused / ended ride `data-film-state`; reduced
motion drops the halo and the scale transitions; coarse pointers drop the
backdrop blur. `scripts/brandFilm.node-test.mjs` pins the CDN sources and
the no-autoplay invariant. Checked on the dev server: desktop 1920 (idle,
playing with the hover hint, ended → "Watch again") in the owner's Chrome
and 375×812 (idle, paused → "Resume") in the Browser pane; the pane's
event log ran play → seek → end → `ended` → poster reload. Gotcha: the
owner's Chrome tab sat behind the desktop app (`visibilityState=hidden`),
so Chrome itself paused the muted video ~10 ms after `play()` — not the
component; the visible pane played through. Tests 154/154, lint and
typecheck clean.

## 2026-09-11 - Bug sweep: search, cart rejections, redirects, tokens

Owner: "improve the code and fix bugs on my shop". Three read-only audits
(routes/server, client components, Your Sky/fulfilment) plus live checks.
Fixed and verified on the dev server (174 tests, lint and typecheck clean):
`/search` no longer 500s on a bad cursor or `direction=previous` (live repro:
HTTP 500 on `?cursor=garbage`) — the loader's `.catch` was attached to a
promise nobody awaited; a sold-out add-to-cart now shows Shopify's message
under the button instead of opening the drawer on a €0.00 quantity-zero line
(Shopify reports stock through `warnings`, not `userErrors`; the action drops
the empty line); quantity, remove, discount and gift-card forms surface
errors; `isLocalPath` rejects the tab/backslash open redirect; paginated
loaders redirect a bad cursor to page one; sitemap children validate params,
link articles under the journal and drop redirecting collections; wrongly
cased product handles 301; drawers close on history navigation and their
scrims carry `data-lenis-prevent`; gtag commands are pushed as `arguments`
objects (consent mode was silently ignored); review dates format in UTC;
review photo previews are revoked only on unmount; the wall-set add opens
the drawer; the sky configurator names an out-of-range date instead of
"Charting your sky…" forever and keeps share-link drafts; print/slip tokens
are signed over a purpose so the cart `_sig` cannot fetch the print PDF
(verified: forged token 404, minted token 200); the webhook acknowledges
Prodigi 4xx instead of exhausting Shopify's retries; blank recipient fields
are omitted; blank coordinates are rejected. Not done: durable "needs
attention" flagging (Admin API), natal typeahead re-open guard (product dark),
wall-set optimistic `selectedVariant`.

Verifier round (same day): FAIL on one criterion — a cart carrying an
inapplicable discount code made every later add look refused, because Shopify
re-attaches a cart-level `DISCOUNT_NOT_FOUND` warning to each mutation and the
forms showed every warning. The action now returns only warnings relevant to
the submitted change (`relevantCartWarnings`, tested), mutations return a
fuller cart fragment (`CART_MUTATE_FRAGMENT`: attributes, line ids and
variants), and the webhook acknowledges only Prodigi 400/409/422 so an auth
failure keeps Shopify's retries. Self-checked on the dev server after the
fix; not independently re-verified.

## 2026-09-18 - Sci-fi & Cinema artwork and Shopify staging

Created four new Draft products with READY artwork images and one zero-stock,
tracked unframed 8 × 10 variant each at EUR 29.99. Scoped import and readback
verified all four Drafts plus unchanged records for the 29 existing products.
Prepared four WebP review previews and four resized 2400 × 3000 RGB JPEG
candidates with 300-DPI metadata, while retaining and hash-checking the
1122 × 1402 PNG originals. Added the independent design manifest and staging
runbook. No storefront filters, existing product records, supplier mappings,
inventory availability or publications were changed. Native-resolution and
new-SKU fulfillment limitations are recorded in the runbook.

## 2026-09-18 - Sci-fi & Cinema storefront release preparation

Added per-print release flags, staged-handle sitemap exclusion and a shop
filter that appears only after the first verified member releases. All four
flags remain false. Partial releases use only approved manifest handles; the
five legacy capsules and their landing pages remain unchanged. Added behavior
checks for staged exclusion and partial release. Provider dashboard access is
unavailable in this session, and new-SKU mapping and print-file review remain
open. Product-page print details now describe the actual Shopify size options,
with a regression check for a single-size print and the legacy three-size range.
No Shopify inventory or publication changes were made during this step.

## 2026-09-18 - Sci-fi & Cinema Prodigi mapping

Mapped all four new variants in the connected Prodigi channel (channel
products 6103444–6103447) to `ART-FAP-EMA-8X10` with Standard shipping — the
same specification as the fifteen existing 8 × 10 unframed originals. Each
hash-checked 2400 × 3000 JPEG places at 100 % full bleed and rates Excellent;
every row reads "Fulfilled by Prodigi automatically" on a fresh load. Quoted
delivered cost is EUR 15.25 ex tax (Standard, NL to CY). All four Shopify
products remain Drafts and all four release flags remain false. Native source
detail (~140 PPI) and physical print quality remain the open owner decision.

## 2026-09-18 - Sci-fi & Cinema release

Released all four prints with owner approval. Shopify: untracked inventory
with DENY policy (the existing originals' pattern), pending tags removed,
Active, published to the Clara Mendes and Clara Mendes Headless channels only;
Storefront API reads all four as available at EUR 29.99. Storefront: the four
`SCIFI_ART_RELEASE_FLAGS` are true, so the Sci-fi & Cinema shop filter is
live. `isUnreleasedSciFiArtHandle` now takes injectable flags so the staged
state stays covered by tests; the sellable-handle count test includes the four
released prints. Physical print quality is unverified until the first order.

## 2026-09-18 - Standard product pipeline

Replaced the per-collection launch code with one data file and one command.
`data/print-catalog.json` supersedes `data/scifi-cinema-catalog.json`;
`app/lib/printCatalog.ts` supersedes `app/lib/scifiArt.ts` and
`SCIFI_ART_RELEASE_FLAGS` (release is now `released: true` on the entry).
`scripts/product.mjs` replaces the one-off launch-pack scripts with
`status / prepare / stage / handoff / mapped / release / verify`. Checked
against the live Sci-fi & Cinema release without writing to Shopify: `stage`
and `release` dry runs report nothing to do, the generated ProductSetInput is
identical to the payload that created the four Drafts, `prepare` reproduces
the uploaded print JPEG byte for byte, and `verify` passes 25/25 on
shopclaramendes.com. `stage --apply` and `release --apply` have not yet run
against Shopify from this script; automatic publishing additionally needs
`read_publications` + `write_publications` on the Admin token and falls back
to printed Admin steps without them. Runbook: `docs/add-products-runbook.md`.

## 2026-09-22 - Sci-fi listing expansion

Four Sci-fi & Cinema prints gained five-image galleries (flat artwork plus
four art-directed room scenes, exact art composited with Sharp) and refined
copy, verified READY in Shopify. 16×20 and 20×24 variants were created on the
live products at €39.99 / €49.99, tracked at zero, so they show as
unavailable until `release --apply`. Pipeline gained `releasedSizes`,
`expand` and `media`. Prodigi mapping of the eight new variants was blocked
on the day: Prodigi's image library left every upload at "Processing" for
hours (the runbook records the fallbacks tried). PR #81 merged and deployed.

## 2026-09-22 - Print pipeline room-media preflight

The `product` command now has a `rooms` step with per-print selection and
`status` reports whether each room set matches the current artwork,
backgrounds, and generated images. `media` checks the image hash manifest
before Shopify writes, accepts the intended Draft-to-release sequence, and
verifies the product status did not change. The add-products runbook now includes
the complete four-room catalog template.

## 2026-09-22 - Light & Silence photography-inspired collection

Added five original AI-generated monochrome nature compositions through the
print catalog, exported all three existing print sizes, and generated 20 room
scenes. The collection remains `released: false` pending Shopify Draft staging,
Prodigi mapping, and owner review of native image detail (140.2, 70.1, and
56.1 PPI for the three sizes). Source PNGs are tracked for repeatable export.
The owner approved the three-size prices, source softness, and 20×24 crop
after preview review; physical print quality is still unverified.

## 2026-09-23 - Bug sweep two

Reviewed PRs #80–#82, crawled the live site and audited server and client
code. Fixed: paid star maps or birth posters bought without their signed
properties (a `/cart` permalink) were acknowledged as "no personalised lines"
and never fulfilled — now flagged "needs attention"; a missing print plate
now answers 503 so Prodigi retries instead of printing a flat background;
redirect targets are re-serialised (`toLocalPath`) so a non-Latin-1 path no
longer 500s after the cart mutation; reviews check the product before
uploading, keep the review when a photo upload fails, list newest first
(the PDP reads the first 50), and "helpful" votes only count published
reviews; the reviews Admin API version moves from the retired 2025-01 to
2026-07. Storefront: print-catalog prints get their collection in the
breadcrumb and as "Pair with" companions (`findShopCapsuleForHandle`);
size copy lists only sizes on sale; one-value pickers (Finish: Unframed) are
hidden; a partial option link (`?Size=` without `Finish=`) resolves to the
matching variant; Product JSON-LD with several variants is a `ProductGroup`
with per-variant offer URLs; the PDP remounts per product (quantity and
review drafts no longer carry over); drawers and the zoom view keep Tab
focus inside; blocked sessionStorage no longer crashes Your Sky; blog and
order dates format in UTC (hydration); Google Commerce views count once per
pathname. The Sci-fi & Cinema filter URL is in the custom sitemap with its
own share image; "N capsules · N works" copy derives from the catalog data
(`app/lib/catalogSummary.ts`); `/blogs` redirects to the journal. Pipeline:
`verify` checks `releasedSizes` (staged sizes must be unbuyable), `stage`
no longer aborts on a released print that only needs `expand`, and
`prepare` colour-manages CMYK/greyscale sources instead of embedding their
profile in an RGB file. Dependencies: Hydrogen 2026.4.5, React Router 7.18.4
(production audit now clean), mini-oxygen 4.2.2 and tooling patches.
Open: review spam limits beyond the session cooldown, customer order history
on `/account`, and `SHOPIFY_ADMIN_ACCESS_TOKEN` `write_files` scope for
review photos are owner items.

## 2026-09-23 - Everyday canvas release

Released the 16 × 20 in stretched canvas after the owner waived samples.
Prodigi showed all five variants automatically fulfilled on `GLOBAL-CAN-16X20`
with Acceptable uploaded files and Standard shipping. The Cyprus supplier
quote was €66.45 delivered, against €89 retail before customer shipping.
Shopify was set Active on the Clara Mendes and Clara Mendes Headless channels;
all five Storefront API variants were available and cartable. The manual
Everyday collection gained the canvas, greeting card, and postcard, and its
storefront flag now permits the collection route and sitemap. The large print
draft was kept hidden after a same-format and artwork comparison found its
€49 price duplicated the existing €39.99 original-art variant. The framed
print remains blocked by the prior frame-only owner specification; the fleece
blanket remains below delivered cost in Cyprus.

Source: [Everyday canvas release](../everyday-canvas-release-2026-09-23.md).

## 2026-09-23 - Canvas previews show the wrapped canvas

The five canvas product images showed the art inside an off-white border, like
a matted print, although the Prodigi file is full bleed with a mirror wrap.
`preview_for` in `scripts/prepare-art-product-extensions.py` now renders the
production crop edge to edge plus the mirror-wrapped side (`wrapped_canvas`).
The five regenerated previews replaced the live Shopify media (new images first,
one per Artwork variant, old images deleted after readback).

## 2026-09-23 - Light & Silence released

The five monochrome prints were released in 8×10, 16×20 and 20×24. Their
Shopify Draft ids (staged 2026-09-22 but never committed) were written back by
an idempotent `stage --apply`. The 15 print files were regenerated from the
committed sources, uploaded to the Prodigi image library and mapped per size on
channel products 6133660–6133674 (provider SKU as listed, Excellent, Standard
shipping, automatic fulfilment; read back after reload). `media --apply`
verified the five-image galleries; `release --apply` activated the products,
checked every variant on the Storefront API after the two storefront channels
were included in Admin, and set `releasedSizes`. The owner re-approved all
three sizes despite the 70 PPI (16×20) and 56 PPI (20×24) native detail.

Source: [Light & Silence launch](../light-and-silence-launch.md).

## 2026-09-24 - Your Sky engine: richer sky, layouts, details

Every Your Sky print now draws a soft Milky Way (galactic-plane samples, each
pass one union path so overlaps never stack), magnitude-toned stars with soft
glows on the 25 brightest, constellation lines clipped at the horizon, ringed
planets, a Moon with a lit face and theme-coloured glow, and a double horizon
ring. The engine adds four layouts (`app/lib/sky/layouts.ts`: Classic,
Compass, Full sky, Minimal) and three details (IAU constellation names from
d3-celestial label points, altitude/azimuth grid, time in the details line)
carried as signed `v=2` personalisation; `v=1` canonical strings are
byte-identical so old signatures and tokens verify. Drawing constants live in
`app/lib/sky/style.ts`; both renderers draw the same layers in the same
order, clipped to the disc. The PDF shares ExtGState dictionaries (40 instead
of ~5,400 on the heaviest page). Owner approved the review sheet
(`node scripts/render-sky-review.mjs`). First Light is unchanged apart from a
type-only `opacity: 1` on its stars.

Source: [spec](../superpowers/specs/2026-09-23-your-sky-enhancements-design.md),
[plan](../superpowers/plans/2026-09-23-your-sky-engine.md),
[release runbook](../your-sky-release.md).

## 2026-09-24 - Your Sky: label spacing and two-line titles

Constellation labels are spaced with EB Garamond Regular's real advance widths
(`app/lib/sky/labelMetrics.ts`, generated by
`node scripts/build-sky-label-metrics.mjs`) plus the tracking and 0.25 em of
air each side, instead of a 0.66 em estimate that let pairs such as CORVUS /
CRATER print touching. Two-line titles are capped per layout
(`titleTwoLineMaxSize` in `app/lib/sky/layouts.ts`, passed to `fitTitle`) so
the top line clears the S cardinal and the bottom line clears the subtitle;
one-line titles and First Light are unchanged. Tests: `scripts/skyLabels.node-test.mjs`
(480-sky sweep) and `scripts/skyFit.node-test.mjs`.

Source: [spec](../superpowers/specs/2026-09-23-your-sky-enhancements-design.md).

## 2026-09-24 - Print PDFs embedded WOFF2 fonts

The live-print check after PR #90 found every server-rendered PDF embedding
WOFF2 bytes as a TrueType font program (`wOF2` magic): Shopify's CDN
"imagery" optimisation transcodes `/fonts/*.ttf`. pdf-lib read them for
metrics and embedded them raw, which PDF readers reject. The star-map print,
birth poster, gift slip and hanging-guide routes now share `loadSkyFonts()`
reading `/fonts/pdf/*.bin` (byte-identical TrueType, not transcoded) with a
TrueType magic check and a 503 fallback. No real orders had printed yet.

Source: [release runbook](../your-sky-release.md#print-fonts-2026-09-24).

## 2026-09-24 - Your Sky designer: layouts, details, time slider, living preview

PR 2 of the Your Sky enhancements. Step 2 gains Layout (four swatches in the
chosen colour) and Details switches; drafts and share links carry both. A
time-of-night slider under the map is shaded by twilight for the chosen date
and place and captioned with sunrise, sunset and "dark from" (Sun below
−12°). While it moves, a canvas sketch of the disc stands in for the exact
SVG; other changes crossfade. The style swatches no longer crop (the `height`
attribute had beaten `aspect-ratio`).

Sources: `app/components/SkyConfigurator.tsx`, `app/components/SkyLivePreview.tsx`,
`app/components/SkyTimeSlider.tsx`, `app/lib/sky/twilight.ts`,
`app/lib/sky/timeSlider.ts`, `app/lib/sky/sceneMemo.ts`, `app/lib/sky/sketch.ts`,
[release runbook](../your-sky-release.md#designer-2026-09-24).

## 2026-09-29 - All 27 EU countries sellable

Only 15 EU countries could check out. Carts from the other 12 (BG EE GR HR
HU LT LU LV MT RO SI SK) came back `MERCHANDISE_OUT_OF_STOCK` at €0 because
those countries sat in no Shopify market and no shipping zone, while the
storefront said it ships "across the EU". In Shopify admin they were added to
the European Union market, the General profile's International zone (€16)
and the Letter post card zone (€2.90). `SHIPPING_COUNTRY_CODES` (Offer
structured data) now lists all 27. Verified: `availableCountries` returns 27,
a print adds to cart in every EU country, GR/MT/RO carts quote €16 (print) and
€2.90 (card), and a Greek checkout totals €45.99.

Source: [fulfillment](modules/fulfillment.md).

## 2026-09-30 - Art Tough Phone Case staged across the released art catalog

Created one Shopify Draft for 24 released artwork identities and 40 phone
models (960 combinations), with provisional EUR 39.99 retail and false
storefront/fulfillment approvals. Downloaded and checked all 40 official model
templates, retaining unknown matte provider SKUs as null. Documented the
separate provider, crop, shipping, quality and large-variant storefront gates.
The Draft's production URL returned 404; no production release was performed.

Source: [Art Tough Phone Case](../art-tough-phone-case.md).

## 2026-09-30 - Art Tough Phone Case fulfilment, assets and storefront

All 40 matte SKUs and their required attributes read back from Prodigi's live
API; case lines now go to Prodigi through the orders/paid webhook with one
2000 × 2500 print file per artwork (`fillPrintArea`). 24 case previews lead
the Draft's gallery and front all 960 variants. A dedicated route
(`products.art-tough-phone-case.tsx`) sells Artwork × Phone Model without
loading 960 variants and never defaults the phone. Release stays behind
`PRODUCT_RELEASE_FLAGS`; shipping rate and publication are the open gates.

Source: [Art Tough Phone Case](../art-tough-phone-case.md).

## 2026-09-30 - Pastel Forms plant-pot designs and preview

Created four original pastel/minimal artworks for the official 194 x 109 mm
Prodigi plant-pot template and exported 2291 x 1287 sRGB JPEGs at 300 dpi.
Generated labeled-as-mockup product visuals. Staged four Shopify Drafts with
eight READY images, zero tracked stock, DENY and false approvals. Built
`/pastel-forms` as a public Coming soon preview linked from home and footer;
the actual product handles remain unreleased. Account mapping, delivered
costs, shipping setup and sample review/waiver remain purchase-release gates.

Source: [Pastel Forms Plant Pots](../pastel-plant-pots.md).

## 2026-10-02 - Pastel Forms purchase launch

Saved and reloaded all four exact automatic `PLANT-POT` mappings with matching
Excellent production files and Standard shipping. Verified EU-27 supplier
quotes, existing billing and the unchanged 24-hour hold. The owner approved
EUR 29.99 + EUR 6.99, first-paid-order physical QC instead of a sample, and
possible recipient import charges. Physical and landed-cost verification
remain false in the manifest rather than being implied by approval flags.

Created the pot-only EU-27 shipping profile, activated and published only the
four pots to the two Clara Mendes Headless channels, and updated Shopify's
shipping policy. All 108 four-design/country cart checks passed; a browser
checkout showed the exact Blush line and EUR 36.98 including shipping without
an email, payment or order submission. Released only the four pot flags,
added Plant Pots to the type map and made the series link matching live PDPs
with localized prices and honest untracked/import copy.

Source: [Pastel Forms Plant Pots](../pastel-plant-pots.md).

## 2026-10-03 - CJ book nook pilot

Imported and mapped Twilight Library at €69, restricted it to the two Clara
Mendes storefront publications, and verified the dedicated CJ-only CY/DE
delivery profile. Added a generic verified curated-product registry and
book-nook-specific merchandising and delivery copy. Updated the Shopify
shipping policy and documented IOSS, retail-value VAT uncertainty, conservative
margin planning and the required supplier-payment step. Refreshed the local
base to current main before validating; unrelated releases are preserved.

## 2026-10-03 - Book nook catalogue

Added five book nook themes, a `/book-nooks` landing page with theme filters,
a homepage shelf of cut-out nooks between titled spines, and a cleaner kit
product page (short name, theme, spec grid, data-driven processing and
delivery chips, related nooks). Built `npm run curated:images` to crop, mask
and grade supplier photos into a consistent 4:5 linen/lamplit set plus a
transparent shelf cut-out; the storefront now serves that set everywhere it
renders the kit. Shopify product media and the supplier variant label remain
to be updated in Admin.

Source: [Book nook catalogue](../book-nooks-catalog.md).

## 2026-10-04 - Ten book nooks

Released nine more CJ book nooks at €69 beside Twilight Library: Alley After
Rain, Firefly Forest, Sorcerer's Shop, Sea Breeze, Christmas Fantasy, Magic
Meal, Colmar Town, Eternal Fragrance and Underwater World. Each is restricted
to the two storefront publications, uses the `Book Nooks — CJ` profile and
CJPacket Liquid Line, and passed €69 test carts for Cyprus and Germany.
Branded image sets and shelf cut-outs were generated with the existing
pipeline (studio crops and cross-photo grid tiles were added). Cards show the
finished size when a supplier publishes no piece count or build time.
Twilight Library's checkout option now reads `Style: Twilight Library`.
Shopify product media is still the supplier photography.

Source: [CJ book nook launch](../book-nooks-launch.md).

## 2026-10-04 - Twilight Library image refinement

Added four local brand scenes using generated backgrounds and the unchanged
supplier-photographed kit. Extended the shared studio recipe with background
plates and placement; lossless outputs verify opaque product pixels against
the uniformly resized source. Kept the original angle, front, detail and parts
views and all original files. Stored prompts, hashes and gallery provenance.
The other nine curated catalogue entries and all non-image product fields
remain unchanged. No Shopify upload or storefront deployment was performed.

Source: [Book nook catalogue](../book-nooks-catalog.md).

## 2026-10-04 - Twilight Library social scheduling

Scheduled four organic photo posts to both Facebook Clara Mendes and Instagram
@shopclaramendes for 11, 17, 22 and 27 October at 19:30 Europe/Nicosia. Confirmed
eight Public photo entries in Meta's Scheduled queue, using the four new brand
scenes and captions explaining the DIY kit and generated settings. Saved
1080 × 1350 uploads, exact captions, readback and screenshot evidence locally.
Preserved the existing queue and made no advertising purchase.

Source: [Book nook social campaign](../social/book-nooks-launch-2026-10.md).


## 2026-10-05 - Apply Twilight Library refined images to the shop

Uploaded all four refined WebPs to Shopify product `16116237140302`, saved
alt text disclosing the generated settings and assigned the linen scene to
variant `61052466069838`. Preserved the six original supplier media. The
storefront release serves the four scenes first with four original supplier
views after them. No non-image catalogue fields or other kits were changed.
Validated lint, typecheck, tests, production build, standard Shopify routes,
curated image presence and Git whitespace. Used an isolated checkout based on
current main so unrelated local catalogue work remains intact.

Source: [Book nook catalogue](../book-nooks-catalog.md).

## 2026-10-05 - Book nook Admin tidy

Renamed the supplier `Color` and `Please Input` options on the nine new book
nooks to `Style` and `Language` and replaced their CJ-typed Admin descriptions
with the registry copy, battery note and shipping paragraph. Storefront API
readback confirmed unchanged variant ids and SKUs; CJ still shows all ten
connected on Liquid Line. Underwater World still has no Shopify media.

Source: [Book nook catalogue](../book-nooks-catalog.md).

## 2026-10-06 - Mobile shopping pass

Audited the live store at 320/360/390/430 px with touch emulation, then
reworked the phone journey without touching catalogue data, prices, flags,
variant ids or the cart and checkout contracts. Cart drawer: pinned subtotal
and checkout, codes in one disclosure, guarded checkout tap, artwork
thumbnails, 44 px stepper, unavailable-line notice, branded empty state.
Product pages: compact status and crumbs, priced size chips, details as
disclosures, sticky bar naming the options and inert while hidden; phone
case model picker reachable without a long scroll. Shop: non-sticky toolbar
with category chips and a bottom "Filter & sort" control at 980 px and
below, two-column grid to 320 px, quick-add limited to products whose
variant the card can name. Tablet header switches to the menu button below
1024 px (the cart was off-screen at 768 px). Offline cart submissions are
held with a notice. Phones get lighter hero, story and book nook images.
Tests 340/340, lint, typecheck, production build and route check passed;
throttled lab LCP fell on the home, shop and book nook pages.

Sources: [Cart and checkout](modules/cart-and-checkout.md),
[Routes and pages](modules/routes-and-pages.md),
[Catalog and products](modules/catalog-and-products.md).

## 2026-10-06 - Catalog price refresh

Updated all 1,276 variant prices across 57 Shopify products and verified each
against the original snapshot, with product state and comparison prices
preserved. Updated the shared Your Sky starting price to EUR 35.99 and
invalidated previously saved recently viewed prices. Customer-facing prices
remain plain, with no added promotion labels or announcements.

Source: [Catalog and products](modules/catalog-and-products.md).

## 2026-10-06 - Align llms.txt and the print pipeline with the new prices

After the catalog price refresh, `public/llms.txt` still advertised prints
from EUR 29.99, and `data/print-catalog.json` still recorded 29.99 / 39.99 /
49.99, so `npm run product -- verify` reported every pipeline print as
wrong-priced and `stage`/`expand` would have created sizes at the old prices.
Both now carry the live 26.99 / 35.99 / 44.99; `verify` passes for Sci-fi &
Cinema (37/37) and Light & Silence (46/46). The extension, phone case, pot and
launch-original manifests remain launch records that the storefront does not
read; their staging scripts must not be re-run against live products.

Source: [Catalog and products](modules/catalog-and-products.md).

## 2026-10-06 - Sell worldwide except the UK

Opened every country Prodigi can deliver prints to, except the UK (UK VAT
registration first), sanctioned destinations and conflict zones on hold,
as a Shopify "International" market in EUR with per-line zones from a
read-only Prodigi quote sweep (rate card in the fulfillment page). Storefront
copy now promises EU 5–10 and elsewhere 7–20 business days after dispatch,
discloses recipient-paid import charges outside the EU, keeps cards EU-only
and flags canvas and framed Your Sky as selected-countries outside the EU.
Book nooks deliver worldwide (owner decision, CJ lanes beyond CY/DE
unverified). `MARKET_COUNTRIES` gained the International countries so a
buyer's country prices and checks out in their own market.

Source: [Fulfillment and delivery promises](modules/fulfillment.md).

## 2026-10-07 - Quiet Current Printful mapping

All 40 Quiet Current variants (leggings, studio bra, biker shorts, studio tank
in Clay / Oat and Moss / Mist, XS–XL) are synced in Printful to the v2 review
templates, with fulfillment enabled. The tank uses the qc2f3 body files at the
owner's choice. Each variant's size and print files were checked against the
File library. The Printful billing method is set. The release flags go back to
false until launch: while true, they add four empty type tabs to the shop.
Activewear PDPs promise Printful's timings (processes in 2–7, dispatched
within 3–8 business days). The products stay unpublished until the owner
decides on the app-created USD shipping profile.

Sources: [Quiet Current release gate](../quiet-current-release.md),
[Catalog and products](modules/catalog-and-products.md),
[Fulfillment](modules/fulfillment.md).

## 2026-10-07 - Quiet Current EUR shipping and US fabric disclosures

Moved all 40 variants to `Quiet Current activewear`, completed its nine EUR
Standard zones across all 205 currently enabled market countries/regions,
and verified the saved profile after reload. The old Printful USD profile
remains with 0 products. All four descriptions include the heavier US shell;
the bra also includes the US mesh lining, as verified in the owner handoff.
The store-wide Automated delivery estimates and Next business day fallback
were inspected and left unchanged. The Oct 13 preview may contradict the
3–8 business-day dispatch window and needs an owner decision before launch.
#113 merged first; release flags remain false and products remain unpublished.

Sources: [Quiet Current release gate](../quiet-current-release.md),
[Catalog and products](modules/catalog-and-products.md),
[Fulfillment](modules/fulfillment.md).

## 2026-10-07 - Quiet Current owner-authorized launch

The owner explicitly requested "make the new products sellable at the site".
Enabled the four Quiet Current product release flags and the expected shop
filter types after #113 and #112 merged. The 40 Printful mappings, billing
method, nine EUR shipping zones and US fabric disclosures are prepared.
Oxygen deployment, scoped Shopify product/collection publication and live
PDP, cart and checkout verification are in progress.

The store-wide Automated delivery dates and Next business day fallback
remain unchanged. The product launch authorization did not separately approve
changing that setting; actual checkout estimates must be checked during launch.

Sources: [Quiet Current release gate](../quiet-current-release.md),
[Catalog and products](modules/catalog-and-products.md),
[Fulfillment](modules/fulfillment.md).

## 2026-10-07 - Quiet Current collection route admission

The collection route's pre-query guard rejected `quiet-current` even when
all four member product flags were enabled. Added scoped admission when any
Quiet Current member releases, retaining the post-query empty collection
guard. Regression coverage exercises the route's handle-only check, an
empty Shopify result, a published member and unrelated product flags.

Corrected the inventory runbook statement after live Admin showed 9,999
per variant (99,990 per product), rather than untracked inventory; no
inventory configuration changed. Publication and live checkout checks
remain in progress.

Sources: [Quiet Current release gate](../quiet-current-release.md),
[Catalog and products](modules/catalog-and-products.md),
`app/lib/catalogFilters.ts`, `scripts/catalogFilters.node-test.mjs`.

## 2026-10-08 - Quiet Current live launch verified

Following the owner's 7 October launch authorization, #114 enabled the four
release flags and expected shop types, and production workflow `37685065415`
validated and deployed successfully. Published only the four products and
`quiet-current` collection to `Clara Mendes`. #115's scoped collection guard
fix also validated and deployed (workflow `37685612489`); the dedicated
collection returns 200 and displays all four products.

Shop All and the PDPs show leggings EUR 79, bra EUR 69, shorts EUR 59 and tank
EUR 55, both colourways, XS–XL guides, the US fabric disclosures, 2–7 business-day
processing and 3–8 business-day dispatch. Each PDP displays ten variant
choices; the purchase-path test used one sampled variant per product, giving
four cart lines and a EUR 262.00 subtotal. Representative synthetic checkouts
verified all nine flat Standard zones: CY 3.99, DE 4.95, RS 6.99, CH 9.99,
US 4.95, JP 4.95, CA 6.99, AU 6.99 and BR 12.99, with no extra per-item
shipping for the four same-profile lines.

The owner separately approved delivery estimates Off on 8 October. Admin
saved Off, and fresh checkout retained the rates while removing the premature
"Ships next business day" message. No payment details were entered or order
placed. After removing all test lines, a final collection-page reload
confirmed persisted Cart 0 and all four product links. Physical QC remains
the first paid order; Printful manual confirmation is still required.

The launch code and collection fix passed 345 tests, lint, typecheck, build
and Hydrogen route checks. Screenshots are in the parent Shopify workspace's
`artifacts/quiet-current-2026-10-07` folder.

Sources: [Quiet Current launch record](../quiet-current-release.md),
[Catalog and products](modules/catalog-and-products.md),
[Fulfillment](modules/fulfillment.md).

## 2026-10-08 - Quiet Current PDP layout, shipping fees and collection hero

The activewear PDPs printed Shopify's plain-text description, so the feature
list and XS–XL size table ran together into one paragraph. They now parse
`descriptionHtml` into a lede plus Details, Fabric & care, Size guide (table)
and Shipping rows; no merchant HTML is rendered. Shipping fees are stated
beside the price and as a nine-zone table, from `APPAREL_SHIPPING_RATES`,
which mirrors Shopify profile `148183646542` and must be updated with it.
`/collections/quiet-current` gets its own hero image and a subtitle that
includes "Shipping from €3.99, one fee per order". Art and other products are
unchanged.

Sources: [Quiet Current launch record](../quiet-current-release.md#pdp-layout-and-collection-hero-8-october-2026),
[Catalog and products](modules/catalog-and-products.md).

## 2026-10-08 - Clothing destination documented (code and Shopify unchanged)

Wrote the operator guide `docs/clothing-destination.md`, the read-only catalogue
audit `docs/audits/clothing-catalog-2026-10-08.md` (from the saved snapshot of
61 Admin products and 17 collections), and the wiki page
[Clothing](modules/clothing.md). The guide gives the exact inclusion rule
(clothing type or tag, plus both approval metafields for future garments, or the
released-handle path for the four Quiet Current products; missing or false
means hidden), the Admin steps to add a garment or a capsule with no code
change, and what still needs code (a delivery estimate: `fulfilmentWindows`
returns `null` for every garment except the four Quiet Current handles).

The audit records that all four garments are "Uncategorized" in Shopify, that
`custom.collection_kind` is empty on all 17 collections, that 15 collections are
empty (13 legacy handles and two duplicates of `clara-mendes-art-living`), and
that the code already hides all 15 from navigation, menus, search and the
sitemap. It prepares, but does not apply, product categories for the four
garments, the `custom.collection_kind` definition, and removing the empty
collections from the sales channels. No Shopify call was made and no live state
changed. The Clothing page itself was uncommitted work on branch
`codex/clothing-destination-2026-10-08`.

Sources: [Clothing](modules/clothing.md),
[Clothing destination guide](../clothing-destination.md),
[Catalogue audit](../audits/clothing-catalog-2026-10-08.md),
`docs/audits/clothing-catalog-2026-10-08.json`.

## 2026-10-09 - Clothing page refined (branch claude/clothing-refine-2026-10-09)

Made `/clothing` calmer and more accurate. It now has a compact hero with one
"Shop clothing" action, the grid next, one Quiet Current section with a small
colourway chooser, and a short "Before you order" list. The watercolour art
stays but is placed with restraint: a smaller olive under the hero button, a
mineral-wash band over the collection section, and a fern beside each
colourway. The "Wear it together" repeat of all four pieces was removed. Cards show the name, price in euros, colour dots with the
selected colour name, that piece's sizes and a visible "Choose size" link.

Copy corrections: the print is a code-generated watercolour-style design
inspired by *Where Mist Rests* (an AI-generated print), not a painting. Returns
now state the policy conditions, and shipping says the one fee covers the
clothing only. The Quiet Current collection subtitle no longer says "painted".
See [Copy evidence](../clothing-destination.md#copy-evidence). No Shopify data
changed.

Sources: `app/routes/clothing.tsx`, `app/lib/clothingEditorial.ts`,
`app/components/ClothingProductCard.tsx`, `app/styles/clothing.css`,
[Clothing destination guide](../clothing-destination.md).

## 2026-10-09 - Add to Home Screen

The shop can be added to a phone's home screen and opens full-screen like an
app. `/manifest.webmanifest` (route `app/routes/[manifest.webmanifest].tsx`,
data in `app/lib/webManifest.ts`) sets the name, standalone display, ivory
launch colour and icons. `app/root.tsx` links the manifest and
`/icons/apple-touch-icon.png` and adds the Apple and theme-colour meta tags.
The icons are the favicon's clay vessel on oat, made by
`node scripts/build-app-icons.mjs`. There is no service worker: nothing is
cached offline, so prices, stock and the cart always load live. Checkout opens
on the Shopify checkout domain, which the phone shows in its own browser sheet.

## 2026-10-09 - Favicon is the logo

The favicon is now the header wordmark's initials: "CM" in Georgia Italic, ink
on an oat rounded square (`app/assets/favicon.svg`, glyphs outlined so it does
not depend on installed fonts). It replaces the clay vessel. The home-screen
icons are redrawn from it, and `node scripts/build-app-icons.mjs` also writes
`public/favicon.ico` (16, 32, 48 px) for browsers without SVG favicons and for
crawlers that request `/favicon.ico`, which used to 404. `app/root.tsx` links
the ICO with `sizes="32x32"` so Chrome keeps the SVG.


## 2026-10-09 - Isolated artist-shop pilot started

The owner requested GitHub handoff and Sol-led implementation on a separate branch. See [handoff](../artist-shops/HANDOFF.md) and [status](../artist-shops/status.md). Work starts from f4ac0f2 on codex/artist-shops-pilot. This records development only; no Shopify mutation or production release.


## 2026-10-09 - Artist shops and museum sourcing (branch only)

On `codex/artist-shops-pilot`, not main. `data/art-registry.json` holds artists
and museum artworks with stable ids, rights evidence and owner reviews;
`npm run museum` sources from The Met (v1.1 search). Print-catalog collections
gain `kind: "museum"` with per-print `artworkId`/`orientation`; museum prints
are laid out whole on white paper and get museum copy and tags. `/artists`,
`/artists/<slug>`, the product-page credit, search matches and sitemap entries
derive from that data and stay hidden until an approved artist has a released
print. Floating World (The Great Wave, 8 × 10) is unreleased. See
[status](../artist-shops/status.md) and the
[runbook](../add-products-runbook.md#museum-prints-and-artist-shops).

## 2026-10-09 - Floating World pilot works chosen; pilot paused

The owner chose ten Met works (six Hokusai, four Hiroshige). They are fetched,
catalogued in the unreleased Floating World collection and prepared at 8 × 10
on `codex/artist-shops-pilot`. Work is paused pending owner decisions (name,
price, one low-resolution work, artist approvals, rights and master reviews);
see [status](../artist-shops/status.md) for the stop point and how to resume.

## 2026-10-11 - Floating World owner decisions applied (branch only)

On `codex/artist-shops-pilot`. The owner kept Floating World at 8 × 10 and
€26.99, swapped the 213 ppi Minowa for Sudden Shower over Shin-Ōhashi Bridge
(met-55433), had the museum mount tabs trimmed off four sheets (new
`npm run museum -- trim`), approved the Hokusai and Hiroshige pages and
cleared rights for all ten. Master reviews and room backgrounds are still
open; nothing touched Shopify or Prodigi. See
[status](../artist-shops/status.md).

## 2026-10-13 - Floating World hidden Drafts and room galleries verified

The owner's authorised continuation on `codex/artist-shops-pilot` created ten
Shopify Drafts, each with one 8×10 variant at €26.99, tracked inventory total
0 and DENY. The pipeline checked 61 other Clara Mendes products unchanged.
Forty room images were uploaded and all ten five-image galleries read back
READY with their flat artwork first. None of the ten product IDs is returned
on the Storefront channel. All remain unreleased; master reviews and provider
mapping are pending. Publication assignments on other channels and individual
location quantities remain unverified because the Admin app lacks their read
scopes. See [status](../artist-shops/status.md) and
[nonsecret readback evidence](../artist-shops/evidence/draft-readback-2026-10-13.json).

## 2026-10-13 - Floating World Prodigi mappings verified; Society6-style artist shop

All ten Floating World Drafts are mapped in Prodigi (channel products
6327576–6327585): EMA 8×10 `ART-FAP-EMA-8X10`, their own print files at
100%, Excellent, Standard shipping, fulfilled automatically, each read back
on a fresh dashboard load and recorded with `mapped`. The library files were
pixel-diffed against the current print files first. Separately, the artist
shop page (`/artists/<slug>`) was rebuilt to the owner's Society6 reference:
name over a rule, About the artist beside a room slideshow, a Refine sidebar
with counts, Sort, and a "By <artist>" card line. Nothing is released; master
reviews are pending. See [status](../artist-shops/status.md).

## 2026-10-13 - Product crops for Floating World (proposed)

The owner asked for the Floating World works on phone cases, cards and
postcards, larger prints and canvas, and framed prints, choosing AI-chosen
crops with no generated pixels. `data/museum-crops.json` records a framing per
work and shape (printed area plus a centre; the box is computed), validated
and measured by `app/lib/museumCrops.ts`; `npm run museum -- crops` renders the
review sheets. Case, card and postcard crops all reach 300 ppi or more; canvas
is 140–162 ppi. Nothing is approved or staged; see
[status](../artist-shops/status.md) for the open decisions and pipeline gaps.

## 2026-10-13 - Session stop: larger sizes in the catalog, handoff written

The owner approved the product crops, the lower-ppi museum files and
framed-with-print, and stopped the session. Floating World now lists 8×10,
16×20 and 20×24 (`4070390`); the 20 new print files exist, but the Shopify
variants are not staged (`expand --apply` was blocked by Claude Code's safety
check) and not mapped. The numbered next steps for the next agent (stage the
variants, 20 Prodigi mappings, the framed-with-print price, the five product
types as separate Drafts, master reviews) are under "Stopped here" in
[status](../artist-shops/status.md).

## 2026-10-13 - Resumed larger-size Draft expansion verified

Sol continued the owner's GitHub request from `31a9d12` using the existing
pipeline. Twenty 16×20 / 20×24 variants were created across the ten hidden
Floating World Drafts at €35.99 / €44.99, tracked at aggregate stock 0 with
DENY. The ten 8×10 variants and their verified mapping records, fifty gallery
images and 61 unrelated Clara Mendes products were preserved. All thirty
print-file hashes match the prepared asset report. All ten Storefront IDs
are absent and public product URLs return 404; master reviews and larger-size
provider mapping remain pending. Baseline 416/416 tests, typecheck and lint
passed; no source code changed. The owner also approved the new-family prices
recorded in [status](../artist-shops/status.md); their implementation is the
next writer's scope. See [expansion readback](../artist-shops/evidence/expansion-readback-2026-10-13.json).

## 2026-10-13 - Floating World product families built (branch only)

Claude Code built the owner-approved framed print (€89.10,
`GLOBAL-CFP-16X20`), canvas (€80.10), greeting card (€7.20), postcard
(€5.40) and tough phone case (€35.99, 40 devices) for each of the ten works:
one hidden product per artwork per type, never variants of the live studio
products. `data/art-product-catalog.json` + `app/lib/artProductCatalog.ts`
hold the 50 products and their release gate; `npm run product -- prepare
floating-world --families` wrote the files from the approved crops (framed
reuses the 16×20 print file; ppi framed 210–218, canvas 140–162, card
329–489, postcard 311–498, case 307–430); the stage dry run planned 50
Drafts and 440 variants with 71 unrelated products to compare. `--apply`,
Prodigi mapping, case-file deployment, shipping profiles and master reviews
remain. Storefront support (artist-shop Product type filter, PDP copy,
webhook case SKUs) is dormant until release. See
[status](../artist-shops/status.md).

## 2026-10-14 - Floating World released (#123, #124)

The artist-shop pilot branch merged to main (#123), then Floating World went
live (#124): ten Met Open Access works (six Hokusai, four Hiroshige) as prints
in 8×10 / 16×20 / 20×24, plus 50 product-type items (framed print, canvas,
greeting card, postcard, tough phone case per work). All 60 products are
Active and published to both storefront channels; the Prodigi mappings, case
print files and shipping profiles were verified before release.
`data/print-catalog.json` and `data/art-product-catalog.json` mark them
released. `docs/artist-shops/status.md` still describes the pre-release state;
its "Stopped here" steps are history.

## 2026-10-14 - Museum listing order (#125)

The default (Featured) order on `/collections/all` lists every studio product
first, then museum items ranked prints → framed → canvas → cards → postcards
→ cases, in catalog artwork order (`app/lib/museumListingOrder.ts`). Museum
products are found by their collection tag; paging is two-phase with `s.`/`m.`
cursors. Explicit sorts are unchanged. `product verify` now follows "Load
more", and the case-file check compares pixels within re-encode tolerance
because Oxygen re-encodes `/print-files/`.

## 2026-10-14 - Artist pages on phones (#126)

Fixed the off-centre Refine checkbox tick (`padding: 0`), let the Refine sheet
scroll under Lenis (`data-lenis-prevent`, dialog role while open), and kept
"Shop this design" and the Filter/Sort toolbar compact at 320 px.

## 2026-10-14 - "Sold out" means "doesn't ship here" (no change)

Floating World framed prints, cards and postcards showed "Sold out" on the
local dev server. Not a stock bug: Storefront `availableForSale` is per buyer
country, and the dev server always browses as a US buyer (Mini Oxygen's fake
`oxygen-buyer-country`). Cards and postcards ship to the EU only; framed ships
outside the EU only where Prodigi shipping is at most €30 (the US is not).
Live from Cyprus all 103 products are for sale. To check locally, pick an EU
country at `/locale`. Shoppers outside a product's reach still see a
misleading "Sold out"; a "Doesn't ship to <country>" change is in progress.

## 2026-10-14 - Next museum collection decided (not started)

Owner decisions: every new artist gets an art print, framed 16×20, canvas
16×20, tough phone case and a new 11 oz mug (Prodigi `GLOBAL-MUG-W`, price
pending a quote); greeting cards and postcards are dropped for new artists
(Floating World keeps its). The next collection is Kandinsky + Mondrian.
The Met has neither in the public domain; AIC IIIF caps at 3000 px and needs
an `AIC-User-Agent` header, and Cleveland's CC0 API serves full TIFFs. Only a
Met importer exists, so AIC and Cleveland importers are new work. AIC-sized
works get 8×10 print, canvas, case and mug only, unless larger files arrive.

## 2026-10-14 - Open at end of day

Not merged when this was written: #127 (shop category tabs and homepage
artist feature), the "Doesn't ship to <country>" change, a moss/clay text
contrast fix for the darker page background (`claude/accent-ink-contrast`)
and a store wording refresh (`claude/store-wording-refresh`). Check `gh pr
list` before assuming any of them landed.

## 2026-10-14 - Darker page background and muted text

The site-wide page background moved from near-white `#fbfaf6` to warm sand
`#d6ccbb` via a new `--color-page` token in `app/styles/app.css`
(`--color-paper` stays `#fbfaf6` for light text and raised panels).
`--color-soft` (`#cbc0ad`) and the new `--color-page-warm` (`#d0c6b4`) are
the band tones; page-level wrappers on the homepage, shop grid, Our Story,
Your Sky, clothing and journal now read these tokens instead of hardcoded
paper values. `--color-muted` darkened to `#524d45` (≥4.6:1 on every page
tone), and the route-local greys (`--cv-muted`, `--rv-muted`, `--os-muted`,
`--kot-muted`, `--clothing-secondary`, Original Art Preview) now alias it.
The phone-case teaser (`--case-linen`) and Pastel Forms bands stay light
because their images carry that background. `APP_THEME_COLOR` /
`APP_BACKGROUND_COLOR` in `app/lib/webManifest.ts` match `--color-page`.

## 2026-10-14 - Store-wide wording for the multi-product range

Storefront copy that still described a print-only shop now covers the full
range. Homepage title and description, hero line, trust band ("Tracked
delivery" became "International delivery": plant pots ship untracked and
cards go by letter post), collection intro and story band; the founding
capsules preview; footer blurb plus a Phone Cases link; Shop All, Search and
manifest descriptions; search empty-state suggestions (each checked live to
return results); empty cart; contact response time (one business day
throughout); book nook and artists intros. Our Story now lists all studio
capsules with their real work counts and adds an "Around the art" list of
released lines. Error pages get a "Page not found | Clara Mendes" title and a
plain-language 404 message. `public/llms.txt` was rewritten for the current
catalogue. Shopify-hosted policies were not changed: the shipping policy still
has no clothing section.

## 2026-10-14 - Policy drafts match the live store; activewear shipping drafted

Compared each block in `docs/shopify-policies-drafts.md` with the live
`/policies/<handle>` body. Shipping already matched; the refund block
(14 days, candles) and terms block had drifted and now copy the live text
exactly (30 days; personalised, final-sale and used, assembled or altered
items excluded). The shipping draft gains a Quiet Current activewear bullet
and section built from `APPAREL_SHIPPING_RATES`, the
`APPAREL_*_WINDOW_BUSINESS_DAYS` constants and the
[launch record](../quiet-current-release.md): made to order by the
fulfilment partner, production 2–7 / dispatch 3–8 business days, one fee
per order, heavier US fabric. With the owner's approval it was pasted into
Shopify Admin and saved; after reload all three live policy bodies match
the drafts exactly. The Your Sky "30-day returns" chip that contradicted
the personalised-orders exclusion is fixed in the next entry. See
[fulfillment](modules/fulfillment.md#2026-10-14---policy-drafts-realigned-with-the-live-store).

## 2026-10-14 - Personalised products no longer promise 30-day returns

The live refund policy now lists "Custom or personalized orders" as
non-returnable, which settles the "30-day returns" chip on Your Sky that the
2026-09-02 entry left as an owner policy decision. Personalised Art products
(Your Sky, staged First Light) now show "Free replacement or refund if damaged"
in the purchase status row on `/your-sky` and on the product page. The product
page Returns panel now says the piece is made to order and can't be returned
unless the law requires it, and that a damaged, defective or incorrect item
reported within 7 days of delivery is replaced or refunded, as the policy's
damaged-items clause says. Their structured-data offers say
`MerchantReturnNotPermitted` instead of a 30-day window. Prints, cases, clothing
and every other product are unchanged. See
[catalog-and-products](modules/catalog-and-products.md#returns-on-personalised-products).

Sources: `app/lib/storefrontBasics.ts`, `app/lib/seo.ts`,
`app/components/SkyStudio.tsx`, `app/routes/products.$handle.tsx`,
`scripts/productSchema.node-test.mjs`, `scripts/skyConfigurator.node-test.mjs`.

## 2026-10-14 - Shop categories and homepage artist feature

Shop All gained a Framed Art tab (the ten Floating World framed prints had
none) and orders its tabs wall art first; the tabs take their own toolbar
row, so Clothing no longer slides under the collection picker on desktop.
The collection picker separates Clara Mendes capsules from museum
collections and lists the artist shops. The homepage adds an Artists header
link and an artist-shops feature under the hero, and "More from the edit"
shows varied studio products instead of four museum phone cases. See
[catalog](modules/catalog-and-products.md) and
[routes](modules/routes-and-pages.md).

## 2026-10-14 - "Doesn't ship to" instead of "Sold out"

Buyers outside an item's shipping profile (a US visitor on an EU-only card,
framed museum print, pot or framed Your Sky) saw "Sold out" and JSON-LD
OutOfStock, because Storefront `availableForSale` is per buyer country. The
storefront now re-reads unavailable items in the default market (Cyprus):
the PDP, Your Sky, listing cards and `/pastel-forms` say "Doesn't ship to
…" (the PDP adds a delivery-country picker), real sold-out keeps "Sold out",
and structured data uses the default-market view. Store data and shipping
zones are unchanged. See
[fulfillment](modules/fulfillment.md#where-the-promises-render).

## 2026-10-14 - Museum sources for the modern collection; mug family

`npm run museum` now searches and fetches from the Art Institute of Chicago
(`aic-<id>`, public-domain flag, images capped at 3000 px with the full
resolution recorded beside them, `AIC-User-Agent`, 60 requests a minute)
and the Cleveland Museum of Art (`cma-<accession>`, CC0, full-resolution
TIFF) as well as the Met. Added the `mug` product family (Prodigi
`GLOBAL-MUG-W`, whole work twice on white, price pending: `stage` refuses a
family without `priceEUR`) and a per-artwork owner ppi-exception path
(`ppiExceptions`, none granted). No Shopify, Prodigi or registry data
changed. See [catalog and products](modules/catalog-and-products.md).

## 2026-10-15 - Artist shop categories on phones

Artist shops show product-type chips (named as on the cards and Shop All)
instead of a Product type filter, and "Featured" lists one section per type.
On phones each section is a swiped row with "See all". This cut Hokusai's
listing from about 6,500px to 2,140px at 375px wide. Refine groups that can't
narrow the shop are hidden, so Hokusai has no Filter button. See
[catalog](modules/catalog-and-products.md#2026-10-15---artist-shop-categories).

Sources: `app/lib/artistShops.ts`, `app/routes/artists.$slug.tsx`,
`app/styles/artists.css`, `scripts/artistShops.node-test.mjs`.

## 2026-10-15 - Compact "About the works" on phones

The provenance list at the foot of an artist shop ran to about 2,200px at
375px wide for Hokusai: six works, each with its full Met title, credit line
and museum link. On screens up to 900px each work is now one row (short
title, date, museum object) that opens to its full title, date and medium,
credit and museum link; the disclaimer stays visible. Hokusai's section is
about 610px at 375px and 680px at 320px. The server HTML and wider screens
list everything in full as before. See
[catalog](modules/catalog-and-products.md#2026-10-09---artist-shops-and-museum-prints-branch-codexartist-shops-pilot).

Sources: `app/routes/artists.$slug.tsx`, `app/styles/artists.css`.

## 2026-10-15 - Line and Colour prepared (Kandinsky + Mondrian, not staged)

Stacked on the AIC/Cleveland importer branch: Kandinsky and Mondrian are
registered (unapproved) and eleven works fetched; the museum collection
`line-and-colour` holds ten of them as prints, with framed, canvas and mug
and phone-case files prepared per qualifying work. A print can now list `sizes` when it does not
qualify for every collection size (the five 3000 px AIC works sell at 8×10
only), and crop approval is recorded per work, so Floating World's approval
no longer covers new crops. Codex generated the room backgrounds and reviewed
the change read-only. The owner chose the name, recorded trims for two works, approved
the crops and both artists, cleared the rights and master reviews and
accepted the larger-size ppi, and set the mug at €5.53 (30% over Prodigi's
published wholesale price); staging remains, as listed in
[artist-shops/status.md](../artist-shops/status.md). See
[catalog and products](modules/catalog-and-products.md#line-and-colour-2026-10-15-prepared-not-staged).

## 2026-10-16 - Artists index rows, header and footer fixes

`/artists` cards were product photos in tall grey boxes, two cards in a
four-column grid, with "36 products" as the only detail. Each artist is now a
row: the curator's note, works count, lowest price, product types and up to
three works hung bare at their own shapes. On a 1366x800 laptop the first
name now sits at 481px instead of 811px (below the fold); on a 375px phone
at 568px instead of 774px. The artist queries read every page of results;
the index already fetched 60 of 100 products, and the next collection would
have dropped products silently. Site-wide: the header menu button now takes
over below 1280px (at 1024px the cart sat off-screen), links never wrap, and
the footer's style links no longer shrink into overlapping 35px columns. See
[catalog](modules/catalog-and-products.md#2026-10-16---artists-index-rows).

Sources: `app/routes/artists._index.tsx`, `app/lib/artistShops.ts`,
`app/lib/printCatalog.ts`, `app/styles/artists.css`, `app/styles/app.css`,
`scripts/prepare-print-assets.py`, `scripts/artistShops.node-test.mjs`.

## 2026-10-18 - Line and Colour continuation preflight

The owner requested the Line and Colour handoff continuation. A separate
branch, `codex/line-and-colour-staging-2026-10-18`, starts at `9fca667`.
All twenty print-file hashes and all production-file/preview hashes for
26 family products match; source signatures are current. The 36 listings
cover 241 variants and keep their release flags false. `npm test` passes
498/498. See the committed
[preflight evidence](../artist-shops/evidence/line-and-colour-local-preflight-2026-10-18.json).

Shopify's product list already shows Line and Colour mug Drafts and newer
decor Drafts; these are not recorded in the current product catalogues and
must be reconciled before any staging write. Both staging dry runs stop
before an Admin request because the local client-credential entries are
blank. The owner is filling them. Browser approval gates declined Shopify
and Prodigi access; even after chat approval, a saved permission or managed
policy still blocks the browser. No Shopify/Prodigi change or publication
was made. The current writer and precise resume steps are in
[status](../artist-shops/status.md#line-and-colour-continuation-2026-10-18-codex).

## 2026-10-18 - Line and Colour Draft staging and supplier mapping complete

The owner's continuation and completed local credentials enabled staging
and mapping on `codex/line-and-colour-staging-2026-10-18` (draft PR #141).
Created ten print and sixteen family Drafts, then reconciled/adopted the ten
existing mug Drafts. The owner chose to retain EUR 24.99, superseding the
earlier EUR 5.53 price. Existing mug product/variant IDs are preserved;
obsolete `-PF` SKU suffixes and stale copy/SEO were reconciled with the
pipeline. All 36 listings and 241 variants now have catalogue Shopify IDs.

Mapped and reopened twenty print variants, five natural frames, six
mirror-wrap canvases and ten mugs in Prodigi, all with Standard shipping.
Canvas Fill is 201.87% dashboard scale for the 150 dpi files, covering the
full face at 0/0, no border, rated Acceptable; numeric 100% leaves the image
too small. Fifty print gallery images are READY in their approved order.
The five case files and 200 device SKU mappings use the existing API route;
all case sales-channel fulfilment switches are off. These files still need
deployment with the future approved release checkpoint.

Preservation readbacks compared 241, 251 and 257 pre-existing/unrelated
products unchanged; unrelated catalogue entries are unchanged. Tests pass
498/498, plus typecheck, lint and build. Unreleased live checks pass 20/20
for prints and 52/52 for families (404 and absent from sitemap). Final
staging dry runs recognize all listings as existing Drafts. Release flags
remain false; no publication, rate change or order occurred. Delivery
profile/rate checks and the owner's separate release go-ahead remain.
See [readback](../artist-shops/evidence/line-and-colour-staging-mapping-2026-10-18.json)
and [current handoff](../artist-shops/status.md).

## 2026-10-18 - US market planned

The owner asked to sell properly to US buyers. A live Storefront readback
shows US buyers can already buy prints, canvas, phone cases, book nooks and
Your Sky, but in EUR, because the US sits inside the "International" market.
Framed prints, cards, postcards and pots don't reach the US. The plan adds a
USD "United States" market, US delivery wording (Prodigi US 7–15 business
days), a `?country=` page pin and a US Merchant Center feed. It keeps every
Cyprus/EU setting as is and makes each surface follow the buyer's country
(owner rules). Steps, decisions and evidence:
[us-market/status.md](../us-market/status.md). Nothing has changed in code
or Admin yet.

## 2026-10-18 - US market A1 + A2 built

On `claude/us-market`: a `?country=` page pin (`app/lib/markets.ts`) and US
delivery wording (7–15 business days after dispatch) for US buyers of items
that reach them. Non-US wording is unchanged. See
[fulfillment](modules/fulfillment.md#2026-10-18---us-delivery-wording-and-the-country-pin)
and [us-market/status.md](../us-market/status.md).

## 2026-10-18 - US market: Admin and Merchant Center readback

A read-only pass for the US work found:
- The US sits in the 178-country EUR "International" market, at €17.99
  shipping for prints, €29.99 for canvas and €12.99 for phone cases.
- Shopify Tax is active, but no region collects tax (no registrations;
  prices assume 0%). Duties at checkout aren't set up, and no variant has a
  country of origin or HS code.
- In Merchant Center (via the Google & YouTube app), app product sync is off
  and shipping sync is on.
- The two `CLARA-PRINTS-EUR` file feeds (87 + 6 products) target 97
  countries, the US included.

Details and the resulting step order are in [us-market/status.md](../us-market/status.md).

## [2026-10-20] catalog | Seven products per artist: Drafts and Prodigi mapping

Added six supplied-file families to the art-product pipeline (hanger, acrylic
and metal prints from Prodigi; mug, cushion and blanket from Printful). They
take the AI-fitted files from `museum/seven-products(-lc)` and copy each
file's AI-fill log into the catalog as `provenance`. Staged 110 Shopify
products (Floating World 60, Line and Colour 50); the Line and Colour mug stays
the Prodigi mug from #141, by the owner's choice on 2026-10-20. This branch is
rebased on #141.

Mapped 59 of 60 Prodigi channel products by clicking through the dashboard
(hanger frame colour, metal finish matte, Standard shipping), read them back
and recorded 194 of 200 variants with `mapped`. The Chrysanthemum hanger's
large size waits for its 24.8 MB file. Switched Prodigi fulfilment off on the
50 Printful products. Printful sync waits for the owner's API token. 38 hanger
and acrylic products were set Active on 2026-10-18 by the catalog-sync app
and added to sales channels by the owner; the owner keeps them Active. Stock
is 0, release flags stay false. See
[status](../artist-shops/status.md) and the
[readback](../artist-shops/evidence/seven-products-prodigi-mapping-2026-10-20.json).

## [2026-10-20] catalog | Printful sync for the seven-products range

Added the `printful` step to the product pipeline. It works through the
store's Printful app (Printful's platform sync API, `/sync/products` and
`/sync/variant`), adds each file to the Printful file library once with an md5
check, waits out Printful's rate limit, and writes the read-back for
`mapped --printful`. Synced 48 of 50 Printful products (10 Floating World
mugs, 20 cushions, 18 blankets; 108 variants) and recorded them. Two blanket
files over 20 MB wait for a manual upload. Overall 302 of 310 seven-products
variants now have verified mappings. Products stay Drafts or unreleased. See
[status](../artist-shops/status.md) and the
[read-back](../artist-shops/evidence/seven-products-printful-mapping-2026-10-20.json).

## [2026-10-20] release | Seven products per artist released (107 of 110)

At the owner's request the seven-products range went live. He accepted every
supplied file below 150 ppi as it is (49 `ppiExceptions`; supplied families
may now go down to 40 ppi, rendered families keep 150), approved the supplied
files of Troika, Green Center, Lozenge Composition and Composition No. 1
(`suppliedApprovals`, as these works have no approved crop) and chose to go
live on the General shipping profile until "Free EU shipping – artist
products" exists. `release` activated the Drafts (it now accepts products the
owner already made Active), untracked stock and removed the pending tags;
Claude added the 69 products without channels to "Clara Mendes" and "Clara
Mendes Headless" in Admin; a second `release` confirmed every variant sellable
through the Storefront API and set `released`. Not released: the Chrysanthemum
hanger and the Two Poplars and Chrysanthemum blankets (large files not with
their suppliers yet). The shop's type tabs and the artist shops now list Hanger
Prints, Acrylic Prints and Metal Prints after Canvas, and Mugs, Cushions and
Blankets after Phone Cases; Kandinsky and Mondrian get artist pages.

## [2026-10-20] fix | Printful windows, artist page titles, blanket details

A debug pass over the seven-products release found three content errors on
the live site. The Printful mugs, cushions and blankets showed Prodigi's
production and dispatch windows and, to US buyers, Prodigi's US delivery
estimate; they now use Printful's windows per technique (see
[Fulfillment](modules/fulfillment.md)). The Kandinsky and Mondrian pages were
titled "art prints and more", and their curator's notes named prints, framed
prints, mugs, canvas and phone cases, none of which are released for Line and
Colour; the title now leads with the first product type the artist's shop
lists (`artistPageTitle`), the notes name what is on sale, and a test fails
if a note names a type the shop does not list. Restore the fuller sentence
when Line and Colour's prints, framed prints, canvas, cases and mugs release.
The museum blanket pages also showed the retired fleece blanket's
"30 × 40 in" panel; it now shows only on that product.

## [2026-10-20] perf | Slim art-product catalog in the browser

The client chunk carrying `data/art-product-catalog.json` was 966,794 bytes
(102,192 gzip) and loaded on every page through the root route; most of it
was pipeline records the browser never reads. The client build now gets a
slim copy (see [Catalog and products](modules/catalog-and-products.md)): the
chunk is 225,565 bytes (30,838 gzip), and the build no longer warns about it.
Server output is unchanged.

## [2026-10-20] pipeline | Printful read-back trusts the MD5

`printfulMappingFromReadback` (`scripts/lib/art-product-pipeline.mjs`)
accepted a Printful file whose MD5 differed from the local file when its name
and pixel size matched, and its note said "matched by md5" if any other
placement had matched. A regenerated supplied file keeps its name and size, so
a stale file could have been recorded as verified. A hash Printful gives must
now match; name and pixel size stand in only where Printful gives no hash, and
the note names the weakest match per placement. The 2026-10-20 read-backs (48
products, 108 variants) still pass, all by MD5.

## [2026-10-22] brand | The owner's line replaces "original art"

On `claude/brand-line` the umbrella claim "original art" gave way to the
owner's line, "We don't know what we'll make next. We like art, and we promise
it won't be boring." All brand copy now lives in `app/content/brand.ts`; the
capsules are "our own work" and the artist shops "borrowed from museums". The
homepage opens on a six-tile curiosity grid (`HERO_TILES`), shows the lead
print of every studio capsule (`app/lib/leadPrints.ts`) and drops the capsule
carousel and "More from the edit". Shop All's Featured order rotates studio
products by line (`app/lib/listingLines.ts`), museum products after, paged in
memory (`app/lib/listingPage.ts`) with an exact count.
`scripts/brand.node-test.mjs` blocks the old claim in `app/`. Removed the dead
`buildOriginalArtQuery`, `ORIGINAL_ART_QUERY_FIRST`, `ORIGINAL_ART_TAG`
and `pickVariedProducts`. See [Brand voice](brand-voice.md).

## [2026-10-22] auth | Admin tokens minted from client credentials

The Dev Dashboard app's tokens expire after 24 h, so the server now mints its
own: `app/lib/adminToken.server.ts` exchanges `SHOPIFY_CLIENT_ID` +
`SHOPIFY_CLIENT_SECRET` for an Admin token and caches it until five minutes
before expiry; `SHOPIFY_ADMIN_ACCESS_TOKEN` stays as a static override.
`ReviewsNotConfiguredError` moved there and is re-exported from
`reviews.server.ts`. Tests: `scripts/adminToken.node-test.mjs`. See
[Local development and launch](operations/local-development-and-launch.md).

## [2026-10-23] home | Short homepage: hero, line rail, priced tiles, collection, letters

On `claude/home-rail` the homepage became short: hero, line rail, six
curiosity tiles with price chips, trust strip, "The collection so far",
Letters from Nicosia, footer. New modules: `app/lib/lineRail.ts` +
`app/components/LineRail.tsx` (one circle per released line, gated like the
navigation) and `app/lib/homeTilePrices.ts` (one `@inContext` query for the
tiles' `priceHandle` products, labelled with the card rules, sale-only). The
loader runs the lead prints and the tile prices in parallel, each allowed to
fail. Removed with their bands: `ArtistShopsFeature`, `YourSkyTeaser`,
`ClothingFeature`, `BookNookShelf`, `ToughCaseTeaser`, `FramedArtFeature`,
`HomepageEditorial`, `BrandFilm` (components), `app/styles/artist-feature.css`,
`app/content/homeEditorial.ts`, the pastel-pot and story bands,
`CLOTHING_HOME_FEATURE` and `CLOTHING_HERO_ACCENT`, `BRAND.livingEdit`
and `BRAND.storyBand`, and their CSS (`.sky-teaser`, `.case-teaser`,
`.pastel-pot-teaser`, `.brand-film-*`, `.home-film`, the homepage
`.clothing-feature` rules, the dead `.market-selector` rules). The global
header now returns once the hero's glass pill scrolls away: an
IntersectionObserver toggles `html.home-past-hero`, and the homepage CSS
shows the fixed header with a fade-down (none under reduced motion). The
custom cursor runs only with a fine pointer and without reduced motion.
`--color-oat` joined the tokens. Tests: `scripts/lineRail.node-test.mjs`,
`scripts/homeTilePrices.node-test.mjs`, `scripts/homeRail.node-test.mjs`
(order, header rules, chip CSS, cursor gate, removed-band guard);
`scripts/brandFilm.node-test.mjs` keeps only the CDN check. See
[Routes and pages](modules/routes-and-pages.md) and
[Brand voice](brand-voice.md).

## [2026-10-23] home | Homepage cut to hero, rail, letters; footer in columns

The homepage is now hero → line rail → trust strip → Letters from Nicosia →
footer. The curiosity grid ("So far", six tiles with price chips) and "The
collection so far" (`OriginalArtPreview`, compact) left the page, with their
CSS. Deleted: `app/components/HeroTiles.tsx`, `app/lib/homeTilePrices.ts`,
`scripts/homeTilePrices.node-test.mjs`, and `HeroTile`, `HERO_TILES` and
`BRAND.curiosity` from `app/content/brand.ts` (`BRAND.collection` stays for
Shop All's fallback block). The loader makes no Storefront call and returns
`{seoUrl}` only; codegen dropped `HomepageQuery`, `HomeTilePricesQuery` and
`HomeTilePriceFragment`. Tests: `scripts/homeRail.node-test.mjs` pins the new
order and guards against the cut sections, the Storefront query and the
deleted files; the tile tests left `scripts/brand.node-test.mjs` and
`scripts/mobileLanding.node-test.mjs`. The site footer (`ClaraFooter` in
`app/components/ClaraShell.tsx`) is now brand + sign-up, four link columns
(Shop, Wall art by style, Clara Mendes, Help) and a bottom bar with the
copyright and social links; `scripts/footer.node-test.mjs` pins it. See
[Routes and pages](modules/routes-and-pages.md) and
[Brand voice](brand-voice.md).

## [2026-10-23] home | Footer loses the "Wall art by style" column

The owner asked for a shorter footer, so the nine style landing-page links
(`/collections/abstract-wall-art` and friends, `app/lib/galleryPages.ts`)
left `ClaraFooter` in `app/components/ClaraShell.tsx`; the footer is now
three columns (Shop, Clara Mendes, Help) over the bottom bar, two per row on
phones (`.footer-columns` in `app/styles/app.css`). The pages themselves are
unchanged and still link to each other through their related-page rows and
appear in the collections sitemap. `scripts/footer.node-test.mjs` pins the
three columns and guards the column from returning.

## [2026-10-29] fulfillment | Merchant Center fetches its feeds from the site

The Merchant Center product data came from manual file uploads that expire 30
days after each upload (last one 2026-10-29: 361 items, then South Korea
dropped from both data sources because Google needs KRW prices there). Two
resource routes now serve the same data as tab-separated text for Merchant
Center's daily scheduled fetch: `/feeds/google-merchant.txt` (studio prints,
canvas, cards, postcards, plant pots, Your Sky and the museum prints, hanger,
acrylic, metal, canvas, framed, cards and postcards) and
`/feeds/google-merchant-printful.txt` (museum mugs, cushions and blankets,
listed in the EU only). `app/lib/merchantFeed.ts` builds the rows (SKU ids and
titles identical to the manual uploads, checked item by item against the
2026-10-29 files), `app/lib/merchantFeedShipping.ts` holds the per-profile
rates that single-line Storefront carts confirmed on 2026-10-29, and
`app/lib/merchantFeed.server.ts` reads the catalogue in the Cyprus market and,
for the Printful feed, quotes each Printful profile's EU rate from a one-item
cart (its USD rates convert daily). Responses are cached 6 hours in the
worker's Cache API; a failed build answers 503 rather than an empty file.
Phone cases, activewear and book nooks stay out. Tests:
`scripts/merchantFeed.node-test.mjs`. See
[Fulfillment](modules/fulfillment.md).

## [2026-10-29] analytics | Meta pixel behind marketing consent, and the consent API fix

Added the Meta pixel for catalog ads (`app/components/MetaPixelAnalytics.tsx`,
`app/lib/metaPixel{,.client}.ts`), on only when `PUBLIC_META_PIXEL_ID` is set.
It loads after the visitor allows marketing cookies and sends PageView,
ViewContent and AddToCart with SKU `content_ids`, matching the Meta catalog
"Clara Mendes" fed from `/feeds/google-merchant*.txt`. The GTM component's
payload helpers moved to `app/lib/analyticsItems.ts` for both integrations.
CSP gains Meta's hosts and an explicit frame-src. While testing, the live site
showed that Hydrogen never received the full Customer Privacy API for
returning visitors (the banner script only leaves a stub), so `canTrack()` was
false and no analytics ran for them; `app/components/CustomerPrivacyApiFallback.tsx`
loads Shopify's standalone API when it is missing. Tests:
`scripts/metaPixel.node-test.mjs`. See
[Analytics and attribution](modules/analytics-and-attribution.md).

## [2026-10-29] fix | One Meta PageView after Accept

On the live site, accepting cookies sent PageView twice: once from the
pixel's consent listener and once when Hydrogen re-sent the page's views
(its `publish` turns from a no-op into the real function once `canTrack()`
is true). `app/components/MetaPixelAnalytics.tsx` now keeps one module-level
repeat-view map for both paths. See
[Analytics and attribution](modules/analytics-and-attribution.md).

## [2026-10-29] performance | Lighter pages: no Three.js/GSAP, right-sized images

Mobile Lighthouse on the live site scored 44 (home), 54 (shop) and 72 (a
print page). Every page downloaded ~235 kB gzip of Three.js, GSAP,
ScrollTrigger and Lenis after hydration for one shader and a few fades; the
painted background now draws with plain WebGL (same shader, same colours:
`hexToLinear` repeats Three.js's sRGB-to-linear step) and the chapter
palette and reveals use IntersectionObserver and the Web Animations API, so
the cinematic chunk is ~9 kB gzip. Because a cold WebGL start blocks the
main thread, it now boots after the page's `load` event at the visitor's
first interaction (leaving content already on screen unanimated), and the
shader links asynchronously (`KHR_parallel_shader_compile`) where
supported. The live site also showed that Oxygen
re-encodes WebP from `public/` into larger JPEGs (an 8 kB WebP went out as
25 kB) and ignores `?width=`; the hero backdrop, rail circles and
book-nook card images now ship as compressed JPEGs at the sizes they are
shown. Product pages mount gallery slides past the next one, and the Shop
Pay button, after the page has loaded. See
[Hydrogen runtime](modules/hydrogen-runtime.md).

## [2026-10-29] copy | A shorter homepage hero

The owner asked for the landing-page wording to be very short and poetic,
then for "Wherever it leads" and nothing else. The hero now shows only
*Wherever it leads.* (`BRAND.hero` in `app/content/brand.ts`); its second
line, the "See what we made" button and the "Enter the shop" orb are gone
(`app/routes/_index.tsx`, tests in `scripts/mobileLanding.node-test.mjs`).
Our Story and the founder's letter keep the full line. See
[Brand voice](brand-voice.md).

## [2026-10-29] performance | No public WebP on the storefront

Following the site-speed pass: Oxygen also re-encodes the remaining WebP in
`public/images` (and the ICC-tagged Our Story backdrop) into larger files,
and a transparent WebP into a PNG about five times its size. Every image a
page shows from `public/images` is now a plain sRGB JPEG (a palette PNG for
the transparent clothing accent) at 2-3x its largest CSS size, written
beside its source as `name.w<width>.jpg` by `npm run storefront:images`
from the list in `scripts/lib/storefront-images.mjs`: journal plates
(460 px; the journal's images went from ~2.4 MB to ~220 kB on desktop),
artist-index sheets, gallery-page hero mockups (1000/1600 px `srcset`),
the Our Story portrait and backdrop, Your Sky hero/occasions/swatches,
Pastel Forms and the clothing accent. Curated (book nook) images gained a
`.w1000.jpg` copy, so product pages and 3x phones no longer fetch the WebP
original. WebP sources stay for scripts, feeds and social posts.
Before/after screenshots at 1440 and 390 px matched. See
[Hydrogen runtime](modules/hydrogen-runtime.md).

## [2026-10-29] homepage | "Enter the shop" orb back

The owner asked for the "Enter the shop" orb back on the landing page as it
was before the "Wherever it leads." hero (#163): the pulsing orb and its
label at the bottom of the hero, click or press-and-hold to go to
`/collections/all`. Phones show it too now (they hid it while it repeated
the hero button, which is gone): a third row of the phone hero grid, in flow
below the words. See [Brand voice](brand-voice.md).

## [2026-10-30] brand | the new logo across the store

The owner's official logo (CLARA over MENDES, Mondrian mark) replaces the
italic wordmark and the "CM" favicon. The file in `docs/brand` is traced
into `app/content/logo.ts` by `scripts/trace-logo.mjs` (0.989 overlap with
the file); `BrandLogo` draws it inline: one-line lockup in the header,
stacked lockup in the drawer and the paper-coloured footer; the mark alone on
the favicon and app icons; the stacked lockup on the share card and as the
Organization `logo`. Owner files for checkout, email and social sit outside
the repo. See [Brand logo](brand-logo.md).

## [2026-11-05] clothing | Counter-Diagonal leads /clothing

The owner launched the Counter-Diagonal line (one design, "Inspired by Theo
van Doesburg"; never "Art by") on hoodies, a crewneck, tees, a long sleeve,
a cap, a beanie and a tote, and points New York ads at `/clothing`. New
categories Hoodies, Sweatshirts, T-shirts, Long sleeves and Accessories
(Hats, Tote Bags; the museum tote is "Bags" and stays off). `counter-diagonal`
is a capsule by handle and leads: hero, the default Featured sort, the
capsule filter and its own section, with Quiet Current's after it. Line
pieces list through the approval metafields; the two old drafts are flagged
off. Their PDPs quote checkout's own fee for one piece to the buyer's
country (Printful's profiles, cached an hour), so the figure follows the
market's currency. See [Clothing](modules/clothing.md).

## 2026-11-05 — US market live in USD

The Shopify market "United States" sells in USD (Dynamic FX, rounding up to
the nearest $1.00). It has US shipping zones:
- General: EUR 13.99 under EUR 79, EUR 23.99 from EUR 79.
- Canvas EUR 23.99; phone cases EUR 7.99.
- Printful profiles keep their own US rates.

USD feeds are registered in Merchant Center (CLARA-PRINTS-USD), and there
is a Meta US country feed. A US page shows no euro figure. Structured data
follows a US buyer who can buy the item (USD, US shipping and returns), and
falls back to the Cyprus offer otherwise. The shipping policy has an
"Orders to the United States" section. See
[US market status](../us-market/status.md).

## 2026-11-06 — Colour swatches for clothing

A garment in several fabric colours shows round swatches on its product page
and its `/clothing` card, and the product page gallery follows the chosen
colour (images are matched on the colour their alt text names). Swatch
colours come from Shopify's option swatch, else Printful's catalog hex by
colour name (`app/lib/garmentColours.ts`). This readies Counter-Diagonal for
light and dark fabrics. See [clothing](modules/clothing.md) and
[Add a new garment](../clothing-destination.md#add-a-new-garment-no-code-change).

## 2026-11-06 — Clothing capsules found by metafield; artist quote on the PDP

`/clothing` lists every published collection with
`custom.collection_kind = capsule` that holds a listed garment, with
Counter-Diagonal first and the rest by newest piece; Quiet Current still
counts by handle. A capsule without editorial copy gets a generic block
from its Shopify collection description and image. An artist quote in a
garment's description shows as a pull-quote on its product page, and the
feeds name the capsule in `custom_label_0`. See
[Add a new capsule](../clothing-destination.md#add-a-new-capsule).

## 2026-11-06 — Circle Rhythm and Free Abyss on /clothing

The Circle Rhythm (inspired by Sophie Taeuber-Arp, `circle-rhythm`) and
Free Abyss (inspired by Kazimir Malevich, `free-abyss`) capsules have
editorial entries: credit, intro, band and emblem accent, built by the new
`scripts/build-capsule-art.mjs` from each line's brand-free SVGs (a frieze
of whole shapes, or a strip for a diagonal composition). Their looks
images and `/collections/<handle>` heroes come from the lines' Printful
mockups, which carry the official logo credit (`--looks`).

## 2026-11-06 — Capsule looks images in their /clothing sections

A capsule section on `/clothing` without a colourway chooser (Counter-Diagonal,
Free Abyss, Circle Rhythm) now shows the capsule's looks image in its right
column; Quiet Current keeps its chooser there. The Counter-Diagonal looks
image and collection heroes were rebuilt with the logo-credit hoodie mockup,
so every capsule image carries the official logo, not a typed name.

## 2026-11-06 — Compact /clothing, grouped tabs, Quiet Current retired

`/clothing` is shorter at every size. The hero names every line. One filter
bar holds line chips and grouped category tabs (Hoodies & sweatshirts, Tees
& long sleeves, Accessories, …), which narrow each other and deep-link
through the URL. Cards name their line above the title, the grid is 4/3/2
columns, and the lines are compact tiles. Quiet Current activewear is
retired: its flags are false and its pages redirect to `/clothing`.
`/artists` adds "Clothing inspired by" Theo van Doesburg, Kazimir Malevich
and Sophie Taeuber-Arp, apart from the museum works. See
[clothing](modules/clothing.md) and
[The tabs shoppers see](../clothing-destination.md#the-tabs-shoppers-see-2026-11-06).

## 2026-11-06 — Artist activewear on /clothing

The artist lines' activewear (leggings, sports bra, biker shorts, fitted
tank) lives under one **Activewear** tab: the tank's type "Studio Top" is
its own category (`studio-tops`) in that group, not a tee. "Cream", the
activewear's light fabric, swatches as #EAE2D3 (`PICKED_HEX` in
`app/lib/garmentColours.ts`). On phones the chosen line chip and tab
scroll into view. Test: `scripts/artistActivewear.node-test.mjs`.
Then: activewear swatches use the print bases (Black #171817, not the
catalog black), and the twelve artist activewear products (exact handles,
`isArtistActivewear` in `app/lib/storefrontBasics.ts`) take Printful's
all-over windows: "Processes in 2–7 business days", dispatch 3–8.


## 2026-11-12 — Museum blankets pictured upright

A wide work's blanket print file holds the work a quarter-turn anticlockwise
so it fills the portrait 50 × 60 in print (correct; unchanged). The shopper
preview drew that file as it is, so twelve released blankets showed their
art on its side. The preview now turns such a blanket back to landscape with
the art upright (`blanketTurnedBack` in `scripts/lib/art-product-assets.mjs`,
`previewRenderer: 2` on the blanket family, which joins its source
signature). New family step `npm run product -- media <collection> --family
<f> [--apply]` adds the current preview (and a scene image when one exists)
to a live gallery and moves it first; it never deletes media. Runbook:
[Supplied-file families](../add-products-runbook.md). Test:
`scripts/blanketPreview.node-test.mjs`.

## 2026-11-12 — Gift page and Christmas order-by dates

`/gifts` (`app/routes/gifts.tsx`, `app/lib/giftPage.ts`): museum blankets,
mugs and cushions lead, then framed prints, phone cases, book nooks, Your Sky
and wall art, grouped by price in the buyer's currency; only products the
buyer can buy. Christmas order-by dates per fulfilment line and region in
`app/lib/christmasDelivery.ts`, shown on the gift page and as one line on
product pages. Linked from the footer Shop column and the homepage rail.
See [fulfillment](modules/fulfillment.md#2026-11-12---christmas-order-by-dates).

## 2026-11-12 — What AI assistants crawl

`/llms.txt` is a route now (`app/routes/[llms.txt].tsx`, `app/lib/llmsTxt.ts`),
not `public/llms.txt`: museum collections, product types (with size, dispatch
window and reach), artists and clothing lines come from the released catalogs
and the listed clothing, so a release lists itself
(`scripts/llmsTxt.node-test.mjs`). Product JSON-LD offers carry `shippingRate`
from the feeds' fixed tables. Museum product meta descriptions lead with
type, size, work and artist (`app/lib/museumProductFacts.ts`,
`scripts/museumMeta.node-test.mjs`), and `buildSeoMeta` cuts on a word. IndexNow:
key route plus `scripts/indexnow-submit.mjs` (dry run unless `--apply`).

## 2026-11-12 — Printful fees from a table, no carts on page views

Product pages no longer create a Storefront cart to read the shipping fee
(each cart counted as a no-referrer visit with an add to cart in Shopify
analytics). Clothing and the museum mugs, blankets and cushions read the
fee from `app/lib/printfulShippingFees.ts`, rebuilt by
`npm run shipping-fees`. Printful's own `/v2/shipping-rates` does not match
checkout, so the table comes from checkout quotes. EU buyers also see the
flat Prodigi rate on prints, hangers, acrylic and metal, canvas, framed and
cards (`app/lib/fixedShippingFee.ts`, from `merchantFeedShipping.ts`). See
[clothing](modules/clothing.md).

## 2026-11-12 — Museum Masterpieces: three more open-access museums

`npm run museum -- fetch` now also takes the J. Paul Getty Museum
(`getty-<accession>`, CC0 Open Content, record found by SPARQL), the
Rijksmuseum (`rijks-<object number>`, image under the Public Domain Mark or
CC0) and Yale University Art Gallery (`yale-<object id>`, manifest
"Copyright Statement: Public domain"). Adapters:
`scripts/lib/museum-{getty,rijks,yale}.mjs`; `search` still covers met, aic
and cma only. A Cleveland textile with no "artist" creator falls back to its
designer (William Morris). New unreleased collection `museum-masterpieces`
(ten works, seven new artists; owner approvals recorded 2026-11-12, release pending) with blanket, cushion and
Printful mug families; its supplied files sit on a plain off-white mount with
no AI (`<launchDir>/museum/seven-products-mm`). Test:
`scripts/museumSources.node-test.mjs`.

## 2026-11-12 — Merchant feeds read the fee tables, no carts

The Merchant Center feeds no longer create Storefront carts to quote
shipping (about four a day, each counted as a visit with an add to cart).
The Printful feeds read `app/lib/printfulShippingFees.ts`; the USD fixed
feed reads `US_FIXED_SHIPPING_FEES`, which `npm run shipping-fees` now also
writes from its US cart. Fees that follow the exchange rate are stated 2%
above the table, rounded up (Google: "match or slightly overestimate");
a row no table prices is left out. The cart-quote code and its mutations
are gone from `app/lib/merchantFeed.server.ts`; the 6-hour response cache
stays for the catalogue read. See
[fulfillment](modules/fulfillment.md#where-the-promises-render).

## 2026-11-12 — Weekly shipping fee rebuild in GitHub Actions

`.github/workflows/shipping-fees.yml` runs `npm run shipping-fees` on `main`
every Monday at 04:23 UTC (and by hand). A read-only job quotes checkout;
when an amount, group or line differs from `main` (the date stamp aside), a
second job with no dependencies installed force-pushes
`automation/shipping-fees` and opens or updates one pull request with the
diff, and closes it once checkout matches `main` again. "Not written: ..."
fails the run and proposes nothing. Each run makes 9 Storefront carts, so no
retries. It needs the repository secrets `PUBLIC_STORE_DOMAIN` and
`PUBLIC_STOREFRONT_API_TOKEN` and "Allow GitHub Actions to create and approve
pull requests". The `Validate` job now also runs on pull requests opened by
`github-actions[bot]` (after **Approve workflows to run**), and the
Storefront workflow can be run by hand to validate a branch. Tested against a
mocked Storefront API and GitHub CLI only; the first real run is the
schedule's. See [fulfillment](modules/fulfillment.md#the-monthly-rebuild).

## 2026-11-12 — Shipping fee rebuild: 90-minute timeout

A full `npm run shipping-fees` now takes about 30 minutes (one cart line
swap per listed Printful piece per probe country, about 1,300 for 147
pieces). The weekly workflow's `quote` job had a 20-minute timeout, which
would have stopped every run after its carts were made and before the table
was written; it is now 90 minutes. See
[fulfillment](modules/fulfillment.md#the-monthly-rebuild).

## 2026-11-12 — Fee-table rebuild survives network failures

`npm run shipping-fees` resends a request a network failure stopped, up to
four times, 15 to 60 s apart (`scripts/lib/storefront-request.mjs`): reads
and line swaps after any network failure or a 5xx, a cart create only when
it never reached Shopify, so a retry never makes a second cart. A run that
morning had died on one DNS failure after 5 carts and kept no quotes. See
[fulfillment](modules/fulfillment.md#the-monthly-rebuild).

## 2026-11-12 — Christmas hero and new rail circles

The homepage and shop hero now show the same room dressed for Christmas
(a lit fir tree, candles, gifts, a garland): an edit of the interior photo
made with the Codex image tool, as `hero-christmas*.jpg` in the same three
sizes. The old `hero-interior*.jpg` files stay; point `HERO_BACKDROP`
(`app/lib/heroBackdrop.ts`) back at them after the season. The eight
line-rail circles are new square pictures in one festive style, all local
360 px JPEGs (Gifts and Clothing no longer load from the Shopify CDN). See
[brand voice](brand-voice.md#line-rail).

## 2026-11-12 — Changed public/ pictures need new file names

Oxygen serves `public/` files with `Cache-Control: public, max-age=31536000`,
so a picture replaced under the same name stays old for a year in any
browser that saw it. The Christmas rail circles moved to
`public/images/line-rail/<key>-christmas.jpg`; the earlier pictures are back
at the plain names for after the season (their `lineRail.ts` entries are in
commit 183134e). Rule: a changed image in `public/` always gets a new name.

## 2026-11-12 — Christmas hero: neutral colours

The first Christmas hero had amber walls; with the hero's sepia filters the
homepage looked muddy yellow-brown. It is replaced by a Codex edit that keeps
the original photo's grey-white walls (only the tree lights, candles and lamp
glow warm), as `hero-christmas-neutral*.jpg` (new names, because browsers
keep `public/` files for a year).

## 2026-11-12 — Hero spotlight on phones

The homepage hero's sharp spotlight followed only a mouse, so phones saw a
still, mostly sharp photo. Touch screens now get a smaller spotlight
(170 px radius) that drifts slowly over the room on its own and follows a
finger on the hero, drifting again 2 s after the finger lifts
(`app/lib/heroSpotlight.ts`, effect in `app/routes/_index.tsx`,
`[data-touch-spot]` styles). Only the sharp layer's mask moves; the blurred
layer stays still, so the frame stays cheap (59 fps on a 4x slowed CPU in
phone emulation). Reduced motion keeps the still hero, and the loop sleeps
while the hero is off screen. Tests: `scripts/heroSpotlight.node-test.mjs`.


## 2026-11-13 — Artist names in museum feed titles

The ten Museum Masterpieces works (mugs, cushions, blankets) reached the
Merchant Center feeds without an artist: "Irises Throw Blanket — 50 × 60 in".
The feed found the artist only from four artist tags. It now reads the art
registry by product handle, so all 60 rows say "by Van Gogh", "by Monet",
"by Klimt", "by Vermeer", "by Morris", "by Renoir" or "by Degas", like the
Hokusai rows. `artistShortName()` keeps a name particle with the surname
("Van Gogh", not "Gogh"), which also fixes the /artists description. Tests in
`scripts/merchantFeed.node-test.mjs` and `scripts/artistShops.node-test.mjs`.

## 2026-11-13 — Artist names in museum product page titles

Museum product pages had no artist in the browser title, the share title or
the JSON-LD `name`: "Irises Throw Blanket | Clara Mendes". They now say
"Irises Throw Blanket by Van Gogh | Clara Mendes", from
`titleWithArtist()` in `app/lib/artistShops.ts` (art registry by handle,
four artist tags as the fallback). The feed uses the same helper, so feed
and page titles stay the same. The Shopify title, the page heading (it has
its own byline), order emails and Printful keep the plain title.
`buildSeoMeta()` now leaves out " | Clara Mendes" when the title would pass
62 characters with it, so a long title keeps "by Hokusai" instead of ending
in "| Clara...". Tests in `scripts/museumMeta.node-test.mjs`.

## 2026-11-14 — Euro-area destinations on feed landings

[PR #200](https://github.com/Tassos801/Clara-Mendes/pull/200) lets euro-area
visitors see their shipping destination on EUR feed URLs. The country in
the URL applies when there is no usable visitor country. See
[Fulfillment](modules/fulfillment.md#2026-11-14---euro-area-destinations-on-feed-landings)
and `scripts/googleCommerce.node-test.mjs`.

## 2026-11-15 — Shop audit: purchase path, browsing, server, markets, copy, SEO

A six-area audit of `main` and its fixes, merged from `claude/fix-cart`,
`fix-browse`, `fix-server`, `fix-markets`, `fix-copy` and `fix-seo`.

- Cart: the `/cart` action never throws; failures come back as `{errors}`
  (400 or 502). Order-level discounts come from `cart.discountAllocations`
  (not part of `subtotalAmount`). Cart suggestions follow
  `cardQuickAddMode`: clothing, cases and canvas link to the product page
  instead of one-tap Add. Busy buttons use `aria-disabled`.
- Browsing: search fills short pages from whole following pages; `/gifts`
  reads its curated handles directly; the journal sorts newest first;
  clothing-line tabs keep `capsule=`; a clothing load failure no longer
  takes down the shop pages. Tests in `scripts/browseListings.node-test.mjs`.
- Server: `server.ts` appends the session cookie. Reviews and helpful votes
  are throttled per IP in memory per isolate (blunts bursts only). The
  newsletter welcome code reaches only the new subscriber (JSON reply, or
  once through the session without JavaScript). The orders/paid webhook
  logs `orders/paid NEEDS ATTENTION order <id> (<name>):`, redacts Prodigi
  error bodies and gives Prodigi 4 s. Per-isolate font and plate caches hold
  finished downloads only. `fbq.disablePushState` is set.
- Markets: Printful fees, windows and feed lines are keyed on the art
  catalogue's `printful` route (`isPrintfulArtProduct`), not product type;
  US transit for Printful mugs, blankets and cushions is 7–20 in the feed
  and JSON-LD. The delivery-country form drops the `?country=` pin on
  success and returns `?country-error=1` on failure. Your Sky and the art
  phone case show the Christmas order-by line. Feeds send the product
  page's description.
- Copy: our own work is never "original(s)" (the copy guard now catches
  the plural and "original composition/design/print"); British spellings.
  Registry dates must match the museum evidence word for word
  (`museumSources.node-test.mjs`), so date tidying needs a display
  formatter.
- SEO and shell: `returnFees` is `ReturnFeesCustomerResponsibility`;
  collection ItemLists are plain `ListItem`s; sitemap index types are
  pinned in `SITEMAP_INDEX_TYPES`; robots facet rules come from
  `LISTING_PATHS` and `LISTING_PARAMS`; skip link; text tokens
  `--color-clay-ink` and `--color-moss-ink`.
- Owner decisions the same day:
  - The Christmas hero and line-rail pictures now switch by date, per
    request: 1 November to 6 January (`christmasPicturesSeason`, longer
    than the 25 December order-by season). The root loader picks the
    backdrop (`heroBackdropFor(requestToday(request))`) and sets
    `--hero-backdrop-*` CSS variables the hero stylesheets paint; routes
    preload the root's choice through `meta` (`heroBackdropMeta(matches)`);
    the homepage loader picks the rail pictures. Never at module scope: on
    Oxygen a module's top level has no usable clock. `?today=` previews a
    date.
  - The hidden WebGL paint is gone (it sat under the body's opaque page
    colour); Lenis and the chapter reveals stay.
  - Reviews: every write orders `custom.reviews` approved first, then
    pending drafts, and drops deleted ones (`orderReviewGids`), so drafts
    can never push approved reviews out of the first 50. Approval in
    Shopify Admin is unchanged.
  - The founder's letter says "clothing" instead of the retired tank top.

## 2026-11-15 — Audit follow-ups (owner decisions, second round)

- Feed links: on a product page opened from a link pinning another market
  (`?country=CY` in Poland, Japan or the US), prices and availability stay
  the pinned market's, but the shipping-fee line uses the visitor's own
  country (`visitorMarketCountry`) and the Christmas line shows only when
  the visitor's region matches the pinned market's
  (`christmasRegionForVisitor`). No known fee for the visitor: no fee line.
- Product JSON-LD states no `shippingDetails` where no static rate is known
  (US market, Printful pieces): Google requires
  `shippingRate` in a block. Fixed-rate EU lines keep rated blocks; fees and
  windows for the rest are in the Merchant Center feeds.
- Museum dates display through `displayArtworkDate` (c., British day-month
  order, no "snake year" prefix); the registry keeps the museums' wording.
- Your Sky warns under the gift note about characters the slip font can't
  set (`unprintableCharacters`).
- Not done: newsletter double opt-in. Shopify's API docs don't say that
  writing `PENDING` consent sends the confirmation email, so it would risk
  leaving every new sign-up unconfirmed; see issue #202.

## 2026-11-17 — Black Friday week storefront (branch `claude/black-friday-week`)

- Black Friday week, Fri 20 Nov 00:00 to the end of Mon 30 Nov 2026,
  Asia/Nicosia. The price reduction is three Shopify automatic discounts
  scheduled in admin for the same window ("Black Friday 20% off",
  "Black Friday 20% off prints", "Black Friday 10% off"); product prices,
  JSON-LD and feeds are unchanged.
- `app/lib/blackFriday.ts`: window constants, `isBlackFridayWeek(now)`,
  `blackFridayDiscountPercent(productType, variantTitle)` (20 / 10 / null;
  art prints unframed only, personalised art except framed 20 × 24 in),
  page groups and copy. `blackFridayNow(request)` honours the existing
  `?today=YYYY-MM-DD` preview (noon Nicosia). If the discounts in admin
  change, this file must change with them.
- The root loader sets `blackFridayWeek` from the request time; no page
  sends a document Cache-Control header, so the line turns itself off.
  `BlackFridayAnnouncement` (in `ClaraShell`) is a fixed line above the
  header pill; `--announcement-height` (SSR estimate, then measured) is added
  to `--header-height` so page offsets make room. Checked at 320–1280 px in
  a static mock: no horizontal overflow; three lines on phones.
- `/black-friday` page; product pages show "Black Friday week: N% off, taken
  off in your cart." for an eligible, available selected variant
  (`BlackFridayProductLine`, also on the art phone case page).
- Cart: line `discountAllocations` with titles and the pre-discount line
  price were not read before; now shown (see Cart And Checkout).

## 2026-11-17 — Black Friday week: clothing scope

The 10% tier no longer covers hats (caps and beanies) or the premium
hoodies. `app/lib/blackFriday.ts` drops the Hats type and leaves the
premium hoodies out by handle (`isBlackFridayExcludedHandle`); the
product-page line, the `/black-friday` grids and the page copy follow. The
automatic discount in Shopify admin was changed to match on the same day.

## 2026-11-17 — Feed image links ask for a JPEG

Every feed `image_link` on Shopify's CDN now carries `format=pjpg`
(`feedImageUrl` in `app/lib/merchantFeed.ts`). The CDN picks the format
from the Accept header, so a plain file link gives WebP to a fetcher that
accepts it; Meta's catalogue takes JPEG or PNG only and had marked the
Museum Masterpieces items "missing or invalid images". The new link also
makes Meta fetch those images again. Prices, titles and ids are unchanged.

## 2026-11-17 — Black Friday week starts on 17 November

The owner moved the start to today: the window is now Tue 17 Nov 00:00 to
the end of Mon 30 Nov 2026, Asia/Nicosia (`BLACK_FRIDAY_START` in
`app/lib/blackFriday.ts`). The automatic discounts in Shopify admin now
start today too. Page copy: dates line "Until Monday 30 November", meta
description "until 30 November", and the before-message no longer names a
date. End date, discount rules and the announcement line are unchanged.

## 2026-11-17 — Editions: Art & Words blankets

Catalogue support for edition collections (print catalog `edition`,
art-product `editionFiles`) and the first three Art & Words blankets as
data: Great Wave, Mondrian's Composition with Red, Yellow, and Blue,
Kandinsky's Painting with Troika. Edition files are checked against their
base files (changed only inside the declared text boxes), need the owner's
approval of the file itself, and their words, font and boxes are in the
asset signature. Nothing was staged in Shopify or Printful. Details:
[catalog-and-products.md](modules/catalog-and-products.md), runbook step 6.

## 2026-11-17 — Art & Words blankets staged as hidden Drafts

Staged the three `art-and-words` quote-edition blankets (Great Wave, Mondrian
Composition with Red, Yellow, and Blue, Kandinsky Painting with Troika) with
`stage --family blanket --apply`, synced them in Printful (`printful --apply`,
catalogue variant 10986, print files matched by md5) and recorded the mapping
with `mapped --printful`. Products stay Draft, unreleased, not published;
`verify` shows all three handles 404 and out of the sitemap. Ids and mappings
are in `data/art-product-catalog.json`. Release waits for the owner: confirm
the two ppi exceptions (Great Wave 62, Troika 48) and the placeholder price
(EUR 64.99, the plain blanket's), and check the three Drafts share the live
Great Wave blanket's Printful shipping profile (they do per the staging
readback). The runbook's "Free EU shipping – artist products" profile was
never created; that is now an open question rather than a release step.
Details: [catalog-and-products.md](modules/catalog-and-products.md), runbook
step 6, [open-questions.md](open-questions.md).

## 2026-11-17 — Art & Words blankets: Codex product-photo brief

[art-and-words-product-photos.md](../art-and-words-product-photos.md) briefs
a Codex session on the owner's PC to make one in-room scene per quote
blanket: the files and scene paths, the exact quote, credit and brand text
with their upright positions, a shot list, a word check with a
pixel-composite fallback, the output spec and the `media --family blanket`
step. The runbook's scene note now accepts such a photo. No images were
made in this session (no Codex, launch folder or token in the cloud
container).

## 2026-11-17 — Art & Words blankets released

The owner confirmed the two ppi exceptions (Great Wave 62, Troika 48), the
print files and credits as approved, and a price of EUR 69.99 (EUR 5 above the
plain blanket). The three quote blankets were released by hand in Admin, the
steps of `release --apply` (no token or launch folder on the Mac): price, the
two pending tags removed, Active, published to Clara Mendes and Clara Mendes
Headless. Inventory stays tracked at the Printful location (9,999), matching
the live plain blankets, so orders route to Printful; the catalog records the
pipeline's `tracked: false`. Each gallery gained an in-room scene (Codex room,
real print pixels on the blanket face). `data/art-product-catalog.json`
records `released: true` and the price; the edition test pins it, and the
`llms.txt` blanket example stays the plain Great Wave blanket. Details:
[catalog-and-products.md](modules/catalog-and-products.md).

## 2026-11-18 — Art & Words release reviewed (PR #215)

Review of the release on the office PC, against the live shop. Passing:
`verify art-and-words --families` 15/15 (available, EUR 69.99, add to cart,
PDP 200, sitemap); the three are in both Printful feeds at 69.99 with the
blanket shipping columns; checkout quotes the same delivery rate as the plain
Great Wave blanket in Germany and the United States; US price USD 79 (plain
USD 73); the Black Friday 20% automatic discount covers them (cart 69.99 to
56.00), as their pages and `/black-friday` say; Hokusai's artist shop lists
the quote blanket after his plain blankets.

Corrected: the release entry above says the tracked inventory matches "the
live plain blankets, so orders route to Printful". Read from Shopify: only
the plain Great Wave blanket is tracked; the other 27 live blankets and all
live museum mugs and cushions are untracked, and the routing reason was
never measured. [catalog-and-products.md](modules/catalog-and-products.md)
now states what was read, and the question is in
[open-questions.md](open-questions.md).

Code: `exampleProduct` in `app/lib/llmsTxt.ts` uses `editionFileOf` instead
of a second edition lookup; the `llms.txt` test again names the exact example
(first released plain product, an edition only when there is none) and
covers the edition-only case; the edition test compares the edition price
with its plain blanket instead of pinning the plain price.

Left open: two of the three page titles are cut at 62 characters on a
dangling word ("... Art & Words by...", "... Throw Blanket, Art &..."), from
`truncate` in `app/lib/seo.ts`; nine older museum product titles already end in
"by...".

## 2026-11-18 — Page titles no longer end on a hanging word

A title longer than 62 characters was cut at a word, whatever the word: two
of the three Art & Words pages read "... Art & Words by..." and "... Throw
Blanket, Art &...", and nine older museum products ended in "by..." or
"with..." (the item left open above). `truncate()` in `app/lib/seo.ts` now
steps back past a closing connector ("by", "&", "and", "of", "with", ...),
so those read "... Art & Words...", "... Throw Blanket, Art..." and
"... Throw Blanket...". It serves the page title, the share title and the
meta description alike. Of the 282 live products, eleven page titles and
seven share titles change, all museum products; no two products share a
title. The artist's name is still in the share title where its 70
characters allow, in the meta description and in the page byline. Tests in
`scripts/museumMeta.node-test.mjs`.

## 2026-11-18 — Customer paths pass

One pass over the four buyer paths, built in four lanes and merged on
`claude/cx-paths`.

- Discovery: `/black-friday` shows products sooner on phones and gives the
  order-by dates for the buyer's region (EU, US or none)
  (`app/routes/black-friday.tsx`). Product cards say "20% off in your cart",
  "10% off …" or "Unframed: 20% off …" during the week, from the same rules
  as the product page (`app/lib/blackFridayCard.ts`, `ClaraProductCard`).
  An empty search offers seven links (`SearchResults.tsx`); Gifts leads the
  Shop menu (`app/lib/navLinks.ts`); the "Enter the shop" words under the
  orb are a link (`app/routes/_index.tsx`); BF and gift chips are 44 px.
- Product page: the delivery chip says "Dispatched in X–Y business days",
  as the Shipping row does; a plain blanket and its Art & Words edition are
  each other's first "Pair with" (`app/lib/artistShops.ts`); a variant the
  sale leaves out says "Not in the Black Friday offer"
  (`app/lib/blackFridayProductNote.ts`, also in `SkyStudio`); a garment's
  fit note and a Size guide link sit under the size buttons; the empty
  reviews block is one quiet line; "Adding…" everywhere.
- Cart: the summary card holds its content at every width; code rows sit
  together; the summary names the delivery country and the Christmas
  order-by date (`app/lib/cartDelivery.ts`); clothing is suggested only
  for carts with clothing; the empty cart links to `/black-friday` during
  the week. See [cart and checkout](modules/cart-and-checkout.md).
- Trust: `/contact` opens on its heading and answers "Where is my order?"
  at `#order-help`; the footer Help column links it and Contact; shipping,
  privacy and terms open with "On this page" links
  (`app/lib/policySections.ts`) and end with the support email; the 404
  page adds Search and Contact, and other errors show raw detail on the dev
  server only (`app/root.tsx`).

No prices, discounts, fees, policy text or product data changed. Tests:
`blackFridayCard`, `productPageCx`, `cartDelivery`, `policySections`,
`errorPage` node tests, plus updated footer, navigation and landing tests.

## 2026-11-18 — Cookie banner on phones; Art & Words page

- Cookie banner: up to 640 px wide, Shopify's privacy banner
  (`#shopify-pc__banner`) is a compact bottom sheet in the shop's colours
  and type (182 px at 390 × 844, was 411 px), with Accept and Decline the
  same size and style (44 px tall). While the cart drawer is open the
  banner sits under it, so "Continue to checkout" is never covered (also
  on desktop, where it was covered too). CSS only, end of
  `app/styles/app.css`; wording, consent logic and timing unchanged. See
  [analytics and attribution](modules/analytics-and-attribution.md#consent).
- `/collections/art-and-words` (was 404) renders a short landing page for
  the Art & Words edition: the catalog's released products of the
  `art-and-words` collection as the usual product cards, selected by the
  collection's title tag (`app/lib/editionPages.ts`). It is in the custom
  sitemap, and an edition product's breadcrumb links to it. Museum
  collection slugs stay 404 by design (sold through `/artists/<artist>`).
  Test: `scripts/editionPages.node-test.mjs`.

## 2026-11-18 — Shipping fee rebuild is monthly

`.github/workflows/shipping-fees.yml` now runs on the 1st of each month at
04:23 UTC (was every Monday). Shopify analytics counted the first scheduled
run (2026-11-16) as 1,329 sessions with no referrer that added to cart. That
matches the run's roughly 1,300 cart line swaps, not the 9 carts the
workflow's notes expected, and a weekly run made the store's session count
useless. The feeds' 2% allowance (`FEED_EXCHANGE_ALLOWANCE_PERCENT`) is
unchanged, so after a larger move of the exchange rate the workflow should
be run by hand. See [fulfillment](modules/fulfillment.md#the-monthly-rebuild).

## 2026-11-18 — Meta pixel: more than one dataset

`PUBLIC_META_PIXEL_ID` takes one id or several separated by commas
(`normalizeMetaPixelIds`, `initializeMetaPixels`): one `init` per dataset,
and PageView, ViewContent and AddToCart go to all of them. Reason: Purchase
and InitiateCheckout arrive only on Shopify's dataset 970146215610819 (the
one the ad account can use), while the storefront reported to
2509864056173154 alone, so no dataset held the whole journey. Consent,
events and CSP are unchanged. The second id reaches production only when
the Oxygen variable lists both, and that must wait until this code is live:
the old code reads a list as "no pixel". See
[analytics and attribution](modules/analytics-and-attribution.md). Test:
`scripts/metaPixel.node-test.mjs`.

## 2026-11-18 — llms.txt: prices and the gift season

`/llms.txt` now gives each museum product type its lowest released price
("From €64.99." for throw blankets), read from `data/print-catalog.json` and
`data/art-product-catalog.json` (`lowestPriceEUR`, `fromPriceEUR` on
`releasedMuseumFamilies`); checked against the live product pages. A
"This season" section after the key facts carries the Black Friday offer
from `BLACK_FRIDAY_COPY` while `isBlackFridayWeek` holds, and the EU and US
Christmas order-by dates from `christmasNotices` while each is still ahead,
so it matches `/black-friday` and `/gifts` and empties itself after
Christmas. The route passes the request time (`blackFridayNow`, so
`?today=` previews work); `buildLlmsTxt()` without it leaves the section
out. Reason: ChatGPT already sends buyers, and an assistant answering a
gift question needs price, offer and "will it arrive by Christmas". See [routes and pages](modules/routes-and-pages.md). Test:
`scripts/llmsTxt.node-test.mjs`.

## 2026-11-19 — Structured data: each variant has its image and description

Search Console's live test of a product page (`painting-with-green-center-acrylic-print`)
reported "Merchant listings: 3 invalid items": every `Product` under
`hasVariant` lacked `image` (critical) and `description` (warning). Google
reads each variant by itself and does not inherit them from the
`ProductGroup`. `productVariantSchema` (`app/lib/seo.ts`) now gives each
variant its own image when Shopify has one (a garment colour), the product
image otherwise, and the product description cut to 200 characters (up to 50
variants repeat it). The group itself, offers, prices and shipping blocks are
unchanged. See
[catalog and products](modules/catalog-and-products.md#2026-11-19---variants-in-structured-data).
Test: `scripts/productSchema.node-test.mjs`.

Search Console on the same day (domain property, 255 indexed, 811 not):
568 "alternate page with proper canonical" (option links, as intended), 78
"duplicate without user-selected canonical" (option links crawled 17-18 Nov;
the live pages do declare the canonical, and the live test reads it), 28
blocked by robots.txt (facet links, as intended), 6 soft 404 (empty
capsule + type filters crawled before the robots facet rules), 7 old 404s,
63 discovered and 42 crawled but not indexed. Indexing was requested by hand
for the seven museum artist pages.

## 2026-11-20 — Homepage rail: Blankets, Cushions and Mugs circles

The owner asked for separate homepage circles for blankets, cushions and
mugs. They sit after Gifts (Prints, Gifts, Blankets, Cushions, Mugs,
Artists, ...) and open the shop filtered by product type
(`/collections/all?type=Blankets`, `Cushions`, `Mugs`). Pictures: Van Gogh's
wheat field blanket, Morris's Strawberry Thief cushion, Van Gogh's Night Cafe
mug, cropped square from the 12 Nov product scenes (Christmas) and the plain
product photos (rest of the year). Eleven circles no longer fit the old
desktop sizes, so rings shrink to 80px at 1200px and the swipe row starts
below 1200px instead of 981px, with a thin scrollbar for a mouse. See
[brand voice](brand-voice.md#line-rail). Test: `scripts/lineRail.node-test.mjs`.

## 2026-11-20 — Bug hunt fixes: Black Friday links and copy, phone case stock, sale end

Four defects from a crawl and code review of the live shop on 20 Nov:

- `/black-friday` "See all" for Prints, Clothing and activewear, and Canvas
  and framed art opened the whole shop. Those links carried several `type=`
  values, and the shop lists one product type at a time
  (`normalizeSingleProductTypeSearch` clears a request for several). A link
  now names one type at most (`blackFridayGroupLinks` in
  `app/lib/blackFriday.ts`): one link per type ("All art prints", "All
  hanger prints"), and the clothing group links to `/clothing`.
- The page said "10% off ... canvas and framed art" and also "Not included
  ... framed art prints". The second phrase is gone: no art print is sold
  with a frame option today, and "Framed Art" products are in the 10% tier.
- The Art Tough Phone Case page's JSON-LD said `OutOfStock` on its plain URL
  (no phone model chosen, so no variant). It now follows whether any case
  can be bought until a model is chosen, then that variant
  (`toughCaseOfferAvailable` in `app/lib/toughCase.ts`).
- A tab opened before the end of the sale kept "20% off in your cart" on
  cards and product pages after it, because React Router keeps the root
  loader's `blackFridayWeek` across client-side navigations. The sitewide
  line, the cards and the product line now read `useBlackFridayWeek`
  (`app/lib/useBlackFridayWeek.ts`): the root loader's answer, switched off
  by the browser's clock at the end. The clock never switches the week on.

Tests: `scripts/blackFriday.node-test.mjs`,
`scripts/toughCaseFulfilment.node-test.mjs`. Not changed: the sale still
ends at midnight Nicosia time for every buyer, and the `orders/paid`
webhook findings from the same review (test orders, silent loss after
Shopify's retries) are open.

## 2026-11-23 — Paid-order webhook: test orders stay out of the lab, unsent orders leave a line

Findings 6 and 7 of the 20 November bug hunt (code review only; no test
order was placed and no order has been lost).

- A Shopify test order (`test: true`) with a personalised or phone case
  line was sent to whatever Prodigi API the environment pointed at, so a
  test checkout in production would have been printed and charged. It is
  now acknowledged and not sent unless the API is the sandbox
  (`isTestOrderForLiveLab` in `app/lib/sky/fulfilment.ts`,
  `isProdigiSandbox` in `app/lib/prodigi.server.ts`).
  `scripts/sky-replay-order.mjs` applies the same rule.
- Retryable failures and missing configuration answered 5xx without the
  `orders/paid NEEDS ATTENTION` line, so an order that outlived Shopify's
  retries left nothing to search for. Every attempt that leaves a paid
  order unsent now writes the line (order id and name only).
- An order with no line for this integration is acknowledged before any
  configuration is read, so a missing secret no longer fails deliveries for
  ordinary print orders.
- The decision moved from the route to `handlePaidOrder`
  (`app/lib/sky/paidOrder.server.ts`) so tests can run it. The route
  comment said Shopify retries 19 times over 48 hours; the documented
  policy is 8 times over the next 4 hours.

Wiki: `docs/llm-wiki/modules/fulfillment.md` (2026-11-23 section). Test:
`scripts/paidOrderWebhook.node-test.mjs`.

## 2026-11-23 — Bug hunt, minor items: phone list order, cart title, sale page in the sitemap, HEAD for public files

The four low findings of the 20 November bug hunt.

- The "Select your phone" list followed manifest order, which is the order
  the lab's catalogue grew in: iPhone 14 Pro Max before iPhone 14, iPhone
  16e after the iPhone 17 models, Galaxy S23 FE after the S24 models.
  `toughCasePhoneGroups` (`app/lib/toughCase.ts`) now orders each brand by
  generation, then base, e/FE, Mini, Plus, Pro, Pro Max/XL, Ultra. Display
  only: the manifest and the Shopify variants keep their order (the
  pipeline checks variants against the manifest).
- The cart page title was "Clara Mendes | Cart"; every other page ends
  with the shop name. Now "Cart | Clara Mendes".
- `/black-friday` was in no sitemap. It is indexable only while the sale
  is open, so the custom sitemap now lists it by a dated rule
  (`seasonalSitemapPaths` in `app/lib/sitemap.ts`): while the sale is open
  and until one cache lifetime (24 h) before the end. The older guard
  "nothing permanent links the page" stays true and its test now says so in
  those terms: never in the permanent list, never at or after the end.
- A HEAD request for a file in `public/` answered 404 although GET answered
  200: Oxygen serves those files before the app for GET only.
  `server.ts` now answers such a HEAD from a GET of the same file
  (`app/lib/publicFileHead.server.ts`). This one can only be confirmed on
  the live site, after deploy: local dev serves `public/` differently.

Tests: `scripts/phoneModelOrder.node-test.mjs`,
`scripts/publicFileHead.node-test.mjs`, `scripts/sitemap.node-test.mjs`,
`scripts/blackFriday.node-test.mjs`. Wiki:
`docs/llm-wiki/modules/hydrogen-runtime.md` ("HEAD for public files"),
`docs/llm-wiki/modules/routes-and-pages.md` (`/black-friday` row).

## 2026-11-23 — Feed titles lead with the product on blankets, cushions and mugs

The first week of Google Shopping ads showed the museum home lines mostly
for searches for the painting or the artist ("vermeer milkmaid"), not for
the product. A search engine weighs a title's first words most, and the
titles began with the work.

- `homeFeedTitle` (`app/lib/merchantFeed.ts`) writes the Printful home
  titles product first: "Throw Blanket, The Milkmaid by Johannes Vermeer —
  50 × 60 in (127 × 152 cm)", "Cushion Cover, …", "Cushion with Insert, …",
  "Ceramic Mug, … — 11 oz (325 ml)". The artist's whole name comes from
  `productArtistFullName` (`app/lib/artistShops.ts`).
- Checked against the live catalogue: in each Printful feed (EUR and USD)
  171 of 611 rows change, in the `title` column only; the two fixed-rate
  feeds are identical. Item ids, links, prices and the `size` attribute do
  not change, so Merchant Center keeps every offer.
- The Shopify titles, page titles and Meta's product-level titles are
  untouched.
- In the Google Ads account the same day (not in this repository):
  negative keywords for bare artist and painting names and for words such
  as "painting" were added to the Shopping campaign.
- For the next sale, see the new entry under "Measurement And Growth" in
  `docs/llm-wiki/open-questions.md`: a cart-only discount does not show in
  Shopping ads in every country.

Wiki: `docs/llm-wiki/modules/fulfillment.md` (feed bullets). Test:
`scripts/merchantFeed.node-test.mjs`.

## 2026-11-23 — Four more William Morris patterns staged (blanket, cushion, mug), unreleased

The first week of Google Shopping search terms showed one clear group of
searches for a product, not for a painting: William Morris cushions,
throws and mugs. The shop had one Morris pattern (Strawberry Thief).

- Four works from the Cleveland Museum of Art (CC0), added to Museum
  Masterpieces as prints 11 to 14: Honeysuckle (1937.697), Kennet
  (1937.698), Tulip (1937.579) and Peacock and Dragon (1953.330). Each has a
  throw blanket, a cushion (four variants) and a mug: 12 products,
  `CM-MM-11` to `CM-MM-14`, at the collection's existing prices.
- State: Shopify **Drafts** (tracked at 0, DENY, pending tags), files in the
  Printful library and every variant synced and recorded (`mapped`).
  `status` says "owner reviews → release". Nothing is released.
- Still the owner's: the rights and master reviews of the four works, the
  approval of the four printed areas in `data/museum-crops.json`
  (`approval.approved` is false), `suppliedApprovals` for the files,
  switching "Fulfil with Prodigi" off on the 12 products, the shipping
  profile, and the release itself.
- Print files: the same script as the first ten works
  (`<launch>/museum/seven-products-mm/scripts/build_supplied.py`, no AI):
  the printed area of the cloth, without borders, selvedges or the "Morris
  & Company" mark on Kennet, pasted unchanged on the off-white mount. The
  woven Peacock and Dragon blanket file needed JPEG quality below 80 to fit
  Printful's 20 MB upload (`--min-quality=70`, a new option, default 80).
  All files meet their ppi floors; no exception was needed.
- Two pipeline fixes found on the way:
  - `scripts/lib/museum-cma.mjs` read the creator role "designer" but not
    Cleveland's older wording "designed by", so Tulip and Peacock and Dragon
    failed the attribution screen with no artist. Both wordings now count;
    "designed in imitation of" (Snakeshead) still does not.
  - `scripts/prepare-print-assets.py` stopped on Peacock and Dragon's
    original (14702 × 18164 px) at Pillow's decompression-bomb limit. The
    limit is now 400 MP for these checksum-verified museum files.
- Not taken: Marigold (1937.699). The cloth is a tall strip (about 1:1.8)
  that would need a section crop for every product, and the artist page
  says the products keep the whole printed pattern.
- The collection copy now says "William Morris patterns" (was "one William
  Morris pattern") in both catalogues.

Test: `scripts/museumSources.node-test.mjs` (the two role wordings). The
catalogue, crop, artist and image tests cover the new entries as data.

## 2026-11-23 — `media` recognises a gallery image with fine texture

`npm run product -- media` decides whether a gallery image is the current
preview or scene by comparing pixels with the local file
(`compareDeployedImage`). It used the print-file limit (mean difference 3
of 255, calibrated on Oxygen's re-encode of the phone-case files). Shopify's
CDN moved the 1600 × 2000 preview of the woven Peacock and Dragon blanket by
3.19, so `media` took its own upload for another picture: the run failed
its check and would have added the preview again on every run.

- Gallery images now have their own limit, `MAX_GALLERY_REENCODE_DIFFERENCE`
  = 4 (`scripts/lib/art-product-assets.mjs`), used only by `media`. Print
  files and deployed case files keep 3. Another artwork or a 2% shifted crop
  still fails at the gallery limit (test in
  `scripts/verifyHelpers.node-test.mjs`).
- Left from the failed run: `peacock-and-dragon-blanket` (Draft) holds its
  flat preview twice (first and third image, the room photo between them).
  `media` never deletes; the owner removes the third image in Admin.
- The twelve William Morris Drafts each have a room photo as their second
  image (made by Codex to a brief: the room and the blank product are
  generated, the printed pattern is the museum pixels put on by code;
  sidecars in `<launch>/museum-masterpieces/<family>/scene/`).
- Open: the 30 released Museum Masterpieces products still say "one William
  Morris pattern" in their Shopify descriptions (written when they were
  staged). That is true until the four new patterns are released; no
  pipeline step rewrites the copy of a released family product.

## 2026-11-23 — Four William Morris patterns released (blanket, cushion, mug)

The owner reviewed the board of designs and room photos and said "Approve,
release" in chat. Recorded and done on that word:

- `npm run museum -- review … --rights cleared` and `--master cleared` for
  `cma-1937.697` (Honeysuckle), `cma-1937.698` (Kennet), `cma-1937.579`
  (Tulip) and `cma-1953.330` (Peacock and Dragon), by "Tassos".
- The four printed areas approved in `data/museum-crops.json`.
- Shipping: nothing to move. Printful had put all 24 variants into its own
  profiles when they were synced (mug `#PF-FRG24`, cushion cover
  `#PF-FRG42`, cushion with insert `#PF-FRG23`, blanket `#PF-FRG43`), the
  profiles the released pieces use. Checked per variant in Admin → Settings
  → Shipping → a profile → Manage products (the app token cannot read
  delivery profiles).
- Prodigi: "Fulfil this item with Prodigi" switched off on the 12 listings
  in the Prodigi dashboard (sales channel, connected listings); a fresh
  load shows 12 of 12 "Not fulfilled by Prodigi".
- `npm run product -- release museum-masterpieces --family
  blanket,cushion,printful-mug --only … --apply` set the 12 products Active.
  The token cannot publish, so they were put on the Clara Mendes and Clara
  Mendes Headless channels in Admin (bulk action on exactly those 12), and
  the second run confirmed them through the Storefront API and wrote
  `released` to `data/art-product-catalog.json`.

Seen on the way, for the owner: the Prodigi dashboard marks the Shopify
channel "Requires reconnection. Update now". Not touched: reconnecting
grants the app new access, which is the owner's decision. Until it is done,
it is not known whether orders for Prodigi-made products still reach
Prodigi through the channel.

Still open after this entry: add the 24 new item ids to the Google Ads
product groups once Merchant Center lists them; the duplicate preview on
`peacock-and-dragon-blanket`; the "one William Morris pattern" sentence in
the 30 older Museum Masterpieces descriptions.

## 2026-11-24 — Cosmetic pass: fonts, type scale, one card layout

From a desktop and phone review of the live store. Changes:
- Fonts: Inter is now loaded (it was listed first but never loaded, so
  each device showed its own system font); headings fall back from
  Georgia to Gelasio, which matches Georgia's metrics, on devices without
  Georgia. Packages `@fontsource-variable/inter` and
  `@fontsource-variable/gelasio`.
- Type scale: 403 fixed font sizes below heading size were mapped onto
  five tokens (`--text-xs` … `--text-xl`, 12–20 px); the smallest labels
  (9.3–11.5 px) are now 12 px.
- Product cards: the type chip moved from the image to a label above the
  name, like the clothing cards; price under the name; the arrow button on
  multi-option products was removed (the "+" quick add stays); the sale
  line under the price became a tag ("−20%") beside it; the first word is
  italic only for artwork or design names. The generic
  `.product-card-copy` rules in `app.css` had been overriding the card's own
  title size; the card rules are now scoped under `.cm-card`.
- Shop page and clothing page share one content width and tile colour;
  the shop toolbar no longer stays pinned on desktop (the "Filter & sort"
  shortcut now shows at every width). The phone banner has a darker shade
  behind its text.
- Product page: Shop Pay button is a 48 px pill the width of Add to cart
  (`reset.css` capped forms at 400 px, which left Add to cart narrower on
  wide screens); artwork has square corners; the empty reviews block is one
  line.
- Sale bar: phones show a one-line short version.
- Our Story header uses the same search and bag icons as the other
  headers, and on phones the same one-row layout as the homepage.

Not done: tile backgrounds baked into product photos (white, cream, warm
grey) still differ; matching them needs the mockups re-rendered.

## 2026-11-25 — Feeds list each item's other images

The four Google feeds have a new column, `additional_image_link`: up to
ten more images per item, as JPEG links, joined by commas
(`additionalFeedImages` in `app/lib/merchantFeed.ts`). The feed query now
reads every product image and the option values. An item gets the images
its product page shows for that variant: a garment's images for its
colour (`imagesForColour`), an art print's room views at its size
(`filterGalleryImagesForSize`). An image that another variant has as its
own (another artwork, a framed finish) stays out. Why: Merchant Center's
store quality report scored "Images per offer" Low (1 image); built from
the live catalogue, the site feed now averages 2.0 images per item and the
Printful feed 4.8. Ids, titles, prices, main images and shipping values
are unchanged. Meta reads the same column from these feeds.

## 2026-11-25 — Storefront refinements: photos, rail prints, artwork titles

Product cards show their photos in their own colours: the `saturate(0.92)`
filter and the hover shade (`.cm-card-veil`) are gone from
`app/components/ClaraProductCard.tsx`, so the photo on the card matches its
source image at rest, on hover and on keyboard focus. The quick-add button's
own glass is darker (0.58 → 0.76, hover 0.90) so its "+" stays above 7:1 on a
white photo without the shade. The homepage line rail
(`app/components/LineRail.tsx`) shows each line as a square paper mount
(`--color-paper`, 4px inset, 1px `--color-soft` rule; hover turns the rule
clay) with its label left-aligned beneath; sizes, order and links are
unchanged. The artists index (`app/routes/artists._index.tsx`,
`app/styles/artists.css`) puts each work in a `figure` with its short title
in a serif caption; narrow phones hide the third figure.

## 2026-11-25 — Refinements polish: even rail, balanced titles, whole-word notes

A second pass over the day's three refinements. The line rail's labels
drop one type step (`--text-sm`) from 1200px to 1439px, where the mounts are
80px to 95px wide: "Book Nooks" was wider than its mount there, so the gap
after it was up to 14px larger than the rest; the prints are now evenly
spaced from 1280px up. Artists-index captions use `text-wrap: balance`
(no lone "Bridge" or "Red" on a second line). `firstSentence`
(`app/lib/artistShops.ts`) stops a long sentence at its last whole word:
five artist rows ended mid-word ("left almost b…"). (Corrected the same
day: the artist-shop meta descriptions never ended mid-word, because
`truncate` in `app/lib/seo.ts` already tidied them; see the next entry.)
Search results and the cart's suggestion thumbnails lose
the same `saturate(0.92)` the product cards lost. The footer and home-rail
source tests normalise line endings, so the suite passes on a Windows
(CRLF) checkout.

## 2026-11-25 — First sentences do not end on a hanging word

The whole-word cut above let two artist-shop meta descriptions end on a
hanging word ("worked through Cubism in…", "Monet, Sisley and…"): a cut
of 155 characters or fewer passes through the SEO `truncate` untouched,
which used to tidy every one. `firstSentence` now also backs past a
hanging "of", "and", "in" and the like, with the word list the SEO
descriptions use (`DANGLING_END`, moved to `app/lib/textCut.ts` so both
share it without an import cycle). The four cut descriptions end on the
same words as before the whole-word cut, and the Klimt row's note ends
"against a field…" in place of "a field of…".

## 2026-11-27 — Feeds: product-first descriptions, material, product_type, sale_price

The Printful home lines (blankets, cushions, mugs) now open their feed
description with what the item is: one sentence naming the product, the
work and the size, then the page's own product facts, then the rest of the
page's copy (`homeFeedDescription` in `app/lib/merchantFeed.ts`). The page
opens with the story of the work, and with that as the opening Google
matched these items to searches for the painting, as the titles once did.
`material` is filled for those lines (Polyester, Ceramic). Every feed gains
`product_type` (section > Shopify product type > artist or capsule) and
`sale_price` (a compare-at price above the price; empty today, no product
has one). Checked against the live feeds: same items in the same order,
and no other column changes. Product pages are unchanged. Details in
[fulfillment](modules/fulfillment.md); the next-sale question in
[open questions](open-questions.md) is updated.

## 2026-12-01 — Six more Museum Masterpieces works staged (blanket, cushion, mug); a pattern can run edge to edge

Six works join Museum Masterpieces as prints 15 to 20, each with a throw
blanket, a cushion (four variants) and a mug: 18 products, `CM-MM-15` to
`CM-MM-20`, at the collection's existing prices.

- Four William Morris patterns, cut edge to edge: Willow Bough (The Met
  384022, wallpaper, 1887), Trellis (The Met 384020, wallpaper, printed
  1864), Violet and Columbine (Cleveland 1953.329, woven wool and mohair,
  1883) and Marigold (Cleveland 1937.699, printed cotton, 20th century).
- Two pictures on the off-white mount, as before: Hokusai's South Wind,
  Clear Sky (Red Fuji) (Cleveland 1930.189) and Van Gogh's Sunflowers of
  1887 (The Met 436524).
- State: Shopify **Drafts** (tracked at 0, DENY, pending tags, not on the
  online store), files in the Printful library, all 36 variants synced and
  recorded (`mapped`, every file matched by md5). `status` says "owner
  reviews → release". Nothing is released, and there are no room photos yet
  (`media`).
- Still the owner's: the rights and master reviews of the six works; the
  approval of the six printed areas in `data/museum-crops.json`
  (`approval.approved` is false); a ppi exception for five files (below);
  the William Morris curator's note (below); "Fulfil with Prodigi" off on
  the 18 listings; the shipping profiles (the app token cannot read them);
  the release; then Merchant Center and the ad product groups.

### Cover: a pattern fills the product

The first five Morris patterns sit on the off-white mount like a painting,
which leaves bands of mount above and below a cloth (a fifth of the Tulip
cushion). The four new patterns are wider or taller still, so the supplied
files' build (`<launch>/museum/seven-products-mm/scripts/build_supplied.py`)
has a second layout:

- `--cover=<work ids>`: per shape, the largest centred crop of the printed
  area in the shape's ratio, with no mount and one band on the mug. The
  block is not scaled down first, so the export is the one resampling.
  Pixels are only cut.
- `cover-boxes.json` beside the files gives a shape its own box where the
  centre would cut a motif in half (Trellis cushion and mug, Marigold
  cushion). A box must lie inside the area and have the shape's ratio
  within 0.5%.
- The log of each file (`provenance.aiFill` in the catalog) says
  `fit: "cover"`, the crop box in the original's pixels and, for a boxed
  shape, the box as given and as used. A work not named in `--cover` comes
  out byte for byte as before (checked on Tulip against the live files).
- Copy follows the log: `isCoverProduct` (`app/lib/artProductCatalog.ts`)
  switches the reproduction sentence ("The pattern runs edge to edge across
  the print …") and the mug's bullet and detail ("A band of the pattern
  printed round the mug …"), so a cover product never says "the whole work"
  or "a plain margin was added". The change alters no existing text: the
  generated copy of all 231 earlier products was compared before and after.
- The browser's slim catalog has no file records, so it carries the same
  fact as `fit` (`artProductCatalogForBrowser`). Without it the product
  page would render one text on the server and another in the browser.
- The steps are in the [runbook](../add-products-runbook.md) ("A pattern
  can run edge to edge").

### What cover costs

A cover crop uses fewer source pixels than the mount layout. The two Met
wallpaper images are about 3000 × 3860 px and the Met Sunflowers is 4000 ×
2826 px. Five files are below their family's 150 ppi floor: `prepare`
reports them, and `release` refuses until the owner records a
`ppiExceptions` entry for each.

| Product | Native ppi |
| --- | --- |
| `willow-bough-cushion` | 130.6 |
| `trellis-cushion` | 126.8 |
| `willow-bough-blanket` | 57.5 |
| `trellis-blanket` | 55.6 |
| `sunflowers-blanket` | 65 |

On the mount the two cushions would have been about 169 and 152 ppi.
Printful's record of each file says "ok" at the file's own 150 dpi: it
cannot see that a file was scaled up.

### Seen on the way

- Trellis blanket: the centred crop keeps a bird cut by the top edge, its
  head missing, in the top-left corner. A box that avoids it would lower the
  blanket to about 50 ppi. Kept as it is, for the owner to see.
- Violet and Columbine: the museum photograph is darker on its left half
  than on its right (about 12% over the printed area, 16% at the left
  edge). The pattern is mirrored about the centre, so the difference shows
  on a product.
- Marigold: the copy gives no design year, because sources disagree.
- The William Morris curator's note says blankets, cushions and mugs "keep
  the full composition of the printed pattern … set on a plain off-white
  mount". That is not true of the four new patterns. The note belongs to
  the artist approval, so it is the owner's to change before the release.
- The collection texts changed, now that a woodblock print and two
  wallpapers join. `copy` and `collectionCopy`: "a Clara Mendes selection of
  pictures from Vermeer to Klimt" (was "paintings"). `note`: "… Renoir and
  Degas, Hokusai’s Red Fuji, and William Morris patterns …" (was "… Renoir
  and Degas, and William Morris textiles …"). The 42 released Museum
  Masterpieces products keep "paintings" in their Shopify descriptions,
  written when they were staged; no pipeline step rewrites them.
- `displayArtworkDate` reads a date by decade (Cleveland's "early 1830s"
  for Red Fuji) as it reads one by century.
- The six new blanket Drafts have the collection's price and no compare-at
  price. The released blankets were given a reduced visible price on
  1 December by a script that reads Active products only, so it does not
  list the Drafts.
- The blanket files of Marigold and Violet and Columbine needed
  `--min-quality=72` to fit Printful's 20 MB upload (JPEG quality 78 and
  74). The build now prints each file's quality and size and says when one
  is still too large.

Tests: `scripts/artSuppliedFamilies.node-test.mjs` (cover copy, the
browser's copy, a product with one cover file of two, `fit` refused in the
data file), `scripts/artworkDate.node-test.mjs` (decades) and
`scripts/artProductPipeline.node-test.mjs` (Hokusai has a seventh work).

## 2026-12-02 — The six Museum Masterpieces works of 1 December released (18 products)

Willow Bough, Trellis, Violet and Columbine, Marigold, South Wind, Clear Sky
(Red Fuji) and Sunflowers are released as throw blanket, cushion and mug.
The owner approved the release in chat on 2 December ("Approve, release")
after reviewing the board of flat previews and room photos, and asked for
the records to be written on his behalf.

- Recorded by "Tassos": rights and master review for the six works
  (`data/art-registry.json`), the six printed areas
  (`data/museum-crops.json`) and five `ppiExceptions`
  (`data/art-product-catalog.json`): cushions Willow Bough (130.6 ppi) and
  Trellis (126.8 ppi); blankets Willow Bough (57.5 ppi), Trellis (55.6 ppi)
  and Sunflowers (65.0 ppi).
- Two curator's notes changed so that they stay true. William Morris: the
  four new patterns "are cut edge to edge and show a part of the cloth or
  wallpaper sheet"; the other five keep the full composition on the
  off-white mount. Vincent van Gogh: the first sentence now ends "and one
  from Paris, the two cut sunflower heads of 1887". The artist approvals
  were not recorded again.
- Shopify: the 18 products are Active and published to the Clara Mendes and
  Clara Mendes Headless channels; "Fulfil with Prodigi" is off on all 18;
  Printful assigned every variant to its shipping profile by itself, as in
  the last wave. Each gallery is the flat preview, then a room photo.
- The room photos are generated rooms with the product's own print file
  placed by code. An independent review at full size failed six of the
  first build for compositing defects; they were repaired by code and all
  18 passed a second review.
- `scripts/museumListingOrder.node-test.mjs`: the Hokusai shop now lists
  Red Fuji after the Floating World products of each type.

Open after this entry: `verify` on the live site, Merchant Center and the
ad product groups, and the visible price of the six new blankets (the
other blankets carry a reduced price with a compare-at price; `release`
needs the catalogue price, so the change comes after it).

## 2026-12-02 — Five formats retired: hanger, acrylic and metal prints, cards and postcards (81 products)

The owner retired these formats in chat on 2 December ("Archive all 81").
Counts: Floating World greeting cards 10, postcards 10, hanger prints 10,
acrylic prints 10, metal prints 10; Line and Colour hanger prints 9 (the
tenth, Chrysanthemum, was a Draft), acrylic prints 10, metal prints 10; and
the studio's Fine Art Greeting Card and Fine Art Postcard.

- **Catalogue.** Eight `retired` records (`at`, `by`, `note`) on the
  families' entries in `data/art-product-catalog.json`. The 79 products keep
  `released: true` and every other record. A product is on sale when it is
  released and its family is not retired (`isArtProductOnSale`).
- **Storefront.** The products are in no listing, filter, artist shop,
  "Pair with", search, sitemap, `llms.txt` or feed. Product tabs: Art
  Prints, Framed Art, Canvas Art, Phone Cases, Mugs, Cushions, Blankets,
  Plant Pots, Book Nooks. Kandinsky's and Mondrian's shops list cushions and
  blankets.
- **Old pages.** `/products/<handle>` of the 81 answers 301
  (`app/lib/retiredProducts.ts`): 50 to the art print of the same artwork,
  29 to `/artists/kandinsky` or `/artists/mondrian` (Line and Colour's art
  prints are Drafts), 2 to `/collections/all`. The query string is kept.
- **Studio products.** `EXTENSION_RELEASE_FLAGS` false for
  `fine-art-greeting-card` and `fine-art-postcard`; `RETIRED_STUDIO_PRODUCTS`
  lists them.
- **Pipeline.** `status --families` shows a retired family with no next
  step; every other step refuses it by name and skips it with `--families`;
  `verify` checks its redirects.
- **Copy** (only the words that became untrue): the curator's notes of
  Hokusai and Hiroshige ("canvas and phone cases use a chosen detail") and
  of Kandinsky and Mondrian ("Cushions and blankets keep the full
  composition"); `llms.txt`; Our Story; the Shop All and search meta
  descriptions; the Christmas label "Prints, framed and wall art, and Your
  Sky"; the gift edit lost two hanger prints, a metal print and the greeting
  card. The artist approvals were not recorded again.
- **Left in code** for a return: family specs, shipping and fee tables, the
  feed's type table and the tab order. The monthly fee rebuild keeps the
  last US fee of a fixed line it has no published product to quote on (the
  `mounted` line once the acrylic and metal prints are archived); that path
  has not run yet.

Runbook: [Retiring a family](../add-products-runbook.md#retiring-a-family).
Wiki: [Catalog And Products](modules/catalog-and-products.md), "Five formats
retired". Tests: `scripts/retiredProducts.node-test.mjs` and the tests that
listed these families.

Open after this entry: the check of redirects, listings, sitemap and feeds
on the live site; then the 81 products are archived in Shopify Admin (not
deleted). The shipping policy in Shopify Admin may still name cards and
postcards.

## 2026-12-02 — Shipping policy: the retired formats taken out; the 81 products archived

The owner asked for the shipping policy to follow the retirement of the
five formats (previous entry).

- **Shopify Admin.** Settings > Policies > Shipping policy, five edits in
  the HTML view, saved: the sentence that greeting cards and postcards ship
  within the European Union only; the "Greeting cards and postcards" line
  of the cost list; "prints with hangers, acrylic and metal prints" in the
  two United States paragraphs; "greeting cards, postcards" in the list of
  what does not ship to the United States. Nothing else in the policy
  changed.
- **Check.** The Storefront API's `shop.shippingPolicy.body` and the live
  `/policies/shipping-policy` page both equal the block in
  `docs/shopify-policies-drafts.md`, which carries the same five edits.
- **Products.** The 81 products are Archived in Shopify (not deleted); all
  81 old product addresses answer 301 on the live site, and no listing,
  sitemap or feed names them.

## 2026-12-04 — Line rail: a ring the visitor turns, on phones

The owner asked whether the journal's cover ring would suit the homepage
line rail, then narrowed it: not moving by itself, turned by the visitor.
After the first version he asked for it to be livelier and better looking.

- **Code.** New `app/lib/lineRailRing.ts`; `app/components/LineRail.tsx`
  wraps the list in `turn > sweep > stage` (boxes only while the ring runs)
  and starts the ring under `LINE_RAIL_RING_QUERY` (touch phone under
  768px, no reduced-motion request). The swipe is native scroll over a
  track of snap stops; the script maps `scrollLeft` to the angle. Details
  in [Brand Voice](brand-voice.md), "Line rail".
- **Unchanged.** Desktop keeps the centred row of eleven; tablets, mouse
  pointers, reduced motion and no JavaScript keep the flat swipe row.
- **Checked.** `scripts/lineRail.node-test.mjs` covers the geometry, the
  track helpers and the fallback markup. A touch-event run in headless
  Chromium (iPhone 13 profile) passed 32 checks: entrance, swipe, fling,
  wrap-round, tap, way back, keyboard focus, rotation, 320px, and the five
  fallbacks.
- **Preview, then release.** The branch went up as an Oxygen preview
  first (no pull request, so nothing could merge). The same 32 checks
  passed on a local production build and on the hosted preview. The owner
  asked for it to go live the same day.
- **Open.** Our checks ran in Chromium with touch events. iOS Safari
  (sticky stage, 3D and scroll snap together) was not checked by us on a
  real iPhone.

## 2026-12-04 — Art socks staged (six Drafts, unreleased); a family can print a detail

The owner asked for art socks at EUR 35.00 a pair.

- **Code.** New family `socks` (Printful 186 Black Foot Sublimated Socks;
  M, L, XL; one 700 × 1200 file) and a new kind of family, `detail`: its
  file is a part of the work, and release waits for the owner's approval of
  that file by sha256 (`detailApprovals`, `detailApproved`). The flat-pair
  preview is `sockPreview`. `Socks` joins the shop's Product types, the
  artist shops' families, the museum facts and `llms.txt`.
- **Shopify and Printful.** Six Drafts staged and synced to Printful with
  the files' md5 read back: The Great Wave off Kanagawa (Floating World),
  Improvisation No. 30 (Cannons) and Composition with Red, Yellow and Blue
  (Line and Colour), Irises, Strawberry Thief and Water Lilies (Agapanthus)
  (Museum Masterpieces). Each gallery has the flat-pair preview and
  Printful's worn view of the same file. All six are `released: false`.
- **Open, for the owner.** The six details (no `detailApprovals` is
  recorded, so `release` refuses); the Prodigi "Fulfil" switch off on the
  six products; the release itself and its publishing.
- **Open after release.** The shipping fee group and the Merchant feed row
  for socks; the first paid order as the check of the print.

Runbook: [Add products](../add-products-runbook.md), "Socks show a detail
of the work". Wiki: [Catalog And Products](modules/catalog-and-products.md),
"Socks: a family that prints a detail". Tests:
`scripts/artSocks.node-test.mjs`.

## 2026-12-04 — Art socks: the owner approved the six details

The owner saw the review sheet of the six sock designs (the flat pair and
the worn view of each) and answered "Yes, approve all six".

- **Record.** `families.socks.detailApprovals` in Floating World, Line and
  Colour and Museum Masterpieces now names each work's file by sha256
  (`data/art-product-catalog.json`). `release … --family socks` passes its
  check for all six in a dry run.
- **Test.** `scripts/artSocks.node-test.mjs` builds its "not approved" case
  from a copy of the catalogue without the approvals, and checks that the
  six recorded approvals match the six files.
- **Shipping fee.** Printful's app filed the 18 sock variants in its
  profile `#PF-FRG1042`; its flat rates equal those of `#PF-FRG42` (the
  light pieces) in every zone, so `printfulShippingGroup` gives socks the
  `light` group and the product page states the fee from the first day.
- **Still open.** The Prodigi "Fulfil" switch off on the six products, the
  release itself and its publishing; all six stay `released: false`. After
  release: `npm run shipping-fees`, and the Merchant feed row.

## 2026-12-04 — Line rail: the phone ring rolled back the same day

The owner reported that the ring did not show on his phone. Reproduced in
WebKit (Playwright, iPhone profile): the ring's stage is `position: sticky`
inside the swipe box, and in WebKit it did not stick. It scrolled away
with the track, so the band was empty on iPhones. Chromium was fine, and
our checks before the release ran in Chromium only.

- **Rollback.** `app/components/LineRail.tsx` and
  `scripts/lineRail.node-test.mjs` are back at their state before #244 and
  `app/lib/lineRailRing.ts` is removed. Every phone has the flat swipe row
  again.
- **Rule from this.** A change to phone layout or scrolling is checked in
  WebKit as well as Chromium before release, and on the owner's own phone
  through a preview link when it uses sticky, 3D or scroll snap.
- **Next.** The ring returns after the sticky stage works in WebKit.

## 2026-12-04 — Art socks released (six products)

The owner said "Yes, release".

- **Prodigi.** "Fulfil this item with Prodigi" switched off on the six sock
  listings (they arrive on, like every new Shopify product); a fresh reload
  shows all six "Not fulfilled by Prodigi".
- **Shopify.** `release … --family socks --apply` for Floating World, Line
  and Colour and Museum Masterpieces: the six products are Active, their
  variants untracked, the pending tags removed. Published by hand to
  "Clara Mendes" and "Clara Mendes Headless" (the token cannot read
  publications), then the release re-run wrote `released: true`.
- **`llms.txt`.** A product type made for only some of a collection's or an
  artist's works now says for how many ("socks (two of them)"), so no line
  reads as if every work came as socks (`labelWithShare` in
  `app/lib/llmsTxt.ts`). The same rule now qualifies older lines where a
  type was already partial (Hokusai's Red Fuji has no art print).
- **Tests.** The tests that pin what is on sale (types, counts, listing
  order, artist families, meta leads) include the socks.
- **Second photo's alt text.** A family can say how its scene shows the
  product (`sceneAlt` in `FAMILY_SPECS`; "in a room" when not given). Socks
  are shown worn, so their second photo reads "…as a pair of socks, worn";
  the six live photos were changed to match (`productUpdateMedia`).
- **Open.** `verify … --families` and the live check after this deploys;
  `npm run shipping-fees`; the Merchant feed row for socks.

## 2026-12-04 — Art socks in the Google and Meta feeds

The owner asked to add the socks to the Google Shopping feed.

- **Feed line.** `socks` is a Printful line in `app/lib/merchantFeed.ts`:
  category "Apparel & Accessories > Clothing > Underwear & Socks > Socks",
  material `Nylon/Cotton/Spandex`, gender `unisex`, age group `adult`, the
  size as the option names it ("M (EU 38–41)"), product type
  `Accessories > Socks > <artist>`. Shipping is the `light` fee and the
  sublimation dispatch window; the US row keeps the international transit
  window, like the museum home goods.
- **Title and description.** Product first, like the home lines: "Art
  Socks, <work> by <artist> — <size>"; the description opens "Art socks
  printed with a detail of <work> by <artist>, <size>." and then the
  page's own facts.
- **Colour.** Google lists no sock without a colour and refuses
  "multicolor". A sock has no colour option, so the art catalogue records
  each work's colours: `families.socks.feedColours` by artwork id, one to
  three colour names with the main one first (`artProductFeedColours`,
  checked by `validateArtProductCatalog`). The six pairs: black foot, then
  the leg's two main colours. A sock without them stays out of the feeds.
- **Checked on a local build against the live feeds.** Both Printful feeds
  and the Meta country feed gain the same 18 rows (6 pairs × 3 sizes) and
  no other row changes; the fixed feed is the same. A feed link opens the
  live page on its size at the feed's price.
- **Open.** Merchant Center reads the rows at its next daily fetch; look
  at the 18 items' status there afterwards.

## 2026-12-04 — Line rail: the phone ring again, with the WebKit fix

The ring of #244 comes back with the cause of the empty band removed.

- **Cause.** `.line-rail__sweep` was `width: max-content`. Chromium sized
  it to the whole track (13,390px); WebKit sized it to one screen (390px),
  so the sticky stage's containing block had no room and the stage
  scrolled away with the track.
- **Fix.** The script sets the track's length in px (`--rail-track`) and
  the styles use it for the box's width and its one grid column.
- **Proof before use.** After the first drawing the script checks that
  the box scrolled to the middle turn, that the stage is pinned, and that
  the front print is in the middle of the box. If not, it removes the ring
  and the flat row stays. The entrance observer now watches the swipe box,
  not the pinned stage.
- **Checked.** 32 touch checks in Chromium; 13 checks in WebKit and in
  Chromium (pinned stage, entrance, steps, wrap-round, tap, way back, a
  simulated browser that cannot pin the stage, reduced motion, desktop).
  Playwright's WebKit on Windows does not draw 3D depth, so the 3D look on
  an iPhone is for the owner to confirm on a preview link.

## 2026-12-04 — Homepage on phones: less work on each frame (ring and hero spotlight)

The owner asked if the ring has an impact on speed. Measured on the
production build with a phone profile in Chromium (ring on and off on the
same build; "off" makes the ring's media query answer false).

- **Page load.** No measurable difference with the ring: LCP, CLS and
  blocking time are the same within the spread of the runs. The ring adds
  about 5.6 kB (gzip) to the homepage (1.8 kB of styles in the HTML, 3.8 kB
  in the home script) and loads one more rail picture at the start (about
  18 kB). The whole page is about 860 kB in the test.
- **While the ring turns.** The first build changed styles on all eleven
  prints on each frame. Now the script leaves the prints at the back alone,
  sets the sway on the drawn prints (it was on the list) and writes a tick
  only when it changes.
- **Hero spotlight (found on the way).** On touch screens the drift effect
  in `app/routes/_index.tsx` wrote `--x` / `--y` on the hero section on each
  frame, so the browser restyled every element in the hero on each frame
  while the hero was on screen. The effect now writes them on
  `.hm-layer-sharp`, the only element that uses them. Style work with the
  page at rest fell from about 85–115 ms to about 22 ms in each second
  (fast CPU). The look is the same.
- **Frame rates in the test** (Chromium, headless; a guide, not a promise
  for a given phone). Fast CPU: ring 59 fps, flat row 60. CPU four times
  slower: ring 36 fps, flat row 57. Before these two changes: ring 22,
  flat row 42–45.
- **Tests.** `scripts/lineRail.node-test.mjs` ("leaves the prints at the
  back alone") and `scripts/heroSpotlight.node-test.mjs` (the position is
  set on the sharp layer).

## 2026-12-04 — Homepage rail: a Socks print

The owner asked for socks as a category on the homepage. The rail gets a
twelfth print, Socks, after Mugs; it opens `/collections/all?type=Socks`
(the six art socks) and shows only while a sock is on sale
(`releasedArtProductTypes()` includes "Socks"). Picture: the flat product
photo of the Great Wave pair, 360 px; the Christmas file is the same photo
until a scene is made. Twelve prints did not fit one desktop row at 1200px
with the old gap (`clamp(18px, 1.7vw, 36px)`), so the gap is now
`clamp(14px, 1.2vw, 36px)`; checked in a built preview at 1200, 1440 and
1920 (one row, no page overflow) and the phone ring at 375 (12 prints,
Socks between Mugs and Artists). See [brand voice](brand-voice.md#line-rail).
Test: `scripts/lineRail.node-test.mjs`.

## 2026-12-08 — Homepage rail: story circles

The owner asked for the rail "like instagram stories". Each line is now a
story circle instead of a square paper mount: the picture is cut round
(`clip-path: circle(50%)`, as WebKit lets a transformed picture escape a
rounded overflow box), a 3px gradient ring (gold → orange → rose → plum,
Instagram's direction, a little warmer) sits round it with a 3px gap the
band shows through (the ring is a masked `::before`, so the gap is
transparent on the oat band and in the phone ring's light), and the label
is centred under the circle. On hover or keyboard focus the ring turns half
a circle and the picture zooms a little; touch screens and reduced motion
keep both still. Sizes, gaps, order, links and the phone ring's mechanics
are unchanged; the ring's shade on a turned circle is round, and the front
circle no longer takes a clay rule (the shadow still deepens). See
[brand voice](brand-voice.md#line-rail). Test:
`scripts/lineRail.node-test.mjs` ("each line is a story circle").

## 2026-12-08 — Jigsaw puzzles staged: a third supplier (Cloudprinter)

- **Family.** `puzzle` (route `cloudprinter`) with six works in the data,
  unreleased, unstaged and unpriced; SKUs `CM-<code>-<nn>-PUZZLE1000`.
- **Gates.** The proposed EUR 39.99 sits in `proposedPrices`, which stages
  nothing. A puzzle cannot be released while `PUZZLE_SHIPPING_FEES`
  (`app/lib/puzzleShipping.ts`) is empty.
- **Surfaces.** Product type tab, artist shops, `llms.txt`, meta
  descriptions and the quoted-fee feed list puzzles only once released.
- **Checked.** A local build's EUR feeds, Meta country feed and `llms.txt`
  are the same before and after. See
  [catalog and products](modules/catalog-and-products.md).

## 2026-12-08 — Jigsaw puzzles: the Cloudprinter order path joined to the catalogue

Branch `claude/jigsaw-puzzles-cloudprinter` (the puzzle family and the
Cloudprinter webhook work merged, then fixed where they meet). No sample
order: the first paid order is the first print, so it all fails closed.

- **One source.** The webhook finds a paid puzzle line's variant by its
  SKU in `data/art-product-catalog.json` and sends its product reference,
  both options (box `puzzle_box_printed_373x273x56_mm`, material
  `puzzle_cardboard`) and the mapped print file. `printFiles.ts` holds no
  data. The release gate and the webhook use one check,
  `cloudprinterMappingIssues`; a box decision is required and a box file
  waits for `CLOUDPRINTER_BOX_FILE_TYPE` (unconfirmed, null).
- **Mapping step.** `npm run product -- mapped <collection> --family puzzle
  --cloudprinter <file>` (dry; `--apply` writes the catalogue).
- **Test orders** are never sent to Cloudprinter; `CLOUDPRINTER_SANDBOX` is
  gone. The first check is `scripts/cloudprinter-sandbox-order.mjs` with
  the key's interface set to Sandbox.
- **Answers.** `orders/info` 404 = not found; other lookup 4xx, a refused
  key (401/403) and a cancelled/failed/sandbox order are NEEDS ATTENTION
  with 200; only timeouts, 429, 5xx and network errors answer 502.
- **Gates.** The fee table must hold all 27 EU countries; the runbook
  lists the puzzle release gates. Copy says "Printed in: The EU".
  See [fulfillment](modules/fulfillment.md).

## 2026-12-08 — Jigsaw puzzles: five works prepared from their print files

The puzzle print files (8150 × 5787 px at 300 dpi, crops of the museum
originals) are installed in the collections' supplied-files folders by
`museum/puzzles/install_puzzles.py` in the launch folder, and `prepare
--family puzzle --only …` recorded them: the Great Wave (132.1 ppi, below
the 150 floor: release waits for the owner's exception or a better file),
Irises, Wheatstacks, Strawberry Thief and Roses. The Night Café followed
the same day once its file was enlarged to the puzzle size (272.7 ppi).
Nothing staged. See the puzzle bullet of
[the runbook](../add-products-runbook.md).

## 2026-12-08 — Jigsaw puzzles: owner's price and fee table

The owner approved EUR 39.99 and the four shipping fees in chat ("Yes,
approve both"). Recorded: `families.puzzle.prices` `{"1000": "39.99"}` in
floating-world and museum-masterpieces (the proposal is gone) and
`PUZZLE_SHIPPING_FEES` in `app/lib/puzzleShipping.ts` for all 27 EU
countries (buyer prices, EUR with VAT). A full table no longer blocks a
release, so a new fact does: `families.puzzle.shippingProfile`
`{confirmedAt, by, note}`, a recorded check (evidence in `note`, e.g. a
cart quote per fee group) that Shopify checkout charges the table for a
puzzle. A fact, not an owner decision. It is absent; the profile can be
made only once the Drafts exist.

Crop approval was not a real gate for the puzzles: it is keyed by work, so
the work's print-crop approval or the 2026-11-12 `suppliedApprovals` of
other families' files passed it. A puzzle page is a new cut of the work,
placed per work, so the family now has `fileApproval`: release needs the
owner's approval of that very file in `families.puzzle.detailApprovals`
(`{at, by, note, sha256}`, the socks' mechanism). None is recorded; all six
are blocked. Approvals come after the files are final: the Wheatstacks
crop may be rebuilt (its cut goes through the bottoms of the signature's
letters). Still open: staging, the file approvals, the Great Wave's ppi,
the checkout check, Cloudprinter's box and account gates.

## 2026-12-08 — Jigsaw puzzles: six Drafts staged

On the owner's "Yes, create drafts", `stage <collection> --family puzzle
--apply` created the six puzzle Drafts in Shopify (floating-world: the
Great Wave; museum-masterpieces: Irises, Wheatstacks, Strawberry Thief, the
Night Café, Roses): EUR 39.99, tracked at 0 with DENY, published nowhere,
product type "Jigsaw Puzzles". The step's readback verified all six and
found every other product unchanged; the ids are in
`data/art-product-catalog.json`. Checked in the admin as well. Nothing is
on sale: release still needs the owner's approval of each file, the
puzzles' shipping profile with a recorded read (done the same day; see
the next entry), a verified
Cloudprinter mapping, and the Great Wave's ppi exception or a better file.
Next step in `status`: `handoff`, the print PDFs uploaded, then `mapped
--family puzzle --cloudprinter <file>`.

## 2026-12-08 — Jigsaw puzzles: shipping profile read; the cart quote moves to `verify`

On the owner's "Yes, do both" the Prodigi fulfil switch was turned off on
the six puzzles and the Shopify shipping profile "Jigsaw puzzles —
Cloudprinter" (DeliveryProfile 151571202382) was created: the six puzzle
variants, one flat rate "Tracked delivery" (no transit time) in four zones,
EUR 7.49 AT BE DE LU NL; 9.99 ES FR IT; 15.49 BG; 12.49 CY CZ DK EE FI GR
HR HU IE LT LV MT PL PT RO SE SI SK. The saved profile, read back in the
admin, matches `PUZZLE_SHIPPING_FEES` for all 27 countries; that read is
recorded as `families.puzzle.shippingProfile` in both collections.

The gate used to ask for a checkout quote, which cannot be taken before
release: a Draft is not in the Storefront API (no cart) and the admin's
draft-order picker does not list Drafts. So the pre-release gate is now a
recorded read of the profile, and `verify --families` quotes real carts
after release: every released puzzle in AT (7.49), the first one also in
ES, CY and BG (one country per fee, `puzzleFeeProbes`), carts 20 s apart,
each compared with the table (`puzzleQuoteCheck`). With no puzzle
released it makes no cart. If `verify`'s quote fails right after a
release, the puzzles go back to Draft until the profile is fixed.

## 2026-12-08 — Jigsaw puzzles: five fixes after an independent review

Nothing is on sale and Cloudprinter's API has still not been called; these
change what the puzzle path does when something is off.

- **A lookup answer that is not the order no longer counts as placed.**
  If Cloudprinter's `orders/info` answers 200 with a body that is not a
  plain object carrying the reference asked for and a state, the webhook
  sends nothing and logs a NEEDS ATTENTION line (field names only): check
  the dashboard, then place it by hand.
- **A rejected order is looked up again before anyone places it by hand.**
  When `orders/add` refuses an order with a 4xx (other than a refused
  key), the webhook asks `orders/info` once more: two deliveries may have
  raced. If the order is there and live, the answer is "already placed";
  otherwise the NEEDS ATTENTION line says to check the dashboard for
  `shopify-<order id>` before placing it by hand. The wiki now says to
  search the dashboard for that reference before placing any puzzle order
  by hand, so a puzzle is never printed twice.
- **Puzzles go only to the 27 countries of the fee table.** An order to
  any other country (a draft order made in the admin, or an edited
  address, bypasses the shipping profile) is not sent; the NEEDS
  ATTENTION line names the country code only.
- **The sandbox script cannot place a real order silently.** The key in
  `.env.cloudprinter.local` always wins; a different key in the shell
  stops `--run` before any request. After `--run`, an order whose state is
  not 501 (sandbox) prints a loud warning to cancel it in the dashboard
  now, and the script exits with an error.
- **The mapping step checks each print PDF itself.** `mapped --family
  puzzle --cloudprinter <file>` now needs `--print-dir <folder>` with a
  local copy of every print PDF. Each must be one page with one JPEG image
  whose pixels are exactly those of the prepared file; the step computes
  the md5 it records. Another work's PDF, a wrong md5 or a missing file
  refuses the whole run.

Also: `scripts/artPuzzles.node-test.mjs` expected the Wheatstacks file's
old 362.5 ppi; the rebuilt file of the same day gives 362.6.

## 2026-12-08 — Jigsaw puzzles: Wheatstacks file rebuilt, the edge on the cut line

The cut of the Wheatstacks puzzle went through the bottoms of the letters
of Monet's signature: the signature runs to the bottom edge of the canvas,
and a full-height crop puts the last 5 mm of the painting in the bleed.
The file is rebuilt with the painting's own bottom edge ON the cut line.
The 5 mm of bottom bleed, which the die cuts away, mirrors the last 5 mm
of the painting; no mirrored pixel lies inside the cut. This is the one
exception to "a puzzle file is a crop of the original, nothing drawn,
filled or mirrored" (runbook, "The file"). The crop is now 9951 × 6994 px
of the original (366.3 source px per printed inch; the catalogue's 362.6 is
the pipeline's figure over the whole page height).

- The build log of the print work records `edge_on_cut`; the launch
  folder's `install_puzzles.py` compares the crop with the rows that hold
  the painting and the bleed rows with their mirror, and refuses a file
  that fails either.
- `prepare museum-masterpieces --family puzzle --only
  wheatstacks-snow-effect-morning` recorded the new file (sha256) and its
  log in `data/art-product-catalog.json`. The Draft in Shopify needs no
  change (`stage` dry run: already a Draft).
- The other five puzzle files were looked at along all four cut lines: no
  signature or inscription is cut (Renoir's and Van Gogh's inscriptions
  lie inside the safe line; Hokusai's signature column just inside it).
- The owner's approval of this file is still open, as for the other five.
- Open, the owner's call: five of the six print PDFs are over 20 MB (only
  the Great Wave is under). Fitting a 20 MB host means a lower JPEG
  quality, which changes the files; it has to be settled before the file
  approvals.
- `verify`'s cart-quote mutation was sent once to the live Storefront API
  (2026-04) for a print already on sale: it answers the shop's published
  flat rates (Austria 16.00, Cyprus 3.99 EUR). Quoting a puzzle itself
  still waits for a release.

## 2026-12-08 — Jigsaw puzzles: five print files re-encoded to fit under 20 MB

On the owner's word ("Yes, re-encode", 8 Dec 2026). Five of the six print
PDFs were over 20 MB, the size Shopify Files takes for a generic file. They
are rebuilt from the same crops at a lower JPEG quality, 4:4:4 kept:

| Work | Quality (before 95) | Print PDF before | now |
| --- | --- | --- | --- |
| Irises | 83 | 33.0 MB | 18.8 MB |
| Strawberry Thief | 83 | 36.9 MB | 18.5 MB |
| Wheatstacks (Snow Effect, Morning) | 86 | 30.6 MB | 18.5 MB |
| Roses in a Vase | 91 | 27.3 MB | 18.8 MB |
| The Night Café | 93 | 21.5 MB | 18.2 MB |
| The Great Wave off Kanagawa | 95 (unchanged) | 13.0 MB | 13.0 MB |

- The build takes, per work, the highest quality whose PDF stays under
  19.5 MB (room left for a larger output-intent profile), never below 80.
  The values found are pinned in the build script: a rebuild with a pinned
  value gave a byte-identical JPEG (checked on The Night Café), so the
  later rebuild with the printer's output intent will not change the
  approved pixels.
- Old against new, same crop: at full size the two differ by 1.3 to 4.1
  levels of 255 on average; averaged to 150 ppi (about what a press
  resolves) the PSNR is 40 to 49 dB. Side by side at 100 %, 200 % and
  300 %, in detailed and in the smoothest areas, no difference is seen and
  no block grid shows. This is a screen comparison, not a print: there is
  no sample.
- The installer's checks pass for all five (file against the crop of the
  original: 0.32 to 0.59 of 255, limit 4.0; Wheatstacks' bleed against its
  mirror: 0.21, limit 1.0) and its log now records `puzzle.jpeg_quality`.
- `prepare museum-masterpieces --family puzzle --only <the five>` recorded
  the new files (sha256) in `data/art-product-catalog.json`; crops, ppi
  figures and everything else are unchanged. `stage` dry run: all five
  "already a Draft". Each of the six print PDFs was opened by the `mapped`
  step's own check against the catalogue's file: identical pixels; an old
  quality-95 PDF is refused.
- A mistake found and undone on the way: the edge-on-cut change of the
  same day had made the build crop a full page in the px ratio
  (8150:5787) where every earlier file used the mm ratio (690:490). That
  moves the crop of the four ordinary works by one source pixel. The
  first re-encode had that shift; the files recorded here do not (their
  crop boxes equal those of the quality-95 files).
- The owner's approval of each file is still open and must name these
  files. Nothing is on sale.

## 2026-12-08 — Jigsaw puzzles: the owner approved five puzzle files

Asked "Do you approve the five re-encoded puzzle files (Irises,
Wheatstacks, Strawberry Thief, The Night Café, Roses in a Vase)?", the
owner answered "Yes, approve five" (8 Dec 2026), after the contact sheet
of the crops with their cut lines and the before/after comparison of the
re-encode. Recorded in `data/art-product-catalog.json`, collection
`museum-masterpieces`, `families.puzzle.detailApprovals`: one entry per
work, each naming the sha256 of the file the catalogue holds.

- The approval is of the files as seen on screen. There is no printed
  sample; the first paid order is the print check.
- Release dry run afterwards: each of the five needs only a verified
  Cloudprinter mapping of its file. The Great Wave still needs the
  owner's approval of its file, a ppi exception (132.1 against the 150
  floor) or a better file, and the mapping.
- The print PDFs still carry a stand-in output intent. Rebuilding them
  with the printer's profile uses the pinned JPEG qualities, so the
  approved files (and their sha256) stay as they are; the `mapped` step
  compares each PDF's pixels with the approved file.
- `scripts/artPuzzles.node-test.mjs` now pins this state: five approvals,
  each equal to its file's sha256; none for the Great Wave.
- Nothing is on sale.

## 2026-12-08 — Jigsaw puzzles: final print files (FOGRA39), box template, support question sent

On the owner's word ("do all remaining", 8 Dec 2026, in answer to: fetch
the colour profile and the Cloudprinter template, upload the print PDFs,
send the support question). Nothing in the store or the catalogue changed;
nothing is on sale.

- **Downloads.** Cloudprinter's template package for product 1575
  (`puzzle_680x480_mm_1000_pieces_product.zip`, from Cloudprinter's own
  assets bucket) and ECI's offset profiles (`eci_offset_2009.zip`, from
  eci.org). The product template's page is 690 × 490 mm, as our files.
- **Final print PDFs.** Rebuilt with the output intent the dashboard asks
  for: identifier FOGRA39, registry `http://www.color.org`, embedded
  profile "ISO Coated v2 (ECI)" (`ISOcoated_v2_eci.icc`). The image stays
  sRGB. The JPEG qualities are pinned, so all six approved or prepared
  JPEGs are byte for byte what they were (sha256 compared before and
  after), and the `mapped` step's own check finds each PDF's pixels equal
  to the catalogue's file.
- **A wrong assumption, stated.** The size budget of the re-encode left
  room for a 0.65 MB profile. The ECI profile is 1.83 MB (1.37 MB
  compressed), so the PDFs are larger than the 19.5 MB the earlier entry
  names:

  | Work | Print PDF, bytes |
  | --- | --- |
  | Irises | 20,024,900 |
  | Roses in a Vase | 19,955,390 |
  | Wheatstacks (Snow Effect, Morning) | 19,750,170 |
  | Strawberry Thief | 19,734,959 |
  | The Night Café | 19,380,541 |
  | The Great Wave off Kanagawa | 14,225,387 |

  Irises is 24,900 bytes over 20,000,000. Whether Shopify Files counts
  "20 MB" as 20,000,000 or 20 × 1024 × 1024 bytes is not tested. PDF
  predictors and other zlib settings do not make the profile small enough
  (best 1.357 MB; 1.340 MB is needed). Ways out if it is refused: a
  smaller FOGRA39 profile (Adobe's needs its licence accepted, the
  owner's call) or Irises one quality step lower (a new file, so a new
  approval).
- **Upload: not done.** The Admin API access has no file permission
  (`stagedUploadsCreate` for a FILE answers ACCESS_DENIED; no
  `write_files`), and the browser tool used for admin work cannot send a
  file over about 10 MB. The upload waits for the owner (Shopify admin,
  Content, Files) or for that permission. So no mapping is recorded.
- **Box.** The template package holds a box template: one sheet of
  521 × 421 mm = lid 373 × 273 + four sides of 56 + folded edges of 15 +
  3 mm of bleed on every side, corners die-cut. So the box takes its own
  artwork. A box sheet was laid out to these measures for each of the six
  works (picture, title, artist, "1000 pieces · 68 × 48 cm" and the logo
  on the lid and the four sides) and lines up with the supplier's
  template. They are proposals: no address or barcode on them, not
  approved by the owner, and the API file type is unknown
  (`CLOUDPRINTER_BOX_FILE_TYPE` stays `null`).
- **Support question sent** through the dashboard's "Contact support" form
  (8 Dec 2026, confirmed received): does the box need its own file and
  which API file type; does Cloudprinter print the order barcode and the
  postal address on the box; is every EU order printed in Germany; the
  colour of the pieces' back. No answer yet.
- Still open before any release: the hosting above; Cloudprinter's
  answers; the owner's approval of the box artwork; invoice details,
  payment method and the Live API key (the owner's own steps); the Great
  Wave (file approval and ppi exception); a sandbox order. No PDF/X tool
  has validated the files.

## 2026-12-08 — Jigsaw puzzles: print files hosted, sandbox order passed, the box needs its own file (type `box`)

The owner uploaded the five approved print PDFs to Shopify Files and put
the Sandbox key of the Cloudprinter account into the local key file
(`.env.cloudprinter.local`, git-ignored; never read into this repo).
Nothing in the catalogue changed and nothing is on sale.

- **Hosted.** Shopify Files took all five, Irises at 20,024,900 bytes too,
  so its "20 MB" is not 20,000,000 bytes. Each hosted file was fetched
  back: its md5 equals the local file's. `mapped museum-masterpieces
  --family puzzle --cloudprinter <file> --print-dir <dir>` with those
  addresses, dry: all five PDFs hold the approved pictures. Not applied:
  the box files are not ready.
- **The API, first calls** (the account's one interface, mode Sandbox).
  The read-only price check works for the product reference with both
  options. An order with the product file only was refused: 400
  `item_files_missing`, "Required: product and box. Provided: product."
  With a second file of type `box` it was accepted (201) and reached the
  sandbox end state 501 about 40 seconds later. Details, states and the
  unknown-order answer (410) are in `modules/fulfillment.md`.
- **So the box question is answered by the API itself:** the printed box
  needs its own file, type `box`. `CLOUDPRINTER_BOX_FILE_TYPE` is `box`
  (it was `null`), and `box` joins the API file types.
- **Fail closed on the box.** A mapping of `"none-needed"` for a printed
  box is now refused by the release gate and the webhook
  (`cloudprinterBoxNeedsFile`): Cloudprinter would refuse that order. The
  `mapped` step checks the local copy of each box PDF (one page of the
  box option's sheet, 521 × 421 mm, `checkCloudprinterBoxPdf`) and
  records its computed md5. The six box sheets built on 8 Dec pass that
  check; a puzzle PDF given as the box is refused.
- **The sandbox does not check the box file.** The box file of the
  accepted order was a stand-in (the puzzle's own PDF, the wrong size) and
  passed. A sandbox pass says the order's shape is right, not its files.
- **Two faults in `scripts/cloudprinter-sandbox-order.mjs`, fixed.** It
  read the order back once, at once: state 5, which it would have called
  "not a sandbox order" (a new sandbox order is 501 only after about 40
  seconds). It now reads every 10 seconds for up to 3 minutes. And it hid
  the text of a refused add; it now prints it (the order is a fixture, no
  buyer's data). The accepted order above was sent with a scratch copy of
  the script's order, because the script could not yet send a box file
  type or show the refusal.
- Open before any release: the owner's approval of each box sheet (no
  code checks it), the box sheets hosted and mapped, Cloudprinter's
  written answer on the barcode and the postal addresses on the box, the
  account's invoice details and payment method, the Live key in Oxygen,
  the sandbox order repeated through the script with the real mapping,
  and the Great Wave's file approval and ppi exception.


## 2026-12-08 — Jigsaw puzzles: five box sheets approved and hosted, five mappings recorded (nothing on sale)

On the owner’s word: asked "Do you approve the five box designs, so
that I upload them and map them?", after the contact sheet of the sheets
and the note that they carry no postal address and no barcode, the owner
answered "Yes, approve five" (8 Dec 2026). A screen judgement; nothing
was printed.

- **Approved box sheets** (one page of 521 × 421 mm each, by md5):
  Irises `667f54b358a99c829ec69923409cc912`, Wheatstacks (Snow Effect,
  Morning) `99ef1a1b16e422a41171cf1e675f709f`, Strawberry Thief
  `e5c1c9d463171423bdf1ed73e37c83d9`, The Night Café
  `44ccdd99d5c9289925741b7ef015a0c1`, Roses in a Vase
  `09d339a808aa26d6819770ee7325022d`. The approval is of these files: a
  changed sheet needs a new one. The Great Wave’s sheet is not approved.
- **Hosted.** The five sheets were uploaded to Shopify Files through the
  admin (each is under the browser tool’s 10 MB limit), as
  `<slug>-puzzle-1000-box.pdf` beside the print PDFs. Each was fetched
  back: its md5 equals the local file’s.
- **Sandbox order, through the script, with the real files.** The
  interface list showed mode Sandbox just before.
  `scripts/cloudprinter-sandbox-order.mjs --mapping <file> --run` for
  Irises: 201, then states 1, 5, 32 and 501 (the sandbox end state), exit
  0. A sandbox pass says the order’s shape is right, not its files.
- **Mappings recorded.** `mapped museum-masterpieces --family puzzle
  --cloudprinter <file> --print-dir <dir> --apply`: the five puzzles now
  hold `printFile` and `boxFile` (`{path, md5}`, full https addresses),
  `cloudprinterProduct`, `assetSha256` and `verified: true` in
  `data/art-product-catalog.json`. Each print PDF was compared with its
  approved file, each box PDF with the sheet size.
- Open before any release: Cloudprinter’s written answer on the barcode
  and the postal addresses on the box (if they must be in our file, the
  sheets are rebuilt and approved, uploaded and mapped again); the Live
  key and the fallback phone in Oxygen; product photos on the Drafts; the
  Great Wave (file approval, ppi exception, box sheet, mapping). No PDF/X
  tool has validated the files.

## 2026-12-09 — Jigsaw puzzles: each order gets its own box file (address and order barcode); five box templates approved, hosted and mapped (nothing on sale)

Cloudprinter answered the four questions of 8 Dec in writing (support,
8 Dec 2026): the box has its own PDF of type `box`; **Cloudprinter adds
no markings to the box**, so our box artwork must carry the full postal
address of the company that markets the puzzle and a barcode of the
order's unique reference; production is routed per order, so no fixed
country of printing can be stated; the board is 1.9 mm, one printable
side, back colour not specified. It recommends one paid Live sample
before launch.

- **Per-order box file.** The hosted box sheet is a template whose last
  object, the order block, takes the barcode of the order reference
  (Code 128, black vector bars); no other byte changes
  (`app/lib/puzzle/boxOrderFile.ts`). The catalogue keeps the block's
  record (`boxFile.orderBlock`), from which the webhook works out the
  order file's md5 without a download. The storefront serves the file to
  Cloudprinter at `/api/puzzle-box/<SKU>/<reference>.pdf`
  (`app/lib/puzzle/boxOrderRoute.server.ts`); it never answers a sheet
  whose md5 is not the order line's.
- **Gate.** `cloudprinterMappingIssues` refuses a printed box whose file
  has no order block: no release and no order with a box sheet that
  cannot take the barcode. The five mappings of 8 Dec 2026 (sheets
  without address and barcode) stopped passing with this change and
  were replaced the same day (below). Nothing was on sale.
- **Pipeline.** `mapped --cloudprinter` requires a box template in
  `--print-dir`, reads its order block and records it.
  `scripts/cloudprinter-sandbox-order.mjs` builds the order with its own
  reference (the barcode of its box file), reads the block with
  `--mapping --print-dir`, and with `--run` fetches the order's box file
  from the storefront and compares its md5 before it sends anything.
  `scripts/puzzle-box-order-file.mjs` makes one order's file from a local
  template.
- **Sheets.** Templates for the six works were built outside the repo
  (markings on the back side of the box: the marketer's name and
  address, contact, "For adults; not a toy.", the article number, and
  the barcode zone). Each was checked: PDF syntax, the page renders as
  its sheet, a sample order differs from the template only inside the
  zone, and a barcode reader read the reference back from the rendered
  sample.
- **Approved.** On the owner's word: asked "Do you approve the five box
  sheets with this name and address?", after the contact sheet of the six
  back sides and the note that "Clara Mendes" is a trade name and that
  the address is printed on every box, the owner answered "Yes, approve
  five". Approved box templates, by md5: Irises
  `e8b9147e09dde06e6f67775a514eecb4`, Wheatstacks (Snow Effect, Morning)
  `6073961fd3ca349a6574b7c717d34269`, Strawberry Thief
  `260370b610c0b0cde147d3e2071f06b0`, The Night Café
  `3daa7734f991ceb64bc497dcaaec6c46`, Roses in a Vase
  `39d5ccba61778df728273db3eb70d5fc`. A changed sheet needs a new
  approval. The Great Wave's template is not approved. The sheets
  approved on 8 Dec are superseded.
- **Hosted.** The five templates were uploaded to Shopify Files through
  the admin, as `<slug>-puzzle-1000-box-template.pdf`. Each was fetched
  back: its md5 equals the local file's.
- **Mappings recorded.** `mapped museum-masterpieces --family puzzle
  --cloudprinter <file> --print-dir <dir> --apply`: the five puzzles hold
  the same `printFile` as before and the new `boxFile` (`{path, md5,
  orderBlock}`), `verifiedAt` 2026-12-09.
- **Checked with the hosted files.** The route's code ran in workerd on
  the operator's PC (miniflare) with the recorded catalogue and the real
  fetch from Shopify Files: for each of the five SKUs the answer for the
  address in the webhook's order line is a PDF whose md5 equals the
  order line's (about 1.5 to 2.3 s each with the download). For Irises
  and Strawberry Thief that md5 is also the md5 of the sample order whose
  barcode was read back.
- Tests: `scripts/puzzleBoxOrderFile.node-test.mjs` (new),
  `scripts/cloudprinterPuzzle.node-test.mjs`,
  `scripts/artPuzzles.node-test.mjs`. Not tested: a fetch of an order's
  box file by Cloudprinter, and the route on Oxygen itself (the live
  storefront answers 404 for it until this change is deployed).
- Open before any release: this change deployed, then the sandbox order
  repeated (it now checks the order's box file first); the account's
  payment method (Cloudprinter's card check failed on 8 Dec) and invoice
  details; the Live key and the fallback phone in Oxygen; product photos
  on the Drafts (no promise of a back colour); the owner's decision on a
  paid sample; the Great Wave (file approval, ppi exception, mapping).

## 2026-12-09 — Jigsaw puzzles: gallery photos prepared; `media` takes a product's own photos (nothing uploaded, nothing on sale)

- **Why.** A puzzle Draft holds one image, its flat preview. The photo
  set built on 8 Dec could not go up as it was: two loose pieces in each
  close-up were turned over to show a plain grey back, and the size
  diagram gave a piece size. Cloudprinter's written answer of 8 Dec says
  the back's colour is not specified and may vary, and its product
  template shows no cut pattern, so neither is known.
- **The set, per puzzle.** `01-assembled.jpg` (the finished puzzle on an
  oak table), `02-pieces.jpg` (a finished corner with loose pieces, all
  face up) and `03-scale.jpg` (68 × 48 cm on a 160 × 90 cm table, "1000
  pieces", "Board 1.9 mm thick"). Each is a 2000 × 2500 sRGB JPEG. The
  printed surface is the print file's trimmed area, placed by code on a
  generated table plate; the cut lines are drawn by the build. They are
  illustrations, and each alt text says so. Rebuilt on 9 Dec from the
  saved plates (no new generation): the six full views are pixel-equal
  to the 8 Dec ones; the close-ups and the diagrams are new.
- **Pipeline.** `media` now adds a family product's own photos after its
  preview and scene: the JPEGs of
  `<launch>/<collection>/<family>/photos/<handle>/` in file-name order,
  alt text from that folder's `alt.json` (`familyPhotosDir`,
  `familyPhotos`, `familyGalleryPlan({photos})` in
  `scripts/lib/art-product-pipeline.mjs`; the step checks 4:5 and at
  least 1600 × 2000, and downloads each live image once). A folder
  without photos changes nothing for the other families.
- **Dry run, 9 Dec** (`media museum-masterpieces --family puzzle`): each
  of the five Drafts would get its three photos after the preview. The
  Wheatstacks Draft still shows the preview of the first cut (the
  signature at the lower edge is cut off): the step would upload the
  current preview and keep the old image behind the photos for the owner
  to delete in the admin.
- **Files** (sha256, first 16 characters; in the launch folder, not in
  the repo):
  - `irises-jigsaw-puzzle`: 01 `e84d105b807e3d94`, 02 `606b67dfca5786ea`, 03 `73873a6493339deb`
  - `wheatstacks-snow-effect-morning-jigsaw-puzzle`: 01 `4db06afc223b5b21`, 02 `b20eef304eed4827`, 03 `00208e1f936b4366`
  - `strawberry-thief-jigsaw-puzzle`: 01 `332fa34d56b82868`, 02 `979d9b29dec799a1`, 03 `7638af6ecccf5f29`
  - `the-night-cafe-jigsaw-puzzle`: 01 `d24ab435d2f959b9`, 02 `39094e7df721cfa7`, 03 `7f8ebdbd6f7f368e`
  - `roses-in-a-vase-jigsaw-puzzle`: 01 `94843b767bc2747d`, 02 `b2fd3847e69a4d48`, 03 `a606620a8cf59197`
- Tests: `scripts/blanketPreview.node-test.mjs` (the gallery plan with
  photos; names, order and alt text of a photos folder).
- Open: the owner's approval of the photo set, then `media --apply`; a
  check of one Draft's page in the browser; photos of a real puzzle once
  there is a sample. The Great Wave's photos are built but not placed
  (its puzzle stays blocked).

## 2026-12-09 — Jigsaw puzzles: the box route is live; sandbox order with an order's own box file passed

- The change of the entry before the last (each order gets its own box
  file) was merged and deployed to Oxygen on 9 Dec 2026.
- **Live route, read only.** For each of the five Museum Masterpieces
  SKUs, `/api/puzzle-box/<SKU>/<reference>.pdf` on the live storefront
  answered 200 `application/pdf`, and the file's md5 equals the md5 the
  order line carries for that reference (1 to 6 seconds each). An unknown
  SKU answers 404.
- **Sandbox order** (`scripts/cloudprinter-sandbox-order.mjs --run`,
  Irises; the interface's mode read as Sandbox in the dashboard just
  before): box file checked first, order accepted, states 1, 1, 32, 38,
  501; exit 0. The dashboard lists the `product` file (19.1 MB) and the
  `box` file (7.9 MB) as Verified with the md5 the order sent, so
  Cloudprinter fetched the order's box file from the storefront. Record:
  fulfilment page, "Third run".
- Still not seen: a Live order, and a printed box.

## 2026-12-09 — Jigsaw puzzles: photos approved and on the five Drafts (nothing on sale)

- **Approval.** The owner saw the sheet of the five galleries (preview,
  finished puzzle, close view, size) and wrote "Yes, upload photos"
  (9 Dec 2026). It covers the files whose sha256 the entry "gallery
  photos prepared" lists; a changed photo needs a new approval.
- **Upload.** `media museum-masterpieces --family puzzle --apply`, run
  from the branch of that entry: first `--only irises` (VERIFIED, 4
  images, read back, a second run "in place"), then the other four
  (VERIFIED each). Each Draft now shows its preview, then
  `01-assembled.jpg`, `02-pieces.jpg`, `03-scale.jpg`, each with the alt
  text of its `alt.json`. A dry run after it: 0 of 5 galleries would
  change. All five are still Draft and published nowhere.
- **Wheatstacks.** Its Draft showed the preview of the first cut. The
  current preview is now first; the old image (MediaImage
  76121376883022) is fifth, for the owner to delete in the admin (`media`
  never deletes).
- Shopify's re-encode of the uploaded JPEGs stayed inside
  `MAX_GALLERY_REENCODE_DIFFERENCE`: every photo was found by pixels.
- Open: the old Wheatstacks image; the product page's gallery is seen on
  the storefront only after a release (`verify` and the screenshots).

## 2026-12-09 — Jigsaw puzzles: the owner decided against a paid sample

- Cloudprinter recommends one paid Live sample before launch. Asked
  "Do you want a paid sample before the release?", the owner answered
  "No sample" (9 Dec 2026). The runbook's rule stands: the first paid
  order is the first print and the first printed box, so every
  unconfirmed step fails closed.
- What this leaves unseen until that order: the print on the board, the
  cut, the back of the pieces, the printed box with its address and
  barcode, the real production and delivery times. The gallery photos
  stay illustrations until a real puzzle is at hand.
- A dry run of `release museum-masterpieces --family puzzle` the same
  day named no blocker in the catalogue for the five puzzles. Open
  before a release, all with the owner: Cloudprinter's payment method
  (the card check failed on 8 Dec) and invoice details; the Live key
  and the fallback phone in Oxygen (the account's one API interface is
  in mode Sandbox; the mapped file paths are full URLs, so they need no
  `CLOUDPRINTER_FILES_BASE`); the old Wheatstacks image to delete in
  the admin. Then the owner's word for `release`.

## 2026-12-09 — Jigsaw puzzles: Live key in Oxygen; go-live steps on the owner's side done

- Gallery: the old first-cut preview on the Wheatstacks Draft is
  deleted ("Yes, delete it", the owner, 9 Dec 2026; `productDeleteMedia`
  for that one image, a copy kept with the build files). Each of the
  five Drafts has four images: preview, finished puzzle, close view,
  size diagram. A dry run of `media` says 0 of 5 galleries would change.
- Cloudprinter, read in the dashboard: invoice address complete; card on
  file, state "Payment method active"; plan Starter. Open: the VAT ID.
  Cloudprinter charges the card by itself for each order; a charge the
  bank refuses holds the order until the owner pays.
- The owner created a second API interface, "Clara Mendes Live", mode
  Live. The first stays Sandbox; its key is the local test key.
- The owner saved `CLOUDPRINTER_API_KEY` (secret) and
  `CLOUDPRINTER_FALLBACK_PHONE` in Oxygen, Production only. Oxygen
  redeployed Production after each save (two deployments of `c32d65e`).
  Read by name only; no value was read.
- After the redeploy: home, shop and the box route answer 200. A dry
  run of `release museum-masterpieces --family puzzle` passes for the
  five puzzles. Nothing is released: that needs the owner's word.
- Not seen until the first Live order: that the saved key is accepted,
  a charge on the card for an order, the print, the box.

## 2026-12-09 — Jigsaw puzzles: the five Museum Masterpieces puzzles released

- The owner: "Yes, release five" (9 Dec 2026), after "No sample" the
  same day. `release museum-masterpieces --family puzzle --apply` set
  the five to Active, stopped their stock count and took the staging
  tags off. The Admin token cannot publish, so the step stopped there,
  as the runbook says.
- Published by hand in the admin (Products, the five puzzles, Include in
  sales channels): Clara Mendes and Clara Mendes Headless, nothing else.
  The second run of the step found them sellable through the Storefront
  API and wrote `released: true` and `tracked: false` for the five.
- The Great Wave (`CM-FW-01-PUZZLE1000`) is not released: a Draft, no
  mapping, gate 8 open.
- Tests that record the catalogue's state follow the release:
  `artPuzzles` (five on sale with a page and facts, the Wave not; a
  catalogue with one approval fails for the other four by name; `verify`
  makes no cart for the Wave), `catalogFilters` (tab Jigsaw Puzzles
  after Socks), `llmsTxt` and `museumMeta` (family `puzzle` on sale),
  `retiredProducts` (231 released, 152 on sale). 975 pass; lint and
  typecheck clean.
- Until this change is deployed the storefront still hides the five:
  the deployed catalogue says `released: false` (their pages answer 404
  or lead to the shop).
- Left: the owner merges; then `verify museum-masterpieces --families`
  (pages, sitemap, add to cart, one cart quote per fee) and the
  screenshots from the owner's Chrome. After the first paid order: look
  for `shopify-<order id>` in Cloudprinter's dashboard, and mark the
  line fulfilled by hand (no tracking endpoint yet).

## 2026-12-09 — Jigsaw puzzles: the five are live; `verify` passes; its cart quote sends a province

- The owner merged the release (#264); Oxygen deployed it. The five
  pages answer 200, and the shop has a Product tab "Jigsaw Puzzles"
  with five products.
- `verify museum-masterpieces --family puzzle`: 32 of 33 on the first
  run. The one failure was the quote for Spain, "no delivery option".
  The profile was right: the same cart with a city, province and post
  code quoted "Tracked delivery" EUR 9.99. From the country alone
  Shopify gave no option for Spain, Italy, Portugal, Ireland and
  Romania, and one for Austria, Bulgaria, Cyprus and France.
- Fix: `quoteAddress(country)` in `scripts/lib/art-product-pipeline.mjs`
  gives those five countries an address in the capital, and `quoteCart`
  in `scripts/product.mjs` sends it. Test in `artPuzzles`. 976 pass;
  lint and typecheck clean.
- With the fix: 33 of 33 (one run between failed on a network error for
  the same quote and passed when repeated). Storefront price EUR 39.99
  and add to cart for each of the five; shipping AT 7.49 for each, and
  ES 9.99, CY 12.49, BG 15.49 for Irises.
- Seen in passing: a market with its own currency is charged in it.
  Romania's quote was RON 69.00, where the table says EUR 12.49. The
  page shows its fee line only for a price in EUR, so it claims nothing
  there.
- Screenshots from the owner's Chrome, in the launch folder
  (`puzzle/live-2026-12-09/`): the shop tab, the Irises page (price,
  fee line, add to cart) and the cart after add to cart. The test cart
  was emptied; no order was placed.
- Not seen yet, all on the first paid order: the Live key accepted, a
  card charge for an order, the print, the box, the delivery time.

## 2026-12-09 — Great Wave puzzle: file rebuilt from the Minneapolis scan; `sourceScans`

- Why it was a Draft: the print's scan (`met-39799`) is 3,867 px wide,
  132.1 ppi on the 690 × 490 mm puzzle page, below the family's 150 ppi
  floor. The owner asked for a larger scan, then: "Yes, rebuild it".
- The scan: the Minneapolis Institute of Art's impression, object 8747
  (accession 74.1.230, Bequest of Richard P. Gale), 9,568 × 6,583 px,
  marked "Public Domain" on its record. Looked at and ruled out: the
  Art Institute of Chicago (serves 3,000 px at most), the Met's other
  impression `met-45434` (smaller), the Library of Congress copies
  (smaller, and its site asked for a human check).
- New museum source `mia` (`scripts/lib/museum-mia.mjs`, `MUSEUMS.mia`):
  fetch by object id, no search. Its rights designation says Public
  Domain Mark, not CC0: the museum's image page allows use of
  public-domain images "even for commercial purposes", and it is a
  mark, not a waiver. The committed record is a fixed field list
  (`MIA_FIELDS`, the new `source.evidence` hook in `fetch`): the
  museum's descriptive text, lists and update stamps stay out of the
  repo. `mia-8747` is registered with both reviews pending.
- New catalogue record `families.<family>.sourceScans` and
  `productScanId` (runbook, "A puzzle file from another scan of the
  work"). The puzzle keeps `artworkId` `met-39799`, so the shop lists it
  with the print's other products; its file, source signature, review
  gates, Shopify text and page credit follow `mia-8747`. The validator
  takes only a fetched scan of the same artist, for a family of
  supplied files approved one by one.
- The file: a crop inside the hand-trimmed sheet (x 212-9021, y
  136-6392 of the original), full height, the width cut taken from the
  right as before; 324.3 ppi reduced to the page's 300, no enlargement,
  nothing drawn or filled; JPEG quality 92 (pinned), print PDF 19.7 MB
  with the FOGRA39 output intent. Installed under `mia-8747` in the
  supplied-files folder; `prepare floating-world --family puzzle --only
  the-great-wave-off-kanagawa` records 324.3 ppi (floor 150). The box
  template was rebuilt from the new page (its date line now says
  "1830–33", the Minneapolis record's date).
- State after the rebuild: still a Draft, nothing written to Shopify.
  `familyReleaseIssues` for it: a cleared rights review, a cleared
  master review (both of `mia-8747`), the owner's approval of the file,
  a verified mapping. The Draft's text in Shopify still credits the Met
  until the next `stage --apply`.
- **Approved the same day.** Asked "Do you approve the new puzzle file
  and box sheet, and clear the rights and master reviews of the
  Minneapolis scan?", after the review sheet (the whole page with its
  cut and safe lines, four details at 100% beside the old file), the
  box sheet, and the note on the museum's rights wording (marked
  "Public Domain"; its image page allows commercial use; one general
  passage sends makers of merchandise to Bridgeman), the owner
  answered "Yes, approve all". Recorded: both reviews of `mia-8747`
  cleared (`npm run museum -- review`, by Tassos; the master review
  notes it was seen for the puzzle page only);
  `floating-world` `families.puzzle.detailApprovals['met-39799']`
  naming the file's sha256 (`87d83767…`); the box template by md5:
  `04f419c1eb9acc4373252e2c07b6ba3f`. Judged on screen, no printed
  sample. `familyReleaseIssues` now names only the mapping.
- Tests: `museumSources` (the Minneapolis record, its field list, a
  record without the right or a sound file), `artPuzzles` (the scan
  record, the file under the scan's id, the reviews and the credit of
  the scan, the validator's refusals; the ppi-floor test no longer
  names the Great Wave). 981 pass; lint and typecheck clean.
- Left, each on the owner's word: upload and map both files, `stage
  --apply` (text), `media --apply` (photos from the new file),
  `release`.

## 2026-12-09 — Great Wave puzzle: both files hosted and mapped (still a Draft)

- The owner's word: "Yes, upload and map".
- Shopify Files now holds
  `the-great-wave-off-kanagawa-puzzle-1000.pdf` (19,683,020 bytes, md5
  `6b4733a83d48e7957a1e0a3b5e1db0ab`) and
  `the-great-wave-off-kanagawa-puzzle-1000-box-template.pdf` (6,170,819
  bytes, md5 `04f419c1eb9acc4373252e2c07b6ba3f`, the sheet approved the
  same day). No file of either name was there before. Each hosted file
  was fetched back and its md5 compared with the local file: the same.
- The box template went up from the Files page. The print PDF is over
  the 10 MB the browser tool takes in one upload, so the owner dragged
  it into the Files page himself; that is the way for any print PDF.
- `mapped floating-world --family puzzle --cloudprinter <file>
  --print-dir <folder> --apply` recorded the mapping (`verifiedAt`
  2026-12-09, `assetSha256` `87d83767…`, the box file's order block).
  The catalogue has no problems, and `familyReleaseIssues` for the
  Great Wave is empty: all six puzzles are mapped.
- Tests follow: the cases that used the shipped Great Wave as "a puzzle
  without a mapping" (the order builder, the webhook path, the box
  route) now take a copy of the catalogue with that mapping removed; the
  sandbox script's refusal case uses a SKU that is not in the catalogue,
  and its dry run for the Great Wave prints the order with the two
  hosted files. 981 pass; lint and typecheck clean.
- Nothing else was written to Shopify: the product is still a Draft,
  and its text still credits the Met until the next `stage --apply`.
- Left, each on the owner's word: `stage --apply` (text), `media
  --apply` (photos from the new file), `release`.

## 2026-12-09 — Puzzles on the homepage rail; `stage` rewrites a Draft's stale text; Great Wave Draft's text and photos

- The owner's word: "yes i want them sellable with chategorisation on the
  landing page" (after: "Shall I update the Draft's text on Shopify and
  prepare the three photos from the new file for your review?").
- **Homepage rail.** A thirteenth print, Puzzles, after Socks
  (`app/lib/lineRail.ts`): opens `/collections/all?type=Jigsaw+Puzzles`,
  shows while a puzzle is on sale (`releasedArtProductTypes`). Picture: a
  360 px square cut from the Irises puzzle's close-up; the Christmas file
  is the same picture until a scene is made. Thirteen did not fit one
  desktop row at 1200px, so the rings start at 74px (were 80px), the gap
  is `clamp(13px, 1.1vw, 36px)`, the smaller label size holds to 1559px,
  and in the one-row layout each print is exactly as wide as its ring.
  Checked in the local preview: one row with no overflow at 1200, 1280,
  1366, 1440, 1560 and 1920px; the row swipes below 1200px; the phone
  ring turns with thirteen; the link lists the five puzzles on sale
  under the Jigsaw Puzzles tab.
- **Pipeline gap closed.** `stage --apply` did not touch a Draft that
  exists, and stopped on "description differs" when its text was stale;
  `release` checks the description only after it has activated the
  product. Now `stage` rewrites the description and the SEO pair of an
  unreleased Draft when they differ from the catalogue
  (`familyDraftCopyUpdate`; the lookup reads both fields), and nothing
  else. The dry run shows `update text`.
- **Great Wave Draft.** `stage floating-world --family puzzle --apply`
  rewrote its description: the work line and the source line now give
  the Minneapolis Institute of Art's record (object 8747, Bequest of
  Richard P. Gale, Public Domain Mark); the readback matches the
  catalogue and 382 other products are unchanged.
- **Photos.** The three gallery photos were made again from the file of
  the Minneapolis scan, with the same plates and cut pattern as the
  other five (`images/src/config.json` now names `mia-8747`; the
  composite ran for the Great Wave only; the other five puzzles' files
  are byte for byte the same). They are in the launch folder
  (`floating-world/puzzle/photos/`). `media` dry run: new preview, three
  photos, the old preview kept last. Not uploaded: the owner approves
  the set first.
- Tests: `artProductPipeline` (the text update: only stale fields, only
  Drafts), `lineRail` (the Puzzles print, its link, its place, its gate;
  thirteen lines). Lint and typecheck clean.
- Left: the owner's approval of the three photos, then `media --apply`,
  `release --apply`, `verify`. The old preview image (made from the Met
  scan) stays on the product until it is deleted in the admin.

## 2026-12-09 — Great Wave puzzle released (all six puzzles on sale)

- The owner's word, asked "Do you approve the three photos and deleting
  the old Met picture, so I can release the Great Wave puzzle?": "Yes,
  release it".
- `media floating-world --family puzzle --apply`: the new preview and the
  three approved photos uploaded; five images, preview first.
- The old preview (the picture made from the Met scan) was removed from
  the product in the Shopify admin: the Media card, "Remove", Save. Four
  images are left; a `media` dry run finds the gallery in place.
- `release floating-world --family puzzle --apply`: stock no longer
  counted, the two pending tags removed, the product Active. Publishing
  is by hand for this app token: in the admin's Manage publishing dialog
  the product was put on Clara Mendes and Clara Mendes Headless, and no
  other channel. The second `release --apply` found it sellable through
  the Storefront API (EUR 39.99) and wrote `released: true`.
- `createFamilySteps` takes an `artCatalog` for tests (never written
  back): with every puzzle on sale, the test that `verify` makes no cart
  for an unreleased puzzle works on a copy with the release undone.
- Tests follow the release: six puzzles on sale; Hokusai's shop lists 44
  Floating World products and has a Puzzles type; 122 Floating World
  products are ranked, the puzzle last; 232 released family products.
  983 pass; lint and typecheck clean.
- Left: the owner merges this change; after the deploy, `verify
  floating-world --family puzzle` (page, feeds, cart quotes) and
  screenshots of the shop filter, the product page and the cart.

## 2026-12-09 — The fee line by the price removed from every product page

- The owner's word, quoting the line "Shipping to Cyprus: €12.49 for this
  piece. Checkout confirms the fee for your whole order.": "remove this
  from all".
- `ClothingShippingQuoteLine` is gone (`app/components/ApparelShipping.tsx`)
  and the product page no longer shows it by the price. It showed for
  every product with a known fee to the visitor's country: Printful
  pieces, the fixed-rate lines for EU buyers, the puzzles.
- Kept: the fee sentence in the page's Shipping section ("Shipping to
  <country> is <fee> for this piece; more pieces can change the fee."),
  so a buyer still reads the fee before checkout. Kept too: Quiet
  Current's own line by the price (`ApparelShippingLine`), shown only when
  there is no fee for the visitor's country; it is a different line and
  the owner did not name it.
- The loader still returns `clothingShipping`; the feeds and the fee
  tables are unchanged.
- Test: the page and the component hold no such line, and the Shipping
  section states the fee once.

## 2026-12-09 — Great Wave puzzle checked on the live site; all six puzzles live

- After the release change and the fee-line change deployed: `verify
  floating-world --family puzzle` 9 of 9 against shopclaramendes.com
  (on sale, one variant at EUR 39.99, add to cart, product page, sitemap,
  and checkout's fee for AT 7.49, ES 9.99, CY 12.49, BG 15.49). The first
  run, a minute after the deploy, was 8 of 9: the sitemap did not list
  the product yet. Two minutes later it did.
- Seen in the owner's Chrome: the shop's Jigsaw Puzzles tab lists six
  puzzles, the Great Wave first; the product page (new preview, three
  photos, no fee line by the price); the cart with one puzzle at EUR
  39.99, emptied again; the Puzzles circle on the homepage rail, after
  Socks. The pictures are kept with the launch's build files, outside the
  repo.
- The fee line by the price is gone on the live site: eight product pages
  fetched as a Cyprus visitor (two puzzles, mug, socks, blanket, cushion,
  art print, hoodie) hold no such line, and each Shipping section states
  the fee.
- Left for the puzzles: the first paid order (look for `shopify-<order
  id>` in Cloudprinter's dashboard; the owner marks it fulfilled by hand),
  then the re-check of the delivery window against real dates (runbook,
  gate 9), and Cloudprinter's written answer on VAT.

## [2026-12-10] storefront | Phone first-screen improvement

- Room photo first for Blankets, Cushions and Mugs that have a scene
  (`app/lib/sceneFirst.ts`, one switch per type) on the product gallery and
  every product card; feeds, JSON-LD, share image, sticky bar and cart
  unchanged (the five feed files compared byte for byte).
- Product page on phones: heading and price above the gallery, sticky bar
  from load, first picture high priority, an arrival line from the existing
  shipping windows, no reviews block when there are no reviews
  (`#write-review` link opens the form).
- One-type listings: type heading, count line, "<Type> | Clara Mendes"
  title, no photo hero on phones, compact toolbar.
- Tests: `scripts/firstPhoneScreen.node-test.mjs`. Details in
  `modules/routes-and-pages.md`.

## [2026-12-10] update | Socks lead with their worn photo

- `SCENE_FIRST_TYPES` in `app/lib/sceneFirst.ts` gains `Socks`: a sock's product
  gallery and every product card of it lead with its worn photo (the first
  image named like a scene); feeds, JSON-LD, share image, sticky bar and
  cart keep the flat design.
- Test: `scripts/firstPhoneScreen.node-test.mjs`.

## [2026-12-10] fix | Line rail: the phone ring fetches its own pictures

- Seen on the owner's iPhone: in the phone ring the four prints that fit the
  screen in the flat row had their picture, every print after them was an
  empty circle. The pictures after the second are `loading="lazy"`, and the
  browser did not fetch one when the ring turned its print into view.
- `ringPictureFetcher` in `app/lib/lineRailRing.ts` switches a picture to
  `loading="eager"` as soon as its print is drawn, and all the others once
  the page has loaded or the visitor touches the ring. The flat row keeps
  lazy loading.
- Not reproduced in Playwright WebKit as it is (it fetches every picture
  once the rail is on screen). Checked with the rail pushed below the first
  screen, where no browser fetches a lazy picture: before, drawn circles
  empty; after, 13 of 13 fetched. A real iPhone is the proof still owed.
- Test: `scripts/lineRail.node-test.mjs`.

## [2026-12-10] update | Line rail: the Socks circle shows the worn photo

- The owner asked for the Socks picture on the homepage rail to change, as
  the sock product pages now lead with a worn photo. Both Socks rail
  pictures (`socks-worn.jpg`, `socks-worn-christmas.jpg`, 360 px) are a
  square crop of the Great Wave pair's worn photo; the flat-pair files
  `socks.jpg` and `socks-christmas.jpg` are removed. New names, as
  `public/` files are cached for a year.
- Test: `scripts/lineRail.node-test.mjs`. Brand voice note updated.

## [2026-12-10] update | Line rail: the Clothing circle shows the worn hoodie

- The owner asked for the Clothing picture on the homepage rail to change
  (a garment laid flat). Both Clothing rail pictures (`clothing-worn.jpg`,
  `clothing-worn-christmas.jpg`, 360 px) are a square crop of the
  Counter-Diagonal heavyweight hoodie worn, seen from behind with its back
  print, in a warm room, made in ChatGPT from the product's own back-view
  photo. The year picture was a CDN photo of a flat garment; the Christmas
  file `clothing-christmas.jpg` is removed. New names, as `public/` files
  are cached for a year.
- Test: `scripts/lineRail.node-test.mjs`. Brand voice note updated.

## [2026-12-10] update | Homepage and Our Story heroes: a softer blur

- The owner asked for a softer blur on the homepage hero. Outside the sharp
  spotlight the room photo was blurred at 30 px, so the armchair and the
  tree read as smears.
- Now 12 px, with less darkening (brightness 0.9, sepia 0.25) and a smaller
  zoom of the blurred layer (1.04). The sharp circle is wider: 480 px where
  a mouse moves it (was 350), 220 px on touch screens (was 170).
- The values live in `app/lib/heroSpotlight.ts` (`HERO_BLUR_PX`,
  `DESKTOP_SPOTLIGHT_RADIUS_PX`, `TOUCH_SPOTLIGHT_RADIUS_PX`); the styles in
  `app/routes/_index.tsx` read them.
- Our Story (`app/routes/our-story.tsx`) has the same effect: blur 40 px →
  12 px (`HERO_BLUR_PX`), circle 320 px → 400 px
  (`OUR_STORY_SPOTLIGHT_RADIUS_PX`), zoom 1.1 → 1.04, blurred layer
  brightness 0.7 → 0.65 (sepia 0.4 kept). Its white intro text sits in the
  blurred part on the left: the homepage values (480 px, brightness 0.8)
  lowered its contrast from 3.06:1 to 2.59:1; these keep 3.12:1. The
  circle follows the mouse; on touch screens it stays in the middle.
- Test: `scripts/heroSpotlight.node-test.mjs`.

## [2026-12-10] catalog | Plant pots: a museum family on Prodigi's PLANT-POT

- New art-product family `plant-pot` (`FAMILY_SPECS`,
  `app/lib/artProductCatalog.ts`): Prodigi's PLANT-POT, the glossy
  9 × 10.2 cm pot of Pastel Forms, through the Prodigi channel. One
  2291 × 1287 px wraparound file per work, made outside the repo by
  `museum/pots/build_pots.py`; every file needs the owner's own approval
  (`fileApproval`, `detailApprovals` by sha256).
- Museum Masterpieces offers it at EUR 29.99. No pot is staged or on sale;
  the works and their photos come from the museum pots fleet
  (`pots-2026-12/`).
- Wired like the other families: product type "Plant Pots", artist pages
  ("Plant pots"), llms.txt ("ceramic plant pots"), search descriptions
  ("Ceramic plant pot, 9 × 10.2 cm: ..."), feeds (line `pot`, rows only for
  pots on sale), the page's UK post wording (`isPlantPot`), a front-view
  preview (`potPreview`).
- Runbook: [add-products-runbook.md](../add-products-runbook.md).
  Test: `scripts/artPlantPots.node-test.mjs`.

## [2026-12-11] catalog | Botanical plant pots staged as Drafts

- Four Museum Masterpieces pots (Atkins, Redon, Redouté × 2) prepared from
  the pots-botanical hand-off and staged in Shopify as Drafts at EUR 29.99,
  with the theme's ChatGPT photo as the second image. Not on sale: the
  artists, reviews, file approvals, Prodigi mapping and release wait for
  the owner.
- The pot copy follows the file's fit; the MIA adapter accepts the role
  "Photographer" as the author's own.
- Module: [catalog-and-products.md](modules/catalog-and-products.md).

## [2026-12-11] catalog | Rimpa and pattern plant pots staged as Drafts

- Eight more Museum Masterpieces pots from the pots-rimpa and pots-pattern
  hand-offs, staged in Shopify as Drafts at EUR 29.99 with the themes'
  ChatGPT photos; twelve museum pots in all, none on sale.
- The Rijksmuseum adapter reads a maker named once and falls back to the
  materials for the medium.
- Module: [catalog-and-products.md](modules/catalog-and-products.md).

## [2026-12-11] catalog | Museum plant pots: owner gates recorded

- The owner answered the one approval page for all twelve pots with
  "approve" in the builder session. Recorded: ten artists approved, rights
  and master reviews cleared for twelve works, twelve crops, and twelve pot
  files by sha256 (`families.plant-pot.detailApprovals`).
- Not covered: Prodigi mapping, `release --apply`, publishing. The pots stay
  Drafts, not on sale.
- Module: [catalog-and-products.md](modules/catalog-and-products.md).

## [2026-12-11] catalog | Museum plant pots on sale

- The owner said "Yes, map and release" in the builder session. All twelve
  museum pots are mapped on Prodigi's Shopify channel (one listing each:
  `PLANT-POT`, the approved file at 0° / 100 % / 0,0, print quality
  Excellent, Standard shipping, fulfilled automatically), recorded with
  `mapped --family plant-pot`, released (`release --apply`) and published
  to Clara Mendes + Clara Mendes Headless.
- Shipping profile: "Pastel Forms plant pots" (147873595726), with the four
  Pastel pots. EUR 29.99. No sample ordered: the first paid order is the
  first QC.
- Module: [catalog-and-products.md](modules/catalog-and-products.md).


## [2026-12-11] update | Line rail: the Pots circle shows a museum pot

- The owner asked for the Pots picture on the homepage rail (a Pastel
  Forms pot with a small Christmas tree) to show one of the museum pots.
  Both Pots rail pictures (`pots-atkins.jpg`, `pots-atkins-christmas.jpg`,
  360 px) are a square crop of the Anna Atkins New Zealand Fern pot's
  room photo. `pots.jpg` and `pots-christmas.jpg` are removed. New names,
  as `public/` files are cached for a year. The link stays `/pastel-forms`.
- Test: `scripts/lineRail.node-test.mjs`. Brand voice note updated.

## [2026-12-13] update | Shop entry and quantity totals

- Moved the homepage shop link under the headline and combined the orb
  and text into a single keyboard and touch target. Removed timed navigation.
- Both product routes show the merchandise total on the standard and
  mobile add buttons. Cart inputs, discounts and checkout are unchanged.
- Tests: `scripts/mobileLanding.node-test.mjs`, `scripts/purchaseLabels.node-test.mjs`.

## [2026-12-13] update | Shop gallery and price filters

- Shop all and the homepage share framed arch pictures and seasonal imagery.
  The shop keeps its type URLs, current marker and filters. The homepage
  retains its own destinations and touch carousel.
- Made the shop masthead shorter, split the narrow toolbar into readable rows
  and let price fields accept decimals. A maximum below the minimum fails
  native validation. Incompatible product types clear when picking a capsule.
- Tests in `scripts/lineRail.node-test.mjs` and `scripts/catalogFacets.node-test.mjs`.

### 320 px toolbar follow-up

With an active filter count, the sort direction needed extra space. The
controls use smaller horizontal gaps below 361 px and keep their tap height.
The Puzzles caption matches Home, retaining Jigsaw Puzzles for screen readers
and in the product-type query.

## 2026-12-13 — Google product categories and shop discovery

- Matched both plant pot ranges, cushion options and four activewear types
  to Google categories in `app/lib/merchantFeed.ts`. Kept feed eligibility,
  shipping, offer identifiers and merchant product hierarchies unchanged.
- Added `Artwork:Theme` product details to reviewed wall art in the feeds.
- Aligned category metadata, canonical URLs, crawler rules and custom sitemap
  for ten released shop tabs. The Book Nooks tab uses its existing landing
  page. See `app/lib/singleTypeListing.ts` and `app/routes/collections.all.tsx`.
- Coverage in `scripts/merchantFeed.node-test.mjs` and `scripts/sitemap.node-test.mjs`.

## 2026-12-13 — Meta catalog and category sharing

- Restricted US overrides to the two primary feeds' eligible IDs in
  `app/lib/merchantFeed.server.ts`, retaining US-only stock restrictions.
- Added product names and categories to consented single-item Meta events
  and product photography to category share cards. See `app/lib/metaPixel.ts`
  and `app/lib/singleTypeListing.ts`.
- Tests in `scripts/merchantFeed.node-test.mjs`, `scripts/metaPixel.node-test.mjs`
  and `scripts/firstPhoneScreen.node-test.mjs`.

## 2026-12-15 — Featured gifts and textile buying details

- Added market-aware home picks, a seasonal fallback and a link to the
  configured welcome offer. See [brand voice](brand-voice.md).
- Added single-item estimates for throws and cushions and kept full
  shipping terms in the disclosure. See [routes](modules/routes-and-pages.md).
- Verified two read-only [shopping reports](modules/analytics-and-attribution.md)
  to distinguish sessions with page views from possible verification traffic.

## 2026-12-15 — Home page back to the owner's hero

- Owner, the same day: keep the original landing page. The featured throw,
  the gifts strip and the welcome-offer link left the home page; it is again
  hero ("Wherever it leads."), line rail, trust strip and Letters from
  Nicosia, with no Storefront query. `app/lib/homeSelection.ts` is deleted.
  See [brand voice](brand-voice.md) and [routes](modules/routes-and-pages.md).
- The throw and cushion buying details and single-item estimates stay.
  Their tests moved to `scripts/textileEstimate.node-test.mjs`.

## 2026-12-15 — Home sets (bundles)

- Owner asked for bundles and chose 10% off any three throws, cushions or
  mugs. A set is the throw, cushion and mug of one artwork, bought as three
  cart lines: a "Complete the set" block on those product pages and a new
  `/sets` page (Shop menu, footer, Gifts, sitemap). The home page is
  unchanged. See [routes](modules/routes-and-pages.md).
- The saving is the Shopify automatic discount "Home set 10% off", made in
  admin on 15 Dec and Active, on the hidden automated collection "Home set
  10% (discount helper)"; `app/lib/homeSetPricing.ts` mirrors it. Real
  carts for Cyprus, Germany and the United States confirmed it (set EUR
  109.80 / USD 121.50; Shopify rounds the saving down per piece).
- Design note: `docs/superpowers/specs/2026-12-15-home-sets-design.md`.
  Tests: `scripts/homeSets.node-test.mjs`.

## [2026-12-18] fix | Bug hunt: eight fixes from a live crawl and three reviews

Checked the live shop first (1,265 pages and 1,245 pictures all answer,
feeds match the pages on price and stock, phone and desktop pages have no
console errors, a home set reaches the cart at EUR 109.80). Eight defects
came out of that and of three code reviews:

- `collections.all.tsx`: on a museum collection (for example Floating
  World) a category tab for a type that collection does not sell opened an
  empty page. `museumCapsuleProductTypes(slug)` in `app/lib/capsules.ts`
  now lists only the types on sale in that collection, so such a tab opens
  the whole category instead.
- `collections.$handle.tsx`: a filter that matched nothing on a real
  collection (`/collections/counter-diagonal?min=9999`) redirected to
  `/collections/all` and lost the filter. `isDemoCollection` is now judged
  on the unfiltered sample (`classification`), not on the filtered list.
- `products.$handle.tsx`: the "Delivered ... business days later" line
  followed the `?country=` pin of a feed link. It now follows the visitor's
  own country (`visitorCountryCode`), as the cart does.
- `products.$handle.tsx` + `app.css`: the phone rules that dissolve the buy
  panel were keyed on `:not(.product-detail-layout--sky)`, which also hit
  the Art Tough Phone Case page (it has no heading/body wrappers), so its
  panel card vanished on phones. They are now keyed on
  `.product-detail-layout--heading-first`, set only by the page that has
  the wrappers.
- `ClaraShell.tsx`: footer year gets `suppressHydrationWarning` (server
  UTC year against the visitor's local year at New Year).
- `webhooks.orders-paid.tsx`: a failed signature check now writes one log
  line (topic and webhook id only) before the 401.
- `sky/fulfilment.ts`, `puzzle/fulfilment.ts`: `shippingAddressProblem`
  names the missing address part instead of "Missing shipping address."
  for an address that only lacks a postal code.
- `puzzle/boxOrderRoute.server.ts`: when the hosted box template answers
  4xx (not 408/429) the route logs a `puzzle-box NEEDS ATTENTION` line;
  the response stays 503 with `Retry-After`.

Not changed, still open: a second `orders/paid` delivery after an order
edit sends nothing new to the print partners; orders to countries with no
postal code still need a manual check; `/sets` says "No complete set
ships" when the product read fails.

## [2026-12-18] fix | Sets page: a failed read has its own message

`/sets` caught a failed product read and showed the empty state, which
says "No complete set ships to <country> at the moment." That is wrong
for a failed read. The loader in `app/routes/sets.tsx` now returns
`readFailed`, writes one `console.error` line (`sets: the product read
failed`), and the page says "The sets did not load. Please try again in
a moment." with "Try again" and "Shop everything". The delivery message
is kept for the case where the read works and no set is buyable in the
buyer's market. The status stays 200. Test in
`scripts/homeSets.node-test.mjs`.

## [2026-12-18] fix | Paid-order webhook: an edited order leaves the line

A change to a paid order in Shopify never reaches Prodigi or Cloudprinter:
the shop hears `orders/paid` only, and both labs keep an order as it was
first sent (Prodigi answers a repeated idempotency key with "already
exists"). The rule is now written in
`docs/llm-wiki/modules/fulfillment.md` (2026-12-18 section): make the same
change at the lab by hand.

Code: a repeat `orders/paid` delivery whose lines or recipient differ from
the lab's copy writes a `orders/paid NEEDS ATTENTION` line that names the
line ids and the changed fields (`app/lib/sentOrderChanges.ts`, used by
`sky/paidOrder.server.ts` and `puzzle/paidOrder.server.ts`). Nothing is
sent or changed at the lab by code. The Prodigi builder also leaves out a
line with `current_quantity: 0` and makes `current_quantity` copies, as the
puzzle builder did.

Not built: hearing `orders/edited` or `orders/cancelled` and changing the
lab order by code.

## [2026-12-22] fix | Bug hunt: cart, filters, star map, search, banners

Cart, newsletter and review forms: see "Since the 2026-12-22 bug hunt" in
[cart and checkout](modules/cart-and-checkout.md).

Listings and product pages:
- Price and "In stock only" filters read the prices on the cards
  (`matchesCardFacets` in `app/lib/catalogFacets.ts`). Shopify's own filters
  compared dollars with the euro price, did nothing on a US buyer's
  collection, and counted products that don't ship to the buyer as in stock.
  The filter panel names the currency.
- Clothing cards say "From" when larger sizes cost more. "Pair with" leads
  with what ships to the buyer (`shippableFirst`).
- A phone case link with a phone but no known artwork opens the first
  artwork instead of a page that cannot be bought.
- Tab stays inside the filter sheet of an artist page.

Star map:
- "Paris, France", "Springfield, IL", curly apostrophes, missing hyphens
  and the Greek names of towns in Cyprus and Greece are found; places that
  share a name can be told apart.
- The Moon was lit on the wrong side on every map south of the equator:
  north is up and west is right on all our maps, so the side does not swap.
- A long title could print on two lines while the preview showed one.
- A refresh keeps edits made after opening a share link; an emoji in the
  title no longer loses the date and place.
- Loose accents are joined (NFC) before signing. Never do this in
  `sanitizeText` or when decoding: orders already signed would stop matching.
- `/your-sky` sends the product-view event.

Search, links and text:
- "star map" and similar words lead to `/your-sky` (`searchFeatures.ts`).
- `return_to=/.//other.site` on an unknown address no longer forwards the
  visitor to another site (`withLocalRedirectParams`, `app/lib/redirect.ts`).
- `/pages/data-sharing-opt-out` redirects to its working copy on the
  checkout domain and left the sitemap.
- `/llms.txt` names today's lowest prices, not the catalog's.
- `/gifts` drops "Order by" from its heading after the last date.
- Account pages are `no-store`.

Looks: the clothing banners keep their words off the garments (flat colour
above the picture on phones), their trail is out from under the header,
`/search` and `/black-friday` have side margins, and search results start
higher.

Tests for each in `scripts/`. Still open: no way back to the first delivery
country after choosing another one (the header selector was removed in
August on the owner's word).

## [2026-12-22] fix | Sitemap index lists no empty section

The opt-out page removed earlier today (#297) was the only Shopify page in
the sitemap, so `/sitemap/pages/1.xml` became an empty list that the index
still named. `/sitemap.xml` now reads the page and blog sections and leaves
out one with nothing in it (`removeEmptySitemapSections`,
`app/lib/sitemap.ts`). A new Shopify page brings the section back by itself.

#297 was merged and checked on the live shop the same day.

## [2026-12-22] feature | Delivery country can be switched back

A shopper who chose another country on a product page had no way back. The
footer now says "Delivering to Cyprus" and the cart "Shipping to Cyprus is
calculated at checkout.", each with "Change", which opens the list of
countries and "Back to <country>". The header stays as the owner wants it.

Also fixed: since #297 the cart lasts 30 days, but the chosen country ended
with the browser, so a returning shopper saw one country in the shop and
another in the cart. The choice now lasts as long as the cart.

Sources: `DeliveryCountrySwitch.tsx`, `DeliveryCountryForm.tsx`,
`app/lib/deliveryCountry.ts`, `app/lib/markets.ts`,
`scripts/deliveryCountry.node-test.mjs`.

## [2026-12-22] storefront | UK visitors are told we don't deliver there

A UK visitor got a working "Add to cart" on every product, for an order
checkout refuses: the UK is in no market and Shopify answers it as Cyprus.
Product pages, cards, clothing, book nooks, the star map and the phone case
now say "Doesn't ship to the United Kingdom", with the country picker on the
product pages; `/gifts` asks for another country. Prices, structured data
and feeds are unchanged. `/book-nooks` says "Doesn't ship to …" for any
buyer a kit can't reach (it said "Sold out"). Rule and exceptions:
`modules/fulfillment.md`; tests: `scripts/undeliverable.node-test.mjs`.

## [2026-12-22] fix | Links down the page work every time

On `/gifts`, `/clothing`, `/our-story`, `/your-sky` and the policy pages a
link to a section of the same page worked once and then stopped. After one
was used, the first such link on another page, "Skip to content" included,
could land thousands of pixels away.

Cause: a plain `<a href="#x">` reaches the router as a step through the
history, all of these steps share one key, and `ScrollRestoration` puts the
page back to the height saved under it. These links are now `JumpLink`
(`app/components/JumpLink.tsx`), which scrolls by the router and moves the
keyboard to the section. Links with a scroll handler of their own (size
guide, shipping rates, two on the star map) were never affected.

`scripts/jumpLinks.node-test.mjs` fails when a plain one is added. Policy
texts written in the Shopify admin are not covered by it: a `#` link typed
there still has the fault.

## [2026-12-22] design | The shop sorted by where things go

The owner asked for a more beautiful `/collections/all` with better
categories and a layout that sells. It was one mixed grid under a dark
photo, with the best room photos far down.

- Opens on five photographs divided like the logo, each leading to a place:
  sofa, table, wall, shelf, you. Each place has a shelf of eight and links to
  its categories. Then a home set, artists by name, and the full list.
- The full list mixes the product lines, throws first, and does not repeat an
  artwork within nine cards.
- The category pictures stand in the same five groups on every filtered
  list, which has a plain heading with a trail instead of the photo.
- "+" on a card shows at rest on a desktop and says "Add to cart" on hover.
- Plant pots lead with the photo of a plant in them, on cards and on their
  own pages. Feeds are unchanged.

Details: `modules/routes-and-pages.md` (The shop front) and
`brand-voice.md` (Featured order).

## [2026-12-22] design | The shop page on a phone

The owner liked the direction and asked for more, mostly on phones. The five
shelves looked the same and their photographs were small, nothing led back to
another place, and the artists were a list of names.

- Each place is about one phone screen: a large photograph of its first
  product with the "+" beside the price, the row, then its categories as
  cells with prices.
- A small bar at the foot of the screen leads to every place and to the full
  list.
- Eight artists show a detail of one work each.
- The artists and the full list open with the same line and coloured tab as
  the places, and the category pictures are framed squares instead of arches
  (the homepage keeps its own row).
- The full list starts with one bar (collection, filters, order) and has a
  wide throw now and then on phones.
- Sorting or filtering keeps the shopper at the top of the list. On Safari
  for Mac the released page landed them some 3,000 px down it (`HoldPlace`).

Details: `modules/routes-and-pages.md` (The shop front).

## [2026-12-22] design | The shop page ends without the mixed list

The owner asked whether the shop needs every product in one list under the
shelves: the shelves show them better. Each of the 254 products is in one of
the twelve categories above, so the list only repeated them, and it took
almost half of the page on a phone.

- `/collections/all` ends on eleven collections as pictures, with their
  sizes. They had only been in the "All collections" menu of the list.
- The list of every product has its own address, `?view=list`, with the same
  filters and orders. The last tile of the page leads there.
- The yellow plane of the opening and the end of the bar at the foot of the
  screen lead to the artists instead of the list.
- Category, capsule and sorted lists keep their addresses. `HoldPlace` is
  gone: nothing above a list comes or goes any more.

Details: `modules/routes-and-pages.md` (The shop front).

## [2026-12-22] design | Artist and collection pages in the shop's style

The owner liked the shop page and asked how to take it further. The pages
behind its pictures still had the old look: a small round portrait or a plain
title, a long text, and the products far below (from about 1,050 px down on a
phone).

- The 21 artist pages and our five print collections open on a large detail
  of the work, with the name in the same black frame. The products come right
  under it and the story moves below them. The first product now shows at
  about 430 px on a phone, or 575 px where an artist has rows of products.
- An artist with more than twelve products has them by place, like the shop.
  The "featured designs" carousel is gone: it repeated the products below it.
- Other artists and collections are pictures instead of text boxes.
- The "All products" tile of the lists shows four photographs instead of the
  old arch, and the shop's wall row starts with a print in a room without a
  measuring line.
- Titles, descriptions and structured data are unchanged. The HTML of
  Hokusai's page went from 683 to 346 kB.

Details: `modules/routes-and-pages.md` (The pages behind the shop's pictures).

## [2026-12-22] design | Product pages in the shop's style

The last pages with the old beige and rounded look were the ones that take
the orders. They now read as one picture, like the shop.

- The photograph, the small pictures and the buying side are divided by the
  logo's black lines. The price is the yellow plane and the delivery facts
  the blue one, side by side.
- On a 1440 × 900 screen Add to cart moved up for every product measured: the
  Great Wave throw from 951 to 696 px, the Counter-Diagonal hoodie from 1,247
  to about 830 px. The empty column under the photograph is gone.
- Small pictures replace the row of dashes, so a shopper sees what the other
  photographs are.
- The home set and the details left the narrow panel and stand under the
  picture, across the page.
- Buying, analytics, titles, descriptions and structured data are unchanged.
  The HTML is about 16 kB smaller per page, and `app.css` lost the gallery
  rules nothing uses any more.

Details: `modules/routes-and-pages.md` (Product Page).

## [2026-12-22] design | More real rooms, and one room with five pieces

- `scripts/build-wall-scenes.mjs` hangs framed prints and canvases in our own
  empty room photographs, from the file that prints and at true size, and
  writes the scenes `product.mjs media` uploads.
- The sofa pictures of the five print collections lose their measuring line
  and stand closer (`scripts/generate-sofa-mockups.mjs`). The three sizes stay
  true to each other. The 15 live products have them since the same day.
- The Circle Rhythm tee, the Counter-Diagonal cap, the Free Abyss tote and the
  Great Wave phone case have one photo in use, second in their gallery. The
  tote's small text in that photo comes from the file that prints.
- The shop page has one photograph with five pieces to open, after the wall.

Details: `modules/routes-and-pages.md` (One room, five pieces).

## [2026-12-23] design | The shop's style on every page but the landing page

The owner asked for the branding of the last five pulls (#301–#305) to reach
the whole site, except the landing page, which stays as it is.

- The header, menus, cart, footer, newsletter field, country picker and
  cookie banner are drawn with the logo's black lines, colour planes and
  square corners on every page but `/`.
- Artists, Gifts, Sets, Our Story, Book Nooks, Plant Pots, Clothing, Your
  Sky, the journal, Contact, the policies, Search, Cart, Account, the error
  page and the remaining collection pages open like the shop's pages: a name
  in the serif, a yellow plane with how many and from which price, a blue
  plane that is a link.
- Our Story lost its own header and its blurred photograph. It uses the
  header of the other pages.
- Prices, delivery facts, buying, analytics, page titles, descriptions and
  structured data are unchanged. So is the text, except small labels: the
  cart's heading is "Your cart" (it was "Your current edit"), the blue planes
  name their link, and a few small lines over headings are gone.
- The landing page was compared before and after: the same height and pixels,
  and no computed style differs with its menu or its cart drawer open.

Details: `modules/routes-and-pages.md` (The shop's style on every page).

## [2026-12-24] design | Pages draw themselves with a brush and ink

The owner asked for more animated elements "in the style of drawing" and chose
them in an interview. Every page but the landing page is now drawn the first
time it is opened in a visit.

- The black lines and frames are drawn, the colour planes fill in, headings
  are underlined and the price gets a circle. Pictures appear as an ink
  outline and are then painted. Lines and frames follow the scroll, both ways.
- Our Story has one long brush line from its first picture to its last block.
- Pages without a picture have a work from the shop in ink on their yellow
  plane. The header's logo is drawn once in a visit; its colours are the same.
- Product pages, cart and account only get the small marks. A red tick is
  drawn beside "Your cart" when something was added.
- On a second view, with reduced motion or without JavaScript the pages are
  finished from the start.
- The outlines are found in the browser; no picture needs preparing. Measured
  on a phone slowed four times: every frame on time while scrolling.
- The landing page does not change: no computed style differs with the new
  stylesheets on or off.

Details: `modules/routes-and-pages.md` (Pages that draw themselves).

## [2026-12-24] fix | The drawn pages are quicker, and a hunt for flaws

The owner asked for the drawing to be quicker and then for a search for flaws.

- Quicker: on a phone slowed four times at 10 Mbit/s the pictures at the top
  are finished after 2.9 s on the shop page (it was 4.5 s), 2.2 s on Gifts
  (3.6 s) and 1.8 s on Our Story. The shop page downloads 16 kB for it (it was
  220 kB). Whoever waits longer than 3 s for the app gets the page finished.
- Our Story's first picture comes in three widths, and a wall set's three
  prints in the width they are shown at. A phone loaded 396 kB and 680 kB for
  them. Our Story loads in 2.8 s on slow internet (it was 4.6 s).
- On a tablet the quick-add button could not be seen but took the tap. It is
  always there where nothing can point at a picture.
- Your Sky on a tablet: the steps stand in the order 1, 2, 3 (3 came first).
- Arrows and the cart's tick are drawn; they were there all at once.
- With large text the planes at the top of the shop page grow with their
  words, and the bar of places can be scrolled.
- Going back to the shop from a kind of piece does not draw it again.
- Smaller: paper behind the pictures of Sets while they load; a phone case's
  caption under its picture; the sale page four in a row; the categories of an
  artist stop clear of the header; the names of an order's status; whole
  pictures on paper; arrows in high contrast; a heading over the products of a
  collection and of Book Nooks for screen readers; the links of a wall set
  are read out as links.
- Checked: 418 pages answer and every link down a page has its target; 24
  pages at 320, 1024 and 1920 px and more at 390, 768 and 1440 px without
  sideways scrolling or errors; axe finds nothing serious but the covers at
  the back of the journal's ring, which are pale on purpose.

## [2026-12-24] product | Your Sky becomes a painting

The owner: Your Sky hasn't sold because "it's not valuable and it's not
beautiful". From a board of directions the owner chose one to sell, a painted
view with water or hills and figures to choose, and retired the round maps.

- New engine `app/lib/sky/paint/`; params, cart lines, print tokens, drafts and
  share links v3. Old orders, tokens and carts still print as they were.
- The studio has two columns, a slider for the way the picture looks, live
  painting, and the print on a wall. The cart shows the buyer's own sky.
- `/your-sky` has new words and pictures, a close view of the brushwork, one
  place at four hours, and honest answers ("Is it painted by hand?" No).
- The menu tiles, the gifts card, search, `llms.txt`, Our Story and the empty
  cart say or show the painting. The landing page changed only in its Your Sky
  tile.
- Drawn pages: white words on a plane of colour stay dark until the colour is
  behind them (Your Sky, Our Story, Artists, Gifts, shop).
- Removed: `sketch.ts`, `sceneMemo.ts`, `svg.tsx`, `SkyLivePreview`, the review
  and fingerprint scripts, the swatches and the old pictures.
- Found on the way, on every product with two choices: on a slow connection a
  second tap undid the first (20 × 24, then Black, gave 8 × 10 in black). The
  links now build on the choice still loading (`selectionOnTheWay` in
  `app/lib/variantOptions.ts`); what is marked, priced and added is unchanged.
- Open: the product's pictures and description in Shopify Admin, a paper proof.

Details: `modules/catalog-and-products.md` (Your Sky: the painted view) and
`docs/your-sky-release.md` (Painted view).

## [2026-12-24] design | The shop on a phone

The owner asked that the new store "looks incredible in mobile". Every page but
the landing page and Your Sky was looked at on phones of 320 to 430 px.

- Artists is one black frame with a cell for each artist: the detail that opens
  their page (`pageHeadTile`) at the left, the words beside it, the letter as a
  small plane in the picture's corner. The page is 5,060 px long on a 390 px
  phone (it was 13,650). The note about each artist is left to their own page.
  Without a detail (clothing, a new artist) the first hung work fills the cell.
- The cookie banner is 156 px high instead of 205; Accept and Decline keep one
  size and one style. Its text is Shopify's and is set in the Admin.
- Gifts opens on the blanket over an armchair on a phone (`phone` in
  `PageHead`), and a last gift alone in its row lies on its side.
- The footer's three lists start at the same height and its links are 42 px
  high. The menu's lines start where the page's words do.
- An empty cart ends in the logo's colours. A wall set's sizes stand in one row.
  The line over "On the wall" crosses the screen. Card names get a third line.
- A card that says it does not ship here has no grey square on its picture.
  "Sold out" is only said by the square, so there it stays.

Checked: 24 pages at 360 and 390 px, some of them at 320 and 430 px, without
sideways scrolling or errors; Artists, Gifts and Neo Deco also on wide screens.

## [2026-12-24] design | A second look at the shop on a phone

The owner asked that every change of the branch "look incredible mobile". Every
page was photographed again at 320, 390 and 430 px, and once more in WebKit, the
engine of Safari on an iPhone (no simulator is installed on this Mac).

- Your Sky: a phone shows the framed print large at the top, asks for the place
  and the date before the painting, sets date and time side by side, and has a
  taller close view. Its buy bar says "Your Sky".
- Our Story opens on two of our own prints on the wall (`phone` cut) instead of
  an empty one.
- Art prints: the room photograph stands half as near again on a phone, for all
  sizes alike; "View detail" still shows the whole room.
- The buy bar covered the last line of the footer at the end of a page (the
  social links). The footer now ends above it.
- Short pages (cart, contact, search, policies, not found, the sale) end with
  the same space before the footer as the others; product pages and Gifts had
  twice as much.
- The list in "Complete the set" has the shop's arrow. The shop's cell for Your
  Sky says "Your Sky, painted for you" instead of "Star maps".
- WebKit broke the ringed price ("from $28.00") onto two lines; it stays on one.
- On an upright tablet the painting was cut off at the right of its frame.

## [2026-12-24] fix | Two small faults on phones, found on the live shop

#306 went live on 2026-12-24. Looking at the live shop showed two faults, and
the owner asked to fix both.

- The ring round a page's lowest price touched the count above it ("39 pieces")
  on screens of 375 to 389 px. Which phones put the price under the count
  depends on both and on the font, so on every phone the ring now stays in the
  gap between the lines.
- The buyer's own sky came late in the cart. It was painted at the pace meant
  for people watching the studio. The studio now leaves its finished picture to
  the cart (there as the cart opens), and after a reload the small picture is
  painted in 0.2 s (it was 1.2 s; 0.7 s on a phone slowed four times, it was
  1.4 s). Until then the square has the colours of a sky.
- Your Sky's pictures, alt texts and description in Shopify Admin were replaced
  the same day, with the owner's yes. Still open: opening a painted print file
  on the live server, and a paper proof.

## [2026-12-29] fix | Campaigns lost before Accept, and script runs counted as shoppers

The owner asked to fix the tracking faults found in the review of 2026-12-29.

- A visitor who accepted cookies on the second page reached Shopify's reports as
  direct, and the store's own record lost the campaign too. The landing tags now
  wait in memory and go back into the address when the visitor accepts. Nothing
  is stored or sent before that, and Decline forgets them.
- A cart filled before Accept now gets the campaign and click id afterwards.
- A campaign counts for 90 days, and a new session starts after 30 idle minutes.
  Before, a visitor kept the first campaign and session id for good.
- Every script that makes carts now names itself as one bot visitor per run. One
  shipping fee run had shown as 1,500 human sessions with a cart addition.
- The React errors in the review came from an element that the test browser added
  to the page. A clean Chromium and WebKit show none on the live site, so
  nothing in the shop changed for them.
- Owed: a check on the live site after the deploy, and a look at Shopify's
  sessions after the next scheduled shipping fee run (1 January).

## [2026-12-29] catalog | Ten new artists, and 17 museum works on blankets, cushions and mugs

Seventeen museum works as a throw blanket, a cushion and a mug, made by
Printful: 50 products in Museum Masterpieces, 10 artists new to the shop. The
owner approved them on 2026-12-29 in chat: "Take your advice" on the four
questions of the approval board, then "i aprove start writing", then
"release".

- Six of the works were on sale as plant pots. His approval of 11 December
  covered the pots only; this one covers their blankets, cushions and mugs.
- One painter was left out for a trade mark on the name. Paul
  Gauguin has no mug.
- Twelve blankets print below 150 ppi. The owner accepted each of them.
- No printed sample was ordered.
- Pipeline, edge fit: a picture can print edge to edge on one shape, without
  the thin mount.
- Pipeline, straighten: a photograph taken at a slight angle is turned and
  cut in one step.
- Pipeline, webPicture: the pictures on the site can show the printed area
  instead of the whole sheet.
- The ten artists have a picture at the top of their page, and Ohara Koson
  has a tile on the shop page, in the place of Pierre-Auguste Renoir.
- Module: [catalog-and-products.md](modules/catalog-and-products.md).

## [2026-12-31] check | The release of 29 December on the live site, and a late Accept

Follow-up of issue #310 and of the two points #308 left open.

- The 50 new pages: each shows exactly its own flat view and its own room
  photo, with matching alt text. All 100 pictures load and were looked at one
  by one. `verify` passed again, 280 of 280.
- 375 px wide: one artist page, a blanket, a cushion, a mug, the cart drawer
  and the cart page. No sideways scroll and nothing cut off. A cart with one
  of each showed EUR 121.50 with EUR 13.47 taken off.
- Late Accept, in a clean Chromium: nothing is stored or sent before the
  answer. After Accept on the second page, both of Shopify's page-view
  requests and the cart carry the campaign. After Decline nothing is sent.
- Feeds: the EU, US and Meta country feeds each list the 101 variants of the
  50 products, with no broken picture and no empty required field.
- `scripts/ink.node-test.mjs` reads its files without regard to line endings,
  as other tests do, so "the marks file is what its script writes" no longer
  fails on Windows.
- Merchant Center, read on 31 December: all 202 items approved (101 variants
  in the EU feed, 101 in the US feed). Four US items show one dollar less
  there than the shop and the feed do: the mugs CM-MM-29 and CM-MM-44, and two
  22 inch cushion covers.
- Meta catalog, read on 31 December: all 50 products arrived and the upload
  had no errors. 3 are eligible; 47 are "Not eligible" with "No image has been
  fetched yet". Your Sky still shows its old picture there ("Image URLs
  changed. Awaiting re-fetch"). The pictures answer normally. Meta wrote in
  2021 that it fetches a picture only after a pixel event or an ad
  recommendation for the item, not after an upload:
  https://developers.facebook.com/blog/post/2021/01/05/product-catalog-image-fetching-logic/
- Price of the 17 new blankets: the owner decided on 31 December to keep
  EUR 64.99, with no reduced price. The older blankets of the same price stay
  at EUR 51.99 with EUR 64.99 crossed out. The difference is intended.
- Owed: another look at both, and Shopify's session count after the shipping
  fee run of 1 January.

## [2026-12-31] fix | Meta heard of the first page of a visit only

Found while running the checks still open in issue #202, on the live shop in a
clean Chromium with Meta and Google out of reach.

- `MetaPixelAnalytics` called PageView once on every page, as it should, but
  fbevents.js (2.9.451) sent only the first one after each full page load. It
  keeps one PageView per pixel unless `fbq.allowDuplicatePageViews` is true,
  and a visitor moves through this shop without a full load. ViewContent and
  AddToCart were not affected. PageView counts in Events Manager from before
  this fix are therefore too low, and will rise without more visitors.
- `initializeMetaPixels` now sets the flag. With the live bundle changed in
  the same way: one PageView per pixel on each of three pages, one ViewContent
  on the product page. A variant pick, sort or filter is still not a new view
  (`isRepeatedView` goes by path).
- Same run: nothing from Meta or Google before the answer, no request stopped
  by the content security policy, no page error. An order discount code in the
  cart shows its own row and an estimated total (EUR 24.99, minus 2.49, 22.50).
- "Load more" in the shop answers in about 0.1 s once warm. Its queries use
  Hydrogen's default cache, so no longer cache was added.
- Corrected the entry of 15 November on `shippingDetails`: our own founding
  prints do have EU rates.

See [Analytics and attribution](modules/analytics-and-attribution.md).
