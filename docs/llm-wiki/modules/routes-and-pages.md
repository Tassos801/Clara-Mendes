# Routes And Pages

## Route Model

The repo uses React Router file-based routes wrapped by Hydrogen route helpers.
Customer-facing pages live under `app/routes`.

Source: `app/routes.ts`, `app/routes/*`.

## Visual Material System

The storefront uses a warm liquid-glass layer built from shared tokens in
`app/styles/app.css`. Navigation, commerce controls, product purchase surfaces,
drawers, filters, and mobile actions use translucent paper- and mineral-tinted
surfaces with fine highlights and restrained shadows while product artwork stays
opaque and color-accurate. Route-scoped styles extend the same treatment across
the home hero, collection tools, story page, product cards, and reviews.

Coarse-pointer devices avoid the most expensive fixed-surface blur, and
`prefers-reduced-transparency` plus no-`backdrop-filter` fallbacks retain clear,
near-opaque surfaces. These styles do not change catalog, pricing, or Shopify
data behavior.

Type and layout tokens (2026-11-24) also live in the `:root` of `app.css`:
- Fonts: `--serif` is Georgia, then Gelasio (drawn to Georgia's metrics),
  so Android and Linux get the same headings; a browser downloads Gelasio
  only when Georgia is missing. `--sans` is Inter, loaded on every device.
  Both come from `@fontsource-variable/*` packages imported at the top of
  `app.css` (self-hosted, Latin subsets fetched by `unicode-range`).
- Text below heading size uses five steps: `--text-xs` 12 px (the floor),
  `--text-sm` 14, `--text-base` 16, `--text-lg` 18, `--text-xl` 20.
  Headings keep their own `clamp()` sizes. New CSS should use these tokens
  rather than fixed sizes.
- `--color-tile` is the tile colour behind every card image (shop grid and
  clothing cards); `--page-max` (1440 px with gutters) and `--page-gutter`
  give the shop grid and the clothing page one content width.

Product cards (`ClaraProductCard`, `ClothingProductCard`) share one layout:
a small label (product type, the artist in an artist shop, the line on
clothing), the name in the serif, then the price. Only the first word of an
artwork or design name is italic (`app/lib/cardTitle.ts`). During a sale
the card shows a small tag beside the price (`blackFridayCardTag`) with the
full line as its tooltip. Artwork images keep square corners; only buttons
and panels are rounded. Shop all shows its product lines as
square pictures in black frames (`app/components/GalleryPortrait.tsx`). Card photos show in their own colours: no filter
and no shade over them (removed 2026-11-25); the quick-add button carries
its own dark glass, so its "+" stays legible on pale and dark photos.

Sources: `app/styles/app.css`, `app/routes/_index.tsx`,
`app/routes/collections.all.tsx`, `app/routes/our-story.tsx`,
`app/components/ClaraProductCard.tsx`, `app/components/ClothingProductCard.tsx`,
`app/lib/cardTitle.ts`, `app/components/reviews/ReviewsSection.tsx`.

## Main Storefront Routes

| Route                                           | File                                 | Purpose                                                                         |
| ----------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------- |
| `/`                                             | `app/routes/_index.tsx`              | Home page: hero, line rail, trust band, letters sign-up, structured data; no Storefront query. |
| `/collections/all`                              | `app/routes/collections.all.tsx`     | The shop. With nothing chosen: opening, five shelves, artists, collections (see The shop front). With `?view=list`, a type, a capsule, a filter or a sort: a list with sorting, filters and infinite loading. |
| `/collections/:handle`                          | `app/routes/collections.$handle.tsx` | Specific collection page, redirects demo/off-theme collections to all. Also renders the storefront-only capsule, gallery and edition pages (`app/lib/capsulePages.ts`, `galleryPages.ts`, `editionPages.ts`); `/collections/art-and-words` lists the catalog's released Art & Words products. |
| `/clothing`                                     | `app/routes/clothing.tsx`            | Clothing destination: eligible garments; category links and sort above 8 pieces, capsule filter from 2 capsules, "Show more" past 12, colourway looks. See [Clothing](clothing.md). |
| `/gifts`                                        | `app/routes/gifts.tsx`               | Gift edit: curated handles (`app/lib/giftPage.ts`) kept only when live and buyable by the buyer, grouped Under/€30–60/Over in the buyer's currency; Your Sky as a link tile; Christmas order-by dates for EU/US buyers in season. In the sitemap, the footer Shop column and the homepage rail (2nd print). |
| `/sets`                                         | `app/routes/sets.tsx`                | Home sets: every artwork on sale as throw, cushion and mug, three pictures and the set price per card; a card opens the throw's page at the set block. In the Shop menu, the footer, the Gifts page and the custom sitemap. See Home Sets below. |
| `/black-friday`                                 | `app/routes/black-friday.tsx`        | Black Friday week 2026 (17–30 Nov, Nicosia time; `app/lib/blackFriday.ts`): the offer in plain words, EU Christmas order-by dates and best-selling grids per discounted product type (blankets first), "See all" to `/collections/all?type=…`. Before/after the window: a short not-on message, `noindex`. Linked from the sitewide announcement line; not in navigation. The custom sitemap lists it only while the sale is open and stops one cache lifetime (24 h) before the end (`seasonalSitemapPaths` in `app/lib/sitemap.ts`), so nothing needs removing afterwards. |
| `/collections/clothing`                         | `app/routes/collections.clothing.tsx`| Permanent (301) redirect to `/clothing`, query string kept.                     |
| `/products/:handle`                             | `app/routes/products.$handle.tsx`    | Product detail, variant selection, gallery, add to cart, Shop Pay, analytics.   |
| `/cart`                                         | `app/routes/cart.tsx`                | Cart page loader/action and cart mutation endpoint for `CartForm`.              |
| `/search`                                       | `app/routes/search.tsx`              | Regular and predictive search for products, pages, articles, and suggestions.   |
| `/our-story`                                    | `app/routes/our-story.tsx`           | Brand story: every studio capsule (from `listShopCapsules`) and an "Around the art" list of the other released lines, each gated like the nav. |
| `/contact`                                      | `app/routes/contact.tsx`             | Contact/support page.                                                           |
| `/policies` and `/policies/:handle`             | `app/routes/policies.*.tsx`          | Policy listing and policy detail from Shopify.                                  |
| `/pages/:handle`                                | `app/routes/pages.$handle.tsx`       | Shopify pages.                                                                  |
| `/blogs` and blog/article routes                | `app/routes/blogs.*.tsx`             | Journal. `/blogs/karina-of-time` ("Karina of Time"; καρίνα = keel) renders the designed index: revolving cover ring (flat scroll row on mobile/reduced-motion/no-JS), issue ledger, mailto issue-request foot. Empty state shows capsule plates; noindex until articles exist. Other handles get a plain fallback. |
| `/robots.txt`, `/sitemap.xml`, sitemap children | bracketed route files                | SEO crawler routes.                                                             |
| `/llms.txt`, `/<IndexNow key>.txt`               | `[llms.txt].tsx`, key route         | AI-crawler map built from the released catalogs (`app/lib/llmsTxt.ts`): each museum product type ends "From €X." (lowest released catalog price, `lowestPriceEUR`), and a "This season" section (`seasonalLines`) carries the Black Friday offer while it runs and the Christmas order-by dates while each is ahead, by request time or `?today=`. IndexNow key file (`app/lib/indexNow.ts`, submit with `scripts/indexnow-submit.mjs`). |
| `/manifest.webmanifest`              | `app/routes/[manifest.webmanifest].tsx` | "Add to Home Screen" manifest (`app/lib/webManifest.ts`); icons in `public/icons/` from `scripts/build-app-icons.mjs`. |

## Home Page

Since 2026-10-23 the home page is short, in this order: the full-screen hero
(its own glass pill and navigation), the line rail
(`app/components/LineRail.tsx`, entries from `app/lib/lineRail.ts`; on touch
phones a ring turned by swiping, `app/lib/lineRailRing.ts`, which fetches
its own pictures because lazy loading does not see a print come round), the trust
strip, Letters from Nicosia (`NewsletterForm variant="feature"`), then the
shell's footer. The curiosity tiles with price chips and "The collection so
far" were cut on 2026-10-23 (`HeroTiles.tsx` and `homeTilePrices.ts` deleted);
the artist-shops, Your Sky, clothing, book-nook, tough-case, pastel-pot,
brand-film, living-edit, framed-art and story bands went before them. Each
line keeps its own page. Design:
[home rail spec](../../superpowers/specs/2026-10-23-home-rail-design.md).

Every section is static, so the loader makes no Storefront call: it returns
`{seoUrl}` (the canonical URL) only. The rail's entries are release-gated
data, and the letters form posts to `/api/subscribe`.

The global `header.site-header` is hidden on the home page while the hero's
pill (`.hm-header-top`) is in view. An IntersectionObserver on the pill sets
`html.home-past-hero` once it scrolls away, which shows the fixed header with
a 320 ms fade-down (none under reduced motion); scrolling back hides it. The
custom hero cursor runs only with a fine pointer and without reduced motion.

The hero links directly to the catalogue under the headline. A single
link contains the text and orb, with no press timer or delayed reveal.
On phones the navigation and headline group occupy separate grid rows.
The layout compacts at 680px height. Copy and the line rail are described in
[Brand voice](../brand-voice.md).

Important dependencies:

- `LINE_RAIL_ENTRIES`
- `BRAND` (`app/content/brand.ts`) and `NewsletterForm`
- SEO helpers and structured data helpers

Sources: `app/routes/_index.tsx`, `app/components/LineRail.tsx`,
`app/lib/lineRail.ts`, `scripts/homeRail.node-test.mjs` (section order, no
Storefront query, deleted files stay gone, header return, cursor gate),
`scripts/lineRail.node-test.mjs`, `scripts/mobileLanding.node-test.mjs`,
`scripts/liquidGlass.node-test.mjs`, `scripts/brand.node-test.mjs`.

## Product Page

For the catalogue's blanket and cushion families, the buyer sees fabric,
size or filling details before the artwork story. The purchase panel uses
the existing shipping fee for one available variant. The estimate in
`app/lib/money.ts` sums that item's price and fee only for matching EUR or
USD amounts. Larger quantities and missing rates defer to checkout.
The sticky bar still shows the merchandise price in its Add button.
Tests: `scripts/textileEstimate.node-test.mjs`.

The product route:

- Requires a product handle.
- Queries a product by handle and selected variant options.
- Redirects demo/off-theme products to `/collections/all`.
- Renders product schema and breadcrumb schema.
- Tracks product views for Shopify analytics and ad platforms.
- Persists recently viewed product snapshots under the versioned browser key
  `cm:recently-viewed:v2`. Bumping the key intentionally drops older cached
  price snapshots rather than rendering stale catalog prices.
- Supports variant option URLs.
- Supports add-to-cart and Shop Pay when the selected variant is available.

The look (2026-12-22, `app/styles/product-page.css`, root class `.pdp`): the
shop's paper, black lines and square corners. One picture holds the
photograph, the small pictures that lead to the others (a red plane fills the
rest of their column) and the buying side; the price is its yellow plane, the
delivery facts its blue one (`.pdp-planes`). The photograph is as tall as the
screen allows, so Add to cart is on a desktop's first screen for most
products, and it stays in view while a long buying side scrolls. The home set
(`HomeSetPurchase`) and the details (`.pdp-details`, "About this piece" and
"Delivery and returns") stand under it across the page. The Art Tough Phone
Case page uses the same file. Your Sky keeps the glass panel of `app.css`,
which is also where the logo's colours are (`--sf-*`).
Tests: `scripts/productPages.node-test.mjs`.

Phone layout (2026-10-06 mobile pass): a one-line breadcrumb; the
availability and delivery facts as short lines; option
legends repeat the current choice, and option values show their price when
the values cost different amounts (`describeOptionValues` in
`app/lib/variantOptions.ts`); a sold-out value stays selectable, says "Sold
out" and the purchase button disables. Product details are native
disclosures (`ProductDetail`); the main specification, "Fit" and "Included"
open by default. The sticky purchase bar names the selected options and the
flat artwork, and is `inert` while hidden. The phone case page shows its 24
artworks five across on phones and its "Choose your phone" actions focus
(and where supported open) the model select instead of acting as a label.

Phone first screen (2026-12-10): on phones (up to 720 px) the type label,
the h1, the artist line and the price sit above the gallery
(`.product-purchase-heading`; the rest of the panel is
`.product-purchase-body`). The price renders in two places and CSS shows one
per width. Your Sky and First Light keep the old layout. The sticky purchase bar shows from page
load and hides while the main Add to cart button is on screen (Your Sky
keeps its own rule). The first gallery picture is eager with
`fetchpriority="high"` and phone-sized `sizes`. Beside "Dispatched in ..."
a line states "Delivered <window> business days later", picked by
`arrivalWindowForBuyer` (`app/lib/arrivalWindow.ts`) from the windows the
Shipping text already states; no new numbers. A product with no reviews
shows no reviews block; `/products/<handle>#write-review` opens the review
form there (`REVIEW_FORM_HASH`).

Room photo first (`app/lib/sceneFirst.ts`): for the types switched on in
`SCENE_FIRST_TYPES` (Blankets, Cushions, Mugs, Plant Pots, Socks; a sock's scene is its worn photo) the gallery and every
product card lead with the room scene when the product has one (file name
ending `-scene.jpg` or `-scene-<n>.jpg`). Display only: feeds, JSON-LD,
the share image, the sticky bar and the cart keep the flat design. Turn a
type off by setting its switch to false.

Source: `app/routes/products.$handle.tsx`,
`app/routes/products.art-tough-phone-case.tsx`,
`app/components/VariantOptions.tsx`, `app/components/ProductDetail.tsx`.

## Collection Pages

Collection pages support:

- Shop-all products with sorting and pagination.
- Specific collections by handle.
- Demo/off-theme collection filtering and redirects.
- Removal of empty legacy categories from the previous catalog.
- Infinite loading with an `IntersectionObserver` helper.

At every width the toolbar scrolls away instead of staying pinned (on a
phone it covered up to a third of the screen, on a desktop a quarter;
pinned on desktop until 2026-11-24); Shop all uses a horizontally scrollable row of
framed square category pictures, grouped by the places of the shop front, with arrow
controls for mouse users when the row overflows. The active category's name is on yellow. On phones the
collection picker, filters and sorting share one bar of three cells.
A "Filter & sort" control appears at
the bottom once the toolbar is out of view and returns to it with filters
open. Grids stay two columns down to 320 px. Coming back from a product
restores every loaded page and the scroll position (Hydrogen `Pagination`
state plus `ScrollRestoration`); cards skip the staggered fade on phones so
the grid never blinks empty on return.

Card quick-add (`cardQuickAddMode`, `app/lib/productCardPricing.ts`) adds the
first variant only for single-variant products and art prints (whose
variants are sizes of the artwork shown); for phone cases, canvases, cards
and a sold-out first variant the card shows no button (since 2026-11-24;
it used to show an arrow that repeated the card's own link), so a phone
model or artwork is never chosen for the shopper.

A listing filtered to exactly one product type and nothing else
(`/collections/all?type=Blankets`, `singleTypeFilter` in
`app/lib/singleTypeListing.ts`) is headed by the type, shows the product
count under it and uses category-specific titles and descriptions where
available. The ten reviewed product types in `app/lib/singleTypeListing.ts`
use their own shop links as canonical URLs while released. The same paths
appear in `app/lib/sitemap.ts` and as exact allow rules in `app/lib/robots.ts`,
including multiword names with a plus sign. Book Nooks points to `/book-nooks`.
Price, availability, sort and cursor combinations stay out of the sitemap.
Category links use the first pictured product for social previews, including
the scene photo for scene-first types. Explicit capsule images take priority.
No shop listing has a photo behind its heading (since
2026-12-22): a trail (Shop / On the table / Mugs), the name, the count, and
for throws, cushions and mugs the set discount line, so the first card row
starts near the top. The first two cards load eager with high priority. The visible type heading stays when price or availability is applied.
Picking a capsule clears an incompatible product type. The price form accepts
decimals and checks the maximum against the entered minimum.

Sources: `app/routes/collections.all.tsx`,
`app/routes/collections.$handle.tsx`, `app/lib/collectionSort.ts`,
`app/components/ClaraProductCard.tsx`.

## The shop front

`/collections/all` with no filter, capsule or sort opens on the products
sorted by where they go in a home, then the artists and the collections. It
has no list of products under it (owner, 2026-12-22: the shelves show them
better than one mixed list):

- The list of every product is at `/collections/all?view=list`, linked from
  the last tile of the page and from the "All products" tab of a list.
  `app/lib/shopListView.ts` holds the rule: `opensShopFront` says which
  addresses show the front, `keepInList` adds `view=list` where taking off
  the last filter would otherwise open it. The canonical URL stays
  `/collections/all`. An old `?cursor=…` link opens the front.

- `SHOP_PLACES` (`app/lib/shopPlaces.ts`): On the sofa (throws, cushions),
  On the table (mugs, puzzles), On the wall (prints, framed, canvas, star
  map), On the shelf (pots, book nooks), On you (clothing, socks, cases). A
  new product type needs a place there; `scripts/shopFront.node-test.mjs`
  fails until it has one.
- `buildShopFront` (`app/lib/shopFront.server.ts`) fills each shelf with
  eight cards from the products the listing already loads: the `PICKS`
  chosen by eye, then the next products of the place. What the buyer cannot
  buy gives up its place. Prices, counts and the set price are computed; no
  number is typed in.
- The opening picture (`ShopOpening`, `app/components/ShopFront.tsx`) is five
  photographs divided like the logo. `LEADS` holds a winter and a year-round
  photograph per place; the season is `christmasPicturesSeason`.
- The first card of a shelf is large (`.sf-lead`): its product in a room,
  with the name, the price and the yellow "+" in one bar under it. On a phone
  a place is about one screen, with its categories as cells under the row.
- `PlaceDock` is the bar with the five places and the artists at the foot of
  the screen. It shows from the first shelf to the footer. In a list "Filter
  & sort" takes the same spot.
- The eight artists with the most products each show a detail of one work
  (`ARTIST_DETAILS`, `public/images/shop-front/artists/`). When another
  artist enters the eight, the test asks for a picture.
- Every collection on sale is a tile (`shopCollections`): the capsules and
  the clothing lines, with counts from the products loaded. Their order and
  pictures are `COLLECTION_TILES`; the pictures are cut by
  `scripts/build-shop-collection-tiles.mjs`. A capsule without one fails the
  test; a new clothing line shows a product photo until it has one.
- On a phone a throw takes the width of two cards about every ten cards of
  the list of every product (`wideCards`, `app/lib/listingLines.ts`).
- The planes say the set discount, the return window and whether we deliver
  to the buyer's country. No countdowns, stock warnings or quotes: we have
  nothing true to put in them.
- From the fourth card on (seventh on a desktop) a shelf's pictures wait
  until the shelf is on screen, which keeps the page on a phone as light as
  it was (1.3 MB of pictures at load).
- Links to a part of the page use `JumpLink`. A plain `<a href="#x">` works
  only the first time, because scroll restoration undoes the second jump.

Styles: `app/styles/shop-front.css`.

### One room, five pieces

After the wall shelf stands one photograph of a living room in which every
piece with a picture on it is on sale (`OneRoom` in
`app/components/ShopFront.tsx`, pieces and positions in
`app/lib/shopRoom.ts`). Each piece is a link over its place, with a name and
price tag; a piece the buyer can't have loses its tag, and with fewer than
four the room is not shown. On phones the photograph moves sideways.
`scripts/build-shop-room.mjs` hangs the real framed print on the wall: a new
photograph needs new positions. Tests: `scripts/shopRoom.node-test.mjs`.

## The pages behind the shop's pictures

An artist's shop (`/artists/:slug`) and a print collection of ours
(`/collections/quiet-form` and the four others in `capsulePages.ts`) are built
like the shop page (owner, 2026-12-22):

- `PageHead` (`app/components/PageHead.tsx`): a detail of the first work the
  page lists, large in black lines, with the name on it on a phone and beside
  it on a wide screen; how many pieces and from which price; a link to the
  story below. The pictures are `PAGE_HEADS` (`app/lib/pageHeads.ts`), cut by
  `scripts/build-page-heads.mjs`. A new artist or collection without one
  fails `scripts/shopPages.node-test.mjs`; the page shows the product's own
  picture until then.
- The products come next. Twelve or fewer (`FEW_PRODUCTS`) stand all in view,
  the first one large (`FewProducts`). An artist with more gets the shop's
  rows (`artistShelves`, `app/lib/shopPages.server.ts`): on the sofa, on the
  table, on the wall. A place with one or two things joins the row before it,
  and every product keeps its card.
- A type, a filter or an order turns the rows into one grid. Filters open as
  a sheet from the right at every width.
- The story, the whole work and the museum records stand below the products.
  With one or two products the story stands beside them on a wide screen.
- The last section is pictures: eight other artists, the same movement first
  (`otherArtists`), or the other collections (`otherCollections`).

The gallery, edition and clothing-line pages share the route file
`collections.$handle.tsx` and open the same way (2026-12-23).

Styles: `app/styles/shop-front.css`, then `app/styles/shop-pages.css`;
`app/styles/artists.css` has the types, the sheet and the museum records.

## The shop's style on every page

Every page but the landing page (`/`) wears the style the shop page took from
the logo (owner, 2026-12-23): warm paper, thick black lines that divide the
page, planes of red, yellow and blue that say something, square corners,
serif headings with one part in italics.

- `Layout` in `app/root.tsx` sets `data-look="shop"` on `<html>` for every
  path except `/`. `app/styles/site-style.css` holds the shared rules
  (header, menus, cart, footer, buttons, fields, cookie banner, product
  cards). Each selector there starts with `[data-look='shop']` or names a
  part only these pages have (`.ph`, `.sf-plane`, `.sp-…`), so the landing
  page keeps its own header, menu, cart drawer and footer.
  `scripts/siteStyle.node-test.mjs` fails on an unscoped selector.
- The top of a page is `PageHead` (a picture beside the name) or `WordsHead`
  (no picture), both in `app/components/PageHead.tsx`. `phone` gives small
  screens another cut, up to 980 px or to `phoneUpTo`. The yellow plane says
  how many and from which price; the blue one is a link.
- `ItalicEnd` puts the last word of a heading in italics when the text comes
  from data.
- Shared parts in `site-style.css`: `sp-line` with `--tab` (a section's black
  line and its coloured tab), `sp-facts` (facts under thin lines), `sp-cells`
  (framed cells that are links), `sp-chips` and `sp-columns`.
- Each page's own rules: `plain-pages.css` (contact, policies, Shopify pages,
  search, cart, account, Black Friday), `sets-gifts.css`, `our-story.css`,
  `book-nooks.css`, `pastel-forms.css`, `clothing.css`, `artists.css`,
  `your-sky.css` and `journal.css`.

- On a phone (up to 720 px) an artist on `/artists` is a cell: the 560 px detail
  of `pageHeadTile` and the words beside it. Wider screens hide that picture
  (`.artist-row__detail`, with three classes to outrank `ink.css`) and hang the
  works instead.

A new page needs one of the two tops and nothing else to look right. Do not
restyle `/` through these files: it is left as it is on purpose.

## Pages that draw themselves

Every page but `/` is drawn with a brush and ink the first time it is opened
in a visit (owner, 2026-12-24, after an interview). The owner chose: black
lines, then colour planes; pictures as an outline first and then painted;
small marks (underlines, arrows, a circle round the price); lines that follow
the scroll; a long line on Our Story; everything finished on a second view;
trembling only while something is pointed at or tapped.

- `<html data-ink>` says what waits: `draw` (all of it), `marks` (where people
  buy: product pages, cart, account; photographs, prices and buttons are there
  at once), `done` (seen in this visit), or no attribute (landing page, less
  motion asked for, no script). `inkModeFor` in `app/lib/ink/view.ts` decides;
  `INK_BOOT_SCRIPT` repeats it in `<head>` before the first paint and shows
  the page finished if the app has not come after 3 seconds (`PATIENCE_MS`).
  A page is remembered by `inkPageName`: its path, and its `type` or `view` if
  it has one, so a kind of piece is a page of its own and a filter is not.
- `app/styles/ink.css` starts with the finished page. What waits stands inside
  `@media screen and (prefers-reduced-motion: no-preference)` under
  `[data-ink='draw']`. The words are never hidden, so search engines and
  readers get all of them.
- `app/lib/ink/page.ts` takes the waiting away: `data-inked` on what is
  finished, `--drawn` (0 to 1) on a line or frame that follows the scroll. A
  new framed block goes into `INK_FRAMES` there and into both lists in
  `ink.css`.
- A picture is drawn when its element has `data-ink-picture`. `trace.ts` finds
  the outline in the browser from the picture that is shown, so there is
  nothing to prepare for a new one; `picture.ts` draws and paints it on a
  canvas over the photograph. It takes the photograph the page has loaded
  already, so nothing is downloaded twice, and it traces in spells of 8 ms.
  Do not put it on a product to buy.
- A mark opens from `inset(-2px 100% -2px -2px)` to `inset(-2px)`, never to
  `none`: between those two a browser has no way in between, and the mark
  would be there all at once.
- On paper (`@media print`) every picture is whole; in high contrast
  (`forced-colors`) the arrows take the colour of a link.
- `WordsHead` takes `drawing="hokusai"`: that work in ink on the yellow plane
  (from 1101 px), for a page with no picture.
- `InkArrow` and `InkTick` (`app/components/InkMark.tsx`) replace typed
  arrows. The tick is drawn beside "Your cart" when something was added.
- `app/styles/ink-marks.css` is written by `scripts/build-ink-marks.mjs`.
- `data-ink-thread` on Our Story's root is the long line (`thread.ts`). It
  runs in the margins and gaps, never through text.

## Wall Sets

Seven purchasable gallery walls (`app/lib/wallSets.ts`): the five capsule
trios mount on their capsule landing pages; two cross-capsule mixes
(`terracotta-gallery-wall`, `ink-and-cream-gallery-wall`) have their own
curated gallery pages. On each, `WallSetPurchase` renders one size
selector, the summed price, a single three-line `LinesAdd` submit, and a
link to the generated hanging guide
(`app/routes/api.hanging-guide.$file.tsx`, pdf-lib, A4, cacheable). The
loader fetches the three member products by handle only on those seven
slugs and suppresses the module unless all three pass the catalog
allowlist with a released Unframed variant in at least one shared size.
Print PDPs link back into the wall(s) containing them. No Shopify
products, flags, or price changes are involved.

Sources: `app/lib/wallSets.ts`, `app/components/WallSetPurchase.tsx`,
`app/routes/collections.$handle.tsx`,
`app/routes/api.hanging-guide.$file.tsx`, `scripts/wallSets.node-test.mjs`.

## Home Sets

The throw, the cushion and the mug of one artwork (`app/lib/homeSets.ts`),
derived from `data/art-product-catalog.json`: an artwork is a set while its
blanket, cushion and Printful mug are on sale in one collection (30 on
2026-12-15). Each of those product pages shows `HomeSetPurchase` under the
order reassurance list ("Complete the set"): three pictures, a picker for a
piece with more than one buyable variant (the cushion's size and filling),
the set price with the full price struck through, and one three-line
`LinesAdd` submit. `/sets` lists every set the buyer can buy. The
product-page loader reads the three pieces in the buyer's market
(`app/lib/homeSets.server.ts`, short cache) and leaves the block out when a
piece is missing, off the catalog allowlist or not buyable there, or when
the read fails. The home page has no set block (owner decision).

The saving is one Shopify automatic discount made in admin ("Home set 10%
off", id 2329000149326: 10% off the hidden automated collection "Home set
10% (discount helper)", id 715345428814, product type Blankets, Cushions
or Mugs, at a minimum quantity of 3, all markets, combines with no other
discount). Shopify counts pieces, not artworks, so the storefront states
the rule as it is: "10% off any three throws, cushions or mugs. Taken off
in your cart." `app/lib/homeSetPricing.ts` mirrors the discount and rounds
the saving down per piece like checkout (EUR 121.97 becomes 109.80); if the
discount in admin changes, change that file. A discount code that cannot
combine (the welcome code) replaces the set saving only when it saves the
buyer more, so the two never stack.
No Shopify products, flags or feed changes are involved.

Sources: `app/lib/homeSets.ts`, `app/lib/homeSetPricing.ts`,
`app/lib/homeSets.server.ts`, `app/components/HomeSetPurchase.tsx`,
`app/routes/sets.tsx`, `app/routes/products.$handle.tsx`,
`scripts/homeSets.node-test.mjs`,
`docs/superpowers/specs/2026-12-15-home-sets-design.md`.

## Search

The search route supports both regular and predictive search. Search results are
filtered so demo/off-theme products and collections do not leak into the
customer-facing search experience.

The loader never throws for a Storefront API problem: `runSearch`
(`app/lib/search.ts`) logs the failure and returns an empty result with a short
customer-facing message, so the page keeps its form instead of showing the
route error boundary. Articles and pages use a fixed `first: 8` because only the
products connection is paginated (a `direction=previous` request supplies
`$last`, not `$first`).

Source: `app/routes/search.tsx`, `app/lib/search.ts`,
`scripts/searchFallback.node-test.mjs`.

## Pagination, redirects and sitemaps

- Paginated loaders (`/collections/all`, `/collections/:handle`, `/blogs`,
  `/blogs/:handle`) call `ensurePaginatedData` (`app/lib/pagination.ts`): a
  malformed or expired cursor (Shopify answers with GraphQL errors and no data)
  redirects to the same URL without `cursor`/`direction`; the same failure on a
  first-page request is a 502, never a redirect loop.
- `isLocalPath` (`app/lib/redirect.ts`) rejects control characters and
  backslashes anywhere and re-parses the value against a fixed origin, closing
  the `/%09/evil.com` open redirect on `/discount/:code?redirect=` and the cart
  `redirectTo`.
- `/products/:handle` 301s a wrongly cased handle to Shopify's canonical one so
  the capsule table and presentation guard (both exact-match) always apply.
- Sitemap children validate `type`/`page` (404 otherwise), link articles under
  `/blogs/karina-of-time/<handle>` (`sitemapLink`), and drop every collection
  the collection route would redirect (`isDemoCollection`), not only the legacy
  list. The index leaves out a page or blog section that these rules empty
  (`removeEmptySitemapSections`). Source: `app/lib/sitemap.ts`,
  `app/routes/[sitemap.xml].tsx`, `app/routes/sitemap.$type.$page[.xml].tsx`.
